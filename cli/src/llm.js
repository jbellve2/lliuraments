import { TOOL_DEFINITIONS } from "./tools.js";

// Sends the conversation to the OpenAI-compatible chat completions endpoint
// and returns the assistant message. Environment variables are read inside
// the function because settings.env is loaded after the imports in app.js.
export async function callModel(messages) {
  const baseUrl = process.env.OPENAI_BASE_URL;
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL;

  if (!baseUrl) {
    throw new Error("OPENAI_BASE_URL is not set");
  }
  if (!model) {
    throw new Error("OPENAI_MODEL is not set");
  }

  const headers = { "Content-Type": "application/json" };
  if (apiKey) {
    headers["Authorization"] = `Bearer ${apiKey}`;
  }

  // OPENAI_BASE_URL is already the full endpoint URL, so no path is added.
  const body = {
    model,
    messages,
    tools: TOOL_DEFINITIONS,
    tool_choice: "auto",
    temperature: Number(process.env.TEMPERATURE),
    max_tokens: Number(process.env.MAX_TOKENS),
  };

  console.log("REQUEST SENT TO MODEL", JSON.stringify(body, null, 2));

  const response = await fetch(baseUrl, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Model request failed with status ${response.status}: ${text}`);
  }

  const data = await response.json();
  const message = data.choices[0].message;

  console.log("MODEL RESPONSE", JSON.stringify(message, null, 2));
  console.log("FINISH REASON", data.choices[0].finish_reason);

  return message;
}
