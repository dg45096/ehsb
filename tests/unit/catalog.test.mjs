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
