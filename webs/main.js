// Lliuraments — page glue: fetches the snapshot and renders the table.
// Business rules live in ./lliuraments.js; this file only touches the DOM.

import { cellStatus, formatDate } from "./lliuraments.js";

const STATUS_LABELS = {
  "on-time": "Lliurat",
  late: "Tard",
  pending: "Pendent",
};

const EMPTY_MESSAGE = "Encara no hi ha cap lliurament.";
const ERROR_MESSAGE = "No s'han pogut carregar les dades.";

const statusElement = document.getElementById("table-status");
const containerElement = document.getElementById("table-container");
const tableElement = document.getElementById("delivery-table");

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

    const nameCell = el("th");
    nameCell.scope = "row";
    nameCell.appendChild(el("span", "student-name", student.name));
    nameCell.appendChild(el("span", "student-group", student.group));
    row.appendChild(nameCell);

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

async function loadData() {
  try {
    const response = await fetch("/api/data", { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const snapshot = await response.json();
    renderTable(snapshot);
  } catch {
    // Any failure (network, HTTP error, malformed payload) shows a message
    // instead of a blank page.
    renderMessage(ERROR_MESSAGE);
  }
}

loadData();
