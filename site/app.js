// ギャラリーのページ。index.json を読んで型のカードを並べる。
// 型の文字列は他人が書いたものなので、DOM へは必ず textContent で入れる（innerHTML を使わない）。

const TEXT = {
  en: {
    title: "Graphium Gallery",
    lead: "Chart figure types for Graphium. Each type is a small JSON of axis and appearance settings — no code, no data.",
    stats: "{types} figure types · {fields} fields · every preview drawn by Graphium itself",
    howto1: "Download the type's JSON below.",
    howto2: "In Graphium, open a chart's settings. In the Figure type row, choose More → Import from JSON.",
    howto3: "Pick the type and press Apply.",
    howtoNote: "Applying copies the settings into your chart. Your series, names and colors stay; the chart looks the same to people who don't have the type. Each card shows the Graphium version it needs.",
    needs: "Graphium {v}+",
    all: "All",
    download: "Download JSON",
    view: "View JSON",
    version: "v",
    empty: "No types yet.",
    failed: "Could not load the gallery.",
    footer: "Types are dedicated to the public domain (CC0 1.0).",
    lang: "日本語",
  },
  ja: {
    title: "Graphium ギャラリー",
    lead: "Graphium のチャートに当てる「図の型」を集めた場所です。型は、軸と見た目の設定だけの小さな JSON です。コードもデータも入っていません。",
    stats: "{types} の型 · {fields} の分野 · 見本の図はすべて Graphium 自身が描いたもの",
    howto1: "下の型の JSON をダウンロードします。",
    howto2: "Graphium でチャートの設定を開き、図の型の行の「その他」→「JSON から読み込む」を選びます。",
    howto3: "型を選んで「当てる」を押します。",
    howtoNote: "当てると、設定がチャートに写ります。系列・名前・色はそのままで、型を持っていない人にも同じ図に見えます。使える Graphium の版は、カードごとに書いてあります。",
    needs: "Graphium {v} 以降",
    all: "すべて",
    download: "JSON をダウンロード",
    view: "JSON を見る",
    version: "v",
    empty: "まだ型がありません。",
    failed: "ギャラリーを読み込めませんでした。",
    footer: "型はパブリックドメイン（CC0 1.0）で公開しています。",
    lang: "English",
  },
};

const FEATURE_LABELS = {
  en: {
    "chart:line": "Line", "chart:scatter": "Scatter", "chart:bar": "Bar", "chart:histogram": "Histogram", "chart:box": "Box plot",
    "reversed-axis": "Reversed axis", "log-axis": "Log axis", "equal-aspect": "Equal aspect",
    "row-order": "Row order", step: "Step", area: "Filled", "error-bars": "Error bars",
    offset: "Offset rows", panels: "Panels",
    stacked: "Stacked", "two-y-axes": "Two Y axes", "mixed-kinds": "Bars + line",
    "thin-lines": "Thin vertical lines", marks: "Reference lines", grouped: "Split by group",
  },
  ja: {
    "chart:line": "折れ線", "chart:scatter": "散布図", "chart:bar": "縦棒", "chart:histogram": "分布", "chart:box": "箱ひげ図",
    "reversed-axis": "逆向きの軸", "log-axis": "対数の軸", "equal-aspect": "縦横等倍",
    "row-order": "行の順につなぐ", step: "階段状", area: "塗り", "error-bars": "誤差棒",
    offset: "ずらして重ねる", panels: "枠の分割",
    stacked: "積み上げ", "two-y-axes": "左右の Y 軸", "mixed-kinds": "棒と線",
    "thin-lines": "細い縦線", marks: "目印の線", grouped: "グループで分ける",
  },
};

let lang = (localStorage.getItem("gallery-lang") || navigator.language || "en").startsWith("ja") ? "ja" : "en";
let index = null;
let field = "all";

function t(key) {
  return TEXT[lang][key] ?? TEXT.en[key] ?? key;
}

function pick(value) {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") return value[lang] ?? value.en ?? "";
  return "";
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderStatic() {
  document.documentElement.lang = lang;
  document.title = t("title");
  for (const node of document.querySelectorAll("[data-i18n]")) node.textContent = t(node.dataset.i18n);
  document.getElementById("lang").textContent = t("lang");
  renderStats();
}

/** 上の帯の「〇 の型 · 〇 の分野」 */
function renderStats() {
  const node = document.getElementById("stats");
  if (!index) {
    node.textContent = "";
    return;
  }
  const fields = new Set(index.types.map((x) => x.field)).size;
  node.textContent = t("stats").replace("{types}", String(index.types.length)).replace("{fields}", String(fields));
}

function renderFilters() {
  const nav = document.getElementById("filters");
  nav.replaceChildren();
  if (!index) return;
  const used = new Set(index.types.map((x) => x.field));
  const keys = ["all", ...Object.keys(index.fields).filter((k) => used.has(k))];
  for (const key of keys) {
    const b = el("button", "chip" + (key === field ? " on" : ""), key === "all" ? t("all") : pick(index.fields[key]));
    const n = key === "all" ? index.types.length : index.types.filter((x) => x.field === key).length;
    b.append(el("span", "count", String(n)));
    b.type = "button";
    b.setAttribute("aria-pressed", String(key === field));
    b.addEventListener("click", () => {
      field = key;
      renderFilters();
      renderCards();
    });
    nav.append(b);
  }
}

function renderCards() {
  const main = document.getElementById("cards");
  main.replaceChildren();
  if (!index) return;
  const list = index.types.filter((x) => field === "all" || x.field === field);
  if (list.length === 0) {
    main.append(el("p", "muted", t("empty")));
    return;
  }
  for (const type of list) {
    const card = el("article", "card");
    if (type.preview) {
      // 見本の図。Graphium の描画で作った SVG を画像として読む（img なので中のスクリプトは動かない）
      const figure = el("div", "preview");
      const img = document.createElement("img");
      img.src = type.preview;
      img.alt = pick(type.name);
      img.loading = "lazy";
      figure.append(img);
      card.append(figure);
    }
    const body = el("div", "body");
    card.append(body);
    const head = el("div", "card-head");
    head.append(el("h3", "", pick(type.name)), el("span", "field", pick(index.fields[type.field])));
    body.append(head);
    if (type.description) body.append(el("p", "desc", pick(type.description)));
    const feats = el("ul", "feats");
    for (const f of type.features ?? []) {
      const label = FEATURE_LABELS[lang][f];
      if (label) feats.append(el("li", "", label));
    }
    body.append(feats);
    const actions = el("div", "actions");
    const dl = el("a", "button primary", t("download"));
    dl.href = type.path;
    dl.download = `${type.id}.chart-type.json`;
    const view = el("a", "button", t("view"));
    view.href = type.path;
    // 型ごとに、読める Graphium の版を出す（枠の分割は新しい版から）
    actions.append(dl, view, el("span", "meta", t("needs").replace("{v}", type.minAppVersion ?? "0.184.0")));
    body.append(actions);
    main.append(card);
  }
}

document.getElementById("lang").addEventListener("click", () => {
  lang = lang === "ja" ? "en" : "ja";
  localStorage.setItem("gallery-lang", lang);
  renderStatic();
  renderFilters();
  renderCards();
});

renderStatic();
fetch("index.json")
  .then((r) => {
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  })
  .then((data) => {
    index = data;
    renderStats();
    renderFilters();
    renderCards();
  })
  .catch(() => {
    document.getElementById("cards").replaceChildren(el("p", "muted", t("failed")));
  });
