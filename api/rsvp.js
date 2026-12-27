import { ensureTables, getSql, isAuthorizedAdminOrMcp } from "./_db.js";

export default async function handler(req, res) {
  const sql = getSql();

  if (req.method === "GET") {
    if (!sql) {
      return res.status(200).json({ items: null, dbConnected: false });
    }
    try {
      await ensureTables(sql);
      const showAll = req.query?.all === "1" && (await isAuthorizedAdminOrMcp(req, sql));
      const rows = showAll
        ? await sql`SELECT id, name, status, guests, wish, is_hidden, created_at FROM rsvp_wishes ORDER BY created_at DESC`
        : await sql`SELECT id, name, status, guests, wish, created_at FROM rsvp_wishes WHERE is_hidden = FALSE ORDER BY created_at DESC`;
      return res.status(200).json({ items: rows, dbConnected: true });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  if (req.method === "POST") {
    if (!sql) {
      return res.status(503).json({ error: "Database not connected", dbConnected: false });
    }
    try {
      await ensureTables(sql);
      const { name, status, guests, wish } = req.body || {};
      const cleanName = String(name || "").trim().slice(0, 100);
      const cleanStatus = status === "Unable to Attend" ? "Unable to Attend" : "Attending";
      const cleanGuests = Math.min(10, Math.max(1, Number(guests) || 1));
      const cleanWish = String(wish || "").trim().slice(0, 600);

      if (!cleanName || !cleanWish) {
        return res.status(400).json({ error: "Name and wish are required." });
      }

      const rows = await sql`
        INSERT INTO rsvp_wishes (name, status, guests, wish)
        VALUES (${cleanName}, ${cleanStatus}, ${cleanGuests}, ${cleanWish})
        RETURNING id, name, status, guests, wish, created_at
      `;
      return res.status(201).json({ ok: true, item: rows[0] });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  if (req.method === "PATCH") {
    if (!(await isAuthorizedAdminOrMcp(req, sql))) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    if (!sql) {
      return res.status(503).json({ error: "Database not connected" });
    }
    try {
      const { id, is_hidden } = req.body || {};
      await sql`UPDATE rsvp_wishes SET is_hidden = ${Boolean(is_hidden)} WHERE id = ${Number(id)}`;
      return res.status(200).json({ ok: true });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  if (req.method === "DELETE") {
    if (!(await isAuthorizedAdminOrMcp(req, sql))) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    if (!sql) {
      return res.status(503).json({ error: "Database not connected" });
    }
    try {
      const id = Number(req.query?.id || req.body?.id);
      await sql`DELETE FROM rsvp_wishes WHERE id = ${id}`;
      return res.status(200).json({ ok: true });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  return res.status(405).json({ error: "Method not allowed" });
}
