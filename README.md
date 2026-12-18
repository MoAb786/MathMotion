# MathMotion

MathMotion turns a 2D equation into an animated, presentation-ready graph. Everything runs in your browser: parsing, evaluation, drawing, and recording. There is no API, backend, account, or upload.

## Quick start

```bash
npm install
npm run dev
```

Open the local URL printed in the terminal (usually <http://localhost:4321/>). Astro will choose another port if 4321 is already in use.

To create a static build and serve it locally:

```bash
npm run build
npm run preview
```

The build output is written to `dist/`.

## Using the studio

Enter an expression in `x` and optional `t`, or choose a preset. `t` is the animation time; it loops every 20 seconds.

Controls:

- **Animation speed**: 0.2× to 2×
- **Horizontal range**: ±4 to ±16
- **Time**: scrub directly to any point in the loop
- **Play/Pause**, **Reset**
- **Record 5s clip**: captures a silent video of the canvas

Keyboard shortcuts (when the page or preview is focused):

- `Space` — play/pause
- `R` — reset time to 0
- `←` / `→` — step time by 0.25 s

See [EXAMPLES.md](./EXAMPLES.md) for copy-paste equations and [SIMULATION_IDEAS.txt](./SIMULATION_IDEAS.txt) for longer-form visualization ideas extracted from the earlier electromagnetism project.

For Cloudflare deployment instructions and pre-release checks, see [DEPLOY.md](./DEPLOY.md).

## Supported expression syntax

| Category | Supported |
| --- | --- |
| Variables | `x`, `t` |
| Numbers | integers and decimals, e.g. `2`, `0.5`, `1/2` |
| Operators | `+`, `-`, `*`, `/`, `^`, parentheses |
| Constants | `pi`, `e` |
| Functions | `sin`, `cos`, `tan`, `sqrt`, `abs`, `exp`, `log`, `ln` |
| Shorthands | `2x`, `sin x`, `e^(-x^2)` |

`log` is base 10; `ln` is the natural logarithm.

Examples that work:

```text
sin(x - t)
sin(x) * cos(t)
exp(-((x - 2*t)^2))
x^2 + 2*x - 1
sqrt(abs(x))
1/(x + 2)
```

Unsupported names, functions, syntax errors, and complex results produce readable messages. When an edit is invalid, the last valid graph stays on screen so you can correct the expression without losing your place.

Non-finite values and singularities are drawn as breaks rather than misleading connecting lines. The preview is real-valued only.

## Video export

Recording uses `HTMLCanvasElement.captureStream()` and `MediaRecorder` in the browser. The clip is silent and downloads directly from your device.

MathMotion reports the **actual** MIME type and codec returned by the browser. The requested format may differ, so the filename extension and status text are derived from what was really produced. For example, a browser may request `avc1.42E01E` but return `video/mp4;codecs=avc1.42001e`; MathMotion displays and saves the latter.

If the browser does not support canvas recording, the button is disabled with an explanation. The animation preview still works.

## Project structure

```text
src/pages/index.astro     UI, styling, and controls
src/scripts/expression.ts local parsing, validation, and numeric compilation
src/scripts/studio.ts     canvas plotting, playback, and recording
EXAMPLES.md               copy-paste equation gallery
DEPLOY.md                 Cloudflare deployment and release checks
wrangler.jsonc            static asset deployment configuration
SIMULATION_IDEAS.txt      broader simulation concepts and design notes
```

## Current scope

This is a browser-only 2D equation animator. It is not a numerical PDE solver, and presets are conceptual visualizations unless they explicitly solve a governing equation. See [DEPLOY.md](./DEPLOY.md) for Cloudflare static-hosting guidance and release checks.
