/**
 * Structured diagnostics shared by the content parser, validator and CLI.
 * Every diagnostic carries a stable rule ID, a repo-relative file path and an actionable fix.
 */

export const RULES = Object.freeze({
  E_FILENAME_INVALID: Object.freeze({
    title: '文件名或扩展名不合法',
    suggestion: '使用 .md 扩展名且文件名非空，例如 2026百科新知：标题-来源.md。',
  }),
  E_PATH_UNSAFE_SEGMENT: Object.freeze({
    title: '路径片段不安全',
    suggestion: '移除 ../、绝对路径、反斜杠、控制字符及 <>:"|?* 等字符，禁止以点号或空格开头/结尾。',
  }),
  E_DELIMITER_COLUMN_MISSING: Object.freeze({
    title: '缺少栏目分隔符',
    suggestion: '在年份/栏目与正文之间补充配置中的栏目分隔符（默认“：”），例如 2026百科新知：标题-来源.md。',
  }),
  E_DELIMITER_SOURCE_MISSING: Object.freeze({
    title: '缺少来源分隔符',
    suggestion: '在标题与来源之间补充配置中的来源分隔符（默认“-”），例如 2026百科新知：标题-来源.md。',
  }),
  E_YEAR_INVALID: Object.freeze({
    title: '年份非法或与目录不一致',
    suggestion: '使用 1900-2100 之间的四位年份前缀（或省略年份以采用 defaultYear），并确保与所在年份目录一致。',
  }),
  E_COLUMN_EMPTY: Object.freeze({
    title: '栏目标题为空',
    suggestion: '在栏目分隔符前填写栏目名称，例如 2026百科新知：标题-来源.md。',
  }),
  E_TITLE_EMPTY: Object.freeze({
    title: '文章标题为空',
    suggestion: '在栏目分隔符后、来源分隔符前填写非空标题，例如 2026百科新知：标题-来源.md。',
  }),
  E_SOURCE_EMPTY: Object.freeze({
    title: '来源为空',
    suggestion: '在来源分隔符后填写非空来源名称，例如 2026百科新知：标题-来源.md。',
  }),
  E_ENCODING_UTF8_INVALID: Object.freeze({
    title: 'UTF-8 解码失败',
    suggestion: '将文件重新保存为合法 UTF-8 编码（不含非法字节序列），然后重新运行命令。',
  }),
  E_SLUG_DUPLICATE: Object.freeze({
    title: '重复 slug',
    suggestion: '重命名冲突文件使文件名（不含扩展名）唯一，或在源目录中移除重复文档。',
  }),
  E_MANIFEST_INVALID: Object.freeze({
    title: '清单结构不合法',
    suggestion: '重新运行 npm run manifest:migrate 生成包含 files 数组且每项含 originalPath/newPath 的清单。',
  }),
  E_CONFIG_INVALID: Object.freeze({
    title: '配置不合法',
    suggestion: '检查 config/repo-config.json 中的分隔符、默认年份与路径配置是否为非空合法值。',
  }),
  E_HASH_MISMATCH: Object.freeze({
    title: '文件字节或摘要与清单不一致',
    suggestion: '核对文件是否被篡改；内容合法时重新运行 npm run manifest:migrate 刷新 SHA-256。',
  }),
  E_LINT_CONFIG_INVALID: Object.freeze({
    title: 'Lint 规则配置不合法',
    suggestion: '检查 config/lint-rules.json 中 rules 的定义：severity 必须为 error/warning/info，enabled 必须为布尔值。',
  }),
  E_LINT_REPORT_INVALID: Object.freeze({
    title: 'Lint 报告结构不合法',
    suggestion: '重新运行 npm run check-content 生成 reports/content-lint.json。',
  }),
  E_MANIFEST_INCOMPLETE: Object.freeze({
    title: '内容清单未覆盖全部内容文件',
    suggestion: '运行 npm run manifest:migrate 重新生成包含所有 Markdown 文件的清单。',
  }),
});

export const MIN_YEAR = 1900;
export const MAX_YEAR = 2100;

/** Base error retained for API compatibility with earlier manifest consumers. */
export class ContentManifestError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = 'ContentManifestError';
  }
}

/** Single rule violation with file path, rule ID and fix suggestion. */
export class DiagnosticError extends ContentManifestError {
  constructor(ruleId, message, options = {}) {
    super(message, options);
    this.name = 'DiagnosticError';
    this.ruleId = RULES[ruleId] ? ruleId : 'E_MANIFEST_INVALID';
    this.filePath = options.filePath ?? null;
    this.suggestion = options.suggestion ?? RULES[this.ruleId].suggestion;
    this.details = options.details ?? null;
  }

  toDiagnostic() {
    return {
      ruleId: this.ruleId,
      filePath: this.filePath,
      message: this.message,
      suggestion: this.suggestion,
      ...(this.details ? { details: this.details } : {}),
    };
  }

  toJSON() {
    return this.toDiagnostic();
  }

  format() {
    return formatDiagnostic(this.toDiagnostic());
  }
}

/** Aggregated validation failure containing all collected diagnostics. */
export class ValidationError extends ContentManifestError {
  constructor(diagnostics, message) {
    super(message ?? `内容校验失败：发现 ${diagnostics.length} 处错误`);
    this.name = 'ValidationError';
    this.diagnostics = diagnostics.map(item => (
      item instanceof DiagnosticError ? item.toDiagnostic() : item
    ));
  }

  toJSON() {
    return { ok: false, errors: this.diagnostics };
  }

  format() {
    return formatDiagnostics(this.diagnostics);
  }
}

/** Format one diagnostic for human-readable CLI output. */
export function formatDiagnostic(diagnostic) {
  const location = diagnostic.filePath ?? '<unknown>';
  const detail = diagnostic.details ? ` (${JSON.stringify(diagnostic.details)})` : '';
  return `[${diagnostic.ruleId}] ${location}: ${diagnostic.message}${detail}\n`
    + `  修复建议: ${diagnostic.suggestion}`;
}

/** Format a list of diagnostics as a single report. */
export function formatDiagnostics(diagnostics) {
  return diagnostics.map(formatDiagnostic).join('\n');
}

/** Collect diagnostics without aborting on the first violation. */
export class DiagnosticCollector {
  constructor() {
    this.errors = [];
  }

  add(diagnostic) {
    const item = diagnostic instanceof DiagnosticError
      ? diagnostic.toDiagnostic()
      : {
        ruleId: RULES[diagnostic.ruleId] ? diagnostic.ruleId : 'E_MANIFEST_INVALID',
        filePath: diagnostic.filePath ?? null,
        message: diagnostic.message,
        suggestion: diagnostic.suggestion ?? RULES[diagnostic.ruleId ?? 'E_MANIFEST_INVALID'].suggestion,
        ...(diagnostic.details ? { details: diagnostic.details } : {}),
      };
    this.errors.push(item);
    return item;
  }

  addError(ruleId, message, options = {}) {
    return this.add(new DiagnosticError(ruleId, message, options));
  }

  merge(collectorOrList) {
    const list = Array.isArray(collectorOrList) ? collectorOrList : collectorOrList.errors;
    for (const item of list) this.add(item);
    return this;
  }

  get ok() {
    return this.errors.length === 0;
  }

  report(checked = 0, source = null) {
    const ruleCounts = {};
    for (const error of this.errors) {
      ruleCounts[error.ruleId] = (ruleCounts[error.ruleId] ?? 0) + 1;
    }
    return {
      ok: this.ok,
      checked,
      ...(source ? { source } : {}),
      errorCount: this.errors.length,
      ruleCounts,
      errors: this.errors,
    };
  }

  throwIfErrors(message) {
    if (!this.ok) throw new ValidationError(this.errors, message);
  }
}

export function formatReport(report) {
  return formatDiagnostics(report.errors);
}
