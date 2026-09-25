import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  ContentManifestError,
  DEFAULT_CONFIG,
  createEntry,
  loadConfig,
  migrateContent,
  resolveYearBucket,
  toPosixRelative,
  verifyManifest,
} from '../src/content/manifest.mjs';

const SAMPLE = Buffer.from('# Title\n\nBody preserved byte-for-byte.\r\n', 'utf8');

async function fixtureRoot() {
  return mkdtemp(path.join(os.tmpdir(), 'ehsb-manifest-'));
}

test('resolveYearBucket extracts year prefix and falls back to default', () => {
  assert.equal(resolveYearBucket('2024知识导航版.md', DEFAULT_CONFIG), '2024');
  assert.equal(resolveYearBucket('2026专业专刊.md', DEFAULT_CONFIG), '2026');
  assert.equal(resolveYearBucket('一分钟了解：盛源国际.md', DEFAULT_CONFIG), '2026');
  assert.throws(
    () => resolveYearBucket('12345bad.md', { ...DEFAULT_CONFIG, yearBucketPattern: '^(\\d{5})' }),
    ContentManifestError
  );
});

test('toPosixRelative rejects paths outside the root', () => {
  assert.equal(toPosixRelative('/repo', '/repo/content/2026/a.md'), 'content/2026/a.md');
  assert.throws(() => toPosixRelative('/repo', '/etc/passwd'), ContentManifestError);
});

test('createEntry computes size and SHA-256 of raw bytes', () => {
  const entry = createEntry('a.md', 'content/2026/a.md', SAMPLE);
  assert.equal(entry.size, SAMPLE.length);
  assert.equal(entry.sha256, createHash('sha256').update(SAMPLE).digest('hex'));
  assert.throws(() => createEntry('a.md', 'b.md', 'not a buffer'), ContentManifestError);
});

test('loadConfig merges repo config with defaults and validates values', async () => {
  const root = await fixtureRoot();
  try {
    const merged = await loadConfig(root);
    assert.equal(merged.defaultYear, '2026');
    assert.equal(merged.manifestPath, 'data/content-manifest.json');
    await mkdir(path.join(root, 'config'));
    await writeFile(path.join(root, 'config', 'repo-config.json'), JSON.stringify({ defaultYear: 'oops' }));
    await assert.rejects(() => loadConfig(root), ContentManifestError);
    await writeFile(path.join(root, 'config', 'repo-config.json'), '{broken');
    await assert.rejects(() => loadConfig(root), ContentManifestError);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('migrateContent groups files by year, preserves content and writes manifest', async () => {
  const root = await fixtureRoot();
  try {
    await mkdir(path.join(root, 'config'));
    await writeFile(path.join(root, 'config', 'repo-config.json'), JSON.stringify({ version: '0.1.0' }));
    await writeFile(path.join(root, '2024知识导航版.md'), SAMPLE);
    await writeFile(path.join(root, '2026专业专刊.md'), SAMPLE);
    await writeFile(path.join(root, '一分钟了解：无年份.md'), SAMPLE);
    await writeFile(path.join(root, 'notes.txt'), 'ignored');

    const manifest = await migrateContent(root, { generatedAt: '2026-10-23T00:00:00.000Z' });
    assert.equal(manifest.totalFiles, 3);
    assert.deepEqual(manifest.years, { '2024': 1, '2026': 2 });
    assert.equal(manifest.algorithm, 'sha256');
    assert.equal(manifest.generatedAt, '2026-10-23T00:00:00.000Z');

    for (const entry of manifest.files) {
      const bytes = await readFile(path.join(root, entry.newPath));
      assert.deepEqual(bytes, SAMPLE);
      assert.equal(entry.size, SAMPLE.length);
      assert.equal(entry.sha256, createHash('sha256').update(bytes).digest('hex'));
    }
    assert.equal(await readFile(path.join(root, 'notes.txt'), 'utf8'), 'ignored');

    const check = await verifyManifest(root);
    assert.deepEqual(check, { ok: true, checked: 3, errors: [] });

    // Tampering is detected.
    await writeFile(path.join(root, manifest.files[0].newPath), '# tampered');
    const bad = await verifyManifest(root);
    assert.equal(bad.ok, false);
    assert.equal(bad.errors.length, 1);
    assert.equal(bad.errors[0].reason, 'hash-or-size-mismatch');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('migrateContent rejects empty sources', async () => {
  const root = await fixtureRoot();
  try {
    await assert.rejects(() => migrateContent(root), ContentManifestError);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('live repository manifest matches all migrated files', async () => {
  const root = path.resolve(import.meta.dirname, '..');
  const check = await verifyManifest(root);
  assert.equal(check.ok, true);
  assert.equal(check.checked, 500);
  const manifest = JSON.parse(await readFile(path.join(root, 'data/content-manifest.json'), 'utf8'));
  assert.deepEqual(manifest.years, { '2024': 1, '2026': 499 });
  for (const entry of manifest.files) {
    assert.ok(entry.originalPath.endsWith('.md'));
    assert.match(entry.sha256, /^[a-f0-9]{64}$/);
    assert.ok(entry.size > 0);
  }
});
