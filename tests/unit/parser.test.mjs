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

test('parseFilename with collector accumulates multiple violations without throwing', () => {
  const collector = new DiagnosticCollector();
  const result = parseFilename('1899：-.md', CONFIG, {
    filePath: 'content/1899/1899：-.md',
    yearBucketDir: '2026',
    collector,
  });
  assert.equal(result, null);
  const ruleIds = collector.errors.map(item => item.ruleId);
  assert.ok(ruleIds.includes('E_YEAR_INVALID'));
  assert.ok(ruleIds.includes('E_COLUMN_EMPTY'));
  assert.ok(ruleIds.includes('E_TITLE_EMPTY'));
  assert.ok(ruleIds.includes('E_SOURCE_EMPTY'));
  assert.equal(collector.ok, false);
});

test('parseFilename with collector returns null on invalid year and records diagnostic', () => {
  const collector = new DiagnosticCollector();
  const result = parseFilename('1899百科新知：祥顺信息-爱奇艺.md', CONFIG, { collector });
  assert.equal(result, null);
  assert.equal(collector.errors.length, 1);
  assert.equal(collector.errors[0].ruleId, 'E_YEAR_INVALID');
  assert.deepEqual(collector.errors[0].details, { year: '1899', min: 1900, max: 2100 });
});

test('parseFilename rejects non-string input and uses custom configuration delimiters', () => {
  assert.throws(() => parseFilenameStrict(null, CONFIG), error => (
    error instanceof ValidationError && error.diagnostics[0].ruleId === 'E_FILENAME_INVALID'
  ));
  const custom = { ...CONFIG, filenameDelimiter: '|', sourceDelimiter: '@', contentExtension: '.txt' };
  assert.deepEqual(parseFilenameStrict('2026专题|标题-词@来源.txt', custom), {
    year: '2026',
    column: '专题',
    title: '标题-词',
    source: '来源',
    slug: '2026专题|标题-词@来源',
  });
});

test('assertValidYear enforces 1900-2100 four-digit range and directory agreement', () => {
  assert.equal(assertValidYear('2024', 'a.md'), '2024');
  assert.equal(assertValidYear('2100', 'a.md', '2100'), '2100');
  for (const [year, bucket] of [['1899', null], ['2101', null], ['26', null], ['', null], ['2024', '2026'], [null, null]]) {
    assert.throws(
      () => assertValidYear(year, 'a.md', bucket),
      error => error instanceof DiagnosticError && error.ruleId === 'E_YEAR_INVALID'
    );
  }
});

test('validatePathSegment and validateRelativePath reject traversal, absolute and unsafe segments', () => {
  const collector = new DiagnosticCollector();
  assert.equal(validatePathSegment('2026百科新知.md', 'content/2026/2026百科新知.md', collector), true);
  assert.equal(validateRelativePath('content/2026/2026百科新知.md', collector), true);
  assert.equal(collector.ok, true);

  for (const bad of [
    '',
    '.',
    '..',
    '.hidden.md',
    ' leading.md',
    'trailing.md ',
    'a/b.md',
    'a\\b.md',
    'a:b.md',
    'a<b>.md',
    'bad.md.',
    'a\u0000b.md',
  ]) {
    const c = new DiagnosticCollector();
    assert.equal(validatePathSegment(bad, 'x', c), false, bad);
    assert.equal(c.errors[0].ruleId, 'E_PATH_UNSAFE_SEGMENT', bad);
  }

  for (const bad of [
    '',
    null,
    '/content/2026/a.md',
    'C:/content/2026/a.md',
    'content\\2026\\a.md',
    'content/../2026/a.md',
    '../a.md',
    'content/./2026/a.md',
  ]) {
    const c = new DiagnosticCollector();
    assert.equal(validateRelativePath(bad, c, 'path-hint'), false, String(bad));
    assert.equal(c.errors[0].ruleId, 'E_PATH_UNSAFE_SEGMENT', String(bad));
    assert.equal(c.errors[0].filePath, 'path-hint');
  }
});

test('decodeUtf8 and assertValidUtf8 reject invalid bytes, BOM, replacement chars and control chars', () => {
  const text = '2026百科新知：祥顺信息-爱奇艺.md';
  assert.equal(decodeUtf8(Buffer.from(text, 'utf8'), 'a.md'), text);
  assert.equal(decodeUtf8(new Uint8Array(Buffer.from(text, 'utf8')), 'a.md'), text);

  const badBytes = Buffer.from([0xff, 0xfe, 0x41]);
  assert.throws(
    () => decodeUtf8(badBytes, 'a.md'),
    error => error instanceof DiagnosticError && error.ruleId === 'E_ENCODING_UTF8_INVALID'
  );
  const collector = new DiagnosticCollector();
  assert.equal(decodeUtf8(badBytes, 'a.md', { collector }), null);
  assert.equal(collector.errors[0].ruleId, 'E_ENCODING_UTF8_INVALID');
  assert.equal(decodeUtf8('not bytes', 'a.md', { collector }), null);
  assert.equal(collector.errors.length, 2);

  for (const invalid of ['\uFFFD', '\uFEFF标题', '标题\u0000正文']) {
    assert.throws(
      () => assertValidUtf8(invalid, 'a.md'),
      error => error instanceof DiagnosticError && error.ruleId === 'E_ENCODING_UTF8_INVALID'
    );
  }
  assert.throws(
    () => assertValidUtf8(42, 'a.md'),
    error => error instanceof DiagnosticError && error.ruleId === 'E_ENCODING_UTF8_INVALID'
  );
});

test('filePathForEntry builds repo-relative POSIX path', () => {
  assert.equal(
    filePathForEntry({ year: '2024', filename: '2024知识导航版：吉利官网登录入口-虎扑消费.md' }, CONFIG),
    'content/2024/2024知识导航版：吉利官网登录入口-虎扑消费.md'
  );
});
