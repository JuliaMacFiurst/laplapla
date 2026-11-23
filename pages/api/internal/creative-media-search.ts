import type { NextApiRequest, NextApiResponse } from "next";
import { timingSafeEqual } from "node:crypto";
import { searchUnifiedMemesReadOnly } from "@/lib/server/memes/search";
import { withApiHandler } from "@/utils/apiHandler";
import type { UnifiedMemeMediaType, UnifiedMemeProvider } from "@/lib/server/memes/types";

const TYPES = new Set<UnifiedMemeMediaType>(["image", "gif", "mp4", "webm", "sticker"]);
const PROVIDERS = new Set<UnifiedMemeProvider>(["giphy", "reddit", "imgflip", "pixabay", "pexels", "laplapla"]);
function authenticated(header: string | undefined) {
  const secret = process.env.CREATIVE_MEDIA_INTERNAL_SECRET;
  if (!secret || secret.length < 32 || !header?.startsWith("Bearer ")) return false;
  const candidate = Buffer.from(header.slice(7)); const expected = Buffer.from(secret);
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}
function validList<T extends string>(value: unknown, allowed: Set<T>): T[] | null {
  if (value === undefined) return [];
  return Array.isArray(value) && value.length <= 6 && value.every((item) => typeof item === "string" && allowed.has(item as T)) ? value as T[] : null;
}
async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (!authenticated(req.headers.authorization)) return res.status(401).json({ error: "Unauthorized" });
  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) return res.status(400).json({ error: "Invalid request" });
  const { query, lang, limit, offset } = body;
  const types = validList(body.types, TYPES); const providers = validList(body.providers, PROVIDERS);
  if (typeof query !== "string" || !query.trim() || query.length > 160 || !["ru", "en", "he"].includes(lang)
      || !Number.isInteger(limit) || limit < 1 || limit > 24 || !Number.isInteger(offset) || offset < 0 || offset > 216
      || !types || !providers) return res.status(400).json({ error: "Invalid request" });
  try {
    return res.status(200).json(await searchUnifiedMemesReadOnly({ query: query.trim(), lang, limit, offset,
      types: types.length ? types : undefined, providers: providers.length ? providers : undefined }));
  } catch { return res.status(502).json({ error: "Search unavailable" }); }
}
export default withApiHandler({ guard: { methods: ["POST"], limit: 30, windowMs: 60_000, maxBodyBytes: 16 * 1024, keyPrefix: "creative-media-internal" } }, handler);
