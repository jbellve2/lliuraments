/**
 * Logic for the Lliuraments board.
 *
 * The functions above the renderers are DOM-free and take their data as a
 * parameter, so a test can hand them fixture data instead of
 * `data/lliuraments.json`. No pure function in this file reads `document`,
 * `window`, `localStorage` or `fetch`; `renderPracticeList`,
 * `renderStatusTables`, `renderStudentSummary` and `loadPractices` below are
 * the only DOM code, and they call the pure functions with data they are
 * handed. `loadPractices` takes the loader that reads the data file as a
 * parameter, so a test can hand it a fixture loader instead of `fetch`.
 */

/**
 * Sort practices by their due date, earliest first.
 *
 * The list arrives as a parameter (the loader passes the `practices` array it
 * parsed out of `data/lliuraments.json`), so this function reads no file,
 * global or DOM object. A practice with no `dueDate` sorts last, so an
 * undated practice never pushes a dated one up the list; equal dates keep
 * their input order.
 *
 * @param {Array<{id?: string, dueDate?: string}>} [practices] practices as
 *        read from `data/lliuraments.json`; a missing or empty array yields
 *        an empty result.
 * @returns {Array<{id?: string, dueDate?: string}>} a new array, the input
 *          array is never modified.
 */
export function sortByDueDate(practices) {
  if (!Array.isArray(practices)) return [];

  // `noDueDate` sorts after every real date, so an undated practice cannot
  // jump above a dated one; `''` would sort before all of them.
  const noDueDate = '\uffff';

  return [...practices].sort((a, b) => {
    const left = a?.dueDate ?? noDueDate;
    const right = b?.dueDate ?? noDueDate;
    return left < right ? -1 : left > right ? 1 : 0;
  });
}

/**
 * Tell whether a delivery date falls after the practice's due date.
 *
 * Both dates are compared as calendar days: `Date.parse` reads a plain
 * `YYYY-MM-DD` as UTC midnight, so a delivery on the due date is on time and
 * only a later day counts as late, whatever the machine's time zone. A
 * missing or unparseable date has nothing to compare against, so it is never
 * called late; the caller decides what to show for it.
 *
 * @param {string} [date] the delivery date, e.g. `'2026-11-05'`.
 * @param {string} [dueDate] the practice's due date, e.g. `'2026-11-05'`.
 * @returns {boolean} `true` only when `date` is after `dueDate`.
 */
export function isLate(date, dueDate) {
  if (typeof date !== 'string' || typeof dueDate !== 'string') return false;

  const delivered = Date.parse(date);
  const due = Date.parse(dueDate);

  if (Number.isNaN(delivered) || Number.isNaN(due)) return false;

  return delivered > due;
}

/**
 * Work out the delivery status of one student's attempt at one practice.
 *
 * The status is derived from the delivery date and the practice's `dueDate`;
 * it is never read from the data file. A student/practice pair with no
 * delivery, or with a delivery whose `date` is missing or empty, is
 * `pending`; a delivery on or before the due date is `delivered`; a later
 * one is `late`. A pair whose delivery date cannot be parsed is `invalid`,
 * so a bad date is reported instead of quietly counted as on time.
 *
 * @param {{date?: string}} [delivery] the delivery for this pair, or `null`.
 * @param {{dueDate?: string}} [practice] the practice being attempted. With
 *        no usable `dueDate` there is nothing to compare against, so a
 *        delivery for it is reported as `invalid`.
 * @returns {'delivered'|'late'|'pending'|'invalid'} exactly one status.
 */
export function deliveryStatus(delivery, practice) {
  const date = delivery?.date;

  if (date === undefined || date === null || date === '') return 'pending';
  if (Number.isNaN(Date.parse(date))) return 'invalid';

  const dueDate = practice?.dueDate;

  if (dueDate === undefined || dueDate === null || dueDate === '') return 'invalid';
  if (Number.isNaN(Date.parse(dueDate))) return 'invalid';

  return isLate(date, dueDate) ? 'late' : 'delivered';
}

/**
 * The one attempt of one student that counts, out of several deliveries.
 *
 * A resubmission is the attempt that counts, so the later `date` wins over the
 * earlier one however the two are ordered in the file, and a delivery with no
 * usable date never replaces one that has a date. Both `studentStatuses` and
 * `summary` count through here, so the two views of the same record cannot
 * drift apart.
 *
 * @param {Array<{studentId?: string, practiceId?: string, date?: string}>} deliveries
 *        the deliveries to choose between, already narrowed down to one student
 *        and one practice.
 * @returns {{studentId?: string, practiceId?: string, date?: string}|null} the
 *          delivery that counts, or `null` when none of them can be dated.
 */
function latestAttempt(deliveries) {
  let kept = null;

  for (const delivery of deliveries) {
    if (!isParsable(delivery?.date)) continue;

    if (!kept || delivery.date > kept.date) kept = delivery;
  }

  return kept;
}

/**
 * Whether a delivery carries a date that can be read.
 *
 * @param {string} [date] the delivery date, e.g. `'2026-11-05'`.
 * @returns {boolean} `true` for a non-empty, parsable date.
 */
function isParsable(date) {
  return typeof date === 'string' && date !== '' && !Number.isNaN(Date.parse(date));
}

/**
 * Build one row per student for one practice, with the status of each.
 *
 * The flat `deliveries` array is filtered down to the practice, so a student
 * with no delivery for it is `pending`. A practice with no usable `dueDate`
 * cannot date a delivery, so a delivery for it is reported as `invalid`
 * rather than guessed as on time.
 *
 * @param {{students?: Array<{id: string, name?: string}>, practices?: Array<{id: string, dueDate?: string}>, deliveries?: Array<{studentId: string, practiceId: string, date?: string}>} data} data
 *        the whole data file, as parsed from `data/lliuraments.json`.
 * @param {string} practiceId the practice the rows are built for.
 * @returns {Array<{studentId: string, studentName: string, practiceId: string, status: string, date: string|null}>}
 */
export function studentStatuses(data, practiceId) {
  const students = Array.isArray(data?.students) ? data.students : [];
  const practices = Array.isArray(data?.practices) ? data.practices : [];
  const deliveries = Array.isArray(data?.deliveries) ? data.deliveries : [];

  const practice = practices.find((item) => item?.id === practiceId) ?? null;

  const attempts = new Map();

  for (const student of students) {
    const own = deliveries.filter((delivery) => delivery?.studentId === student?.id);

    const attempt = latestAttempt(own.filter((delivery) => delivery?.practiceId === practiceId));

    if (attempt) attempts.set(student?.id, attempt);
  }

  return students.map((student) => {
    const delivery = attempts.get(student?.id) ?? null;

    return {
      studentId: student?.id ?? '',
      studentName: student?.name ?? student?.id ?? '',
      practiceId: practiceId,
      status: deliveryStatus(delivery, practice),
      date: delivery?.date ?? null,
    };
  });
}

/**
 * Readable label for a status cell, beside its colour.
 *
 * @param {{status: string, date: string|null}} row one row from `studentStatuses`.
 * @returns {string} e.g. `'check date (2026-10-20)'` for an undated delivery.
 */
export function statusLabel(row) {
  if (row.status !== 'invalid') return row.status;

  // `invalid` means the date itself cannot be read or compared, so say so and
  // quote the value instead of leaving the cell on the word alone.
  return row.date ? `check date (${row.date})` : 'check date';
}

/**
 * Count one student's deliveries as delivered, late and pending.
 *
 * The status is derived from each delivery's `date` and the practice's
 * `dueDate` through `deliveryStatus`, so a practice with no delivery, or one
 * whose `date` is missing or empty, counts as pending. The three counts always
 * add up to `total`, the number of practices counted: a student with no
 * delivery at all reports every practice as pending, and one with a complete
 * record reports no pending practice. A delivery whose date cannot be read
 * counts as pending too, so a bad date is never quietly counted as on time.
 *
 * @param {{id?: string, name?: string}} [student] the student being counted.
 * @param {Array<{studentId?: string, practiceId?: string, date?: string}>} [deliveries]
 *        the whole flat delivery list, as read from `data/lliuraments.json`;
 *        deliveries for other students are ignored. When a student has two
 *        deliveries for one practice, the later `date` is the one that counts.
 * @param {Array<{id?: string, dueDate?: string}>} [practices] the practices to
 *        count, normally the whole module. A delivery for a practice that is
 *        not in this list is not counted.
 * @returns {{delivered: number, late: number, pending: number, total: number}}
 *          the three counts plus `total`, which is their sum.
 */
export function summary(student, deliveries, practices) {
  const all = Array.isArray(deliveries) ? deliveries : [];
  const practiceList = Array.isArray(practices) ? practices : [];

  const counts = { delivered: 0, late: 0, pending: 0, total: practiceList.length };

  // One attempt per practice, the latest date winning over an earlier one
  // however the two are ordered in the file, as `studentStatuses` does.
  const own = all.filter((delivery) => delivery?.studentId === student?.id);

  for (const practice of practiceList) {
    const attempt = latestAttempt(own.filter((delivery) => delivery?.practiceId === practice?.id));

    const status = deliveryStatus(attempt, practice);

    // `invalid` is neither on time nor late, so it joins the pending count and
    // the three counts still add up to the total.
    if (status === 'invalid') {
      counts.pending += 1;
    } else {
      counts[status] += 1;
    }
  }

  return counts;
}

/**
 * Fill the `<ol id="practice-list">` with one `<li>` per practice.
 *
 * DOM code, kept apart from the pure functions above: it renders the order it
 * is handed and never re-sorts. Each item gives the practice's name and its
 * due date, and an undated practice says so instead of showing an empty date.
 *
 * @param {HTMLElement} list the <ol> to fill.
 * @param {Array<{id?: string, name?: string, dueDate?: string}>} practices the
 *        practices, already put in order by `sortByDueDate`.
 */
export function renderPracticeList(list, practices) {
  // `replaceChildren` is what clears the host, and it is the one list method
  // the renderer needs, so a host without it is a host that cannot be filled.
  list.replaceChildren();

  for (const practice of practices) {
    const item = document.createElement('li');
    item.className = 'practice';

    const name = document.createElement('span');
    name.className = 'practice__name';
    name.textContent = practice?.name ?? practice?.id ?? '';

    const due = document.createElement('span');
    due.className = 'practice__due';
    due.textContent = practice?.dueDate ? `due ${practice.dueDate}` : 'no due date';

    item.append(name, due);
    list.append(item);
  }
}

/**
 * Fill one element with one `<table>` per practice, one row per student.
 *
 * DOM code, kept apart from the pure functions above: it only ever receives
 * data already worked out by `sortByDueDate` and `studentStatuses`. Each
 * table has a `<caption>` naming the practice and its due date, plus
 * `scope="col"` on its header cells, and every status cell carries its own
 * text label, so the status never depends on colour alone.
 *
 * @param {HTMLElement} root the element to fill with one <table> per practice.
 * @param {object} data the whole data file, as parsed from the data JSON.
 */
export function renderStatusTables(root, data) {
  root.replaceChildren();

  const practices = sortByDueDate(data?.practices);

  for (const practice of practices) {
    const rows = studentStatuses(data, practice.id);

    const table = document.createElement('table');
    table.className = 'table';

    const caption = document.createElement('caption');
    caption.textContent = practice.dueDate
      ? `${practice.name ?? practice.id} · due ${practice.dueDate}`
      : `${practice.name ?? practice.id} · no due date`;
    table.append(caption);

    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');

    for (const label of ['Student', 'Delivery date', 'Status']) {
      const cell = document.createElement('th');
      cell.scope = 'col';
      cell.textContent = label;
      headRow.append(cell);
    }

    thead.append(headRow);
    table.append(thead);

    const tbody = document.createElement('tbody');

    for (const row of rows) {
      const bodyRow = document.createElement('tr');

      const nameCell = document.createElement('td');
      nameCell.textContent = row.studentName;

      const dateCell = document.createElement('td');
      dateCell.textContent = row.date ?? '—';

      const statusCell = document.createElement('td');
      statusCell.className = `status status--${row.status}`;
      statusCell.textContent = statusLabel(row);

      bodyRow.append(nameCell, dateCell, statusCell);
      tbody.append(bodyRow);
    }

    table.append(tbody);

    root.append(table);
  }
}

/**
 * Fill one element with one row per student, counting their deliveries.
 *
 * DOM code, kept apart from the pure functions above: it only hands `summary`
 * the data it is given. The counts are worked out per student and never read
 * from the data file, so the table stays right when a delivery is added or
 * edited in `data/lliuraments.json`. The row heading is the student's name and
 * every count carries its own text label, so a count never depends on colour
 * alone.
 *
 * @param {HTMLElement} root the element to fill with the summary table.
 * @param {object} data the whole data file, as parsed from the data JSON.
 */
export function renderStudentSummary(root, data) {
  root.replaceChildren();

  const students = Array.isArray(data?.students) ? data.students : [];
  const deliveries = Array.isArray(data?.deliveries) ? data.deliveries : [];
  const practices = sortByDueDate(data?.practices);

  const table = document.createElement('table');
  table.className = 'table';

  const caption = document.createElement('caption');
  caption.textContent = `Per student · ${practices.length} practices`;
  table.append(caption);

  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');

  for (const label of ['Student', 'Delivered', 'Late', 'Pending', 'Total']) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    cell.textContent = label;
    headRow.append(cell);
  }

  thead.append(headRow);
  table.append(thead);

  const tbody = document.createElement('tbody');

  for (const student of students) {
    const counts = summary(student, deliveries, practices);

    const bodyRow = document.createElement('tr');

    const nameCell = document.createElement('th');
    nameCell.scope = 'row';
    nameCell.textContent = student?.name ?? student?.id ?? '';
    bodyRow.append(nameCell);

    for (const status of ['delivered', 'late', 'pending']) {
      const cell = document.createElement('td');
      cell.className = `status status--${status}`;
      cell.textContent = `${counts[status]} ${status}`;
      bodyRow.append(cell);
    }

    const totalCell = document.createElement('td');
    totalCell.textContent = String(counts.total);
    bodyRow.append(totalCell);

    tbody.append(bodyRow);
  }

  table.append(tbody);

  root.append(table);
}

/**
 * Read the data file, parse it and hand the result to the renderers.
 *
 * A missing or malformed file, or one without a `practices` array, shows a
 * visible notice instead of leaving the page blank. Each renderer is guarded on
 * its own, so a panel that fails to render still leaves the others.
 *
 * @param {string} url  where to read `data/lliuraments.json` from.
 * @param {HTMLElement} list  the <ol> to fill with the practice list.
 * @param {HTMLElement} notice  where to show a load error, or `null`.
 * @param {HTMLElement} [tables]  where to render one table per practice.
 * @param {HTMLElement} [summary]  where to render the per-student summary.
 * @param {Function} [loadData]  how to read the file; the page uses the
 *        global `fetch`, a test hands in a loader that returns fixture data.
 */
export async function loadPractices(url, list, notice, tables, summary, loadData = fetch) {
  let data;

  try {
    const response = await loadData(url);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    data = await response.json();
  } catch (error) {
    if (notice) {
      notice.textContent = `Could not load the practice list: ${error.message}`;
      notice.hidden = false;
    }
    return;
  }

  const practices = Array.isArray(data?.practices) ? data.practices : [];

  if (notice && practices.length === 0) {
    notice.textContent = 'The data file has no practices to show.';
    notice.hidden = false;
    return;
  }

  if (list) {
    try {
      renderPracticeList(list, sortByDueDate(practices));
    } catch {
      // A practice list that cannot be rendered must not hide the tables.
    }
  }

  if (tables) {
    try {
      renderStatusTables(tables, data);
    } catch {
      // A table that cannot be rendered must not hide the other panels.
    }
  }

  if (summary) {
    try {
      renderStudentSummary(summary, data);
    } catch {
      // A summary that cannot be rendered must not hide the other panels.
    }
  }
}

// Browser-only entry point: the module's DOM code. A test running under
// `node --test` has no `document`, so this block never runs there.
if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => {
    const list = document.getElementById('practice-list');
    const notice = document.getElementById('load-notice');
    const tables = document.getElementById('status-tables');
    const summary = document.getElementById('student-summary');

    if (list || tables || summary) {
      loadPractices('../data/lliuraments.json', list, notice, tables, summary);
    }
  });
}
