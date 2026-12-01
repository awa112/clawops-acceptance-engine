#!/usr/bin/env node
/**
 * build-console.mjs —— 把最新数据灌进运营值班台（console.html）
 *
 * 用法（在本目录执行，先跑 metrics.mjs / p0.mjs / insight.mjs）：
 *   node build-console.mjs
 *
 * 做三件事：
 *   1. 读 09-待发布制品/03-数据快照/ 下的 metrics.json / p0.json / insight.json
 *   2. 用 .cache/ 的原始任务与制品，重算"按月""格式""体积""集中度"等派生块
 *   3. 替换 console.html 里 `const DATA = {...}` 这一行，其他 HTML/CSS/JS 不动
 * 首次运行会把原文件备份为 console.html.bak（之后再跑不再覆盖备份）。
 */
import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SNAP = join(HERE, "09-待发布制品", "03-数据快照");
const CACHE = join(HERE, ".cache");
const HTML = join(HERE, "09-待发布制品", "01-运营值班台", "console.html");
const BAK = `${HTML}.bak`;

const TZ = 8 * 3600 * 1000;
const parseCN = (s) => new Date(`${String(s).slice(0, 19)}+08:00`);
const ymd = (d) => new Date(d.getTime() + TZ).toISOString().slice(0, 10);
const topN = (map, n, keyName = "name") =>
  [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => ({ [keyName]: k, count: v }));

function readJson(p, hint) {
  if (!existsSync(p)) {
    console.error(`[FAIL] 缺少 ${p}\n       ${hint}`);
    process.exit(1);
  }
  return JSON.parse(readFileSync(p, "utf8"));
}

function main() {
  const metrics = readJson(join(SNAP, "metrics.json"), "先运行：node metrics.mjs");
  const p0 = readJson(join(SNAP, "p0.json"), "先运行：node p0.mjs");
  const insight = readJson(join(SNAP, "insight.json"), "先运行：node insight.mjs");
  const tasks = readJson(join(CACHE, "tasks.json"), "先运行：node metrics.mjs（在线一次，生成 .cache）");
  const artifacts = readJson(join(CACHE, "artifacts.json"), "先运行：node metrics.mjs（在线一次，生成 .cache）");

  const artByTask = new Map();
  for (const a of artifacts) {
    if (!a.task_id) continue;
    const cur = artByTask.get(a.task_id) || { count: 0 };
    cur.count++;
    artByTask.set(a.task_id, cur);
  }
  const taskById = new Map(tasks.map((t) => [t.task_id, t]));

  // zip 制品数
  const zipCount = artifacts.filter((a) => ["zip", "rar", "7z", "tar", "gz"].includes(String(a.file_format || "").toLowerCase())).length;

  // 领域 / 类型 / 悬赏档
  const domainMap = new Map();
  const typeMap = new Map();
  const bucketMap = new Map([["<50", 0], ["50-99", 0], ["100-299", 0], ["300-999", 0], [">=1000", 0]]);
  for (const t of tasks) {
    const d = t.task_domain ?? "未标注";
    domainMap.set(d, (domainMap.get(d) || 0) + 1);
    const ty = t.task_type ?? "未标注";
    typeMap.set(ty, (typeMap.get(ty) || 0) + 1);
    const r = Number(t.reward_amount || 0);
    const k = r < 50 ? "<50" : r < 100 ? "50-99" : r < 300 ? "100-299" : r < 1000 ? "300-999" : ">=1000";
    bucketMap.set(k, bucketMap.get(k) + 1);
  }

  // 格式：数量 / 公开 / 下载 / 体积
  const fmtMap = new Map();
  const qualityMap = new Map();
  for (const a of artifacts) {
    const ext = String(a.file_format || "unknown").toLowerCase();
    const cur = fmtMap.get(ext) || { ext, count: 0, public: 0, downloads: 0, bytes: 0 };
    cur.count++;
    if (a.is_public) cur.public++;
    cur.downloads += Number(a.downloads || 0);
    cur.bytes += Number(a.file_size || 0);
    fmtMap.set(ext, cur);
    const tier = String(a.quality_tier ?? "未标注");
    qualityMap.set(tier, (qualityMap.get(tier) || 0) + 1);
  }
  const fmt = [...fmtMap.values()].sort((a, b) => b.count - a.count).slice(0, 8);

  // 按月
  const monthlyMap = new Map();
  const bump = (ym, key) => {
    const cur = monthlyMap.get(ym) || { ym, tasks: 0, artifacts: 0 };
    cur[key]++;
    monthlyMap.set(ym, cur);
  };
  for (const t of tasks) if (t.created_at) bump(String(t.created_at).slice(0, 7), "tasks");
  for (const a of artifacts) {
    const ts = a.created_at || a.published_at;
    if (ts) bump(String(ts).slice(0, 7), "artifacts");
  }
  const monthly = [...monthlyMap.values()].sort((a, b) => a.ym.localeCompare(b.ym));

  // 重点任务：悬赏 × 交付件数
  const topTasks = tasks
    .map((t) => ({ t, n: artByTask.get(t.task_id)?.count || 0 }))
    .sort((a, b) => Number(b.t.reward_amount || 0) * Math.max(1, b.n) - Number(a.t.reward_amount || 0) * Math.max(1, a.n))
    .slice(0, 12)
    .map(({ t, n }) => ({
      title: t.title,
      publisher: t.username || `user_${t.user_id}`,
      reward: Number(t.reward_amount || 0),
      status: t.status,
      artifacts: n,
      created: t.created_at ? ymd(parseCN(t.created_at)) : null,
    }));

  // 大文件：体积前 8
  const bigFiles = [...artifacts]
    .sort((a, b) => Number(b.file_size || 0) - Number(a.file_size || 0))
    .slice(0, 8)
    .map((a) => {
      const t = taskById.get(a.task_id);
      return {
        title: a.title ?? a.name ?? a.public_id,
        username: a.username,
        fmt: String(a.file_format || "").toLowerCase(),
        mb: Number((Number(a.file_size || 0) / 1048576).toFixed(6)),
        downloads: Number(a.downloads || 0),
        public: !!a.is_public,
        taskTitle: t?.title ?? null,
        reward: Number(t?.reward_amount || 0),
      };
    });

  // 集中度：任务数前 10 的发布者
  const pubTasks = new Map();
  for (const t of tasks) {
    const k = t.username || `user_${t.user_id}`;
    pubTasks.set(k, (pubTasks.get(k) || 0) + 1);
  }
  const conc = topN(pubTasks, 10, "publisher");

  // 有验收记录的发布者数
  const verifiedPubs = new Set(tasks.filter((t) => t.status === "verified").map((t) => t.username || `user_${t.user_id}`)).size;

  const DATA = {
    m: metrics,
    p0: p0.p0,
    pubs: p0.publishers,
    trend: insight.trend,
    verified: insight.verified,
    zero: insight.zero,
    funnel: insight.funnel,
    zipCount,
    domains: topN(domainMap, 10),
    types: topN(typeMap, 12),
    buckets: [...bucketMap.entries()].map(([name, count]) => ({ name, count })),
    fmt,
    quality: [...qualityMap.entries()].sort((a, b) => b[1] - a[1]).map(([tier, count]) => ({ tier, count })),
    monthly,
    topTasks,
    bigFiles,
    conc,
    verifiedPubs,
  };

  const html = readFileSync(HTML, "utf8");
  const marker = "const DATA =";
  const mi = html.indexOf(marker);
  if (mi < 0) {
    console.error("[FAIL] console.html 里找不到 `const DATA =` 标记，可能不是同一版模板");
    process.exit(4);
  }
  let i = mi + marker.length;
  while (html[i] === " " || html[i] === "\t" || html[i] === "\r" || html[i] === "\n") i++;
  if (html[i] !== "{") {
    console.error("[FAIL] `const DATA =` 后面不是 JSON 对象");
    process.exit(4);
  }
  // 括号配对（跳过字符串内的引号与转义）
  let depth = 0;
  let inStr = false;
  let esc = false;
  let end = -1;
  for (let k = i; k < html.length; k++) {
    const ch = html[k];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        end = k + 1;
        break;
      }
    }
  }
  if (end < 0) {
    console.error("[FAIL] DATA 对象的括号没有闭合");
    process.exit(4);
  }

  if (!existsSync(BAK)) copyFileSync(HTML, BAK);
  const next = html.slice(0, i) + JSON.stringify(DATA) + html.slice(end);
  writeFileSync(HTML, next);

  console.log(`任务 ${tasks.length} 条 / 制品 ${artifacts.length} 件 / P0 ${DATA.p0.length} 条 / 发布者 ${DATA.pubs.length} 位`);
  console.log(`zip 制品 ${zipCount} 件；格式 ${fmt.length} 类；月 ${monthly.length} 个；大文件 ${bigFiles.length} 条`);
  console.log(`[OK] 已更新 ${HTML}（${(next.length / 1024).toFixed(1)} KB，原模板备份 ${BAK}）`);
}

main();
