import { ensureTables, getSql, isAdminRequest } from "./_db.js";

export default async function handler(req, res) {
  const sql = getSql();
  if (!sql) {
    return res.status(503).json({ error: "DATABASE_URL is not configured." });
  }

  try {
    await ensureTables(sql);

    if (req.method === "GET") {
      const id = String(req.query?.id || "bg_music");
      const rows = await sql`
        SELECT mime_type, data_base64 FROM media_assets WHERE id = ${id} LIMIT 1
      `;
      if (!rows[0] || !rows[0].data_base64) {
        return res.status(404).json({ error: "Media not found" });
      }

      const buf = Buffer.from(rows[0].data_base64, "base64");
      const total = buf.length;
      const mimeType = rows[0].mime_type || "audio/mpeg";
      const range = req.headers.range;

      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Content-Type", mimeType);
      res.setHeader("Cache-Control", "public, s-maxage=31536000, max-age=31536000, immutable");

      if (range) {
        const parts = range.replace(/bytes=/, "").split("-");
        const start = parseInt(parts[0], 10) || 0;
        const end = parts[1] ? Math.min(total - 1, parseInt(parts[1], 10)) : total - 1;
        if (start >= total || start > end) {
          res.setHeader("Content-Range", `bytes */${total}`);
          return res.status(416).end();
        }
        const chunk = buf.subarray(start, end + 1);
        res.setHeader("Content-Range", `bytes ${start}-${end}/${total}`);
        res.setHeader("Content-Length", chunk.length);
        return res.status(206).send(chunk);
      }

      res.setHeader("Content-Length", total);
      return res.status(200).send(buf);
    }

    if (!isAdminRequest(req)) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    if (req.method === "POST") {
      const { id = "bg_music", mimeType = "audio/mpeg", fileName = "", chunkIndex = 0, totalChunks = 1, chunk = "" } =
        req.body || {};

      if (!chunk) {
        return res.status(400).json({ error: "Empty audio chunk." });
      }

      if (Number(chunkIndex) === 0) {
        await sql`
          INSERT INTO media_assets (id, mime_type, file_name, data_base64, updated_at)
          VALUES (${String(id)}, ${String(mimeType)}, ${String(fileName)}, ${String(chunk)}, NOW())
          ON CONFLICT (id)
          DO UPDATE SET
            mime_type = EXCLUDED.mime_type,
            file_name = EXCLUDED.file_name,
            data_base64 = EXCLUDED.data_base64,
            updated_at = NOW()
        `;
      } else {
        await sql`
          UPDATE media_assets
          SET data_base64 = data_base64 || ${String(chunk)}, updated_at = NOW()
          WHERE id = ${String(id)}
        `;
      }

      const done = Number(chunkIndex) + 1 >= Number(totalChunks);
      return res.status(200).json({
        ok: true,
        done,
        url: done ? `/api/media?id=${encodeURIComponent(id)}&v=${Date.now()}` : null,
      });
    }

    if (req.method === "DELETE") {
      const id = String(req.query?.id || "bg_music");
      await sql`DELETE FROM media_assets WHERE id = ${id}`;
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
