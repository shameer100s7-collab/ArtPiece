import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { config, isFalConfigured } from "./config.js";
import { FalServiceError, MODEL_CATALOG, uploadFileToFal } from "./falModels.js";
import { isAllowedUploadMime, isSafeMediaFilename, saveReferencePreview } from "./media.js";
import { GenerationService } from "./service.js";
import { FileStore } from "./store.js";
import type { CreateGenerationBody } from "./types.js";

const store = new FileStore(config.dataDir);
const service = new GenerationService(store);
const app = express();

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(express.json({ limit: "1mb" }));

// ---- CORS & origin enforcement ------------------------------------------------
const allowedOrigins = new Set(config.allowedOrigins.map((origin) => origin.replace(/\/$/, "")));
const allowAllOrigins = allowedOrigins.has("*");

app.use((req, res, next) => {
  const origin = req.headers.origin?.replace(/\/$/, "");
  if (!origin || allowAllOrigins || allowedOrigins.has(origin)) return next();
  res.status(403).json({
    error: {
      code: "ORIGIN_NOT_ALLOWED",
      message: "This origin is not allowed to call the ArtPiece API. Add it to CLIENT_ORIGIN on the server.",
    },
  });
});

app.use(
  cors({
    origin: true,
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type", "X-Client-Id"],
    exposedHeaders: ["Content-Disposition"],
    maxAge: 86400,
  }),
);

// ---- Helpers -----------------------------------------------------------------
type AsyncHandler = (req: Request, res: Response, next: NextFunction) => Promise<unknown>;

function asyncRoute(handler: AsyncHandler) {
  return (req: Request, res: Response, next: NextFunction) => {
    handler(req, res, next).catch(next);
  };
}

function clientIdFrom(req: Request): string {
  const value = (req.header("x-client-id") ?? "").trim();
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(value)) {
    throw new FalServiceError(
      "A valid X-Client-Id header is required. Refresh the page and try again.",
      400,
      "CLIENT_ID_REQUIRED",
    );
  }
  return value;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadBytes, files: 1 },
});

// ---- Routes ------------------------------------------------------------------

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    falConfigured: isFalConfigured(),
    models: MODEL_CATALOG.map((model) => ({
      id: model.id,
      label: model.label,
      provider: model.provider,
      tasks: model.tasks,
    })),
    storage: "json-file",
    serverTime: new Date().toISOString(),
  });
});

/** Upload an image to fal's CDN for use as an Agent `input_image`, and keep a local preview copy. */
app.post(
  "/api/uploads",
  (req, res, next) => {
    upload.single("file")(req, res, (error: unknown) => {
      if (error) return next(error);
      return next();
    });
  },
  asyncRoute(async (req, res) => {
    const clientId = clientIdFrom(req);
    const file = req.file;
    if (!file) {
      throw new FalServiceError("Choose an image to upload (multipart field name: file).", 400, "FILE_REQUIRED");
    }
    if (!isAllowedUploadMime(file.mimetype)) {
      throw new FalServiceError("Only PNG, JPEG, WebP, and GIF images are supported.", 415, "UNSUPPORTED_FILE_TYPE");
    }
    const extension = path.extname(file.originalname).toLowerCase().slice(0, 6).replace(/[^.a-z0-9]/g, "") || ".png";
    const fileName = `reference-${Date.now()}${extension}`;
    const falFile = new File([new Uint8Array(file.buffer)], fileName, { type: file.mimetype });
    // Keep the reference on fal for long enough for the model to read it during generation.
    const url = await uploadFileToFal(falFile, { expiresIn: "7d" });
    let previewUrl: string | undefined;
    try {
      previewUrl = await saveReferencePreview(file.buffer, file.originalname, file.mimetype);
    } catch (error) {
      // The preview copy is a convenience for before/after UI; generation can still proceed.
      console.warn("[uploads] Could not store local preview:", error instanceof Error ? error.message : error);
    }
    console.log(`[uploads] client=${clientId.slice(0, 8)} stored reference (${file.size} bytes)`);
    res.status(201).json({ url, previewUrl, fileName });
  }),
);

app.post(
  "/api/generations",
  asyncRoute(async (req, res) => {
    const clientId = clientIdFrom(req);
    const result = await service.createGeneration(clientId, req.body as CreateGenerationBody);
    res.status(201).json(result);
  }),
);

app.get(
  "/api/generations/:id",
  asyncRoute(async (req, res) => {
    const clientId = clientIdFrom(req);
    const result = await service.refreshGeneration(clientId, String(req.params.id));
    res.json(result);
  }),
);

app.post(
  "/api/generations/:id/answer",
  asyncRoute(async (req, res) => {
    const clientId = clientIdFrom(req);
    const result = await service.answerGeneration(clientId, String(req.params.id));
    res.json(result);
  }),
);

app.post(
  "/api/generations/:id/cancel",
  asyncRoute(async (req, res) => {
    const clientId = clientIdFrom(req);
    const result = await service.cancelGeneration(clientId, String(req.params.id));
    res.json(result);
  }),
);

app.get("/api/conversations", (req, res, next) => {
  try {
    const clientId = clientIdFrom(req);
    res.json({ conversations: store.listConversations(clientId) });
  } catch (error) {
    next(error);
  }
});

app.get(
  "/api/conversations/:id",
  asyncRoute(async (req, res) => {
    const clientId = clientIdFrom(req);
    const conversation = service.getConversation(clientId, String(req.params.id));
    const generations = service.getConversationGenerations(clientId, String(req.params.id));
    res.json({ conversation, generations });
  }),
);

app.get("/api/creations", (req, res, next) => {
  try {
    const clientId = clientIdFrom(req);
    res.json({ creations: store.listCreations(clientId) });
  } catch (error) {
    next(error);
  }
});

app.post(
  "/api/prompt/enhance",
  asyncRoute(async (req, res) => {
    clientIdFrom(req);
    const body = req.body as { idea?: unknown; mode?: unknown };
    const idea = typeof body?.idea === "string" ? body.idea.trim() : "";
    if (idea.length > 2000) {
      throw new FalServiceError("Keep your idea under 2000 characters.", 400, "VALIDATION_ERROR");
    }
    if (body?.mode !== "image") {
      throw new FalServiceError("Mode must be image.", 400, "VALIDATION_ERROR");
    }
    const prompt = await service.enhancePrompt();
    res.json({ prompt });
  }),
);

// ---- Mirrored media ----------------------------------------------------------
// Serves generated images/videos and uploaded reference previews. Files are validated against a
// strict basename pattern; local disk storage is intentional for this single-instance build.
app.get("/media/:file", (req, res, next) => {
  const filename = String(req.params.file);
  if (!isSafeMediaFilename(filename)) {
    res.status(400).json({ error: { code: "BAD_FILENAME", message: "Invalid media filename." } });
    return;
  }
  const filePath = path.join(store.mediaDir, filename);
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: { code: "MEDIA_NOT_FOUND", message: "Media file not found." } });
    return;
  }
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  if (req.query.download !== undefined) {
    const requested = typeof req.query.name === "string" && /^[A-Za-z0-9._-]{1,80}$/.test(req.query.name)
      ? req.query.name
      : filename;
    res.download(filePath, requested, (error) => {
      if (error && !res.headersSent) next(error);
    });
    return;
  }
  res.sendFile(filePath, (error) => {
    if (error && !res.headersSent) next(error);
  });
});

// ---- Fallbacks & error handling ---------------------------------------------
app.use("/api", (_req, res) => {
  res.status(404).json({ error: { code: "NOT_FOUND", message: "API route not found." } });
});

app.use((req, res) => {
  res.status(404).json({ error: { code: "NOT_FOUND", message: "Route not found." } });
});

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (res.headersSent) return;

  if (error instanceof multer.MulterError) {
    const tooLarge = error.code === "LIMIT_FILE_SIZE";
    res.status(tooLarge ? 413 : 400).json({
      error: {
        code: tooLarge ? "FILE_TOO_LARGE" : "UPLOAD_ERROR",
        message: tooLarge
          ? `Images must be ${Math.round(config.maxUploadBytes / (1024 * 1024))} MB or smaller.`
          : "The upload could not be processed. Send one image in the field named file.",
      },
    });
    return;
  }

  // Body-parser failures (malformed JSON, oversized body) are client errors, not 500s.
  if (error && typeof error === "object") {
    const bodyError = error as { type?: unknown };
    if (bodyError.type === "entity.parse.failed") {
      res.status(400).json({
        error: { code: "INVALID_JSON", message: "Request body must be valid JSON." },
      });
      return;
    }
    if (bodyError.type === "entity.too.large") {
      res.status(413).json({
        error: { code: "PAYLOAD_TOO_LARGE", message: "Request body is too large." },
      });
      return;
    }
  }

  if (!(error instanceof FalServiceError)) {
    console.error("[error] Unhandled server error:", error);
  }
  const serviceError =
    error instanceof FalServiceError
      ? error
      : new FalServiceError("Something went wrong on the server. Try again.", 500, "INTERNAL_ERROR");
  if (serviceError.statusCode >= 500) {
    console.error(
      `[error] ${serviceError.code} status=${serviceError.statusCode} message=${serviceError.message}`,
    );
  }
  res.status(serviceError.statusCode).json({
    error: {
      code: serviceError.code,
      message: serviceError.message,
      ...(serviceError.details ? { details: serviceError.details } : {}),
    },
  });
});

// ---- Start -------------------------------------------------------------------
app.listen(config.port, () => {
  console.log(`\n  ArtPiece API listening on http://localhost:${config.port}`);
  console.log(
    `  fal: ${isFalConfigured() ? "key configured — direct queue REST for 6 image endpoints + storage upload" : "NOT CONFIGURED — add FAL_KEY to server/.env"}`,
  );
  console.log(`  Allowed origins: ${[...allowedOrigins].join(", ") || "(none)"}`);
  console.log(`  Data directory: ${config.dataDir}\n`);
});
