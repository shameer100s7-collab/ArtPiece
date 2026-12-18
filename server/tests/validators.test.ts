import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { config } from "../src/config.js";
import { FalServiceError, MODEL_CATALOG, buildModelInput, imageDimensions, resolveModel } from "../src/falModels.js";
import { isAllowedUploadMime, isSafeMediaFilename } from "../src/media.js";
import { GenerationService, makeTitle } from "../src/service.js";
import { FileStore } from "../src/store.js";
import type { ConversationRecord, CreationRecord, GenerationRecord } from "../src/types.js";

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

after(async () => {
  // FileStore persists asynchronously on a serialized chain; let pending writes settle
  // before deleting the temporary directories so no stray ENOENT warnings are logged.
  await new Promise((resolve) => setTimeout(resolve, 200));
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// These tests run without FAL_KEY. Every invalid request must be rejected by validation
// *before* the server tries to talk to fal, so no network access is involved.
// config.ts loads server/.env on import, so clear the already-captured key too: a
// developer's real .env must never turn the missing-key unit test into a live fal call.
delete process.env.FAL_KEY;
config.falKey = "";

function expectServiceError(
  fn: () => Promise<unknown>,
  expected: { statusCode: number; code: string; message?: RegExp },
): Promise<void> {
  return fn().then(
    () => assert.fail(`Expected FalServiceError ${expected.code}, but the call resolved.`),
    (error: unknown) => {
      assert.ok(error instanceof FalServiceError, `Expected FalServiceError, got: ${String(error)}`);
      assert.equal(error.code, expected.code);
      assert.equal(error.statusCode, expected.statusCode);
      if (expected.message) assert.match(error.message, expected.message);
    },
  );
}

describe("makeTitle", () => {
  it("keeps short prompts untouched", () => {
    assert.equal(makeTitle("  A neon   koi fish  "), "A neon koi fish");
  });

  it("returns a fallback for empty prompts", () => {
    assert.equal(makeTitle("   "), "Untitled creation");
  });

  it("cuts long prompts on a word boundary with an ellipsis", () => {
    const title = makeTitle(
      "Launch teaser for a sci-fi film, request approval before spending credits on the final render",
      64,
    );
    assert.ok(title.length <= 64, `title was ${title.length} characters`);
    assert.ok(title.endsWith("…"));
    assert.ok(!/\s…$/.test(title));
    // Never ends in the middle of a word.
    const lastWord = title.slice(0, -1).split(" ").at(-1) ?? "";
    assert.ok(
      "Launch teaser for a sci-fi film, request approval before spending credits on the final render".includes(
        `${lastWord} `,
      ),
    );
  });

  it("strips trailing punctuation before the ellipsis", () => {
    const title = makeTitle("Create a cinematic poster of a lone astronaut, stranded, and waiting…", 40);
    assert.ok(!/[,.;:!?–—-]…$/.test(title), `unexpected punctuation in "${title}"`);
  });

  it("falls back to a hard cut for very long unbroken text", () => {
    const title = makeTitle("x".repeat(200), 32);
    assert.equal(title, `${"x".repeat(31)}…`);
  });
});

describe("GenerationService validation", () => {
  const store = new FileStore(makeTempDir("artpiece-validate-"));
  const service = new GenerationService(store);
  const clientId = "test-client-0001";

  function create(body: Record<string, unknown>) {
    return service.createGeneration(clientId, body as never);
  }

  it("rejects missing or empty prompts", async () => {
    await expectServiceError(() => create({ prompt: "   ", mode: "image" }), {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      message: /Write a prompt/,
    });
    await expectServiceError(() => service.createGeneration(clientId, null as never), {
      statusCode: 400,
      code: "VALIDATION_ERROR",
    });
  });

  it("rejects prompts longer than 2000 characters", async () => {
    await expectServiceError(() => create({ prompt: "a".repeat(2001), mode: "image" }), {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      message: /2000/,
    });
  });

  it("rejects unknown modes", async () => {
    await expectServiceError(() => create({ prompt: "A poster", mode: "audio" }), {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      message: /image, edit, or auto/,
    });
  });

  it("rejects video mode and video tasks", async () => {
    await expectServiceError(() => create({ prompt: "A clip", mode: "video" }), {
      statusCode: 400,
      code: "VIDEO_DISABLED",
      message: /Video generation is not part of this build/,
    });
    await expectServiceError(() => create({ prompt: "A clip", mode: "image", task: "text-to-video" }), {
      statusCode: 400,
      code: "VIDEO_DISABLED",
    });
    await expectServiceError(
      () =>
        create({
          prompt: "Animate this",
          mode: "image",
          task: "image-to-video",
          reference: { type: "upload", url: "https://fal.media/input.png" },
        }),
      { statusCode: 400, code: "VIDEO_DISABLED" },
    );
  });

  it("rejects unsupported aspect ratios and resolutions", async () => {
    await expectServiceError(() => create({ prompt: "A poster", mode: "image", settings: { aspectRatio: "5:4" } }), {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      message: /aspect ratio/,
    });
    await expectServiceError(() => create({ prompt: "A poster", mode: "image", settings: { resolution: "720p" } }), {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      message: /Unsupported resolution/,
    });
  });

  it("rejects unknown tasks", async () => {
    await expectServiceError(() => create({ prompt: "A poster", mode: "image", task: "nonsense" }), {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      message: /Unknown generation task/,
    });
  });

  it("requires a reference image for edit tasks", async () => {
    await expectServiceError(() => create({ prompt: "Make it blue", mode: "edit" }), {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      message: /Upload an image or choose one of your image creations/,
    });
  });

  it("only accepts the six allowed models", async () => {
    await expectServiceError(
      () => create({ prompt: "A poster", mode: "image", modelId: "fal-ai/flux-3-image" }),
      { statusCode: 400, code: "MODEL_NOT_ALLOWED", message: /Unknown model/ },
    );
    await expectServiceError(
      () => create({ prompt: "A poster", mode: "image", modelId: "fal-ai/flux/dev", task: "image-edit" }),
      { statusCode: 400, code: "VALIDATION_ERROR" },
    );
    await expectServiceError(
      () =>
        create({
          prompt: "Make it blue",
          mode: "edit",
          modelId: "fal-ai/flux/dev",
          reference: { type: "upload", url: "https://fal.media/input.png" },
        }),
      { statusCode: 400, code: "MODEL_TASK_MISMATCH", message: /only generate new images/ },
    );
  });

  it("validates uploaded references and only accepts fal.media URLs", async () => {
    await expectServiceError(
      () =>
        create({
          prompt: "Make it blue",
          mode: "edit",
          reference: { type: "upload", url: "https://evil.example/image.png" },
        }),
      { statusCode: 400, code: "VALIDATION_ERROR", message: /must first be sent to POST \/api\/uploads/ },
    );
    await expectServiceError(
      () =>
        create({
          prompt: "Make it blue",
          mode: "edit",
          reference: { type: "upload", url: "http://fal.media/image.png" },
        }),
      { statusCode: 400, code: "VALIDATION_ERROR" },
    );
    await expectServiceError(
      () => create({ prompt: "Make it blue", mode: "edit", reference: { type: "creation", creationId: "missing" } }),
      { statusCode: 404, code: "CREATION_NOT_FOUND" },
    );
    await expectServiceError(
      () => create({ prompt: "Make it blue", mode: "edit", reference: { type: "wat" } }),
      { statusCode: 400, code: "VALIDATION_ERROR", message: /Reference must be/ },
    );
  });

  it("rejects video creations used as edit references", async () => {
    const creation: CreationRecord = {
      id: "creation-video",
      clientId: "another-client-9999",
      conversationId: "conv-1",
      generationId: "gen-1",
      artifactId: "art-1",
      prompt: "A clip",
      title: "A clip",
      mode: "image",
      mediaType: "video",
      url: "/media/clip.mp4",
      remoteUrl: "https://fal.media/clip.mp4",
      downloadUrl: "/media/clip.mp4?download=1",
      mimeType: "video/mp4",
      aspectRatio: "16:9",
      modelLabel: "Auto",
      createdAt: new Date().toISOString(),
    };
    store.saveCreation(creation);
    // Wrong client cannot see it at all.
    await expectServiceError(
      () =>
        create({
          prompt: "Make it blue",
          mode: "edit",
          reference: { type: "creation", creationId: creation.id },
        }),
      { statusCode: 404, code: "CREATION_NOT_FOUND" },
    );
    // The owning client gets a clear validation error instead of a failed fal call.
    await expectServiceError(
      () =>
        service.createGeneration(creation.clientId, {
          prompt: "Make it blue",
          mode: "edit",
          reference: { type: "creation", creationId: creation.id },
        }),
      { statusCode: 400, code: "VALIDATION_ERROR", message: /Only image creations/ },
    );
  });

  it("requires an existing conversation for auto follow-ups", async () => {
    await expectServiceError(() => create({ prompt: "More neon please", mode: "auto" }), {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      message: /follow-up needs an existing conversation/,
    });
    await expectServiceError(() => create({ prompt: "More neon please", mode: "auto", conversationId: "nope" }), {
      statusCode: 404,
      code: "CONVERSATION_NOT_FOUND",
    });
  });

  it("reports a missing FAL_KEY only after validation passes", async () => {
    await expectServiceError(
      () =>
        create({
          prompt: "A cinematic poster",
          mode: "image",
          modelId: "openai/gpt-image-2",
          settings: { aspectRatio: "3:2", resolution: "4K" },
        }),
      { statusCode: 503, code: "FAL_KEY_MISSING" },
    );
  });

  it("does not expose conversations or generations across browser clients", () => {
    const conversation: ConversationRecord = {
      id: "conv-private",
      clientId: "owner-client-0001",
      title: "Private",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastGenerationId: null,
      lastStatus: null,
      coverUrl: null,
      modes: [],
    };
    store.saveConversation(conversation);
    const generation: GenerationRecord = {
      id: "gen-private",
      clientId: "owner-client-0001",
      conversationId: conversation.id,
      responseId: "resp-1",
      prompt: "Private",
      mode: "image",
      task: "text-to-image",
      modelLabel: "Auto",
      settings: { aspectRatio: "16:9", resolution: "2K" },
      status: "completed",
      phase: "completed",
      text: "",
      error: null,
      operations: [],
      activities: [],
      artifacts: [],
      pendingInputs: [],
      reference: null,
      usedModels: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
    };
    store.saveGeneration(generation);

    assert.equal(service.getConversation("owner-client-0001", conversation.id).title, "Private");
    assert.throws(
      () => service.getConversation("intruder-client-9999", conversation.id),
      (error: unknown) => error instanceof FalServiceError && error.code === "CONVERSATION_NOT_FOUND",
    );
    assert.deepEqual(service.getConversationGenerations("intruder-client-9999", conversation.id), []);
    assert.equal(store.getGeneration(generation.id, "intruder-client-9999"), undefined);
    assert.equal(store.deleteConversation(conversation.id, "intruder-client-9999"), false);
    assert.equal(store.deleteConversation(conversation.id, "owner-client-0001"), true);
  });
});

describe("FileStore", () => {
  it("persists records to disk and reloads them", async () => {
    const dir = makeTempDir("artpiece-store-");
    const store = new FileStore(dir);
    const timestamp = new Date().toISOString();
    store.saveConversation({
      id: "c1",
      clientId: "client-a",
      title: "First conversation",
      createdAt: timestamp,
      updatedAt: timestamp,
      lastGenerationId: null,
      lastStatus: null,
      coverUrl: null,
      modes: ["image"],
    });
    store.saveConversation({
      id: "c2",
      clientId: "client-a",
      title: "Second conversation",
      createdAt: timestamp,
      updatedAt: "2999-01-01T00:00:00.000Z",
      lastGenerationId: null,
      lastStatus: null,
      coverUrl: null,
      modes: ["edit"],
    });

    // Wait for the serialized write chain to flush.
    await new Promise((resolve) => setTimeout(resolve, 150));
    assert.ok(fs.existsSync(path.join(dir, "store.json")), "store.json should exist");

    const reloaded = new FileStore(dir);
    const list = reloaded.listConversations("client-a");
    assert.deepEqual(
      list.map((item) => item.id),
      ["c2", "c1"],
      "conversations are sorted by updatedAt descending",
    );
    assert.deepEqual(reloaded.listConversations("client-b"), []);
    assert.ok(fs.existsSync(path.join(dir, "media")), "media directory is created on startup");
  });

  it("recovers from a corrupt store file", () => {
    const dir = makeTempDir("artpiece-corrupt-");
    fs.writeFileSync(path.join(dir, "store.json"), "{ not valid json", "utf8");
    const store = new FileStore(dir);
    assert.deepEqual(store.listConversations("client-a"), []);
    assert.deepEqual(store.listCreations("client-a"), []);
  });

  it("deduplicates creations by generation + artifact", () => {
    const store = new FileStore(makeTempDir("artpiece-dedupe-"));
    assert.equal(store.hasCreationForArtifact("g1", "a1"), false);
    store.saveCreation({
      id: "creation-1",
      clientId: "client-a",
      conversationId: "c1",
      generationId: "g1",
      artifactId: "a1",
      prompt: "Poster",
      title: "Poster",
      mode: "image",
      mediaType: "image",
      url: "/media/poster.png",
      remoteUrl: "https://fal.media/poster.png",
      downloadUrl: "/media/poster.png?download=1",
      mimeType: "image/png",
      aspectRatio: "1:1",
      modelLabel: "Auto",
      createdAt: new Date().toISOString(),
    });
    assert.equal(store.hasCreationForArtifact("g1", "a1"), true);
    assert.equal(store.hasCreationForArtifact("g1", "a2"), false);
    assert.equal(store.listCreations("client-a").length, 1);
  });
});

describe("fal model registry and input mapping", () => {
  it("only exposes the six allowed endpoints", () => {
    assert.deepEqual(
      MODEL_CATALOG.map((model) => model.id),
      [
        "fal-ai/flux/schnell",
        "fal-ai/flux/dev",
        "google/nano-banana-2.1",
        "openai/gpt-image-2",
        "google/nano-banana-2.1/edit",
        "openai/gpt-image-2/edit",
      ],
    );
  });

  it("resolves defaults, labels, ids, and edit siblings", () => {
    assert.equal(resolveModel(undefined, "text-to-image").id, "fal-ai/flux/schnell");
    assert.equal(resolveModel("Auto — recommended", "text-to-image").id, "fal-ai/flux/schnell");
    assert.equal(resolveModel("openai/gpt-image-2", "text-to-image").id, "openai/gpt-image-2");
    assert.equal(resolveModel("GPT Image 2", "text-to-image").id, "openai/gpt-image-2");
    assert.equal(resolveModel(undefined, "image-edit").id, "google/nano-banana-2.1/edit");
    assert.equal(resolveModel("google/nano-banana-2.1", "image-edit").id, "google/nano-banana-2.1/edit");
    assert.equal(resolveModel("GPT Image 2 Edit", "image-edit").id, "openai/gpt-image-2/edit");
    assert.throws(() => resolveModel("gpt-image-2-5-flare", "text-to-image"), /Unknown model/);
    assert.throws(() => resolveModel("fal-ai/flux/schnell", "image-edit"), /only generate new images/);
    assert.throws(() => resolveModel("openai/gpt-image-2/edit", "text-to-image"), /editing model/);
  });

  it("maps FLUX, Nano Banana, and GPT Image inputs to each endpoint's schema", () => {
    const settings = { aspectRatio: "16:9", resolution: "1080p" } as const;
    assert.deepEqual(buildModelInput(resolveModel("fal-ai/flux/schnell", "text-to-image"), { prompt: "p", settings }), {
      prompt: "p",
      image_size: { width: 1920, height: 1088 },
      num_images: 1,
      output_format: "jpeg",
      enable_safety_checker: true,
    });
    assert.deepEqual(buildModelInput(resolveModel("google/nano-banana-2.1", "text-to-image"), { prompt: "p", settings }), {
      prompt: "p",
      aspect_ratio: "16:9",
      resolution: "1K",
      num_images: 1,
      output_format: "png",
    });
    assert.deepEqual(buildModelInput(resolveModel("openai/gpt-image-2", "text-to-image"), { prompt: "p", settings }), {
      prompt: "p",
      image_size: { width: 1920, height: 1088 },
      quality: "high",
      num_images: 1,
      output_format: "png",
    });
    assert.deepEqual(
      buildModelInput(resolveModel("google/nano-banana-2.1/edit", "image-edit"), {
        prompt: "edit",
        settings: { aspectRatio: "1:1", resolution: "2K" },
        referenceUrl: "https://fal.media/ref.png",
      }),
      {
        prompt: "edit",
        image_urls: ["https://fal.media/ref.png"],
        aspect_ratio: "1:1",
        resolution: "2K",
        num_images: 1,
        output_format: "png",
      },
    );
    assert.deepEqual(
      buildModelInput(resolveModel("openai/gpt-image-2/edit", "image-edit"), {
        prompt: "edit",
        settings: { aspectRatio: "1:1", resolution: "4K" },
        referenceUrl: "https://fal.media/ref.png",
      }),
      {
        prompt: "edit",
        image_urls: ["https://fal.media/ref.png"],
        image_size: { width: 2160, height: 2160 },
        quality: "high",
        num_images: 1,
        output_format: "png",
      },
    );
  });

  it("keeps computed dimensions within GPT Image's limits", () => {
    for (const aspect of ["1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3", "21:9"] as const) {
      for (const resolution of ["1080p", "2K", "4K"] as const) {
        const { width, height } = imageDimensions(aspect, resolution);
        assert.ok(width > 0 && height > 0);
        assert.equal(width % 16, 0, `${aspect} ${resolution} width`);
        assert.equal(height % 16, 0, `${aspect} ${resolution} height`);
        assert.ok(Math.max(width, height) <= 3840, `${aspect} ${resolution} max edge`);
        const pixels = width * height;
        assert.ok(pixels >= 655_360 && pixels <= 8_294_400, `${aspect} ${resolution} pixels ${pixels}`);
        assert.ok(Math.max(width / height, height / width) <= 3.01, `${aspect} ${resolution} ratio`);
      }
    }
  });
});

describe("media filename guards", () => {
  it("only accepts safe basenames", () => {
    assert.equal(isSafeMediaFilename("artifact-abc123.png"), true);
    assert.equal(isSafeMediaFilename("../secret.png"), false);
    assert.equal(isSafeMediaFilename("a/b.png"), false);
    assert.equal(isSafeMediaFilename(".."), false);
    assert.equal(isSafeMediaFilename(".hidden"), false);
    assert.equal(isSafeMediaFilename("bad name.png"), false);
    assert.equal(isSafeMediaFilename("x".repeat(200)), false);
  });

  it("only accepts image upload MIME types", () => {
    for (const mime of ["image/png", "image/jpeg", "image/webp", "image/gif", "IMAGE/PNG"]) {
      assert.equal(isAllowedUploadMime(mime), true, mime);
    }
    for (const mime of ["image/svg+xml", "application/pdf", "video/mp4", "text/html", ""]) {
      assert.equal(isAllowedUploadMime(mime), false, mime);
    }
  });
});
