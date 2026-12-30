import {
  clearSessionCookie,
  createSessionToken,
  getSql,
  isAdminRequest,
  setSessionCookie,
} from "./_db.js";

export default async function handler(req, res) {
  if (req.method === "GET") {
    return res.status(200).json({
      authenticated: isAdminRequest(req),
      dbConnected: Boolean(getSql()),
      blobConnected: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
      passwordConfigured: Boolean(process.env.ADMIN_PASSWORD),
    });
  }

  if (req.method === "POST") {
    const adminPassword = process.env.ADMIN_PASSWORD;
    if (!adminPassword) {
      return res.status(500).json({
        error: "ADMIN_PASSWORD environment variable is not set in Vercel.",
      });
    }
    const { password, remember } = req.body || {};
    if (!password || password !== adminPassword) {
      return res.status(401).json({ error: "Invalid password." });
    }
    const token = createSessionToken(Boolean(remember));
    setSessionCookie(res, token, Boolean(remember));
    return res.status(200).json({ ok: true, authenticated: true });
  }

  if (req.method === "DELETE") {
    clearSessionCookie(res);
    return res.status(200).json({ ok: true, authenticated: false });
  }

  return res.status(405).json({ error: "Method not allowed" });
}
