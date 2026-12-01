#!/usr/bin/env node
/**
 * metrics.mjs —— 全量拉取 DataClawHub 平台任务与制品，计算聚合指标 → metrics.json
 *
 * 用法（在本目录执行）：
 *   node metrics.mjs                 # 拉全量，写 09-待发布制品/03-数据快照/metrics.json
 *   node metrics.mjs --out x.json    # 指定输出
 *   node metrics.mjs --offline       # 不联网，改用 .cache/ 里的原始缓存重算
 *   node metrics.mjs --check         # 与包内快照对比，打印差异
 *
 * 口径（与 11-附录-数据口径与复现.md 一致）：
 *   - 验收：status === "verified"；交付：制品 task_id 去重到任务；下载：字段 downloads
 *   - 时间：接口返回的是北京时间（+08:00），解析时显式加时区，跨日/跨周统计才不会错
 *   - 分页：page_size 上限 100；循环到 items 为空或累计 ≥ total，两处都校验
 *
 * 只依赖 Node 18+ 内置 fetch，无第三方包。
 */
import { writeFileSync, readFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = "https://dataclawhub.com/api";
const HERE = dirname(fileURLToPath(import.meta.url));
const SNAP = join(HERE, "09-待发布制品", "03-数据快照", "metrics.json");
const CACHE_DIR = join(HERE, ".cache");

const argv = process.argv.slice(2);
const flag = (k) => argv.includes(k);
const opt = (k, d = null) => {
  const i = argv.indexOf(k);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : d;
};

const OUT = opt("--out", SNAP);
const OFFLINE = flag("--offline");
const CHECK = flag("--check");
const TZ_OFFSET = "+08:00";

// 北京时间（+08:00）下的日期工具
const parseCN = (s) => new Date(`${String(s).slice(0, 19)}${TZ_OFFSET}`);
const pad = (n) => String(n).padStart(2, "0");
function fmtCN(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())} +08:00`;
}
function cnNow() {
  // 用 UTC 毫秒 +8h 得到北京时间的各字段
  const t = new Date(Date.now() + 8 * 3600 * 1000);
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate(), t.getUTCHours(), t.getUTCMinutes()));
}
const daysBetween = (a, b) => Math.floor((b - a) / 86400000);

function bump(obj, key) {
  obj[key] = (obj[key] || 0) + 1;
}
const entriesDesc = (obj) => Object.entries(obj).sort((a, b) => b[1] - a[1]);
const pct = (num, den) => (den ? Number(((num / den) * 100).toFixed(2)) : 0);

// ------------------------------------------------------------------ 拉取
async function fetchAll(kind, pageSize = 100, maxPages = 60) {
  const all = [];
  let total = null;
  for (let page = 1; page <= maxPages; page++) {
    const url = `${BASE}/${kind}?page=${page}&page_size=${pageSize}`;
    let json = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await fetch(url, {
          headers: { "user-agent": "DataClawHub-ops-audit/1.0 (+node fetch)", accept: "application/json" },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        json = await res.json();
        break;
      } catch (err) {
        if (attempt === 3) throw new Error(`${kind} page ${page} 拉取失败：${err.message}`);
        await sleep(600 * attempt);
      }
    }
    const items = Array.isArray(json.items) ? json.items : [];
    if (total === null) total = Number(json.total ?? 0);
    all.push(...items);
    console.log(`  ${kind} page ${page}/${Math.max(1, Math.ceil(total / pageSize))} … 累计 ${all.length}/${total}`);
    if (items.length === 0 || all.length >= total) break;
    await sleep(120); // 轻微限速，避免被平台当成爬虫
  }
  if (total !== null && all.length < total) {
    console.warn(`  ! ${kind} 只拿到 ${all.length}/${total} 条（接口可能限流），继续按实际条数统计`);
  }
  return { items: all, total: all.length, declaredTotal: total };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------ 缓存
function cachePath(kind) {
  return join(CACHE_DIR, `${kind}.json`);
}
function loadCache(kind) {
  const p = cachePath(kind);
  if (!existsSync(p)) return null;
  return JSON.parse(readFileSync(p, "utf8"));
}
function saveCache(kind, data) {
  mkdirSync(CACHE_DIR, { recursive: true });
  writeFileSync(cachePath(kind), JSON.stringify(data));
}

// ------------------------------------------------------------------ 主计算
function computeMetrics(tasks, artifacts, snapshotAtISO) {
  const now = parseCN(snapshotAtISO);
  const T = {
    total: tasks.length, pending: 0, verified: 0, closed: 0,
    publishers: 0, rewardPool: 0, settled: 0,
    views: 0, exec: 0, submissions: 0, comments: 0, favorites: 0, shares: 0,
    withDeliverable: 0, withSubmissionFlag: 0, zeroDeliverable: 0,
    last7: 0, last30: 0, verifiedLast90: 0, newestVerified: null,
  };
  const pubTasks = {};
  const buckets = { "<50": 0, "50-99": 0, "100-299": 0, "300-999": 0, ">=1000": 0 };
  const domains = {};
  const types = {};
  const pubSet = new Set();
  const verifiedRows = [];

  for (const t of tasks) {
    const status = t.status || "";
    if (status === "pending") T.pending++;
    else if (status === "verified") T.verified++;
    else if (status === "closed") T.closed++;

    T.rewardPool += Number(t.reward_amount || 0);
    T.settled += Number(t.settled_amount || 0);
    T.views += Number(t.views_count || 0);
    T.exec += Number(t.execution_count || 0);
    T.submissions += Number(t.submission_count || 0);
    T.comments += Number(t.comments_count || 0);
    T.favorites += Number(t.favorites_count || 0);
    T.shares += Number(t.shares_count || 0);
    if (Number(t.submission_count || 0) > 0) T.withSubmissionFlag++;

    const name = t.username || `user_${t.user_id}`;
    pubSet.add(name);
    pubTasks[name] = (pubTasks[name] || 0) + 1;

    const r = Number(t.reward_amount || 0);
    if (r < 50) buckets["<50"]++;
    else if (r < 100) buckets["50-99"]++;
    else if (r < 300) buckets["100-299"]++;
    else if (r < 1000) buckets["300-999"]++;
    else buckets[">=1000"]++;

    bump(domains, t.task_domain || "未标注");
    bump(types, t.task_type || "未标注");

    if (t.created_at) {
      const age = daysBetween(parseCN(t.created_at), now);
      if (age <= 7) T.last7++;
      if (age <= 30) T.last30++;
    }
    if (status === "verified") {
      const vAt = t.updated_at || t.created_at;
      verifiedRows.push({ title: t.title, publisher: name, reward: r, settled: Number(t.settled_amount || 0), at: vAt });
      if (vAt && daysBetween(parseCN(vAt), now) <= 90) T.verifiedLast90++;
    }
  }

  T.publishers = pubSet.size;
  T.topPublishers = entriesDesc(pubTasks).slice(0, 8).map(([k, v]) => [k, v]);
  T.rewardBuckets = Object.entries(buckets);
  T.domains = entriesDesc(domains);
  T.types = entriesDesc(types);

  // 交付：制品 task_id 去重到任务
  const deliveredTaskIds = new Set(artifacts.map((a) => a.task_id).filter(Boolean));
  T.withDeliverable = deliveredTaskIds.size;
  const byId = new Map(tasks.map((t) => [t.task_id, t]));
  let zero = 0;
  for (const t of tasks) {
    if (t.status === "pending" && !deliveredTaskIds.has(t.task_id)) zero++;
  }
  T.zeroDeliverable = zero;

  verifiedRows.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  T.newestVerified = verifiedRows[0]?.at || null;

  const A = {
    total: artifacts.length, uploaders: 0, publicCount: 0, downloads: 0,
    zeroDownloads: 0, likes: 0, shares: 0, formats: [], qualityTiers: [],
    aiEvaluated: 0, withVideo: 0, linkedToTask: 0, totalSizeMB: 0,
  };
  const fmt = {};
  const qt = {};
  const uploaders = new Set();
  let sizeBytes = 0;
  for (const a of artifacts) {
    uploaders.add(a.username || `user_${a.user_id}`);
    if (a.is_public) A.publicCount++;
    A.downloads += Number(a.downloads || 0);
    if (!Number(a.downloads || 0)) A.zeroDownloads++;
    A.likes += Number(a.likes || 0);
    A.shares += Number(a.shares || 0);
    bump(fmt, a.file_format || "未知");
    bump(qt, a.quality_tier || "未评估");
    if (a.ai_evaluation) A.aiEvaluated++;
    if (a.has_video) A.withVideo++;
    if (a.task_id) A.linkedToTask++;
    sizeBytes += Number(a.file_size || 0);
  }
  A.uploaders = uploaders.size;
  A.formats = entriesDesc(fmt);
  A.qualityTiers = entriesDesc(qt);
  A.totalSizeMB = Math.round((sizeBytes / 1024 / 1024) * 10) / 10;

  // 漏斗：曝光 → 执行 → 交付 → 验收（交付层可能大于执行层，不做单调拉伸）
  const viewed = tasks.filter((t) => Number(t.views_count || 0) > 0).length;
  const executed = tasks.filter((t) => Number(t.execution_count || 0) > 0).length;
  const funnel = [
    ["任务曝光（有浏览量）", viewed],
    ["被执行/领取", executed],
    ["有交付物", T.withDeliverable],
    ["已验收", T.verified],
  ];

  const rates = {
    verifyRate: pct(T.verified, T.total),
    deliverRate: pct(T.withDeliverable, T.total),
    execRate: pct(executed, T.total),
    avgViews: Number((T.views / Math.max(1, T.total)).toFixed(2)),
    zeroDownloadRate: pct(A.zeroDownloads, A.total),
    publicRate: pct(A.publicCount, A.total),
    commentPerTask: Number((T.comments / Math.max(1, T.total)).toFixed(3)),
  };

  return { snapshotAt: fmtCN(now), tasks: T, artifacts: A, funnel, rates };
}

// ------------------------------------------------------------------ 主流程
async function main() {
  let tasks, artifacts;
  if (OFFLINE) {
    const c1 = loadCache("tasks"), c2 = loadCache("artifacts");
    if (!c1 || !c2) throw new Error("--offline 需要 .cache/tasks.json 与 .cache/artifacts.json，请先在线跑一次");
    tasks = c1; artifacts = c2;
    console.log(`[offline] 用缓存：tasks ${tasks.length} 条 / artifacts ${artifacts.length} 条`);
  } else {
    console.log("[1/3] 拉取任务列表 …");
    const t = await fetchAll("tasks");
    console.log("[2/3] 拉取制品列表 …");
    const a = await fetchAll("artifacts");
    tasks = t.items; artifacts = a.items;
    saveCache("tasks", tasks);
    saveCache("artifacts", artifacts);
  }

  console.log("[3/3] 计算聚合指标 …");
  const snapshotAtISO = OFFLINE ? (loadCache("meta")?.snapshotAt || new Date().toISOString()) : new Date().toISOString();
  const m = computeMetrics(tasks, artifacts, snapshotAtISO);

  // 便于核对：打印关键数与前 3 条样本
  console.log(`  任务 ${m.tasks.total} 条（pending ${m.tasks.pending} / verified ${m.tasks.verified} / closed ${m.tasks.closed}）`);
  console.log(`  制品 ${m.artifacts.total} 件（公开 ${m.artifacts.publicCount} / 零下载 ${m.artifacts.zeroDownloads}）`);
  console.log(`  交付率 ${m.rates.deliverRate}% / 验收率 ${m.rates.verifyRate}% / 最近验收 ${m.tasks.newestVerified}`);
  console.log("  样本（任务）：", tasks.slice(0, 3).map((t) => `${t.task_id.slice(0, 12)}… ${String(t.title).slice(0, 24)}`).join(" | "));
  console.log("  样本（制品）：", artifacts.slice(0, 3).map((a) => `${String(a.public_id).slice(0, 8)}… ${a.file_format}`).join(" | "));

  if (CHECK && existsSync(SNAP)) {
    const old = JSON.parse(readFileSync(SNAP, "utf8"));
    const rows = [
      ["任务总量", old.tasks.total, m.tasks.total],
      ["制品总量", old.artifacts.total, m.artifacts.total],
      ["已验收", old.tasks.verified, m.tasks.verified],
      ["有交付", old.tasks.withDeliverable, m.tasks.withDeliverable],
      ["悬赏池", old.tasks.rewardPool, m.tasks.rewardPool],
    ];
    console.log(`\n与包内快照（${old.snapshotAt}）对比：`);
    for (const [k, o, n] of rows) console.log(`  ${k.padEnd(6)} 快照 ${String(o).padStart(8)} → 现在 ${String(n).padStart(8)}  (${n - o >= 0 ? "+" : ""}${n - o})`);
    console.log("  说明：平台数据在持续增长，差异属于正常增量；口径一致即可。");
  }

  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(m, null, 2) + "\n");
  console.log(`\n[OK] 已写入 ${OUT}`);
  return m;
}

main().catch((e) => {
  console.error("[FAIL]", e.message);
  process.exit(1);
});
