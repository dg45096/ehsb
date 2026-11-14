/**
 * Repository-wide Markdown content lint runner.
 * Checks missing titles, broken internal links, duplicate headings, empty bodies,
 * inconsistent column markers and dangerous HTML across verified manifest files.
 */
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DiagnosticError, loadConfig, loadManifest } from '../content/manifest.mjs';
import { decodeUtf8, parseFilenameStrict } from '../content/parser/filename.mjs';
import { loadLintConfig } from './config.mjs';
import {
  extractHeadings,
  extractHtmlTags,
  extractLinks,
  extractPlainText,
  parseMarkdown,
} from './markdown.mjs';
import { lintDocument } from './rules.mjs';
import { buildLintReport } from './report.mjs';

/** Resolve a relative Markdown link within the content root; reject unsafe paths. */
export function makeLinkResolver(rootDir, contentRoot, knownPaths, headingsByFile) {
  const baseDir = path.posix.join(rootDir.split(path.sep).join('/'), contentRoot);
  const known = new Set(knownPaths);
  return {
    resolveTarget(rawPath) {
      if (rawPath.includes('\\') || /^[a-zA-Z]:/.test(rawPath) || rawPath.startsWith('/')) return null;
      const segments = rawPath.split('/');
      if (segments.some(seg => seg === '..' || seg === '.' || seg === '')) return null;
      const resolved = path.posix.normalize(path.posix.join(contentRoot, rawPath));
      if (resolved !== contentRoot && !resolved.startsWith(`${contentRoot}/`)) return null;
      return known.has(resolved) ? resolved : null;
    },
    resolveHeadings(anchor, filePath = null) {
      const key = normalizeAnchor(anchor);
      if (!key) return false;
      const headings = filePath ? (headingsByFile.get(filePath) ?? []) : null;
      if (headings) return headings.has(key);
      for (const set of headingsByFile.values()) {
        if (set.has(key)) return true;
      }
      return false;
    },
    baseDir,
  };
}

function normalizeAnchor(anchor) {
  return String(anchor).trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s+/g, ' ');
}

/** Parse and lint a single Markdown document without filesystem access. */
export function lintMarkdownText(text, filePath, options = {}) {
  const parsed = parseMarkdown(text);
  const headings = extractHeadings(parsed);
  const links = extractLinks(parsed);
  const htmlTags = extractHtmlTags(parsed);
  const plainText = extractPlainText(parsed);
  return {
    parsed,
    headings,
    links,
    htmlTags,
    plainText,
    issues: lintDocument({
      filePath,
      parsed,
      headings,
      links,
      htmlTags,
      plainText,
      config: options.lintConfig?.options ?? {},
      facets: options.facets ?? null,
      rules: options.lintConfig?.rules ?? {},
      resolveTarget: options.resolveTarget ?? (() => null),
      resolveHeadings: options.resolveHeadings ?? (() => false),
    }, options.lintConfig?.options ?? {}),
  };
}

/**
 * Lint all Markdown files listed in the content manifest.
 * Throws DiagnosticError on invalid encoding, unsafe paths or invalid config.
 */
export async function lintContent(rootDir, options = {}) {
  const repoConfig = options.repoConfig ?? await loadConfig(rootDir);
  const lintConfig = options.lintConfig ?? await loadLintConfig(
    rootDir,
    repoConfig.lintRulesPath ?? 'config/lint-rules.json'
  );
  const manifestRel = options.manifestPath ?? repoConfig.manifestPath;
  const manifest = options.manifest ?? await loadManifest(rootDir, manifestRel);
  const entries = (manifest.files ?? []).map(entry => ({
    filePath: entry.newPath,
    originalPath: entry.originalPath,
    sha256: entry.sha256,
  }));
  if (entries.length === 0) {
    throw new DiagnosticError('E_MANIFEST_INVALID', '内容清单为空，无法执行 lint', {
      filePath: manifestRel,
    });
  }

  const knownPaths = new Set(entries.map(entry => entry.filePath));
  const documents = [];
  const headingsByFile = new Map();

  for (const entry of entries) {
    const bytes = options.inputs?.get(entry.filePath)
      ?? await readFile(path.join(rootDir, entry.filePath));
    const text = decodeUtf8(bytes, entry.filePath);
    const parsed = parseMarkdown(text);
    const headings = extractHeadings(parsed);
    headingsByFile.set(entry.filePath, new Set(headings.map(h => normalizeAnchor(h.text))));
    const filename = path.posix.basename(entry.filePath);
    const parts = entry.filePath.split('/');
    const yearBucketDir = parts.length >= 3 && parts[0] === repoConfig.contentRoot ? parts[1] : null;
    const facets = parseFilenameStrict(filename, repoConfig, {
      filePath: entry.filePath,
      yearBucketDir,
    });
    documents.push({
      entry,
      parsed,
      headings,
      facets,
      links: extractLinks(parsed),
      htmlTags: extractHtmlTags(parsed),
      plainText: extractPlainText(parsed),
    });
  }

  const resolver = makeLinkResolver(rootDir, repoConfig.contentRoot, knownPaths, headingsByFile);
  const results = documents.map(doc => ({
    filePath: doc.entry.filePath,
    issues: lintDocument({
      filePath: doc.entry.filePath,
      parsed: doc.parsed,
      headings: doc.headings,
      links: doc.links,
      htmlTags: doc.htmlTags,
      plainText: doc.plainText,
      facets: doc.facets,
      config: lintConfig.options,
      rules: lintConfig.rules,
      resolveTarget: resolver.resolveTarget,
      resolveHeadings: resolver.resolveHeadings,
    }, lintConfig.options),
  }));

  const report = buildLintReport(results, {
    generatedAt: options.generatedAt,
    sourceManifest: manifestRel,
  });
  const reportRel = repoConfig.lintReportPath ?? 'reports/content-lint.json';
  const reportPath = options.reportPath ?? path.join(rootDir, reportRel);
  if (options.writeReport !== false) {
    await mkdir(path.dirname(reportPath), { recursive: true });
    const writeOut = options.fs?.writeFile ?? writeFile;
    await writeOut(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  }
  return { report, reportPath, reportRel, lintConfig };
}
