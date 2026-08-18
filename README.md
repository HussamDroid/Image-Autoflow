# Image AutoFlow

Turns a raw product photograph into a validated, vertical (1080×1920)
e-commerce image. This is a plain Next.js port of the workflow — built to
deploy on **Vercel or Netlify** with no platform-specific bindings (no
Cloudflare Workers, no D1/Wrangler required).

## What it does

- Accepts JPG, PNG, and WEBP source images up to 20 MB.
- Sends the image to OpenAI's image-edit endpoint with a prompt that
  preserves the product/packaging and places it in a premium studio scene.
- Runs a vision-model quality check comparing the result to the source
  (catches drift, added text, or watermark artifacts) and retries up to
  3 times, feeding the failure reason back into the next prompt.
- Resizes the accepted result to exactly 1080×1920 with `sharp` before
  handing it back for download.

## Providers: OpenAI or fully local

The UI has a provider toggle:

- **OpenAI** — `gpt-image-1` for the scene generation, `gpt-4o-mini` for the
  quality check. Requires a visitor-supplied API key.
- **Local (Ollama + Automatic1111)** — no API key, no cloud calls.
  - **Generation**: an [Automatic1111](https://github.com/AUTOMATIC1111/stable-diffusion-webui)
    (or compatible) Stable Diffusion server, called via its `img2img` REST
    API. Start it with the `--api` flag.
  - **Quality check**: a local vision model served by
    [Ollama](https://ollama.com), e.g. `ollama pull llama3.2-vision`
    (or `qwen2.5vl`, `llava`). Ollama does not do image generation/editing —
    only the QA comparison runs through it.

**Important:** local mode makes the *server* (this Next.js app) call out to
`http://localhost:11434` (Ollama) and `http://127.0.0.1:7860` (Automatic1111)
by default. That only resolves correctly if the app itself is also running
on that machine — e.g. `npm run dev` / `npm start` locally, or all three
services on the same LAN with the base URLs adjusted in the UI. A
Vercel/Netlify deployment runs on Vercel's/Netlify's infrastructure and has
no route to your laptop's localhost, so local mode won't work through a
public deployment unless you expose Ollama/Automatic1111 through a
reachable URL (e.g. Tailscale, an SSH tunnel, or a VPS) and enter that URL
in the UI instead of the localhost defaults.

## API-key privacy

Each visitor supplies their own OpenAI API key in the browser UI. The key:

- lives only in the current tab's React state (never `localStorage` /
  `sessionStorage`);
- is sent over HTTPS to `/api/generate` only when generation is triggered;
- is used purely to make that request's OpenAI calls and is never written
  to a database, log, or file on the server.

Closing or refreshing the tab clears it. Never commit real API keys to this
repo — `.env*` files are gitignored, and none are required for normal use.

## Local development

Requires Node.js 20+.

```bash
npm install
npm run dev
```

Open http://localhost:3000, paste an OpenAI API key (with access to
`gpt-image-1` and `gpt-4o-mini`), and drop in a product photo.

## Deploy to Vercel

1. Push this repo to GitHub (see below).
2. Go to https://vercel.com/new and import the repo.
3. Framework preset: **Next.js** (auto-detected). No environment variables
   are required for the default flow.
4. Click **Deploy**. Vercel builds and serves the API route on its Node.js
   serverless runtime automatically — `sharp` works out of the box there.

## Deploy to Netlify

1. Push this repo to GitHub (see below).
2. Go to https://app.netlify.com/start and pick the repo.
3. Netlify auto-detects Next.js via the `@netlify/plugin-nextjs` plugin
   declared in `netlify.toml`. Build command `npm run build`, publish
   directory `.next` are already set.
4. Click **Deploy site**. The `/api/generate` route runs as a Netlify
   Function on the Node runtime.

Both platforms give you free HTTPS on a generated subdomain immediately,
with the option to attach a custom domain afterward from the project
dashboard.

## Project structure

- `app/page.tsx` — upload, API-key entry, generation, and result UI.
- `app/api/generate/route.ts` — server route: OpenAI image edit → quality
  check → retry loop → resize to 1080×1920.
- `lib/openai.ts` — OpenAI request helpers (image edit, vision QA check).
- `lib/resize.ts` — `sharp`-based export helper and upload constraints.

## Notes on cost & abuse protection

Because each visitor brings their own key, you don't pay for OpenAI usage
by hosting this publicly — but consider adding rate limiting (e.g. Vercel's
built-in Edge Config / Netlify Rate Limiting, or a simple IP-based limiter
in the route) if you expect anonymous public traffic, since a malicious
visitor could still hammer your `/api/generate` endpoint.
