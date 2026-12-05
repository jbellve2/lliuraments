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
