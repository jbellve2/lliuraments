// Unit tests for the pure domain logic in webs/lliuraments.js.

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  addDelivery,
  cellStatus,
  countByStudent,
  deriveStatus,
  filterStudentsByName,
  formatDate,
  practiceStats,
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

// A four-practice fixture: student 1 delivers practice 1 on the due date
// (boundary), practice 2 late and practice 3 on the due date again, and has
// practice 4 pending. Student 4 has delivered nothing at all.
const summaryFixture = {
  practices: [
    { id: 1, title: "UDA1", dueDate: "2026-03-10" },
    { id: 2, title: "UDA2", dueDate: "2026-03-15" },
    { id: 3, title: "UDA3", dueDate: "2026-03-15" },
    { id: 4, title: "UDA4", dueDate: "2026-03-25" },
  ],
  students: [
    { id: 1, name: "Maria Puig", group: "2DAM" },
    { id: 2, name: "Jordi Ferrer", group: "2DAM" },
    { id: 3, name: "Aina Rovira", group: "2DAM" },
    { id: 4, name: "Pau Serrat", group: "2DAM" },
  ],
  deliveries: [
    { studentId: 1, practiceId: 1, date: "2026-03-10" },
    { studentId: 1, practiceId: 2, date: "2026-03-20" },
    { studentId: 1, practiceId: 3, date: "2026-03-15" },
    { studentId: 2, practiceId: 1, date: "2026-03-08" },
  ],
};

// countByStudent: the same three counts the summary column shows per row.
test("countByStudent counts on-time, late and pending practices", () => {
  assert.deepEqual(countByStudent(summaryFixture, 1), { onTime: 2, late: 1, pending: 1 });
});

test("countByStudent counts the boundary date === dueDate as on-time", () => {
  const onlyBoundary = {
    practices: [{ id: 1, title: "UDA1", dueDate: "2026-03-15" }],
    students: [{ id: 1, name: "Maria Puig", group: "2DAM" }],
    deliveries: [{ studentId: 1, practiceId: 1, date: "2026-03-15" }],
  };

  assert.deepEqual(countByStudent(onlyBoundary, 1), { onTime: 1, late: 0, pending: 0 });
});

test("countByStudent counts every practice as pending for a student with no deliveries", () => {
  assert.deepEqual(countByStudent(summaryFixture, 4), { onTime: 0, late: 0, pending: 4 });
});

test("countByStudent answers three zeros without practices or deliveries", () => {
  assert.deepEqual(countByStudent({ practices: [], students: [], deliveries: [] }, 1), {
    onTime: 0,
    late: 0,
    pending: 0,
  });
});

test("countByStudent agrees with cellStatus for every cell of a row", () => {
  // The summary and the cells are drawn from the same rules, so a delivery
  // undone in the table is counted as pending again in the same redraw.
  for (const student of summaryFixture.students) {
    const counts = countByStudent(summaryFixture, student.id);
    const statuses = summaryFixture.practices.map((practice) =>
      cellStatus(
        summaryFixture.deliveries.find(
          (delivery) => delivery.studentId === student.id && delivery.practiceId === practice.id,
        ) ?? null,
        practice,
      ),
    );

    assert.equal(counts.onTime, statuses.filter((status) => status === "on-time").length);
    assert.equal(counts.late, statuses.filter((status) => status === "late").length);
    assert.equal(counts.pending, statuses.filter((status) => status === "pending").length);
  }
});

// practiceStats: the percentage of students who delivered and the days left.
test("practiceStats gives the percentage of students who delivered", () => {
  assert.deepEqual(practiceStats(summaryFixture, summaryFixture.practices[1], "2026-03-10"), {
    percent: 25,
    daysLeft: 5,
  });
});

test("practiceStats gives 100 when every student delivered and 0 without students", () => {
  const everyone = {
    practices: [{ id: 1, title: "UDA1", dueDate: "2026-03-15" }],
    students: [
      { id: 1, name: "Maria Puig", group: "2DAM" },
      { id: 2, name: "Jordi Ferrer", group: "2DAM" },
    ],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-03-10" },
      { studentId: 2, practiceId: 1, date: "2026-03-11" },
    ],
  };

  assert.deepEqual(practiceStats(everyone, everyone.practices[0], "2026-03-10"), {
    percent: 100,
    daysLeft: 5,
  });
  assert.deepEqual(practiceStats({ ...everyone, students: [] }, everyone.practices[0], "2026-03-10"), {
    percent: 0,
    daysLeft: 5,
  });
});

test("practiceStats counts the days left as calendar days", () => {
  const practice = { id: 1, title: "UDA1", dueDate: "2026-03-15" };

  // The month changes between today and the due date, so a comparison based
  // on the raw date strings would be wrong here.
  assert.deepEqual(practiceStats(summaryFixture, practice, "2026-02-28"), {
    percent: 50,
    daysLeft: 15,
  });
  // The due date is today: nothing is left.
  assert.equal(practiceStats(summaryFixture, practice, "2026-03-15").daysLeft, 0);
  // And a due date that has passed counts backwards.
  assert.equal(practiceStats(summaryFixture, practice, "2026-03-20").daysLeft, -5);
});

// filterStudentsByName: the page's name filter, a pure presentation rule.
const filterFixture = [
  { id: 1, name: "Maria Puig", group: "2DAM" },
  { id: 2, name: "Joan Serra", group: "2DAM" },
  { id: 3, name: "maria López", group: "1DAW" },
];

test("filterStudentsByName matches case-insensitively as a substring", () => {
  const result = filterStudentsByName(filterFixture, "maria");

  assert.deepEqual(result.map((student) => student.id), [1, 3]);
  assert.ok(!result.some((student) => student.id === 2), "Joan Serra does not match");
});

test("filterStudentsByName trims the query and matches partial and full names", () => {
  assert.deepEqual(
    filterStudentsByName(filterFixture, " Puig ").map((student) => student.id),
    [1],
  );
  assert.deepEqual(
    filterStudentsByName(filterFixture, "Maria Puig").map((student) => student.id),
    [1],
  );
});

test("filterStudentsByName returns every student for an empty or whitespace-only query", () => {
  const empty = filterStudentsByName(filterFixture, "");
  const whitespace = filterStudentsByName(filterFixture, "   ");

  assert.deepEqual(empty.map((student) => student.id), [1, 2, 3]);
  assert.deepEqual(whitespace.map((student) => student.id), [1, 2, 3]);
  assert.notEqual(empty, filterFixture, "the result must be a new array");
  assert.notEqual(whitespace, filterFixture, "the result must be a new array");
});

test("filterStudentsByName returns an empty array when nobody matches", () => {
  assert.deepEqual(filterStudentsByName(filterFixture, "zzz"), []);
});

test("filterStudentsByName does not mutate the input array or its students", () => {
  const before = structuredClone(filterFixture);

  filterStudentsByName(filterFixture, "maria");
  filterStudentsByName(filterFixture, "");
  filterStudentsByName(filterFixture, "zzz");

  assert.deepEqual(filterFixture, before);
});
