# TypeGPU Scenes

Two WebGPU scenes that run from the same source file in a browser and on a
phone.

The goal is to show one thing: a scene written once with
[TypeGPU Kit](https://docs.swmansion.com/typegpu-kit/) runs on the web and in
React Native without a rewrite.

> Work in progress. The scaffold runs. The scenes are being built.

## Scenes

| Scene | What it is |
|---|---|
| Library nook | A dark room, shelves of books, one candle. Light and shadow. |
| Lighthouse | Rocks, night sea, a sweeping beam. Motion and compute. |

Both scenes share one idea: a single light source in the dark.
All geometry is procedural. There are no models and no textures.

## Quick start

```bash
npm install
npm run dev
```

Then open the address that Vite prints.

You need a browser with WebGPU. Chrome 113 or later, Edge, or Safari 26 or
later. Firefox needs WebGPU enabled.

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Build into `dist/` |
| `npm run typecheck` | Run the TypeScript compiler |

## Tech stack

- TypeGPU 0.12 and TypeGPU Kit 0.2
- Vite 8 with `unplugin-typegpu`
- TypeScript

## Project structure

```
src/
├── index.ts    # web host and orbit controls
└── scene.ts    # the scene itself
docs/           # scene specifications and reference images
```

The documents in `docs/` are in Ukrainian. They hold the colour palettes,
light setup, camera and motion parameters for each scene.

## Author

Viktor Kurysh, [github.com/vik8174](https://github.com/vik8174)
