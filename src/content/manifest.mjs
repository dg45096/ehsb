import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DiagnosticCollector,
  DiagnosticError,
  RULES,
  ValidationError,
  formatDiagnostic,
} from '../core/errors/diagnostics.mjs';
import { assertValidYear, decodeUtf8, validateRelativePath } from './parser/filename.mjs';

export { ContentManifestError, DiagnosticError, RULES, ValidationError } from '../core/errors/diagnostics.mjs';

/** Default layout configuration; can be overridden by config/repo-config.json. */
export const DEFAULT_CONFIG = Object.freeze({
  contentRoot: 'content',
  yearBucketPattern: '^(\\d{4})',
  defaultYear: '2026',
  contentExtension: '.md',
  manifestPath: 'data/content-manifest.json',
  catalogJsonPath: 'data/catalog.json',
  catalogMarkdownPath: 'docs/CATALOG.md',
  filenameDelimiter: '：',
  sourceDelimiter: '-',
  sourceDirectories: ['.'],
  hashAlgorithm: 'sha256',
  relativePathSeparator: '/',
});

/** Resolve repo-root-relative POSIX path from a workspace-absolute or relative path. */
export function toPosixRelative(rootDir, targetPath) {
  const rel = path.relative(rootDir, targetPath);
  if (rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
    throw new DiagnosticError(
      'E_PATH_UNSAFE_SEGMENT',
      `Path escapes repository root: ${targetPath}`,
      { filePath: targetPath, details: { relative: rel } }
    );
  }
  const posix = rel.split(path.sep).join('/');
  const collector = new DiagnosticCollector();
  if (posix && !validateRelativePath(posix, collector, targetPath)) {
    collector.throwIfErrors(`Unsafe relative path: ${posix}`);
  }
  return posix;
}

/** Derive year bucket from filename; falls back to defaultYear for undated docs. */
export function resolveYearBucket(filename, config = DEFAULT_CONFIG) {
  const match = typeof filename === 'string' ? filename.match(new RegExp(config.yearBucketPattern)) : null;
  const year = match ? match[1] : config.defaultYear;
  try {
    return assertValidYear(year, filename);
  } catch (error) {
    throw new DiagnosticError(
      'E_YEAR_INVALID',
      `Invalid year bucket derived from: ${filename}`,
      { filePath: filename, details: { year, suggestion: error.suggestion } }
    );
  }
}

/** Build a manifest entry from raw content, preserving bytes exactly. */
export function createEntry(originalPath, newPath, bytes, algorithm = 'sha256') {
  if (!Buffer.isBuffer(bytes)) {
    throw new ContentManifestError(`Expected Buffer for ${originalPath}`);
  }
  return {
    originalPath,
    newPath,
    size: bytes.length,
    sha256: createHash(algorithm).update(bytes).digest('hex'),
  };
}

/** Recursively list files (skipping VCS and generated directories). */
export async function collectFiles(dir, ignored = new Set(['.git', 'node_modules'])) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (ignored.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...await collectFiles(full, ignored));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return files.sort();
}

/** Load and validate configuration. */
export async function loadConfig(rootDir) {
  const configPath = path.join(rootDir, 'config', 'repo-config.json');
  let parsed = {};
  try {
    parsed = JSON.parse(await readFile(configPath, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw new ContentManifestError(`Invalid config at ${configPath}: ${error.message}`);
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ContentManifestError('Configuration must be a JSON object');
  }
  const config = { ...DEFAULT_CONFIG, ...parsed, version: parsed.version ?? '0.1.0' };
  const collector = new DiagnosticCollector();
  if (!/^\d{4}$/.test(String(config.defaultYear))
      || Number(config.defaultYear) < 1900 || Number(config.defaultYear) > 2100) {
    collector.addError('E_CONFIG_INVALID', `Invalid defaultYear: ${config.defaultYear}`, {
      filePath: 'config/repo-config.json',
      details: { field: 'defaultYear', value: config.defaultYear },
    });
  }
  for (const field of ['contentRoot', 'manifestPath', 'catalogJsonPath', 'catalogMarkdownPath']) {
    const ok = typeof config[field] === 'string' && config[field].trim().length > 0
      && !String(config[field]).includes('\\');
    if (!ok) {
      collector.addError('E_CONFIG_INVALID', `${field} is required and must be a safe relative path`, {
        filePath: 'config/repo-config.json',
        details: { field, value: config[field] },
      });
    }
  }
  for (const field of ['filenameDelimiter', 'sourceDelimiter']) {
    if (typeof config[field] !== 'string' || config[field].length === 0) {
      collector.addError('E_CONFIG_INVALID', `${field} is required and must be a non-empty string`, {
        filePath: 'config/repo-config.json',
        details: { field, value: config[field] },
      });
    }
  }
  if (config.filenameDelimiter === config.sourceDelimiter) {
    collector.addError('E_CONFIG_INVALID', 'filenameDelimiter and sourceDelimiter must differ', {
      filePath: 'config/repo-config.json',
    });
  }
  collector.throwIfErrors('Configuration validation failed');
  return config;
}

/** Move root Markdown files into content/<year>/ and write the content manifest. */
export async function migrateContent(rootDir, options = {}) {
  const config = { ...await loadConfig(rootDir), ...options };
  const { rename, writeFile: writeOut = writeFile, makeDir = mkdir } = options.fs ?? {};
  const move = rename ?? ((from, to) => import('node:fs/promises').then(fs => fs.rename(from, to)));
  const output = options.manifestPath ?? path.join(rootDir, config.manifestPath);

  const allFiles = await collectFiles(rootDir);
  const markdown = allFiles.filter(file => {
    const rel = toPosixRelative(rootDir, file);
    return rel.endsWith(config.contentExtension) && !rel.startsWith(`${config.contentRoot}/`);
  });
  if (markdown.length === 0) {
    throw new ContentManifestError('No Markdown files found to migrate');
  }

  const entries = [];
  const seen = new Set();
  for (const source of markdown) {
    const relativeSource = toPosixRelative(rootDir, source);
    const filename = path.basename(source);
    const year = resolveYearBucket(filename, config);
    const relativeTarget = `${config.contentRoot}/${year}/${filename}`;
    if (seen.has(relativeTarget)) {
      throw new ContentManifestError(`Destination collision: ${relativeTarget}`);
    }
    seen.add(relativeTarget);

    const bytes = await readFile(source);
    decodeUtf8(bytes, relativeSource);
    const entry = createEntry(relativeSource, relativeTarget, bytes, config.hashAlgorithm);
    const target = path.join(rootDir, relativeTarget);
    await makeDir(path.dirname(target), { recursive: true });
    await move(source, target);

    // Verify destination preserves exact bytes after move.
    const movedBytes = await readFile(target);
    if (Buffer.compare(bytes, movedBytes) !== 0) {
      throw new ContentManifestError(`Content changed during migration: ${relativeSource}`);
    }
    entries.push(entry);
  }

  entries.sort((a, b) => a.originalPath.localeCompare(b.originalPath, 'zh-CN'));
  const manifest = {
    version: config.version ?? '0.1.0',
    generatedAt: options.generatedAt ?? new Date().toISOString(),
    algorithm: config.hashAlgorithm,
    totalFiles: entries.length,
    years: Object.fromEntries(
      [...new Set(entries.map(e => e.newPath.split('/')[1]))]
        .sort()
        .map(year => [year, entries.filter(e => e.newPath.split('/')[1] === year).length])
    ),
    files: entries,
  };

  await makeDir(path.dirname(output), { recursive: true });
  await writeOut(output, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  return manifest;
}

/** Load and validate a content manifest for downstream consumers. */
export async function loadManifest(rootDir, manifestPath = 'data/content-manifest.json') {
  const collector = new DiagnosticCollector();
  let parsed;
  try {
    const bytes = await readFile(path.join(rootDir, manifestPath));
    parsed = JSON.parse(decodeUtf8(bytes, manifestPath));
  } catch (error) {
    throw error instanceof DiagnosticError ? error : new DiagnosticError(
      'E_MANIFEST_INVALID',
      `Unable to read manifest ${manifestPath}: ${error.message}`,
      { filePath: manifestPath }
    );
  }
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.files)) {
    throw new DiagnosticError('E_MANIFEST_INVALID', 'Manifest must be an object with a files array', {
      filePath: manifestPath,
    });
  }
  for (const entry of parsed.files) {
    if (!entry || typeof entry.newPath !== 'string' || typeof entry.originalPath !== 'string') {
      collector.addError('E_MANIFEST_INVALID', 'Manifest contains an invalid entry', { filePath: manifestPath });
      continue;
    }
    validateRelativePath(entry.newPath, collector, entry.newPath);
    validateRelativePath(entry.originalPath, collector, entry.originalPath);
  }
  collector.throwIfErrors('Manifest validation failed');
  return parsed;
}

/** Verify manifest entries against current files on disk, collecting structured diagnostics. */
export async function verifyManifest(rootDir, manifestPath = 'data/content-manifest.json', options = {}) {
  const manifest = options.manifest ?? await loadManifest(rootDir, manifestPath);
  const collector = new DiagnosticCollector();
  let checked = 0;
  for (const entry of manifest.files ?? []) {
    const target = path.join(rootDir, entry.newPath);
    checked += 1;
    try {
      const bytes = await readFile(target);
      decodeUtf8(bytes, entry.newPath);
      const hash = createHash(manifest.algorithm ?? 'sha256').update(bytes).digest('hex');
      if (bytes.length !== entry.size || hash !== entry.sha256) {
        collector.addError('E_HASH_MISMATCH', `文件大小或 SHA-256 与清单不一致：${entry.newPath}`, {
          filePath: entry.newPath,
          details: { expectedSize: entry.size, actualSize: bytes.length },
        });
      }
    } catch (error) {
      if (error instanceof DiagnosticError) collector.add(error);
      else collector.addError('E_HASH_MISMATCH', `无法读取清单目标文件：${entry.newPath}（${error.code ?? error.message}）`, {
        filePath: entry.newPath,
      });
    }
  }
  if (options.requireComplete !== false) {
    const config = options.config ?? await loadConfig(rootDir);
    const expectedRel = options.expectedPaths ?? await collectExpectedMarkdown(rootDir, config);
    const listed = new Set((manifest.files ?? []).map(entry => entry.newPath));
    const missing = expectedRel.filter(rel => !listed.has(rel));
    for (const rel of missing) {
      collector.addError('E_MANIFEST_INCOMPLETE', `内容文件未纳入清单：${rel}`, {
        filePath: rel,
      });
    }
  }
  const result = {
    ok: collector.ok,
    checked,
    errors: collector.errors.map(({ ruleId, filePath, message, suggestion }) => ({
      ruleId,
      path: filePath,
      reason: ruleId === 'E_HASH_MISMATCH' ? 'hash-or-size-mismatch'
        : ruleId === 'E_MANIFEST_INCOMPLETE' ? 'missing-from-manifest' : ruleId,
      message,
      suggestion,
    })),
    diagnostics: collector.errors,
  };
  if (!result.ok && options.throwOnError) {
    throw new ValidationError(collector.errors, `清单校验失败：${collector.errors.length} 处错误`);
  }
  return result;
}

/** Collect Markdown files under contentRoot for completeness checks. */
async function collectExpectedMarkdown(rootDir, config, ignored = new Set(['.git', 'node_modules'])) {
  const contentDir = path.join(rootDir, config.contentRoot);
  let entries;
  try {
    entries = await readdir(contentDir, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw new DiagnosticError('E_MANIFEST_INVALID', `无法读取内容目录 ${config.contentRoot}: ${error.message}`, {
      filePath: config.contentRoot,
    });
  }
  const files = [];
  for (const entry of entries) {
    if (ignored.has(entry.name)) continue;
    const full = path.join(contentDir, entry.name);
    if (entry.isDirectory()) files.push(...await collectFiles(full, ignored));
    else if (entry.isFile()) files.push(full);
  }
  return files
    .map(file => toPosixRelative(rootDir, file))
    .filter(rel => rel.endsWith(config.contentExtension))
    .sort();
}

async function main() {
  const args = process.argv.slice(2);
  const verify = args.includes('--verify');
  const positional = args.filter(arg => !arg.startsWith('--'));
  const rootDir = positional[0] ? path.resolve(positional[0]) : path.resolve(import.meta.dirname, '..', '..');
  if (verify) {
    const result = await verifyManifest(rootDir);
    console.log(`Verified ${result.checked} files: ${result.ok ? 'OK' : `${result.errors.length} error(s)`}.`);
    if (!result.ok) {
      for (const item of result.diagnostics) console.error(formatDiagnostic(item));
      process.exitCode = 1;
    }
    return;
  }
  const manifest = await migrateContent(rootDir);
  console.log(`Migrated ${manifest.totalFiles} files; manifest written.`);
}

const isDirectRun = process.argv[1]
  && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();

if (isDirectRun) {
  main().catch(error => {
    if (error instanceof DiagnosticError) console.error(error.format());
    else if (error instanceof ValidationError) console.error(error.format());
    else console.error(error);
    process.exitCode = 1;
  });
}
