// Lliuraments — page glue: fetches the snapshot, renders the table and the
// student management forms. Business rules live in ./lliuraments.js; this
// file only touches the DOM.

import { cellStatus, formatDate, validateStudent } from "./lliuraments.js";

const STATUS_LABELS = {
  "on-time": "Lliurat",
  late: "Tard",
  pending: "Pendent",
};

const EMPTY_MESSAGE = "Encara no hi ha cap lliurament.";
const ERROR_MESSAGE = "No s'han pogut carregar les dades.";
const ACTION_ERROR_MESSAGE = "S'ha produït un error. Torna-ho a provar.";

const statusElement = document.getElementById("table-status");
const containerElement = document.getElementById("table-container");
const tableElement = document.getElementById("delivery-table");
const studentsStatusElement = document.getElementById("students-status");
const addFormElement = document.getElementById("student-add-form");

// The last snapshot received from the server, and the id of the student
// currently being edited in its table row (null when none).
let snapshot = null;
let editingId = null;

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
}

function showActionError(message) {
  studentsStatusElement.textContent = message || ACTION_ERROR_MESSAGE;
  studentsStatusElement.hidden = false;
}

function clearActionError() {
  studentsStatusElement.textContent = "";
  studentsStatusElement.hidden = true;
}

// Builds one labeled text input inside a wrapper element.
function field(labelText, id, value) {
  const wrapper = el("div", "field");
  const label = el("label", null, labelText);
  label.htmlFor = id;
  const input = el("input");
  input.type = "text";
  input.id = id;
  input.name = id;
  input.value = value ?? "";
  wrapper.appendChild(label);
  wrapper.appendChild(input);
  return { wrapper, input };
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
      finishAction(result);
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
    finishAction(result);
  });

  actions.appendChild(editButton);
  actions.appendChild(deleteButton);
  nameCell.appendChild(actions);
  return nameCell;
}

function renderTable({ practices, students, deliveries }) {
  // Empty data (no students or no practices) shows a message, not a blank page.
  if (!Array.isArray(practices) || practices.length === 0 ||
      !Array.isArray(students) || students.length === 0) {
    renderMessage(EMPTY_MESSAGE);
    return;
  }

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
    const th = el("th");
    th.scope = "col";
    th.appendChild(el("span", "practice-title", practice.title));
    th.appendChild(el("span", "practice-date", formatDate(practice.dueDate)));
    headerRow.appendChild(th);
  }
  thead.appendChild(headerRow);

  for (const student of students) {
    const row = document.createElement("tr");
    row.appendChild(renderNameCell(student));

    for (const practice of practices) {
      const delivery = deliveryByStudent.get(`${student.id}|${practice.id}`) ?? null;
      // A cell without a delivery is "pending"; deriveStatus alone only
      // distinguishes on-time from late.
      const status = cellStatus(delivery, practice);
      const cell = el("td", `status-cell ${status}`);
      cell.dataset.label = practice.title;
      cell.appendChild(el("span", "badge", STATUS_LABELS[status]));
      row.appendChild(cell);
    }

    tbody.appendChild(row);
  }

  statusElement.hidden = true;
  containerElement.hidden = false;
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

function finishAction(result) {
  if (result.ok) {
    editingId = null;
    clearActionError();
    snapshot = result.snapshot;
    renderTable(result.snapshot);
  } else {
    showActionError(result.error);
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

addFormElement.addEventListener("submit", async (event) => {
  event.preventDefault();
  const nameInput = document.getElementById("add-student-name");
  const groupInput = document.getElementById("add-student-group");

  const invalid = validateStudent({ name: nameInput.value, group: groupInput.value });
  if (invalid) {
    showActionError("Cal omplir el nom i el grup de l'alumne.");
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
  finishAction(result);
});

loadData();
