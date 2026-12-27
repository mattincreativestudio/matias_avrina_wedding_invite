# Matias & Avrina Wedding MCP Server

MCP server untuk mengelola konten undangan, daftar tamu (*Invited Guests Board*), link *share* WhatsApp, dan moderasi RSVP/ucapan dari Muse, Antigravity, Claude Desktop, atau AI client lain.

## 1. Install Dependency
```bash
cd mcp-server
npm install
```

## 2. Konfigurasi di AI Client (Muse / Claude / Antigravity / Cursor)
Tambahkan ke config MCP client Anda:

```json
{
  "mcpServers": {
    "wedding-invite": {
      "command": "node",
      "args": ["D:/PERSONAL/WEDDING PREPS/Undangan_Matias_Erisa/web/mcp-server/index.js"],
      "env": {
        "INVITE_BASE_URL": "https://your-vercel-domain.vercel.app",
        "ADMIN_PASSWORD": "your-admin-password"
      }
    }
  }
}
```

## 3. Tools yang Tersedia
- `get_invitation_content` / `update_invitation_content` — baca & ubah venue, jam acara, link Maps, dress code, dan love story.
- `list_invited_guests` / `add_invited_guest` / `mark_guest_shared` / `remove_invited_guest` — kelola daftar tamu & langsung dapat link undangan personal + format pesan WhatsApp.
- `list_rsvp_wishes` / `moderate_rsvp_wish` — pantau jumlah tamu hadir (*pax*), baca ucapan, serta *hide/delete* ucapan.
