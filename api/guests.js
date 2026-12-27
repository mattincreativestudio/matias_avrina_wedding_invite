import { ensureTables, getSql, isAuthorizedAdminOrMcp } from "./_db.js";

function makeSlug(name) {
  const base = String(name || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "guest";
  const rand = Math.random().toString(36).slice(2, 6);
  return `${base}-${rand}`;
}

export default async function handler(req, res) {
  const sql = getSql();
  if (!sql) {
    return res.status(req.method === "GET" ? 200 : 503).json({
      guests: [],
      guest: null,
      dbConnected: false,
      error: "DATABASE_URL is not configured.",
    });
  }

  try {
    await ensureTables(sql);

    if (req.method === "GET") {
      const slug = req.query?.slug;
      if (slug) {
        const rows = await sql`
          SELECT name, slug, max_pax FROM invited_guests WHERE slug = ${String(slug)} LIMIT 1
        `;
        return res.status(200).json({ guest: rows[0] || null, dbConnected: true });
      }

      if (!(await isAuthorizedAdminOrMcp(req, sql))) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      const rows = await sql`
        SELECT id, name, slug, phone, max_pax, is_sent, created_at
        FROM invited_guests
        ORDER BY created_at DESC
      `;
      return res.status(200).json({ guests: rows, dbConnected: true });
    }

    if (!isAdminRequest(req)) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    if (req.method === "POST") {
      const { name, phone, max_pax } = req.body || {};
      const cleanName = String(name || "").trim().slice(0, 120);
      if (!cleanName) {
        return res.status(400).json({ error: "Guest name is required." });
      }
      const cleanPhone = String(phone || "").replace(/[^\d+]/g, "").slice(0, 24);
      const cleanPax = Math.min(10, Math.max(1, Number(max_pax) || 2));
      const slug = makeSlug(cleanName);

      const rows = await sql`
        INSERT INTO invited_guests (name, slug, phone, max_pax)
        VALUES (${cleanName}, ${slug}, ${cleanPhone}, ${cleanPax})
        RETURNING id, name, slug, phone, max_pax, is_sent, created_at
      `;
      return res.status(201).json({ ok: true, guest: rows[0] });
    }

    if (req.method === "PATCH") {
      const { id, is_sent, name, phone, max_pax } = req.body || {};
      if (!id) return res.status(400).json({ error: "Guest id is required." });

      if (typeof is_sent === "boolean") {
        await sql`UPDATE invited_guests SET is_sent = ${is_sent} WHERE id = ${Number(id)}`;
      }
      if (name !== undefined) {
        await sql`
          UPDATE invited_guests
          SET name = ${String(name).trim().slice(0, 120)},
              phone = ${String(phone || "").replace(/[^\d+]/g, "").slice(0, 24)},
              max_pax = ${Math.min(10, Math.max(1, Number(max_pax) || 2))}
          WHERE id = ${Number(id)}
        `;
      }
      return res.status(200).json({ ok: true });
    }

    if (req.method === "DELETE") {
      const id = Number(req.query?.id || req.body?.id);
      await sql`DELETE FROM invited_guests WHERE id = ${id}`;
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
