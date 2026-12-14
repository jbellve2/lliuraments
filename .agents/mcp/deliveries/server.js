import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

// Resolve the shared data file from this file's location, not the current
// working directory: OpenCode starts MCP servers from another folder.
const DATA_FILE = fileURLToPath(
  new URL("../../../data/lliuraments.json", import.meta.url),
);

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDate(value) {
  if (typeof value !== "string" || !DATE_PATTERN.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function listPending(data, group) {
  const delivered = new Set(
    (data.deliveries ?? []).map(
      (delivery) => `${delivery.studentId}:${delivery.practiceId}`,
    ),
  );
  const wantedGroup = typeof group === "string" ? group.trim() : "";
  const students = wantedGroup
    ? data.students.filter((student) => student.group === wantedGroup)
    : data.students;

  return students.map((student) => ({
    studentId: student.id,
    name: student.name,
    group: student.group,
    pendingPractices: data.practices
      .filter((practice) => !delivered.has(`${student.id}:${practice.id}`))
      .map((practice) => ({
        id: practice.id,
        title: practice.title,
        dueDate: practice.dueDate,
      })),
  }));
}

export function listLate(data) {
  const students = new Map(data.students.map((student) => [student.id, student]));
  const practices = new Map(
    data.practices.map((practice) => [practice.id, practice]),
  );

  return (data.deliveries ?? []).flatMap((delivery) => {
    const student = students.get(delivery.studentId);
    const practice = practices.get(delivery.practiceId);
    if (!student || !practice || delivery.date <= practice.dueDate) {
      return [];
    }
    const daysLate = Math.round(
      (Date.parse(delivery.date) - Date.parse(practice.dueDate)) / 86400000,
    );
    return [
      {
        studentId: student.id,
        name: student.name,
        group: student.group,
        practiceId: practice.id,
        title: practice.title,
        dueDate: practice.dueDate,
        date: delivery.date,
        daysLate,
      },
    ];
  });
}

export function validateAddDelivery(data, { studentId, practiceId, date }) {
  const student = data.students.find((item) => item.id === studentId);
  if (!student) {
    return {
      ok: false,
      error: `Student with id ${studentId} does not exist.`,
    };
  }

  const practice = data.practices.find((item) => item.id === practiceId);
  if (!practice) {
    return {
      ok: false,
      error: `Practice with id ${practiceId} does not exist.`,
    };
  }

  if (!isValidDate(date)) {
    return {
      ok: false,
      error: `Invalid date "${date}": expected a real calendar date in YYYY-MM-DD format.`,
    };
  }

  const existing = data.deliveries.find(
    (delivery) =>
      delivery.studentId === studentId && delivery.practiceId === practiceId,
  );
  if (existing) {
    return {
      ok: false,
      error: `Student ${studentId} has already delivered practice ${practiceId} on ${existing.date}.`,
    };
  }

  return { ok: true };
}

export function addDelivery(data, { studentId, practiceId, date }) {
  const validation = validateAddDelivery(data, { studentId, practiceId, date });
  if (!validation.ok) {
    throw new Error(validation.error);
  }
  return {
    ...data,
    deliveries: [
      ...(data.deliveries ?? []),
      { studentId, practiceId, date },
    ],
  };
}

export function validateRemoveDelivery(data, { studentId, practiceId }) {
  const exists = (data.deliveries ?? []).some(
    (delivery) =>
      delivery.studentId === studentId && delivery.practiceId === practiceId,
  );
  if (!exists) {
    return {
      ok: false,
      error: `No delivery exists for student ${studentId} and practice ${practiceId}.`,
    };
  }
  return { ok: true };
}

export function removeDelivery(data, { studentId, practiceId }) {
  const validation = validateRemoveDelivery(data, { studentId, practiceId });
  if (!validation.ok) {
    throw new Error(validation.error);
  }
  return {
    ...data,
    deliveries: data.deliveries.filter(
      (delivery) =>
        !(
          delivery.studentId === studentId &&
          delivery.practiceId === practiceId
        ),
    ),
  };
}

export function serializeData(data) {
  return `${JSON.stringify(data, null, 2)}\n`;
}

async function readData() {
  return JSON.parse(await readFile(DATA_FILE, "utf8"));
}

async function writeData(data) {
  await writeFile(DATA_FILE, serializeData(data), "utf8");
}

function textResult(value) {
  return {
    content: [
      {
        type: "text",
        text: typeof value === "string" ? value : JSON.stringify(value, null, 2),
      },
    ],
  };
}

function errorResult(message) {
  return {
    content: [{ type: "text", text: message }],
    isError: true,
  };
}

const server = new McpServer({ name: "deliveries", version: "1.0.0" });

server.registerTool(
  "list_pending",
  {
    title: "List pending practices",
    description:
      "Return the practices each student has not delivered yet, optionally filtered by group.",
    inputSchema: {
      group: z
        .string()
        .optional()
        .describe('Only include students of this group (for example "2DAM").'),
    },
  },
  async ({ group }) => {
    try {
      const data = await readData();
      return textResult(listPending(data, group));
    } catch (error) {
      return errorResult(`Failed to list pending practices: ${error.message}`);
    }
  },
);

server.registerTool(
  "list_late",
  {
    title: "List late deliveries",
    description:
      "Return the deliveries made after the practice's due date, with how many days late each one is.",
    inputSchema: {},
  },
  async () => {
    try {
      const data = await readData();
      return textResult(listLate(data));
    } catch (error) {
      return errorResult(`Failed to list late deliveries: ${error.message}`);
    }
  },
);

server.registerTool(
  "add_delivery",
  {
    title: "Add delivery",
    description:
      "Record that a student delivered a practice on a given date and save the data file.",
    inputSchema: {
      studentId: z.number().int().describe("Id of the student"),
      practiceId: z.number().int().describe("Id of the practice"),
      date: z.string().describe("Delivery date in YYYY-MM-DD format"),
    },
  },
  async ({ studentId, practiceId, date }) => {
    try {
      const data = await readData();
      const updated = addDelivery(data, { studentId, practiceId, date });
      await writeData(updated);
      return textResult({
        message: "Delivery added.",
        delivery: { studentId, practiceId, date },
      });
    } catch (error) {
      return errorResult(error.message);
    }
  },
);

server.registerTool(
  "remove_delivery",
  {
    title: "Remove delivery",
    description:
      "Delete a student's delivery for a practice and save the data file.",
    inputSchema: {
      studentId: z.number().int().describe("Id of the student"),
      practiceId: z.number().int().describe("Id of the practice"),
    },
  },
  async ({ studentId, practiceId }) => {
    try {
      const data = await readData();
      const updated = removeDelivery(data, { studentId, practiceId });
      await writeData(updated);
      return textResult({
        message: "Delivery removed.",
        delivery: { studentId, practiceId },
      });
    } catch (error) {
      return errorResult(error.message);
    }
  },
);

const isMain =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
