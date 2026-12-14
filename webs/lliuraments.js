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
 * Count the practices a student has delivered on time, delivered late and
 * still has pending. The pairs are looked up exactly like the table looks a
 * cell up (one delivery per student/practice pair, the last one wins), so the
 * counts can never disagree with what the row shows.
 *
 * @param {{practices: Array, students: Array, deliveries: Array}} data
 * @param {number} studentId
 * @returns {{onTime: number, late: number, pending: number}} all zeros when
 *          the student has no delivery or there are no practices
 */
export function countByStudent(data, studentId) {
  const practices = Array.isArray(data.practices) ? data.practices : [];
  const deliveries = Array.isArray(data.deliveries) ? data.deliveries : [];

  const byPractice = new Map();
  for (const delivery of deliveries) {
    if (delivery.studentId === studentId) byPractice.set(delivery.practiceId, delivery);
  }

  const counts = { onTime: 0, late: 0, pending: 0 };
  for (const practice of practices) {
    const status = cellStatus(byPractice.get(practice.id) ?? null, practice);
    if (status === "pending") counts.pending += 1;
    else if (status === "late") counts.late += 1;
    else counts.onTime += 1;
  }

  return counts;
}

/**
 * The students whose name contains the trimmed query as a case-insensitive
 * substring. An empty or whitespace-only query matches every student. The
 * result is always a new array and the input array and its student objects
 * are never mutated.
 *
 * @param {Array<{name: string}>} students
 * @param {string} query
 * @returns {Array<{name: string}>} a new array with the matching students
 */
export function filterStudentsByName(students, query) {
  const list = Array.isArray(students) ? students : [];
  const trimmed = String(query ?? "").trim().toLowerCase();
  if (trimmed === "") return [...list];
  return list.filter((student) =>
    String(student.name ?? "").toLowerCase().includes(trimmed),
  );
}

/**
 * Whole calendar days from one "YYYY-MM-DD" date to another, counted as dates
 * rather than as clock time so the result never depends on a time zone.
 *
 * @param {string} from the earlier date, or the same date
 * @param {string} to the later date
 * @returns {number}
 */
function daysBetween(from, to) {
  const toDayNumber = (isoDate) => {
    const [year, month, day] = String(isoDate).split("-").map(Number);
    return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
  };
  return toDayNumber(to) - toDayNumber(from);
}

/**
 * How far along a practice is: the whole percentage of students who already
 * delivered and the days left until its due date, counted from `today`.
 *
 * @param {{practices: Array, students: Array, deliveries: Array}} data
 * @param {{id: number, title: string, dueDate: string}} practice
 * @param {string} today "YYYY-MM-DD"
 * @returns {{percent: number, daysLeft: number}} percent is 0 when there are
 *          no students and 100 when every student delivered; daysLeft is
 *          negative once the due date has passed and 0 on the due date
 */
export function practiceStats(data, practice, today) {
  const students = Array.isArray(data.students) ? data.students : [];
  const deliveries = Array.isArray(data.deliveries) ? data.deliveries : [];

  const delivered = students.filter((student) =>
    deliveries.some((delivery) => delivery.studentId === student.id && delivery.practiceId === practice.id),
  ).length;

  // Truncated, so a practice nobody delivered is 0% and a full one is exactly 100%.
  const percent = students.length === 0 ? 0 : Math.floor((delivered / students.length) * 100);

  return { percent, daysLeft: daysBetween(today, practice.dueDate) };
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
