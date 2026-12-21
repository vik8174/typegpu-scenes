# TypeGPU Scenes

Two WebGPU scenes that run from the same source file in a browser and on a
phone.

The goal is to show one thing: a scene written once with
[TypeGPU Kit](https://docs.swmansion.com/typegpu-kit/) runs on the web and in
React Native without a rewrite.

> Both scenes run in a browser and on a phone, from the same scene files.
> Measured on an iPhone 11 (A13, iOS 27.2.1): 60 frames per second in both
> scenes, which is the panel's own limit. A drag turns the view, a pinch
> moves the camera, and the screen turns to the shape each scene was built
> for.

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
├── index.ts            # web host, orbit controls, scene switch
├── colour.ts           # screen colours to linear light
├── random.ts           # the seeded generator the layouts draw from
└── scenes/
    ├── index.ts        # the list of scenes the host can pick
    ├── lighthouse/
    │   ├── scene.ts    # the scene: camera, pieces, beam, frame
    │   ├── look.ts     # lighting, TAA, bloom, final pass
    │   ├── waves.ts    # Gerstner swell and the ripple that only tips the normal
    │   ├── sea.ts      # what breaks on the rocks and what the water reflects
    │   ├── beam.ts     # the turning cone, as one additive quad
    │   ├── island.ts   # the tower and the rocks
    │   ├── night.ts    # the sky as a function of direction: stars and galaxy
    │   ├── sky.ts      # the triangle that reads that sky behind everything
    │   └── palette.ts  # the colours from the specification
    └── library/
        ├── scene.ts    # the scene: camera, geometry, candle, frame
        ├── look.ts     # prepass, occlusion, TAA, lens, bloom, final pass
        ├── nook.ts     # shelves, books and the room, as plain data
        ├── candle.ts   # table, candle, open book, how the light flickers
        ├── spines.ts   # how a book shades as a bound spine
        ├── timber.ts   # how the woodwork shades as sawn oak
        ├── flame.ts    # the flame quads
        ├── dust.ts     # the dust in the air
        ├── palette.ts  # the colours from the specification
        └── parts.ts    # what the layout hands to the renderer
native/                 # the React Native app
├── App.tsx             # the shell
├── babel.config.js     # Bundle Mode and import forwarding
├── metro.config.js     # watches the repository's src/ as well
└── src/
    ├── hosts.ts        # the one-line worklet that carries a scene to its runtime
    ├── CandleScreen.tsx # the canvas, the host and the readout
    └── ProbeScreen.tsx # does WebGPU come up at all on this device
patches/                # one-line fixes for Metro and react-native-worklets
docs/                   # scene specifications and reference images
```

Each scene is one folder. A scene file exports `createScene(root, surface)`,
returns a `frame` callback and draws into `surface.view(frame)`. It imports no
DOM and no host code, which is what lets the same file run under React Native.
The host picks a scene from the page address, such as `#library`.

The app under `native/` imports those same files. It copies nothing: Metro
watches the repository's `src/`, and an npm workspace keeps one copy of TypeGPU
for both builds. See [docs/native.md](docs/native.md) for how to run it and what
it cost to get there.

The documents in `docs/` are in Ukrainian. They hold the colour palettes,
light setup, camera and motion parameters for each scene.

## Author

Viktor Kurysh, [github.com/vik8174](https://github.com/vik8174)
