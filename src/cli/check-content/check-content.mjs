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

export async function runCheckContent(argv = process.argv.slice(2), io = {}) {
  const log = io.log ?? console.log;
  const error = io.error ?? console.error;
  const args = argv.filter(arg => arg !== '--help' && arg !== '-h');
  if (argv.includes('--help') || argv.includes('-h')) {
    log(USAGE);
    return { ok: true, code: LINT_EXIT_CODES.OK, help: true };
  }

  const positional = [];
  let lintOnly = false;
  let writeReport = true;
  for (const arg of args) {
    if (arg === '--lint-only') lintOnly = true;
    else if (arg === '--no-report') writeReport = false;
    else if (arg.startsWith('--')) {
      error(`Error: unknown option "${arg}".`);
      return { ok: false, code: LINT_EXIT_CODES.USAGE_ERROR };
    } else positional.push(arg);
  }
  if (positional.length > 1) {
    error('Error: expected at most one argument (rootDir).');
    return { ok: false, code: LINT_EXIT_CODES.USAGE_ERROR };
  }

  const rootDir = positional[0] ? path.resolve(positional[0]) : path.resolve(import.meta.dirname, '..', '..', '..');
  try {
    const config = await loadConfig(rootDir);
    log('[1/3] Verifying content manifest...');
    const verification = await verifyManifest(rootDir);
    if (!verification.ok) {
      error(`Manifest verification failed: ${verification.errorCount} error(s).`);
      for (const item of verification.errors.slice(0, 10)) {
        error(`  [${item.ruleId}] ${item.filePath}: ${item.message}`);
      }
      return { ok: false, code: LINT_EXIT_CODES.LINT_ERRORS, verification };
    }
    log(`  OK: ${verification.checked} files verified.`);

    log('[2/3] Linting Markdown content...');
    const { report, reportRel } = await lintContent(rootDir, {
      repoConfig: config,
      writeReport,
    });
    log(formatLintSummary(report, { reportPath: writeReport ? reportRel : null }));
    if (!report.ok) {
      return { ok: false, code: LINT_EXIT_CODES.LINT_ERRORS, report, verification };
    }

    if (!lintOnly) {
      log('[3/3] Building catalog...');
      const { catalog, jsonPath, markdownPath } = await generateCatalog(rootDir);
      log(`  OK: ${catalog.totalFiles} files, ${catalog.groups.length} years.`);
      log(`  JSON: ${path.relative(rootDir, jsonPath).split(path.sep).join('/')}`);
      log(`  Markdown: ${path.relative(rootDir, markdownPath).split(path.sep).join('/')}`);
    }
    return { ok: true, code: LINT_EXIT_CODES.OK, report, verification };
  } catch (err) {
    const code = err?.ruleId === 'E_LINT_CONFIG_INVALID' || err?.ruleId === 'E_CONFIG_INVALID'
      ? LINT_EXIT_CODES.USAGE_ERROR
      : LINT_EXIT_CODES.FATAL;
    error(`check-content failed: ${err.message}`);
    return { ok: false, code, error: err };
  }
}

const isDirectRun = process.argv[1]
  && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();

if (isDirectRun) {
  const result = await runCheckContent();
  if (result.code !== LINT_EXIT_CODES.OK) process.exitCode = result.code;
}
