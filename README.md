# ArtPiece

**A dark, production-style AI image workspace that calls six fal models directly — no orchestration layer, no key in the browser.**

ArtPiece is a full-stack build of the supplied dark AI creative dashboard: a fixed sidebar, an editorial hero with a glass prompt composer, featured model cards, creative tools, templates, a live generation workspace, conversation history, and a creations library. It is not a static mockup — every image and edit is submitted to a real fal model queue from the server, polled until terminal, and mirrored to local storage. When the server has no fal key, the UI says so and disables generation instead of pretending to work.

**Quick links:** [Setup, environment variables & deployment](SETUP.md) · [One-page write-up](WRITEUP.md) · Live API: <https://artpiece-backend.onrender.com/api/health>

> **Scope:** Version 1 is image-only. The six allowed endpoints generate and edit still images; video generation is intentionally excluded (the current fal key has no video access).

---

## Screens

| Home | Generation workspace |
| --- | --- |
| ![ArtPiece home](docs/screenshots/home.jpg) | ![ArtPiece workspace](docs/screenshots/workspace-image.jpg) |

| Edit with before/after compare | Creations library |
| --- | --- |
| ![Edit workspace](docs/screenshots/workspace-edit.jpg) | ![Creations library](docs/screenshots/creations.jpg) |

| Creative tools | Model catalog |
| --- | --- |
| ![Creative tools](docs/screenshots/home-tools.jpg) | ![Model catalog](docs/screenshots/models.jpg) |

| Mobile workspace |
| --- |
| ![Mobile workspace](docs/screenshots/mobile-workspace.jpg) |

> These screenshots come from the browser QA pass on the final UI. The backend ran against a local QA stand-in for fal (fixture images in place of model output) so every queue, upload, reload, failure, and cancel path could be exercised without spending credits. No mock code ships in this repository. After delivery, live fal generations were confirmed working on localhost with a real `FAL_KEY`, and the deployed backend at <https://artpiece-backend.onrender.com> reports `ok: true` with `falConfigured: true` and all six models; [Testing & QA](#testing--qa) explains what was verified at each stage.

---

## Models (the complete allow-list)

ArtPiece is allowed to call **only** these six fal endpoints. Anything else is rejected with HTTP 400 `MODEL_NOT_ALLOWED`.

| Task | Display name | fal endpoint | Client | Input highlights |
| --- | --- | --- | --- | --- |
| Text to image | FLUX.1 Schnell | `fal-ai/flux/schnell` | Black Forest Labs | `image_size` from aspect ratio + resolution, JPEG output, safety checker on |
| Text to image | FLUX.1 Dev | `fal-ai/flux/dev` | Black Forest Labs | same as Schnell, higher-fidelity inference |
| Text to image | Nano Banana 2.1 | `google/nano-banana-2.1` | Google | `aspect_ratio` + `resolution` (`1K`/`2K`/`4K`), PNG output |
| Text to image | GPT Image 2 | `openai/gpt-image-2` | OpenAI | `image_size` (multiples of 16, pixel bounds), `quality: "high"` |
| Image editing | Nano Banana 2.1 Edit | `google/nano-banana-2.1/edit` | Google | `image_urls: [reference]`, aspect ratio + resolution |
| Image editing | GPT Image 2 Edit | `openai/gpt-image-2/edit` | OpenAI | `image_urls: [reference]`, `image_size` + `quality: "high"` |

- **Auto** resolves to `fal-ai/flux/schnell` for text-to-image and `google/nano-banana-2.1/edit` for edits.
- Picking a text-to-image model that has an edit sibling (Nano Banana 2.1, GPT Image 2) upgrades to the edit endpoint when you switch to editing; otherwise editing falls back to Nano Banana 2.1 Edit.
- Editing endpoints are rejected for text-to-image (`MODEL_TASK_MISMATCH`), and video mode/tasks are rejected with `VIDEO_DISABLED` — there are no video models in this build.
- Catalog thumbnails and the “60 cr” chip are **illustrative UI only**; real billing comes from fal on your own key.

---

## Reference analysis → build decisions

The supplied reference is a premium dark AI creative dashboard. The build follows its visual language closely:

- **Layout.** A fixed ~200 px dark rail (logo, primary navigation, collapsible tool group, library links, an image-model list, a credits card, and a guest profile), with a wide content canvas. Below 1024 px the rail becomes an off-canvas drawer with a mobile top bar.
- **Hero.** A large two-line display headline (“Make Something Unexpected”), white on the first line and a pink→coral gradient on the second, set over a cyberpunk portrait that fades into near-black on the left. The prompt composer is a dark glass card overlapping the lower half of the hero, with AI Image / AI Edit tabs, a large prompt area, action links (Reference, Surprise me), a character counter, a config row (task, model, resolution, aspect ratio), and a magenta gradient **Generate** button.
- **Featured models.** An asymmetric grid: one tall editorial card (“GPT Image 2”, with an oversized brand lockup) plus five smaller model cards in four columns, each with provider imagery, NEW/FEATURED badges, name, and a hover description.
- **Creative Tools.** Two bordered panels (“Create” and “Image editing tools”) with illustrated tiles, followed by four template cards and three wide “Featured Generation Tools” rows.
- **Visual system.** Near-black `#07060a` page and `#0b0a0f` rail, charcoal `#15131b` surfaces, 1 px white-at-7.5% borders, 16–20 px radii, magenta `#f0448f` accents, heavy display type with tight tracking (Plus Jakarta Sans Variable), soft pink glows, and restrained hover lifts.
- **Typography.** The reference’s exact typeface is unknown; Plus Jakarta Sans was chosen for its geometric, high-contrast display feel and is bundled locally via `@fontsource-variable/plus-jakarta-sans` (no external font requests).
- **Fidelity adaptations.** Branding, copy, model thumbnails, and credit values are illustrative; bundled stock photography stands in for the reference artwork. Features beyond the screenshot (workspace, library, model catalog, help) extend the same system rather than introducing a new one.

---

## What works

### Create (home)
- AI Image and AI Edit modes with contextual placeholders, task switching (Text to Image / Edit Image), model picker (six real endpoints + Auto), resolution, and aspect ratio.
- Prompt counter (0 / 2,000), **Surprise me**, and **Generate**.
- **Reference** upload with instant local preview and validation. Uploads are sent to fal storage (`7d` lifecycle) and the returned URL is passed to the edit model as `image_urls`.
- A **fal API** status dot in the composer: green when the server reports a configured key, muted otherwise, with an explanatory tooltip.
- A setup banner with actionable instructions when `FAL_KEY` is missing or the API is offline; generation controls are disabled rather than failing on click.
- Sidebar shortcuts (AI Image / AI Edit, model rows, Image Tools), template cards, featured-model cards, and tool tiles pre-fill a draft and return to the composer with a toast explaining what changed. The selected model is the exact endpoint that will be called.

### Generation workspace
- Dedicated two-column workspace: a canvas stage on the left and the conversation on the right.
- Real fal queue lifecycle states: queued → in progress (elapsed timer, cancel) → completed / failed / cancelled.
- Canvas shows images (multiple artifacts get a thumbnail switcher) and an **original vs edited** draggable/keyboard-accessible before-after comparison for edits.
- Floating stage actions: **Full screen** (lightbox), **Download**, **Copy prompt**, **Edit**.
- Conversation panel shows every turn — prompt with settings and reference chips, model label, status pill, media tiles — and an inline follow-up composer with quick suggestions and an action menu:
  - **Auto · refine latest** reuses the latest image in the conversation as the edit reference (no model memory — it resolves to Nano Banana 2.1 Edit).
  - **New image** generates fresh from the prompt.
  - **Edit attached** edits an image you attach to that message.
- Progress is resilient: generation IDs and queue URLs are persisted server-side, so reloading reopens an in-progress conversation and resumes polling; the header notes “Conversation saved on the server · reconnect-safe”.
- Completion/failure toasts and a notifications popover (home header bell) that summarises finished runs.
- **Edit** hands back to the composer with a reference chip, the edit task, the edit model and matching settings.

### Library
- **My Creations**: masonry-style gallery of every mirrored image with filters (All / Generated / Edits), Download, Full screen, Reopen chat, Reuse prompt, Edit.
- **Conversation history**: searchable list with cover art, modes, last status, timestamps, and Reopen.
- Empty, loading, error, and offline states throughout.
- Lightbox with metadata and download.

### Models, tools, help
- Model catalog page listing the six real endpoints with provider/task metadata, filters (All / Text to image / Editing), “Use in Create”, and the exact fal endpoint id on each card.
- Tool runner modal for Create tiles (Text to Image, Edit Image, Background remover, Image upscaler), editing tiles (Background remover, Product studio, Image upscaler, Creative restyle), and featured tools (Smart Edit, Product Retouch, Creative Restyle) — with upload or “pick from my creations”, instruction editing, drag-and-drop, and hand-off into the workspace.
- Help modal explaining direct models, the queue lifecycle, setup (`FAL_KEY` with access to the six models), and honest limits.

### Responsive
- Off-canvas sidebar and compact top bar below 1024 px.
- Single-column workspace below 1024 px (stage, conversation, follow-up composer) with one page scroll.
- Toasts move to the top-centre below the mobile top bar so they never cover the composer.
- Verified at 1440×900, 1280×720, 1024×768, 768×1024 and 390×844.

---

## Architecture

```
┌──────────────────────────────┐        JSON + X-Client-Id        ┌──────────────────────────────┐
│  Browser — React 18 + Vite   │ ───────────────────────────────▶ │  Express API (Node 22, TS)   │
│  TypeScript, Tailwind CSS    │ ◀─────────────────────────────── │  validation · queue polling  │
│  Lucide icons, local fonts   │      generation snapshots        │  media mirroring             │
└──────────────────────────────┘                                  └──────────────┬───────────────┘
                                                                                 │ REST (server-side FAL_KEY)
                                                                                 │ + @fal-ai/client storage.upload
                                                                  ┌──────────────▼───────────────┐
                                                                  │  fal queue API               │
                                                                  │  queue.fal.run/{endpoint}    │
                                                                  │  submit · status · result    │
                                                                  │  cancel · storage upload     │
                                                                  └──────────────┬───────────────┘
                                                                                 │ media URLs
                                                       ┌─────────────────────────▼───────────────┐
                                                       │ server/data                             │
                                                       │  store.json (per-browser history)       │
                                                       │  media/ (mirrored images)               │
                                                       └─────────────────────────────────────────┘
```

### Request lifecycle

1. The browser posts a brief, mode (`image | edit | auto`), task, `modelId` (or `auto`), settings, optional reference, and optional `conversationId` to `POST /api/generations`.
2. The server validates everything (prompt, mode/task pairing, aspect ratio, resolution, model allow-list, reference ownership, upload URL host) **before** touching fal, then resolves the endpoint and maps settings to that endpoint’s exact input schema (`imageDimensions`, `buildModelInput` in `server/src/falModels.ts`).
3. The server submits to `https://queue.fal.run/{endpoint}` (or continues an `auto` follow-up by reusing the latest creation in the conversation as the edit reference). The generation record stores `request_id`, queue status/response/cancel URLs, and the resolved `modelId` immediately.
4. The browser polls `GET /api/generations/:id` (≈1.8 s while starting, then ≈2.5 s; slower on failures). Each poll checks fal’s queue status endpoint, fetches the result when done, parses `images[].url`, mirrors the result into `server/data/media`, and returns a compact snapshot. In-flight refreshes are de-duplicated server-side.
5. Cancellation uses `PUT` on the stored cancel URL, then marks the generation cancelled.
6. Terminal generations are deduplicated into the creations library and the conversation cover/status is updated.

### Why polling instead of streaming?

fal’s queue API is asynchronous and durable. Persisting the queue URLs means a reload, a closed tab, or a server restart can pick the run back up instead of losing an in-flight stream. Generation is long-running by nature; a compact poll keeps the server stateless per request and makes reconnect behaviour straightforward. V2 would add SSE or fal webhooks for push updates (see [V2 path](#v2-path)).

### fal usage

- **Transport:** direct `fetch` calls to `https://queue.fal.run/{endpoint}` with `Authorization: Key ${FAL_KEY}`. Queue URLs returned by fal are validated to be `https://` on `fal.run` / `*.fal.run`.
- **SDK:** `@fal-ai/client@1.11.0-alpha.4` (requires **Node.js ≥ 22.22.0**) is used only for `storage.upload(file, { lifecycle: { expiresIn: "7d" } })` to host uploaded reference images. The fal Agent SDK orchestration surface (`agent.responses.*`, `agent.run`) is **not** used.
- **Allow-list only.** `MODEL_CATALOG` in `server/src/falModels.ts` is the single source of truth for the six endpoints; `resolveModel` accepts endpoint ids or display labels and rejects everything else.
- **Key stays server-side.** `FAL_KEY` is read from `server/.env` (plain `FAL_KEY=...`, no `export`) or the host’s server-side env vars. The React app talks only to `/api/*`; no fal SDK or credential is shipped to the client.
- **Never fake success.** A missing key returns HTTP 503 `FAL_KEY_MISSING` after validation passes. A terminal queue response without an image URL maps to `failed`. fal 400/401/402/403/404/409/410/422/429/5xx errors are mapped to readable messages and appropriate HTTP statuses without leaking the key.
- **Removed Agent-only endpoints.** `/api/generations/:id/answer` returns 400 `NO_PENDING_INPUT` for an existing generation (404 `GENERATION_NOT_FOUND` for an unknown id), `/api/prompt/enhance` returns 503 `ENHANCE_UNAVAILABLE`, and video requests return 400 `VIDEO_DISABLED`. The UI no longer calls any of them.

---

## Project structure

```
ArtPiece/
├─ client/                        React + Vite + TypeScript + Tailwind
│  ├─ public/assets/              Bundled placeholder photography & icons
│  └─ src/
│     ├─ components/              Sidebar, PromptComposer, FollowUpComposer, FeaturedModels,
│     │                           CreativeTools, WorkspaceStage/Chat/View, CreationsView,
│     │                           ModelsView, ToolRunnerModal, Lightbox, HelpModal, ui primitives
│     ├─ data/catalog.ts          The six-model catalog, mode config, tool/template presets
│     ├─ lib/api.ts               Typed API client, client-id, media URL resolution, download
│     ├─ lib/utils.ts             Formatting, slugs, prompt snippets, download filenames
│     ├─ App.tsx                  Controller: views, polling, creation/follow-up, toasts
│     ├─ index.css                Design system + layout + responsive rules
│     └─ types.ts                 Shared browser-side types
├─ server/                        Express + TypeScript
│  ├─ src/
│  │  ├─ index.ts                 Routes, CORS/origin guard, uploads, media, error mapping
│  │  ├─ service.ts               Validation, orchestration, conversation/creation sync
│  │  ├─ falModels.ts             Six-endpoint registry, input mapping, queue transport, uploads
│  │  ├─ store.ts                 Per-browser JSON persistence + media directory
│  │  ├─ media.ts                 Safe filenames, upload previews, remote media mirroring
│  │  ├─ config.ts                Env parsing, origins, limits
│  │  └─ types.ts                 API/domain types
│  ├─ tests/                      node:test suites (validation + live HTTP smoke tests)
│  └─ data/                       Runtime only (git-ignored): store.json + media/
├─ docs/screenshots/              README screenshots
├─ render.yaml                    Render blueprint for the API
├─ vercel.json                    Vercel build config (root dir `client` or repo root)
├─ client/vercel.json             Same Vercel config for projects rooted at `client/`
├─ SETUP.md                       Setup steps, env var names, Render + Vercel deploy
├─ WRITEUP.md                     Assignment write-up (problems, features, V2, learnings)
└─ package.json                   Root scripts (dev/build/typecheck/test)
```

---

## Getting started

### Prerequisites

- **Node.js ≥ 22.22.0** (required by the pinned `@fal-ai/client` used for storage uploads). Node 24 LTS is also fine.
- npm 10+.
- A fal API key with access to the six model endpoints (and file storage upload): <https://fal.ai/dashboard/keys>.

> **Portable Node on Windows:** if Node is not installed system-wide, download the Node 22 Windows zip, extract it, and prepend its folder to `PATH` before running any command, e.g.
> `$env:PATH = 'C:\path\to\node-v22.24.0-win-x64;' + $env:PATH`.

### Install & run

```powershell
cd ArtPiece
npm run install:all          # installs client and server dependencies
Copy-Item server/.env.example server/.env
# add FAL_KEY to server/.env as a plain line: FAL_KEY=fal_sk_...
npm run dev                  # API on :8787, client on :5173 (concurrently)
```

Open <http://localhost:5173>.

- The Vite dev server proxies `/api` and `/media` to `http://localhost:8787`, so no client env var is needed locally.
- Without `FAL_KEY`, the app still loads: browsing, models, tools, help, and draft building work; Generate is disabled and the banner explains how to finish setup.
- **Dotenv format matters:** write `FAL_KEY=...` with no `export` prefix and no spaces around `=`. An unparsed key looks like an empty key to the server.

### Production builds

```powershell
npm run build                # client → client/dist, server → server/dist
npm start                    # runs the compiled API (server/dist/index.js)
npm run preview --prefix client
```

---

## Environment variables

### Server (`server/.env`)

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `FAL_KEY` | **Yes** for generation | — | fal API key. Server-side only, never exposed to the browser or committed. |
| `PORT` | No | `8787` | API port. |
| `CLIENT_ORIGIN` | No | localhost + live Vercel origin | Extra allowed browser origins, comma-separated. `localhost:5173` / `:4173` and `https://artpiece-six.vercel.app` are built in. |
| `DATA_DIR` | No | `server/data` | Where `store.json` and mirrored media live. Use a persistent disk in production. |
| `FAL_REQUEST_TIMEOUT_MS` | No | `60000` | Timeout for a single fal queue HTTP call (submit / status / result). |

### Client (`client/.env.local`, `client/.env.production`, Vercel env)

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `VITE_API_URL` | No | production build: `https://artpiece-backend.onrender.com` (`client/.env.production`); dev: empty (proxy) | Absolute backend origin. Empty in local dev so Vite proxies `/api` and `/media` to `localhost:8787`; override in Vercel if the API moves. |

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs API (`tsx watch`) and Vite together via `concurrently`. |
| `npm run build` | Type-checks and builds the client, then compiles the server. |
| `npm start` | Starts the compiled API. |
| `npm run typecheck` | `tsc` for client and server. |
| `npm test` | Backend unit + HTTP integration tests (`node:test` + `tsx`). |
| `npm run install:all` | Installs client and server dependencies. |

---

## API

All routes require `X-Client-Id` (8–80 chars, `A-Za-z0-9_-`) — a UUID generated per browser and stored in `localStorage`. This is a lightweight workspace partition, **not authentication**.

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/api/health` | `ok`, `falConfigured`, `models` (the six endpoints), storage mode, server time. |
| `POST` | `/api/uploads` | Multipart `file` (PNG/JPEG/WebP/GIF ≤ 10 MB) → fal storage URL + local preview. |
| `POST` | `/api/generations` | Create a generation from `{ conversationId?, prompt, mode, task?, modelId?, modelLabel?, settings?, reference? }`. |
| `GET` | `/api/generations/:id` | Refresh a generation snapshot (poll fal queue + reload recovery). |
| `POST` | `/api/generations/:id/cancel` | Cancel a queued/running fal request. |
| `GET` | `/api/conversations` | List this browser’s conversations, newest first. |
| `GET` | `/api/conversations/:id` | Conversation + all of its generations. |
| `GET` | `/api/creations` | Mirrored image creations. |
| `GET` | `/media/:file` | Serves mirrored media; `?download=1&name=...` forces a download. |

Removed Agent-only routes kept as explicit errors for old clients: `POST /api/generations/:id/answer` and `POST /api/prompt/enhance`.

Validation highlights: prompt required and ≤ 2,000 chars; modes `image | edit | auto` (video → 400 `VIDEO_DISABLED`); aspect ratios `1:1, 16:9, 9:16, 4:3, 3:4, 3:2, 2:3, 21:9`; resolutions `1080p, 2K, 4K`; edit tasks require an owned image reference; uploaded references must be fal storage URLs; the resolved model must be one of the six endpoints and match the task; filenames are strictly validated; origins are allow-listed.

---

## Data model & privacy

- `ConversationRecord` — id, title, timestamps, last status, cover, modes.
- `GenerationRecord` — prompt, mode/task, `modelId`, model label, settings, status/phase, queue URLs, operations/activities (kept for UI compatibility), artifacts, reference, used models.
- `CreationRecord` — flattened image artifact with display/remote/download URLs, aspect ratio, model, source generation.

State is stored per browser in `server/data/store.json`. Generated media is mirrored into `server/data/media` and served from the API, so creations remain viewable/downloadable even after fal’s CDN URLs age out. Uploaded source images are mirrored for before/after UI and stored on fal for 7 days.

**No auth in V1.** Anyone with the same browser profile sees that workspace; changing browsers starts a new workspace. Do not run this as a multi-tenant production service without adding authentication and a real database.

---

## Testing & QA

### Automated

```powershell
npm run typecheck
npm test
npm run build
```

`npm test` runs 43 backend tests with `node:test` (compiled via `tsx`). The suites are hermetic: the HTTP smoke test spawns the API with an empty `FAL_KEY`, and the unit suite clears the key loaded from `.env`, so a real `server/.env` never causes live fal calls during tests.

- **Unit:** title truncation on word boundaries, every validation rule (prompt, mode, video rejection, task/mode pairing, aspect ratio, resolution, references, auto follow-ups), model allow-list and resolution (`resolveModel`), per-endpoint input mapping (`buildModelInput`), image dimension limits, upload MIME checks, media filename traversal guards, store round-trip/corruption recovery/dedupe, client isolation.
- **HTTP smoke:** a real server process is spawned **without** `FAL_KEY`; tests assert health metadata (including the six-model list and absence of an `agent` field), 404s, malformed JSON → `400 INVALID_JSON`, origin allow-listing, client-id requirements, empty per-browser collections, upload guards (missing file, wrong type, >10 MB), 413/415/503 mapping, video/model validation errors, removed answer/enhance routes, media serving + download disposition, and that every valid generation request reaches the expected `503 FAL_KEY_MISSING` instead of a fake success.

### Browser QA

The final interface was driven end to end in a headless browser at **1440×900, 1280×720, 1024×768, 768×1024 and 390×844**. The compiled Express API ran for real and talked to a local stand-in for fal’s queue, storage, and CDN (fixture images in place of model output; the stand-in lives outside this repository and **no mock code or mock assets ship here**). Verified in that pass, with zero console errors and no horizontal overflow at any of those viewports:

- **Home composer:** AI Image ↔ AI Edit switching swaps task, model, and placeholder; default is GPT Image 2; sidebar lists the six models; featured grid, “ARTPIECE AI” hero overlay, and honest footer copy render.
- **Direct text-to-image:** picking FLUX.1 Schnell and generating produced the real request body `{ prompt, image_size: { width: 2560, height: 1440 }, num_images: 1, output_format: "jpeg", enable_safety_checker: true }` on `fal-ai/flux/schnell`, progressed through queued → creating → completed in the workspace, and rendered the mirrored `/media/...` image.
- **Follow-up edit (Auto):** sending “Make the sky purple…” submitted to `google/nano-banana-2.1/edit` with `image_urls: [<previous result URL>]`, `aspect_ratio: "16:9"`, `resolution: "2K"`, `num_images: 1`, `output_format: "png"`, and showed the original/edited before-after slider.
- **Reload recovery:** reloading the page while another generation was queued reopened the conversation from the server, resumed polling, and finished with the image on the canvas.
- **Creations & history:** gallery cards carry IMAGE / EDIT badges, filters read All / Generated / Edits and filter correctly, lightbox opens with metadata, History lists both conversations and reopens them.
- **Edit handoff + upload:** **Edit** on a creation returned to the composer in AI Edit with Nano Banana 2.1 Edit, the reference chip, and a pre-filled refinement prompt; replacing it with an uploaded image went through `POST /api/uploads` (fal storage stand-in) and the edit request carried the uploaded `https://storage.fal.media/...` URL.
- **Failure & cancel:** a failing prompt showed “Generation failed” with the error detail, kept the prompt, and raised an error toast — no fake success; a slow run was cancelled via `PUT` on the queue cancel URL and showed “Generation cancelled”.
- **Catalog, tools, help:** the Model catalog lists all six endpoint ids; the Smart Edit tool runner opens with upload, instruction, and creation picker; Help explains setup and limits; mobile drawer, mobile workspace, and all viewports stay within the viewport width.

**Honest note:** at build time no working `FAL_KEY` was available, so live fal generation had **not** been run end to end; the request bodies above were checked against the published OpenAPI schemas for all six endpoints (explicit `image_size` values are multiples of 16, ≤ 3840 px, ≤ 3:1, and within GPT Image 2’s pixel bounds), and the missing-key path was verified against the real API (503 `FAL_KEY_MISSING`, generation disabled in the UI). **After delivery,** the owner added a real `FAL_KEY` and confirmed the image-only app worked on localhost, and the Render backend at <https://artpiece-backend.onrender.com/api/health> was verified returning `ok: true`, `falConfigured: true`, and the six-model list. Real model latency and output quality still depend on your fal account.

---

## Limitations

- **Image-only V1.** Live fal outputs use the six image endpoints only; the current key has no video access, so video generation is excluded. Request schemas follow the published OpenAPI schemas for those six endpoints, and model availability, latency, and output quality depend on your fal account.
- **Illustrative credits.** The sidebar “60 cr” chip is a static visual from the reference; billing is whatever fal charges your account. No credit accounting is implemented.
- **Illustrative catalog art.** Model thumbnails are stock placeholder imagery, not outputs of those models.
- **Single-instance JSON store.** Fine for an assignment/demo, but concurrent instances would race on `store.json`. No retention policy, pagination, or quota enforcement.
- **No accounts.** History is per browser (`localStorage` id). Clearing storage or switching devices loses access to that workspace.
- **Local disk media.** Render’s free plan resets disk on deploy/restart. Attach a persistent disk and set `DATA_DIR` for durability.
- **Polling, not push.** Progress can lag a few seconds; retries are conservative to avoid rate limits.
- **No video.** Video generation is intentionally out of scope for this build.

---

## V2 path

- **Supabase (or Postgres) adapter:** same store interface (`listConversations`, `saveGeneration`, `saveCreation`, …) backed by tables with `user_id` ownership and RLS. Store mirrored media in Supabase Storage and hand the UI signed/public URLs. Add Supabase Auth for real accounts, then drop the `X-Client-Id` partition.
- **Realtime:** Supabase Realtime or SSE instead of client polling, plus fal webhooks for terminal events.
- **Billing meter:** track per-generation fal cost and model, reconcile against fal usage, replace the illustrative credit chip with real quota.
- **Production hardening:** rate limits, upload virus scanning, media lifecycle cleanup, structured logs/metrics, pagination, end-to-end tests with a fal test account, and asset licensing.

---

## Deployment

### 1. Backend → Render

1. Push this repository to GitHub.
2. Render → **New → Blueprint**, select the repo (the included `render.yaml` defines `artpiece-ai-api`), or create a Web Service manually with **root directory** `server`.
3. Build command: `npm ci --include=dev && npm run build`; start command: `npm start`; health check: `/api/health`.
4. Set environment variables:
   - `FAL_KEY` — your fal key. Server-side env var only; never put it in client code or `VITE_*` variables.
   - `CLIENT_ORIGIN` — optional extra allowed browser origins, comma-separated (preview deployments). `https://artpiece-six.vercel.app` is already allowed by default.
   - `NODE_VERSION` — `22.22.0` (or newer).
5. Deploy and confirm `GET https://<service>.onrender.com/api/health` returns `ok: true`, `falConfigured: true`, and the six-model `models` array.

> **Persistence:** the free plan uses an ephemeral filesystem, so history resets on restart/deploy. For durable history use a paid instance, attach a disk at `/var/data`, and set `DATA_DIR=/var/data`.

### 2. Frontend → Vercel

1. Import the repo in Vercel with either Root Directory = `client` or the repo root; the committed `vercel.json` (also at `client/vercel.json`) auto-detects the working directory and builds `client/dist`. Clear any manual Build & Development overrides in Vercel settings. See [SETUP.md §5](SETUP.md#5-deploy-the-frontend-to-vercel) for the config and fixes for `npm ci`, `client/client/package.json`, and missing `../data/catalog` errors.
2. The production build already points at the live API via `client/.env.production` (`VITE_API_URL=https://artpiece-backend.onrender.com`). To use a different API, set `VITE_API_URL` in the Vercel project env (no trailing slash) — host env overrides the committed default. Do **not** add `FAL_KEY` here; it is server-side only.
3. Deploy. The live frontend origin `https://artpiece-six.vercel.app` is allowed by the backend's default origins; for preview deployments, add each preview origin to `CLIENT_ORIGIN` on Render and redeploy the API. Setting `CLIENT_ORIGIN=*` disables the origin allow-list — acceptable only for a short-lived demo.

### 3. Smoke test after deploy

- Open the frontend: hero and model cards render; no setup banner.
- Generate a small image with FLUX.1 Schnell (fastest/cheapest); watch progress, then download it.
- Refresh mid-generation: the conversation reopens and polling resumes.
- Create an edit with a before/after slider; reopen it from **History**; confirm it appears in **My Creations**.

---

## Design tokens (for reviewers)

| Token | Value |
| --- | --- |
| Page background | `#07060a` with violet/rose radial glows |
| Sidebar | `#0b0a0f` |
| Surface / card | `#15131b` with `rgba(255,255,255,0.075)` borders |
| Accent | `#f0448f` → `#ff2f8f`; gradient CTA to warm coral |
| Text | White at 100 / 70 / 45% opacity |
| Display type | Plus Jakarta Sans Variable, 700–800 weight, -0.045em tracking |
| Sidebar width | `clamp(186px, 14.4vw, 222px)` |
| Featured grid | `1.52fr repeat(4, 1fr)` on desktop |
| Radii | 11–20 px (cards, inputs, modals) |

---

## Assets & attribution

- **Photography:** the placeholder images bundled in `client/public/assets` were sourced from **Unsplash** as free-to-use stock under the [Unsplash License](https://unsplash.com/license). Individual photo IDs/authors were not recorded during the build; replace these with licensed brand assets (or add full attribution) before a commercial launch.
- **Icons:** [Lucide](https://lucide.dev) — ISC License.
- **Typeface:** Plus Jakarta Sans via `@fontsource` — SIL Open Font License 1.1.
- **Reference:** the layout is a study of the supplied dashboard screenshot. The original brand and artwork belong to their respective owners; ArtPiece is an independent assignment implementation.

---

## Reviewer quick start

1. `npm run install:all`
2. Add `FAL_KEY` to `server/.env` as a plain `FAL_KEY=...` line.
3. `npm run dev` → <http://localhost:5173>.
4. Try: “A neon koi fish swimming through clouds, cinematic, ultra detailed” → Generate → download the result → **Edit** → compare before/after → send a follow-up on **Auto** → reopen from **History**.

No key? The app still boots and clearly explains what is disabled — nothing is simulated.
