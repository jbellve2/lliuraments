// Unit tests for the pure domain logic in webs/lliuraments.js.

import { test } from "node:test";
import assert from "node:assert/strict";

import { cellStatus, deriveStatus, formatDate } from "../webs/lliuraments.js";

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
