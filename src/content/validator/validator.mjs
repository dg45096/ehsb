/**
 * Boundary validation for content catalog inputs: encoding, filename facets,
 * duplicate slugs and unsafe path segments. Always fails explicitly with
 * structured diagnostics (rule ID, file path, fix suggestion).
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  DiagnosticCollector,
  DiagnosticError,
  ValidationError,
} from '../../core/errors/diagnostics.mjs';
import {
  decodeUtf8,
  parseFilename,
  validateRelativePath,
} from '../parser/filename.mjs';

/** Validate raw bytes decode as strict UTF-8, returning the decoded text. */
export function validateContentEncoding(bytes, filePath, collector = null) {
  return decodeUtf8(bytes, filePath, { collector });
}

/**
 * Validate a set of catalog path entries (manifest `files` or simulated input).
 * Each entry must provide `newPath`; `originalPath` is checked when present.
 */
export function validateContentInputs(entries, config, options = {}) {
  const collector = options.collector ?? new DiagnosticCollector();
  if (!Array.isArray(entries)) {
    collector.addError('E_MANIFEST_INVALID', '内容输入必须是数组', {
      filePath: options.source ?? null,
    });
    collector.throwIfErrors('内容输入校验失败');
    return collector.report(0, options.source ?? null);
  }
  if (entries.length === 0) {
    collector.addError('E_MANIFEST_INVALID', '内容输入为空，没有可校验的文件', {
      filePath: options.source ?? null,
    });
    collector.throwIfErrors('内容输入校验失败');
    return collector.report(0, options.source ?? null);
  }

  const extension = config.contentExtension ?? '.md';
  const slugPaths = new Map();
  for (const entry of entries) {
    const relativePath = typeof entry === 'string' ? entry : entry?.newPath;
    const location = relativePath ?? '<unknown>';
    if (!relativePath || typeof relativePath !== 'string') {
      collector.addError('E_MANIFEST_INVALID', '清单条目缺少有效的 newPath', { filePath: location });
      continue;
    }
    const pathOk = validateRelativePath(relativePath, collector, location);
    if (typeof entry === 'object' && entry.originalPath !== undefined) {
      validateRelativePath(entry.originalPath, collector, entry.originalPath);
    }
    if (!pathOk) continue;

    const parts = relativePath.split('/');
    const filename = parts[parts.length - 1];
    if (!filename.endsWith(extension)) {
      collector.addError('E_FILENAME_INVALID', `内容文件必须以 ${extension} 结尾：${relativePath}`, {
        filePath: relativePath,
        details: { filename },
      });
      continue;
    }
    const yearBucketDir = parts.length >= 3 && parts[0] === (config.contentRoot ?? 'content')
      ? parts[1]
      : null;
    const facets = parseFilename(filename, config, {
      filePath: relativePath,
      yearBucketDir,
      collector,
    });
    if (!facets) continue;

    const existing = slugPaths.get(facets.slug);
    if (existing) {
      collector.addError('E_SLUG_DUPLICATE', `重复 slug "${facets.slug}"：${relativePath} 与 ${existing}`, {
        filePath: relativePath,
        details: { slug: facets.slug, conflictsWith: existing },
      });
    } else {
      slugPaths.set(facets.slug, relativePath);
    }
  }

  const report = collector.report(entries.length, options.source ?? null);
  if (options.throwOnError) collector.throwIfErrors(`内容输入校验失败：${report.errorCount} 处错误`);
  return report;
}

/**
 * Read every manifest file from disk and validate strict UTF-8 decoding.
 * Useful before building a catalog or performing any text transformation.
 */
export async function validateFilesEncoding(rootDir, entries, options = {}) {
  const collector = options.collector ?? new DiagnosticCollector();
  let checked = 0;
  for (const entry of entries ?? []) {
    const relativePath = typeof entry === 'string' ? entry : entry?.newPath;
    if (!relativePath) continue;
    checked += 1;
    validateContentEncoding(await readFile(path.join(rootDir, relativePath)), relativePath, collector);
  }
  const report = collector.report(checked, options.source ?? null);
  if (options.throwOnError) collector.throwIfErrors(`UTF-8 编码校验失败：${report.errorCount} 处错误`);
  return report;
}

/** Convenience wrapper that throws ValidationError when any input violates a rule. */
export function assertValidContentInputs(entries, config, options = {}) {
  return validateContentInputs(entries, config, { ...options, throwOnError: true });
}

export { DiagnosticError, ValidationError };
