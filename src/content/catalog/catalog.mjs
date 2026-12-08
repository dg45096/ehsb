import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ContentManifestError, loadConfig, loadManifest } from '../manifest.mjs';

export const CATALOG_VERSION = '1.0.0';

/** Parse "<year?><column><delimiter><title>-<source>" into catalog facets. */
export function parseFilename(filename, config) {
  if (typeof filename !== 'string' || !filename.endsWith(config.contentExtension)) {
    throw new ContentManifestError(`Invalid content filename: ${filename}`);
  }
  const stem = filename.slice(0, -config.contentExtension.length);
  const delimiter = config.filenameDelimiter;
  const delimiterIndex = stem.indexOf(delimiter);
  if (delimiterIndex <= 0) {
    throw new ContentManifestError(`Missing column delimiter "${delimiter}" in: ${filename}`);
  }
  const heading = stem.slice(0, delimiterIndex);
  const yearMatch = heading.match(/^(\d{4})/);
  const year = yearMatch ? yearMatch[1] : config.defaultYear;
  const column = (yearMatch ? heading.slice(4) : heading).trim();
  const remainder = stem.slice(delimiterIndex + delimiter.length).trim();
  if (!/^\d{4}$/.test(year) || !column || !remainder) {
    throw new ContentManifestError(`Cannot parse facets from: ${filename}`);
  }

  const sourceMarker = config.sourceDelimiter;
  const dashIndex = remainder.lastIndexOf(sourceMarker);
  if (dashIndex <= 0) {
    throw new ContentManifestError(`Missing source delimiter "${sourceMarker}" in: ${filename}`);
  }
  const title = remainder.slice(0, dashIndex).trim();
  const source = remainder.slice(dashIndex + sourceMarker.length).trim();
  if (!title || !source) {
    throw new ContentManifestError(`Empty title or source in: ${filename}`);
  }

  return { year, column, title, source, slug: stem };
}

/** Deterministic code-point aware comparison (independent of ICU locale settings). */
export function compareText(a, b) {
  const left = String(a);
  const right = String(b);
  const length = Math.min(left.length, right.length);
  for (let i = 0; i < length; i += 1) {
    const diff = left.charCodeAt(i) - right.charCodeAt(i);
    if (diff !== 0) return diff;
  }
  return left.length - right.length;
}

function compareEntries(a, b) {
  return compareText(a.slug, b.slug)
    || compareText(a.newPath, b.newPath)
    || compareText(a.sha256, b.sha256);
}

/** Count duplicate values for a key across catalog items. */
function findDuplicateCounts(items, key) {
  const counts = new Map();
  for (const item of items) {
    counts.set(item[key], (counts.get(item[key]) ?? 0) + 1);
  }
  return new Map([...counts].filter(([, count]) => count > 1));
}

/**
 * Build a deterministic catalog from the content manifest.
 * Grouping: year -> column -> source; all groups and items are sorted stably.
 */
export function buildCatalog(manifest, config, options = {}) {
  if (!manifest || !Array.isArray(manifest.files)) {
    throw new ContentManifestError('Manifest must contain a files array');
  }
  if (manifest.files.length === 0) {
    throw new ContentManifestError('Cannot build catalog from an empty manifest');
  }
  if (!config || typeof config.filenameDelimiter !== 'string' || typeof config.sourceDelimiter !== 'string') {
    throw new ContentManifestError('Catalog configuration is missing required delimiters');
  }

  const items = manifest.files.map(entry => {
    const filename = path.posix.basename(entry.newPath);
    const facets = parseFilename(filename, config);
    return {
      title: facets.title,
      slug: facets.slug,
      year: facets.year,
      column: facets.column,
      source: facets.source,
      path: entry.newPath,
      size: entry.size,
      sha256: entry.sha256,
    };
  });
  items.sort(compareEntries);

  const duplicateTitles = findDuplicateCounts(items, 'title');
  const duplicateSlugs = findDuplicateCounts(items, 'slug');
  for (const item of items) {
    item.duplicateTitle = (duplicateTitles.get(item.title) ?? 1) > 1;
    item.duplicateSlug = (duplicateSlugs.get(item.slug) ?? 1) > 1;
  }

  const years = new Map();
  for (const item of items) {
    if (!years.has(item.year)) years.set(item.year, new Map());
    const columns = years.get(item.year);
    if (!columns.has(item.column)) columns.set(item.column, new Map());
    const sources = columns.get(item.column);
    if (!sources.has(item.source)) sources.set(item.source, []);
    sources.get(item.source).push(item);
  }

  const groups = [...years.entries()]
    .sort(([a], [b]) => compareText(a, b))
    .map(([year, columns]) => ({
      year,
      count: items.filter(item => item.year === year).length,
      columns: [...columns.entries()]
        .sort(([a], [b]) => compareText(a, b))
        .map(([column, sources]) => ({
          column,
          count: items.filter(item => item.year === year && item.column === column).length,
          sources: [...sources.entries()]
            .sort(([a], [b]) => compareText(a, b))
            .map(([source, entries]) => ({
              source,
              count: entries.length,
              items: entries.sort(compareEntries),
            })),
        })),
    }));

  return {
    version: CATALOG_VERSION,
    generatedAt: options.generatedAt ?? new Date().toISOString(),
    sourceManifest: options.sourceManifest ?? 'data/content-manifest.json',
    totalFiles: items.length,
    years: Object.fromEntries(groups.map(g => [g.year, g.count])),
    columns: [...new Set(items.map(item => item.column))].sort(compareText),
    sources: [...new Set(items.map(item => item.source))].sort(compareText),
    duplicates: {
      titles: [...duplicateTitles.entries()]
        .sort(([a], [b]) => compareText(a, b))
        .map(([title, count]) => ({ title, count })),
      slugs: [...duplicateSlugs.entries()]
        .sort(([a], [b]) => compareText(a, b))
        .map(([slug, count]) => ({ slug, count })),
    },
    items,
    groups,
  };
}

function escapeMarkdownCell(value) {
  return String(value).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

/** Render the catalog as a deterministic Markdown index. */
export function renderCatalogMarkdown(catalog) {
  const lines = [
    '# 内容目录索引',
    '',
    '本文件由 `npm run build-catalog` 根据 `data/content-manifest.json` 自动生成，请勿手工编辑。',
    '',
    `- 生成时间：${catalog.generatedAt}`,
    `- 文章总数：${catalog.totalFiles}`,
    `- 年份：${Object.entries(catalog.years).map(([y, c]) => `${y}（${c} 篇）`).join('、')}`,
    `- 栏目数：${catalog.columns.length}；来源数：${catalog.sources.length}`,
    `- 重复标题：${catalog.duplicates.titles.length} 组；重复 slug：${catalog.duplicates.slugs.length} 组`,
    '',
    '> 标记说明：`⚠️重复标题` 表示标题与其他文章相同，`⚠️重复slug` 表示文件名标识（不含扩展名）相同。',
    '',
    '## 目录',
    '',
  ];
  for (const group of catalog.groups) {
    lines.push(`- [${group.year} 年](#${group.year}-年)`);
    for (const column of group.columns) {
      const anchor = `${group.year}-${String(column.column).replace(/\s+/g, '-')}`;
      lines.push(`  - [${escapeMarkdownCell(column.column)}](#${anchor})`);
    }
  }
  lines.push('', '---', '');

  for (const group of catalog.groups) {
    lines.push(`## ${group.year} 年`, '', `共 ${group.count} 篇，${group.columns.length} 个栏目。`, '');
    for (const column of group.columns) {
      lines.push(`### ${escapeMarkdownCell(column)}`, '', `共 ${column.count} 篇。`, '');
      for (const source of column.sources) {
        lines.push(`#### 来源：${escapeMarkdownCell(source)}`, '');
        lines.push('| 标题 | slug | 路径 | 大小 (B) | 标记 |');
        lines.push('| --- | --- | --- | ---: | --- |');
        for (const item of source.items) {
          const flags = [];
          if (item.duplicateTitle) flags.push('⚠️重复标题');
          if (item.duplicateSlug) flags.push('⚠️重复slug');
          lines.push(
            `| ${escapeMarkdownCell(item.title)} | ${escapeMarkdownCell(item.slug)} `
            + `| [${escapeMarkdownCell(item.path)}](${encodeURI(item.path)}) `
            + `| ${item.size} | ${flags.join('、') || '—'} |`
          );
        }
        lines.push('');
      }
    }
  }

  lines.push('## 重复项汇总', '');
  if (catalog.duplicates.titles.length === 0 && catalog.duplicates.slugs.length === 0) {
    lines.push('未发现重复标题或重复 slug。', '');
  } else {
    lines.push('### 重复标题', '');
    if (catalog.duplicates.titles.length === 0) {
      lines.push('无。', '');
    } else {
      for (const dup of catalog.duplicates.titles) {
        lines.push(`- ${escapeMarkdownCell(dup.title)}（${dup.count} 篇）`);
      }
      lines.push('');
    }
    lines.push('### 重复 slug', '');
    if (catalog.duplicates.slugs.length === 0) {
      lines.push('无。', '');
    } else {
      for (const dup of catalog.duplicates.slugs) {
        lines.push(`- ${escapeMarkdownCell(dup.slug)}（${dup.count} 篇）`);
      }
      lines.push('');
    }
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

/** Generate data/catalog.json and docs/CATALOG.md from the repository manifest. */
export async function generateCatalog(rootDir, options = {}) {
  const config = { ...await loadConfig(rootDir), ...options.config };
  const manifestRel = options.manifestPath ?? config.manifestPath;
  const manifest = options.manifest ?? await loadManifest(rootDir, manifestRel);
  const catalog = buildCatalog(manifest, config, {
    generatedAt: options.generatedAt,
    sourceManifest: manifestRel,
  });

  const jsonPath = options.jsonPath ?? path.join(rootDir, config.catalogJsonPath);
  const markdownPath = options.markdownPath ?? path.join(rootDir, config.catalogMarkdownPath);
  const writeOut = options.fs?.writeFile ?? writeFile;
  const makeDir = options.fs?.mkdir ?? mkdir;

  await makeDir(path.dirname(jsonPath), { recursive: true });
  await makeDir(path.dirname(markdownPath), { recursive: true });
  await writeOut(jsonPath, `${JSON.stringify(catalog, null, 2)}\n`, 'utf8');
  await writeOut(markdownPath, renderCatalogMarkdown(catalog), 'utf8');
  return { catalog, jsonPath, markdownPath };
}

/** Read the generated JSON catalog for verification or CLI reporting. */
export async function readCatalog(rootDir, jsonPath = 'data/catalog.json') {
  try {
    return JSON.parse(await readFile(path.join(rootDir, jsonPath), 'utf8'));
  } catch (error) {
    throw new ContentManifestError(`Unable to read catalog: ${error.message}`);
  }
}

async function main() {
  const rootDir = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(import.meta.dirname, '..', '..', '..');
  const { catalog } = await generateCatalog(rootDir);
  console.log(
    `Catalog generated: ${catalog.totalFiles} files, ${catalog.groups.length} years, `
    + `${catalog.duplicates.titles.length} duplicate titles, ${catalog.duplicates.slugs.length} duplicate slugs.`
  );
}

const isDirectRun = process.argv[1]
  && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();

if (isDirectRun) {
  main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
