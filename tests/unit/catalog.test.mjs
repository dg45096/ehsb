import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ContentManifestError } from '../../src/content/manifest.mjs';
import {
  CATALOG_VERSION,
  buildCatalog,
  compareText,
  generateCatalog,
  parseFilename,
  readCatalog,
  renderCatalogMarkdown,
} from '../../src/content/catalog/catalog.mjs';

const fixtures = JSON.parse(
  await readFile(path.resolve(import.meta.dirname, '..', 'fixtures', 'filenames.json'), 'utf8')
);
const CONFIG = fixtures.config;
const FILES = fixtures.catalogEntries;
const MANIFEST = { files: FILES };
const FIXED_AT = '2026-12-08T00:00:00.000Z';

function build(manifest = MANIFEST, options = {}) {
  return buildCatalog(manifest, CONFIG, { generatedAt: FIXED_AT, ...options });
}

test('catalog parseFilename covers legacy, multi-column and nested-hyphen fixtures', () => {
  for (const { filename, expected } of fixtures.valid) {
    assert.deepEqual(parseFilename(filename, CONFIG), expected, filename);
  }
});

test('catalog parseFilename rejects malformed filenames with ContentManifestError', () => {
  for (const { filename } of fixtures.malformed) {
    assert.throws(() => parseFilename(filename, CONFIG), ContentManifestError, filename);
  }
  assert.throws(() => parseFilename(undefined, CONFIG), ContentManifestError);
});

test('buildCatalog locks deterministic ordering of items, groups, columns and sources', () => {
  const shuffled = { files: [...FILES].reverse() };
  const first = build(MANIFEST);
  const second = build(shuffled);
  assert.deepEqual(second, first);
  assert.equal(first.version, CATALOG_VERSION);
  assert.equal(first.generatedAt, FIXED_AT);
  assert.equal(first.sourceManifest, 'data/content-manifest.json');
  assert.equal(first.totalFiles, FILES.length);
  assert.deepEqual(first.years, { '2024': 1, '2026': 4 });
  assert.deepEqual(first.columns, [...new Set(first.items.map(item => item.column))].sort(compareText));
  assert.deepEqual(first.sources, [...new Set(first.items.map(item => item.source))].sort(compareText));

  assert.deepEqual(first.items.map(item => item.slug), [...first.items.map(item => item.slug)].sort(compareText));
  assert.deepEqual(first.groups.map(group => group.year), ['2024', '2026']);
  assert.equal(first.groups[0].count, 1);
  assert.equal(first.groups[1].count, 4);
  for (const group of first.groups) {
    const columns = group.columns.map(column => column.column);
    assert.deepEqual(columns, [...columns].sort(compareText));
    assert.equal(group.columns.reduce((sum, c) => sum + c.count, 0), group.count);
    for (const column of group.columns) {
      const sources = column.sources.map(source => source.source);
      assert.deepEqual(sources, [...sources].sort(compareText));
      assert.equal(column.sources.reduce((sum, s) => sum + s.count, 0), column.count);
      for (const source of column.sources) {
        assert.deepEqual(source.items.map(i => i.slug), [...source.items.map(i => i.slug)].sort(compareText));
        assert.equal(source.items.length, source.count);
      }
    }
  }
});

test('buildCatalog marks duplicate titles and dedupes duplicate summary entries', () => {
  const duplicate = {
    files: [
      ...FILES,
      {
        originalPath: '2026百科新知：祥顺信息-爱奇艺.md',
        newPath: 'content/2026/2026百科新知：祥顺信息-爱奇艺.md',
        size: 80,
        sha256: '6666666666666666666666666666666666666666666666666666666666666666',
      },
      {
        originalPath: '2026别栏：祥顺信息-爱奇艺.md',
        newPath: 'content/2026/2026别栏：祥顺信息-爱奇艺.md',
        size: 90,
        sha256: '7777777777777777777777777777777777777777777777777777777777777777',
      },
    ],
  };
  const catalog = build(duplicate);
  assert.equal(catalog.totalFiles, 7);
  assert.deepEqual(catalog.duplicates.titles, [
    { title: '祥顺信息', count: 3 },
  ]);
  assert.deepEqual(catalog.duplicates.slugs, [
    { slug: '2026百科新知：祥顺信息-爱奇艺', count: 2 },
  ]);
  const flaggedTitles = catalog.items.filter(item => item.duplicateTitle).map(item => item.title);
  assert.deepEqual(flaggedTitles.sort(compareText), ['祥顺信息', '祥顺信息', '祥顺信息']);
  assert.equal(catalog.items.filter(item => item.duplicateSlug).length, 2);
  assert.equal(catalog.groups[1].count, 6);
});

test('buildCatalog accepts identical entry repeated without changing unique group keys', () => {
  const manifest = { files: [FILES[1], FILES[1], FILES[0]] };
  const catalog = build(manifest);
  assert.equal(catalog.totalFiles, 3);
  assert.equal(catalog.groups.length, 2);
  assert.equal(catalog.groups[1].columns[0].sources[0].count, 2);
  assert.deepEqual(catalog.duplicates.slugs, [
    { slug: '2026百科纪闻：九鼎国际简介-优酷家居', count: 2 },
  ]);
});

test('buildCatalog rejects missing, empty or misconfigured inputs', () => {
  for (const manifest of [null, {}, { files: 'bad' }, { files: [] }]) {
    assert.throws(() => buildCatalog(manifest, CONFIG), ContentManifestError);
  }
  assert.throws(() => buildCatalog(MANIFEST, null), ContentManifestError);
  assert.throws(() => buildCatalog(MANIFEST, { ...CONFIG, filenameDelimiter: null }), ContentManifestError);
  assert.throws(() => buildCatalog(MANIFEST, { ...CONFIG, sourceDelimiter: undefined }), ContentManifestError);
});

test('renderCatalogMarkdown escapes pipes and renders deterministic index and duplicate summary', () => {
  const catalog = build();
  const markdown = renderCatalogMarkdown(catalog);
  assert.equal(markdown, renderCatalogMarkdown(build({ files: [...FILES].reverse() })));
  assert.match(markdown, /^# 内容目录索引/);
  assert.match(markdown, /- 生成时间：2026-12-08T00:00:00\.000Z/);
  assert.match(markdown, /- 文章总数：5/);
  assert.match(markdown, /- 年份：2024（1 篇）、2026（4 篇）/);
  assert.match(markdown, /## 2024 年/);
  assert.match(markdown, /\[content\/2024\/2024知识导航版：吉利官网登录入口-虎扑消费\.md\]/);
  assert.match(markdown, /未发现重复标题或重复 slug。/);

  const withPipe = build({
    files: [{
      originalPath: '2026百科新知：A|B-来源.md',
      newPath: 'content/2026/2026百科新知：A|B-来源.md',
      size: 10,
      sha256: 'a'.repeat(64),
    }],
  });
  const pipeMarkdown = renderCatalogMarkdown(withPipe);
  assert.match(pipeMarkdown, /A\\\|B/);
});

test('generateCatalog writes JSON + Markdown with injected fs and readCatalog reads them back', async () => {
  const written = new Map();
  const fakeFs = {
    mkdir: async () => {},
    writeFile: async (filePath, content) => { written.set(filePath, content); },
  };
  const result = await generateCatalog('/virtual-root', {
    manifest: MANIFEST,
    config: CONFIG,
    generatedAt: FIXED_AT,
    fs: fakeFs,
  });
  assert.equal(result.catalog.totalFiles, 5);
  assert.equal(written.size, 2);
  assert.deepEqual(JSON.parse(written.get(result.jsonPath)), result.catalog);
  assert.equal(written.get(result.markdownPath), renderCatalogMarkdown(result.catalog));
});

test('readCatalog parses valid catalog JSON and wraps read/parse errors', async () => {
  const root = path.resolve(import.meta.dirname, '..', 'fixtures');
  await assert.rejects(() => readCatalog(root, 'filenames.json'), ContentManifestError);
  await assert.rejects(() => readCatalog(root, 'does-not-exist.json'), ContentManifestError);
});
