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
