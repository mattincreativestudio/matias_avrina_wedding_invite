import { ensureTables, getSql, isAuthorizedAdminOrMcp } from "./_db.js";

const TOOLS = [
  {
    name: "get_invitation_content",
    description: "Read current live wedding invitation content (date, venues, times, maps links, story, dress code).",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "update_invitation_content",
    description: "Update wedding invitation content fields (merges with existing content).",
    inputSchema: {
      type: "object",
      properties: { updates: { type: "object" } },
      required: ["updates"],
    },
  },
  {
    name: "list_invited_guests",
    description: "List all invited guests from the admin board with their personal URLs and sent status.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "add_invited_guest",
    description: "Add a guest to the invited board and get their personal invitation URL & WhatsApp link.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        phone: { type: "string" },
        max_pax: { type: "number" },
      },
      required: ["name"],
    },
  },
  {
    name: "mark_guest_shared",
    description: "Mark an invited guest as sent or pending.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "number" }, is_sent: { type: "boolean" } },
      required: ["id", "is_sent"],
    },
  },
  {
    name: "remove_invited_guest",
    description: "Delete a guest from the invited guests board by id.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "number" } },
      required: ["id"],
    },
  },
  {
    name: "list_rsvp_wishes",
    description: "List all RSVP responses and guest wishes, including total attending count and pax.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "moderate_rsvp_wish",
    description: "Hide, unhide, or delete an RSVP wish entry.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "number" },
        action: { type: "string", enum: ["hide", "unhide", "delete"] },
      },
      required: ["id", "action"],
    },
  },
];

function makeSlug(name) {
  const base = String(name || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "guest";
  return `${base}-${Math.random().toString(36).slice(2, 6)}`;
}

async function runTool(name, args, sql, origin) {
  if (name === "get_invitation_content") {
    const rows = await sql`SELECT data, updated_at FROM invitation_content WHERE id = 'main' LIMIT 1`;
    return { content: rows[0]?.data || {}, updatedAt: rows[0]?.updated_at || null };
  }

  if (name === "update_invitation_content") {
    const rows = await sql`SELECT data FROM invitation_content WHERE id = 'main' LIMIT 1`;
    const merged = { ...(rows[0]?.data || {}), ...(args.updates || {}) };
    await sql`
      INSERT INTO invitation_content (id, data, updated_at)
      VALUES ('main', ${JSON.stringify(merged)}::jsonb, NOW())
      ON CONFLICT (id)
      DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
    `;
    return { ok: true, content: merged };
  }

  if (name === "list_invited_guests") {
    const rows = await sql`SELECT id, name, slug, phone, max_pax, is_sent, created_at FROM invited_guests ORDER BY created_at DESC`;
    return {
      guests: rows.map((g) => ({
        ...g,
        inviteUrl: `${origin}/?guest=${encodeURIComponent(g.slug)}`,
      })),
    };
  }

  if (name === "add_invited_guest") {
    const cleanName = String(args.name || "").trim().slice(0, 120);
    if (!cleanName) throw new Error("Guest name is required");
    const cleanPhone = String(args.phone || "").replace(/[^\d+]/g, "").slice(0, 24);
    const cleanPax = Math.min(10, Math.max(1, Number(args.max_pax) || 2));
    const slug = makeSlug(cleanName);
    const rows = await sql`
      INSERT INTO invited_guests (name, slug, phone, max_pax)
      VALUES (${cleanName}, ${slug}, ${cleanPhone}, ${cleanPax})
      RETURNING id, name, slug, phone, max_pax, is_sent, created_at
    `;
    const g = rows[0];
    const inviteUrl = `${origin}/?guest=${encodeURIComponent(g.slug)}`;
    const waText = `Dear ${g.name},\n\nYou are cordially invited to the wedding celebration of Matias Austin & Erisa Avrina Christa (02 · 06 · 27).\n\nOpen your personal invitation:\n${inviteUrl}`;
    const phoneDigits = cleanPhone.replace(/[^\d]/g, "");
    const waLink = phoneDigits
      ? `https://wa.me/${phoneDigits}?text=${encodeURIComponent(waText)}`
      : `https://wa.me/?text=${encodeURIComponent(waText)}`;
    return { guest: g, inviteUrl, waLink, waText };
  }

  if (name === "mark_guest_shared") {
    await sql`UPDATE invited_guests SET is_sent = ${Boolean(args.is_sent)} WHERE id = ${Number(args.id)}`;
    return { ok: true };
  }

  if (name === "remove_invited_guest") {
    await sql`DELETE FROM invited_guests WHERE id = ${Number(args.id)}`;
    return { ok: true };
  }

  if (name === "list_rsvp_wishes") {
    const items = await sql`SELECT id, name, status, guests, wish, is_hidden, created_at FROM rsvp_wishes ORDER BY created_at DESC`;
    const attending = items.filter((r) => r.status === "Attending");
    const totalPax = attending.reduce((sum, r) => sum + (Number(r.guests) || 1), 0);
    return {
      summary: { totalResponses: items.length, attendingCount: attending.length, totalPax },
      items,
    };
  }

  if (name === "moderate_rsvp_wish") {
    if (args.action === "delete") {
      await sql`DELETE FROM rsvp_wishes WHERE id = ${Number(args.id)}`;
    } else {
      await sql`UPDATE rsvp_wishes SET is_hidden = ${args.action === "hide"} WHERE id = ${Number(args.id)}`;
    }
    return { ok: true };
  }

  throw new Error(`Unknown tool: ${name}`);
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Use POST for MCP JSON-RPC" });
  }

  const sql = getSql();
  if (!sql) {
    return res.status(503).json({ error: "DATABASE_URL is not configured." });
  }

  await ensureTables(sql);
  if (!(await isAuthorizedAdminOrMcp(req, sql))) {
    return res.status(401).json({ error: "Unauthorized. Provide Authorization: Bearer <MCP_TOKEN>." });
  }

  const { id, method, params = {} } = req.body || {};
  const proto = req.headers["x-forwarded-proto"] || "https";
  const host = req.headers["x-forwarded-host"] || req.headers.host || "";
  const origin = host ? `${proto}://${host}` : "";

  try {
    if (method === "initialize") {
      return res.status(200).json({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "matias-avrina-wedding-mcp", version: "1.0.0" },
        },
      });
    }

    if (method === "notifications/initialized") {
      return res.status(200).json({ jsonrpc: "2.0", id: id ?? null, result: {} });
    }

    if (method === "tools/list") {
      return res.status(200).json({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
    }

    if (method === "tools/call") {
      const data = await runTool(params.name, params.arguments || {}, sql, origin);
      return res.status(200).json({
        jsonrpc: "2.0",
        id,
        result: { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] },
      });
    }

    return res.status(400).json({
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    });
  } catch (err) {
    return res.status(200).json({
      jsonrpc: "2.0",
      id,
      error: { code: -32000, message: err.message },
    });
  }
}
