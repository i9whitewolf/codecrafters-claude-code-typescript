import OpenAI from "openai";
import fs from "fs/promises";
import { exec } from "child_process";
import { promisify } from "util";

const execPromise = promisify(exec);

async function main() {
  const [, , flag, prompt] = process.argv;
  const apiKey = process.env.OPENROUTER_API_KEY;
  const baseURL =
    process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1";

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not set");
  }
  if (flag !== "-p" || !prompt) {
    throw new Error("error: -p flag is required");
  }

  const client = new OpenAI({
    apiKey: apiKey,
    baseURL: baseURL,
  });

  var tools = [
    {                                                                         
      "type": "function",                                                     
      "function": {                                                           
        "name": "Read",                                                       
        "description": "Read and return the contents of a file",              
        "parameters": {                                                       
          "type": "object",                                                   
          "properties": {                                                     
            "file_path": {                                                    
              "type": "string",                                               
              "description": "The path to the file to read"                   
            }                                                                 
          },                                                                  
          "required": ["file_path"]                                           
        }                                                                     
      }                                                                       
    },
    {
      "type": "function",
      "function": {
        "name": "Write",
        "description": "Write content to a file",
        "parameters": {
          "type": "object",
          "required": ["file_path", "content"],
          "properties": {
            "file_path": {
              "type": "string",
              "description": "The path of the file to write to"
            },
            "content": {
              "type": "string",
              "description": "The content to write to the file"
            }
          }
        }
      }
    },
    {
      "type": "function",
      "function": {
        "name": "Bash",
        "description": "Execute a shell command",
        "parameters": {
          "type": "object",
          "required": ["command"],
          "properties": {
            "command": {
              "type": "string",
              "description": "The command to execute"
            }
          }
        }
      }
    }
  ]

  var messages = [{ role: "user", content: prompt }];

  while(true){
    
    const response = await client.chat.completions.create({
      model: "anthropic/claude-haiku-4.5",
      messages: messages,
      tools : tools,
    });

    
    if (!response.choices || response.choices.length === 0) {
      throw new Error("no choices in response");
    }
    var message = response.choices[0].message;

    messages.push(message);
    
    if(message.tool_calls && message.tool_calls.length > 0){

      for(var i = 0; i < message.tool_calls.length; i++){
        
        if(message.tool_calls[i].function.name === "Read"){
          var args: string = message.tool_calls[i].function.arguments;
          var file_path :string = JSON.parse(args).file_path;
          var file_content: string = await fs.readFile(file_path, "utf-8");
          messages.push(
            {
              role: "tool",
              tool_call_id: message.tool_calls[i].id,
              content: file_content,
            }
          );
        }
        else if(message.tool_calls[i].function.name === "Write"){
          var args: string = message.tool_calls[i].function.arguments;
          var parsed_args = JSON.parse(args);
          var file_path :string = parsed_args.file_path;
          var content: string = parsed_args.content;

          // write content to file
          await fs.writeFile(file_path,content, 'utf-8');
          messages.push({
            role: "tool",
            tool_call_id: message.tool_calls[i].id,
            content: content,
          })
        }else if(message.tool_calls[i].function.name === "Bash"){
          var args: string = message.tool_calls[i].function.arguments;
          var command :string = JSON.parse(args).command;
          
          var {stdout, stderr} = await execPromise(command);

          messages.push({
            role: "tool",
            tool_call_id: message.tool_calls[i].id,
            content: stdout || stderr,
          });

        }

      }
    }else{
      console.log(message.content);
      break;
    }
  }




  // You can use print statements as follows for debugging, they'll be visible when running tests.
  console.error("Logs from your program will appear here!");

  // TODO: Uncomment the lines below to pass the first stage
  
}

main();
