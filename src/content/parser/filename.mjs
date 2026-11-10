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
