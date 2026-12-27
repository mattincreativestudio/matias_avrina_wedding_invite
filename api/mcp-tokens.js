import crypto from "node:crypto";
import { ensureTables, getSql, hashMcpToken, isAdminRequest } from "./_db.js";

export default async function handler(req, res) {
  if (!isAdminRequest(req)) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const sql = getSql();
  if (!sql) {
    return res.status(503).json({
      error: "DATABASE_URL is not configured. Connect Neon Postgres in Vercel Storage.",
    });
  }

  try {
    await ensureTables(sql);

    if (req.method === "GET") {
      const rows = await sql`
        SELECT id, label, token_prefix, is_revoked, created_at
        FROM mcp_tokens
        ORDER BY created_at DESC
      `;
      return res.status(200).json({ tokens: rows });
    }

    if (req.method === "POST") {
      const label = String(req.body?.label || "Muse / AI Client").trim().slice(0, 80);
      const rawToken = `ma_mcp_${crypto.randomBytes(24).toString("hex")}`;
      const tokenHash = hashMcpToken(rawToken);
      const tokenPrefix = `${rawToken.slice(0, 14)}...${rawToken.slice(-4)}`;

      const rows = await sql`
        INSERT INTO mcp_tokens (label, token_hash, token_prefix)
        VALUES (${label}, ${tokenHash}, ${tokenPrefix})
        RETURNING id, label, token_prefix, is_revoked, created_at
      `;
      return res.status(201).json({ ok: true, token: rawToken, record: rows[0] });
    }

    if (req.method === "DELETE") {
      const id = Number(req.query?.id || req.body?.id);
      await sql`DELETE FROM mcp_tokens WHERE id = ${id}`;
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
