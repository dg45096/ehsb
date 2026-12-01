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
