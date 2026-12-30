import { del } from "@vercel/blob";
import { handleUpload } from "@vercel/blob/client";
import { isAdminRequest } from "./_db.js";

export default async function handler(req, res) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return res.status(503).json({
      error: "BLOB_READ_WRITE_TOKEN is not configured. Connect Vercel Blob in Storage.",
    });
  }

  if (req.method === "DELETE") {
    if (!isAdminRequest(req)) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    try {
      const url = String(req.query?.url || req.body?.url || "");
      if (url && url.includes("blob.vercel-storage.com")) {
        await del(url);
      }
      return res.status(200).json({ ok: true });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const jsonResponse = await handleUpload({
      body: req.body,
      request: req,
      onBeforeGenerateToken: async () => {
        if (!isAdminRequest(req)) {
          throw new Error("Unauthorized");
        }
        return {
          allowedContentTypes: [
            "audio/mpeg",
            "audio/mp3",
            "audio/mp4",
            "audio/x-m4a",
            "audio/ogg",
            "audio/wav",
            "audio/webm",
            "image/jpeg",
            "image/png",
            "image/webp",
          ],
          maximumSizeInBytes: 25 * 1024 * 1024,
          addRandomSuffix: true,
        };
      },
      onUploadCompleted: async () => {},
    });
    return res.status(200).json(jsonResponse);
  } catch (err) {
    const status = err.message === "Unauthorized" ? 401 : 400;
    return res.status(status).json({ error: err.message });
  }
}
