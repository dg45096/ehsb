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

/** Build a deterministic lint report from per-file lint results. */
export function buildLintReport(results, options = {}) {
  const issues = [];
  const files = [];
  for (const result of results) {
    files.push({
      filePath: result.filePath,
      ok: result.issues.length === 0,
      issueCount: result.issues.length,
    });
    issues.push(...result.issues);
  }
  files.sort((a, b) => a.filePath.localeCompare(b.filePath, 'en'));
  issues.sort(
    (a, b) => a.filePath.localeCompare(b.filePath, 'en')
      || a.line - b.line
      || a.ruleId.localeCompare(b.ruleId)
      || a.message.localeCompare(b.message)
  );

  const ruleCounts = {};
  const severityCounts = { error: 0, warning: 0, info: 0 };
  for (const issue of issues) {
    ruleCounts[issue.ruleId] = (ruleCounts[issue.ruleId] ?? 0) + 1;
    severityCounts[issue.severity] = (severityCounts[issue.severity] ?? 0) + 1;
  }
  const errorCount = severityCounts.error;

  return validateLintReport({
    version: LINT_REPORT_VERSION,
    generatedAt: options.generatedAt ?? new Date().toISOString(),
    ok: errorCount === 0,
    sourceManifest: options.sourceManifest ?? 'data/content-manifest.json',
    summary: {
      checkedFiles: files.length,
      okFiles: files.filter(f => f.ok).length,
      issueCount: issues.length,
      errorCount,
      warningCount: severityCounts.warning,
      infoCount: severityCounts.info,
      ruleCounts,
    },
    files,
    issues,
  });
}

/** Render a concise console summary with deduplicated rule statistics. */
export function formatLintSummary(report, options = {}) {
  const { summary } = report;
  const lines = [
    `Content lint: checked ${summary.checkedFiles} files, ${summary.okFiles} clean, `
    + `${summary.errorCount} errors, ${summary.warningCount} warnings, ${summary.infoCount} info.`,
  ];
  const entries = Object.entries(summary.ruleCounts).sort(([a], [b]) => a.localeCompare(b));
  for (const [ruleId, count] of entries) {
    lines.push(`  ${ruleId}: ${count}`);
  }
  const maxDetails = options.maxDetails ?? 20;
  for (const issue of report.issues.slice(0, maxDetails)) {
    lines.push(`  [${issue.ruleId}] ${issue.filePath}:${issue.line} ${issue.message}`);
  }
  const hidden = report.issues.length - Math.min(maxDetails, report.issues.length);
  if (hidden > 0) lines.push(`  ... ${hidden} more issue(s); see ${options.reportPath ?? 'reports/content-lint.json'}`);
  if (options.reportPath) lines.push(`Report: ${options.reportPath}`);
  return lines.join('\n');
}
