/**
 * Strict filename parser with structured diagnostics for catalog inputs.
 * Replaces silent skips with explicit, rule-tagged validation failures.
 */
import path from 'node:path';
import { DiagnosticCollector, DiagnosticError, MAX_YEAR, MIN_YEAR } from '../../core/errors/diagnostics.mjs';

const FORBIDDEN_SEGMENT_CHARS = /[\\/:*?"<>|\x00-\x1f\x7f]/;

/** Validate a single POSIX path segment (directory or filename). */
export function validatePathSegment(segment, filePath, collector) {
  const target = collector ?? new DiagnosticCollector();
  if (typeof segment !== 'string' || segment.length === 0) {
    target.addError('E_PATH_UNSAFE_SEGMENT', `空路径片段：${filePath ?? '<unknown>'}`, {
      filePath,
      details: { segment },
    });
    return false;
  }
  const unsafe = segment === '.' || segment === '..'
    || segment.startsWith('.')
    || segment !== segment.trim()
    || FORBIDDEN_SEGMENT_CHARS.test(segment)
    || /[.]$/.test(segment);
  if (unsafe) {
    target.addError('E_PATH_UNSAFE_SEGMENT', `不安全的路径片段 "${segment}"：${filePath ?? '<unknown>'}`, {
      filePath,
      details: { segment },
    });
    return false;
  }
  return true;
}

/** Validate a repo-relative POSIX path: no absolute paths, traversal or unsafe segments. */
export function validateRelativePath(relativePath, collector, absoluteHint = null) {
  const target = collector ?? new DiagnosticCollector();
  const location = absoluteHint ?? relativePath;
  if (typeof relativePath !== 'string' || relativePath.length === 0 || relativePath.includes('\\')) {
    target.addError('E_PATH_UNSAFE_SEGMENT', `路径格式不合法：${location ?? '<unknown>'}`, {
      filePath: location,
      details: { relativePath },
    });
    return false;
  }
  if (relativePath.startsWith('/') || /^[a-zA-Z]:/.test(relativePath)) {
    target.addError('E_PATH_UNSAFE_SEGMENT', `禁止使用绝对路径：${relativePath}`, {
      filePath: location,
      details: { relativePath },
    });
    return false;
  }
  let ok = true;
  for (const segment of relativePath.split('/')) {
    if (!validatePathSegment(segment, location, target)) ok = false;
  }
  return ok;
}

/** Validate a decoded UTF-8 string against replacement chars, BOM and control chars. */
export function assertValidUtf8(text, filePath) {
  if (typeof text !== 'string') {
    throw new DiagnosticError('E_ENCODING_UTF8_INVALID', `UTF-8 解码结果不是字符串：${filePath ?? '<unknown>'}`, {
      filePath,
    });
  }
  if (text.includes('\uFFFD') || text.charCodeAt(0) === 0xFEFF || /[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(text)) {
    throw new DiagnosticError('E_ENCODING_UTF8_INVALID', `文件不是合法的 UTF-8 文本：${filePath ?? '<unknown>'}`, {
      filePath,
    });
  }
  return text;
}

/**
 * Strictly decode bytes as UTF-8 using TextDecoder's fatal mode.
 * Throws E_ENCODING_UTF8_INVALID on invalid byte sequences.
 */
