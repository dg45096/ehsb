/**
 * Minimal, dependency-free Markdown reader for content linting.
 * Handles frontmatter, fenced code blocks, ATX/setext headings, links and
 * inline HTML without rewriting any source content.
 */

export const FRONTMATTER_RE = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;
export const FENCE_RE = /^([ \t]*)(`{3,}|~{3,})/;
const ATX_HEADING_RE = /^[ \t]{0,3}(#{1,6})[ \t]+(.*?)[ \t]*#*[ \t]*$/;
const SETEXT_HEADING_RE = /^[ \t]{0,3}(={3,}|-{3,})[ \t]*$/;
const LINK_RE = /(!?)\[([^\]\r\n]*)\]\(([^)\r\n]*)\)/g;
const HTML_TAG_RE = /<!--[\s\S]*?-->|<\/?([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*)>/g;
const CODE_SPAN_RE = /(`+)([\s\S]*?)\1/g;

/**
 * Split a Markdown document into frontmatter (parsed key/value map, raw text)
 * and body text with fenced code blocks masked out for structural rules.
 */
export function parseMarkdown(text) {
  if (typeof text !== 'string') {
    throw new TypeError('parseMarkdown expects a string');
  }
  const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  let frontmatter = {};
  let frontmatterRaw = null;
  let body = normalized;

  const match = normalized.match(FRONTMATTER_RE);
  if (match) {
    frontmatterRaw = match[1];
    frontmatter = parseFrontmatter(frontmatterRaw);
    body = normalized.slice(match[0].length);
  }

  const lines = body.split('\n');
  const maskedLines = [];
  const codeBlocks = [];
  let fenceChar = null;
  let fenceLen = 0;
  let fenceIndent = 0;
  let fenceStart = 0;
  let currentBlock = null;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const fence = line.match(FENCE_RE);
    if (fenceChar === null) {
      if (fence && !(fence[2][0] === '`' && fence[2].length > 3 && fence[2].includes('`'))) {
        fenceChar = fence[2][0];
        fenceLen = fence[2].length;
        fenceIndent = fence[1].length;
        fenceStart = i + 1;
        const info = line.slice(fence[0].length).trim().split(/\s+/)[0] ?? '';
        currentBlock = { startLine: fenceStart, endLine: 0, language: info, lines: [] };
        maskedLines.push('');
      } else {
        maskedLines.push(line);
      }
    } else {
      currentBlock.lines.push(line);
      maskedLines.push('');
      const closes = fence[0] === fenceChar.repeat(fenceLen)
        && fence[1].length <= fenceIndent
        && line.slice(fence[0].length).trim() === '';
      if (closes || i === lines.length - 1) {
        currentBlock.endLine = i + 1;
        codeBlocks.push(currentBlock);
        fenceChar = null;
        fenceLen = 0;
        currentBlock = null;
      }
    }
  }

  return {
    frontmatter,
    frontmatterRaw,
    body,
    lines,
    maskedText: maskedLines.join('\n'),
    codeBlocks,
  };
}

function parseFrontmatter(raw) {
  const result = {};
  for (const line of raw.split('\n')) {
    const pair = line.match(/^([A-Za-z0-9_-]+)[ \t]*:[ \t]*(.*)$/);
    if (!pair) continue;
    const value = pair[2].trim().replace(/^["']|["']$/g, '');
    if (value) result[pair[1].toLowerCase()] = value;
  }
  return result;
}

/**
 * Collect headings outside fenced code blocks.
 * Returns { level, text, line } for each ATX or setext heading.
 */
export function extractHeadings(parsed) {
  const headings = [];
  const lines = parsed.maskedText.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const atx = line.match(ATX_HEADING_RE);
    if (atx) {
      const text = stripInlineMarkup(atx[2]).trim();
      if (text) headings.push({ level: atx[1].length, text, line: i + 1 });
      continue;
    }
    if (line.trim() && i + 1 < lines.length) {
      const setext = lines[i + 1].match(SETEXT_HEADING_RE);
      if (setext) {
        const text = stripInlineMarkup(line).trim();
        if (text) {
          headings.push({ level: setext[1][0] === '=' ? 1 : 2, text, line: i + 1 });
        }
        i += 1;
      }
    }
  }
  return headings;
}

/** Collect Markdown links/images outside fenced code blocks and inline code spans. */
export function extractLinks(parsed) {
  const links = [];
  const text = maskCodeSpans(parsed.maskedText);
  const offsetToLine = buildLineLookup(text);
  for (const match of text.matchAll(LINK_RE)) {
    links.push({
      isImage: match[1] === '!',
      label: match[2],
      target: match[3].trim(),
      line: offsetToLine(match.index),
    });
  }
  return links;
}

/** Collect HTML tags outside fenced code blocks and inline code spans. */
export function extractHtmlTags(parsed) {
  const tags = [];
  const text = maskCodeSpans(parsed.maskedText);
  const offsetToLine = buildLineLookup(text);
  for (const match of text.matchAll(HTML_TAG_RE)) {
    tags.push({
      tag: match[1] ? match[1].toLowerCase() : 'comment',
      attrs: match[2] ?? '',
      raw: match[0],
      line: offsetToLine(match.index),
    });
  }
  return tags;
}

/** Strip inline emphasis/code/link syntax to obtain comparable heading text. */
export function stripInlineMarkup(text) {
  return String(text)
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_~`]/g, '')
    .replace(/<[^>]*>/g, '');
}

/** Normalize heading text for duplicate detection and GitHub-style anchor matching. */
export function normalizeHeading(text) {
  return stripInlineMarkup(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/\s+/g, ' ');
}

/** Extract readable plain text from the body (excluding frontmatter and code blocks). */
export function extractPlainText(parsed) {
  return maskCodeSpans(parsed.maskedText)
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]*>/g, '')
    .replace(/[ \t\r\n]+/g, ' ')
    .trim();
}

function maskCodeSpans(text) {
  return text.replace(CODE_SPAN_RE, (full, ticks, content) => `${ticks}${' '.repeat(content.length)}${ticks}`);
}

function buildLineLookup(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '\n') starts.push(i + 1);
  }
  return index => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (starts[mid] <= index) low = mid;
      else high = mid - 1;
    }
    return low + 1;
  };
}
