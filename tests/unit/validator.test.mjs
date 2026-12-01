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
