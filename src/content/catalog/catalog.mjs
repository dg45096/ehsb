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
