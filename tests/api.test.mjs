// HTTP tests against a real server started on an ephemeral port.
// Every test uses a temporary copy of the data file; the real
// data/lliuraments.json is never read, written or mutated here.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { createServer } from "../server.js";

const REPO_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const REAL_DATA_FILE = join(REPO_ROOT, "data", "lliuraments.json");

// The snapshot served must be a full copy of the data file, with the
// three arrays the app works with.
const snapshot = JSON.parse(readFileSync(REAL_DATA_FILE, "utf8"));

/**
 * Start a server on port 0 with a temporary copy of the data file,
 * run `run(base, dataFile)` against it and always clean up.
 */
async function withServer(data, run) {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-api-test-"));
  const dataFile = join(dir, "lliuraments.json");
  await writeFile(dataFile, JSON.stringify(data));

  const server = createServer(dataFile);
  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    const { port } = server.address();
    await run(`http://127.0.0.1:${port}`, dataFile);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await rm(dir, { recursive: true, force: true });
  }
}

test("GET /api/data returns 200 with the full snapshot as JSON", async () => {
  await withServer(snapshot, async (base, dataFile) => {
    const response = await fetch(`${base}/api/data`, { cache: "no-store" });

    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /application\/json/);

    const body = await response.json();
    const expected = JSON.parse(await readFile(dataFile, "utf8"));
    assert.deepEqual(body, expected);
    assert.deepEqual(Object.keys(body).sort(), ["deliveries", "practices", "students"]);
  });
});

test("GET /api/data re-reads the data file on every request", async () => {
  await withServer(snapshot, async (base, dataFile) => {
    const first = await (await fetch(`${base}/api/data`)).json();
    assert.equal(first.students.length, snapshot.students.length);

    // Mutating the file (not the real one, only the temp copy) must be
    // visible on the next request: the server keeps no in-memory copy.
    const modified = structuredClone(snapshot);
    modified.students.push({ id: 99, name: "Nom Temporal", group: "1DAM" });
    await writeFile(dataFile, JSON.stringify(modified));

    const second = await (await fetch(`${base}/api/data`)).json();
    assert.equal(second.students.length, snapshot.students.length + 1);
    assert.equal(second.students.at(-1).name, "Nom Temporal");
  });
});

test("GET /api/no-res answers 404 with a JSON error body", async () => {
  await withServer(snapshot, async (base) => {
    const response = await fetch(`${base}/api/no-res`);

    assert.equal(response.status, 404);
    assert.match(response.headers.get("content-type"), /application\/json/);

    const body = await response.json();
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 0);
  });
});

test("path traversal against data/lliuraments.json answers 404 without file content", async () => {
  await withServer(snapshot, async (base) => {
    for (const path of ["/../data/lliuraments.json", "/%2e%2e/data/lliuraments.json"]) {
      const response = await fetch(`${base}${path}`);

      assert.equal(response.status, 404, `${path} should answer 404`);
      assert.match(response.headers.get("content-type"), /application\/json/);

      const text = await response.text();
      assert.ok(!text.includes("Maria Puig"), `${path} must not leak file content`);
      assert.ok(!text.includes("practices"), `${path} must not leak file content`);
      assert.deepEqual(Object.keys(JSON.parse(text)), ["error"]);
      assert.ok(JSON.parse(text).error.length > 0);
    }
  });
});

test("the real data file is never touched by these tests", async () => {
  assert.ok(existsSync(REAL_DATA_FILE));
  const now = JSON.parse(readFileSync(REAL_DATA_FILE, "utf8"));
  assert.deepEqual(now, snapshot);
});
