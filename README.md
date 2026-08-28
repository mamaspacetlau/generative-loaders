# Generative Loaders

[![CI](https://github.com/mamaspacetlau/generative-loaders/actions/workflows/ci.yml/badge.svg)](https://github.com/mamaspacetlau/generative-loaders/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/@mamaspace/generative-loaders.svg)](https://www.npmjs.com/package/@mamaspace/generative-loaders)
[![npm downloads](https://img.shields.io/npm/dm/@mamaspace/generative-loaders.svg)](https://www.npmjs.com/package/@mamaspace/generative-loaders)
[![MIT license](https://img.shields.io/badge/license-MIT-111111.svg)](./LICENSE)

Accessible React loading states designed for generative interfaces: sixteen animated text reveals, eighteen compact activity indicators, and twelve image-generation placeholders.

Published as `@mamaspace/generative-loaders`. This is a fork of [kasturikhanke/generative-loaders](https://github.com/kasturikhanke/generative-loaders) (MIT), reworked and maintained separately.

[npm](https://www.npmjs.com/package/@mamaspace/generative-loaders) · [Gallery and playground](#gallery-and-playground) · [Report an issue](https://github.com/mamaspacetlau/generative-loaders/issues/new/choose) · [Report an issue](https://github.com/mamaspacetlau/generative-loaders/issues/new/choose)

## Install

```bash
npm install generative-loaders
```

The package supports React 18 and newer.

## Quick start

Import the component you need and include the stylesheet once near your application root.

```tsx
import { ImageLoader, InlineLoader, TextLoader } from "generative-loaders";
import "generative-loaders/styles.css";

export function GeneratingAnswer({ text }: { text: string }) {
  return <TextLoader text={text} variant="decode" />;
}

export function PendingStatus() {
  return <span><InlineLoader variant="orbit" /> Thinking…</span>;
}

export function PendingImage() {
  return <ImageLoader variant="tiles" size={192} label="Generating product image" />;
}
```

## Three primitives

| Component | Use it for | Included variants |
| --- | --- | ---: |
| `TextLoader` | Responses that grow as tokens or chunks arrive | 16 |
| `InlineLoader` | Buttons, status rows, and the wait before text arrives | 18 |
| `ImageLoader` | Reserved image frames while generation is in progress | 12 |

### Streaming text

Pass the complete response received so far—not only the newest token. `TextLoader` keeps the existing prefix stable and animates only the newly appended suffix.

```tsx
"use client";

import { useState } from "react";
import { TextLoader } from "generative-loaders";
import "generative-loaders/styles.css";

export function StreamingAnswer() {
  const [text, setText] = useState("");

  async function generate() {
    setText("");
    const response = await fetch("/api/generate", { method: "POST" });
    if (!response.ok || !response.body) throw new Error("Generation failed");

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      setText((current) => current + decoder.decode(value, { stream: true }));
    }
  }

  return <TextLoader text={text} variant="cascade" />;
}
```

## Variants

**Text:** `decode`, `typewriter`, `skeleton`, `cascade`, `focus`, `wipe`, `flip`, `redact`, `line`, `terminal`, `wave`, `dissolve`, `slice`, `tracking`, `coalesce`, `fragments`

**Inline:** `glyph`, `matrix`, `orbit`, `ripple`, `signal`, `spark`, `rotor`, `pixel-drift`, `chomp`, `snake`, `fold`, `gravity`, `domino`, `aperture`, `dot-pulse`, `vortex`, `halo`, `count-up`

**Image:** `skeleton`, `bands`, `tiles`, `scan`, `pixel-grid`, `resolution`, `coalesce`, `diffusion`, `raster`, `bloom`, `focus`, `shutter`

See every variant, speed control, and usage context in the gallery: clone the repo, `npm install`, `npm run dev`, then open `/` for the gallery and `/playground` to tune a loader and copy its snippet.

## API

### `TextLoader`

| Prop | Type | Default |
| --- | --- | --- |
| `text` | `string` | required |
| `variant` | `TextLoaderVariant` | required |
| `color` | CSS color string | `"#111111"` |
| `speed` | positive number | `1` |
| `paused` | `boolean` | `false` |
| `className` | `string` | — |
| `aria-label` | `string` | normalized `text` |

`InlineLoader` accepts `variant`, `size`, `color`, `speed`, `paused`, `className`, and an optional accessible `label`.

`ImageLoader` accepts `variant`, `size`, `ratio`, `columns`, `particles`, `spread`, `cellRadius`, `color`, `radius`, `speed`, `paused`, `className`, and `label`. Its default label is “Generating image.”

`ratio` reserves a frame in the shape the generated image will arrive in, written as `1.5`, `"3/2"`, or `"3 / 2"`. It defaults to a square, and `size` sets the width with the height following from the ratio.

`columns` sets the grid density of the `tiles`, `pixel-grid`, and `resolution` reveals. Rows are derived from `ratio` so cells stay square — six columns on a 16:9 frame gives a 6 × 3 grid. `particles` sets the count for the `diffusion` and `coalesce` reveals.

`spread` sets how much of the frame a field covers, from `0.1` to `1`, and applies to both the grids and the scattered fields. At `1` a grid runs edge to edge with no inset, and the outermost particles sit on the frame’s edges — on both axes and at any particle count. The shipped fields cover 86% (`tiles`, `pixel-grid`), 84% (`resolution`, `coalesce`), and 72% (`diffusion`).

`cellRadius` shapes a field's own units, separately from `radius`, which rounds the frame: the cells of the grid reveals, and the particles of `diffusion` and `coalesce`, which ship round at `"50%"`. Set `0` for square. Diffusion's dot hardens from a soft circle into a flat fill as it squares off, so the shape reads at every step.

```tsx
<ImageLoader variant="tiles" ratio="16/9" size={320} columns={8} cellRadius={0} />
<ImageLoader variant="diffusion" ratio={1.5} particles={60} spread={1} />
<ImageLoader variant="resolution" ratio="4/3" columns={8} spread={1} />
```

All prop and variant types are exported from the package root.

## Accessibility and behavior

- `TextLoader` exposes received text through a polite live status while keeping decorative animation layers hidden from assistive technology.
- `InlineLoader` avoids duplicate announcements when adjacent text already describes the activity; add `label` when it stands alone.
- Every loader respects `prefers-reduced-motion` and retains a meaningful static state.
- Text updates are append-aware, so previously received content does not reanimate.
- Components render stable server markup and are safe to use in SSR applications.
- Invalid, zero, or negative speed values safely fall back to `1`.

## Gallery and playground

The repository ships the package alongside the app that documents it. There is no hosted
site: run it locally.

```bash
npm install
npm run dev
```

`/` is the gallery of every variant, `/docs` is the API reference, and `/playground` tunes a
single image loader — grid, particles, spread, shape, ratio, speed — and hands back a
copyable `<ImageLoader />` snippet.

## Development

This repository is an npm workspace containing the package and the app above.

```bash
npm install
npm run dev
```

Before opening a pull request, run:

```bash
npm test
npm run lint
npm pack --workspace @mamaspace/generative-loaders --dry-run
```

See [CONTRIBUTING.md](./CONTRIBUTING.md) for the full workflow. For help using the package, read `/docs` in the local app or [open an issue](https://github.com/mamaspacetlau/generative-loaders/issues/new/choose).

## License

[MIT](./LICENSE) © Kasturi Khanke and Generative Loaders contributors.
