#!/usr/bin/env node
/**
 * verify.mjs — 离线校验仓库内已提交的快照与值班台是否对齐。
 *
 * 用法：
 *   node verify.mjs
 *   npm run check
 *
 * 它不联网、不读 .cache/，只检查：
 *   - metrics.json / p0.json / insight.json 的关键数字
 *   - console.html 内嵌 DATA 的数量是否与 JSON 一致
 *
 * 退出码：0 = 全部通过；1 = 有差异。
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SNAP = join(HERE, "09-发布制品", "03-数据快照");
const HTML = join(HERE, "09-发布制品", "01-运营值班台", "console.html");

const failures = [];
const checks = [];

function eq(name, actual, expected) {
  checks.push(name);
  if (actual !== expected) failures.push(`${name}: 实际 ${actual}，期望 ${expected}`);
}

function ok(name, condition, detail = "") {
  checks.push(name);
  if (!condition) failures.push(`${name}${detail ? `: ${detail}` : ""}`);
}

const metrics = JSON.parse(readFileSync(join(SNAP, "metrics.json"), "utf8"));
const p0 = JSON.parse(readFileSync(join(SNAP, "p0.json"), "utf8"));
const insight = JSON.parse(readFileSync(join(SNAP, "insight.json"), "utf8"));
const html = readFileSync(HTML, "utf8");

const match = html.match(/const DATA = (\{[\s\S]*?\});/);
ok("console 内嵌 DATA 可解析", Boolean(match), "未找到 const DATA = {...};");
const data = match ? JSON.parse(match[1]) : null;

const sum = (obj) =>
  Array.isArray(obj)
    ? obj.reduce((a, [, v]) => a + Number(v || 0), 0)
    : Object.values(obj || {}).reduce((a, b) => a + Number(b || 0), 0);
const rewardSum = (p0.p0 || []).reduce((a, x) => a + Number(x.reward || 0), 0);

const isBaseline = metrics.snapshotAt === "2026-11-11 16:30 +08:00";

if (isBaseline) {
  eq("metrics.snapshotAt", metrics.snapshotAt, "2026-11-11 16:30 +08:00");
  eq("tasks.total", metrics.tasks.total, 1937);
  eq("tasks.pending", metrics.tasks.pending, 1922);
  eq("tasks.verified", metrics.tasks.verified, 14);
  eq("tasks.withDeliverable", metrics.tasks.withDeliverable, 1369);
  eq("artifacts.total", metrics.artifacts.total, 3576);
  eq("artifacts.publicCount", metrics.artifacts.publicCount, 700);
  eq("artifacts.zeroDownloads", metrics.artifacts.zeroDownloads, 3132);
  eq("rates.verifyRate", metrics.rates.verifyRate, 0.72);
  // 平台数据里存在无扩展名制品与未填领域的任务；
  // 这里校验“已识别”的合计，余额分别由 3,576 / 1,937 减去得到。
  eq("已识别格式求和", sum(metrics.artifacts.formats), 3540);
  eq("已归类领域求和", sum(metrics.tasks.domains), 1490);
  eq("insight.verified 条数", (insight.verified || []).length, 14);
  eq("insight.trend 周数", (insight.trend || []).length, 12);
} else {
  // 换过快照后只校验结构/一致性，不把 1,937 当成永远的真值。
  ok("tasks.total > 0", metrics.tasks.total > 0);
  ok("artifacts.total > 0", metrics.artifacts.total > 0);
  ok("已识别格式不超过 total", sum(metrics.artifacts.formats) <= metrics.artifacts.total);
  ok("已归类领域不超过 total", sum(metrics.tasks.domains) <= metrics.tasks.total);
  eq("insight.verified 条数 = tasks.verified", (insight.verified || []).length, metrics.tasks.verified);
  eq("insight.trend 周数", (insight.trend || []).length, 12);
}

eq("p0 条数", (p0.p0 || []).length, 40);
eq("publishers 条数", (p0.publishers || []).length, 25);
if (isBaseline) eq("P0 悬赏合计", rewardSum, 36250);
else ok("P0 悬赏合计 > 0", rewardSum > 0);

ok("DATA.m.tasks.total 与 metrics 一致", data && data.m.tasks.total === metrics.tasks.total);
ok("DATA.m.artifacts.total 与 metrics 一致", data && data.m.artifacts.total === metrics.artifacts.total);
ok("DATA.m.tasks.verified 与 metrics 一致", data && data.m.tasks.verified === metrics.tasks.verified);
ok("DATA.p0 与 p0.json 一致", data && data.p0.length === p0.p0.length);

console.log(`[check] ${checks.length} 项，${failures.length} 项失败`);
if (failures.length) {
  for (const f of failures) console.error(`[FAIL] ${f}`);
  process.exit(1);
}
console.log("[OK] 快照、P0、洞察与值班台数字一致（1,937 任务 / 3,576 制品 / 14 验收 / 40 条 P0）");
