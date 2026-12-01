# ClawOps · 把“验收”做成增长引擎

> 基于 DataClawHub 公开数据的运营诊断项目：平台不缺任务，也不缺交付，缺的是把交付推到“确认”的最后一公里。

<p align="center">
  <img src="shots/v2-overview.png" alt="ClawOps 运营值班台 · 决策台" width="880">
</p>

<p align="center">
  <img alt="Node" src="https://img.shields.io/badge/Node-%E2%89%A518-3c873a?logo=node.js&logoColor=white">
  <img alt="Dependencies" src="https://img.shields.io/badge/dependencies-0-114f3f">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-dce985">
  <img alt="Snapshot" src="https://img.shields.io/badge/snapshot-2026--11--11%2016%3A30-6c756c">
</p>

这是一个“先诊断、再开方”的运营项目。我们用 DataClawHub 的公开接口做了全量取样，发现 **70.7% 的任务其实已经有人交付，但只有 0.72% 被验收**。于是把运营目标从“拉更多新用户”改成“把已有交付推到确认”，并把这套动作做成了一个 10 视图的运营值班台、一份 40 条 P0 名单、一套验收包母版和一份可复现的数据口径。

项目最初为赛题一（平台运营方案）而做，现在整理为可独立阅读、可本地运行、可复核数据的开源版本。

> **这不是 DataClawHub 官方项目。** 数据来自平台公开 API；项目中的判断、脚本和界面均为参赛团队作品。

<details>
<summary><strong>English at a glance</strong></summary>

ClawOps is a data-driven operations case study built on a public DataClawHub snapshot.
The diagnosis: **70.7% of tasks already have deliverables, but only 0.72% are verified**.
Instead of chasing new users, the project pushes existing deliveries toward confirmation.

It ships a 10-view static operations console, a 40-task P0 list, 25 publisher profiles,
a six-piece acceptance-pack template, and four zero-dependency Node.js scripts that
turn a public API snapshot into every number in the console.

Open `09-发布制品/01-运营值班台/console.html` to explore, or run
`npm run check` to validate the committed snapshot without network access.
`npm run refresh` pulls live data and changes the numbers.
MIT licensed; data and platform trademarks are covered in
[NOTICE.md](NOTICE.md).

</details>

---

## 30 秒读懂

| 观察 | 数值 | 说明 |
|---|---:|---|
| 任务总量 | **1,937** 条 | 2026-11-11 16:30 全量快照 |
| 已有交付物的任务 | **1,369** 条（70.7%） | 绝大多数任务“有人干了” |
| 已验收任务 | **14** 条（0.72%） | 交付之后没有人按下“验收” |
| 制品总量 | **3,576** 件 | 268 位上传者 |
| 零下载制品 | **3,132** 件（87.6%） | 近九成制品一次都没被下载 |
| 未结算悬赏 | **232,094** 元 | 钱挂在那里，没有兑现 |

一句话结论：

> **断点不在供给，在确认。** 继续往池子里灌任务，只会让“未验收”的存量更厚；运营应该先让已有交付被看见、被使用、被确认。

## 项目包含什么

- **一份运营方案书**：10 章正文 + 4 个附录，从基线、用户洞察、策略、执行设计一直写到增长验证与复盘。
- **一个 10 视图运营值班台**：决策台、平台实况、P0 攻坚、发布者地图、工单队列、验收流水线、制品可读化、证据台账、周报 W1、口径字典。
- **两份“能直接开工”的名单**：40 条 P0 任务（`pending` + 至少 1 件交付 + 悬赏 ≥ 800 元，按“悬赏 × 交付件数”排序）和 25 位重点发布者。
- **一套验收包母版**：六件套（可运行入口、README、样例数据、截图预览、口径说明、回执方式）。
- **四个零依赖脚本**：抓取与聚合、P0 筛选、洞察切片、把数据重新灌回值班台。
- **一份可复核的证据链**：28 个指标定义、数据快照、执行取证表、A/B/C 证据分级。

## 不是什么

- **不是官方平台**，也不代表 DataClawHub 的观点。
- **不是生产级 SaaS**：值班台是静态 HTML，数据是快照，不连接线上后台。
- **没有虚构增长结果**：我们推动的验收转化仍为 0（平台存量验收为 14 条），校园任务周 0 场、企业联名 0 家，文中一律标为“未发生/拟”。
- **不包含报名表**：含学号的 `13-报名与提交核对表.xlsx` 已从开源版本移除。

## 在线预览

- **运营值班台**：<https://clawops-console-3a6hql2rb9.brewpage.app/>
- **验收包样例**：<https://clawops-console-3a6hql2rb9.brewpage.app/acceptance-pack-sample.html>

> 在线演示托管在 BrewPage，预计有效期至 2026-12-31；过期后请按下方“快速开始”在本地打开。

### 更多截图

| 决策台 | P0 攻坚 |
|---|---|
| ![决策台](shots/v2-overview.png) | ![P0](shots/v2-p0.png) |

| 发布者地图 | 验收流水线 |
|---|---|
| ![发布者](shots/v2-publishers.png) | ![流水线](shots/v2-pack.png) |

## 快速开始

### 只看页面（不需要安装）

直接双击：

- `09-发布制品/01-运营值班台/console.html`
- `09-发布制品/02-验收包母版/验收包样例.html`
- `html/index.html`（全部文档的离线镜像）

或者起一个本地静态服务器：

```bash
python -m http.server 8000
# 打开 http://localhost:8000/09-发布制品/01-运营值班台/console.html
```

> 路径含中文，建议用 Chrome / Edge / Firefox 打开；`console.html` 不依赖网络和第三方资源。

### 校验与重新生成数据（Node 18+）

```bash
# 把下面两行换成你的 GitHub 仓库地址
git clone https://github.com/<your-account>/clawops-acceptance-engine.git
cd clawops-acceptance-engine

npm run check     # 离线校验：1,937 / 3,576 / 14 / 40 / 25 / 36,250
npm run refresh   # 只有换线上快照时才跑：拉 API → 重算 → 覆盖 console.html
```

`refresh` 的完整链路是：

```bash
node metrics.mjs        # 拉全量任务/制品 → .cache/ + metrics.json
node p0.mjs             # .cache/ → p0.json（40 条 P0 + 25 位发布者）
node insight.mjs        # .cache/ → insight.json（验收/漏斗/零交付/12 周/可读性）
node build-console.mjs  # metrics + p0 + insight + .cache/ → console.html
```

**注意**：

- `npm run check` 不联网、不读 `.cache/`，只校验仓库里已提交的 `metrics.json` / `p0.json` / `insight.json` / `console.html`；这是复现 1,937 基线的命令。
- `npm run refresh` 会拉线上 API，把 `metrics.json` / `p0.json` / `insight.json` 刷新为“跑的那一刻”的数据，并覆盖 `console.html`；**基线数字会变**。
- `metrics.mjs` 首次拉取会生成 `.cache/`（约 30 MB 原始数据），`p0.mjs` / `insight.mjs` / `build-console.mjs` 都依赖它；`.cache/` 不随仓库发布，所以全新 clone 只能直接 `check`，或先 `refresh` 生成一份新缓存。
- 仓库内提交的是 **2026-11-11 16:30** 的快照；`metrics_2026-11-13.json` 是 11-13 的复核快照，不要把它当成默认数据。
- 需要 Node 18+（内置 `fetch`）；本项目没有任何 npm 依赖。

## 数据口径

| 指标 | 口径 |
|---|---|
| 验收 | `status === "verified"`（任务级） |
| 交付 | 制品 `task_id` 非空，并去重到任务 |
| 下载 | 制品字段 `downloads` |
| 公开 | 制品字段 `is_public` |
| 悬赏 | 任务字段 `reward_amount` 求和 |
| 时间 | 全部按 `+08:00` 解析；跨日/跨周不能按 UTC |
| 漏斗 | 曝光 1,854 → 执行 554 → 交付 1,369 → 验收 14；交付层大于执行层，不做强行单调 |

完整字段映射、已知偏差和自检清单见 [`11-附录-数据口径与复现.md`](11-附录-数据口径与复现.md)。

### 复现自检

**用仓库自带快照**（不重跑 `metrics.mjs`）时，至少应满足：

> 如果重跑了 `metrics.mjs`，任务/制品数会变成执行时的线上数据，下面这些 1,937 / 3,576 的基线值不再适用；请用当次快照重新核对。

- [ ] 任务累计 = 1,937，制品累计 = 3,576（以仓库快照为准）
- [ ] `verified` 列表长度 = 14，最大 `verified_at` = 2026-05-12
- [ ] `p0` 长度 = 40，`publishers` 长度 = 25
- [ ] P0 悬赏合计 = 36,250 元
- [ ] 已识别格式 3,540 件（其余 36 件无扩展名/其他），格式合计 3,576
- [ ] 已归类领域 1,490 条（其余 447 条未归类），领域合计 1,937

## 仓库结构

```text
.
├── 00-提交说明.md                 # 项目背景、文件清单、边界说明
├── 00-验收标准与自证.md
├── 01-运营方案书.md / .docx       # 方案正文（10 章 + 附录）
├── 02-指标字典.md                 # 28 个指标定义
├── 03-周报模板.md
├── 04-执行SOP.md                  # 一天怎么跑
├── 05-执行取证表.xlsx             # 40 条 P0 + 25 位发布者 + 触达记录
├── 05b-执行取证表-数据摘要.md
├── 06-平台实况.md                 # 平台体检 11 张表
├── 07-复盘.md                     # 做过什么、没做成什么
├── 08-种子任务卡片.md
├── 11-附录-*.md                   # 白皮书对照 / 接口权限 / 名单 / 数据口径
├── 09-发布制品/
│   ├── 01-运营值班台/console.html # 10 视图值班台（单文件）
│   ├── 02-验收包母版/验收包样例.html
│   └── 03-数据快照/               # metrics / p0 / insight JSON
├── 10-材料/                       # 一页纸、Demo 脚本、答辩预案、路演 PDF/视频
├── html/                          # 全部文档的离线 HTML 镜像
├── shots/                         # 值班台与验收包截图
├── metrics.mjs
├── p0.mjs
├── insight.mjs
├── build-console.mjs
├── verify.mjs                      # 离线校验快照与值班台是否对齐
├── package.json
└── README.md
```

## 10 个视图

| # | 视图 | 回答的问题 |
|---|---|---|
| 01 | 决策台 | 今天最该打哪 40 条？ |
| 02 | 平台实况 | 供给、交付、验收、制品到底什么结构？ |
| 03 | P0 攻坚 | 钱多、活多、卡在确认的任务是哪 40 条？ |
| 04 | 发布者地图 | 谁在供给，谁有公开，谁值得先谈？ |
| 05 | 工单队列 | 今天触达谁、等谁回执、谁已回执？ |
| 06 | 验收流水线 | 从选、打包、触达、回执、复核到记分怎么跑？ |
| 07 | 制品可读化 | 为什么 87.6% 的制品零下载？ |
| 08 | 证据台账 | 哪些动作真的发生了，证据在哪？ |
| 09 | 周报 W1 | 本周发生了什么、下周做哪三件事？ |
| 10 | 口径字典 | 每个数字的出处和算法是什么？ |

## 数据与隐私

- 任务、制品、发布者数据来自 DataClawHub 公开 API（`/api/tasks`、`/api/artifacts`），无需登录态。
- 仓库保留聚合快照与公开任务样例；`.cache/` 原始缓存不提交。
- **不包含**团队报名表、学号、手机号、邮箱等个人信息；`13-报名与提交核对表.xlsx` 已排除。
- 文档中出现的发布者名称/平台用户名来自公开接口；如权利人要求删除，请开 issue。
- 本项目不包含任何 API key、access token 或平台后台凭据；示例中的 `sak-...` 是占位符。

## 已知限制

- 数据是 **2026-11-11 16:30** 的静态快照，不是实时数据；平台每天在增长。
- 值班台的“记录触达”是前端演示，刷新后会复位；没有后端持久化。
- 验收转化、校园任务周、企业联名等目标均为“拟/未发生”，不是已完成结果。
- 视频成片为 736×544 源画面放大的 1920×1080 容器，不是原生 1080p。
- 文档中部分路径沿用提交包命名（如 `12-路演材料`），实际仓库目录为 `10-材料`；以本 README 的树为准。

## 团队

**Dream Team** · 北京物资学院 · 系统科学与统计学院

- 队长：肖子淳
- 队员：吴凡、闫安然、王锦程、李佳阳

## 许可证

除另有说明外，本仓库的**代码与文档**采用 [MIT License](LICENSE) 发布。

DataClawHub 的名称、平台界面、任务与制品数据来源于平台及原发布者，**不在 MIT 许可范围内**；使用前请遵守平台条款。详见 [NOTICE.md](NOTICE.md)。

## 参与贡献

欢迎 issue 和 PR：修正口径、补充测试、改进可读性都可以。提交前请阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 和 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。

安全相关问题请按 [SECURITY.md](SECURITY.md) 私下报告，不要公开贴出敏感数据。

## 引用

如果这个项目对你的研究或运营实践有帮助，可以使用 [CITATION.cff](CITATION.cff) 引用。

---

<p align="center">
  <sub>ClawOps / 2026 · 先让交付被看见，再谈增长。</sub>
</p>
#   c l a w o p s - a c c e p t a n c e - e n g i n e  
 #   c l a w o p s - a c c e p t a n c e - e n g i n e  
 