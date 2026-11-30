import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DiagnosticCollector,
  DiagnosticError,
  MAX_YEAR,
  MIN_YEAR,
  RULES,
  ValidationError,
  formatDiagnostic,
  formatDiagnostics,
  formatReport,
} from '../../src/core/errors/diagnostics.mjs';

test('RULES covers every diagnostic family with title and actionable suggestion', () => {
  const expected = [
    'E_FILENAME_INVALID',
    'E_PATH_UNSAFE_SEGMENT',
    'E_DELIMITER_COLUMN_MISSING',
    'E_DELIMITER_SOURCE_MISSING',
    'E_YEAR_INVALID',
    'E_COLUMN_EMPTY',
    'E_TITLE_EMPTY',
    'E_SOURCE_EMPTY',
    'E_ENCODING_UTF8_INVALID',
    'E_SLUG_DUPLICATE',
    'E_MANIFEST_INVALID',
    'E_CONFIG_INVALID',
    'E_HASH_MISMATCH',
    'E_LINT_CONFIG_INVALID',
    'E_LINT_REPORT_INVALID',
    'E_MANIFEST_INCOMPLETE',
  ];
  assert.equal(Object.isFrozen(RULES), true);
  for (const id of expected) {
    assert.equal(typeof RULES[id].title, 'string');
    assert.ok(RULES[id].title.length > 0);
    assert.ok(RULES[id].suggestion.length > 0);
    assert.equal(Object.isFrozen(RULES[id]), true);
  }
  assert.equal(MIN_YEAR, 1900);
  assert.equal(MAX_YEAR, 2100);
});

test('DiagnosticError builds structured payload, defaults and formatted output', () => {
  const error = new DiagnosticError('E_SOURCE_EMPTY', '来源为空', {
    filePath: 'content/2026/a.md',
    details: { filename: 'a.md' },
  });
  assert.equal(error.name, 'DiagnosticError');
  assert.equal(error.ruleId, 'E_SOURCE_EMPTY');
  assert.equal(error.filePath, 'content/2026/a.md');
  assert.equal(error.suggestion, RULES.E_SOURCE_EMPTY.suggestion);
  assert.deepEqual(error.details, { filename: 'a.md' });
  assert.deepEqual(error.toDiagnostic(), {
    ruleId: 'E_SOURCE_EMPTY',
    filePath: 'content/2026/a.md',
    message: '来源为空',
    suggestion: RULES.E_SOURCE_EMPTY.suggestion,
    details: { filename: 'a.md' },
  });
  assert.deepEqual(error.toJSON(), error.toDiagnostic());
  assert.equal(error.format(), formatDiagnostic(error.toDiagnostic()));
  assert.match(error.format(), /\[E_SOURCE_EMPTY\] content\/2026\/a\.md: 来源为空/);
  assert.match(error.format(), /修复建议:/);
});

test('DiagnosticError falls back to E_MANIFEST_INVALID for unknown rules and honors overrides', () => {
  const unknown = new DiagnosticError('E_NOT_A_RULE', '未知规则', { filePath: 'x.md' });
  assert.equal(unknown.ruleId, 'E_MANIFEST_INVALID');
  assert.equal(unknown.suggestion, RULES.E_MANIFEST_INVALID.suggestion);

  const custom = new DiagnosticError('E_COLUMN_EMPTY', '自定义消息', {
    suggestion: '手工修复建议',
    details: { column: '' },
  });
  assert.equal(custom.filePath, null);
  assert.equal(custom.suggestion, '手工修复建议');
  assert.equal(formatDiagnostic(custom.toDiagnostic()), formatDiagnostic({
    ruleId: 'E_COLUMN_EMPTY',
    filePath: null,
    message: '自定义消息',
    suggestion: '手工修复建议',
    details: { column: '' },
  }));
  assert.match(formatDiagnostic(custom.toDiagnostic()), /<unknown>/);
});

test('DiagnosticCollector accumulates, merges, counts by rule and throws ValidationError', () => {
  const first = new DiagnosticCollector();
  assert.equal(first.ok, true);
  first.addError('E_SLUG_DUPLICATE', '重复 slug', {
    filePath: 'content/2026/b.md',
    details: { slug: 'b' },
  });
  first.addError('E_SLUG_DUPLICATE', '重复 slug', { filePath: 'content/2026/c.md' });
  assert.equal(first.ok, false);

  const second = new DiagnosticCollector();
  second.add(new DiagnosticError('E_YEAR_INVALID', '非法年份', { filePath: 'content/2024/x.md' }));
  first.merge(second);

  const report = first.report(7, 'data/content-manifest.json');
  assert.equal(report.ok, false);
  assert.equal(report.checked, 7);
  assert.equal(report.source, 'data/content-manifest.json');
  assert.equal(report.errorCount, 3);
  assert.deepEqual(report.ruleCounts, { E_SLUG_DUPLICATE: 2, E_YEAR_INVALID: 1 });
  assert.equal(report.errors.length, 3);

  assert.throws(
    () => first.throwIfErrors('汇总失败'),
    error => {
      assert.ok(error instanceof ValidationError);
      assert.equal(error.message, '汇总失败');
      assert.equal(error.diagnostics.length, 3);
      assert.equal(error.diagnostics[0].ruleId, 'E_SLUG_DUPLICATE');
      assert.deepEqual(error.toJSON(), { ok: false, errors: report.errors });
      return true;
    }
  );
  assert.equal(formatReport(report), formatDiagnostics(report.errors));
  assert.equal(formatDiagnostics([]), '');
});

test('DiagnosticCollector.add normalizes plain diagnostic objects and unknown rule IDs', () => {
  const collector = new DiagnosticCollector();
  const item = collector.add({
    ruleId: 'E_UNKNOWN_FUTURE_RULE',
    message: '未来规则',
    details: { hint: '值' },
  });
  assert.equal(item.ruleId, 'E_MANIFEST_INVALID');
  assert.equal(item.filePath, null);
  assert.equal(item.suggestion, RULES.E_MANIFEST_INVALID.suggestion);
  assert.deepEqual(item.details, { hint: '值' });

  collector.merge([{ ruleId: 'E_SOURCE_EMPTY', message: '来源为空', suggestion: '自定义' }]);
  assert.equal(collector.errors[1].suggestion, '自定义');
});
