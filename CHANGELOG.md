# Changelog

All notable changes to this project are documented here.

> **重要公告（v0.2.0 起）：禁止直接编辑仓库根目录文件与生成产物。**
> 根目录不再作为正文 Markdown 的存放位置；所有文章必须位于 `content/<年份>/`。
> `data/content-manifest.json`、`data/catalog.json`、`docs/CATALOG.md` 与
> `reports/content-lint.json` 均为工具生成文件，直接手工编辑会导致 SHA-256 校验失败、
> 清单不完整或在下次生成时被覆盖。请按 [迁移步骤](#从-v010-迁移到-v020) 与
> [docs/content-conventions.md](docs/content-conventions.md) 操作。

## [0.2.0] - 2026-12-20

### Added
- 新增 `src/core/errors/diagnostics.mjs`：统一结构化诊断（`DiagnosticError`、`ValidationError`、
  `DiagnosticCollector`、`RULES`、`formatDiagnostic`），覆盖 15 个 `E_*` 错误码并提供修复建议。
- 新增 `src/content/parser/filename.mjs`：严格的年份、栏目、标题、来源解析，路径片段安全检查与
  fatal 模式 UTF-8 解码。
- 新增 `src/content/validator/validator.mjs`：内容输入边界校验，检测非法路径、文件名分面缺失、
  非法年份/编码与重复 slug。
- 新增 `src/content/catalog/catalog.mjs`：从清单构建确定性目录索引，按 `year -> column -> source`
  稳定分组，统计重复标题与重复 slug，并渲染 `docs/CATALOG.md`。
- 新增 `src/cli/build-catalog.mjs` 与 `src/cli/check-content/check-content.mjs`，
  对应 `npm run build-catalog`、`npm run check-content`、`npm run lint:content` 脚本。
- 新增 `src/lint/`：Markdown 解析、L001–L006 质量规则、可配置校验与确定性 lint 报告
  （`reports/content-lint.json`）。
- 新增 `config/lint-rules.json`，集中定义内容质量规则、级别、建议与选项。
- 生成 `data/catalog.json`（500 篇，452 个栏目、474 个来源）与 `docs/CATALOG.md`。
- 新增 `tests/unit/` 单元测试（`catalog`、`errors`、`normalize`、`parser`、`validator`），
  补充 `tests/fixtures/filenames.json`。
- 新增完整文档：`docs/usage.md`（快速开始、CLI 参考、配置与数据结构）、
  `docs/content-conventions.md`（内容命名与质量规范）、`docs/error-codes.md`（错误码表与故障排查）、
  `docs/release-checklist.md`（发布检查清单）。

### Changed
- `config/repo-config.json` 版本升级至 `0.2.0`，新增目录索引与 lint 规则/报告路径、分隔符、
  年份分面与摘要算法配置。
- `src/content/manifest.mjs` 改用结构化诊断，补充配置校验、UTF-8 严格解码、清单完整性扫描与
  迁移后字节一致性校验；`--verify` 输出逐条 `E_*` 诊断。
- `README.md` 重写为完整使用文档，包含快速开始、CLI 参考、内容命名规则、manifest/catalog
  数据结构、错误码概览、故障排查与根目录禁编公告。
- `docs/baseline-structure.md` 保留作为 v0.1.0 基线历史记录。

### Migration (v0.1.0 → v0.2.0)
1. 确认 Node.js `>= 22`，并停止在仓库根目录直接新建或编辑 `.md` 文件。
2. 若根目录仍有待迁移文章，运行 `npm run manifest:migrate`，使其按年份归入 `content/<年份>/`
   并刷新 `data/content-manifest.json`。
3. 检查 `config/repo-config.json` 与 `config/lint-rules.json`；旧版自定义路径字段可继续沿用，
   新增字段若无设置将使用内置默认值。
4. 运行 `npm test` 与 `npm run check-content`，依据 `reports/content-lint.json` 修复 L001–L006
   问题与任何 `E_*` 诊断。
5. 确认 `data/catalog.json`、`docs/CATALOG.md` 与 `data/content-manifest.json` 均由命令生成，
   提交时不要手工修改这些产物；后续变更请遵循 [docs/content-conventions.md](docs/content-conventions.md)。

### Release checklist
发布前逐项核对 [docs/release-checklist.md](docs/release-checklist.md)：文档与公告、配置与代码、
根目录无正文文件、500 篇清单与摘要校验通过、lint 无 error、测试与 CLI 退出码验收、CHANGELOG 一致。

[0.1.0]: https://example.invalid/ehsb/releases/v0.1.0
[0.2.0]: https://example.invalid/ehsb/releases/v0.2.0
