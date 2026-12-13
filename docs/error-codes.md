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

