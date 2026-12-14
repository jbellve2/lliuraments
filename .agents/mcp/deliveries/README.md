# Deliveries MCP server

A small MCP server that lets an agent read and update the Lliuraments data file without editing it by hand. It works on the existing `data/lliuraments.json` object (`practices`, `students` and `deliveries`) and keeps its structure unchanged.

The server is registered in the project's `opencode.json` under `mcp.servers.deliveries`:

```json
{
  "mcp": {
    "servers": {
      "deliveries": {
        "type": "local",
        "command": ["node", ".agents/mcp/deliveries/server.js"]
      }
    }
  }
}
```

The data file path is resolved from `server.js` (`import.meta.url`), not from the current working directory, so the server works no matter where it is started from.

## Tools

### `list_pending`

Optional input: `group` (string). Returns, for every student (or only the students of that group), the practices they have not delivered yet:

```json
[
  {
    "studentId": 1,
    "name": "Maria Puig",
    "group": "2DAM",
    "pendingPractices": [
      { "id": 2, "title": "UDA2 - HTTP APIs", "dueDate": "2026-11-10" }
    ]
  }
]
```

### `list_late`

No input. Returns every delivery made after its practice's due date, with how many days late each one is:

```json
[
  {
    "studentId": 1,
    "name": "Maria Puig",
    "group": "2DAM",
    "practiceId": 1,
    "title": "UDA1 - Markdown",
    "dueDate": "2026-10-15",
    "date": "2026-10-18",
    "daysLate": 3
  }
]
```

### `add_delivery`

Input: `studentId` (integer), `practiceId` (integer), `date` (string, `YYYY-MM-DD`). Adds the delivery to `deliveries` and saves the file with two-space JSON indentation. It returns an error, without writing anything, when:

- the student does not exist;
- the practice does not exist;
- the date is not a real calendar date in `YYYY-MM-DD` format;
- the student already has a delivery for that practice.

### `remove_delivery`

Input: `studentId` (integer), `practiceId` (integer). Deletes that delivery from `deliveries` and saves the file with two-space JSON indentation. It returns an error when no delivery exists for that student and practice pair.

All error messages say which part failed.

## Structure

- `server.js` — pure logic (`listPending`, `listLate`, `isValidDate`, `validateAddDelivery`, `addDelivery`, `validateRemoveDelivery`, `removeDelivery`, `serializeData`) exported for tests, plus the MCP server registration and file read/write. The stdio transport only starts when the file is run directly.
- `server.test.js` — `node:test` + `node:assert` unit tests over inline sample data; they never read or modify `data/lliuraments.json`.
- `package.json` — ES module, no dependencies other than `@modelcontextprotocol/sdk` and `zod`.

## Development

```sh
npm --prefix .agents/mcp/deliveries install
npm --prefix .agents/mcp/deliveries test
```
