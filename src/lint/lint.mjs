/**
 * Repository-wide Markdown content lint runner.
 * Checks missing titles, broken internal links, duplicate headings, empty bodies,
 * inconsistent column markers and dangerous HTML across verified manifest files.
 */
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DiagnosticError, loadConfig, loadManifest } from '../content/manifest.mjs';
import { decodeUtf8, parseFilenameStrict } from '../content/parser/filename.mjs';
import { loadLintConfig } from './config.mjs';
import {
  extractHeadings,
  extractHtmlTags,
  extractLinks,
  extractPlainText,
  parseMarkdown,
} from './markdown.mjs';
import { lintDocument } from './rules.mjs';
import { buildLintReport } from './report.mjs';

/** Resolve a relative Markdown link within the content root; reject unsafe paths. */
