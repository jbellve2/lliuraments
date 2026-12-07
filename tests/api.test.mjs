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
import { cellStatus } from "../webs/lliuraments.js";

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

// Student management routes: POST/PUT/DELETE /api/students.

test("POST /api/students creates a student with the next integer id", async () => {
  await withServer(snapshot, async (base) => {
    const response = await fetch(`${base}/api/students`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Nou Alumne", group: "1DAM" }),
    });

    assert.equal(response.status, 200);
    const body = await response.json();

    const maxId = Math.max(...snapshot.students.map((student) => student.id));
    const created = body.students.find((student) => student.name === "Nou Alumne");
    assert.ok(created, "the new student must be in the snapshot");
    assert.equal(created.id, maxId + 1);
    assert.equal(created.group, "1DAM");
    assert.equal(body.students.length, snapshot.students.length + 1);
  });
});

test("PUT /api/students/:id renames the student", async () => {
  await withServer(snapshot, async (base) => {
    const response = await fetch(`${base}/api/students/1`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Maria Puig i Ferrer", group: "1DAM" }),
    });

    assert.equal(response.status, 200);
    const body = await response.json();

    const renamed = body.students.find((student) => student.id === 1);
    assert.deepEqual(renamed, { id: 1, name: "Maria Puig i Ferrer", group: "1DAM" });
  });
});

test("DELETE /api/students/:id removes the student and cascades their deliveries", async () => {
  await withServer(snapshot, async (base) => {
    const response = await fetch(`${base}/api/students/1`, { method: "DELETE" });

    assert.equal(response.status, 200);
    const body = await response.json();

    assert.ok(!body.students.some((student) => student.id === 1), "student 1 must be gone");
    assert.ok(
      body.deliveries.every((delivery) => delivery.studentId !== 1),
      "no delivery may keep the deleted studentId",
    );
    // The other students' deliveries are untouched.
    assert.ok(body.deliveries.some((delivery) => delivery.studentId === 2));
  });
});

test("POST /api/students with a malformed body answers 400 and changes nothing", async () => {
  await withServer(snapshot, async (base, dataFile) => {
    const before = await readFile(dataFile, "utf8");

    const response = await fetch(`${base}/api/students`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "" }),
    });

    assert.equal(response.status, 400);
    const body = await response.json();
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 0);

    assert.equal(await readFile(dataFile, "utf8"), before, "the data file must be unchanged");
  });
});

test("PUT /api/students/:id with a malformed body answers 400 and changes nothing", async () => {
  await withServer(snapshot, async (base, dataFile) => {
    const before = await readFile(dataFile, "utf8");

    const response = await fetch(`${base}/api/students/1`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "   ", group: "2DAM" }),
    });

    assert.equal(response.status, 400);
    const body = await response.json();
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 0);

    assert.equal(await readFile(dataFile, "utf8"), before, "the data file must be unchanged");
  });
});

test("PUT /api/students/999 answers 404 with a JSON error body", async () => {
  await withServer(snapshot, async (base) => {
    const response = await fetch(`${base}/api/students/999`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Algú", group: "2DAM" }),
    });

    assert.equal(response.status, 404);
    const body = await response.json();
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 0);
  });
});

test("DELETE /api/students/999 answers 404 with a JSON error body", async () => {
  await withServer(snapshot, async (base) => {
    const response = await fetch(`${base}/api/students/999`, { method: "DELETE" });

    assert.equal(response.status, 404);
    const body = await response.json();
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 0);
  });
});

// Practice management routes: POST/PUT/DELETE /api/practices.

test("POST /api/practices creates a practice with the next integer id", async () => {
  await withServer(snapshot, async (base) => {
    const response = await fetch(`${base}/api/practices`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "UDA4 - Testing", dueDate: "2026-12-01" }),
    });

    assert.equal(response.status, 200);
    const body = await response.json();

    const maxId = Math.max(...snapshot.practices.map((practice) => practice.id));
    const created = body.practices.find((practice) => practice.title === "UDA4 - Testing");
    assert.ok(created, "the new practice must be in the snapshot");
    assert.equal(created.id, maxId + 1);
    assert.equal(created.dueDate, "2026-12-01");
    assert.equal(body.practices.length, snapshot.practices.length + 1);
  });
});

test("PUT /api/practices/:id edits the title and the due date", async () => {
  await withServer(snapshot, async (base) => {
    const response = await fetch(`${base}/api/practices/2`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "UDA2 - Serveis web", dueDate: "2026-11-30" }),
    });

    assert.equal(response.status, 200);
    const body = await response.json();

    const edited = body.practices.find((practice) => practice.id === 2);
    assert.deepEqual(edited, { id: 2, title: "UDA2 - Serveis web", dueDate: "2026-11-30" });
  });
});

test("PUT /api/practices/:id with an earlier due date flips that column's statuses", async () => {
  await withServer(snapshot, async (base) => {
    const response = await fetch(`${base}/api/practices/1`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "UDA1 - Markdown", dueDate: "2026-10-01" }),
    });

    assert.equal(response.status, 200);
    const body = await response.json();

    const practice = body.practices.find((item) => item.id === 1);
    assert.equal(practice.dueDate, "2026-10-01");

    const column = body.deliveries.filter((delivery) => delivery.practiceId === 1);
    assert.ok(column.length > 0, "the column keeps its deliveries");
    for (const delivery of column) {
      assert.ok(delivery.date > practice.dueDate, `${delivery.date} is after the new due date`);
      assert.equal(cellStatus(delivery, practice), "late", "every cell of the column is late");
    }
  });
});

test("DELETE /api/practices/:id removes the practice and cascades its deliveries", async () => {
  await withServer(snapshot, async (base) => {
    const response = await fetch(`${base}/api/practices/1`, { method: "DELETE" });

    assert.equal(response.status, 200);
    const body = await response.json();

    assert.ok(!body.practices.some((practice) => practice.id === 1), "practice 1 must be gone");
    assert.ok(
      body.deliveries.every((delivery) => delivery.practiceId !== 1),
      "no delivery may keep the deleted practiceId",
    );
    // The other practices' deliveries are untouched.
    assert.ok(body.deliveries.some((delivery) => delivery.practiceId === 2));
  });
});

test("POST /api/practices with a malformed body answers 400 and changes nothing", async () => {
  await withServer(snapshot, async (base, dataFile) => {
    const before = await readFile(dataFile, "utf8");

    const response = await fetch(`${base}/api/practices`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "X", dueDate: "31/12/2026" }),
    });

    assert.equal(response.status, 400);
    const body = await response.json();
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 0);

    assert.equal(await readFile(dataFile, "utf8"), before, "the data file must be unchanged");
  });
});

test("PUT /api/practices/:id with a malformed body answers 400 and changes nothing", async () => {
  await withServer(snapshot, async (base, dataFile) => {
    const before = await readFile(dataFile, "utf8");

    const response = await fetch(`${base}/api/practices/2`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "   ", dueDate: "2026-11-10" }),
    });

    assert.equal(response.status, 400);
    const body = await response.json();
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 0);

    assert.equal(await readFile(dataFile, "utf8"), before, "the data file must be unchanged");
  });
});

test("PUT /api/practices/999 answers 404 with a JSON error body", async () => {
  await withServer(snapshot, async (base) => {
    const response = await fetch(`${base}/api/practices/999`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "UDA9", dueDate: "2026-11-10" }),
    });

    assert.equal(response.status, 404);
    const body = await response.json();
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 0);
  });
});

test("DELETE /api/practices/999 answers 404 with a JSON error body", async () => {
  await withServer(snapshot, async (base) => {
    const response = await fetch(`${base}/api/practices/999`, { method: "DELETE" });

    assert.equal(response.status, 404);
    const body = await response.json();
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 0);
  });
});

// Delivery marking: POST /api/deliveries. Each case uses a temporary copy of
// the data file, so the real data/lliuraments.json is never written.

// A fixture without the (1, 1) pair, so that pair can be freshly marked.
const deliveryFixture = {
  practices: [
    { id: 1, title: "UDA1 - Markdown", dueDate: "2026-03-15" },
    { id: 2, title: "UDA2 - HTTP APIs", dueDate: "2026-04-01" },
    { id: 3, title: "UDA3 - Testing", dueDate: "2026-05-01" },
  ],
  students: [
    { id: 1, name: "Maria Puig", group: "2DAM" },
    { id: 2, name: "Jordi Ferrer", group: "2DAM" },
  ],
  deliveries: [{ studentId: 2, practiceId: 1, date: "2026-03-12" }],
};

const hasPair = (list, studentId, practiceId) =>
  list.some((delivery) => delivery.studentId === studentId && delivery.practiceId === practiceId);

test("POST /api/deliveries marks a new delivery and persists it", async () => {
  await withServer(deliveryFixture, async (base, dataFile) => {
    const response = await fetch(`${base}/api/deliveries`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId: 1, practiceId: 1, date: "2026-03-10" }),
    });

    assert.equal(response.status, 200);
    const body = await response.json();
    assert.ok(hasPair(body.deliveries, 1, 1), "the answered snapshot contains the delivery");

    // A second read re-reads the file: the delivery was persisted, not cached.
    const reread = await (await fetch(`${base}/api/data`, { cache: "no-store" })).json();
    assert.ok(hasPair(reread.deliveries, 1, 1), "the delivery is re-read from the file");
  });
});

test("POST /api/deliveries marks the same pair twice with 409 and changes nothing", async () => {
  await withServer(deliveryFixture, async (base, dataFile) => {
    const before = await readFile(dataFile, "utf8");
    const payload = JSON.stringify({ studentId: 1, practiceId: 2, date: "2026-03-10" });
    const options = {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
    };

    const first = await fetch(`${base}/api/deliveries`, options);
    assert.equal(first.status, 200);

    const second = await fetch(`${base}/api/deliveries`, options);
    assert.equal(second.status, 409);
    const error = await second.json();
    assert.equal(typeof error.error, "string");
    assert.ok(error.error.length > 0);

    // The pair existed before the second attempt and must not be duplicated.
    const persisted = JSON.parse(await readFile(dataFile, "utf8"));
    assert.equal(
      persisted.deliveries.filter((delivery) => delivery.studentId === 1 && delivery.practiceId === 2).length,
      1,
      "the pair is stored exactly once",
    );
    assert.notEqual(await readFile(dataFile, "utf8"), before, "the first write did change the file");
  });
});

test("POST /api/deliveries with an unknown studentId answers 404 and changes nothing", async () => {
  await withServer(deliveryFixture, async (base, dataFile) => {
    const before = await readFile(dataFile, "utf8");

    const response = await fetch(`${base}/api/deliveries`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId: 999, practiceId: 1, date: "2026-03-10" }),
    });

    assert.equal(response.status, 404);
    const body = await response.json();
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 0);

    assert.equal(await readFile(dataFile, "utf8"), before, "the data file must be unchanged");
  });
});

test("POST /api/deliveries with an unknown practiceId answers 404 and changes nothing", async () => {
  await withServer(deliveryFixture, async (base, dataFile) => {
    const before = await readFile(dataFile, "utf8");

    const response = await fetch(`${base}/api/deliveries`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId: 1, practiceId: 999, date: "2026-03-10" }),
    });

    assert.equal(response.status, 404);
    const body = await response.json();
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 0);

    assert.equal(await readFile(dataFile, "utf8"), before, "the data file must be unchanged");
  });
});

test("POST /api/deliveries with a malformed body answers 400 and changes nothing", async () => {
  await withServer(deliveryFixture, async (base, dataFile) => {
    const before = await readFile(dataFile, "utf8");

    for (const payload of [
      { studentId: 1, practiceId: 2 },
      { studentId: 1, practiceId: 2, date: "31/12/2026" },
    ]) {
      const response = await fetch(`${base}/api/deliveries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      assert.equal(response.status, 400, `${JSON.stringify(payload)} should answer 400`);
      const body = await response.json();
      assert.equal(typeof body.error, "string");
      assert.ok(body.error.length > 0);
    }

    assert.equal(await readFile(dataFile, "utf8"), before, "the data file must be unchanged");
  });
});

// Delivery undo: DELETE /api/deliveries/:studentId/:practiceId.

test("DELETE /api/deliveries/:studentId/:practiceId removes the pair and persists it", async () => {
  await withServer(deliveryFixture, async (base, dataFile) => {
    const response = await fetch(`${base}/api/deliveries/2/1`, { method: "DELETE" });

    assert.equal(response.status, 200);
    const body = await response.json();

    assert.ok(!hasPair(body.deliveries, 2, 1), "the answered snapshot has no delivery for the pair");
    assert.equal(body.deliveries.length, 0, "the fixture's only delivery is gone");
    // The other two arrays are untouched.
    assert.equal(body.students.length, deliveryFixture.students.length);
    assert.equal(body.practices.length, deliveryFixture.practices.length);

    // A second read re-reads the file: the removal was persisted, not cached.
    const reread = await (await fetch(`${base}/api/data`, { cache: "no-store" })).json();
    assert.ok(!hasPair(reread.deliveries, 2, 1), "the pair is gone when the file is re-read");
  });
});

test("DELETE /api/deliveries with an unknown studentId answers 404 and changes nothing", async () => {
  await withServer(deliveryFixture, async (base, dataFile) => {
    const before = await readFile(dataFile, "utf8");

    const response = await fetch(`${base}/api/deliveries/999/1`, { method: "DELETE" });

    assert.equal(response.status, 404);
    const body = await response.json();
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 0);

    assert.equal(await readFile(dataFile, "utf8"), before, "the data file must be unchanged");
  });
});

test("DELETE /api/deliveries with an unknown practiceId answers 404 and changes nothing", async () => {
  await withServer(deliveryFixture, async (base, dataFile) => {
    const before = await readFile(dataFile, "utf8");

    const response = await fetch(`${base}/api/deliveries/1/999`, { method: "DELETE" });

    assert.equal(response.status, 404);
    const body = await response.json();
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 0);

    assert.equal(await readFile(dataFile, "utf8"), before, "the data file must be unchanged");
  });
});

test("DELETE /api/deliveries without a delivery for the pair answers 404 and changes nothing", async () => {
  await withServer(deliveryFixture, async (base, dataFile) => {
    const before = await readFile(dataFile, "utf8");

    // Student 1 and practice 2 both exist, but have no delivery between them.
    const response = await fetch(`${base}/api/deliveries/1/2`, { method: "DELETE" });

    assert.equal(response.status, 404);
    const body = await response.json();
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 0);

    assert.equal(await readFile(dataFile, "utf8"), before, "the data file must be unchanged");
  });
});

test("the real data file is never touched by these tests", async () => {
  assert.ok(existsSync(REAL_DATA_FILE));
  const now = JSON.parse(readFileSync(REAL_DATA_FILE, "utf8"));
  assert.deepEqual(now, snapshot);
});
