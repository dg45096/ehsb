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
