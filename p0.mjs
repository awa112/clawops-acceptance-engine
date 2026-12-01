#!/usr/bin/env node
/**
 * p0.mjs —— 在"已经交付、但没人验收"的任务里，挑出 40 条 P0（先做哪 40 条）+ 25 位发布者
 *
 * 用法（在本目录执行，先跑 metrics.mjs 生成 .cache/）：
 *   node p0.mjs
 *   node p0.mjs --offline
 *
 * 选规则（可按需调 THRESHOLDS）：
 *   P0 = 状态 pending 且至少 1 件交付物 且 悬赏 ≥ 800 元；
 *        按 "悬赏 × 交付件数" 降序取 40 条（钱多、活多、卡在确认这一步）
 *   发布者 = 有交付物的发布者，按悬赏总额降序取 25 位
 * 输出：09-待发布制品/03-数据快照/p0.json
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const CACHE = join(HERE, ".cache");
const OUT = join(HERE, "09-待发布制品", "03-数据快照", "p0.json");

const MIN_REWARD = 800;   // P0 悬赏门槛（元）
const TOP_N = 40;         // P0 条数
const PUB_N = 25;         // 发布者数

const parseCN = (s) => new Date(`${String(s).slice(0, 19)}+08:00`);
const daysBetween = (a, b) => Math.floor((b - a) / 86400000);
const cnNow = () => {
  const t = new Date(Date.now() + 8 * 3600 * 1000);
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate(), t.getUTCHours(), t.getUTCMinutes()));
};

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
  const now = cnNow();
  console.log(`缓存：任务 ${tasks.length} 条 / 制品 ${artifacts.length} 件`);

  // 制品按任务聚合
  const perTask = new Map();
  for (const a of artifacts) {
    if (!a.task_id) continue;
    const cur = perTask.get(a.task_id) || { count: 0, pub: 0, newest: null, size: 0 };
    cur.count++;
    if (a.is_public) cur.pub++;
    cur.size += Number(a.file_size || 0);
    const t = a.created_at || a.published_at;
    if (t && (!cur.newest || String(t) > String(cur.newest))) cur.newest = t;
    perTask.set(a.task_id, cur);
  }

  // P0：pending + 有交付 + 悬赏达标，按 悬赏×件数 降序
  const cand = [];
  for (const t of tasks) {
    if (t.status !== "pending") continue;
    const agg = perTask.get(t.task_id);
    if (!agg || agg.count < 1) continue;
    const reward = Number(t.reward_amount || 0);
    if (reward < MIN_REWARD) continue;
    const latestAge = agg.newest ? daysBetween(parseCN(agg.newest), now) : null;
    cand.push({
      task_id: t.task_id,
      title: t.title,
      publisher: t.username || `user_${t.user_id}`,
      reward,
      type: t.task_type ?? null,
      domain: t.task_domain ?? null,
      artifactCount: agg.count,
      publicCount: agg.pub,
      latestAge,
      createdAt: t.created_at,
      _score: reward * agg.count,
    });
  }
  cand.sort((a, b) => b._score - a._score || b.artifactCount - a.artifactCount);
  const p0 = cand.slice(0, TOP_N).map(({ _score, ...rest }) => rest);
  const sumReward = p0.reduce((s, r) => s + r.reward, 0);

  // 发布者：有交付物的，按悬赏总额降序
  const byPub = new Map();
  for (const t of tasks) {
    const name = t.username || `user_${t.user_id}`;
    let rec = byPub.get(name);
    if (!rec) {
      rec = { publisher: name, userId: t.user_id, tasks: 0, withArtifacts: 0, artifacts: 0, reward: 0, publicArtifacts: 0, _oldest: null };
      byPub.set(name, rec);
    }
    rec.tasks++;
    rec.reward += Number(t.reward_amount || 0);
    const agg = perTask.get(t.task_id);
    if (agg) {
      rec.withArtifacts++;
      rec.artifacts += agg.count;
      rec.publicArtifacts += agg.pub;
      if (agg.newest && (!rec._oldest || String(agg.newest) < String(rec._oldest))) rec._oldest = agg.newest;
    }
  }
  const publishers = [...byPub.values()]
    .filter((r) => r.artifacts > 0)
    .sort((a, b) => b.reward - a.reward || b.artifacts - a.artifacts)
    .slice(0, PUB_N)
    .map((r) => ({
      publisher: r.publisher,
      userId: r.userId,
      tasks: r.tasks,
      withArtifacts: r.withArtifacts,
      artifacts: r.artifacts,
      reward: r.reward,
      publicArtifacts: r.publicArtifacts,
      oldestArtifactDays: r._oldest ? daysBetween(parseCN(r._oldest), now) : null,
    }));

  // 零交付：pending 且一件制品都没有
  const zeroByDomain = {};
  let zeroCount = 0;
  for (const t of tasks) {
    if (t.status === "pending" && !perTask.has(t.task_id)) {
      zeroCount++;
      const d = t.task_domain || "未标注";
      zeroByDomain[d] = (zeroByDomain[d] || 0) + 1;
    }
  }
  const zeroDelivery = {
    count: zeroCount,
    byDomain: Object.entries(zeroByDomain).sort((a, b) => b[1] - a[1]).slice(0, 8),
  };

  // 赛事队伍数：来自平台 teams 口径（与任务数据无关），快照期为 120 支；
  // 如有更新可用 --teams <n> 覆盖，避免把"任务数 ≥3 的发布者"误当成队伍数。
  const argTeams = process.argv.indexOf("--teams");
  const teams = argTeams > -1 && process.argv[argTeams + 1] ? Number(process.argv[argTeams + 1]) : 120;

  const out = { p0, publishers, zeroDelivery, teams };
  writeFileSync(OUT, JSON.stringify(out, null, 2) + "\n");

  console.log(`P0：${p0.length} 条（悬赏合计 ${sumReward} 元，件数 ${p0.reduce((s, r) => s + r.artifactCount, 0)}）`);
  console.log(`发布者：${publishers.length} 位（悬赏合计 ${publishers.reduce((s, r) => s + r.reward, 0)} 元）`);
  console.log(`零交付：${zeroCount} 条；赛事队伍：${teams} 支`);
  console.log("前 3 条 P0：", p0.slice(0, 3).map((r) => `${r.reward}元×${r.artifactCount}件 ${String(r.title).slice(0, 18)}`).join(" | "));
  console.log(`\n[OK] 已写入 ${OUT}`);
}

main();
