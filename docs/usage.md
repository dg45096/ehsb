# 使用指南与 CLI 参考

本文档面向维护者与自动化脚本，说明 ehsb v0.2.0 的运行环境、命令、配置、产物与编程接口。

## 1. 环境要求与快速开始

- Node.js `>= 22`（使用内置 `node --test`、ESM、`import.meta.dirname` 与 `TextDecoder` fatal 模式）。
- 无第三方 npm 依赖；`npm install` 可省略。

```bash
node -v
npm test
npm run check-content
```

推荐日常工作流：

```bash
# 新增或重命名文章后，先刷新清单（仅当根目录有待迁移文件，或内容合法变更后需要刷新摘要）
npm run manifest:migrate

# 提交前执行全量校验并刷新索引与报告
npm test
npm run check-content
```

> 注意：`manifest:migrate` 会将根目录及非 `content/` 目录下的 `.md` 文件**移动**到
> `content/<年份>/`，并重建 `data/content-manifest.json`。仓库稳定后不要对已归档内容重复执行迁移；
> 若仅需校验，请使用 `npm run manifest:verify` 或 `npm run check-content`。

## 2. npm 脚本与 CLI

所有脚本定义在 `package.json`，可直接运行 `node <入口文件>`，并可附加可选的 `rootDir`
（默认为仓库根目录）与 `-h` / `--help`。

### 2.1 `npm test`

```
node --test tests/*.test.mjs tests/unit/*.test.mjs
```

运行单元测试与仓库完整性用例，不写任何文件。包括年份判定、配置校验、路径边界、迁移保真、
篡改检测、文件名解析、UTF-8 解码、catalog 构建、lint 规则与诊断报告等测试。

### 2.2 `npm run manifest:verify`

```
node src/content/manifest.mjs --verify [rootDir]
```

校验步骤：

1. 读取并校验 `data/content-manifest.json` 结构（`E_MANIFEST_INVALID`）。
2. 逐条检查 `newPath` 的字节大小、合法 UTF-8 与 SHA-256 摘要（`E_HASH_MISMATCH`）。
3. 扫描 `content/` 下的全部 `.md`，检查是否存在未纳入清单的文件（`E_MANIFEST_INCOMPLETE`）。

输出 `Verified <N> files: OK.` 或逐条打印 `[E_...]` 诊断并设置退出码 `1`。

### 2.3 `npm run manifest:migrate`

```
node src/content/manifest.mjs [rootDir]
```

收集仓库内除 `content/`、`.git/`、`node_modules/` 外的 `.md` 文件，按年份移动到
`content/<年份>/`，逐字节比对移动前后内容，然后写出 `data/content-manifest.json`。

失败条件：无待迁移文件、目标路径冲突、非法年份、非法 UTF-8、路径越界或移动后字节变化。

### 2.4 `npm run check-content`

```
node src/cli/check-content/check-content.mjs [rootDir] [--lint-only] [--no-report] [-h|--help]
```

组合流水线（按顺序执行，任一阶段失败即停止）：

1. `[1/3]` 加载配置并 `verifyManifest` 校验清单。
2. `[2/3]` 读取 `config/lint-rules.json`，对清单内所有 Markdown 执行 L001–L006 规则，
   默认写出 `reports/content-lint.json`。
3. `[3/3]` 从清单生成 `data/catalog.json` 与 `docs/CATALOG.md`（`--lint-only` 时跳过）。

选项：

| 选项 | 说明 |
| --- | --- |
| `--lint-only` | 仅执行清单校验与 lint，跳过索引生成 |
| `--no-report` | 不写 `reports/content-lint.json`（控制台仍输出摘要） |
| `-h`, `--help` | 打印用法并退出 `0` |

退出码：

| 退出码 | 含义 |
| --- | --- |
| `0` | 全部通过 |
| `1` | 清单校验失败或存在 lint `error` 级问题 |
| `2` | 参数错误、`config/repo-config.json` 或 `config/lint-rules.json` 配置不合法 |
| `3` | 其它致命错误（如 I/O 失败） |

### 2.5 `npm run lint:content`

等价于 `node src/cli/check-content/check-content.mjs --lint-only`，只校验清单与正文质量，
不刷新目录索引。

### 2.6 `npm run build-catalog`

```
node src/cli/build-catalog.mjs [rootDir] [-h|--help]
```

读取 `data/content-manifest.json`，解析文件名分面，生成 `data/catalog.json` 与
`docs/CATALOG.md`，并打印文章数、年份分组数、重复标题与重复 slug 组数。

退出码：`0` 成功，`1` 生成失败（例如清单损坏或文件名不合法），`2` 位置参数超过一个。

## 3. 配置文件

### 3.1 `config/repo-config.json`

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `version` | `0.2.0` | 写入清单的仓库版本 |
| `project` | `ehsb content repository` | 项目描述 |
| `contentRoot` | `content` | 内容根目录（相对路径，不含反斜杠） |
| `yearBucketPattern` | `^(\\d{4})` | 从文件名提取年份的正则 |
| `defaultYear` | `2026` | 无年份前缀时归入的年份（1900–2100） |
| `contentExtension` | `.md` | 内容文件扩展名 |
| `manifestPath` | `data/content-manifest.json` | 清单输出路径 |
| `catalogJsonPath` | `data/catalog.json` | 目录索引 JSON 输出路径 |
| `catalogMarkdownPath` | `docs/CATALOG.md` | 目录索引 Markdown 输出路径 |
| `lintRulesPath` | `config/lint-rules.json` | lint 规则文件路径 |
| `lintReportPath` | `reports/content-lint.json` | lint 报告输出路径 |
| `filenameDelimiter` | `：` | 栏目与标题的分隔符 |
| `sourceDelimiter` | `-` | 标题与来源的分隔符（须与 `filenameDelimiter` 不同） |
| `sourceDirectories` | `["."]` | 迁移时的源目录列表 |
| `hashAlgorithm` | `sha256` | Node `createHash` 支持的摘要算法 |
| `relativePathSeparator` | `/` | 清单内相对路径分隔符 |

`loadConfig` 将配置与 `DEFAULT_CONFIG` 合并并校验：路径字段须为非空、无反斜杠的相对路径；
分隔符须为非空字符串且互不相同；`defaultYear` 须为 1900–2100 的四位数字。

### 3.2 `config/lint-rules.json`

包含 `rules`（每规则含 `id`、`severity`：`error|warning|info`、`enabled`、消息与修复建议）和
`options`：

| 选项 | 默认值 | 说明 |
| --- | --- | --- |
| `columnMarkerPattern` | `(?:^|[\\s>])(?:栏目|column)[：:]\\s*([^\\s#\\r\\n<>|]+)` | 正文中栏目标记的匹配正则 |
| `maxIssuesPerFile` | `100` | 单文件最多记录的问题数（正整数） |

规则缺失时回退到 `DEFAULT_LINT_CONFIG`；配置存在但结构非法时抛出 `E_LINT_CONFIG_INVALID`。

## 4. 生成产物数据结构

### 4.1 `data/content-manifest.json`

```json
{
  "version": "0.1.0",
  "generatedAt": "2026-12-20T02:07:45.000Z",
  "algorithm": "sha256",
  "totalFiles": 500,
  "years": { "2024": 1, "2026": 499 },
  "files": [
    {
      "originalPath": "2024知识导航版：吉利官网登录入口-虎扑消费.md",
      "newPath": "content/2024/2024知识导航版：吉利官网登录入口-虎扑消费.md",
      "size": 6609,
      "sha256": "32d5815e7fe51c5ff05f1d31f34e210ab4ea1ef76e97e0495351c6bd20daf706"
    }
  ]
}
```

`files` 按 `originalPath` 使用 `zh-CN` 排序；`size` 与 `sha256` 均针对原始字节，正文不做改写。

### 4.2 `data/catalog.json`

```json
{
  "version": "1.0.0",
  "generatedAt": "2026-12-20T02:07:45.000Z",
  "sourceManifest": "data/content-manifest.json",
  "totalFiles": 500,
  "years": { "2024": 1, "2026": 499 },
  "columns": ["..."],
  "sources": ["..."],
  "duplicates": { "titles": [], "slugs": [] },
  "items": [
    {
      "title": "吉利官网登录入口",
      "slug": "2024知识导航版：吉利官网登录入口-虎扑消费",
      "year": "2024",
      "column": "知识导航版",
      "source": "虎扑消费",
      "path": "content/2024/2024知识导航版：吉利官网登录入口-虎扑消费.md",
      "size": 6609,
      "sha256": "32d5815e7fe51c5ff05f1d31f34e210ab4ea1ef76e97e0495351c6bd20daf706",
      "duplicateTitle": false,
      "duplicateSlug": false
    }
  ],
  "groups": [
    {
      "year": "2024",
      "count": 1,
      "columns": [
        {
          "column": "知识导航版",
          "count": 1,
          "sources": [{ "source": "虎扑消费", "count": 1, "items": [] }]
        }
      ]
    }
  ]
}
```

排序采用与系统 ICU 无关的 UTF-16 码元比较（`compareText`），保证跨平台可复现。
`docs/CATALOG.md` 是同一数据的 Markdown 目录与表格视图，含重复标题/重复 slug 汇总。

### 4.3 `reports/content-lint.json`

```json
{
  "version": "1.0.0",
  "generatedAt": "2026-12-20T02:07:45.000Z",
  "ok": true,
  "sourceManifest": "data/content-manifest.json",
  "summary": {
    "checkedFiles": 500,
    "okFiles": 500,
    "issueCount": 0,
    "errorCount": 0,
    "warningCount": 0,
    "infoCount": 0,
    "ruleCounts": {}
  },
  "files": [{ "filePath": "content/2024/...", "ok": true, "issueCount": 0 }],
  "issues": []
}
```

`issues[]` 每项包含 `ruleId`、`code`（L001–L006）、`severity`、`filePath`、`line`、`message`、`suggestion`。

## 5. 编程式 API

```js
import { loadConfig, loadManifest, verifyManifest, migrateContent } from './src/content/manifest.mjs';
import { generateCatalog, buildCatalog, parseFilename } from './src/content/catalog/catalog.mjs';
import { parseFilenameStrict, decodeUtf8, validateRelativePath } from './src/content/parser/filename.mjs';
import { validateContentInputs, assertValidContentInputs } from './src/content/validator/validator.mjs';
import { lintContent } from './src/lint/lint.mjs';
import { DiagnosticCollector, DiagnosticError, ValidationError, RULES, formatDiagnostic } from './src/core/errors/diagnostics.mjs';
```

- `verifyManifest(rootDir, manifestPath?, options?)` 返回 `{ ok, checked, errors, diagnostics }`；
  `options.throwOnError` 可抛出 `ValidationError`，`options.requireComplete` 可关闭完整性扫描。
- `DiagnosticCollector` 累积多个违规项，支持 `add` / `addError` / `merge` / `report` / `throwIfErrors`。
- `DiagnosticError` 与 `ValidationError` 均提供 `.format()` 与 `.toJSON()`，便于脚本消费。

## 6. 错误输出格式

单条诊断：

```
[E_HASH_MISMATCH] content/2026/示例-来源.md: 文件大小或 SHA-256 与清单不一致：content/2026/示例-来源.md ({"expectedSize":100,"actualSize":99})
  修复建议: 核对文件是否被篡改；内容合法时重新运行 npm run manifest:migrate 刷新 SHA-256。
```

收集器报告以 `ruleCounts` 汇总各规则数量；完整错误码与排查步骤见
[error-codes.md](error-codes.md)。
