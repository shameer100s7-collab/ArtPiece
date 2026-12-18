# ArtPiece — One-Page Write-up

## The problems I focused on

**1. AI demos are usually dishonest.** Most dashboard mockups show fake progress bars and canned results. I wanted a workspace where every image is a real fal queue call and every state is visible: key missing, queued, creating, completed, failed, cancelled. If the key is absent, Generate is disabled and the UI says why.

**2. Model choice is meaningless without context.** The six allowed endpoints behave differently and accept different inputs. The product needed to make that legible — model names, the exact endpoint being called, sensible defaults, and an explanation of what each model is for — without turning the composer into a settings panel.

**3. The real creative loop is iteration, not one-shot prompting.** People generate, then refine. The workspace therefore treats editing as a first-class mode: follow-up messages, an Auto mode that reuses the latest image, a before/after comparison, and an Edit handoff from any saved creation.

**4. Keys and work are easy to lose.** A browser-side key or a refresh that kills a running generation destroys trust. The key stays on the server, queue URLs are persisted, and reloading a conversation resumes polling.

## Features I chose and why

- **One composer, two modes.** AI Image and AI Edit share the same prompt surface. Switching modes swaps the task, model, and placeholder, so the mental model stays simple.
- **Six models plus Auto.** Auto resolves to FLUX.1 Schnell for text-to-image and Nano Banana 2.1 Edit for edits. Explicit choices are respected; anything outside the allow-list is rejected with `MODEL_NOT_ALLOWED`.
- **Direct fal queue REST, no agent layer.** Predictable input mapping, transparent request bodies, strict queue-URL validation, and no orchestration surface that hides what is being called. `@fal-ai/client` is used only for reference-image storage uploads.
- **A real workspace.** Two columns: canvas and conversation. Queue position, elapsed time, cancel, artifact switcher, full screen, download, copy prompt, and an original/edited slider for edits.
- **Follow-ups that make sense.** Auto · refine latest, New image, or Edit attached — with the resulting request shown as a normal conversation turn.
- **Library and history.** Creations are mirrored to the server so they remain downloadable after fal's CDN URLs expire; History reopens the full conversation. Filters distinguish generated images from edits.
- **Shortcuts, not magic.** Templates, tool tiles, and featured tools pre-fill a prompt, mode, model, and settings. They do not claim to run a different pipeline.
- **Honest limits.** The credit chip and catalog thumbnails are labelled illustrative. There is no fake billing, no fake video, and no simulated success.
- **Image-only V1.** The current fal key has no video access, and the assignment's six-model list is image-only. Shipping a focused image workspace was more credible than shipping a broken video tab.

## What I left for Version 2

- **Accounts and real persistence.** Replace the per-browser `X-Client-Id` with authentication, Postgres/Supabase, per-user storage, and retention policies.
- **Billing that matches fal.** The “60 cr” chip is decorative; V2 would meter actual per-generation cost and expose usage per key.
- **Push instead of polling.** fal webhooks or SSE for terminal events, with polling as a fallback.
- **Deeper editing.** Mask/inpainting, multiple reference images, seed control, batch generation, and upscaling as a distinct pipeline rather than a prompt preset.
- **Prompt assistance.** An LLM-backed prompt enhancer, deliberately removed in V1 because it would add a model outside the six-endpoint allow-list.
- **Video, when access allows.** A future version could add a text-to-video endpoint (for example FLUX 3) once the key and budget support it; it is explicitly out of scope here.

## What I learned

- **The queue is easy; trust is the product.** Persisting request IDs and queue URLs, resuming after reload, mapping fal errors to readable messages, and never faking success took more care than the initial generation call.
- **Schema differences are where integrations break.** FLUX and GPT Image take explicit `image_size` objects while Nano Banana takes `aspect_ratio` + `resolution`; GPT Image adds pixel and multiple-of-16 constraints. Checking the published OpenAPI schemas and testing every aspect/resolution combination caught issues a “looks fine” demo would have missed.
- **Deployment is part of the feature.** A `data/` ignore rule silently hid `client/src/data/catalog.ts` from Git, and Vercel's Root Directory vs `--prefix client` mismatch broke the install; CORS allow-listing broke the first cross-origin request; Render's free disk forgets history. Testing the build from a clean copy of the tracked files, not just the working folder, caught what “works on my machine” hid.
- **Test the unhappy paths.** A local fal stand-in let me exercise failure, cancellation, slow runs, reload recovery, and uploads without spending credits. Keeping that stand-in out of the repository preserved the honesty of the final build.
- **Restraint wins.** Six direct models, one clear composer, and explicit limits produced a more convincing product than a broader feature list with hidden caveats.
