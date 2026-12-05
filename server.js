// Lliuraments — dependency-free HTTP server.
// Serves the static files in webs/ (jailed) and the JSON API under /api.
// The data file is re-read on every request; there is no in-memory copy.

import { createServer as createHttpServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, resolve, sep, extname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirnameOf(import.meta.url);

function dirnameOf(url) {
  const dir = fileURLToPath(url).replace(/[\\/]+$/, "");
  const i = Math.max(dir.lastIndexOf("/"), dir.lastIndexOf("\\"));
  return i === -1 ? dir : dir.slice(0, i);
}

const WEB_ROOT = resolve(HERE, "webs");
const DEFAULT_DATA_FILE = resolve(HERE, "data", "lliuraments.json");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

function sendError(res, status, message) {
  sendJson(res, status, { error: message });
}

// True while `candidate` is `root` itself or a path inside it.
function isInside(root, candidate) {
  const normalizedRoot = resolve(root);
  const normalized = resolve(candidate);
  return normalized === normalizedRoot || normalized.startsWith(normalizedRoot + sep);
}

function createServer(dataFile = DEFAULT_DATA_FILE) {
  const server = createHttpServer((req, res) => {
    handle(req, res, dataFile).catch(() => {
      if (!res.headersSent) sendError(res, 500, "Error intern del servidor.");
      else res.end();
    });
  });
  return server;
}

async function handle(req, res, dataFile) {
  let pathname;
  try {
    // The URL constructor decodes percent-escapes and normalises ".."
    // segments, so traversal attempts are already resolved here.
    pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  } catch {
    sendError(res, 404, "Recurs no trobat.");
    return;
  }

  if (pathname === "/api/data") {
    if (req.method !== "GET") {
      sendError(res, 404, "Ruta d'API no trobada.");
      return;
    }
    let raw;
    try {
      raw = await readFile(dataFile, "utf8");
    } catch {
      sendError(res, 404, "Fitxer de dades no disponible.");
      return;
    }
    let snapshot;
    try {
      snapshot = JSON.parse(raw);
    } catch {
      sendError(res, 400, "El fitxer de dades no conté JSON vàlid.");
      return;
    }
    sendJson(res, 200, snapshot);
    return;
  }

  // Any other /api route (and any id-shaped segment) is a 404 in JSON.
  if (pathname.startsWith("/api/")) {
    sendError(res, 404, "Ruta d'API no trobada.");
    return;
  }

  // Static files, jailed to webs/.
  const filePath = resolve(WEB_ROOT, "." + sep + pathname.replace(/[/\\]+/g, sep));
  if (!isInside(WEB_ROOT, filePath)) {
    sendError(res, 404, "Recurs no trobat.");
    return;
  }

  let target = filePath;
  if (pathname === "/" || pathname.endsWith("/") || pathname.endsWith("\\")) {
    target = join(filePath, "index.html");
    if (!isInside(WEB_ROOT, target)) {
      sendError(res, 404, "Recurs no trobat.");
      return;
    }
  }

  let body;
  try {
    body = await readFile(target);
  } catch {
    sendError(res, 404, "Recurs no trobat.");
    return;
  }

  const type = MIME_TYPES[extname(target).toLowerCase()] ?? "application/octet-stream";
  res.writeHead(200, {
    "Content-Type": type,
    "Content-Length": body.length,
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function isMainModule() {
  const entry = process.argv[1] ? resolve(process.argv[1]) : "";
  return resolve(fileURLToPath(import.meta.url)) === entry;
}

if (isMainModule()) {
  const port = Number(process.env.PORT) || 3000;
  const server = createServer(DEFAULT_DATA_FILE);
  server.listen(port, () => {
    console.log(`Lliuraments available at http://localhost:${port}`);
  });
}

export { createServer };
