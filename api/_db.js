import { neon } from "@neondatabase/serverless";
import crypto from "node:crypto";

const COOKIE_NAME = "ma_admin_session";

export function getSql() {
  if (!process.env.DATABASE_URL) {
    return null;
  }
  return neon(process.env.DATABASE_URL);
}

export async function ensureTables(sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS invitation_content (
      id TEXT PRIMARY KEY,
      data JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS rsvp_wishes (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      status TEXT NOT NULL,
      guests INTEGER NOT NULL DEFAULT 1,
      wish TEXT NOT NULL,
      is_hidden BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS invited_guests (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      max_pax INTEGER NOT NULL DEFAULT 2,
      is_sent BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS mcp_tokens (
      id SERIAL PRIMARY KEY,
      label TEXT NOT NULL,
      token_hash TEXT UNIQUE NOT NULL,
      token_prefix TEXT NOT NULL,
      is_revoked BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS media_assets (
      id TEXT PRIMARY KEY,
      mime_type TEXT NOT NULL,
      file_name TEXT NOT NULL DEFAULT '',
      data_base64 TEXT NOT NULL DEFAULT '',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  const initialContent = {
    date: "February 6, 2027",
    heroVenue: "Cikampek, Karawang",
    matTime: "09:00 WIB",
    matVenue: "Royal Sport Center Cikampek",
    matAddr: "Jl. Mashudi No. 4, Cikampek, Karawang",
    matMaps: "https://maps.app.goo.gl/mhNN19LuKVQz5Pxf6",
    recTime: "10:00 WIB",
    recVenue: "Royal Sport Center Cikampek",
    recAddr: "Jl. Mashudi No. 4, Cikampek, Karawang",
    recMaps: "https://maps.app.goo.gl/mhNN19LuKVQz5Pxf6",
    dressCode: "Formal / Semi-Formal Attire in warm, timeless tones.",
    dressPalette: [
      { name: "Dusty Rose", hex: "#B85C7B", note: "Soft mauve & muted rose accents" },
      { name: "Champagne Gold", hex: "#B99A49", note: "Warm metallic & sand neutrals" },
      { name: "Warm Ivory", hex: "#ECE5D6", note: "Cream, ecru & soft linen" },
      { name: "Deep Espresso", hex: "#3B312A", note: "Dark taupe, espresso & charcoal" },
    ],
    story4: "Celebrating our next chapter together with family and closest friends.",
  };

  await sql`
    INSERT INTO invitation_content (id, data, updated_at)
    VALUES ('main', ${JSON.stringify(initialContent)}::jsonb, NOW())
    ON CONFLICT (id) DO NOTHING
  `;

  await sql`
    UPDATE invitation_content
    SET data = data || ${JSON.stringify({ dressPalette: initialContent.dressPalette })}::jsonb,
        updated_at = NOW()
    WHERE id = 'main' AND NOT (data ? 'dressPalette')
  `;
}

function getSecret() {
  return process.env.ADMIN_SECRET || process.env.ADMIN_PASSWORD || "dev-fallback-secret";
}

export function createSessionToken(remember = false) {
  const ttl = remember ? 1000 * 60 * 60 * 24 * 30 : 1000 * 60 * 60 * 24;
  const exp = Date.now() + ttl;
  const payload = Buffer.from(JSON.stringify({ role: "admin", exp })).toString("base64url");
  const sig = crypto.createHmac("sha256", getSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || !token.includes(".")) return false;
  const [payload, sig] = token.split(".");
  const expected = crypto.createHmac("sha256", getSecret()).update(payload).digest("base64url");
  if (sig.length !== expected.length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return parsed.role === "admin" && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

export function parseCookies(req) {
  const header = req.headers.cookie || "";
  const out = {};
  header.split(";").forEach((part) => {
    const idx = part.indexOf("=");
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      out[k] = v;
    }
  });
  return out;
}

export function isAdminRequest(req) {
  const headerPass = req.headers["x-admin-password"];
  if (headerPass && process.env.ADMIN_PASSWORD && headerPass === process.env.ADMIN_PASSWORD) {
    return true;
  }
  const cookies = parseCookies(req);
  return verifySessionToken(cookies[COOKIE_NAME]);
}

export function hashMcpToken(rawToken) {
  return crypto.createHash("sha256").update(String(rawToken)).digest("hex");
}

export async function isMcpAuthorized(req, sql) {
  const auth = req.headers.authorization || "";
  const bearer = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const rawToken = bearer || req.headers["x-mcp-token"] || "";
  if (!rawToken || !sql) return false;
  const hash = hashMcpToken(rawToken);
  const rows = await sql`
    SELECT id FROM mcp_tokens WHERE token_hash = ${hash} AND is_revoked = FALSE LIMIT 1
  `;
  return rows.length > 0;
}

export async function isAuthorizedAdminOrMcp(req, sql) {
  if (isAdminRequest(req)) return true;
  return await isMcpAuthorized(req, sql);
}

export function setSessionCookie(res, token, remember = false) {
  const secure = process.env.VERCEL === "1" ? "; Secure" : "";
  const maxAge = remember ? "; Max-Age=2592000" : "";
  res.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/${maxAge}${secure}`
  );
}

export function clearSessionCookie(res) {
  const secure = process.env.VERCEL === "1" ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`
  );
}
