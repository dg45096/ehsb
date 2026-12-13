# 内容命名与质量规范

本规范适用于 `content/<年份>/` 下的全部 Markdown 文档，以及新内容的命名、编码与贡献流程。
文件名不仅是显示名称，还是目录索引（catalog）分面与重复项检测的唯一数据源。

## 1. 文件放置与禁止事项

- **所有正文文件必须位于 `content/<年份>/` 下**；根目录不存放 `.md` 正文。
- **禁止直接编辑根目录文件及生成产物**：`data/content-manifest.json`、`data/catalog.json`、
  `docs/CATALOG.md`、`reports/content-lint.json` 均由 CLI 生成，手工修改会破坏字节校验或下次生成时被覆盖。
- 目录名 `content/<年份>/` 须与文件名开头的四位年份一致（无年份前缀的文件归入 `defaultYear` 对应目录）。
- 忽略 `.git/` 与 `node_modules/`；不要在 `content/` 下放置非 `.md` 文件。

## 2. 文件名语法

```
[年份]<栏目>：<标题>-<来源>.md
```

| 段 | 是否必填 | 规则 |
| --- | --- | --- |
| 年份 | 可选 | 四位数字，范围 1900–2100；正则 `^(\d{4})`。省略时采用 `defaultYear`（`2026`） |
| 栏目 | 必填 | 位于 `filenameDelimiter`（默认 `：`）之前、年份之后的非空字符串 |
| 标题 | 必填 | 位于栏目分隔符之后、最后一个 `sourceDelimiter`（默认 `-`）之前的非空字符串 |
| 来源 | 必填 | 位于最后一个来源分隔符之后、扩展名之前的非空字符串 |
| 扩展名 | 必填 | `.md` |

解析约定：

- 使用**最后一个**来源分隔符切分标题与来源，因此标题内可以安全包含 `-`（例如
  `2026百科新知：2026-2027趋势解读-爱奇艺.md`）。
- 栏目与标题分隔符使用**第一个** `filenameDelimiter`。
- `slug` 为去掉 `.md` 的完整文件名，须在全仓库唯一；重复 slug 触发 `E_SLUG_DUPLICATE`。
- 示例：
  - `2024知识导航版：吉利官网登录入口-虎扑消费.md`
  - `2026百科新知：祥顺信息-爱奇艺.md`
  - `百科新知：祥顺信息-爱奇艺.md`（无年份前缀，归入 `2026/`）

## 3. 路径与编码约束

`validateRelativePath` 对清单中的 `originalPath` 与 `newPath` 逐段检查：

- 必须为仓库相对 POSIX 路径，使用 `/` 分隔；禁止绝对路径、盘符前缀与反斜杠 `\`。
- 禁止 `..`、`.` 及路径穿越；禁止以 `.` 开头或以空格/点号结尾的片段。
- 禁止字符：`< > : " | ? * \` 与 ASCII 控制字符 `\x00-\x1f\x7f`。
  （注意：文件名中的中文全角冒号 `：` 是允许的栏目分隔符，半角 `:` 被禁止。）
- `decodeUtf8` 使用 `TextDecoder('utf-8', { fatal: true })` 严格解码，并拒绝：
  - BOM（`U+FEFF`）、Unicode 替换字符（`U+FFFD`）
  - 控制字符 `\x00-\x08\x0B\x0C\x0E-\x1F`（允许 `\t`、`\n`、`\r`）

请统一保存为**无 BOM 的 UTF-8**，换行符可为 LF 或 CRLF（解析器会归一化）。

## 4. 正文质量规则（L001–L006）

规则定义在 `config/lint-rules.json`，由 `src/lint/rules.mjs` 执行；`error` 级问题会导致
`npm run check-content` 退出码 `1`，`warning` / `info` 仅记入报告。

| 代码 | 规则 | 级别 | 要求与建议 |
| --- | --- | --- | --- |
| `L001` | `missing-title` | error | 代码块之外须有至少一个一级标题 `# 标题` |
| `L002` | `broken-internal-link` | error | 内部链接目标须存在于 `content/` 且不越界；`#锚点` 须匹配文档内已有标题；外部协议仅允许 `http:`、`https:`、`mailto:`、`tel:` |
| `L003` | `duplicate-heading` | warning | 同一文档内不得出现规范化后重复的标题（忽略大小写与标点差异） |
| `L004` | `empty-body` | error | 正文须至少包含一个文字或数字字符，不能只有标题、空白或图片 |
| `L005` | `column-mismatch` | error | frontmatter 的 `column` / `栏目` 或正文的 `栏目：xxx` 标记须与文件名栏目一致；未写标记时跳过 |
| `L006` | `dangerous-html` | error | 禁止 `<script>`、`<iframe>`、`<svg>`、`<form>`、`<style>` 等危险标签、`on*` 内联事件属性及 `javascript:` / `vbscript:` / `data:` / `file:` 协议 |

解析器会屏蔽围栏代码块中的标题与 HTML，避免误报；未闭合围栏按至文末处理。

### 正文示例

```markdown
---
column: 百科新知
---

# 祥顺信息

栏目：百科新知

这里是正文内容，至少包含一个文字或数字字符。

- 内部链接：[相关文章](2026百科纪闻：九鼎国际简介-优酷家居.md)
- 安全外链：[示例站点](https://example.com)
```

## 5. 新增或修改内容的流程

1. 按第 2 节命名，在 `content/<年份>/` 下创建无 BOM UTF-8 的 `.md` 文件。
2. 按第 4 节检查一级标题、正文、栏目标记、链接与 HTML。
3. 运行 `npm run manifest:migrate` 刷新 `data/content-manifest.json`（新文件纳入清单与 SHA-256）。
4. 运行 `npm test` 与 `npm run check-content`；确认 `reports/content-lint.json` 无 `error` 级问题，
   并刷新 `data/catalog.json` 与 `docs/CATALOG.md`。
5. 提交源码与生成产物时，确认没有在根目录遗留 `.md` 文件。

## 6. 清单一致性与摘要

每个清单条目记录 `size` 与 `sha256`，针对文件原始字节计算。任何正文改动（包括换行符与 BOM）
都会导致 `E_HASH_MISMATCH`。校验命令：

```bash
npm run manifest:verify
npm run check-content
```

仅在确认内容变更合法后重新生成清单，切勿手工编辑 `sha256` 字段。
