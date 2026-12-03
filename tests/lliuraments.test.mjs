import fs from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert';

import {
  deliveryStatus,
  isLate,
  loadPractices,
  renderPracticeList,
  renderStatusTables,
  renderStudentSummary,
  sortByDueDate,
  statusLabel,
  studentStatuses,
} from '../webs/lliuraments.js';

/**
 * A stand-in for the browser DOM, just large enough for the renderers.
 *
 * `node --test` has no `document`, so the renderers are handed these fakes
 * instead: `Element` stands in for an element and `document` for the global
 * one, so a throw on the render path fails the suite.
 */
class Element {
  constructor(tag) {
    this.tag = tag;
    // A real element reports its tag in upper case, so the fake does too.
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.textContent = '';
    this.className = '';
    this.hidden = true;
  }

  /** Empty the host, as `renderPracticeList` and `renderStatusTables` do. */
  replaceChildren(...children) {
    this.children = [...children];
  }

  append(...children) {
    this.children.push(...children);
  }

  /** The `<tr>` list of a `<tbody>`, as `renderStatusTables` reads it. */
  get rows() {
    return this.children.filter((child) => child.tag === 'tr');
  }
}

class Row extends Element {
  constructor() {
    super('tr');
  }

  get cells() {
    return this.children;
  }
}

/** A `fetch`-shaped answer for a data file that cannot be read. */
function failure(status) {
  return { ok: false, status };
}

/** The data file, as the page reads it, so a test can hand it to a renderer. */
function readDataFile() {
  return JSON.parse(fs.readFileSync(new URL('../data/lliuraments.json', import.meta.url), 'utf8'));
}

/** A `fetch`-shaped answer for a data file that can be read. */
function response(data) {
  return { ok: true, status: 200, json: () => Promise.resolve(data) };
}

/**
 * Hand the renderers a `document` for the duration of one test.
 *
 * `globalThis.document` is what the module reads, so the fake is put where the
 * real one would be and taken away again straight after.
 */
async function withDocument(run) {
  const document = {
    createElement(tag) {
      return tag === 'tr' ? new Row() : new Element(tag);
    },
  };

  globalThis.document = document;

  try {
    await run();
  } finally {
    delete globalThis.document;
  }
}

test('isLate is true only for a date after the due date', () => {
  assert.strictEqual(isLate('2026-10-16', '2026-10-15'), true);
  assert.strictEqual(isLate('2026-10-15', '2026-10-15'), false);
  assert.strictEqual(isLate('2026-10-14', '2026-10-15'), false);
});

test('isLate compares whole days, not time zones', () => {
  // A due date at the far end of the month must not roll over into the next.
  assert.strictEqual(isLate('2026-10-31', '2026-10-30'), true);
  assert.strictEqual(isLate('2026-11-01', '2026-10-31'), true);
  assert.strictEqual(isLate('2026-10-31', '2026-10-31'), false);
});

test('isLate reports nothing as late when a date is missing or invalid', () => {
  assert.strictEqual(isLate(undefined, '2026-10-15'), false);
  assert.strictEqual(isLate('', '2026-10-15'), false);
  assert.strictEqual(isLate('not-a-date', '2026-10-15'), false);
  assert.strictEqual(isLate('2026-10-20', undefined), false);
});

test('deliveryStatus names one status per student and practice', () => {
  const practice = { id: 'ra1-p1', dueDate: '2026-10-15' };

  assert.strictEqual(deliveryStatus({ date: '2026-10-14' }, practice), 'delivered');
  assert.strictEqual(deliveryStatus({ date: '2026-10-15' }, practice), 'delivered');
  assert.strictEqual(deliveryStatus({ date: '2026-10-20' }, practice), 'late');
});

test('deliveryStatus calls a missing or empty date pending', () => {
  const practice = { id: 'ra1-p1', dueDate: '2026-10-15' };

  assert.strictEqual(deliveryStatus(null, practice), 'pending');
  assert.strictEqual(deliveryStatus(undefined, practice), 'pending');
  assert.strictEqual(deliveryStatus({ date: '' }, practice), 'pending');
  assert.strictEqual(deliveryStatus({ date: null }, practice), 'pending');
});

test('deliveryStatus reports an invalid date instead of calling it on time', () => {
  const practice = { id: 'ra1-p1', dueDate: '2026-10-15' };

  assert.strictEqual(deliveryStatus({ date: '31/10/2026' }, practice), 'invalid');
  assert.strictEqual(deliveryStatus({ date: '2026-13-45' }, practice), 'invalid');
});

test('deliveryStatus treats a practice with no due date as undated', () => {
  // No due date means nothing to compare against, so a delivery is never
  // guessed to be on time.
  assert.strictEqual(deliveryStatus({ date: '2026-10-20' }, {}), 'invalid');
  assert.strictEqual(deliveryStatus({ date: '2026-10-20' }, undefined), 'invalid');
  assert.strictEqual(
    deliveryStatus({ date: '2026-10-20' }, { id: 'ra1-p1', dueDate: '' }),
    'invalid',
  );
});

test('studentStatuses gives every student of a practice exactly one status', () => {
  const data = {
    practices: [
      { id: 'ra1-p1', name: 'Calculadora de nòmina (Java)', dueDate: '2026-10-15' },
    ],
    students: [
      { id: 'alu-01', name: 'Ana García' },
      { id: 'alu-02', name: 'Biel Ferrer' },
      { id: 'alu-03', name: 'Carla Vidal' },
    ],
    deliveries: [
      { studentId: 'alu-01', practiceId: 'ra1-p1', date: '2026-10-14' },
      { studentId: 'alu-02', practiceId: 'ra1-p1', date: '2026-10-20' },
    ],
  };

  const rows = studentStatuses(data, 'ra1-p1');

  assert.deepStrictEqual(
    rows.map((row) => `${row.studentId}:${row.status}`),
    ['alu-01:delivered', 'alu-02:late', 'alu-03:pending'],
  );
  assert.deepStrictEqual(
    rows.map((row) => row.date),
    ['2026-10-14', '2026-10-20', null],
  );
});

test('studentStatuses reads the delivery date out of the flat delivery list', () => {
  const data = {
    practices: [{ id: 'ra2-p1', dueDate: '2026-10-20' }],
    students: [{ id: 'alu-01', name: 'Ana García' }],
    deliveries: [
      { studentId: 'alu-02', practiceId: 'ra1-p1', date: '2026-10-14' },
      { studentId: 'alu-01', practiceId: 'ra2-p1', date: '2026-10-25' },
    ],
  };

  assert.deepStrictEqual(
    studentStatuses(data, 'ra2-p1').map((row) => `${row.studentId}/${row.status}`),
    ['alu-01/late'],
  );
});

test('studentStatuses handles a missing list and an undated practice', () => {
  assert.deepStrictEqual(studentStatuses(undefined, 'ra1-p1'), []);

  // A practice the data file does not list has no due date to compare with,
  // so a delivery against it is reported rather than counted as on time.
  const data = {
    students: [{ id: 'alu-01', name: 'Ana García' }],
    deliveries: [{ studentId: 'alu-01', practiceId: 'ra9-p9', date: '2026-10-20' }],
  };

  assert.deepStrictEqual(studentStatuses(data, 'ra9-p9'), [
    {
      studentId: 'alu-01',
      studentName: 'Ana García',
      practiceId: 'ra9-p9',
      status: 'invalid',
      date: '2026-10-20',
    },
  ]);
});

test('studentStatuses keeps the latest of two deliveries by the same student', () => {
  // A resubmission is the attempt that counts, whichever order the file lists
  // the two in. `2026-10-20` is the later day, so it is the one that counts,
  // and the pair is late rather than on time.
  const data = {
    practices: [{ id: 'ra1-p1', dueDate: '2026-10-15' }],
    students: [{ id: 'alu-01', name: 'Ana García' }],
    deliveries: [
      { studentId: 'alu-01', practiceId: 'ra1-p1', date: '2026-10-12' },
      { studentId: 'alu-01', practiceId: 'ra1-p1', date: '2026-10-20' },
    ],
  };

  assert.deepStrictEqual(studentStatuses(data, 'ra1-p1'), [
    {
      studentId: 'alu-01',
      studentName: 'Ana García',
      practiceId: 'ra1-p1',
      status: 'late',
      date: '2026-10-20',
    },
  ]);
});

test('studentStatuses ignores a duplicate delivery with no usable date', () => {
  const data = {
    practices: [{ id: 'ra1-p1', dueDate: '2026-10-15' }],
    students: [{ id: 'alu-01', name: 'Ana García' }],
    deliveries: [
      { studentId: 'alu-01', practiceId: 'ra1-p1', date: '2026-10-12' },
      { studentId: 'alu-01', practiceId: 'ra1-p1', date: '' },
    ],
  };

  assert.deepStrictEqual(
    studentStatuses(data, 'ra1-p1').map((row) => `${row.status}:${row.date}`),
    ['delivered:2026-10-12'],
  );
});

test('statusLabel gives the invalid status a readable label', () => {
  assert.strictEqual(
    statusLabel({ status: 'invalid', date: '2026-10-20' }),
    'check date (2026-10-20)',
  );
  assert.strictEqual(statusLabel({ status: 'invalid', date: null }), 'check date');
  assert.strictEqual(statusLabel({ status: 'pending', date: null }), 'pending');
});

test('renderStatusTables fills its host with one table per practice', async () => {
  const data = {
    practices: [{ id: 'ra1-p1', name: 'Calculadora de nòmina (Java)', dueDate: '2026-10-15' }],
    students: [
      { id: 'alu-01', name: 'Ana García' },
      { id: 'alu-02', name: 'Biel Ferrer' },
    ],
    deliveries: [
      { studentId: 'alu-01', practiceId: 'ra1-p1', date: '2026-10-14' },
      { studentId: 'alu-02', practiceId: 'ra1-p1', date: '2026-10-20' },
    ],
  };

  // The host is a `<div>` that ends up holding one `<table>` per practice.
  const root = new Element('div');

  await withDocument(() => renderStatusTables(root, data));

  assert.strictEqual(root.children.length, 1);

  // The table is a `<caption>`, a `<thead>` and a `<tbody>`, all built with
  // `createElement`, so the table's own children are the whole markup.
  const table = root.children[0];

  assert.strictEqual(table.tagName, 'TABLE');
  assert.strictEqual(table.className, 'table');

  const [caption, head, body] = table.children;

  assert.strictEqual(caption.tagName, 'CAPTION');
  assert.strictEqual(caption.textContent, 'Calculadora de nòmina (Java) · due 2026-10-15');
  assert.strictEqual(head.tagName, 'THEAD');
  assert.strictEqual(body.tagName, 'TBODY');

  const rows = [head.children[0], ...body.rows];

  assert.strictEqual(rows.length, 3);
  assert.deepStrictEqual(
    rows.map((row) => [
      row.tagName,
      row.cells.map((cell) => cell.tagName).join(','),
      row.cells.map((cell) => cell.textContent).join(' | '),
    ]),
    [
      ['TR', 'TH,TH,TH', 'Student | Delivery date | Status'],
      ['TR', 'TD,TD,TD', 'Ana García | 2026-10-14 | delivered'],
      ['TR', 'TD,TD,TD', 'Biel Ferrer | 2026-10-20 | late'],
    ],
  );
});

test('renderPracticeList fills its host with one item per practice', async () => {
  const list = new Element('ol');

  await withDocument(() =>
    renderPracticeList(list, [
      { id: 'ra1-p1', name: 'Calculadora de nòmina (Java)', dueDate: '2026-10-15' },
      { id: 'ra2-p1', name: 'Repartidor de paquets' },
    ]),
  );

  // Each `<li>` holds the name span first and the due date second.
  assert.strictEqual(list.children.length, 2);
  assert.strictEqual(list.children[0].tagName, 'LI');
  assert.strictEqual(list.children[0].className, 'practice');
  assert.strictEqual(list.children[0].children[0].className, 'practice__name');
  assert.strictEqual(list.children[0].children[0].textContent, 'Calculadora de nòmina (Java)');
  assert.strictEqual(list.children[0].children[1].className, 'practice__due');
  assert.strictEqual(list.children[0].children[1].textContent, 'due 2026-10-15');
  assert.strictEqual(list.children[1].children[1].textContent, 'no due date');
});

test('renderStudentSummary counts one student against every practice', async () => {
  const data = {
    practices: [
      { id: 'ra1-p1', dueDate: '2026-10-15' },
      { id: 'ra2-p1', dueDate: '2026-11-05' },
      { id: 'ra3-p1', dueDate: '2026-11-30' },
    ],
    students: [{ id: 'alu-01', name: 'Ana García' }],
    deliveries: [
      { studentId: 'alu-01', practiceId: 'ra1-p1', date: '2026-10-14' },
      { studentId: 'alu-01', practiceId: 'ra2-p1', date: '2026-11-20' },
    ],
  };

  const root = new Element('div');

  await withDocument(() => renderStudentSummary(root, data));

  // One table, whose header row is followed by one body row per student.
  const [table] = root.children;

  assert.strictEqual(table.tagName, 'TABLE');
  assert.strictEqual(table.className, 'table');

  const [caption, head, body] = table.children;

  assert.strictEqual(caption.textContent, 'Per student · 3 practices');
  assert.strictEqual(head.tagName, 'THEAD');
  assert.strictEqual(body.tagName, 'TBODY');

  const rows = [head.children[0], ...body.rows];

  assert.deepStrictEqual(
    rows.map((row) => row.cells.map((cell) => cell.textContent).join(' | ')),
    [
      'Student | Delivered | Late | Pending | Total',
      'Ana García | 1 delivered | 1 late | 1 pending | 3',
    ],
  );
});

test('loadPractices renders every panel, and says so when the data file fails', async () => {
  const data = {
    practices: [{ id: 'ra1-p1', name: 'Calculadora de nòmina (Java)', dueDate: '2026-10-15' }],
    students: [{ id: 'alu-01', name: 'Ana García' }],
    deliveries: [{ studentId: 'alu-01', practiceId: 'ra1-p1', date: '2026-10-14' }],
  };

  // The practice list, the tables and the summary are filled from the same
  // load, each by its own guarded step.
  const list = new Element('ol');
  const notice = new Element('p');
  const tables = new Element('div');
  const summary = new Element('div');

  await withDocument(async () => {
    await loadPractices('../data/lliuraments.json', list, notice, tables, summary, () =>
      Promise.resolve(response(data)),
    );

    assert.strictEqual(list.children.length, 1);
    assert.strictEqual(tables.children.length, 1);
    assert.strictEqual(summary.children.length, 1);
    assert.strictEqual(notice.hidden, true);
  });

  // A data file that cannot be read leaves every panel empty and shows a
  // notice, rather than throwing.
  const empty = new Element('ol');
  const emptyTables = new Element('div');
  const emptyNotice = new Element('p');
  const emptySummary = new Element('div');

  await withDocument(async () => {
    await loadPractices(
      '../data/lliuraments.json',
      empty,
      emptyNotice,
      emptyTables,
      emptySummary,
      () => Promise.reject(new Error('Failed to fetch')),
    );

    assert.strictEqual(empty.children.length, 0);
    assert.strictEqual(emptyTables.children.length, 0);
    assert.strictEqual(emptySummary.children.length, 0);
    assert.strictEqual(emptyNotice.hidden, false);
    assert.match(emptyNotice.textContent, /Could not load the practice list/);
  });

  // An HTTP answer that is not `ok` is a load that failed, and is shown as one.
  const refused = new Element('p');
  const refusedTables = new Element('div');

  await withDocument(async () => {
    await loadPractices(
      '../data/lliuraments.json',
      null,
      refused,
      refusedTables,
      null,
      () => Promise.resolve(failure(404)),
    );

    assert.strictEqual(refusedTables.children.length, 0);
    assert.strictEqual(refused.hidden, false);
    assert.match(refused.textContent, /HTTP 404/);
  });

  // A file that loads but holds no practices has nothing to render, and says so.
  const emptyFile = new Element('p');
  const emptyFileTables = new Element('div');

  await withDocument(async () => {
    await loadPractices(
      '../data/lliuraments.json',
      null,
      emptyFile,
      emptyFileTables,
      null,
      () => Promise.resolve(response({ practices: [] })),
    );

    assert.strictEqual(emptyFileTables.children.length, 0);
    assert.match(emptyFile.textContent, /has no practices to show/);
  });
});

test('loadPractices leaves a panel it was not given alone', async () => {
  const data = {
    practices: [{ id: 'ra1-p1', dueDate: '2026-10-15' }],
    students: [{ id: 'alu-01', name: 'Ana García' }],
    deliveries: [],
  };

  // A page without a `#student-summary` host must not stop the tables, and a
  // missing notice host must not stop the load.
  const tables = new Element('div');

  await withDocument(async () => {
    await loadPractices('../data/lliuraments.json', null, null, tables, null, () =>
      Promise.resolve(response(data)),
    );

    assert.strictEqual(tables.children.length, 1);
  });
});

test('loadPractices renders the same tables a direct call to the renderer would', async () => {
  const data = {
    practices: [{ id: 'ra1-p1', dueDate: '2026-10-15' }],
    students: [{ id: 'alu-01', name: 'Ana García' }],
    deliveries: [{ studentId: 'alu-01', practiceId: 'ra1-p1', date: '2026-10-20' }],
  };

  const throughLoad = new Element('div');
  const directly = new Element('div');

  await withDocument(async () => {
    await loadPractices('../data/lliuraments.json', null, null, throughLoad, null, () =>
      Promise.resolve(response(data)),
    );

    renderStatusTables(directly, data);

    // The same data reaches the same renderer either way, so a table built
    // during the load is a table built by the renderer.
    const cells = (root) =>
      root.children.flatMap((table) =>
        table.children.flatMap((part) =>
          part.rows.map((row) => row.cells.map((cell) => cell.textContent)),
        ),
      );

    assert.deepStrictEqual(cells(throughLoad), cells(directly));
    assert.deepStrictEqual(cells(throughLoad), [
      ['Student', 'Delivery date', 'Status'],
      ['Ana García', '2026-10-20', 'late'],
    ]);
  });
});

test('loadPractices still renders the tables when the practice list throws', async () => {
  const data = {
    practices: [{ id: 'ra1-p1', dueDate: '2026-10-15' }],
    students: [{ id: 'alu-01', name: 'Ana García' }],
    deliveries: [],
  };

  // A host that cannot be filled: the renderer handed it throws, which is how
  // a broken practice list used to take the status tables down with it.
  // `renderPracticeList` empties the host and then fills it, so a host that
  // can do neither is a host that renders nothing.
  const list = {
    children: [{}],
    replaceChildren() {
      throw new Error('the practice list cannot be rendered');
    },
    append() {
      throw new Error('the practice list cannot be filled');
    },
  };
  const tables = new Element('div');

  await withDocument(async () => {
    await loadPractices('../data/lliuraments.json', list, null, tables, null, () =>
      Promise.resolve(response(data)),
    );

    assert.strictEqual(tables.children.length, 1);
  });
});

test('sortByDueDate puts the earliest due date first', () => {
  const practices = [
    { id: 'ra2-p1', dueDate: '2026-11-05' },
    { id: 'ra1-p1', dueDate: '2026-10-15' },
    { id: 'ra3-p1', dueDate: '2026-12-01' },
  ];

  const sorted = sortByDueDate(practices);

  assert.deepStrictEqual(
    sorted.map((practice) => `${practice.id}:${practice.dueDate}`),
    ['ra1-p1:2026-10-15', 'ra2-p1:2026-11-05', 'ra3-p1:2026-12-01'],
  );
});

test('sortByDueDate returns a new array and leaves the input untouched', () => {
  const practices = [
    { id: 'ra2-p1', dueDate: '2026-11-05' },
    { id: 'ra1-p1', dueDate: '2026-10-15' },
  ];

  const sorted = sortByDueDate(practices);

  assert.notStrictEqual(sorted, practices);
  assert.deepStrictEqual(practices.map((practice) => practice.id), [
    'ra2-p1',
    'ra1-p1',
  ]);
});

test('sortByDueDate keeps practices that share a dueDate in input order', () => {
  const practices = [
    { id: 'ra1-p2', dueDate: '2026-10-15' },
    { id: 'ra1-p1', dueDate: '2026-10-15' },
  ];

  const sorted = sortByDueDate(practices);

  assert.deepStrictEqual(sorted.map((practice) => practice.id), [
    'ra1-p2',
    'ra1-p1',
  ]);
});

test('sortByDueDate returns an empty array for a missing or empty list', () => {
  assert.deepStrictEqual(sortByDueDate([]), []);
  assert.deepStrictEqual(sortByDueDate(undefined), []);
  assert.deepStrictEqual(sortByDueDate(null), []);
});

test('sortByDueDate puts a practice with no due date last', () => {
  const practices = [
    { id: 'ra2-p1' },
    { id: 'ra1-p1', dueDate: '2026-10-15' },
  ];

  const sorted = sortByDueDate(practices);

  assert.deepStrictEqual(
    sorted.map((practice) => `${practice.id}:${practice.dueDate}`),
    ['ra1-p1:2026-10-15', 'ra2-p1:undefined'],
  );
});

test('sortByDueDate takes the practice list only as an argument', () => {
  // A fixture stands in for `data/lliuraments.json`: the loader hands the
  // parsed `practices` array in, so nothing is read from a file or a global.
  // Records use the same keys as the data file (id, raId, name, dueDate,
  // language), so the test proves the shape the page actually receives.
  const data = {
    group: 'DAM1',
    module: { code: 'M03', name: 'Programació', course: 'DAM', hours: 200 },
    practices: [
      {
        id: 'ra2-p1',
        raId: 'ra2',
        name: 'Repartidor de paquets',
        dueDate: '2026-10-20',
        language: 'Java',
      },
      {
        id: 'ra1-p1',
        raId: 'ra1',
        name: 'Calculadora de nòmina (Java)',
        dueDate: '2026-10-15',
        language: 'Java',
      },
    ],
  };

  const sorted = sortByDueDate(data.practices);

  assert.strictEqual(sorted.length, 2);
  assert.deepStrictEqual(
    sorted.map((practice) => `${practice.raId}/${practice.id}`),
    ['ra1/ra1-p1', 'ra2/ra2-p1'],
  );
});
