// Lliuraments — pure domain logic (no DOM, no fetch, no Node modules).
// Shared by the page (main.js), the server (server.js) and the tests.

/**
 * Derive the display status of one cell of the tracking table.
 *
 * @param {{date: string} | null | undefined} delivery the matching delivery, or null
 * @param {{id: number, title: string, dueDate: string} | undefined} practice
 * @returns {"on-time" | "late"} "late" only when the delivery date is after the due date
 */
export function deriveStatus(delivery, practice) {
  if (!delivery || !practice) return "on-time";
  return String(delivery.date) > String(practice.dueDate) ? "late" : "on-time";
}

/**
 * Display status of a table cell: a cell without a delivery is "pending";
 * otherwise the derived delivery status applies.
 *
 * @param {{date: string} | null | undefined} delivery the matching delivery, or null
 * @param {{id: number, title: string, dueDate: string} | undefined} practice
 * @returns {"pending" | "on-time" | "late"}
 */
export function cellStatus(delivery, practice) {
  if (!delivery) return "pending";
  return deriveStatus(delivery, practice);
}

/**
 * Convert an ISO date "YYYY-MM-DD" to the display format "DD/MM/AAAA".
 *
 * @param {string} isoDate
 * @returns {string}
 */
export function formatDate(isoDate) {
  const [year, month, day] = String(isoDate).split("-");
  return `${day}/${month}/${year}`;
}

/**
 * Validate a student payload coming from the API (create or rename).
 * Both fields must be non-empty strings once trimmed.
 *
 * @param {{name?: unknown, group?: unknown} | null | undefined} payload
 * @returns {string | null} null when valid, otherwise a short English error message
 */
export function validateStudent(payload) {
  const student = payload ?? {};
  if (typeof student.name !== "string" || student.name.trim().length === 0) {
    return "Student name is required.";
  }
  if (typeof student.group !== "string" || student.group.trim().length === 0) {
    return "Student group is required.";
  }
  return null;
}

/**
 * Build a new snapshot without the given student and without any of their
 * deliveries (cascade). The input object is never mutated.
 *
 * @param {{practices: Array, students: Array, deliveries: Array}} data
 * @param {number} studentId
 * @returns {{practices: Array, students: Array, deliveries: Array}} a new object
 */
export function removeStudent(data, studentId) {
  return {
    practices: data.practices,
    students: data.students.filter((student) => student.id !== studentId),
    deliveries: data.deliveries.filter((delivery) => delivery.studentId !== studentId),
  };
}

/**
 * True only for a real calendar date written as "YYYY-MM-DD": "2026-02-30"
 * and "01/04/2026" are both rejected.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
function isIsoDate(value) {
  if (typeof value !== "string") return false;

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;

  const leapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= daysInMonth[month - 1];
}

/**
 * Validate a practice payload coming from the API (create or edit).
 * The title must be a non-empty string once trimmed and the due date must
 * name a real calendar date written as "YYYY-MM-DD".
 *
 * @param {{title?: unknown, dueDate?: unknown} | null | undefined} payload
 * @returns {string | null} null when valid, otherwise a short English error message
 */
export function validatePractice(payload) {
  const practice = payload ?? {};
  if (typeof practice.title !== "string" || practice.title.trim().length === 0) {
    return "Practice title is required.";
  }
  if (!isIsoDate(practice.dueDate)) {
    return "Due date must be a real date written as YYYY-MM-DD.";
  }
  return null;
}

/**
 * Build a new snapshot without the given practice and without any of its
 * deliveries (cascade). The input object is never mutated.
 *
 * @param {{practices: Array, students: Array, deliveries: Array}} data
 * @param {number} practiceId
 * @returns {{practices: Array, students: Array, deliveries: Array}} a new object
 */
export function removePractice(data, practiceId) {
  return {
    practices: data.practices.filter((practice) => practice.id !== practiceId),
    students: data.students,
    deliveries: data.deliveries.filter((delivery) => delivery.practiceId !== practiceId),
  };
}

/**
 * Validate a delivery payload coming from the API (create). The student and
 * practice ids must be integers and the date must name a real calendar date
 * written as "YYYY-MM-DD" (the same rule a practice due date follows).
 *
 * @param {{studentId?: unknown, practiceId?: unknown, date?: unknown} | null | undefined} payload
 * @returns {string | null} null when valid, otherwise a short English error message
 */
export function validateDelivery(payload) {
  const delivery = payload ?? {};
  if (!Number.isInteger(delivery.studentId)) {
    return "Student id must be an integer.";
  }
  if (!Number.isInteger(delivery.practiceId)) {
    return "Practice id must be an integer.";
  }
  if (!isIsoDate(delivery.date)) {
    return "Delivery date must be a real date written as YYYY-MM-DD.";
  }
  return null;
}

/**
 * Build a new snapshot with the given delivery appended to its deliveries.
 * The input object is never mutated.
 *
 * @param {{practices: Array, students: Array, deliveries: Array}} data
 * @param {number} studentId
 * @param {number} practiceId
 * @param {string} date
 * @returns {{practices: Array, students: Array, deliveries: Array}} a new object
 */
export function addDelivery(data, studentId, practiceId, date) {
  const deliveries = Array.isArray(data.deliveries) ? data.deliveries : [];
  return {
    ...data,
    deliveries: [...deliveries, { studentId, practiceId, date }],
  };
}

/**
 * Build a new snapshot without the delivery of the given student/practice
 * pair; every other delivery and both other arrays stay untouched. The input
 * object is never mutated.
 *
 * @param {{practices: Array, students: Array, deliveries: Array}} data
 * @param {number} studentId
 * @param {number} practiceId
 * @returns {{practices: Array, students: Array, deliveries: Array}} a new object
 */
export function removeDelivery(data, studentId, practiceId) {
  const deliveries = Array.isArray(data.deliveries) ? data.deliveries : [];
  return {
    ...data,
    deliveries: deliveries.filter(
      (delivery) => delivery.studentId !== studentId || delivery.practiceId !== practiceId,
    ),
  };
}
