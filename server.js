// Lliuraments — dependency-free HTTP server.
// Serves the static files in webs/ (jailed) and the JSON API under /api.
// The data file is re-read on every request; there is no in-memory copy.

import { createServer as createHttpServer } from "node:http";
import { readFile, rename, writeFile } from "node:fs/promises";
import { join, resolve, sep, extname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  addDelivery,
  removeDelivery,
  removePractice,
  removeStudent,
  validateDelivery,
  validatePractice,
  validateStudent,
} from "./webs/lliuraments.js";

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

// Reads the data file afresh; answers an error when it is missing or malformed.
async function readSnapshot(dataFile, res) {
  let raw;
  try {
    raw = await readFile(dataFile, "utf8");
  } catch {
    sendError(res, 404, "Fitxer de dades no disponible.");
    return null;
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      sendError(res, 400, "El fitxer de dades no conté JSON vàlid.");
      return null;
    }
    return parsed;
  } catch {
    sendError(res, 400, "El fitxer de dades no conté JSON vàlid.");
    return null;
  }
}

// Atomic persistence: a unique temp file beside the data file, then a rename.
let tempWriteCounter = 0;

async function writeSnapshot(dataFile, snapshot) {
  tempWriteCounter += 1;
  const tempFile = `${dataFile}.${process.pid}.${tempWriteCounter}.tmp`;
  await writeFile(tempFile, JSON.stringify(snapshot, null, 2));
  await rename(tempFile, dataFile);
}

// Collects the request body; answers 413 and resolves to null above 100 kB.
function readBody(req, res) {
  return new Promise((finish) => {
    const chunks = [];
    let size = 0;
    let tooLarge = false;

    req.on("data", (chunk) => {
      if (tooLarge) return;
      size += chunk.length;
      if (size > 100 * 1024) {
        tooLarge = true;
        sendError(res, 413, "Cos de la massa massa gran.");
        req.resume(); // Drain the rest of the body without buffering it.
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      if (tooLarge) {
        finish(null);
        return;
      }
      finish(Buffer.concat(chunks).toString("utf8"));
    });

    req.on("error", () => finish(null));
  });
}

// Matches the student routes; other /api paths fall through to the 404.
function matchStudentRoute(pathname) {
  if (pathname === "/api/students") {
    return { action: "create", id: null };
  }
  const match = /^\/api\/students\/(\d+)$/.exec(pathname);
  if (match) {
    return { action: "mutate", id: Number(match[1]) };
  }
  return null;
}

// Student create, rename and delete. The validation and cascade rules live
// in webs/lliuraments.js (validateStudent, removeStudent), never duplicated.
async function handleStudentRoute(req, res, dataFile, route) {
  const allowedMethods = route.action === "create" ? ["POST"] : ["PUT", "DELETE"];
  if (!allowedMethods.includes(req.method)) {
    sendError(res, 404, "Ruta d'API no trobada.");
    return;
  }

  const snapshot = await readSnapshot(dataFile, res);
  if (!snapshot) return;

  const students = Array.isArray(snapshot.students) ? snapshot.students : [];
  const deliveries = Array.isArray(snapshot.deliveries) ? snapshot.deliveries : [];

  if (route.action === "create") {
    const body = await readBody(req, res);
    if (body === null) return; // body too large or errored: already answered

    let payload;
    try {
      payload = JSON.parse(body);
    } catch {
      sendError(res, 400, "El cos de la petició no conté JSON vàlid.");
      return;
    }

    const invalid = validateStudent(payload);
    if (invalid) {
      sendError(res, 400, invalid);
      return;
    }

    const nextId = students.reduce((max, student) => Math.max(max, student.id), 0) + 1;
    const updated = {
      ...snapshot,
      students: [...students, { id: nextId, name: payload.name, group: payload.group }],
    };
    await writeSnapshot(dataFile, updated);
    sendJson(res, 200, updated);
    return;
  }

  const target = students.find((student) => student.id === route.id);
  if (!target) {
    sendError(res, 404, "Alumne no trobat.");
    return;
  }

  if (req.method === "PUT") {
    const body = await readBody(req, res);
    if (body === null) return;

    let payload;
    try {
      payload = JSON.parse(body);
    } catch {
      sendError(res, 400, "El cos de la petició no conté JSON vàlid.");
      return;
    }

    const invalid = validateStudent(payload);
    if (invalid) {
      sendError(res, 400, invalid);
      return;
    }

    const updated = {
      ...snapshot,
      students: students.map((student) =>
        student.id === route.id
          ? { ...student, name: payload.name, group: payload.group }
          : student,
      ),
    };
    await writeSnapshot(dataFile, updated);
    sendJson(res, 200, updated);
    return;
  }

  // DELETE: remove the student and cascade-delete their deliveries.
  const updated = removeStudent({ ...snapshot, students, deliveries }, route.id);
  await writeSnapshot(dataFile, updated);
  sendJson(res, 200, updated);
}

// Matches the practice routes; other /api paths fall through to the 404.
function matchPracticeRoute(pathname) {
  if (pathname === "/api/practices") {
    return { action: "create", id: null };
  }
  const match = /^\/api\/practices\/(\d+)$/.exec(pathname);
  if (match) {
    return { action: "mutate", id: Number(match[1]) };
  }
  return null;
}

// Reads and JSON-parses the request body. Resolves to `undefined` when the
// request has already been answered (body too large, or not valid JSON).
async function readJsonBody(req, res) {
  const body = await readBody(req, res);
  if (body === null) return undefined; // too large or errored: already answered

  try {
    return JSON.parse(body);
  } catch {
    sendError(res, 400, "El cos de la petició no conté JSON vàlid.");
    return undefined;
  }
}

// Practice create, edit and delete. The validation and cascade rules live in
// webs/lliuraments.js (validatePractice, removePractice), never duplicated.
async function handlePracticeRoute(req, res, dataFile, route) {
  const allowedMethods = route.action === "create" ? ["POST"] : ["PUT", "DELETE"];
  if (!allowedMethods.includes(req.method)) {
    sendError(res, 404, "Ruta d'API no trobada.");
    return;
  }

  const snapshot = await readSnapshot(dataFile, res);
  if (!snapshot) return;

  const practices = Array.isArray(snapshot.practices) ? snapshot.practices : [];
  const deliveries = Array.isArray(snapshot.deliveries) ? snapshot.deliveries : [];

  if (route.action === "create") {
    const payload = await readJsonBody(req, res);
    if (payload === undefined) return;

    const invalid = validatePractice(payload);
    if (invalid) {
      sendError(res, 400, invalid);
      return;
    }

    const nextId = practices.reduce((max, practice) => Math.max(max, practice.id), 0) + 1;
    const updated = {
      ...snapshot,
      practices: [
        ...practices,
        { id: nextId, title: payload.title, dueDate: payload.dueDate },
      ],
    };
    await writeSnapshot(dataFile, updated);
    sendJson(res, 200, updated);
    return;
  }

  const target = practices.find((practice) => practice.id === route.id);
  if (!target) {
    sendError(res, 404, "Pràctica no trobada.");
    return;
  }

  if (req.method === "PUT") {
    const payload = await readJsonBody(req, res);
    if (payload === undefined) return;

    const invalid = validatePractice(payload);
    if (invalid) {
      sendError(res, 400, invalid);
      return;
    }

    const updated = {
      ...snapshot,
      practices: practices.map((practice) =>
        practice.id === route.id
          ? { ...practice, title: payload.title, dueDate: payload.dueDate }
          : practice,
      ),
    };
    await writeSnapshot(dataFile, updated);
    sendJson(res, 200, updated);
    return;
  }

  // DELETE: remove the practice and cascade-delete its deliveries.
  const updated = removePractice({ ...snapshot, practices, deliveries }, route.id);
  await writeSnapshot(dataFile, updated);
  sendJson(res, 200, updated);
}

// Matches the delivery routes; other /api paths fall through to the 404.
function matchDeliveryRoute(pathname) {
  if (pathname === "/api/deliveries") {
    return { action: "create", studentId: null, practiceId: null };
  }
  const match = /^\/api\/deliveries\/(\d+)\/(\d+)$/.exec(pathname);
  if (match) {
    return { action: "remove", studentId: Number(match[1]), practiceId: Number(match[2]) };
  }
  return null;
}

// Delivery create and undo. The validation and removal rules live in
// webs/lliuraments.js (validateDelivery, removeDelivery); here we only look
// up the student and practice and the locked-cell rule (one delivery per
// student/practice pair, never overwritten).
async function handleDeliveryRoute(req, res, dataFile, route) {
  if (route.action === "remove") {
    await handleDeliveryRemove(req, res, dataFile, route);
    return;
  }

  if (req.method !== "POST") {
    sendError(res, 404, "Ruta d'API no trobada.");
    return;
  }

  const snapshot = await readSnapshot(dataFile, res);
  if (!snapshot) return;

  const students = Array.isArray(snapshot.students) ? snapshot.students : [];
  const practices = Array.isArray(snapshot.practices) ? snapshot.practices : [];
  const deliveries = Array.isArray(snapshot.deliveries) ? snapshot.deliveries : [];

  const payload = await readJsonBody(req, res);
  if (payload === undefined) return;

  const invalid = validateDelivery(payload);
  if (invalid) {
    sendError(res, 400, invalid);
    return;
  }

  const { studentId, practiceId, date } = payload;

  if (!students.some((student) => student.id === studentId)) {
    sendError(res, 404, "Alumne no trobat.");
    return;
  }

  if (!practices.some((practice) => practice.id === practiceId)) {
    sendError(res, 404, "Pràctica no trobada.");
    return;
  }

  // Locked-cell rule: a pair already marked can never be marked again.
  if (deliveries.some((d) => d.studentId === studentId && d.practiceId === practiceId)) {
    sendError(res, 409, "Aquest lliurament ja està marcat.");
    return;
  }

  const updated = addDelivery({ ...snapshot, practices, students, deliveries }, studentId, practiceId, date);
  await writeSnapshot(dataFile, updated);
  sendJson(res, 200, updated);
}

// Delivery undo: removes the pair's delivery and answers the full updated
// snapshot. Unknown ids and a pair without a delivery are 404s that change
// nothing; this route takes no body, so it has no 400 case.
async function handleDeliveryRemove(req, res, dataFile, route) {
  if (req.method !== "DELETE") {
    sendError(res, 404, "Ruta d'API no trobada.");
    return;
  }

  const snapshot = await readSnapshot(dataFile, res);
  if (!snapshot) return;

  const students = Array.isArray(snapshot.students) ? snapshot.students : [];
  const practices = Array.isArray(snapshot.practices) ? snapshot.practices : [];
  const deliveries = Array.isArray(snapshot.deliveries) ? snapshot.deliveries : [];

  const { studentId, practiceId } = route;

  if (!students.some((student) => student.id === studentId)) {
    sendError(res, 404, "Alumne no trobat.");
    return;
  }

  if (!practices.some((practice) => practice.id === practiceId)) {
    sendError(res, 404, "Pràctica no trobada.");
    return;
  }

  if (!deliveries.some((d) => d.studentId === studentId && d.practiceId === practiceId)) {
    sendError(res, 404, "Aquest lliurament no existeix.");
    return;
  }

  const updated = removeDelivery(
    { ...snapshot, practices, students, deliveries },
    studentId,
    practiceId,
  );
  await writeSnapshot(dataFile, updated);
  sendJson(res, 200, updated);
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
    const snapshot = await readSnapshot(dataFile, res);
    if (!snapshot) return;
    sendJson(res, 200, snapshot);
    return;
  }

  // Student and practice routes are matched before the catch-all below.
  const studentRoute = matchStudentRoute(pathname);
  if (studentRoute) {
    await handleStudentRoute(req, res, dataFile, studentRoute);
    return;
  }

  const practiceRoute = matchPracticeRoute(pathname);
  if (practiceRoute) {
    await handlePracticeRoute(req, res, dataFile, practiceRoute);
    return;
  }

  const deliveryRoute = matchDeliveryRoute(pathname);
  if (deliveryRoute) {
    await handleDeliveryRoute(req, res, dataFile, deliveryRoute);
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
