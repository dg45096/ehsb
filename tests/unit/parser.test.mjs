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
  assertValidUtf8,
  assertValidYear,
  decodeUtf8,
  filePathForEntry,
  parseFilename,
  parseFilenameStrict,
  validatePathSegment,
  validateRelativePath,
} from '../../src/content/parser/filename.mjs';

const fixtures = JSON.parse(
  await readFile(path.resolve(import.meta.dirname, '..', 'fixtures', 'filenames.json'), 'utf8')
);
const CONFIG = fixtures.config;
const VALID = Object.fromEntries(fixtures.valid.map(item => [item.name, item]));

test('parseFilenameStrict parses 2024 legacy, 2026 multi-column and punctuation fixtures', () => {
  for (const name of [
    '2024 旧版标题',
    '2026 多栏目标题 A',
    '2026 多栏目标题 B',
    '2026 多栏目标题 C',
    '全角标点与英文逗号',
  ]) {
    const { filename, expected } = VALID[name];
    assert.deepEqual(parseFilenameStrict(filename, CONFIG), expected, name);
  }
});
