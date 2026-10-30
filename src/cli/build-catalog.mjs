import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateCatalog } from '../content/catalog/catalog.mjs';

export async function runBuildCatalog(argv = process.argv.slice(2), io = {}) {
  const log = io.log ?? console.log;
  const error = io.error ?? console.error;
  const args = argv.filter(arg => arg !== '--help' && arg !== '-h');
  if (args.includes('--help') || args.includes('-h')) {
    log('Usage: node src/cli/build-catalog.mjs [rootDir]');
    log('Generate data/catalog.json and docs/CATALOG.md from data/content-manifest.json.');
    return { ok: true, help: true };
  }
  if (args.length > 1) {
    error('Error: expected at most one argument (rootDir).');
    return { ok: false, code: 2 };
  }
  const rootDir = args[0] ? path.resolve(args[0]) : path.resolve(import.meta.dirname, '..', '..');
  try {
    const { catalog, jsonPath, markdownPath } = await generateCatalog(rootDir);
    log(
      `Catalog generated: ${catalog.totalFiles} files, ${catalog.groups.length} years, `
      + `${catalog.duplicates.titles.length} duplicate titles, ${catalog.duplicates.slugs.length} duplicate slugs.`
    );
    log(`  JSON: ${path.relative(rootDir, jsonPath).split(path.sep).join('/')}`);
    log(`  Markdown: ${path.relative(rootDir, markdownPath).split(path.sep).join('/')}`);
    return { ok: true, catalog };
  } catch (err) {
    error(`build-catalog failed: ${err.message}`);
    return { ok: false, code: 1, error: err };
  }
}

const isDirectRun = process.argv[1]
  && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();

if (isDirectRun) {
  const result = await runBuildCatalog();
  if (!result.ok) process.exitCode = result.code;
}
