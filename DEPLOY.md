# Deploying MathMotion to Cloudflare

MathMotion is a fully static site. It needs no server, API, database, KV namespace, environment variable, or secret. Expression parsing, plotting, and video recording all happen in the visitor's browser.

Cloudflare currently recommends **Workers Static Assets** for new static sites; Cloudflare Pages remains available for existing Pages projects. Both options below serve the same `dist/` build.

## Pre-deployment checks

```bash
npm ci
npx astro check
npm run build
npm run preview
```

`astro check` should report 0 errors. `npm run build` writes `dist/index.html`, one CSS file, and one JavaScript chunk. Node.js 20.3+ (or 22+) is recommended.

Confirm locally that the site still works before publishing:

- The default `sin(x - t)` wave animates.
- Preset buttons highlight the active equation.
- An invalid expression shows a readable message and keeps the last valid graph.
- **Record 5s clip** downloads a video whose status text reports the actual codec.

## Option A — Workers Static Assets (recommended)

A ready-to-use [`wrangler.jsonc`](./wrangler.jsonc) is included. It points `assets.directory` at `./dist` and intentionally has no `main` field, because no Worker code is needed.

```bash
npx wrangler login
npm run deploy
```

`npm run deploy` builds the site and runs `npx --yes wrangler@latest deploy`. On the first deployment, choose a `*.workers.dev` subdomain or a custom domain. Later deployments reuse that choice; you can also run `npx wrangler@latest deploy` directly if `dist/` is already current.

To attach a custom domain later, use the Cloudflare dashboard: **Workers & Pages → mathmotion → Settings → Domains & Routes**.

Optional local check of the exact deployed asset layout:

```bash
npx wrangler dev
```

## Option B — Cloudflare Pages

For an existing Pages project, connect the repository in the dashboard:

- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **Root directory:** `/`
- **Node.js version:** 20.3+ (or 22+)
- **Environment variables:** none

For a direct upload from your machine:

```bash
npm run build
npx wrangler pages deploy dist
```

Do not choose direct upload if you plan to switch to Git integration later; that requires a new Pages project.

## Post-deployment verification

1. Open the deployed URL and confirm the graph animates.
2. Check the browser console and Network tab: there should be no errors and no calls to an API or analytics endpoint.
3. Type `sin(` into the equation field — the previous graph should remain visible with a readable error.
4. Record a 5-second clip — it should download and the status should name the real MIME type and codec.
5. Confirm the record button is disabled with an explanation in a browser without `MediaRecorder`/`canvas.captureStream()` support.

## Notes

- Vite prints a non-blocking chunk-size warning (~637 kB raw, ~185 kB gzip). The size comes from the local `@cortex-js/compute-engine` `LatexSyntax` parser; it is not an error and does not affect deployment.
- Browser video support varies. MathMotion requests `avc1.42E01E` but reports whatever the browser actually produced, for example `video/mp4;codecs=avc1.42001f`.
- The static output contains no keys, tokens, or build-time environment values.
- Updates: rerun `npm run deploy` for Workers, or push to the connected Git branch for Pages.

Further background: [Cloudflare Workers Astro guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/astro/), [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/), and [Cloudflare Pages getting started](https://developers.cloudflare.com/pages/get-started/).
