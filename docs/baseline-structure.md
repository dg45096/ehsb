# Baseline structure (v0.1.0)

This document records the repository layout introduced at the v0.1.0 baseline and
how the content inventory is generated and verified.

## Layout

```
.
├── config/
│   └── repo-config.json        # content root, year pattern, default year, manifest path
├── content/
│   ├── 2024/                   # Markdown articles from 2024
│   └── 2026/                   # Markdown articles from 2026
├── data/
│   └── content-manifest.json   # original path, new path, byte size, SHA-256
├── docs/
│   └── baseline-structure.md   # this document
├── src/
│   └── content/
│       └── manifest.mjs        # migration and verification logic
├── tests/
│   └── manifest.test.mjs       # unit and integrity tests
├── README.md
└── CHANGELOG.md
```

## Year bucketing

Files are assigned to `content/<year>/` by matching `^(\d{4})` against their filename.
Files without a leading four-digit year use `defaultYear` (`2026`) from
`config/repo-config.json`. Body bytes are never rewritten.

## Manifest schema

`data/content-manifest.json` contains:

- `version`, `generatedAt`, `algorithm` (`sha256`), `totalFiles`
- `years`: count of files per year bucket
- `files`: array of `{ originalPath, newPath, size, sha256 }`, sorted by `originalPath`

`originalPath` is the path relative to the repository root before migration.
`size` is the byte length of the UTF-8 (raw) file content, and `sha256` is the
hex-encoded SHA-256 digest of those exact bytes.

## Commands

- `npm run manifest:migrate` — move root Markdown files into year buckets and regenerate the manifest.
- `npm run manifest:verify` — verify every manifest entry against the file on disk.
- `npm test` — run the unit and integrity test suite via `node --test`.
