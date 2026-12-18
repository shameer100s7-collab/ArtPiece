import "dotenv/config";
import path from "node:path";

function parseOrigins(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((value) => value.trim().replace(/\/$/, ""))
    .filter(Boolean);
}

const defaultOrigins = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
  // Deployed ArtPiece frontend on Vercel. Extra preview origins come from CLIENT_ORIGIN.
  "https://artpiece-six.vercel.app",
];

export const config = {
  port: Number(process.env.PORT ?? 8787),
  falKey: (process.env.FAL_KEY ?? "").trim(),
  allowedOrigins: [...new Set([...defaultOrigins, ...parseOrigins(process.env.CLIENT_ORIGIN)])],
  dataDir: process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.resolve(process.cwd(), "data"),
  requestTimeoutMs: Number(process.env.FAL_REQUEST_TIMEOUT_MS ?? 60_000),
  maxUploadBytes: 10 * 1024 * 1024,
  maxArtifactBytes: 160 * 1024 * 1024,
};

export function isFalConfigured(): boolean {
  return config.falKey.length > 0;
}
