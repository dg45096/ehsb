/**
 * check-content command: verify manifest -> lint Markdown -> build catalog.
 * Exit codes: 0 = pass, 1 = lint errors, 2 = usage/config error, 3 = fatal failure.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig, verifyManifest } from '../../content/manifest.mjs';
import { generateCatalog } from '../../content/catalog/catalog.mjs';
import { LINT_EXIT_CODES, formatLintSummary } from '../../lint/report.mjs';
import { lintContent } from '../../lint/lint.mjs';

const USAGE = [
  'Usage: node src/cli/check-content/check-content.mjs [rootDir] [options]',
  'Options:',
  '  --lint-only       Run manifest verification and Markdown lint only (skip catalog build).',
  '  --no-report       Do not write reports/content-lint.json.',
  '  -h, --help        Show this help.',
  '',
  'Exit codes: 0 = clean, 1 = lint errors, 2 = usage/config error, 3 = fatal failure.',
].join('\n');
