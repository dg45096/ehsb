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
