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
- 建立模块化目录结构：`src/content/`、`config/`、`data/`、`tests/`、`docs/`。
- 新增 `config/repo-config.json`，集中定义内容根目录、年份匹配规则、默认年份与清单路径。
- 新增 `src/content/manifest.mjs`，实现按年份迁移 Markdown、生成含原路径/新路径/字节大小/SHA-256 的内容清单，以及清单完整性校验与边界错误处理。
- 生成 `data/content-manifest.json`，覆盖全部 500 篇文档（`content/2024/` 1 篇，`content/2026/` 499 篇），正文字节保持不变。
- 新增 `tests/manifest.test.mjs`，提供年份判定、配置校验、路径边界、迁移保真、篡改检测及仓库完整性共 7 个测试用例。
- 新增 `docs/baseline-structure.md`，记录基线结构与清单规范。
- 新增 `README.md` 目录说明与使用命令，并添加 `package.json` 脚本入口。

[0.1.0]: https://example.invalid/ehsb/releases/v0.1.0
