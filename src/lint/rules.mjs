/**
 * Markdown content quality rules.
 * Each rule receives { filePath, parsed, headings, links, htmlTags, plainText,
 * config, facets, resolveTarget } and returns an array of lint issues.
 */
import path from 'node:path';
import { normalizeHeading } from './markdown.mjs';

const DANGEROUS_TAGS = new Set([
  'script', 'iframe', 'object', 'embed', 'applet', 'form', 'input',
  'button', 'meta', 'base', 'link', 'style', 'svg', 'math', 'template',
]);
const DANGEROUS_ATTR_RE = /(\bon[a-z]+\s*=|:\s*)/i;
const EXTERNAL_PROTOCOL_RE = /^[a-z][a-z0-9+.-]*:/i;
const SAFE_PROTOCOL_RE = /^(?:https?:|mailto:|tel:)/i;
const ANCHOR_RE = /^#(.+)$/;
const BLOCKED_SCHEME_RE = /^(?:javascript|vbscript|data|file):/i;

/** L001: require an H1 heading outside code blocks. */
export function checkMissingTitle(ctx) {
  if (ctx.headings.some(h => h.level === 1)) return [];
  return [issue(ctx, 'missing-title', 1, '文档缺少一级标题（# 标题）')];
}

/** L002: ensure relative/internal links resolve to existing content and valid headings. */
