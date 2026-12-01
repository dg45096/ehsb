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

test('normalizeHeading fixtures cover 2024/2026 titles, full-width punctuation and mixed tokens', () => {
  for (const { name, input, expected } of fixtures.normalizeHeadings) {
    assert.equal(normalizeHeading(input), expected, name);
  }
});

test('normalizeHeading is idempotent and equates equivalent markup variants', () => {
  for (const { input } of fixtures.normalizeHeadings) {
    const once = normalizeHeading(input);
    assert.equal(normalizeHeading(once), once, input);
  }
  assert.equal(
    normalizeHeading('## **2026百科纪闻：九鼎国际简介-优酷家居**'),
    normalizeHeading('2026百科纪闻：九鼎国际简介-优酷家居')
  );
  assert.equal(normalizeHeading(null), '');
});

test('stripInlineMarkup removes links, emphasis, code and HTML tags', () => {
  assert.equal(
    stripInlineMarkup('!?[label](https://example.com) **a** *b* ~c~ `d` <span>e</span>'),
    '!?label a b c d e'
  );
  assert.equal(stripInlineMarkup(undefined), '');
});
