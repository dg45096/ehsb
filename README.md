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

## 清单说明

`data/content-manifest.json` 记录全部 500 个 Markdown 文件：

| 字段 | 说明 |
| --- | --- |
| `originalPath` | 迁移前相对仓库根目录的路径 |
| `newPath` | 迁移后路径（`content/<年份>/<文件名>`） |
| `size` | 文件字节数（正文未做任何改写） |
| `sha256` | 原始字节的 SHA-256 十六进制摘要 |

年份根据文件名开头的四位数字判定；无年份前缀的文件按 `config/repo-config.json`
中的 `defaultYear` 归入 `2026/`。

## 使用方式

```bash
npm test                  # 运行单元测试与清单完整性校验
npm run manifest:verify   # 校验清单中每个文件的大小与 SHA-256
npm run manifest:migrate  # 从根目录重新迁移 Markdown 并生成清单
```

无需第三方依赖，使用 Node.js 22+ 内置的 `node --test` 与 ESM 模块。

## 文档

- 基线目录与清单规范：[docs/baseline-structure.md](docs/baseline-structure.md)
- 版本变更记录：[CHANGELOG.md](CHANGELOG.md)
