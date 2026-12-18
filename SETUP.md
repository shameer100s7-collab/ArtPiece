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
| `CLIENT_ORIGIN` | In production | localhost origins | Comma-separated extra browser origins allowed to call the API, e.g. your Vercel URL. `http://localhost:5173` and `:4173` are always allowed. |
| `DATA_DIR` | No | `server/data` | Where `store.json` and mirrored media are written. Use a persistent disk path in production. |
| `FAL_REQUEST_TIMEOUT_MS` | No | `60000` | Timeout for a single fal queue HTTP call (submit / status / result). |

`FAL_KEY` must be a **plain line**, with no `export` prefix and no quotes or spaces around `=`:

```dotenv
FAL_KEY=fal_sk_your_key_here
```

### Client — `client/.env.local` (local) or Vercel env (production)

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `VITE_API_URL` | In production | empty (Vite proxy) | Absolute backend origin, e.g. `https://artpiece-backend.onrender.com`. Leave empty locally; Vite proxies `/api` and `/media` to `http://localhost:8787`. |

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

1. Import the repo in Vercel. Keep the **root directory** as the repository root (do **not** set it to `client`).
2. Vercel reads the root `vercel.json`:

   ```json
   {
     "framework": "vite",
     "installCommand": "npm install --prefix client --include=dev --no-audit --no-fund",
     "buildCommand": "npm run build --prefix client",
     "outputDirectory": "client/dist"
   }
   ```

3. Add the environment variable:
   - `VITE_API_URL` = `https://artpiece-backend.onrender.com` (no trailing slash).
4. Deploy. Copy the resulting frontend domain.
5. Go back to Render → the API service → add that domain to `CLIENT_ORIGIN` (comma-separate multiple origins), then redeploy the API. Without this, the browser receives `403 ORIGIN_NOT_ALLOWED`.
6. For Vercel preview deployments, add each preview origin to `CLIENT_ORIGIN`, or use a stable production alias.

### Fixing `npm ci` build errors on Vercel

If Vercel shows:

```text
npm error The `npm ci` command can only install with an existing package-lock.json
```

the repo does not contain `client/package-lock.json` at that commit. The `vercel.json` in this project uses `npm install --prefix client` instead, which works with or without a committed lockfile. This exact install-and-build flow was verified from a clean copy with no `client/package-lock.json` (`138 packages` installed, Vite build succeeded).

If you prefer reproducible `npm ci` builds, commit `client/package-lock.json` and change `installCommand` back to `npm ci --prefix client`. Do not commit `server/.env` or any file containing `FAL_KEY`.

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
| Vercel build fails on `npm ci` | See section 5 — the included `vercel.json` already uses `npm install`. |

---

## 8. Security notes

- `FAL_KEY` is read only by the Express server. It is never bundled into client code.
- `server/.env` and `.env.*` are git-ignored; only `.env.example` (with an empty key) is committed.
- If a key is ever pasted into a tracked file, rotate it immediately and restore the placeholder.
- `X-Client-Id` partitions browser history but is **not authentication**. Add real accounts before multi-tenant use.
