import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// Path of the data file, resolved from import.meta.url so it does not depend
// on the current working directory. The file is read-only.
const currentDir = dirname(fileURLToPath(import.meta.url));
const dataPath = join(currentDir, "..", "..", "data", "lliuraments.json");

// Reads the data file on every call. Never writes to it.
function readData() {
  return JSON.parse(readFileSync(dataPath, "utf8"));
}

// Lowercases a string and removes accents, so "Júlia" and "julia" match.
function normalizeName(value) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

// Returns the student with the given id, or undefined.
function findStudentById(students, studentId) {
  return students.find((student) => student.id === studentId);
}

// Validates that studentId is an integer id of an existing student.
// Returns the student or an error object.
function validateStudentId(args, students) {
  if (
    args === null ||
    typeof args !== "object" ||
    !Number.isInteger(args.studentId)
  ) {
    return { error: "studentId must be an integer" };
  }
  const student = findStudentById(students, args.studentId);
  if (!student) {
    return { error: "student not found" };
  }
  return student;
}

// Finds a student by first name, ignoring case and accents.
// Returns the student or an error object.
function get_student_by_name({ name }) {
  try {
    if (typeof name !== "string" || name.trim() === "") {
      return { error: "name must be a non-empty string" };
    }
    if (name.trim().split(/\s+/).length !== 1) {
      return { error: "name must be a first name only" };
    }
    const data = readData();
    const query = normalizeName(name.trim());
    const student = data.students.find(
      (candidate) =>
        normalizeName(candidate.name.split(/\s+/)[0]) === query
    );
    if (!student) {
      return { error: "student not found" };
    }
    return student;
  } catch (error) {
    return { error: error.message };
  }
}

// Counts delivered (on time), late and pending practices for a student.
function get_student_summary({ studentId }) {
  try {
    const data = readData();
    const student = validateStudentId({ studentId }, data.students);
    if (student.error) {
      return student;
    }
    const deliveries = data.deliveries.filter(
      (delivery) => delivery.studentId === studentId
    );
    let delivered = 0;
    let late = 0;
    for (const delivery of deliveries) {
      const practice = data.practices.find(
        (candidate) => candidate.id === delivery.practiceId
      );
      if (!practice) continue;
      if (delivery.date > practice.dueDate) {
        late += 1;
      } else {
        delivered += 1;
      }
    }
    const deliveredIds = new Set(deliveries.map((d) => d.practiceId));
    const pending = data.practices.filter(
      (practice) => !deliveredIds.has(practice.id)
    ).length;
    return { studentId, delivered, late, pending };
  } catch (error) {
    return { error: error.message };
  }
}

// Lists the practices a student has not delivered yet.
function get_pending_practices({ studentId }) {
  try {
    const data = readData();
    const student = validateStudentId({ studentId }, data.students);
    if (student.error) {
      return student;
    }
    const deliveredIds = new Set(
      data.deliveries
        .filter((delivery) => delivery.studentId === studentId)
        .map((delivery) => delivery.practiceId)
    );
    const practices = data.practices
      .filter((practice) => !deliveredIds.has(practice.id))
      .map(({ id, title, dueDate }) => ({ id, title, dueDate }));
    return { studentId, practices };
  } catch (error) {
    return { error: error.message };
  }
}

// Maps each tool name to its function, for function calling.
export const TOOLS = {
  get_student_by_name,
  get_student_summary,
  get_pending_practices,
};

// Function calling definitions, one entry per tool.
export const TOOL_DEFINITIONS = [
  {
    type: "function",
    function: {
      name: "get_student_by_name",
      description:
        "Looks up a student by first name, ignoring case and accents. Use it to find a student and obtain their studentId, which the other tools require.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          name: {
            type: "string",
            description: "The student's first name only, e.g. \"Maria\".",
          },
        },
        required: ["name"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_student_summary",
      description:
        "Returns how many practices a student delivered on time, delivered late and still has pending. Use it when asked about a student's delivery status. The studentId comes from get_student_by_name.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          studentId: {
            type: "integer",
            description:
              "The id of an existing student, obtained from get_student_by_name.",
          },
        },
        required: ["studentId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_pending_practices",
      description:
        "Lists the practices a student has not delivered yet, with id, title and due date. Use it when asked what is missing or pending for a student. The studentId comes from get_student_by_name.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          studentId: {
            type: "integer",
            description:
              "The id of an existing student, obtained from get_student_by_name.",
          },
        },
        required: ["studentId"],
      },
    },
  },
];

export { get_student_by_name, get_student_summary, get_pending_practices };
