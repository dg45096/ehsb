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

test('parseFilenameStrict treats nested hyphens via lastIndexOf(sourceDelimiter)', () => {
  const { filename, expected } = VALID['嵌套连字符（来源分隔符取最后一个）'];
  const facets = parseFilenameStrict(filename, CONFIG);
  assert.deepEqual(facets, expected);
  assert.equal(facets.title, 'jch金彩汇-首页');
  assert.equal(facets.source, '谷歌专题');

  const deeplyNested = '2026第一合集：a-b-c-腾讯基金.md';
  assert.deepEqual(parseFilenameStrict(deeplyNested, CONFIG), {
    year: '2026',
    column: '第一合集',
    title: 'a-b-c',
    source: '腾讯基金',
    slug: '2026第一合集：a-b-c-腾讯基金',
  });
});

test('parseFilenameStrict preserves CJK/ASCII mixed tokens and default year fallback', () => {
  for (const name of [
    'CJK/ASCII 混合词元（数字与小写字母）',
    'CJK/ASCII 混合词元（ASCII 开头标题与数字来源）',
    'ASCII 开头的标题',
    '无年份前缀回退默认年份',
  ]) {
    const { filename, expected } = VALID[name];
    assert.deepEqual(parseFilenameStrict(filename, CONFIG), expected, name);
  }
});

test('parseFilenameStrict reports exact rule IDs for malformed filenames', () => {
  for (const { name, filename, ruleId } of fixtures.malformed) {
    assert.throws(
      () => parseFilenameStrict(filename, CONFIG),
      error => {
        assert.ok(error instanceof ValidationError, name);
        assert.equal(error.diagnostics.length, 1, name);
        assert.equal(error.diagnostics[0].ruleId, ruleId, name);
        assert.ok(error.diagnostics[0].suggestion.length > 0, name);
        return true;
      },
      name
    );
  }
});
