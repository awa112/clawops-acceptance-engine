#!/usr/bin/env node
/**
 * insight.mjs —— 把"为什么没人验收"讲清楚的六组切片
 *
 * 用法（在本目录执行，先跑 metrics.mjs 生成 .cache/）：
 *   node insight.mjs
 *
 * 输出：09-待发布制品/03-数据快照/insight.json
 *   verified     14 条已验收任务（含从创建到验收的天数）
 *   funnel       浏览 → 执行 → 提交 → 验收
 *   zero         12 条"零交付"任务（悬赏从高到低）
 *   trend        近 12 周任务/制品新增
 *   topPublishers 任务数前 10 的发布者
 *   readability  制品可读性（公开率、零下载、格式分布）
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const CACHE = join(HERE, ".cache");
const OUT = join(HERE, "09-待发布制品", "03-数据快照", "insight.json");
const SNAP = join(HERE, "09-待发布制品", "03-数据快照", "metrics.json");

const TZ = 8 * 3600 * 1000;
const parseCN = (s) => new Date(`${String(s).slice(0, 19)}+08:00`);
const ymd = (d) => {
  const t = new Date(d.getTime() + TZ);
  return t.toISOString().slice(0, 10);
};
const daysBetween = (a, b) => Math.max(0, Math.floor((b - a) / 86400000));

function load(kind) {
  const p = join(CACHE, `${kind}.json`);
  if (!existsSync(p)) {
    console.error(`[FAIL] 缺少缓存 ${p}\n       先运行：node metrics.mjs`);
    process.exit(1);
  }
  return JSON.parse(readFileSync(p, "utf8"));
}

function main() {
  const tasks = load("tasks");
  const artifacts = load("artifacts");
  const metrics = existsSync(SNAP) ? JSON.parse(readFileSync(SNAP, "utf8")) : null;
  const snapshotAt = metrics?.snapshotAt ? parseCN(metrics.snapshotAt) : new Date();

  const artByTask = new Map();
  for (const a of artifacts) {
    if (!a.task_id) continue;
    const cur = artByTask.get(a.task_id) || { count: 0, pub: 0 };
    cur.count++;
    if (a.is_public) cur.pub++;
    artByTask.set(a.task_id, cur);
  }

  // 1) 已验收：按悬赏从高到低（钱给得多的先看）
  const verified = tasks
    .filter((t) => t.status === "verified")
    .map((t) => {
      const created = parseCN(t.created_at);
      const verifiedAt = t.updated_at || t.created_at;
      return {
        title: t.title,
        publisher: t.username || `user_${t.user_id}`,
        reward: Number(t.reward_amount || 0),
        settled: Number(t.settled_amount || 0),
        artifacts: artByTask.get(t.task_id)?.count || 0,
        submission_count: Number(t.submission_count || 0),
        verified_at: String(verifiedAt).slice(0, 19),
        created_at: String(t.created_at).slice(0, 19),
        days: daysBetween(created, parseCN(verifiedAt)),
      };
    })
    .sort((a, b) => b.reward - a.reward || b.days - a.days);

  // 2) 漏斗：直接用 metrics.json 的 funnel + 平台互动量
  const sum = (f) => tasks.reduce((s, t) => s + Number(t[f] || 0), 0);
  const cnt = (f) => tasks.filter((t) => Number(t[f] || 0) > 0).length;
  const funnel = {
    tasks: tasks.length,
    viewed: cnt("views_count"),
    executed: cnt("execution_count"),
    submitted: cnt("submission_count"),
    verified: verified.length,
    totalViews: sum("views_count"),
    totalExec: sum("execution_count"),
    totalSub: sum("submission_count"),
    totalComments: sum("comments_count"),
    totalFav: sum("favorites_count"),
    totalShares: sum("shares_count"),
    withArt: artByTask.size,
    avgViews: Number((sum("views_count") / Math.max(1, tasks.length)).toFixed(2)),
  };

  // 3) 零交付：pending 且没有任何制品，悬赏高的先列
  const zero = tasks
    .filter((t) => t.status === "pending" && !artByTask.has(t.task_id))
    .sort((a, b) => Number(b.reward_amount || 0) - Number(a.reward_amount || 0))
    .slice(0, 12)
    .map((t) => ({
      title: t.title,
      publisher: t.username || `user_${t.user_id}`,
      reward: Number(t.reward_amount || 0),
      domain: t.task_domain ?? null,
      type: t.task_type ?? null,
      fmt: t.deliverable_format ?? t.task_type ?? "",
      created: ymd(parseCN(t.created_at)),
      descLen: String(t.description ?? t.title ?? "").length,
    }));

  // 4) 近 12 周：按创建时间分周（周一为起点），T-0 为快照所在周
  const weekStart = (d) => {
    const t = new Date(d.getTime() + TZ);
    const dow = (t.getUTCDay() + 6) % 7; // 周一=0
    return Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() - dow);
  };
  const anchor = weekStart(snapshotAt);
  const buckets = new Map();
  for (let i = 0; i < 12; i++) buckets.set(anchor - i * 7 * 86400000, { tasks: 0, artifacts: 0 });
  for (const t of tasks) {
    const w = weekStart(parseCN(t.created_at));
    if (buckets.has(w)) buckets.get(w).tasks++;
  }
  for (const a of artifacts) {
    const ts = a.created_at || a.published_at;
    if (!ts) continue;
    const w = weekStart(parseCN(ts));
    if (buckets.has(w)) buckets.get(w).artifacts++;
  }
  const trend = [...buckets.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([w, v], i, arr) => ({ week: `T-${arr.length - 1 - i}`, tasks: v.tasks, artifacts: v.artifacts }));

  // 5) 发布者：任务数前 10
  const byPub = new Map();
  for (const t of tasks) {
    const name = t.username || `user_${t.user_id}`;
    const rec = byPub.get(name) || { publisher: name, tasks: 0, verified: 0, reward: 0, settled: 0, artifacts: 0 };
    rec.tasks++;
    rec.reward += Number(t.reward_amount || 0);
    rec.settled += Number(t.settled_amount || 0);
    if (t.status === "verified") rec.verified++;
    rec.artifacts += artByTask.get(t.task_id)?.count || 0;
    byPub.set(name, rec);
  }
  const topPublishers = [...byPub.values()]
    .sort((a, b) => b.tasks - a.tasks || b.artifacts - a.artifacts)
    .slice(0, 10)
    .map((r) => ({ ...r, rate: Number(((r.verified / Math.max(1, r.tasks)) * 100).toFixed(1)) }));

  // 6) 可读性：公开率、零下载、格式分布
  const extMap = new Map();
  let pub = 0;
  let zeroDl = 0;
  let preview = 0;
  for (const a of artifacts) {
    const ext = String(a.file_format || "unknown").toLowerCase();
    extMap.set(ext, (extMap.get(ext) || 0) + 1);
    if (a.is_public) pub++;
    if (!Number(a.downloads || 0)) zeroDl++;
    if (a.has_video) preview++;
  }
  const readability = {
    total: artifacts.length,
    public: pub,
    zeroDownload: zeroDl,
    withPreview: preview,
    ext: [...extMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8),
  };

  const out = { verified, funnel, zero, trend, topPublishers, readability };
  writeFileSync(OUT, JSON.stringify(out, null, 2) + "\n");

  console.log(`已验收：${verified.length} 条（悬赏 ${verified.reduce((s, v) => s + v.reward, 0)} 元）`);
  console.log(`漏斗：浏览 ${funnel.viewed} → 执行 ${funnel.executed} → 提交 ${funnel.submitted} → 验收 ${funnel.verified}`);
  console.log(`零交付：${zero.length} 条示例（悬赏 ${zero[0]?.reward ?? 0} 元封顶）`);
  console.log(`近 12 周任务：${trend.map((t) => t.tasks).join(" ")}`);
  console.log(`可读性：公开 ${pub}/${artifacts.length}，零下载 ${zeroDl}`);
  console.log(`\n[OK] 已写入 ${OUT}`);
}

main();
