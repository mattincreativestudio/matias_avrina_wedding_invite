import { put } from "@vercel/blob";
import { ensureTables, getSql, isAuthorizedAdminOrMcp } from "./_db.js";

async function migrateDbAudioToBlob(sql, content, req) {
  const hasToken = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
  const hasOidc = Boolean(process.env.BLOB_STORE_ID);
  if ((!hasToken && !hasOidc) || !content?.bgMusicUrl) return content;
  if (!String(content.bgMusicUrl).startsWith("/api/media?id=bg_music")) return content;

  try {
    const mediaRows = await sql`
      SELECT mime_type, file_name, data_base64 FROM media_assets WHERE id = 'bg_music' LIMIT 1
    `;
    const media = mediaRows[0];
    if (!media || !media.data_base64) return content;

    const buf = Buffer.from(media.data_base64, "base64");
    const safeName = (media.file_name || "bg-music.mp3").replace(/[^a-zA-Z0-9._-]/g, "_");
    const oidcToken = req.headers["x-vercel-oidc-token"] || process.env.VERCEL_OIDC_TOKEN;
    const blob = await put(`music/${safeName}`, buf, {
      access: "public",
      contentType: media.mime_type || "audio/mpeg",
      addRandomSuffix: true,
      ...(hasToken ? {} : { oidcToken, storeId: process.env.BLOB_STORE_ID }),
    });

    const updated = { ...content, bgMusicUrl: blob.url };
    await sql`
      UPDATE invitation_content
      SET data = ${JSON.stringify(updated)}::jsonb, updated_at = NOW()
      WHERE id = 'main'
    `;
    return updated;
  } catch {
    return content;
  }
}

export default async function handler(req, res) {
  const sql = getSql();

  if (req.method === "GET") {
    if (!sql) {
      return res.status(200).json({ content: null, dbConnected: false });
    }
    try {
      await ensureTables(sql);
      const rows = await sql`SELECT data, updated_at FROM invitation_content WHERE id = 'main' LIMIT 1`;
      let content = rows[0]?.data || null;
      if (content) {
        content = await migrateDbAudioToBlob(sql, content, req);
      }
      return res.status(200).json({
        content,
        updatedAt: rows[0]?.updated_at || null,
        dbConnected: true,
      });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  if (req.method === "PUT") {
    if (!(await isAuthorizedAdminOrMcp(req, sql))) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    if (!sql) {
      return res.status(503).json({
        error: "DATABASE_URL is not configured. Connect Neon Postgres in Vercel Storage.",
      });
    }
    try {
      await ensureTables(sql);
      const payload = req.body?.content;
      if (!payload || typeof payload !== "object") {
        return res.status(400).json({ error: "Invalid content payload" });
      }
      await sql`
        INSERT INTO invitation_content (id, data, updated_at)
        VALUES ('main', ${JSON.stringify(payload)}::jsonb, NOW())
        ON CONFLICT (id)
        DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
      `;
      return res.status(200).json({ ok: true });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  return res.status(405).json({ error: "Method not allowed" });
}
