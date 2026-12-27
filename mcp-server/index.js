#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

const BASE_URL = (process.env.INVITE_BASE_URL || "").replace(/\/+$/, "");
const MCP_TOKEN = process.env.MCP_TOKEN || "";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";

async function api(path, options = {}) {
  if (!BASE_URL) {
    throw new Error("INVITE_BASE_URL env var is not set (e.g. https://your-app.vercel.app)");
  }
  const authHeaders = MCP_TOKEN
    ? { Authorization: `Bearer ${MCP_TOKEN}` }
    : { "x-admin-password": ADMIN_PASSWORD };
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...authHeaders,
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data;
}

const server = new Server(
  { name: "matias-avrina-wedding-mcp", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "get_invitation_content",
      description: "Read current live wedding invitation content (date, venues, times, maps links, story, dress code).",
      inputSchema: { type: "object", properties: {} },
    },
    {
      name: "update_invitation_content",
      description: "Update wedding invitation content fields (merges with existing content). Keys: date, heroVenue, matTime, matVenue, matAddr, matMaps, recTime, recVenue, recAddr, recMaps, dressCode, story1, story2, story3, story4.",
      inputSchema: {
        type: "object",
        properties: {
          updates: {
            type: "object",
            description: "Key-value pairs of content fields to update.",
          },
        },
        required: ["updates"],
      },
    },
    {
      name: "list_invited_guests",
      description: "List all invited guests from the admin board with their personal URLs, WhatsApp numbers, pax quota, and sent status.",
      inputSchema: { type: "object", properties: {} },
    },
    {
      name: "add_invited_guest",
      description: "Add a guest to the invited board and generate their personal invitation URL & WhatsApp share text.",
      inputSchema: {
        type: "object",
        properties: {
          name: { type: "string", description: "Guest name (e.g. Bapak & Ibu Wijaya)" },
          phone: { type: "string", description: "Optional WhatsApp number (e.g. 628123456789)" },
          max_pax: { type: "number", description: "Allowed guest count (default 2)" },
        },
        required: ["name"],
      },
    },
    {
      name: "mark_guest_shared",
      description: "Mark an invited guest as sent or pending.",
      inputSchema: {
        type: "object",
        properties: {
          id: { type: "number" },
          is_sent: { type: "boolean" },
        },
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
      description: "Hide/unhide or delete an RSVP wish entry.",
      inputSchema: {
        type: "object",
        properties: {
          id: { type: "number" },
          action: { type: "string", enum: ["hide", "unhide", "delete"] },
        },
        required: ["id", "action"],
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args = {} } = request.params;

  if (name === "get_invitation_content") {
    const data = await api("/api/content");
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  }

  if (name === "update_invitation_content") {
    const current = await api("/api/content");
    const merged = { ...(current.content || {}), ...(args.updates || {}) };
    const result = await api("/api/content", {
      method: "PUT",
      body: JSON.stringify({ content: merged }),
    });
    return { content: [{ type: "text", text: JSON.stringify({ ...result, content: merged }, null, 2) }] };
  }

  if (name === "list_invited_guests") {
    const data = await api("/api/guests");
    const enriched = (data.guests || []).map((g) => ({
      ...g,
      inviteUrl: `${BASE_URL}/?guest=${encodeURIComponent(g.slug)}`,
    }));
    return { content: [{ type: "text", text: JSON.stringify({ guests: enriched }, null, 2) }] };
  }

  if (name === "add_invited_guest") {
    const data = await api("/api/guests", {
      method: "POST",
      body: JSON.stringify({
        name: args.name,
        phone: args.phone || "",
        max_pax: args.max_pax || 2,
      }),
    });
    const g = data.guest;
    const inviteUrl = `${BASE_URL}/?guest=${encodeURIComponent(g.slug)}`;
    const waText = `Dear ${g.name},\n\nYou are cordially invited to the wedding celebration of Matias Austin & Erisa Avrina Christa (02 · 06 · 27).\n\nOpen your personal invitation:\n${inviteUrl}`;
    const cleanPhone = String(g.phone || "").replace(/[^\d]/g, "");
    const waLink = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(waText)}`
      : `https://wa.me/?text=${encodeURIComponent(waText)}`;
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ guest: g, inviteUrl, waLink, waText }, null, 2),
        },
      ],
    };
  }

  if (name === "mark_guest_shared") {
    const data = await api("/api/guests", {
      method: "PATCH",
      body: JSON.stringify({ id: args.id, is_sent: args.is_sent }),
    });
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  }

  if (name === "remove_invited_guest") {
    const data = await api(`/api/guests?id=${encodeURIComponent(args.id)}`, {
      method: "DELETE",
    });
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  }

  if (name === "list_rsvp_wishes") {
    const data = await api("/api/rsvp?all=1");
    const items = data.items || [];
    const attending = items.filter((r) => r.status === "Attending");
    const totalPax = attending.reduce((sum, r) => sum + (Number(r.guests) || 1), 0);
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              summary: {
                totalResponses: items.length,
                attendingCount: attending.length,
                totalPax,
              },
              items,
            },
            null,
            2
          ),
        },
      ],
    };
  }

  if (name === "moderate_rsvp_wish") {
    if (args.action === "delete") {
      const data = await api(`/api/rsvp?id=${encodeURIComponent(args.id)}`, {
        method: "DELETE",
      });
      return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
    }
    const data = await api("/api/rsvp", {
      method: "PATCH",
      body: JSON.stringify({
        id: args.id,
        is_hidden: args.action === "hide",
      }),
    });
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  }

  throw new Error(`Unknown tool: ${name}`);
});

const transport = new StdioServerTransport();
await server.connect(transport);
