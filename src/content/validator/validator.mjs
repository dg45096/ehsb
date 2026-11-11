/**
 * Boundary validation for content catalog inputs: encoding, filename facets,
 * duplicate slugs and unsafe path segments. Always fails explicitly with
 * structured diagnostics (rule ID, file path, fix suggestion).
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  DiagnosticCollector,
  DiagnosticError,
  ValidationError,
} from '../../core/errors/diagnostics.mjs';
import {
  decodeUtf8,
  parseFilename,
  validateRelativePath,
} from '../parser/filename.mjs';

/** Validate raw bytes decode as strict UTF-8, returning the decoded text. */
export function validateContentEncoding(bytes, filePath, collector = null) {
  return decodeUtf8(bytes, filePath, { collector });
}
