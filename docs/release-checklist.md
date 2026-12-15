# 发布检查清单（v0.2.0）

本清单用于每次发布前的自动化与人工核验。全部项目通过后方可标记版本可发布。

## 1. 结构与文档公告

- [ ] `README.md` 包含快速开始、目录结构、CLI 参考、内容命名规则、manifest/catalog 数据结构、错误码概览与故障排查速查。
- [ ] `docs/usage.md`、`docs/content-conventions.md`、`docs/error-codes.md`、`docs/release-checklist.md` 均已存在且与代码一致。
- [ ] `README.md` 与 `CHANGELOG.md` 明确公告：**禁止直接编辑仓库根目录文件与生成产物**（`data/content-manifest.json`、`data/catalog.json`、`docs/CATALOG.md`、`reports/content-lint.json`）。
- [ ] `CHANGELOG.md` 包含发布说明、从 v0.1.0 的迁移步骤与本检查清单引用。
- [ ] 文档中的命令、配置项、错误码与退出码与 `package.json`、`config/*.json`、`src/core/errors/diagnostics.mjs`、`src/lint/report.mjs` 一致。

## 2. 代码与配置

- [ ] `package.json` 版本与 `config/repo-config.json` 的 `version` 一致（当前 `0.2.0`），`engines.node >= 22`。
- [ ] `config/repo-config.json` 与 `config/lint-rules.json` 为合法 JSON，并通过配置校验。
- [ ] 无第三方运行时依赖；所有入口可在 Node.js 22+ 下以 ESM 直接运行。
- [ ] `.git/` 未被修改，历史与时间戳由外部管理。

