import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, describe, it } from "node:test";

// End-to-end HTTP smoke tests against a real server process started WITHOUT FAL_KEY.
// They verify the API contract, validation, client scoping and error mapping without
// making any network calls to fal.

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 8900 + Math.floor(Math.random() * 400);
const BASE = `http://127.0.0.1:${PORT}`;
const CLIENT_A = "client-aaaaaaaa-1111";
const CLIENT_B = "client-bbbbbbbb-2222";

let child: ChildProcess;
let dataDir: string;
let serverLog = "";

async function waitForHealth(timeoutMs = 25_000): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (child.exitCode !== null) {
      throw new Error(`Server exited early with code ${child.exitCode}.\n${serverLog}`);
    }
    try {
      const response = await fetch(`${BASE}/api/health`);
      if (response.ok) return;
    } catch {
      // Server is still booting.
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Server did not become healthy in ${timeoutMs} ms.\n${serverLog}`);
}

function headers(clientId: string | null = CLIENT_A, extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Content-Type": "application/json",
    ...(clientId ? { "X-Client-Id": clientId } : {}),
    ...extra,
  };
}

async function postJson(pathname: string, body: unknown, clientId: string | null = CLIENT_A) {
  const response = await fetch(`${BASE}${pathname}`, {
    method: "POST",
    headers: headers(clientId),
    body: JSON.stringify(body),
  });
  const json = (await response.json()) as Record<string, any>;
  return { status: response.status, json };
}

async function getJson(pathname: string, clientId: string | null = CLIENT_A) {
  const response = await fetch(`${BASE}${pathname}`, { headers: clientId ? { "X-Client-Id": clientId } : {} });
  const json = (await response.json()) as Record<string, any>;
  return { status: response.status, json };
}

function expectError(
  result: { status: number; json: Record<string, any> },
  status: number,
  code: string,
  messagePattern?: RegExp,
): void {
  assert.equal(result.status, status, `unexpected status, body: ${JSON.stringify(result.json)}`);
  assert.equal(result.json.error?.code, code);
  assert.equal(typeof result.json.error?.message, "string");
  if (messagePattern) assert.match(result.json.error.message, messagePattern);
}

before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "artpiece-api-test-"));
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PORT: String(PORT),
    DATA_DIR: dataDir,
    FAL_KEY: "",
    CLIENT_ORIGIN: "http://allowed.example",
    NODE_ENV: "test",
  };
  child = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], {
    cwd: serverRoot,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout?.on("data", (chunk) => {
    serverLog += String(chunk);
  });
  child.stderr?.on("data", (chunk) => {
    serverLog += String(chunk);
  });
  await waitForHealth();
});

after(() => {
  if (child && child.exitCode === null) child.kill();
  if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true });
});

describe("health & routing", () => {
  it("reports the six allowed models and an unconfigured fal key", async () => {
    const { status, json } = await getJson("/api/health", null);
    assert.equal(status, 200);
    assert.equal(json.ok, true);
    assert.equal(json.falConfigured, false);
    assert.deepEqual(
      json.models.map((model: { id: string }) => model.id),
      [
        "fal-ai/flux/schnell",
        "fal-ai/flux/dev",
        "google/nano-banana-2.1",
        "openai/gpt-image-2",
        "google/nano-banana-2.1/edit",
        "openai/gpt-image-2/edit",
      ],
    );
    assert.equal(json.agent, undefined);
    assert.equal(json.storage, "json-file");
    assert.ok(!Number.isNaN(Date.parse(json.serverTime)));
  });

  it("returns JSON 404s for unknown API and non-API routes", async () => {
    const api = await getJson("/api/does-not-exist");
    expectError(api, 404, "NOT_FOUND", /API route not found/);
    const root = await getJson("/nope", null);
    expectError(root, 404, "NOT_FOUND");
  });

  it("answers malformed JSON bodies with a 400 instead of a 500", async () => {
    const response = await fetch(`${BASE}/api/generations`, {
      method: "POST",
      headers: headers(),
      body: "{prompt: not-json}",
    });
    const json = (await response.json()) as Record<string, any>;
    expectError({ status: response.status, json }, 400, "INVALID_JSON", /valid JSON/);
  });

  it("enforces the origin allow-list", async () => {
    const blocked = await fetch(`${BASE}/api/health`, { headers: { Origin: "http://evil.example" } });
    assert.equal(blocked.status, 403);
    const blockedBody = (await blocked.json()) as Record<string, any>;
    assert.equal(blockedBody.error.code, "ORIGIN_NOT_ALLOWED");

    const allowed = await fetch(`${BASE}/api/health`, { headers: { Origin: "http://allowed.example" } });
    assert.equal(allowed.status, 200);
    assert.equal(allowed.headers.get("access-control-allow-origin"), "http://allowed.example");

    const local = await fetch(`${BASE}/api/health`, { headers: { Origin: "http://localhost:5173" } });
    assert.equal(local.status, 200);

    const production = await fetch(`${BASE}/api/health`, {
      headers: { Origin: "https://artpiece-six.vercel.app" },
    });
    assert.equal(production.status, 200);
    assert.equal(production.headers.get("access-control-allow-origin"), "https://artpiece-six.vercel.app");
  });
});

describe("client id requirements", () => {
  it("rejects missing and malformed X-Client-Id headers", async () => {
    expectError(await getJson("/api/conversations", null), 400, "CLIENT_ID_REQUIRED");
    expectError(await getJson("/api/conversations", "short"), 400, "CLIENT_ID_REQUIRED");
    expectError(await getJson("/api/conversations", "has spaces in it"), 400, "CLIENT_ID_REQUIRED");
    expectError(await postJson("/api/generations", { prompt: "Hi", mode: "image" }, null), 400, "CLIENT_ID_REQUIRED");
  });

  it("returns empty, client-scoped collections for a fresh browser", async () => {
    assert.deepEqual((await getJson("/api/conversations")).json, { conversations: [] });
    assert.deepEqual((await getJson("/api/creations")).json, { creations: [] });
    expectError(await getJson("/api/conversations/conv-missing"), 404, "CONVERSATION_NOT_FOUND", /not found/i);
    expectError(await getJson("/api/generations/gen-missing"), 404, "GENERATION_NOT_FOUND");
    expectError(await postJson("/api/generations/gen-missing/cancel", {}), 404, "GENERATION_NOT_FOUND");
    // A different browser id sees its own (also empty) workspace.
    assert.deepEqual((await getJson("/api/conversations", CLIENT_B)).json, { conversations: [] });
    assert.deepEqual((await getJson("/api/creations", CLIENT_B)).json, { creations: [] });
  });
});

describe("generation validation", () => {
  it("validates the prompt before calling fal", async () => {
    expectError(await postJson("/api/generations", { prompt: "", mode: "image" }), 400, "VALIDATION_ERROR", /Write a prompt/);
    expectError(
      await postJson("/api/generations", { prompt: "word ".repeat(500), mode: "image" }),
      400,
      "VALIDATION_ERROR",
      /2000 characters/,
    );
  });

  it("validates mode, task, settings and references", async () => {
    expectError(await postJson("/api/generations", { prompt: "A poster", mode: "audio" }), 400, "VALIDATION_ERROR");
    expectError(
      await postJson("/api/generations", { prompt: "A poster", mode: "image", settings: { aspectRatio: "7:3" } }),
      400,
      "VALIDATION_ERROR",
      /aspect ratio/,
    );
    expectError(
      await postJson("/api/generations", { prompt: "A poster", mode: "image", settings: { resolution: "8K" } }),
      400,
      "VALIDATION_ERROR",
      /Unsupported resolution/,
    );
    expectError(
      await postJson("/api/generations", { prompt: "A clip", mode: "video", settings: { resolution: "1080p" } }),
      400,
      "VIDEO_DISABLED",
      /Video generation is not part of this build/,
    );
    expectError(
      await postJson("/api/generations", { prompt: "A poster", mode: "image", modelId: "gpt-image-2-5-flare" }),
      400,
      "MODEL_NOT_ALLOWED",
      /Unknown model/,
    );
    expectError(await postJson("/api/generations", { prompt: "Make it pop", mode: "edit" }), 400, "VALIDATION_ERROR");
    expectError(
      await postJson("/api/generations", { prompt: "More", mode: "auto" }),
      400,
      "VALIDATION_ERROR",
      /follow-up/,
    );
    expectError(
      await postJson("/api/generations", {
        prompt: "Edit this",
        mode: "edit",
        reference: { type: "upload", url: "https://example.com/image.png" },
      }),
      400,
      "VALIDATION_ERROR",
      /POST \/api\/uploads/,
    );
  });

  it("returns 503 FAL_KEY_MISSING for valid requests when fal is not configured", async () => {
    const image = await postJson("/api/generations", {
      prompt: "A cinematic poster of a lone astronaut on a neon-lit highway",
      mode: "image",
      task: "text-to-image",
      modelId: "openai/gpt-image-2",
      settings: { aspectRatio: "3:2", resolution: "4K" },
    });
    expectError(image, 503, "FAL_KEY_MISSING", /FAL_KEY/);
  });

  it("reports 404 for answers and cancels on unknown generations", async () => {
    expectError(await postJson("/api/generations/gen-x/answer", {}), 404, "GENERATION_NOT_FOUND");
    expectError(await postJson("/api/generations/gen-x/cancel", {}), 404, "GENERATION_NOT_FOUND");
  });
});

describe("prompt enhancement", () => {
  it("is disabled because this build uses direct image models", async () => {
    expectError(
      await postJson("/api/prompt/enhance", { idea: "A poster", mode: "audio" }),
      400,
      "VALIDATION_ERROR",
      /Mode must be image/,
    );
    expectError(
      await postJson("/api/prompt/enhance", { idea: "x".repeat(2001), mode: "image" }),
      400,
      "VALIDATION_ERROR",
      /2000/,
    );
    expectError(
      await postJson("/api/prompt/enhance", { idea: "A poster of a koi fish", mode: "image" }),
      503,
      "ENHANCE_UNAVAILABLE",
    );
  });
});

describe("uploads", () => {
  function formWith(buffer: Buffer, type: string, name = "reference.png") {
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(buffer)], { type }), name);
    return form;
  }

  it("requires a file and an image MIME type", async () => {
    const missing = await fetch(`${BASE}/api/uploads`, {
      method: "POST",
      headers: { "X-Client-Id": CLIENT_A },
      body: new FormData(),
    });
    expectError({ status: missing.status, json: (await missing.json()) as Record<string, any> }, 400, "FILE_REQUIRED");

    const wrongType = await fetch(`${BASE}/api/uploads`, {
      method: "POST",
      headers: { "X-Client-Id": CLIENT_A },
      body: formWith(Buffer.from("hello"), "text/plain", "notes.txt"),
    });
    expectError(
      { status: wrongType.status, json: (await wrongType.json()) as Record<string, any> },
      415,
      "UNSUPPORTED_FILE_TYPE",
    );
  });

  it("rejects files larger than 10 MB", async () => {
    const oversized = await fetch(`${BASE}/api/uploads`, {
      method: "POST",
      headers: { "X-Client-Id": CLIENT_A },
      body: formWith(Buffer.alloc(10 * 1024 * 1024 + 32, 1), "image/png"),
    });
    assert.equal(oversized.status, 413);
    const body = (await oversized.json()) as Record<string, any>;
    assert.equal(body.error.code, "FILE_TOO_LARGE");
  });

  it("validates images before trying to upload them to fal", async () => {
    const valid = await fetch(`${BASE}/api/uploads`, {
      method: "POST",
      headers: { "X-Client-Id": CLIENT_A },
      body: formWith(Buffer.from("89504e470d0a1a0a", "hex"), "image/png"),
    });
    expectError({ status: valid.status, json: (await valid.json()) as Record<string, any> }, 503, "FAL_KEY_MISSING");
  });
});

describe("mirrored media", () => {
  it("rejects unsafe filenames and reports missing files", async () => {
    const unsafe = await fetch(`${BASE}/media/bad..name.png`);
    assert.equal(unsafe.status, 400);
    const missing = await fetch(`${BASE}/media/does-not-exist.png`);
    assert.equal(missing.status, 404);
    const body = (await missing.json()) as Record<string, any>;
    assert.equal(body.error.code, "MEDIA_NOT_FOUND");
  });

  it("serves stored files and supports download mode", async () => {
    const filename = "artifact-test-image.png";
    fs.writeFileSync(path.join(dataDir, "media", filename), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    const inline = await fetch(`${BASE}/media/${filename}`);
    assert.equal(inline.status, 200);
    assert.equal(inline.headers.get("cross-origin-resource-policy"), "cross-origin");
    assert.match(inline.headers.get("content-type") ?? "", /image\/png/);

    const download = await fetch(`${BASE}/media/${filename}?download=1&name=my-poster.png`);
    assert.equal(download.status, 200);
    assert.match(download.headers.get("content-disposition") ?? "", /attachment/i);
    assert.match(download.headers.get("content-disposition") ?? "", /my-poster\.png/);
  });
});
