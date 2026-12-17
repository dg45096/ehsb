# ehsb 内容仓库

按年份归档的 Markdown 内容仓库（v0.2.0），提供可复现的目录迁移、含 SHA-256 校验的内容清单、
可检索的目录索引（catalog）、内容命名与质量校验，以及完整的自动化测试。

零第三方依赖，仅使用 Node.js 22+ 内置的 `node --test`、`node:crypto` 与 ESM 模块。

> **公告：请勿直接编辑仓库根目录文件或生成产物。**
> 根目录不存放正文 Markdown；所有文章均位于 `content/<年份>/`。`data/content-manifest.json`、
> `data/catalog.json`、`docs/CATALOG.md` 与 `reports/content-lint.json` 均为工具生成文件，
> 手工修改会导致校验失败并在下次生成时被覆盖。详见 [CHANGELOG.md](CHANGELOG.md) 与
> [docs/release-checklist.md](docs/release-checklist.md)。

## 快速开始

```bash
# 1. 环境要求：Node.js >= 22（ESM + node --test）
node -v

# 2. 安装依赖（无第三方依赖，可跳过）
npm install --ignore-scripts

# 3. 运行全量测试（单元测试 + 仓库完整性检查）
npm test

# 4. 校验清单并生成目录索引与 lint 报告（推荐提交前执行）
npm run check-content
```

`npm run check-content` 依次执行：清单完整性校验 → Markdown 质量 lint → 生成
`data/catalog.json` 与 `docs/CATALOG.md`，成功时退出码为 `0`。

## 目录结构

```
.
├── config/
│   ├── repo-config.json         # 内容根目录、年份规则、分隔符、清单与索引路径
│   └── lint-rules.json          # L001-L006 内容质量规则与选项
├── content/
│   ├── 2024/                    # 2024 年文章（1 篇）
│   └── 2026/                    # 2026 年文章（499 篇，含无年份前缀按 defaultYear 归入）
├── data/
│   ├── content-manifest.json    # 内容清单：原路径、新路径、字节大小、SHA-256
│   └── catalog.json             # 目录索引 JSON：年份/栏目/来源分组、重复项统计
├── docs/
│   ├── baseline-structure.md    # v0.1.0 基线结构说明
│   ├── CATALOG.md               # 自动生成的目录索引（勿手工编辑）
│   ├── usage.md                 # 完整使用指南与 CLI 参考
│   ├── content-conventions.md   # 内容命名规则、编码与 lint 规范
│   ├── error-codes.md           # 错误码表与故障排查
│   └── release-checklist.md     # 发布检查清单
├── reports/
│   └── content-lint.json        # 自动生成的 lint 报告（勿手工编辑）
├── src/
│   ├── cli/
│   │   ├── build-catalog.mjs            # 索引生成 CLI
│   │   └── check-content/check-content.mjs # 清单校验 + lint + 索引生成 CLI
│   ├── content/
│   │   ├── manifest.mjs                 # 迁移、清单生成与一致性校验
│   │   ├── catalog/catalog.mjs          # 目录索引构建与 Markdown 渲染
│   │   ├── parser/filename.mjs          # 严格文件名/路径/UTF-8 解析
│   │   └── validator/validator.mjs      # 内容边界校验
│   ├── core/errors/diagnostics.mjs      # 统一诊断、错误码与报告
│   └── lint/                            # Markdown 解析、规则与报告
├── tests/
│   ├── manifest.test.mjs        # 单元测试与仓库完整性测试
│   ├── fixtures/filenames.json  # 文件名规范化测试数据
│   └── unit/*.test.mjs          # 各模块单元测试
├── package.json
├── README.md
└── CHANGELOG.md
```

## CLI 参考

| 命令 | 说明 | 生成/修改文件 |
| --- | --- | --- |
| `npm test` | 运行 `tests/*.test.mjs` 与 `tests/unit/*.test.mjs` | 无 |
| `npm run manifest:verify` | 校验清单覆盖性与每个文件的大小/SHA-256 | 无 |
| `npm run manifest:migrate` | 仅当根目录存在待迁移 Markdown 时使用；移动并生成清单 | `data/content-manifest.json` |
| `npm run check-content` | 清单校验 + lint + 生成目录索引 | `reports/content-lint.json`、`data/catalog.json`、`docs/CATALOG.md` |
| `npm run lint:content` | 清单校验 + lint，跳过索引生成 | `reports/content-lint.json` |
| `npm run build-catalog` | 从清单生成 JSON/Markdown 索引 | `data/catalog.json`、`docs/CATALOG.md` |

所有 CLI 支持可选的位置参数 `rootDir`（默认当前仓库根目录），以及 `-h` / `--help`。
`check-content` 额外支持 `--lint-only`、`--no-report`。

| CLI | 退出码 | 含义 |
| --- | --- | --- |
| `check-content` | `0` / `1` / `2` / `3` | 通过 / 清单或 lint 错误 / 参数或配置错误 / 致命错误 |
| `build-catalog` | `0` / `1` / `2` | 成功 / 运行失败 / 参数过多 |
| `manifest:verify` | `0` / `1` | 通过 / 校验失败 |

完整参数与编程式 API 见 [docs/usage.md](docs/usage.md)。

## 内容命名规则

文章文件名须为合法 UTF-8 `.md` 文本，并遵循：

```
[年份]<栏目>：<标题>-<来源>.md
```

- 分隔符由 `config/repo-config.json` 定义：`filenameDelimiter` 默认 `：`，`sourceDelimiter` 默认 `-`。
- 年份为可选的四位数字（1900–2100）；省略时归入 `defaultYear`（当前 `2026`）。
- 标题与来源之间使用**最后一个**来源分隔符切分，因此标题中允许出现 `-`。
- 示例：`2026百科新知：祥顺信息-爱奇艺.md`（年份 `2026`、栏目 `百科新知`、标题 `祥顺信息`、来源 `爱奇艺`）。
- 路径仅允许仓库相对 POSIX 路径，禁止 `../`、绝对路径、反斜杠、控制字符及首尾空格/点号。

正文须包含一级标题与非空正文，栏目标记（frontmatter `column`/`栏目` 或正文 `栏目：xxx`）须与文件名栏目一致，
不得包含危险 HTML 或失效内部链接。完整规则见 [docs/content-conventions.md](docs/content-conventions.md)。

## 清单与目录数据结构

`data/content-manifest.json`（版本 `0.1.0`，覆盖全部 500 篇文档）：

| 字段 | 说明 |
| --- | --- |
| `version` / `generatedAt` / `algorithm` | 清单版本、生成时间（ISO 8601）、摘要算法（默认 `sha256`） |
| `totalFiles` / `years` | 文件总数与各年份桶文件数 |
| `files[]` | 按 `originalPath` 排序的条目数组 |

`files[]` 条目：

| 字段 | 说明 |
| --- | --- |
| `originalPath` | 迁移前相对仓库根目录的路径 |
| `newPath` | 迁移后路径（`content/<年份>/<文件名>`） |
| `size` | 文件字节数（正文未做任何改写） |
| `sha256` | 原始字节的 SHA-256 十六进制摘要 |

`data/catalog.json`（版本 `1.0.0`）由清单生成，按 `year -> column -> source` 稳定分组：

| 字段 | 说明 |
| --- | --- |
| `version` / `generatedAt` / `sourceManifest` | 索引版本、生成时间、来源清单路径 |
| `totalFiles` / `years` / `columns` / `sources` | 总数、年份计数、栏目与来源的去重有序列表 |
| `duplicates` | `{ titles, slugs }`，重复标题/重复 slug 分组及计数 |
| `items[]` | `{ title, slug, year, column, source, path, size, sha256, duplicateTitle, duplicateSlug }`，按 slug/路径/摘要稳定排序 |
| `groups[]` | 嵌套分组 `{ year, count, columns: [{ column, count, sources: [{ source, count, items }] }] }` |

`docs/CATALOG.md` 是同一数据的 Markdown 表格视图；`reports/content-lint.json` 记录按文件排序的
`issues[]`、`files[]` 与 `summary`（含 `ruleCounts` 与错误/警告计数）。

## 错误码概览

所有结构化诊断均由 `src/core/errors/diagnostics.mjs` 定义，包含 `ruleId`、`filePath`、`message`、
`suggestion`（以及可选 `details`）。常用错误码：

| 规则 ID | 含义 |
| --- | --- |
| `E_FILENAME_INVALID` / `E_PATH_UNSAFE_SEGMENT` | 文件名或路径片段不合法 |
| `E_DELIMITER_COLUMN_MISSING` / `E_DELIMITER_SOURCE_MISSING` | 缺少栏目或来源分隔符 |
| `E_YEAR_INVALID` / `E_COLUMN_EMPTY` / `E_TITLE_EMPTY` / `E_SOURCE_EMPTY` | 年份、栏目、标题或来源非法/为空 |
| `E_ENCODING_UTF8_INVALID` | 非合法 UTF-8 文本（含 BOM/替换字符/控制字符） |
| `E_SLUG_DUPLICATE` | 文件名 slug 重复 |
| `E_CONFIG_INVALID` / `E_LINT_CONFIG_INVALID` | 仓库配置或 lint 规则配置不合法 |
| `E_MANIFEST_INVALID` / `E_MANIFEST_INCOMPLETE` | 清单结构非法或未覆盖全部内容文件 |
| `E_HASH_MISMATCH` | 文件字节或 SHA-256 与清单不一致 |
| `E_LINT_REPORT_INVALID` | lint 报告结构非法 |

正文质量规则为 `L001`–`L006`。完整码表、触发条件与修复建议见 [docs/error-codes.md](docs/error-codes.md)。

## 故障排查速查

| 现象 | 首选处理 |
| --- | --- |
| `E_HASH_MISMATCH` | 核对文章是否被手工修改；内容合法时运行 `npm run manifest:migrate` 刷新摘要 |
| `E_MANIFEST_INCOMPLETE` | 新增文章后运行 `npm run manifest:migrate`，再执行 `npm run check-content` |
| `E_DELIMITER_*` / `E_*_EMPTY` | 按 `[年份]<栏目>：<标题>-<来源>.md` 重命名文件，勿在根目录新建文章 |
| `E_ENCODING_UTF8_INVALID` | 将文件另存为无 BOM 的 UTF-8 |
| `L005` 栏目标记不一致 | 修改正文栏目标记或文件名栏目使其一致 |
| `check-content` 退出码 `2` | 检查参数及 `config/*.json` 配置合法性 |

详见 [docs/error-codes.md](docs/error-codes.md)。

## 文档

- [docs/usage.md](docs/usage.md) — 快速开始、CLI 参考、配置与编程接口
- [docs/content-conventions.md](docs/content-conventions.md) — 内容命名规则、编码与 lint 规范
- [docs/error-codes.md](docs/error-codes.md) — 错误码表与故障排查
- [docs/release-checklist.md](docs/release-checklist.md) — 发布前检查清单
- [docs/baseline-structure.md](docs/baseline-structure.md) — v0.1.0 基线结构说明
- [CHANGELOG.md](CHANGELOG.md) — 版本变更与迁移说明
