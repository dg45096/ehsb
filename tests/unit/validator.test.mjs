import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  DiagnosticCollector,
  DiagnosticError,
  ValidationError,
} from '../../src/core/errors/diagnostics.mjs';
import {
  assertValidContentInputs,
  validateContentEncoding,
  validateContentInputs,
  validateFilesEncoding,
} from '../../src/content/validator/validator.mjs';

const fixtures = JSON.parse(
  await readFile(path.resolve(import.meta.dirname, '..', 'fixtures', 'filenames.json'), 'utf8')
);
const CONFIG = fixtures.config;
const VALID_ENTRIES = fixtures.catalogEntries;

function paths(entries) {
  return entries.map(entry => entry.newPath);
}

test('validateContentInputs accepts fixture entries and returns clean report', () => {
  const report = validateContentInputs(VALID_ENTRIES, CONFIG, { source: 'data/content-manifest.json' });
  assert.equal(report.ok, true);
  assert.equal(report.checked, VALID_ENTRIES.length);
  assert.equal(report.errorCount, 0);
  assert.deepEqual(report.ruleCounts, {});
  assert.equal(report.source, 'data/content-manifest.json');
  assert.deepEqual(report.errors, []);
  assert.doesNotThrow(() => assertValidContentInputs(VALID_ENTRIES, CONFIG));
});

test('validateContentInputs accepts string entries and custom delimiters', () => {
  const custom = { ...CONFIG, filenameDelimiter: '|', sourceDelimiter: '@' };
  const report = validateContentInputs([
    'content/2026/2026专题|标题-词@来源.md',
    'content/2024/2024知识导航版|吉利官网登录入口@虎扑消费.md',
  ], custom);
  assert.equal(report.ok, true);
  assert.equal(report.checked, 2);
});

test('validateContentInputs rejects non-array and empty input with E_MANIFEST_INVALID', () => {
  for (const input of [null, {}, 'content/2026/a.md', undefined]) {
    assert.throws(
      () => validateContentInputs(input, CONFIG, { throwOnError: true }),
      error => {
        assert.ok(error instanceof ValidationError);
        assert.equal(error.diagnostics[0].ruleId, 'E_MANIFEST_INVALID');
        return true;
      }
    );
  }
  const empty = validateContentInputs([], CONFIG);
  assert.equal(empty.ok, false);
  assert.equal(empty.errorCount, 1);
  assert.equal(empty.errors[0].ruleId, 'E_MANIFEST_INVALID');
});

test('validateContentInputs asserts exact rule IDs and error payloads for malformed filenames', () => {
  const cases = [
    {
      entry: { newPath: 'content/2026/2026百科新知：标题无来源.md' },
      ruleId: 'E_DELIMITER_SOURCE_MISSING',
      details: { delimiter: '-' },
    },
    {
      entry: { newPath: 'content/2026/2026百科新知标题-来源.md' },
      ruleId: 'E_DELIMITER_COLUMN_MISSING',
      details: { delimiter: '：' },
    },
    {
      entry: { newPath: 'content/2026/2026：祥顺信息-爱奇艺.md' },
      ruleId: 'E_COLUMN_EMPTY',
    },
    {
      entry: { newPath: 'content/2026/2026百科新知：祥顺信息-.md' },
      ruleId: 'E_SOURCE_EMPTY',
    },
    {
      entry: { newPath: 'content/2026/1899百科新知：祥顺信息-爱奇艺.md' },
      ruleId: 'E_YEAR_INVALID',
      details: { year: '1899', min: 1900, max: 2100 },
    },
    {
      entry: { newPath: 'content/2026/2024知识导航版：吉利官网登录入口-虎扑消费.md' },
      ruleId: 'E_YEAR_INVALID',
      details: { year: '2024', directoryYear: '2026' },
    },
    {
      entry: { newPath: 'content/2026/2026百科新知：祥顺信息-爱奇艺.txt' },
      ruleId: 'E_FILENAME_INVALID',
      details: { filename: '2026百科新知：祥顺信息-爱奇艺.txt' },
    },
    {
      entry: { newPath: 'content/2026/../2026百科新知：祥顺信息-爱奇艺.md' },
      ruleId: 'E_PATH_UNSAFE_SEGMENT',
    },
    {
      entry: { newPath: '/content/2026/2026百科新知：祥顺信息-爱奇艺.md' },
      ruleId: 'E_PATH_UNSAFE_SEGMENT',
    },
    {
      entry: { newPath: '' },
      ruleId: 'E_MANIFEST_INVALID',
    },
    {
      entry: { newPath: null },
      ruleId: 'E_MANIFEST_INVALID',
    },
    {
      entry: { newPath: 'content/2026/2026百科新知：祥顺信息-爱奇艺.md', originalPath: '../outside.md' },
      ruleId: 'E_PATH_UNSAFE_SEGMENT',
    },
  ];

  for (const { entry, ruleId, details } of cases) {
    const report = validateContentInputs([entry], CONFIG);
    assert.equal(report.ok, false, JSON.stringify(entry));
    assert.equal(report.errorCount, 1, JSON.stringify(entry));
    const diagnostic = report.errors[0];
    assert.equal(diagnostic.ruleId, ruleId, JSON.stringify(entry));
    assert.ok(diagnostic.suggestion.length > 0);
    if (details) assert.deepEqual(diagnostic.details, details, JSON.stringify(entry));
  }
});

test('validateContentInputs detects duplicate slugs with conflictsWith payload', () => {
  const entries = [
    { newPath: 'content/2026/2026百科新知：祥顺信息-爱奇艺.md' },
    { newPath: 'content/2026/2026百科新知：祥顺信息-爱奇艺.md' },
  ];
  const report = validateContentInputs(entries, CONFIG);
  assert.equal(report.ok, false);
  assert.equal(report.errorCount, 1);
  assert.equal(report.errors[0].ruleId, 'E_SLUG_DUPLICATE');
  assert.deepEqual(report.errors[0].details, {
    slug: '2026百科新知：祥顺信息-爱奇艺',
    conflictsWith: entries[0].newPath,
  });
  assert.throws(
    () => assertValidContentInputs(entries, CONFIG),
    error => error instanceof ValidationError && error.diagnostics[0].ruleId === 'E_SLUG_DUPLICATE'
  );
});

test('validateContentInputs accumulates multiple errors and merges an external collector', () => {
  const collector = new DiagnosticCollector();
  const report = validateContentInputs([
    { newPath: 'content/2026/bad-name.md' },
    { newPath: 'content/2026/2026百科新知：标题无来源.md' },
    { newPath: 'content/2026/2026百科新知：祥顺信息-爱奇艺.md', originalPath: '../evil.md' },
  ], CONFIG, { collector });
  assert.equal(report.ok, false);
  assert.equal(report.errorCount, 3);
  assert.deepEqual(report.ruleCounts, {
    E_DELIMITER_COLUMN_MISSING: 1,
    E_DELIMITER_SOURCE_MISSING: 1,
    E_PATH_UNSAFE_SEGMENT: 1,
  });
  assert.equal(collector.errors.length, 3);
});

test('validateContentEncoding enforces strict UTF-8 with collector and throw modes', () => {
  const ok = Buffer.from('2026百科新知：祥顺信息-爱奇艺', 'utf8');
  assert.equal(validateContentEncoding(ok, 'a.md'), '2026百科新知：祥顺信息-爱奇艺');

  const bad = Buffer.from([0xc3, 0x28]);
  assert.throws(
    () => validateContentEncoding(bad, 'a.md'),
    error => error instanceof DiagnosticError && error.ruleId === 'E_ENCODING_UTF8_INVALID'
  );
  const collector = new DiagnosticCollector();
  assert.equal(validateContentEncoding(bad, 'a.md', collector), null);
  assert.equal(collector.errors.length, 1);
  assert.equal(collector.errors[0].ruleId, 'E_ENCODING_UTF8_INVALID');
  assert.equal(collector.errors[0].filePath, 'a.md');
});

test('validateFilesEncoding checks every file on disk and reports UTF-8 violations', async () => {
  const root = path.resolve(import.meta.dirname, '..', 'fixtures');
  const utf8Path = 'filenames.json';
  const report = await validateFilesEncoding(root, [utf8Path], { throwOnError: true });
  assert.equal(report.ok, true);
  assert.equal(report.checked, 1);
  assert.equal(report.errorCount, 0);
});
