# ehsb 内容仓库

按年份归档的 Markdown 内容仓库，提供可复现的目录迁移、内容清单（含 SHA-256 校验）与自动化测试。

## 目录结构

```
.
├── config/
│   └── repo-config.json        # 内容与清单生成配置
├── content/
│   ├── 2024/                   # 2024 年文章（1 篇）
│   └── 2026/                   # 2026 年文章（499 篇，含 4 篇无年份前缀的默认归入）
├── data/
│   └── content-manifest.json   # 内容清单：原路径、新路径、字节大小、SHA-256
├── docs/
│   └── baseline-structure.md   # v0.1.0 基线结构说明
├── src/
│   └── content/
│       └── manifest.mjs        # 迁移、清单生成与一致性校验逻辑
├── tests/
│   └── manifest.test.mjs       # 单元测试与仓库完整性测试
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
