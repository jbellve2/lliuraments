import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { TOOLS } from "./tools.js";
import { callModel } from "./llm.js";

// Path of this file, resolved from import.meta.url so it does not depend on
// the current working directory.
const currentDir = dirname(fileURLToPath(import.meta.url));
const settingsPath = join(currentDir, "..", "settings.env");

// Reads cli/settings.env and stores each VARIABLE=value in process.env.
// Blank lines and lines starting with # are ignored; surrounding quotes are
// stripped from values.
export function loadEnvSettings() {
  const content = readFileSync(settingsPath, "utf8");
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator === -1) continue;
    const key = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim().replace(/^"(.*)"$/, "$1");
    process.env[key] = value;
  }
}

loadEnvSettings();

console.log("Lliuraments CLI");

// System message sent to the model on every request.
const SYSTEM_MESSAGE = { role: "system", content: "You are an assistant for a teacher using a command-line tool about assignment deliveries. The user may write in Catalan, Spanish, or English. Always answer in the same language as the user. You cannot access the data directly. You can only request the available functions. Use function calling when you need information about students, their deliveries or their pending assignments. Never invent data." };

// The user question comes from the command line: npm start -- "question".
const userQuestion = process.argv.slice(2).join(" ");
if (userQuestion.trim() === "") {
  console.log('Usage: npm start -- "question"');
  process.exit(1);
}
console.log("USER MESSAGE", userQuestion);

const messages = [ SYSTEM_MESSAGE, { role: "user", content: userQuestion } ];

// Function calling loop: at most 5 model calls.
const MAX_MODEL_CALLS = 5;
let finished = false;
for (let call = 1; call <= MAX_MODEL_CALLS; call++) {
  const message = await callModel(messages);

  if (!message.tool_calls) {
    // The first response without tool calls is the final answer, unless it
    // carries no text either.
    if (!message.content) {
      console.error("EMPTY MODEL RESPONSE: no text and no tool calls. If FINISH REASON is length, raise MAX_TOKENS.");
      process.exit(1);
    }
    console.log("FINAL MODEL RESPONSE", message.content);
    finished = true;
    break;
  }

  // Append the assistant message exactly as it arrived, once.
  messages.push(message);

  // Execute each requested tool call and send every result back.
  for (const toolCall of message.tool_calls) {
    const name = toolCall.function.name;
    const rawArguments = toolCall.function.arguments;
    console.log("TOOL CALL DETECTED", name, rawArguments);

    let args;
    try {
      args = JSON.parse(rawArguments);
    } catch {
      args = { error: "invalid JSON arguments" };
    }

    let result;
    if (!TOOLS[name]) {
      result = { error: "unknown function" };
    } else {
      result = TOOLS[name](args);
    }

    console.log("FUNCTION EXECUTED", JSON.stringify(result, null, 2));
    messages.push({ role: "tool", tool_call_id: toolCall.id, content: JSON.stringify(result) });
    console.log("TOOL RESULT SENT BACK TO MODEL", JSON.stringify(result, null, 2));
  }

  // Loop continues: send the updated conversation back to the model.
}

if (!finished) {
  console.error(`ERROR: exceeded the maximum of ${MAX_MODEL_CALLS} model calls`);
  process.exit(1);
}
