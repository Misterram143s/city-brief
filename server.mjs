// City Brief server: static files plus one endpoint that runs the Produck chain.
// The Produck key never leaves the server; the browser only ever sees the brief.

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { runBrief } from "./lib/brief.mjs";

const ROOT = fileURLToPath(new URL("./public", import.meta.url));
const PORT = Number(process.env.PORT || 8787);
const CACHE_MS = 5 * 60 * 1000;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".json": "application/json; charset=utf-8",
};

const cache = new Map();

function cleanCity(raw) {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

function json(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(text),
    "cache-control": "no-store",
  });
  res.end(text);
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 10_000) throw new Error("request too large");
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("body must be JSON");
  }
}

async function handleBrief(req, res) {
  let body;
  try {
    body = await readBody(req);
  } catch (error) {
    return json(res, 400, { ok: false, error: error.message });
  }
  const city = cleanCity(body.city);
  if (city.length < 2) {
    return json(res, 400, { ok: false, error: "Give me a city or town name." });
  }

  const hit = cache.get(city.toLowerCase());
  if (hit && Date.now() - hit.at < CACHE_MS) {
    return json(res, 200, { ...hit.value, cached: true });
  }

  const started = Date.now();
  try {
    const { brief, meta } = await runBrief(city);
    if (!brief || brief.ok === false) {
      return json(res, 404, {
        ok: false,
        error: `I could not find "${city}". Try a nearby larger town.`,
        trace: brief?.trace ?? [],
      });
    }
    const value = {
      ok: true,
      query: city,
      brief,
      meta: { latency_ms: meta.latency_ms ?? Date.now() - started },
    };
    cache.set(city.toLowerCase(), { at: Date.now(), value });
    return json(res, 200, value);
  } catch (error) {
    const message = String(error?.message || error);
    const status = /MCP HTTP 401/.test(message) ? 502 : 500;
    return json(res, status, {
      ok: false,
      error:
        status === 502
          ? "The Produck API key was refused. Check the key on the server."
          : `The brief failed: ${message.slice(0, 200)}`,
    });
  }
}

async function serveStatic(req, res, pathname) {
  const relative = pathname === "/" ? "/index.html" : pathname;
  const safe = normalize(relative).replace(/^(\.\.[/\\])+/, "");
  const file = join(ROOT, safe);
  if (!file.startsWith(ROOT)) {
    res.writeHead(403).end("Forbidden");
    return;
  }
  try {
    const data = await readFile(file);
    res.writeHead(200, {
      "content-type": MIME[extname(file)] || "application/octet-stream",
      "content-length": data.length,
      "cache-control": "no-cache",
    });
    res.end(data);
  } catch {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" }).end("Not found");
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  if (url.pathname === "/api/brief") {
    if (req.method !== "POST") return json(res, 405, { ok: false, error: "POST only" });
    return handleBrief(req, res);
  }
  if (url.pathname === "/api/health") {
    return json(res, 200, { ok: true, providers: 5 });
  }
  return serveStatic(req, res, url.pathname);
});

server.listen(PORT, () => {
  console.log(`City Brief on http://127.0.0.1:${PORT}`);
});
