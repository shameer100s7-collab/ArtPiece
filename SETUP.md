# ArtPiece — Setup & Deployment

ArtPiece is a React + Vite frontend and an Express + TypeScript API that calls six fal image models directly. This file covers local setup, environment variables, and deploying the API to Render and the frontend to Vercel. For architecture and design notes see [README.md](README.md); for the assignment write-up see [WRITEUP.md](WRITEUP.md).

> **Scope:** Version 1 is image-only. It uses six endpoints: `fal-ai/flux/schnell`, `fal-ai/flux/dev`, `google/nano-banana-2.1`, `openai/gpt-image-2`, `google/nano-banana-2.1/edit`, `openai/gpt-image-2/edit`. Video models are intentionally not included, and the current fal key does not have video access.

---

## 1. Prerequisites

- **Node.js ≥ 22.22.0** (required by the pinned `@fal-ai/client` used for reference-image uploads). Node 24 LTS also works.
- **npm 10+**.
- A **fal API key** with access to the six image endpoints and file storage upload: <https://fal.ai/dashboard/keys>.

Check your versions:

```powershell
node --version   # v22.22.0 or newer
npm --version
```

---

## 2. Environment variables

### Server — `server/.env`

Copy the example file and fill it in:

```powershell
Copy-Item server/.env.example server/.env
```

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `FAL_KEY` | **Yes** (for generation) | — | fal API key. Server-side only; never exposed to the browser or committed. |
| `PORT` | No | `8787` | Port the Express API listens on. |
| `CLIENT_ORIGIN` | No | localhost + live Vercel origin | Comma-separated extra browser origins allowed to call the API (e.g. Vercel preview URLs). `http://localhost:5173` / `:4173` and `https://artpiece-six.vercel.app` are built in. |
| `DATA_DIR` | No | `server/data` | Where `store.json` and mirrored media are written. Use a persistent disk path in production. |
| `FAL_REQUEST_TIMEOUT_MS` | No | `60000` | Timeout for a single fal queue HTTP call (submit / status / result). |

`FAL_KEY` must be a **plain line**, with no `export` prefix and no quotes or spaces around `=`:

```dotenv
FAL_KEY=fal_sk_your_key_here
```

### Client — `client/.env.local` (local), `client/.env.production` (build default), or Vercel env

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `VITE_API_URL` | No | production build: `https://artpiece-backend.onrender.com` (`client/.env.production`); dev: empty (Vite proxy) | Absolute backend origin. Leave empty locally so Vite proxies `/api` and `/media` to `http://localhost:8787`. A Vercel env var overrides the committed production default. |

**Never put `FAL_KEY` in a `VITE_*` variable or any client file.** Anything prefixed with `VITE_` is bundled into the browser.

---

## 3. Run locally

```powershell
cd ArtPiece
npm run install:all          # installs root, client, and server dependencies
Copy-Item server/.env.example server/.env
# edit server/.env and set FAL_KEY=...
npm run dev                  # API on :8787, Vite on :5173
```

Open <http://localhost:5173>.

Without a valid `FAL_KEY`, the app still loads: the setup banner appears, browsing and drafts work, and **Generate is disabled**. Nothing is simulated.

Useful commands:

| Command | What it does |
| --- | --- |
| `npm run dev` | API (`tsx watch`) + Vite dev server together. |
| `npm run typecheck` | TypeScript check for client and server. |
| `npm test` | Backend unit + HTTP integration tests (`node:test`). |
| `npm run build` | Builds `client/dist` and `server/dist`. |
| `npm start` | Runs the compiled API (`server/dist/index.js`). |

---

## 4. Deploy the backend to Render

The included `render.yaml` defines a service named `artpiece-ai-api`.

1. Push the repository to GitHub.
2. Render → **New → Blueprint**, select the repo (or create a Web Service manually with **root directory** `server`).
3. Build command: `npm ci --include=dev && npm run build` (or `npm install --include=dev && npm run build` if `server/package-lock.json` is not committed).
4. Start command: `npm start`; health check: `/api/health`.
5. Set environment variables:
   - `FAL_KEY` — your fal key (server-side secret).
   - `CLIENT_ORIGIN` — your Vercel URL(s), comma-separated, e.g. `https://artpiece.vercel.app`.
   - `NODE_VERSION` — `22.22.0` or newer.
6. Deploy, then confirm:

```powershell
curl.exe https://artpiece-backend.onrender.com/api/health
```

Expected: `ok: true`, `falConfigured: true`, and six entries in `models`.

> **Live backend:** <https://artpiece-backend.onrender.com> — verified healthy with `falConfigured: true` and all six models.
>
> **Persistence:** Render's free plan has an ephemeral filesystem, so history and mirrored media reset on restart/deploy. For durable data, attach a disk at `/var/data` and set `DATA_DIR=/var/data`.

---

## 5. Deploy the frontend to Vercel

1. Import the repo in Vercel. Either **Root Directory** setting works — `client` (recommended) or the repo root — because the committed `vercel.json` (duplicated at `client/vercel.json`) detects where it is running:

   ```json
   {
     "framework": "vite",
     "installCommand": "if [ -f client/package.json ]; then npm install --prefix client --include=dev --no-audit --no-fund; else npm install --include=dev --no-audit --no-fund; fi",
     "buildCommand": "if [ -f client/package.json ]; then npm run build --prefix client && rm -rf dist && cp -r client/dist dist; else npm run build; fi",
     "outputDirectory": "dist"
   }
   ```

   - **Root Directory = `client`:** commands run inside `client/`; the `else` branches install and build the Vite app and emit `client/dist`.
   - **Root Directory = repo root:** the `client/package.json` test is true; commands target `client/` and copy the build to `dist/`.
   - Both flows were verified from a clean copy of the tracked files (install, TypeScript check, Vite build, `dist/index.html` emitted).
2. In Vercel → **Settings → Build & Development Settings**, clear any manual Install/Build/Output overrides and keep Framework Preset `Vite`, so the committed config is used.
3. The production build is already wired to the Render API by the committed `client/.env.production` (`VITE_API_URL=https://artpiece-backend.onrender.com`). Optionally set `VITE_API_URL` in the Vercel project env to override it (no trailing slash).
4. Deploy. The production frontend origin `https://artpiece-six.vercel.app` is allowed by the API's built-in defaults with no Render env change needed.
5. For Vercel preview deployments, add each preview origin to `CLIENT_ORIGIN` on Render (comma-separated) and redeploy the API. Otherwise previews receive `403 ORIGIN_NOT_ALLOWED`.

### Fixing Vercel build errors

| Log shows | Cause | Fix |
| --- | --- | --- |
| `Could not read package.json: .../client/client/package.json` (`ENOENT`) | Root Directory is `client`, so the working directory is already `client/`; `--prefix client` then looks for `client/client`. | Use the updated `vercel.json` / `client/vercel.json` above (auto-detects), or set Root Directory to the repo root. |
| `The npm ci command can only install with an existing package-lock.json` | The old `vercel.json` or a manual dashboard override ran `npm ci --prefix client`. | Clear dashboard overrides and use the committed config (`npm install`, not `npm ci --prefix`). |
| `Cannot find module '../data/catalog'` (`TS2307`) | An old `data/` pattern in `.gitignore` also ignored `client/src/data/catalog.ts`, so it was missing from GitHub. | Fixed: runtime paths are anchored (`server/data/`, `/data/`) and `client/src/data/catalog.ts` is tracked. Make sure the commit includes it. |

Do not commit `server/.env` or any file containing `FAL_KEY`.

---

## 6. Production smoke test

1. Open the Vercel URL: hero, sidebar, and six model cards render; no setup banner.
2. Generate a small image with **FLUX.1 Schnell**; watch queued → creating → completed.
3. Refresh mid-generation: the conversation reopens and polling resumes.
4. Create an edit (or send a follow-up on **Auto**) and check the before/after slider.
5. Confirm the result appears in **My Creations** and **History**.
6. Download an image and confirm the filename starts with `artpiece-`.

---

## 7. Troubleshooting

| Symptom | Fix |
| --- | --- |
| `503 FAL_KEY_MISSING` | `server/.env` has no usable `FAL_KEY`. Use a plain `FAL_KEY=...` line and restart the API. On Render, set it as a server-side env var. |
| `502 FAL_AUTH_FAILED` | The key is invalid or revoked. Rotate it at <https://fal.ai/dashboard/keys> and restart. |
| `403 FAL_FORBIDDEN` | The key does not have access to that model. Check model permissions; video models are not part of this build. |
| `403 ORIGIN_NOT_ALLOWED` in the browser | Add the exact frontend origin to `CLIENT_ORIGIN` on Render and redeploy. Include `https://` and no trailing slash. |
| Generate button disabled with a setup banner | The client cannot reach `/api/health` or the API reports `falConfigured: false`. Check `VITE_API_URL`, the Render service, and the key. |
| Render API takes ~30–60 s to respond | Free instances spin down when idle; the first request wakes the service. |
| History disappears after a Render redeploy | The free filesystem is ephemeral. Attach a disk and set `DATA_DIR`. |
| Vercel build fails on `npm ci` / `client/client/package.json` / missing `../data/catalog` | See section 5 — use the committed auto-detecting `vercel.json` and clear dashboard overrides. |

---

## 8. Security notes

- `FAL_KEY` is read only by the Express server. It is never bundled into client code.
- `server/.env` and `.env.*` are git-ignored; only `.env.example` (with an empty key) is committed.
- If a key is ever pasted into a tracked file, rotate it immediately and restore the placeholder.
- `X-Client-Id` partitions browser history but is **not authentication**. Add real accounts before multi-tenant use.
