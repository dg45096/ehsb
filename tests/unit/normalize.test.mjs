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

test('parseMarkdown normalizes BOM/CRLF, parses frontmatter and masks fenced code', () => {
  const source = '\uFEFF---\r\nTitle: "2026百科新知"\r\n---\r\n'
    + '# 真实标题\r\n\r\n```md\r\n# 伪标题\r\n[假链接](https://invalid)\r\n```\r\n'
    + '正文 [真链接](https://example.com) 与 `code`\r\n';
  const parsed = parseMarkdown(source);
  assert.deepEqual(parsed.frontmatter, { title: '2026百科新知' });
  assert.equal(parsed.frontmatterRaw, 'Title: "2026百科新知"');
  assert.equal(parsed.codeBlocks.length, 1);
  assert.deepEqual(parsed.codeBlocks[0], {
    startLine: 4,
    endLine: 7,
    language: 'md',
    lines: ['# 伪标题', '[假链接](https://invalid)', '```'],
  });
  assert.deepEqual(extractHeadings(parsed), [{ level: 1, text: '真实标题', line: 3 }]);
  assert.deepEqual(extractLinks(parsed), [
    { isImage: false, label: '真链接', target: 'https://example.com', line: 8 },
  ]);
  assert.equal(extractPlainText(parsed), '真实标题 正文 真链接 与 code');
});

test('parseMarkdown handles setext headings, HTML comments and unclosed fences', () => {
  const parsed = parseMarkdown('<!-- 注释 -->\n合规标题\n===\n二级标题\n---\n\n~~~\n# 未闭合代码块\n');
  assert.deepEqual(extractHeadings(parsed), [
    { level: 1, text: '合规标题', line: 2 },
    { level: 2, text: '二级标题', line: 4 },
  ]);
  assert.equal(parsed.codeBlocks.length, 1);
  assert.equal(parsed.codeBlocks[0].endLine, 7);
  assert.throws(() => parseMarkdown(123), TypeError);
});

test('compareText uses deterministic UTF-16 code-unit ordering', () => {
  assert.equal(compareText('2024知识导航版', '2026百科新知') < 0, true);
  assert.equal(compareText('a', 'ab') < 0, true);
  assert.equal(compareText('A', 'a') < 0, true);
  assert.equal(compareText('相同', '相同'), 0);
  const values = ['2026百科新知', '2024知识导航版', '2026百科纪闻', 'A', 'a'];
  assert.deepEqual([...values].sort(compareText), ['2024知识导航版', '2026百科纪闻', '2026百科新知', 'A', 'a']);
});
