import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  extractHeadings,
  extractLinks,
  extractPlainText,
  normalizeHeading,
  parseMarkdown,
  stripInlineMarkup,
} from '../../src/lint/markdown.mjs';
import { compareText } from '../../src/content/catalog/catalog.mjs';

const fixtures = JSON.parse(
  await readFile(path.resolve(import.meta.dirname, '..', 'fixtures', 'filenames.json'), 'utf8')
);
