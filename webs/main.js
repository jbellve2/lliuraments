// Lliuraments — page glue: fetches the snapshot, renders the table and the
// student and practice management forms. Business rules live in
// ./lliuraments.js; this file only touches the DOM.

import {
  cellStatus,
  countByStudent,
  filterStudentsByName,
  formatDate,
  practiceStats,
  validateDelivery,
  validatePractice,
  validateStudent,
} from "./lliuraments.js";

const STATUS_LABELS = {
  "on-time": "Lliurat",
  late: "Tard",
  pending: "Pendent",
};

// How far along a practice is, told in words: the percentage always reads as
// "n% de lliuraments" and the days as one of these four texts.
const OVERDUE_TEXT = "Fora de termini";
const DUE_TODAY_TEXT = "Venç avui";

const EMPTY_MESSAGE = "Encara no hi ha cap lliurament.";
const ERROR_MESSAGE = "No s'han pogut carregar les dades.";
const ACTION_ERROR_MESSAGE = "S'ha produït un error. Torna-ho a provar.";
const NO_MATCH_MESSAGE = "Cap alumne coincideix amb el filtre.";

const statusElement = document.getElementById("table-status");
const containerElement = document.getElementById("table-container");
const tableElement = document.getElementById("delivery-table");
const filterInput = document.getElementById("student-filter");
const filterStatusElement = document.getElementById("filter-status");
const studentsStatusElement = document.getElementById("students-status");
const practicesStatusElement = document.getElementById("practices-status");
const addFormElement = document.getElementById("student-add-form");
const addPracticeFormElement = document.getElementById("practice-add-form");

// The last snapshot received from the server, and the id of the row or column
// currently being edited (null when none). The two flags are independent so
// that editing a student and editing a practice can never collide.
let snapshot = null;
let editingId = null;
let editingPracticeId = null;

// The "studentId|practiceId" key of the pending cell currently showing its
// date picker (null when none). Only one picker is open at a time.
let editingCell = null;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  // Text always goes through textContent, never innerHTML.
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderMessage(message) {
  containerElement.hidden = true;
  tableElement.tHead.replaceChildren();
  tableElement.tBodies[0].replaceChildren();
  statusElement.textContent = message;
  statusElement.hidden = false;
  // The table is gone, so the filter message must not stay visible either.
  filterStatusElement.textContent = "";
  filterStatusElement.hidden = true;
}

// The status element an action writes its error to: one per section, so a
// practice action never reuses the students message.
function statusElementFor(action) {
  if (action.scope === "practices") return practicesStatusElement;
  if (action.scope === "table") return statusElement;
  return studentsStatusElement;
}

function showActionError(statusElement, message) {
  statusElement.textContent = message || ACTION_ERROR_MESSAGE;
  statusElement.hidden = false;
}

function clearActionError(statusElement) {
  statusElement.textContent = "";
  statusElement.hidden = true;
}

// Builds one labeled input inside a wrapper element.
function field(labelText, id, value, type = "text") {
  const wrapper = el("div", "field");
  const label = el("label", null, labelText);
  label.htmlFor = id;
  const input = el("input");
  input.type = type;
  input.id = id;
  input.name = id;
  input.value = value ?? "";
  wrapper.appendChild(label);
  wrapper.appendChild(input);
  return { wrapper, input };
}

// Today as a "YYYY-MM-DD" string in the browser's own date, so the days left
// are counted in the calendar day the teacher is looking at.
function todayText() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

// "Queden n dies" while more than one day is left, "Queda 1 dia" for the
// last one, "Venç avui" on the due date and "Fora de termini" once past.
function daysText(daysLeft) {
  if (daysLeft <= 0) return daysLeft === 0 ? DUE_TODAY_TEXT : OVERDUE_TEXT;
  return daysLeft === 1 ? "Queda 1 dia" : `Queden ${daysLeft} dies`;
}

// The per-student summary, e.g. "Lliurats: 2 · Tardans: 1 · Pendents: 3".
function summaryText({ onTime, late, pending }) {
  return `Lliurats: ${onTime} · Tardans: ${late} · Pendents: ${pending}`;
}

// The name cell of a student row: either the name plus the Edita/Esborra
// buttons, or the inline edit form with Desa and Cancel·la.
function renderNameCell(student) {
  const nameCell = el("th");
  nameCell.scope = "row";

  if (editingId === student.id) {
    const form = document.createElement("form");
    form.className = "row-edit-form";

    const nameField = field("Nom", `edit-name-${student.id}`, student.name);
    const groupField = field("Grup", `edit-group-${student.id}`, student.group);
    form.appendChild(nameField.wrapper);
    form.appendChild(groupField.wrapper);

    const saveButton = el("button", "btn btn-primary", "Desa");
    saveButton.type = "submit";

    const cancelButton = el("button", "btn btn-plain", "Cancel·la");
    cancelButton.type = "button";
    cancelButton.addEventListener("click", () => {
      editingId = null;
      redraw();
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const result = await apiRequest("PUT", `/api/students/${student.id}`, {
        name: nameField.input.value,
        group: groupField.input.value,
      });
      finishAction(result, { scope: "students" });
    });

    form.appendChild(saveButton);
    form.appendChild(cancelButton);
    nameCell.appendChild(form);
    return nameCell;
  }

  nameCell.appendChild(el("span", "student-name", student.name));
  nameCell.appendChild(el("span", "student-group", student.group));

  const actions = el("span", "row-actions");

  const editButton = el("button", "btn btn-plain", "Edita");
  editButton.type = "button";
  editButton.addEventListener("click", () => {
    editingId = student.id;
    redraw();
  });

  const deleteButton = el("button", "btn btn-danger", "Esborra");
  deleteButton.type = "button";
  deleteButton.addEventListener("click", async () => {
    const confirmed = window.confirm(`Segur que vols suprimir l'alumne ${student.name}?`);
    if (!confirmed) return;
    const result = await apiRequest("DELETE", `/api/students/${student.id}`);
    finishAction(result, { scope: "students" });
  });

  actions.appendChild(editButton);
  actions.appendChild(deleteButton);
  nameCell.appendChild(actions);
  return nameCell;
}

// The header cell of a practice column: title, due date, delivery percentage
// and days left, plus the Edita/Esborra buttons, or the inline edit form with
// Desa and Cancel·la.
function renderPracticeHeader(practice, data) {
  const headerCell = el("th");
  headerCell.scope = "col";

  if (editingPracticeId === practice.id) {
    // The editing class lets the column grow wide enough for its form.
    headerCell.className = "is-editing";
    const form = document.createElement("form");
    form.className = "practice-edit-form";

    const titleField = field("Títol", `edit-practice-title-${practice.id}`, practice.title);
    const dateField = field(
      "Data de lliurament",
      `edit-practice-date-${practice.id}`,
      practice.dueDate,
      "date",
    );
    form.appendChild(titleField.wrapper);
    form.appendChild(dateField.wrapper);

    const saveButton = el("button", "btn btn-primary", "Desa");
    saveButton.type = "submit";

    const cancelButton = el("button", "btn btn-plain", "Cancel·la");
    cancelButton.type = "button";
    cancelButton.addEventListener("click", () => {
      editingPracticeId = null;
      redraw();
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const result = await apiRequest("PUT", `/api/practices/${practice.id}`, {
        title: titleField.input.value,
        dueDate: dateField.input.value,
      });
      // The message belongs to the table: the form lives inside its header.
      finishAction(result, { scope: "table" });
    });

    form.appendChild(saveButton);
    form.appendChild(cancelButton);
    headerCell.appendChild(form);
    return headerCell;
  }

  headerCell.appendChild(el("span", "practice-title", practice.title));
  headerCell.appendChild(el("span", "practice-date", formatDate(practice.dueDate)));

  // The two summary lines: how many students delivered and how much time is
  // left, both read straight from the snapshot the server answered.
  const { percent, daysLeft } = practiceStats(data, practice, todayText());
  headerCell.appendChild(el("span", "practice-summary", `${percent}% de lliuraments`));
  headerCell.appendChild(el("span", "practice-days", daysText(daysLeft)));

  const actions = el("span", "practice-actions");

  const editButton = el("button", "btn btn-plain", "Edita");
  editButton.type = "button";
  editButton.addEventListener("click", () => {
    editingPracticeId = practice.id;
    redraw();
  });

  const deleteButton = el("button", "btn btn-danger", "Esborra");
  deleteButton.type = "button";
  deleteButton.addEventListener("click", async () => {
    const confirmed = window.confirm(`Segur que vols suprimir la pràctica ${practice.title}?`);
    if (!confirmed) return;
    const result = await apiRequest("DELETE", `/api/practices/${practice.id}`);
    // The message belongs to the table: the button lives inside its header.
    finishAction(result, { scope: "table" });
  });

  actions.appendChild(editButton);
  actions.appendChild(deleteButton);
  headerCell.appendChild(actions);
  return headerCell;
}

// One data cell. A cell that already has a delivery is locked against
// *changing* its date: it shows a plain badge plus a "Desfés" button that
// undoes the whole delivery after a confirm dialog (undo back to pending is
// allowed, editing the date in place is not). A pending cell is a button that
// opens a date picker; the picker's "Marca" posts the delivery and
// "Cancel·la" closes it without a request.
function renderDeliveryCell(student, practice, delivery, status, key) {
  const cell = el("td", `status-cell ${status}`);
  // The column title labels the cell on mobile, where the header is gone.
  cell.dataset.label = practice.title;

  if (status !== "pending") {
    cell.appendChild(el("span", "badge", STATUS_LABELS[status]));

    const undoButton = el("button", "btn btn-danger cell-undo", "Desfés");
    undoButton.type = "button";
    undoButton.addEventListener("click", async () => {
      const confirmed = window.confirm(`Segur que vols desfer el lliurament de ${student.name}?`);
      // Cancelling sends no request and leaves the cell's status untouched.
      if (!confirmed) return;
      const result = await apiRequest("DELETE", `/api/deliveries/${student.id}/${practice.id}`);
      finishAction(result, { scope: "table" });
    });
    cell.appendChild(undoButton);
    return cell;
  }

  if (editingCell === key) {
    const form = document.createElement("form");
    form.className = "cell-edit-form";

    const dateField = field(
      "Data de lliurament",
      `cell-date-${student.id}-${practice.id}`,
      "",
      "date",
    );
    form.appendChild(dateField.wrapper);

    const markButton = el("button", "btn btn-primary", "Marca");
    markButton.type = "submit";

    const cancelButton = el("button", "btn btn-plain", "Cancel·la");
    cancelButton.type = "button";
    cancelButton.addEventListener("click", () => {
      editingCell = null;
      redraw();
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const date = dateField.input.value;
      const invalid = validateDelivery({ studentId: student.id, practiceId: practice.id, date });
      if (invalid) {
        showActionError(statusElement, "Cal triar una data vàlida.");
        return;
      }

      const result = await apiRequest("POST", "/api/deliveries", {
        studentId: student.id,
        practiceId: practice.id,
        date,
      });
      finishAction(result, { scope: "table" });
    });

    form.appendChild(markButton);
    form.appendChild(cancelButton);
    cell.appendChild(form);
    return cell;
  }

  const openButton = el("button", "badge status-badge", STATUS_LABELS.pending);
  openButton.type = "button";
  openButton.addEventListener("click", () => {
    editingCell = key;
    redraw();
  });
  cell.appendChild(openButton);
  return cell;
}

// The last cell of a student row: how many practices they have delivered on
// time, delivered late and still have pending, counted with the very same
// rules the cells above are drawn with.
function renderSummaryCell(student, data) {
  const cell = el("td", "summary-cell", summaryText(countByStudent(data, student.id)));
  // The mobile card layout labels the cell with its own column title.
  cell.dataset.label = "Resum";
  return cell;
}

function renderTable(snapshot) {
  const { practices, students, deliveries } = snapshot ?? {};

  // Empty data (no students or no practices) shows a message, not a blank page.
  if (!Array.isArray(practices) || practices.length === 0 ||
      !Array.isArray(students) || students.length === 0) {
    renderMessage(EMPTY_MESSAGE);
    return;
  }

  // The filter is a presentation concern: only the matching students are
  // rendered, while the headers and the Resum counts keep coming from the
  // whole snapshot. The snapshot itself is never mutated.
  const visibleStudents = filterStudentsByName(students, filterInput.value);

  const deliveryByStudent = new Map();
  for (const delivery of deliveries ?? []) {
    deliveryByStudent.set(`${delivery.studentId}|${delivery.practiceId}`, delivery);
  }

  const thead = tableElement.tHead;
  const tbody = tableElement.tBodies[0];
  thead.replaceChildren();
  tbody.replaceChildren();

  const headerRow = document.createElement("tr");
  headerRow.appendChild(el("th", "corner", ""));

  for (const practice of practices) {
    headerRow.appendChild(renderPracticeHeader(practice, snapshot));
  }

  // The summary column is a header cell too: its text stays available to a
  // screen reader, which reads the row as "Resum: Lliurats: 2 · Tardans: 1…".
  const summaryHead = el("th", "summary-head", "Resum");
  summaryHead.scope = "col";
  headerRow.appendChild(summaryHead);
  thead.appendChild(headerRow);

  for (const student of visibleStudents) {
    const row = document.createElement("tr");
    row.appendChild(renderNameCell(student));

    for (const practice of practices) {
      const key = `${student.id}|${practice.id}`;
      const delivery = deliveryByStudent.get(key) ?? null;
      // A cell without a delivery is "pending"; deriveStatus alone only
      // distinguishes on-time from late.
      const status = cellStatus(delivery, practice);
      row.appendChild(renderDeliveryCell(student, practice, delivery, status, key));
    }

    row.appendChild(renderSummaryCell(student, snapshot));
    tbody.appendChild(row);
  }

  statusElement.hidden = true;
  if (visibleStudents.length === 0) {
    // Nobody matches: say so in the filter's status region instead of
    // showing an empty table.
    filterStatusElement.textContent = NO_MATCH_MESSAGE;
    filterStatusElement.hidden = false;
    containerElement.hidden = true;
  } else {
    filterStatusElement.textContent = "";
    filterStatusElement.hidden = true;
    containerElement.hidden = false;
  }
}

// Redraws the table from the last snapshot without asking the server again.
function redraw() {
  if (snapshot) renderTable(snapshot);
}

// Any failure (network, HTTP error, malformed payload) answers an error
// message; the table always redraws from the data the server answers.
async function apiRequest(method, url, body) {
  try {
    const options = { method, cache: "no-store", headers: {} };
    if (body !== undefined) {
      options.headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(body);
    }
    const response = await fetch(url, options);
    const payload = await response.json();
    if (!response.ok) {
      return { ok: false, error: typeof payload?.error === "string" ? payload.error : "" };
    }
    return { ok: true, snapshot: payload };
  } catch {
    return { ok: false, error: "" };
  }
}

// Every action ends by redrawing the table from the answer, so a deleted
// column disappears and an edited due date re-derives its statuses.
function finishAction(result, action) {
  const statusElement = statusElementFor(action);

  if (result.ok) {
    editingId = null;
    editingPracticeId = null;
    editingCell = null;
    clearActionError(statusElement);
    snapshot = result.snapshot;
    renderTable(result.snapshot);
  } else {
    // A failed action leaves the data unchanged. Redraw first (this closes any
    // open editor and, for a delivery cell, shows "Pendent" again and hides the
    // status line), then surface the error so the message stays visible.
    editingId = null;
    editingPracticeId = null;
    editingCell = null;
    if (snapshot) renderTable(snapshot);
    showActionError(statusElement, result.error);
  }
}

async function loadData() {
  try {
    const response = await fetch("/api/data", { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const snapshotData = await response.json();
    snapshot = snapshotData;
    renderTable(snapshotData);
  } catch {
    // Any failure (network, HTTP error, malformed payload) shows a message
    // instead of a blank page.
    renderMessage(ERROR_MESSAGE);
  }
}

// Typing in the filter field redraws the table in real time: only the
// matching students are rendered, and clearing the field shows every row
// again without a reload.
filterInput.addEventListener("input", () => {
  redraw();
});

addFormElement.addEventListener("submit", async (event) => {
  event.preventDefault();
  const nameInput = document.getElementById("add-student-name");
  const groupInput = document.getElementById("add-student-group");

  const invalid = validateStudent({ name: nameInput.value, group: groupInput.value });
  if (invalid) {
    showActionError(studentsStatusElement, "Cal omplir el nom i el grup de l'alumne.");
    return;
  }

  const result = await apiRequest("POST", "/api/students", {
    name: nameInput.value,
    group: groupInput.value,
  });
  if (result.ok) {
    addFormElement.reset();
    nameInput.focus();
  }
  finishAction(result, { scope: "students" });
});

addPracticeFormElement.addEventListener("submit", async (event) => {
  event.preventDefault();
  const titleInput = document.getElementById("add-practice-title");
  const dateInput = document.getElementById("add-practice-due-date");

  const invalid = validatePractice({ title: titleInput.value, dueDate: dateInput.value });
  if (invalid) {
    showActionError(practicesStatusElement, "Cal omplir el títol i la data de lliurament.");
    return;
  }

  const result = await apiRequest("POST", "/api/practices", {
    title: titleInput.value,
    dueDate: dateInput.value,
  });
  if (result.ok) {
    addPracticeFormElement.reset();
    titleInput.focus();
  }
  finishAction(result, { scope: "practices" });
});

loadData();
