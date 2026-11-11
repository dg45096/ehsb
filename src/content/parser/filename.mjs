/**
 * Strict filename parser with structured diagnostics for catalog inputs.
 * Replaces silent skips with explicit, rule-tagged validation failures.
 */
import path from 'node:path';
import { DiagnosticCollector, DiagnosticError, MAX_YEAR, MIN_YEAR } from '../../core/errors/diagnostics.mjs';

const FORBIDDEN_SEGMENT_CHARS = /[\\/:*?"<>|\x00-\x1f\x7f]/;

/** Validate a single POSIX path segment (directory or filename). */
export function validatePathSegment(segment, filePath, collector) {
  const target = collector ?? new DiagnosticCollector();
  if (typeof segment !== 'string' || segment.length === 0) {
    target.addError('E_PATH_UNSAFE_SEGMENT', `空路径片段：${filePath ?? '<unknown>'}`, {
      filePath,
      details: { segment },
    });
    return false;
  }
  const unsafe = segment === '.' || segment === '..'
    || segment.startsWith('.')
    || segment !== segment.trim()
    || FORBIDDEN_SEGMENT_CHARS.test(segment)
    || /[.]$/.test(segment);
  if (unsafe) {
    target.addError('E_PATH_UNSAFE_SEGMENT', `不安全的路径片段 "${segment}"：${filePath ?? '<unknown>'}`, {
      filePath,
      details: { segment },
    });
    return false;
  }
  return true;
}

/** Validate a repo-relative POSIX path: no absolute paths, traversal or unsafe segments. */
export function validateRelativePath(relativePath, collector, absoluteHint = null) {
  const target = collector ?? new DiagnosticCollector();
  const location = absoluteHint ?? relativePath;
  if (typeof relativePath !== 'string' || relativePath.length === 0 || relativePath.includes('\\')) {
    target.addError('E_PATH_UNSAFE_SEGMENT', `路径格式不合法：${location ?? '<unknown>'}`, {
      filePath: location,
      details: { relativePath },
    });
    return false;
  }
  if (relativePath.startsWith('/') || /^[a-zA-Z]:/.test(relativePath)) {
    target.addError('E_PATH_UNSAFE_SEGMENT', `禁止使用绝对路径：${relativePath}`, {
      filePath: location,
      details: { relativePath },
    });
    return false;
  }
  let ok = true;
  for (const segment of relativePath.split('/')) {
    if (!validatePathSegment(segment, location, target)) ok = false;
  }
  return ok;
}

/** Validate a decoded UTF-8 string against replacement chars, BOM and control chars. */
export function assertValidUtf8(text, filePath) {
  if (typeof text !== 'string') {
    throw new DiagnosticError('E_ENCODING_UTF8_INVALID', `UTF-8 解码结果不是字符串：${filePath ?? '<unknown>'}`, {
      filePath,
    });
  }
  if (text.includes('\uFFFD') || text.charCodeAt(0) === 0xFEFF || /[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(text)) {
    throw new DiagnosticError('E_ENCODING_UTF8_INVALID', `文件不是合法的 UTF-8 文本：${filePath ?? '<unknown>'}`, {
      filePath,
    });
  }
  return text;
}

/**
 * Strictly decode bytes as UTF-8 using TextDecoder's fatal mode.
 * Throws E_ENCODING_UTF8_INVALID on invalid byte sequences.
 */
export function decodeUtf8(bytes, filePath, options = {}) {
  const collector = options.collector ?? null;
  if (!Buffer.isBuffer(bytes) && !(bytes instanceof Uint8Array)) {
    const err = new DiagnosticError('E_ENCODING_UTF8_INVALID', `无法按 UTF-8 解码非字节数据：${filePath ?? '<unknown>'}`, {
      filePath,
    });
    if (collector) {
      collector.add(err);
      return null;
    }
    throw err;
  }
  try {
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes);
    return assertValidUtf8(text, filePath);
  } catch (error) {
    const err = error instanceof DiagnosticError ? error : new DiagnosticError(
      'E_ENCODING_UTF8_INVALID',
      `UTF-8 解码失败：${filePath ?? '<unknown>'}（${error.message}）`,
      { filePath }
    );
    if (collector) {
      collector.add(err);
      return null;
    }
    throw err;
  }
}

/** Validate that a four-digit year prefix is in the supported range. */
export function assertValidYear(year, filePath, yearBucketDir = null) {
  if (!/^\d{4}$/.test(String(year ?? ''))) {
    throw new DiagnosticError('E_YEAR_INVALID', `非法年份 "${year}"：${filePath ?? '<unknown>'}`, {
      filePath,
      details: { year },
    });
  }
  const numeric = Number(year);
  if (numeric < MIN_YEAR || numeric > MAX_YEAR) {
    throw new DiagnosticError('E_YEAR_INVALID', `超出支持范围的年份 "${year}"：${filePath ?? '<unknown>'}`, {
      filePath,
      details: { year, min: MIN_YEAR, max: MAX_YEAR },
    });
  }
  if (yearBucketDir !== null && yearBucketDir !== year) {
    throw new DiagnosticError(
      'E_YEAR_INVALID',
      `文件名年份 "${year}" 与目录 "${yearBucketDir}" 不一致：${filePath ?? '<unknown>'}`,
      { filePath, details: { year, directoryYear: yearBucketDir } }
    );
  }
  return year;
}

/**
 * Parse "<year?><column><delimiter><title><sourceDelimiter><source>.<ext>" strictly.
 * When collector is provided, all violations are accumulated instead of throwing on the first.
 */
export function parseFilename(filename, config, options = {}) {
  const collector = options.collector ?? null;
  const filePath = options.filePath ?? filename;
  const extension = config.contentExtension ?? '.md';

  const fail = (ruleId, message, details) => {
    const err = new DiagnosticError(ruleId, message, { filePath, details });
    if (collector) {
      collector.add(err);
      return null;
    }
    throw err;
  };

  if (typeof filename !== 'string' || !filename.endsWith(extension)
      || filename.length <= extension.length) {
    return fail('E_FILENAME_INVALID', `无效的内容文件名：${filename}`, { filename });
  }
  const stem = filename.slice(0, -extension.length);
  if (FORBIDDEN_SEGMENT_CHARS.test(stem) || stem.startsWith('.') || stem !== stem.trim()) {
    return fail('E_PATH_UNSAFE_SEGMENT', `不安全的路径片段 "${stem}"：${filePath}`, { segment: stem });
  }

  const delimiter = config.filenameDelimiter;
  const delimiterIndex = stem.indexOf(delimiter);
  if (!delimiter || delimiterIndex <= 0) {
    return fail(
      'E_DELIMITER_COLUMN_MISSING',
      `缺少栏目分隔符 "${delimiter}"：${filePath}`,
      { delimiter, filename }
    );
  }

  const heading = stem.slice(0, delimiterIndex);
  const yearMatch = heading.match(/^(\d{4})/);
  const rawYear = yearMatch ? yearMatch[1] : config.defaultYear;
  const column = (yearMatch ? heading.slice(4) : heading).trim();
  const remainder = stem.slice(delimiterIndex + delimiter.length).trim();

  let year = null;
  try {
    year = assertValidYear(rawYear, filePath, options.yearBucketDir ?? null);
  } catch (error) {
    if (collector) collector.add(error);
    else return null;
  }

  if (!column) {
    fail('E_COLUMN_EMPTY', `栏目为空：${filePath}`, { filename });
  }
  if (!remainder) {
    fail('E_TITLE_EMPTY', `标题与来源为空：${filePath}`, { filename });
  }

  const sourceMarker = config.sourceDelimiter;
  const dashIndex = remainder.lastIndexOf(sourceMarker);
  let title = null;
  let source = null;
  if (!sourceMarker || dashIndex <= 0) {
    fail('E_DELIMITER_SOURCE_MISSING', `缺少来源分隔符 "${sourceMarker}"：${filePath}`, {
      delimiter: sourceMarker,
      filename,
    });
  } else {
    title = remainder.slice(0, dashIndex).trim();
    source = remainder.slice(dashIndex + sourceMarker.length).trim();
    if (!title) fail('E_TITLE_EMPTY', `标题为空：${filePath}`, { filename });
    if (!source) fail('E_SOURCE_EMPTY', `来源为空：${filePath}`, { filename });
  }

  if (collector && !collector.ok) return null;
  if (!year || !column || !title || !source) return null;
  return { year, column, title, source, slug: stem };
}

/** Parse filename and throw a single DiagnosticError if invalid. */
export function parseFilenameStrict(filename, config, options = {}) {
  const collector = new DiagnosticCollector();
  const facets = parseFilename(filename, config, { ...options, collector });
  if (!facets) collector.throwIfErrors(`无法解析文件名：${options.filePath ?? filename}`);
  return facets;
}

/** Resolve filename stem -> repo-relative path helper for error reporting. */
export function filePathForEntry(entry, config) {
  return path.posix.join(config.contentRoot ?? 'content', String(entry.year ?? ''), String(entry.filename ?? ''));
}
