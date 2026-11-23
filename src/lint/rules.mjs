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
export function checkDuplicateHeading(ctx) {
  const seen = new Map();
  const issues = [];
  for (const heading of ctx.headings) {
    const key = normalizeHeading(heading.text);
    if (!key) continue;
    if (seen.has(key)) {
      issues.push(issue(
        ctx,
        'duplicate-heading',
        heading.line,
        `重复标题 "${heading.text}"（首次出现于第 ${seen.get(key)} 行）`
      ));
    } else {
      seen.set(key, heading.line);
    }
  }
  return issues;
}

/** L004: require non-empty readable body text beyond headings, markup and images. */
export function checkEmptyBody(ctx) {
  const hasText = /[\p{L}\p{N}]/u.test(ctx.plainText);
  if (!hasText) {
    return [issue(ctx, 'empty-body', 1, '文档正文为空或仅包含标题/空白/图片')];
  }
  return [];
}

/** L005: check column marker (frontmatter or inline) against the filename column. */
export function checkColumnMismatch(ctx) {
  if (!ctx.facets?.column) return [];
  const expected = ctx.facets.column.trim();
  const inlinePattern = new RegExp(ctx.config.columnMarkerPattern, 'm');
  let declared = ctx.parsed.frontmatter.column ?? ctx.parsed.frontmatter['栏目'];
  let line = 1;

  if (typeof declared !== 'string' || !declared.trim()) {
    const match = ctx.parsed.maskedText.match(inlinePattern);
    if (match) {
      declared = match[1].trim();
      const before = ctx.parsed.maskedText.slice(0, match.index);
      line = before.split('\n').length;
    }
  }
  if (typeof declared !== 'string' || !declared.trim()) return [];
  if (declared.trim() !== expected) {
    return [issue(
      ctx,
      'column-mismatch',
      line,
      `栏目标记 "${declared.trim()}" 与文件名栏目 "${expected}" 不一致`
    )];
  }
  return [];
}

/** L006: detect dangerous HTML tags, inline event handlers and unsafe schemes. */
export function checkDangerousHtml(ctx) {
  const issues = [];
  for (const tag of ctx.htmlTags) {
    if (tag.tag === 'comment') continue;
    if (DANGEROUS_TAGS.has(tag.tag)) {
      issues.push(issue(ctx, 'dangerous-html', tag.line, `禁止使用 <${tag.tag}> 标签`));
      continue;
    }
    if (DANGEROUS_ATTR_RE.test(tag.attrs)) {
      issues.push(issue(ctx, 'dangerous-html', tag.line, `<${tag.tag}> 包含内联事件或危险属性`));
      continue;
    }
    const href = tag.attrs.match(/\b(?:href|src|xlink:href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const url = href ? (href[1] ?? href[2] ?? href[3] ?? '').trim() : '';
    if (BLOCKED_SCHEME_RE.test(url) || (url && EXTERNAL_PROTOCOL_RE.test(url) && !SAFE_PROTOCOL_RE.test(url))) {
      issues.push(issue(ctx, 'dangerous-html', tag.line, `<${tag.tag}> 使用了危险协议："${url}"`));
    }
  }
  return issues;
}

export const RULE_CHECKS = Object.freeze({
  'missing-title': checkMissingTitle,
  'broken-internal-link': checkBrokenInternalLink,
  'duplicate-heading': checkDuplicateHeading,
  'empty-body': checkEmptyBody,
  'column-mismatch': checkColumnMismatch,
  'dangerous-html': checkDangerousHtml,
});

function issue(ctx, ruleId, line, message) {
  const definition = ctx.rules[ruleId] ?? {};
  return {
    ruleId,
    code: definition.id ?? null,
    severity: definition.severity ?? 'error',
    filePath: ctx.filePath,
    line,
    message,
    suggestion: definition.suggestion ?? '',
  };
}

/** Pure single-document lint entry point used by the runner and unit tests. */
export function lintDocument(input, options = {}) {
  const rules = input.rules ?? options.rules ?? {};
  const parsed = input.parsed;
  const headings = input.headings ?? [];
  const links = input.links ?? [];
  const htmlTags = input.htmlTags ?? [];
  const ctx = {
    filePath: input.filePath,
    parsed,
    headings,
    links,
    htmlTags,
    plainText: input.plainText ?? '',
    config: input.config ?? { columnMarkerPattern: '(?:^|[\\s>])(?:栏目|column)[：:]\\s*([^\\s#\\r\\n<>|]+)' },
    facets: input.facets ?? null,
    rules,
    resolveTarget: input.resolveTarget ?? (() => null),
    resolveHeadings: input.resolveHeadings ?? (() => false),
  };
  const issues = [];
  const maxIssues = Math.max(1, Number(options.maxIssuesPerFile) || 100);
  for (const [name, check] of Object.entries(RULE_CHECKS)) {
    const definition = rules[name];
    if (!definition || definition.enabled === false) continue;
    for (const found of check(ctx)) {
      issues.push(found);
      if (issues.length >= maxIssues) return issues;
    }
  }
  issues.sort((a, b) => a.line - b.line || String(a.ruleId).localeCompare(b.ruleId));
  return issues;
}

export { path };
