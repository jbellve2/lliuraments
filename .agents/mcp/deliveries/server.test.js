import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addDelivery,
  isValidDate,
  listLate,
  listPending,
  removeDelivery,
  serializeData,
  validateAddDelivery,
  validateRemoveDelivery,
} from "./server.js";

function sampleData() {
  return {
    practices: [
      { id: 1, title: "UDA1 - Markdown", dueDate: "2026-10-15" },
      { id: 2, title: "UDA2 - HTTP APIs", dueDate: "2026-11-10" },
      { id: 3, title: "UDA3 - Testing", dueDate: "2026-12-20" },
    ],
    students: [
      { id: 1, name: "Maria Puig", group: "2DAM" },
      { id: 2, name: "Joan Serra", group: "1DAW" },
    ],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-10-12" },
      { studentId: 2, practiceId: 2, date: "2026-11-08" },
    ],
  };
}

test("listPending returns each student's undelivered practices", () => {
  const result = listPending(sampleData());

  assert.deepEqual(result, [
    {
      studentId: 1,
      name: "Maria Puig",
      group: "2DAM",
      pendingPractices: [
        { id: 2, title: "UDA2 - HTTP APIs", dueDate: "2026-11-10" },
        { id: 3, title: "UDA3 - Testing", dueDate: "2026-12-20" },
      ],
    },
    {
      studentId: 2,
      name: "Joan Serra",
      group: "1DAW",
      pendingPractices: [
        { id: 1, title: "UDA1 - Markdown", dueDate: "2026-10-15" },
        { id: 3, title: "UDA3 - Testing", dueDate: "2026-12-20" },
      ],
    },
  ]);
});

test("listPending filters students by group", () => {
  const result = listPending(sampleData(), "2DAM");

  assert.deepEqual(
    result.map((student) => student.name),
    ["Maria Puig"],
  );
  assert.deepEqual(
    result[0].pendingPractices.map((practice) => practice.id),
    [2, 3],
  );
  assert.deepEqual(listPending(sampleData(), "unknown"), []);
});

test("listPending does not mutate the input data", () => {
  const data = sampleData();
  const before = structuredClone(data);

  listPending(data);
  listPending(data, "2DAM");

  assert.deepEqual(data, before);
});

function lateSampleData() {
  return {
    practices: [
      { id: 1, title: "UDA1 - Markdown", dueDate: "2026-10-15" },
      { id: 2, title: "UDA2 - HTTP APIs", dueDate: "2026-11-10" },
      { id: 3, title: "UDA3 - Testing", dueDate: "2026-12-20" },
    ],
    students: [
      { id: 1, name: "Maria Puig", group: "2DAM" },
      { id: 2, name: "Joan Serra", group: "1DAW" },
    ],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-10-18" }, // late by 3 days
      { studentId: 2, practiceId: 2, date: "2026-11-10" }, // on time
      { studentId: 1, practiceId: 99, date: "2026-11-01" }, // unknown practice
      { studentId: 99, practiceId: 1, date: "2026-11-01" }, // unknown student
    ],
  };
}

test("listLate returns only deliveries made after the due date", () => {
  const result = listLate(lateSampleData());

  assert.deepEqual(result, [
    {
      studentId: 1,
      name: "Maria Puig",
      group: "2DAM",
      practiceId: 1,
      title: "UDA1 - Markdown",
      dueDate: "2026-10-15",
      date: "2026-10-18",
      daysLate: 3,
    },
  ]);
});

test("listLate excludes on-time deliveries and pending practices", () => {
  const data = lateSampleData();
  // Practice 3 has no delivery at all (pending), practice 2 is on time.
  const result = listLate(data);

  assert.deepEqual(
    result.map((entry) => entry.practiceId),
    [1],
  );
  assert.equal(
    result.some((entry) => entry.date === entry.dueDate),
    false,
  );
});

test("listLate skips deliveries referencing unknown student or practice ids", () => {
  const result = listLate(lateSampleData());

  assert.equal(result.length, 1);
  assert.equal(result[0].studentId, 1);
  assert.equal(result[0].practiceId, 1);
});

test("listLate does not mutate the input data", () => {
  const data = lateSampleData();
  const before = structuredClone(data);

  listLate(data);

  assert.deepEqual(data, before);
});

test("isValidDate accepts real dates in YYYY-MM-DD format", () => {
  assert.equal(isValidDate("2026-12-14"), true);
  assert.equal(isValidDate("2024-02-29"), true);
});

test("isValidDate rejects malformed and impossible dates", () => {
  assert.equal(isValidDate("14/12/2026"), false);
  assert.equal(isValidDate("2026-2-3"), false);
  assert.equal(isValidDate("2026-02-30"), false);
  assert.equal(isValidDate("2026-13-01"), false);
  assert.equal(isValidDate("not a date"), false);
  assert.equal(isValidDate(20261214), false);
});

test("validateAddDelivery accepts a valid new delivery", () => {
  assert.deepEqual(
    validateAddDelivery(sampleData(), {
      studentId: 1,
      practiceId: 2,
      date: "2026-11-05",
    }),
    { ok: true },
  );
});

test("validateAddDelivery rejects an unknown student", () => {
  const result = validateAddDelivery(sampleData(), {
    studentId: 99,
    practiceId: 2,
    date: "2026-11-05",
  });

  assert.equal(result.ok, false);
  assert.match(result.error, /Student with id 99 does not exist/);
});

test("validateAddDelivery rejects an unknown practice", () => {
  const result = validateAddDelivery(sampleData(), {
    studentId: 1,
    practiceId: 99,
    date: "2026-11-05",
  });

  assert.equal(result.ok, false);
  assert.match(result.error, /Practice with id 99 does not exist/);
});

test("validateAddDelivery rejects an invalid date", () => {
  const badFormat = validateAddDelivery(sampleData(), {
    studentId: 1,
    practiceId: 2,
    date: "05/11/2026",
  });
  const impossibleDate = validateAddDelivery(sampleData(), {
    studentId: 1,
    practiceId: 2,
    date: "2026-02-30",
  });

  assert.equal(badFormat.ok, false);
  assert.match(badFormat.error, /Invalid date/);
  assert.match(badFormat.error, /YYYY-MM-DD/);
  assert.equal(impossibleDate.ok, false);
  assert.match(impossibleDate.error, /Invalid date/);
});

test("validateAddDelivery rejects a duplicate delivery", () => {
  const result = validateAddDelivery(sampleData(), {
    studentId: 1,
    practiceId: 1,
    date: "2026-10-10",
  });

  assert.equal(result.ok, false);
  assert.match(result.error, /already delivered practice 1/);
});

test("addDelivery appends the delivery without mutating the input", () => {
  const data = sampleData();
  const before = structuredClone(data);

  const updated = addDelivery(data, {
    studentId: 1,
    practiceId: 2,
    date: "2026-11-05",
  });

  assert.deepEqual(data, before);
  assert.notEqual(updated, data);
  assert.notEqual(updated.deliveries, data.deliveries);
  assert.deepEqual(updated.deliveries, [
    ...before.deliveries,
    { studentId: 1, practiceId: 2, date: "2026-11-05" },
  ]);
  assert.deepEqual(updated.students, before.students);
  assert.deepEqual(updated.practices, before.practices);
});

test("addDelivery throws and leaves the data unchanged on error", () => {
  const data = sampleData();
  const before = structuredClone(data);

  assert.throws(
    () =>
      addDelivery(data, {
        studentId: 99,
        practiceId: 2,
        date: "2026-11-05",
      }),
    /Student with id 99 does not exist/,
  );
  assert.throws(
    () =>
      addDelivery(data, {
        studentId: 1,
        practiceId: 1,
        date: "2026-10-10",
      }),
    /already delivered/,
  );
  assert.deepEqual(data, before);
});

test("validateRemoveDelivery accepts an existing delivery", () => {
  assert.deepEqual(validateRemoveDelivery(sampleData(), { studentId: 1, practiceId: 1 }), {
    ok: true,
  });
});

test("validateRemoveDelivery rejects a missing delivery", () => {
  const result = validateRemoveDelivery(sampleData(), {
    studentId: 1,
    practiceId: 3,
  });

  assert.equal(result.ok, false);
  assert.match(result.error, /No delivery exists for student 1 and practice 3/);
});

test("removeDelivery deletes only the matching delivery without mutating input", () => {
  const data = sampleData();
  const before = structuredClone(data);

  const updated = removeDelivery(data, { studentId: 1, practiceId: 1 });

  assert.deepEqual(data, before);
  assert.notEqual(updated.deliveries, data.deliveries);
  assert.deepEqual(updated.deliveries, [
    { studentId: 2, practiceId: 2, date: "2026-11-08" },
  ]);
});

test("removeDelivery throws when the delivery does not exist", () => {
  const data = sampleData();

  assert.throws(
    () => removeDelivery(data, { studentId: 2, practiceId: 1 }),
    /No delivery exists for student 2 and practice 1/,
  );
});

test("serializeData writes JSON with two-space indentation and a newline", () => {
  const data = sampleData();

  assert.equal(serializeData(data), `${JSON.stringify(data, null, 2)}\n`);
  assert.match(serializeData(data), /\n  "practices": \[/);
});
