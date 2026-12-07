// ギャラリーの公開物（dist/）を作る。検証（validate.mts）を通ったあとに走らせる。
//
// dist/index.json      … 一覧。Graphium が Pages のビルドで写して読む約束の形（下の INDEX_FORMAT）
// dist/types/<id>.json … 型そのもの（中身は types/ のファイルと同じ）
// dist/index.html ほか … ギャラリーのページ（site/ をそのまま置く）

import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

/** 一覧の形式。項目を足すのは自由、消す・意味を変えるときは formatVersion を上げる */
const INDEX_FORMAT = "graphium-gallery-index";
const INDEX_FORMAT_VERSION = 1;
/** 図の型を読めるようになった Graphium の版（formatVersion 1 の型と error スロット） */
const MIN_APP_VERSION = "0.184.0";

const root = resolve(import.meta.dirname, "..");
const dist = join(root, "dist");
const fields = JSON.parse(readFileSync(join(root, "fields.json"), "utf8"));

rmSync(dist, { recursive: true, force: true });
mkdirSync(join(dist, "types"), { recursive: true });

const types = [];
// 並びは fields.json の順（汎用 → 分野）。fields.json に無いフォルダは検証で落ちるので、ここでは考えない
const fieldOrder = Object.keys(fields);
const folders = readdirSync(join(root, "types")).sort((a, b) => fieldOrder.indexOf(a) - fieldOrder.indexOf(b));
for (const field of folders) {
  const dir = join(root, "types", field);
  if (!statSync(dir).isDirectory()) continue;
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
    const text = readFileSync(join(dir, file), "utf8");
    const t = JSON.parse(text);
    writeFileSync(join(dist, "types", `${t.id}.json`), text);
    types.push({
      id: t.id,
      version: t.version,
      formatVersion: t.formatVersion,
      minAppVersion: minAppVersionOf(t),
      field,
      name: t.name,
      description: t.description ?? null,
      path: `types/${t.id}.json`,
      // 見本の図は render-previews.mts が Graphium の描画で作る（見本のデータは samples/<id>.csv）
      preview: `previews/${t.id}.svg`,
      features: featuresOf(t),
    });
  }
}

writeFileSync(
  join(dist, "index.json"),
  JSON.stringify(
    { format: INDEX_FORMAT, formatVersion: INDEX_FORMAT_VERSION, generatedAt: new Date().toISOString(), fields, types },
    null,
    2,
  ) + "\n",
);
cpSync(join(root, "site"), dist, { recursive: true });
console.log(`built dist/ with ${types.length} type(s)`);

/** 棒の幅「線」（細い縦線）を使っているか */
function usesLineBars(t) {
  return [t.seriesStyle ?? {}, ...(t.perSeries ?? [])].some((s) => s.barWidth === "line");
}

/** その型を読める Graphium の版。枠の分割（panels）は v0.186.0、積み上げと系列ごとの上書き（perSeries）は v0.187.0、棒の幅「線」は v0.189.0、箱ひげ図は v0.197.0、グループの列の手がかり（group スロット）は v0.198.2 から */
function minAppVersionOf(t) {
  if ((t.slots ?? []).some((slot) => slot.role === "group")) return "0.198.2";
  if (t.config?.chartType === "box") return "0.197.0";
  if (usesLineBars(t)) return "0.189.0";
  if (t.perSeries || t.seriesStyle?.stacked) return "0.187.0";
  return t.config?.panels ? "0.186.0" : MIN_APP_VERSION;
}

/** ページの札に出す、型が使っている表現（値の意味は site/app.js の FEATURE_LABELS） */
function featuresOf(t) {
  const c = t.config ?? {};
  const s = t.seriesStyle ?? {};
  const out = [];
  if (c.chartType) out.push(`chart:${c.chartType}`);
  if (c.xAxisDetail?.inverse || c.yAxisDetail?.inverse) out.push("reversed-axis");
  if (c.xAxisDetail?.log || c.yAxisDetail?.log) out.push("log-axis");
  if (c.equalAspect) out.push("equal-aspect");
  if (c.stack?.enabled) out.push("offset");
  if (c.panels && (c.panels.rows ?? 1) * (c.panels.cols ?? 1) > 1) out.push("panels");
  if (s.connect === "data") out.push("row-order");
  if (s.step) out.push("step");
  if (s.area) out.push("area");
  if ((t.slots ?? []).some((slot) => slot.role === "error")) out.push("error-bars");
  if (s.stacked) out.push("stacked");
  const per = t.perSeries ?? [];
  if (per.some((p) => p.axis === "right")) out.push("two-y-axes");
  if (per.some((p) => p.type && p.type !== (s.type ?? c.chartType))) out.push("mixed-kinds");
  if (usesLineBars(t)) out.push("thin-lines");
  if ((c.marks ?? []).length > 0) out.push("marks");
  if ((t.slots ?? []).some((slot) => slot.role === "group")) out.push("grouped");
  return out;
}
