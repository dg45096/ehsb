# 内容命名与质量规范

本规范适用于 `content/<年份>/` 下的全部 Markdown 文档，以及新内容的命名、编码与贡献流程。
文件名不仅是显示名称，还是目录索引（catalog）分面与重复项检测的唯一数据源。

## 1. 文件放置与禁止事项

- **所有正文文件必须位于 `content/<年份>/` 下**；根目录不存放 `.md` 正文。
- **禁止直接编辑根目录文件及生成产物**：`data/content-manifest.json`、`data/catalog.json`、
  `docs/CATALOG.md`、`reports/content-lint.json` 均由 CLI 生成，手工修改会破坏字节校验或下次生成时被覆盖。
- 目录名 `content/<年份>/` 须与文件名开头的四位年份一致（无年份前缀的文件归入 `defaultYear` 对应目录）。
- 忽略 `.git/` 与 `node_modules/`；不要在 `content/` 下放置非 `.md` 文件。

