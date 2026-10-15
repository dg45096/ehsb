# Changelog

All notable changes to this project are documented here.

## [0.1.0] - 2026-10-23

### Added
- 建立模块化目录结构：`src/content/`、`config/`、`data/`、`tests/`、`docs/`。
- 新增 `config/repo-config.json`，集中定义内容根目录、年份匹配规则、默认年份与清单路径。
- 新增 `src/content/manifest.mjs`，实现按年份迁移 Markdown、生成含原路径/新路径/字节大小/SHA-256 的内容清单，以及清单完整性校验与边界错误处理。
- 生成 `data/content-manifest.json`，覆盖全部 500 篇文档（`content/2024/` 1 篇，`content/2026/` 499 篇），正文字节保持不变。
- 新增 `tests/manifest.test.mjs`，提供年份判定、配置校验、路径边界、迁移保真、篡改检测及仓库完整性共 7 个测试用例。
- 新增 `docs/baseline-structure.md`，记录基线结构与清单规范。
- 新增 `README.md` 目录说明与使用命令，并添加 `package.json` 脚本入口。

[0.1.0]: https://example.invalid/ehsb/releases/v0.1.0
