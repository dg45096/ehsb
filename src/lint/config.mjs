/** Load and validate config/lint-rules.json with explicit diagnostics. */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { DiagnosticCollector, DiagnosticError } from '../core/errors/diagnostics.mjs';

export const DEFAULT_LINT_CONFIG = Object.freeze({
  version: '1.0.0',
  rules: Object.freeze({
    'missing-title': Object.freeze({ id: 'L001', severity: 'error', enabled: true }),
    'broken-internal-link': Object.freeze({ id: 'L002', severity: 'error', enabled: true }),
    'duplicate-heading': Object.freeze({ id: 'L003', severity: 'warning', enabled: true }),
    'empty-body': Object.freeze({ id: 'L004', severity: 'error', enabled: true }),
    'column-mismatch': Object.freeze({ id: 'L005', severity: 'error', enabled: true }),
    'dangerous-html': Object.freeze({ id: 'L006', severity: 'error', enabled: true }),
  }),
  options: Object.freeze({
    columnMarkerPattern: '(?:^|[\\s>])(?:栏目|column)[：:]\\s*([^\\s#\\r\\n<>|]+)',
    maxIssuesPerFile: 100,
  }),
});

const VALID_SEVERITIES = new Set(['error', 'warning', 'info']);

/** Validate a parsed lint-rules object, returning a normalized copy. */
export function validateLintConfig(parsed, filePath = 'config/lint-rules.json') {
  const collector = new DiagnosticCollector();
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new DiagnosticError('E_LINT_CONFIG_INVALID', 'Lint 规则配置必须是 JSON 对象', { filePath });
  }
  if (!parsed.rules || typeof parsed.rules !== 'object' || Array.isArray(parsed.rules)) {
    collector.addError('E_LINT_CONFIG_INVALID', 'Lint 配置缺少 rules 对象', { filePath });
  } else {
    for (const [name, rule] of Object.entries(parsed.rules)) {
      if (!rule || typeof rule !== 'object' || Array.isArray(rule)) {
        collector.addError('E_LINT_CONFIG_INVALID', `规则 "${name}" 定义不是对象`, { filePath });
        continue;
      }
      if (rule.severity !== undefined && !VALID_SEVERITIES.has(rule.severity)) {
        collector.addError('E_LINT_CONFIG_INVALID', `规则 "${name}" 的 severity 非法：${rule.severity}`, {
          filePath,
          details: { rule: name, field: 'severity' },
        });
      }
      if (rule.enabled !== undefined && typeof rule.enabled !== 'boolean') {
        collector.addError('E_LINT_CONFIG_INVALID', `规则 "${name}" 的 enabled 必须为布尔值`, {
          filePath,
          details: { rule: name, field: 'enabled' },
        });
      }
    }
  }
  const options = parsed.options ?? {};
  if (typeof options !== 'object' || Array.isArray(options)) {
    collector.addError('E_LINT_CONFIG_INVALID', 'options 必须是对象', { filePath });
  } else {
    if (options.columnMarkerPattern !== undefined) {
      try {
        new RegExp(options.columnMarkerPattern);
      } catch (error) {
        collector.addError('E_LINT_CONFIG_INVALID', `columnMarkerPattern 不是合法正则：${error.message}`, {
          filePath,
          details: { field: 'columnMarkerPattern' },
        });
      }
    }
    if (options.maxIssuesPerFile !== undefined
        && (!Number.isInteger(options.maxIssuesPerFile) || options.maxIssuesPerFile < 1)) {
      collector.addError('E_LINT_CONFIG_INVALID', 'maxIssuesPerFile 必须为正整数', {
        filePath,
        details: { field: 'maxIssuesPerFile' },
      });
    }
  }
  collector.throwIfErrors('Lint 规则配置校验失败');
  return {
    version: parsed.version ?? DEFAULT_LINT_CONFIG.version,
    rules: { ...DEFAULT_LINT_CONFIG.rules, ...parsed.rules },
    options: { ...DEFAULT_LINT_CONFIG.options, ...options },
  };
}

/** Read lint rules from disk; fall back to defaults when the file is absent. */
export async function loadLintConfig(rootDir, relativePath = 'config/lint-rules.json') {
  const filePath = path.join(rootDir, relativePath);
  let parsed;
  try {
    parsed = JSON.parse(await readFile(filePath, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return { ...DEFAULT_LINT_CONFIG, rules: { ...DEFAULT_LINT_CONFIG.rules } };
    throw new DiagnosticError('E_LINT_CONFIG_INVALID', `无法读取 Lint 配置：${error.message}`, {
      filePath: relativePath,
    });
  }
  return validateLintConfig(parsed, relativePath);
}
