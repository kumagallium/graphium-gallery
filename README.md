# Graphium Gallery

[日本語](README.ja.md) · **Gallery: https://kumagallium.github.io/graphium-gallery/**

Chart **figure types** for [Graphium](https://github.com/kumagallium/Graphium). A figure type is a small JSON file of axis and appearance settings — no code, no data. Graphium itself ships no field-specific types; this gallery is where they live.

## Using a type

1. Download a type's JSON from the gallery page.
2. In Graphium (v0.184.0 or later), open a chart's settings. In the **Figure type** row, choose **More → Import from JSON**.
3. Pick the type and press **Apply**.

Applying copies the settings into your chart. Your series, names and colors stay, and the chart looks the same to people who don't have the type.

## What a type can set

- Chart kind, axis names, axis kind and ranges, reversed or log axes, equal aspect, legend and frame
- Series style: line type and width, markers, connecting by row order, step, fill
- Column-name hints (`slots`) for X, Y, an error column, and the group column of a box plot

A type can never point at data, captions or other notes, and Graphium re-validates every type it reads. The format is defined by Graphium's [`chart-type.ts`](https://github.com/kumagallium/Graphium/blob/main/src/blocks/chart/chart-type.ts).

## Adding a type

1. Make the chart look the way you want in Graphium, then **More → Save current settings as a type** and **Export type as JSON**.
2. Put the file at `types/<field>/<id>.json` (the file name must match the type's `id`). Use an existing field from [`fields.json`](fields.json), or add one there.
3. Add sample data at `samples/<id>.csv` (synthetic data only, a header row and a few hundred rows at most). The preview applies the type to it the way Graphium does: a series from the first two columns, then the type's column hints.
4. Open a pull request. CI checks the type against Graphium's latest release, fails if Graphium would ignore or reject any part of it, and draws the preview with Graphium's own chart code.

Exported types carry the column names of your table as hints. Before sharing, replace any names you would rather not publish.

## Repository layout

| Path | What |
|---|---|
| `types/<field>/` | Figure types (CC0 1.0) |
| `fields.json` | Field names shown on the gallery page |
| `scripts/validate.mts` | Validates every type with Graphium's own parser |
| `samples/` | Synthetic sample data, one CSV per type, for the previews |
| `scripts/build.mjs` | Builds `dist/`: `index.json`, `types/<id>.json` and the page |
| `scripts/render-previews.mts` | Draws `dist/previews/<id>.svg` with Graphium's chart code |
| `site/` | The gallery page |

`index.json` (`format: "graphium-gallery-index"`, `formatVersion: 1`) is the contract with Graphium: fields may be added freely; removing or changing one bumps `formatVersion`.

## Local check

```bash
git clone --depth 1 https://github.com/kumagallium/Graphium graphium
(cd graphium && pnpm install --frozen-lockfile)
graphium/node_modules/.bin/tsx --tsconfig graphium/tsconfig.json scripts/validate.mts graphium
node scripts/build.mjs
graphium/node_modules/.bin/tsx --tsconfig graphium/tsconfig.json scripts/render-previews.mts graphium
```

## License

Figure types in `types/` are dedicated to the public domain under [CC0 1.0](types/LICENSE.md). Scripts and the page are under the [MIT License](LICENSE).
