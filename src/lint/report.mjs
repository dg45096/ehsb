/** Deterministic machine-readable and console reporting for content lint results. */
import { DiagnosticError } from '../core/errors/diagnostics.mjs';

export const LINT_REPORT_VERSION = '1.0.0';
export const LINT_EXIT_CODES = Object.freeze({
  OK: 0,
  LINT_ERRORS: 1,
  USAGE_ERROR: 2,
  FATAL: 3,
});

/** Validate a lint report object before persisting or consuming it. */
export function validateLintReport(report) {
  const required = ['version', 'generatedAt', 'ok', 'summary', 'files', 'issues'];
  if (!report || typeof report !== 'object' || required.some(key => report[key] === undefined)
      || !Array.isArray(report.files) || !Array.isArray(report.issues)
      || !report.summary || typeof report.summary !== 'object') {
    throw new DiagnosticError('E_LINT_REPORT_INVALID', 'Lint 报告结构不合法', {
      filePath: 'reports/content-lint.json',
    });
  }
  return report;
}
