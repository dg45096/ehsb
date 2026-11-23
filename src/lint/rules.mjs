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
export function checkBrokenInternalLink(ctx) {
  const issues = [];
  const seen = new Set();
  for (const link of ctx.links) {
    const target = link.target;
    if (!target || target.startsWith('#') && target.length === 1) {
      // Empty target and bare "#" are malformed internal links.
      issues.push(issue(ctx, 'broken-internal-link', link.line, `无效的内部链接目标："${target}"`));
      continue;
    }
    const anchorOnly = target.match(ANCHOR_RE);
    if (anchorOnly) {
      if (!ctx.resolveHeadings(decodeURIComponent(anchorOnly[1]))) {
        issues.push(issue(ctx, 'broken-internal-link', link.line, `文档内锚点不存在：#${anchorOnly[1]}`));
      }
      continue;
    }
    if (EXTERNAL_PROTOCOL_RE.test(target)) {
      if (!SAFE_PROTOCOL_RE.test(target)) {
        issues.push(issue(ctx, 'broken-internal-link', link.line, `不安全的链接协议："${target}"`));
      }
      continue;
    }
    if (target.startsWith('//')) continue;

    const [rawPath, rawAnchor] = target.split('#', 2);
    const cleanPath = decodeURIComponent(rawPath.split('?')[0]).trim();
    if (!cleanPath) {
      if (rawAnchor && !ctx.resolveHeadings(decodeURIComponent(rawAnchor))) {
        issues.push(issue(ctx, 'broken-internal-link', link.line, `文档内锚点不存在：#${rawAnchor}`));
      }
      continue;
    }

    const resolved = ctx.resolveTarget(cleanPath);
    const key = `${link.line}:${target}`;
    if (seen.has(key)) continue;
    seen.add(key);

    if (!resolved) {
      issues.push(issue(ctx, 'broken-internal-link', link.line, `内部链接目标不存在："${target}"`));
      continue;
    }
    if (rawAnchor && !ctx.resolveHeadings(decodeURIComponent(rawAnchor), resolved)) {
      issues.push(issue(ctx, 'broken-internal-link', link.line, `内部链接锚点不存在："${target}"`));
    }
  }
  return issues;
}

/** L003: detect duplicate headings (case/punctuation-insensitive) within one document. */
