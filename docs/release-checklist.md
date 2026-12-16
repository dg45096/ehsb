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

## 3. 数据与内容完整性

- [ ] 仓库根目录不含正文 `.md` 文件；全部文章位于 `content/<年份>/`。
- [ ] 文件名符合 `[年份]<栏目>：<标题>-<来源>.md`，年份与目录一致，无非法路径片段。
- [ ] 正文为无 BOM 的合法 UTF-8，包含一级标题与非空正文。
- [ ] `npm run manifest:verify` 输出 `Verified 500 files: OK.`。
- [ ] `data/content-manifest.json` 的 `totalFiles` 与 `years` 与磁盘一致（500 篇：2024 年 1 篇，2026 年 499 篇）。
- [ ] `data/catalog.json` 与 `docs/CATALOG.md` 由 `npm run build-catalog` 生成，且无重复 slug；重复标题统计与索引一致。
- [ ] `reports/content-lint.json` 中 `ok: true`、`errorCount: 0`。

## 4. 测试与 CLI 验收

```bash
npm test
npm run manifest:verify
npm run lint:content
npm run check-content
npm run build-catalog
node src/cli/check-content/check-content.mjs --help
node src/cli/build-catalog.mjs --help
```

- [ ] `npm test` 全部通过（0 失败）。
- [ ] `npm run manifest:verify` 退出码为 `0`。
- [ ] `npm run check-content` 退出码为 `0`，三段流水线均打印 `OK`。
- [ ] `npm run build-catalog` 退出码为 `0`，输出与既有 `data/catalog.json`、`docs/CATALOG.md` 一致。
- [ ] 各 CLI 的 `--help` 输出正常，非法参数返回约定退出码（`check-content` 为 `2`，`build-catalog` 为 `2`）。

## 5. 变更记录与提交

- [ ] `CHANGELOG.md` 的发布日期与当前日期一致，版本链接与版本号对应。
- [ ] 新增/修改文件均有实质内容，无占位文件、临时日志或空文件。
- [ ] 提交中同时包含源码、测试、配置、生成产物与文档更新，保持清单与正文同步。
