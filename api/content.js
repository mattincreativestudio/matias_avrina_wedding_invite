import { ensureTables, getSql, isAuthorizedAdminOrMcp } from "./_db.js";

export default async function handler(req, res) {
  const sql = getSql();

  if (req.method === "GET") {
    if (!sql) {
      return res.status(200).json({ content: null, dbConnected: false });
    }
    try {
      await ensureTables(sql);
      const rows = await sql`SELECT data, updated_at FROM invitation_content WHERE id = 'main' LIMIT 1`;
      return res.status(200).json({
        content: rows[0]?.data || null,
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
