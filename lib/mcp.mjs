// Minimal client for Produck's hosted MCP router.
// The API key is read from PRODUCK_API_KEY or from a local file, never from the repo.

import { readFileSync } from "node:fs";

const ENDPOINT = "https://agentic.tryproduck.com/mcp";
const KEY_FILE = process.env.PRODUCK_KEY_FILE || "/workspace/quack/secrets/produck_api_key";

function apiKey() {
  if (process.env.PRODUCK_API_KEY) return process.env.PRODUCK_API_KEY.trim();
  return readFileSync(KEY_FILE, "utf8").trim();
}

let nextId = 1;

async function rpc(body) {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey()}`,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (text.trim() === "") return null; // notifications get an empty body
  if (!res.ok) {
    const err = new Error(`MCP HTTP ${res.status}: ${text.slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }
  for (const line of text.split("\n")) {
    const trimmed = line.trim().replace(/^data:\s*/, "");
    if (trimmed.startsWith("{")) {
      try {
        return JSON.parse(trimmed);
      } catch {
        // keep scanning
      }
    }
  }
  throw new Error(`MCP response was not JSON: ${text.slice(0, 200)}`);
}

/** Run one MCP tool (search or execute) and return its parsed JSON payload. */
export async function callTool(name, code) {
  await rpc({
    jsonrpc: "2.0",
    id: nextId++,
    method: "initialize",
    params: {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "citybrief", version: "0.1.0" },
    },
  });
  await rpc({ jsonrpc: "2.0", method: "notifications/initialized", params: {} });
  const out = await rpc({
    jsonrpc: "2.0",
    id: nextId++,
    method: "tools/call",
    params: { name, arguments: { code } },
  });
  const result = out.result ?? {};
  if (result.isError) {
    throw new Error(`tool ${name} failed: ${JSON.stringify(result.content).slice(0, 300)}`);
  }
  for (const part of result.content ?? []) {
    if (part.type !== "text") continue;
    let payload;
    try {
      payload = JSON.parse(part.text);
    } catch {
      return { result: part.text, logs: [], latency_ms: null };
    }
    if (payload && typeof payload === "object" && "error" in payload && "result" in payload) {
      if (payload.error) throw new Error(`${name}: ${payload.error}`);
      return payload;
    }
    return { result: payload, logs: [], latency_ms: null };
  }
  return { result: out, logs: [], latency_ms: null };
}

export const search = (code) => callTool("search", code);
export const execute = (code) => callTool("execute", code);
