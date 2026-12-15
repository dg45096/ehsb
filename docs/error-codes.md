# 错误码表与故障排查

所有结构化诊断由 `src/core/errors/diagnostics.mjs` 的 `RULES` 定义，每条诊断包含：

| 字段 | 说明 |
| --- | --- |
| `ruleId` | 稳定错误码（`E_*` 或 `L001`–`L006`） |
| `filePath` | 仓库相对路径，未知时为 `null` |
| `message` | 具体错误描述 |
| `suggestion` | 可执行的修复建议 |
| `details` | 可选的结构化上下文（如期望大小、冲突路径、年份范围） |

`DiagnosticError` 表示单条违规，`ValidationError` 聚合多条诊断；CLI 通过 `formatDiagnostic` /
`formatLintSummary` 输出人类可读文本，JSON 报告供自动化消费。

## 1. 文件名、路径与编码错误（`E_*`）

| 错误码 | 标题 | 触发条件 | 修复建议 |
| --- | --- | --- | --- |
| `E_FILENAME_INVALID` | 文件名或扩展名不合法 | 非字符串、扩展名不是 `.md`、文件名仅含扩展名 | 使用 `.md` 扩展名且文件名非空，例如 `2026百科新知：标题-来源.md` |
| `E_PATH_UNSAFE_SEGMENT` | 路径片段不安全 | 绝对路径、盘符、`../`、反斜杠、控制字符、`<>:"\|?*`、以点开头或以点/空格结尾、空片段 | 仅使用仓库相对 POSIX 路径与安全字符，移除首尾空格/点号 |
| `E_DELIMITER_COLUMN_MISSING` | 缺少栏目分隔符 | 文件名主干中找不到 `filenameDelimiter`（默认 `：`）或位于起始位置 | 在年份/栏目与标题之间补充 `：`，例如 `2026百科新知：标题-来源.md` |
| `E_DELIMITER_SOURCE_MISSING` | 缺少来源分隔符 | 标题与来源之间找不到 `sourceDelimiter`（默认 `-`）或其位于起始位置 | 在标题与来源之间补充 `-`，例如 `2026百科新知：标题-来源.md` |
| `E_YEAR_INVALID` | 年份非法或与目录不一致 | 年份非四位数字、超出 1900–2100，或文件名年份与所在年份目录不同 | 使用 1900–2100 的四位年份前缀（或省略以采用 `defaultYear`），并与目录一致 |
| `E_COLUMN_EMPTY` | 栏目标题为空 | 栏目分隔符之前（去掉年份后）为空 | 在栏目分隔符前填写栏目名称 |
| `E_TITLE_EMPTY` | 文章标题为空 | 栏目分隔符后为空，或来源分隔符前为空 | 在栏目分隔符后、来源分隔符前填写非空标题 |
| `E_SOURCE_EMPTY` | 来源为空 | 来源分隔符之后为空 | 在来源分隔符后填写非空来源名称 |
| `E_ENCODING_UTF8_INVALID` | UTF-8 解码失败 | 非法 UTF-8 字节序列、BOM、`U+FFFD` 或禁用控制字符 | 将文件重新保存为无 BOM 的合法 UTF-8 |
| `E_SLUG_DUPLICATE` | 重复 slug | 两个条目的文件名主干（不含扩展名）相同 | 重命名冲突文件使 slug 唯一，或在源目录中移除重复文档 |

## 2. 配置、清单与报告错误（`E_*`）

| 错误码 | 标题 | 触发条件 | 修复建议 |
| --- | --- | --- | --- |
| `E_CONFIG_INVALID` | 配置不合法 | `defaultYear` 非法；`contentRoot`/`manifestPath`/`catalogJsonPath`/`catalogMarkdownPath` 非安全相对路径；分隔符为空或相同；配置非 JSON 对象 | 检查 `config/repo-config.json` 的年份、路径与分隔符字段 |
| `E_LINT_CONFIG_INVALID` | Lint 规则配置不合法 | `rules` 缺失或非对象；`severity` 不在 `error\|warning\|info`；`enabled` 非布尔；`columnMarkerPattern` 非合法正则；`maxIssuesPerFile` 非正整数 | 检查 `config/lint-rules.json` 定义，或删除文件回退到内置默认规则 |
| `E_LINT_REPORT_INVALID` | Lint 报告结构不合法 | 报告缺少 `version`/`generatedAt`/`ok`/`summary`/`files`/`issues` 或数组类型错误 | 重新运行 `npm run check-content` 生成 `reports/content-lint.json` |
| `E_MANIFEST_INVALID` | 清单结构不合法 | 清单不存在、JSON 解析失败、缺少 `files` 数组、条目缺少 `originalPath`/`newPath` 或路径不安全；内容目录读取失败 | 重新运行 `npm run manifest:migrate` 生成合法清单 |
| `E_MANIFEST_INCOMPLETE` | 内容清单未覆盖全部内容文件 | `content/` 下存在 `.md` 文件但未出现在清单 `files[].newPath` 中 | 运行 `npm run manifest:migrate` 重新生成清单 |
| `E_HASH_MISMATCH` | 文件字节或摘要与清单不一致 | 目标文件缺失、无法读取、UTF-8 解码失败、字节大小或 SHA-256 与清单不符 | 核对文件是否被篡改；内容合法时运行 `npm run manifest:migrate` 刷新摘要 |

## 3. 正文质量规则（L001–L006）

| 代码 | 规则名 | 级别 | 含义 | 修复建议 |
| --- | --- | --- | --- | --- |
| `L001` | `missing-title` | error | 文档缺少一级标题（`# 标题`） | 在正文开头（代码块之外）添加一级标题 |
| `L002` | `broken-internal-link` | error | 内部链接目标不存在或锚点无效；或使用了不安全协议 | 修正相对路径或 `#锚点`，确保目标存在且位于 `content/` 内；外部链接仅用 `http:`/`https:`/`mailto:`/`tel:` |
| `L003` | `duplicate-heading` | warning | 文档内存在重复标题 | 重命名或合并重复标题，保持标题层级与锚点唯一 |
| `L004` | `empty-body` | error | 文档正文为空 | 补充实质性正文（至少一个文字或数字字符），不要只保留标题、空白或图片 |
| `L005` | `column-mismatch` | error | 栏目标记与文件名栏目不一致 | 使 frontmatter `column`/`栏目` 或正文 `栏目：xxx` 与文件名栏目一致 |
| `L006` | `dangerous-html` | error | 包含危险 HTML 标签、事件属性或危险协议 | 移除 `script`/`iframe`/`svg` 等标签、`on*` 属性及 `javascript:` 链接，仅保留安全静态内容 |

## 4. CLI 退出码

| 命令 | 退出码 | 含义 |
| --- | --- | --- |
| `check-content` | `0` | 清单、lint 与（可选）索引生成全部通过 |
| `check-content` | `1` | 清单校验失败或存在 lint `error` 级问题 |
| `check-content` | `2` | 参数错误、`E_CONFIG_INVALID` 或 `E_LINT_CONFIG_INVALID` |
| `check-content` | `3` | 其它致命错误（I/O、未预期异常） |
| `build-catalog` | `0` | 索引生成成功 |
| `build-catalog` | `1` | 生成失败（清单损坏、文件名解析错误等） |
| `build-catalog` | `2` | 位置参数超过一个 |
| `manifest:verify` | `0` | 校验通过 |
| `manifest:verify` | `1` | 存在 `E_HASH_MISMATCH`、`E_MANIFEST_INCOMPLETE` 或 `E_MANIFEST_INVALID` |

## 5. 故障排查

### 5.1 `E_HASH_MISMATCH`：文件被修改或缺失

1. 查看诊断中的 `filePath` 与 `details`（`expectedSize` / `actualSize`）。
2. 确认文件是否被手工编辑、换行符是否被转换、或是否被误删。
3. 若改动合法，运行 `npm run manifest:migrate` 刷新摘要，再运行 `npm test` 与 `npm run check-content`。
4. 若改动非预期，从版本控制恢复正文后重新校验。

### 5.2 `E_MANIFEST_INCOMPLETE`：新增文章未纳入清单

在 `content/<年份>/` 直接新增 `.md` 文件后，清单尚不包含该条目。
运行 `npm run manifest:migrate` 或按规范重新生成清单；不要手工向 `data/content-manifest.json` 追加条目。

### 5.3 `E_DELIMITER_*` / `E_*_EMPTY` / `E_FILENAME_INVALID`：文件名不合规

按 `[年份]<栏目>：<标题>-<来源>.md` 重命名，注意使用中文全角冒号 `：` 与半角连字符 `-`，
栏目、标题、来源均不得为空。运行 `npm run check-content` 重新生成索引。

### 5.4 `E_YEAR_INVALID`：年份或目录不匹配

检查文件名前四位数字是否在 1900–2100 之间，且与所在 `content/<年份>/` 目录一致；
无年份前缀时归入 `defaultYear`（`2026`）。

### 5.5 `E_PATH_UNSAFE_SEGMENT`：路径越界或含非法字符

检查路径是否包含 `../`、反斜杠、绝对路径、半角冒号或首尾空格/点号；
所有清单路径必须是仓库相对 POSIX 路径。

### 5.6 `E_ENCODING_UTF8_INVALID`：编码问题

使用编辑器将文件另存为无 BOM UTF-8；移除非法字节序列、替换字符 `�` 与禁用控制字符。

### 5.7 `E_SLUG_DUPLICATE`：重复 slug

不同年份/栏目下若文件名主干相同，仍会被判为重复 slug。重命名其中之一使文件名（不含 `.md`）唯一。
目录索引中的 `duplicates.slugs` 与 `duplicates.titles` 仅做统计提示，不阻塞构建；
而 `validateContentInputs` 与 `assertValidContentInputs` 会将其作为错误抛出。

### 5.8 `L005`：栏目标记不一致

检查 frontmatter 的 `column`/`栏目` 与正文中的 `栏目：xxx` 标记，使其与文件名栏目一致；
若正文未声明栏目，该规则自动跳过。

### 5.9 `check-content` 退出码 `2` 或 `3`

- 退出码 `2`：先运行 `node src/cli/check-content/check-content.mjs --help` 确认参数；
  再校验 `config/repo-config.json` 与 `config/lint-rules.json` 的 JSON 语法与字段值。
- 退出码 `3`：查看 `check-content failed:` 后的异常信息，通常是磁盘权限、文件损坏或路径不可读。

### 5.10 诊断输出示例

```
[E_HASH_MISMATCH] content/2026/示例-来源.md: 文件大小或 SHA-256 与清单不一致：content/2026/示例-来源.md ({"expectedSize":100,"actualSize":99})
  修复建议: 核对文件是否被篡改；内容合法时重新运行 npm run manifest:migrate 刷新 SHA-256。
```

批量问题请查看 `reports/content-lint.json` 中的 `summary.ruleCounts` 与 `issues[]` 定位具体行号。
