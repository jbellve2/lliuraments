// Unit tests for the pure domain logic in webs/lliuraments.js.

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  addDelivery,
  cellStatus,
  deriveStatus,
  formatDate,
  removeDelivery,
  removePractice,
  removeStudent,
  validateDelivery,
  validatePractice,
  validateStudent,
} from "../webs/lliuraments.js";

const practice = { id: 1, title: "UDA1 - Markdown", dueDate: "2026-03-15" };

test("deriveStatus returns on-time when there is no delivery", () => {
  assert.equal(deriveStatus(null, practice), "on-time");
});

test("deriveStatus returns on-time when the date is before the due date", () => {
  assert.equal(deriveStatus({ studentId: 1, practiceId: 1, date: "2026-03-10" }, practice), "on-time");
});

test("deriveStatus returns on-time on the boundary date === dueDate", () => {
  assert.equal(deriveStatus({ studentId: 1, practiceId: 1, date: "2026-03-15" }, practice), "on-time");
});

test("deriveStatus returns late when the date is after the due date", () => {
  assert.equal(deriveStatus({ studentId: 1, practiceId: 1, date: "2026-03-16" }, practice), "late");
});

// The page renders one badge per cell from cellStatus, so these pin the
// page-level mapping: no delivery must render "Pendent", never "Lliurat".
test("cellStatus returns pending when there is no delivery", () => {
  assert.equal(cellStatus(null, practice), "pending");
  assert.equal(cellStatus(undefined, practice), "pending");
});

test("cellStatus keeps the derived status when there is a delivery", () => {
  assert.equal(cellStatus({ studentId: 1, practiceId: 1, date: "2026-03-10" }, practice), "on-time");
  assert.equal(cellStatus({ studentId: 1, practiceId: 1, date: "2026-03-16" }, practice), "late");
});

test("formatDate splits day, month and year", () => {
  assert.equal(formatDate("2026-03-05"), "05/03/2026");
});

test("formatDate keeps zero padding", () => {
  assert.equal(formatDate("2026-01-01"), "01/01/2026");
  assert.equal(formatDate("2026-11-30"), "30/11/2026");
});

// validateStudent: null when valid, a short English error string otherwise.
test("validateStudent accepts a complete payload", () => {
  assert.equal(validateStudent({ name: "Maria Puig", group: "2DAM" }), null);
});

test("validateStudent rejects an empty or whitespace-only name", () => {
  assert.equal(typeof validateStudent({ name: "", group: "2DAM" }), "string");
  assert.equal(typeof validateStudent({ name: "   ", group: "2DAM" }), "string");
});

test("validateStudent rejects a missing group", () => {
  assert.equal(typeof validateStudent({ name: "Maria" }), "string");
  assert.equal(typeof validateStudent({ name: "Maria", group: "" }), "string");
});

test("validateStudent rejects non-string fields", () => {
  assert.equal(typeof validateStudent({ name: 42, group: "2DAM" }), "string");
  assert.equal(typeof validateStudent({ name: "Maria", group: 42 }), "string");
});

// removeStudent: a new snapshot without the student and their deliveries.
const fixture = {
  practices: [{ id: 1, title: "UDA1", dueDate: "2026-03-15" }],
  students: [
    { id: 1, name: "Maria Puig", group: "2DAM" },
    { id: 2, name: "Jordi Ferrer", group: "2DAM" },
  ],
  deliveries: [
    { studentId: 1, practiceId: 1, date: "2026-03-10" },
    { studentId: 2, practiceId: 1, date: "2026-03-12" },
  ],
};

test("removeStudent removes the student and cascades only their deliveries", () => {
  const result = removeStudent(fixture, 1);

  assert.deepEqual(result.students.map((student) => student.id), [2]);
  assert.deepEqual(result.deliveries, [{ studentId: 2, practiceId: 1, date: "2026-03-12" }]);
  assert.notEqual(result, fixture, "the result must be a new object");
});

test("removeStudent does not mutate the input", () => {
  const before = structuredClone(fixture);
  removeStudent(fixture, 1);
  assert.deepEqual(fixture, before);
});

// validatePractice: null when valid, a short English error string otherwise.
test("validatePractice accepts a complete payload", () => {
  assert.equal(validatePractice({ title: "UDA4", dueDate: "2026-04-01" }), null);
});

test("validatePractice rejects an empty or missing title", () => {
  assert.equal(typeof validatePractice({ title: "", dueDate: "2026-04-01" }), "string");
  assert.equal(typeof validatePractice({ title: "   ", dueDate: "2026-04-01" }), "string");
  assert.equal(typeof validatePractice({ dueDate: "2026-04-01" }), "string");
});

test("validatePractice rejects a non-string title", () => {
  assert.equal(typeof validatePractice({ title: 42, dueDate: "2026-04-01" }), "string");
});

test("validatePractice rejects a due date that is not written YYYY-MM-DD", () => {
  assert.equal(typeof validatePractice({ title: "UDA4", dueDate: "01/04/2026" }), "string");
  assert.equal(typeof validatePractice({ title: "UDA4", dueDate: "2026-4-1" }), "string");
  assert.equal(typeof validatePractice({ title: "UDA4" }), "string");
});

test("validatePractice rejects a due date that is not a real calendar day", () => {
  assert.equal(typeof validatePractice({ title: "UDA4", dueDate: "2026-02-30" }), "string");
  assert.equal(typeof validatePractice({ title: "UDA4", dueDate: "2026-02-29" }), "string");
  assert.equal(typeof validatePractice({ title: "UDA4", dueDate: "2026-13-01" }), "string");
  // 2026 is not a leap year, so 28/02 is the last real day of February.
  assert.equal(validatePractice({ title: "UDA4", dueDate: "2026-02-28" }), null);
});

// removePractice: a new snapshot without the practice and its deliveries.
const practiceFixture = {
  practices: [
    { id: 1, title: "UDA1", dueDate: "2026-03-15" },
    { id: 2, title: "UDA2", dueDate: "2026-04-01" },
  ],
  students: [
    { id: 1, name: "Maria Puig", group: "2DAM" },
    { id: 2, name: "Jordi Ferrer", group: "2DAM" },
  ],
  deliveries: [
    { studentId: 1, practiceId: 1, date: "2026-03-10" },
    { studentId: 1, practiceId: 2, date: "2026-03-20" },
    { studentId: 2, practiceId: 2, date: "2026-03-22" },
  ],
};

test("removePractice removes the practice and cascades only its deliveries", () => {
  const result = removePractice(practiceFixture, 2);

  assert.deepEqual(result.practices.map((practice) => practice.id), [1]);
  assert.deepEqual(result.deliveries, [{ studentId: 1, practiceId: 1, date: "2026-03-10" }]);
  assert.deepEqual(result.students, practiceFixture.students, "the students are untouched");
  assert.notEqual(result, practiceFixture, "the result must be a new object");
});

test("removePractice does not mutate the input", () => {
  const before = structuredClone(practiceFixture);
  removePractice(practiceFixture, 2);
  assert.deepEqual(practiceFixture, before);
});

// validateDelivery: null when valid, a short English error string otherwise.
test("validateDelivery accepts a complete payload", () => {
  assert.equal(validateDelivery({ studentId: 1, practiceId: 1, date: "2026-03-10" }), null);
});

test("validateDelivery rejects a missing or malformed date", () => {
  assert.equal(typeof validateDelivery({ studentId: 1, practiceId: 1 }), "string");
  assert.equal(typeof validateDelivery({ studentId: 1, practiceId: 1, date: "01/04/2026" }), "string");
  assert.equal(typeof validateDelivery({ studentId: 1, practiceId: 1, date: "2026-02-30" }), "string");
});

test("validateDelivery rejects a non-integer or missing studentId", () => {
  assert.equal(typeof validateDelivery({ studentId: "1", practiceId: 1, date: "2026-03-10" }), "string");
  assert.equal(typeof validateDelivery({ studentId: 1.5, practiceId: 1, date: "2026-03-10" }), "string");
  assert.equal(typeof validateDelivery({ practiceId: 1, date: "2026-03-10" }), "string");
});

test("validateDelivery rejects a non-integer or missing practiceId", () => {
  assert.equal(typeof validateDelivery({ studentId: 1, practiceId: "2", date: "2026-03-10" }), "string");
  assert.equal(typeof validateDelivery({ studentId: 1, date: "2026-03-10" }), "string");
});

// addDelivery: a new snapshot with the delivery appended, the input untouched.
test("addDelivery appends the delivery and keeps the other arrays", () => {
  const result = addDelivery(fixture, 2, 3, "2026-03-10");

  assert.deepEqual(result.deliveries.at(-1), { studentId: 2, practiceId: 3, date: "2026-03-10" });
  assert.equal(result.deliveries.length, fixture.deliveries.length + 1);
  assert.deepEqual(result.practices, fixture.practices, "the practices are untouched");
  assert.deepEqual(result.students, fixture.students, "the students are untouched");
  assert.notEqual(result, fixture, "the result must be a new object");
});

test("addDelivery does not mutate the input", () => {
  const before = structuredClone(fixture);
  addDelivery(fixture, 2, 3, "2026-03-10");
  assert.deepEqual(fixture, before);
});

// removeDelivery: a new snapshot without the pair's delivery, the rest untouched.
test("removeDelivery removes only the pair's delivery", () => {
  const result = removeDelivery(fixture, 1, 1);

  assert.deepEqual(result.deliveries, [{ studentId: 2, practiceId: 1, date: "2026-03-12" }]);
  assert.deepEqual(result.practices, fixture.practices, "the practices are untouched");
  assert.deepEqual(result.students, fixture.students, "the students are untouched");
  assert.notEqual(result, fixture, "the result must be a new object");
});

test("removeDelivery keeps the deliveries when the pair has no delivery", () => {
  const result = removeDelivery(fixture, 2, 3);

  assert.deepEqual(result.deliveries, fixture.deliveries, "the deliveries are unchanged");
});

test("removeDelivery does not mutate the input", () => {
  const before = structuredClone(fixture);
  removeDelivery(fixture, 1, 1);
  assert.deepEqual(fixture, before);
});
