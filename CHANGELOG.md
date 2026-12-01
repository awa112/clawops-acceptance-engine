# Changelog

本项目遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/) 的基本格式，版本号遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/)。

## [1.0.0] - 2026-12-01

### Added

- 首次公开：DataClawHub 平台运营诊断与 ClawOps 值班台。
- 10 视图静态值班台 `09-发布制品/01-运营值班台/console.html`。
- 验收包母版与样例页 `09-发布制品/02-验收包母版/`。
- 40 条 P0 + 25 位发布者名单、28 个指标定义、执行 SOP、周报模板。
- 四个零依赖 Node 脚本：`metrics.mjs`、`p0.mjs`、`insight.mjs`、`build-console.mjs`。
- `npm run check` 离线校验已提交快照；`npm run refresh` 才拉线上数据。
- 2026-11-11 16:30 基线快照，以及 2026-11-13 复核快照。
- 路演幻灯片、视频、答辩预案、离线 HTML 镜像和截图。
- MIT License、贡献指南、安全政策、行为准则、引用信息。

### Changed

- 将 `metrics.json` 恢复到与值班台一致的 2026-11-11 16:30 基线（1,937 任务 / 3,576 制品）。
- 开源版本移除了 `.cache/` 与含学号的报名核对表。
- 补充 GitHub issue/PR 模板与仓库基础配置。

### Known limitations

- 数据为静态快照，不是实时数据。
- 值班台工单的“记录触达”只做前端演示，刷新后复位。
- 视频为 736×544 源画面放大的 1920×1080 容器，不是原生 1080p。
- 部分文档仍沿用提交包中的旧路径命名，实际以 README 的目录树为准。
