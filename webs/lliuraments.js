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
