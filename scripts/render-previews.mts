// 型ごとの見本の図（SVG）を、Graphium 自身の描画コードで作る。
//
// 使い方: tsx scripts/render-previews.mts <Graphium のリポジトリ（依存を入れたもの）>
// 出力: dist/previews/<id>.svg（build.mjs のあとに走らせる）
//
// 利用者がアプリでするのと同じ順にする: 見本の表（samples/<id>.csv）の最初の 2 列で
// 系列を 1 本作る → 型を当てる（列名の手がかりで X・Y・誤差の列が決まる）→ 描く。
// 描き方をギャラリー側で真似しないので、見本の図はアプリの図と同じになる。

import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const graphiumDir = process.argv[2];
if (!graphiumDir) {
  console.error("usage: tsx scripts/render-previews.mts <path to Graphium checkout with dependencies>");
  process.exit(2);
}
const g = (p: string) => import(pathToFileURL(resolve(graphiumDir, p)).href);
const { applyChartType, parseChartType } = await g("src/blocks/chart/chart-type.ts");
const { DEFAULT_CHART_CONFIG } = await g("src/blocks/chart/chart-config.ts");
const { buildChartData } = await g("src/blocks/chart/chart-data.ts");
const { buildChart } = await g("src/blocks/chart/view.tsx");
const { loadECharts } = await g("src/blocks/chart/echarts-loader.ts");

const root = resolve(import.meta.dirname, "..");
const out = join(root, "dist", "previews");
mkdirSync(out, { recursive: true });

/** 列名の比べ方（Graphium の手がかりの照合と同じく、大文字小文字・空白・記号を無視する） */
function norm(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

/** 見本の図の大きさ（カードの幅に合わせる。高さは Graphium が縦横比から決める） */
const WIDTH = 560;

const echarts = await loadECharts();
// サーバー側の ECharts は文字の幅を測れず、短く見積もる（凡例や目盛りの文字が重なる）。
// ブラウザの描画に近い幅を、文字の種類ごとの目安で返す
echarts.setPlatformAPI({
  measureText(text: string, font?: string) {
    const size = Number(/(\d+(?:\.\d+)?)px/.exec(font ?? "")?.[1] ?? 12);
    let w = 0;
    for (const ch of text) {
      if (/[　-鿿＀-￯]/.test(ch)) w += 1.0;
      else if (ch === " ") w += 0.3;
      else if (/[A-Z0-9]/.test(ch)) w += 0.64;
      else if (/[a-z]/.test(ch)) w += 0.55;
      else w += 0.45;
    }
    return { width: w * size };
  },
});
let count = 0;
const missing: string[] = [];

for (const field of readdirSync(join(root, "types"))) {
  const dir = join(root, "types", field);
  if (!statSync(dir).isDirectory()) continue;
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    const type = parseChartType(JSON.parse(readFileSync(join(dir, file), "utf8")));
    if (!type) throw new Error(`types/${field}/${file}: Graphium cannot read this type`);
    let csv: string;
    try {
      csv = readFileSync(join(root, "samples", `${type.id}.csv`), "utf8");
    } catch {
      missing.push(type.id);
      continue;
    }
    const lines = csv.trim().split(/\r?\n/);
    const headers = lines[0].split(",");
    const table = { headers, rows: lines.slice(1).map((l) => l.split(",")) };

    // 1 列目が X、残りの列はそれぞれ系列にする（誤差の列の手がかりに合う列は、系列にせず型に割り当てさせる）。
    // 複数の系列を重ねる・段に積む型の見本も、利用者が系列を足した図と同じになる
    const errorHints = (type.slots ?? [])
      .filter((s: any) => s.role === "error")
      .flatMap((s: any) => s.match.map(norm));
    // グループの列の手がかり（箱ひげ図）に合う列も、系列にしない。型がグループとして割り当てる
    const groupHints = (type.slots ?? [])
      .filter((s: any) => s.role === "group")
      .flatMap((s: any) => s.match.map(norm));
    const isHint = (h: string) => [...errorHints, ...groupHints].some((m: string) => m && norm(h).includes(m));
    const yColumns = headers.filter((h, i) => (i > 0 || groupHints.length > 0) && !isHint(h));
    const start = {
      ...DEFAULT_CHART_CONFIG,
      series: yColumns.map((y) => ({ sourceBlockId: "sample", xColumn: headers[0], yColumn: y, label: y })),
    };
    const config = applyChartType(start, type, new Map([["sample", headers]]), "en");
    const specs = config.series.map((s: any) => ({
      table,
      xColumn: s.xColumn,
      yColumn: s.yColumn,
      ...(s.errorColumn ? { errorColumn: s.errorColumn } : {}),
      ...(s.connect === "data" && (s.type ?? config.chartType) === "line" ? { connect: "data" } : {}),
      ...(config.chartType === "box" ? { ...(s.groupColumn ? { groupColumn: s.groupColumn } : {}), label: s.label ?? s.yColumn } : {}),
    }));
    const result = buildChartData({
      chartType: config.chartType,
      series: specs,
      ...(config.xAxisKind !== "auto" ? { xAxisKind: config.xAxisKind } : {}),
    });
    if (result.kind !== "ok") throw new Error(`${type.id}: sample data could not be drawn (${result.kind})`);

    const figure = buildChart(result, config, [{ id: "sample", label: "Sample", kind: "table" }], { width: WIDTH });
    const chart = echarts.init(null as never, null as never, { renderer: "svg", ssr: true, width: WIDTH, height: figure.height });
    chart.setOption(figure.option);
    writeFileSync(join(out, `${type.id}.svg`), chart.renderToSVGString());
    chart.dispose();
    count += 1;
  }
}

if (missing.length > 0) {
  console.error(`✗ no sample data for: ${missing.join(", ")} (add samples/<id>.csv)`);
  process.exit(1);
}
console.log(`rendered ${count} preview(s)`);
