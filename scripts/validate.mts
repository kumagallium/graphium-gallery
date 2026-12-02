// すべての型を、Graphium 本体と同じ検証に通す。
//
// 使い方: tsx scripts/validate.mts <Graphium のリポジトリの場所>
// 検証の正本は Graphium の src/blocks/chart/chart-type.ts（parseChartType）。
// ここで独自の規則を増やさず、本体が読めない型をギャラリーに載せないことだけを確かめる。
// 加えて、ギャラリーの決まり（ファイル名 = id・分野のフォルダ・id の重複なし）を見る。

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve, basename } from "node:path";
import { pathToFileURL } from "node:url";

const graphiumDir = process.argv[2];
if (!graphiumDir) {
  console.error("usage: tsx scripts/validate.mts <path to Graphium checkout>");
  process.exit(2);
}

const chartTypeModule = pathToFileURL(resolve(graphiumDir, "src/blocks/chart/chart-type.ts")).href;
const { parseChartType } = (await import(chartTypeModule)) as {
  parseChartType: (raw: unknown) => { id: string } | null;
};

const root = resolve(import.meta.dirname, "..");
const fields = JSON.parse(readFileSync(join(root, "fields.json"), "utf8")) as Record<string, unknown>;
const typesDir = join(root, "types");

const errors: string[] = [];
const seen = new Map<string, string>();
let count = 0;

for (const field of readdirSync(typesDir)) {
  const fieldDir = join(typesDir, field);
  if (!statSync(fieldDir).isDirectory()) continue;
  if (!(field in fields)) {
    errors.push(`types/${field}: unknown field (add it to fields.json first)`);
    continue;
  }
  for (const file of readdirSync(fieldDir)) {
    const rel = `types/${field}/${file}`;
    if (!file.endsWith(".json")) {
      errors.push(`${rel}: only .json files belong here`);
      continue;
    }
    count += 1;
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(join(fieldDir, file), "utf8"));
    } catch (e) {
      errors.push(`${rel}: not valid JSON (${(e as Error).message})`);
      continue;
    }
    const parsed = parseChartType(raw);
    if (!parsed) {
      errors.push(`${rel}: Graphium cannot read this type (parseChartType returned null)`);
      continue;
    }
    // 本体の検証は、型違いの値を黙って捨てる。捨てられた値があれば、作者の意図と違う図になるので落とす
    const dropped = droppedKeys(raw, parsed);
    if (dropped.length > 0) {
      errors.push(`${rel}: Graphium ignores ${dropped.join(", ")} (unknown key or invalid value)`);
    }
    const id = parsed.id;
    if (basename(file, ".json") !== id) errors.push(`${rel}: file name must be "${id}.json"`);
    const prev = seen.get(id);
    if (prev) errors.push(`${rel}: id "${id}" is already used by ${prev}`);
    else seen.set(id, rel);
  }
}

if (errors.length > 0) {
  console.error(`✗ ${errors.length} problem(s) in ${count} type(s):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(`✓ ${count} type(s) are readable by Graphium`);

/** 元の JSON にあって、検証後に消えたキーの道筋（例 config.xAxisDetail.foo） */
function droppedKeys(raw: unknown, parsed: unknown, path = ""): string[] {
  if (!isRecord(raw)) return [];
  if (!isRecord(parsed)) return path ? [path] : [];
  const out: string[] = [];
  for (const key of Object.keys(raw)) {
    const p = path ? `${path}.${key}` : key;
    if (!(key in parsed)) {
      out.push(p);
      continue;
    }
    if (isRecord(raw[key])) out.push(...droppedKeys(raw[key], parsed[key], p));
  }
  return out;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
