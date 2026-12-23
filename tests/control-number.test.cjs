const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, dependencies = {}, globals = {}) {
  const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8')
    .replace(/import\.meta\.env/g, '({})');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2023 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(compiled, {
    exports, console, URLSearchParams,
    require(name) {
      if (!(name in dependencies)) throw new Error(`Unexpected dependency: ${name}`);
      return dependencies[name];
    },
    ...globals,
  }, { filename: file });
  return exports;
}

const mapping = load('src/utils/sheetMapping.ts');
const workbooks = load('src/utils/workbooks.ts');
const numbers = load('src/utils/controlNumber.ts', { './sheetMapping': mapping });
const date = '2026-10-08';

test('ENVI continues after 1306 even when incorrect 1299 and 1300 are later in the sheet', () => {
  const highest = numbers.findHighestControlNumber('ENVI', [
    'E26-998', 'E26-1306', '', 'E26-1299', 'E26-1300', 'E25-9999', 'W26-9999',
  ], date);
  assert.equal(highest, 'E26-1306');
  assert.equal(numbers.generateNextControlNumber('ENVI', highest, date), 'E26-1307');
});

test('a new year starts at 001 and malformed controls are ignored', () => {
  const highest = numbers.findHighestControlNumber('ENVI', ['E25-1306', 'E26-invalid', 'E26-1306x'], date);
  assert.equal(highest, null);
  assert.equal(numbers.generateNextControlNumber('ENVI', highest, date), 'E26-001');
});

function apiWithFetch(fetch) {
  return load('src/utils/api.ts', {
    './auth': { getSettings: () => ({ spreadsheetId: 'selected-workbook' }) },
    './db': {}, './sheetMapping': mapping,
  }, { fetch });
}

test('numbering reads the selected Google Sheet directly with caching disabled', async () => {
  const api = apiWithFetch(async (url, options) => {
    const parsed = new URL(url, 'https://example.test');
    assert.equal(parsed.pathname, '/api/sheet-data');
    assert.equal(parsed.searchParams.get('sheetId'), 'selected-workbook');
    assert.equal(parsed.searchParams.get('tab'), 'SWAB 2026');
    assert.equal(parsed.searchParams.get('controlNumbersOnly'), 'true');
    assert.equal(options.cache, 'no-store');
    return { ok: true, json: async () => ({ controlNumbers: ['E26-1306'] }) };
  });
  assert.equal((await api.fetchSheetControlNumbers('SWAB 2026'))[0], 'E26-1306');
});

test('failed or invalid numbering reads throw instead of falling back to stale data', async () => {
  for (const response of [
    { ok: false },
    { ok: true, json: async () => [] },
    { ok: true, json: async () => ({ controlNumbers: [null] }) },
  ]) {
    await assert.rejects(apiWithFetch(async () => response).fetchSheetControlNumbers('SWAB 2026'));
  }
});

test('the server includes controls on unnamed rows and merged sample groups', async () => {
  const handler = load('api/sheet-data.ts', {
    '../src/utils/workbooks.js': workbooks,
    './_sheets.js': { getSheetsClient: async () => ({ spreadsheets: { values: {
      get: async () => ({ data: { values: [
        ['Tracker'], ['CONTROL #', 'SAMPLE'], ['E26-1298', 'Old sample'],
        ['E26-1306', 'Inner dome'], ['', 'Outer dome'], ['E26-1308', ''],
        ['E26-1299', 'MV01'],
      ] } }),
    } } }) },
  }).default;
  let result;
  const headers = {};
  const res = {
    setHeader: (name, value) => { headers[name] = value; },
    status(code) { assert.equal(code, 200); return this; },
    json(data) { result = data; },
  };
  await handler({ method: 'GET', query: { sheetId: 'selected-workbook', tab: 'SWAB 2026', controlNumbersOnly: 'true' } }, res);
  assert.deepEqual(Array.from(result.controlNumbers), ['E26-1298', 'E26-1306', 'E26-1308', 'E26-1299']);
  assert.equal(headers['Cache-Control'], 'no-store');
});

test('the ENVI submission lookup bypasses the mirror and propagates read failures', async () => {
  let fail = false;
  const db = load('src/utils/db.ts', {
    idb: {}, './firebase': { db: {} }, 'firebase/firestore': {},
    './sheetMapping': mapping, './controlNumber': numbers,
    './api': {
      fetchLiveSheetData: () => { throw new Error('Must not read the mirror'); },
      fetchSheetControlNumbers: async tab => {
        assert.equal(tab, 'SWAB 2026');
        if (fail) throw new Error('Sheet unavailable');
        return ['E26-1306', 'E26-1299', 'E26-1300'];
      },
    },
  });
  assert.equal(await db.getHighestControlNumberForSubmission('ENVI', date, true), 'E26-1306');
  fail = true;
  await assert.rejects(db.getHighestControlNumberForSubmission('ENVI', date, true), /Sheet unavailable/);
});

test('swab and water numbers have four digits from 2027, matching the pre-filled sheets', () => {
  assert.equal(numbers.generateNextControlNumber('ENVI', null, '2027-01-04'), 'E27-0001');
  assert.equal(numbers.generateNextControlNumber('WATER', null, '2027-01-04'), 'W27-0001');
  assert.equal(numbers.generateNextControlNumber('ENVI', 'E27-0009', '2027-01-04'), 'E27-0010');
  assert.equal(numbers.generateNextControlNumber('RawMats', null, '2027-01-04'), '27-001');
  assert.equal(numbers.generateNextControlNumber('WATER', 'W26-009', '2026-12-31'), 'W26-010');
});

test('each year keeps its own official workbook; other IDs are left alone', () => {
  const { OFFICIAL_WORKBOOKS: books, workbookFor } = workbooks;
  for (const selected of [books[2026], books[2027]]) {
    assert.equal(workbookFor(selected, 'SWAB 2026'), books[2026]);
    assert.equal(workbookFor(selected, 'RM,FG,SFG 2027'), books[2027]);
    assert.equal(workbookFor(selected, 2027), books[2027]);
    assert.equal(workbookFor(selected, 'MIC', new Date('2026-12-31T15:59:00Z')), books[2026]);
    assert.equal(workbookFor(selected, 'MIC', new Date('2026-12-31T16:00:00Z')), books[2027]);
  }
  assert.equal(workbookFor('custom-workbook', 'SWAB 2027'), 'custom-workbook');
});

test('a lone pre-filled number on a tab with no samples is still free', async () => {
  const read = async (rows) => {
    let requested;
    const handler = load('api/sheet-data.ts', {
      '../src/utils/workbooks.js': workbooks,
      './_sheets.js': { getSheetsClient: async () => ({ spreadsheets: { values: {
        get: async (request) => { requested = request; return { data: { values: rows } }; },
      } } }) },
    }).default;
    let body;
    await handler({ method: 'GET', query: { sheetId: workbooks.OFFICIAL_WORKBOOKS[2026], tab: 'SWAB 2027', controlNumbersOnly: 'true' } }, {
      setHeader() {}, status() { return this; }, json(data) { body = data; },
    });
    assert.equal(requested.spreadsheetId, workbooks.OFFICIAL_WORKBOOKS[2027]);
    return Array.from(body.controlNumbers);
  };
  assert.deepEqual(await read([['CONTROL #', 'SAMPLE'], ['E27-0001']]), []);
  assert.deepEqual(await read([['CONTROL #', 'SAMPLE'], ['E27-0001', 'MV01']]), ['E27-0001']);
});
