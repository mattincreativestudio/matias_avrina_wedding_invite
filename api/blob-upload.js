import { del, issueSignedToken } from "@vercel/blob";
import { handleUpload, handleUploadPresigned } from "@vercel/blob/client";
import { isAdminRequest } from "./_db.js";

const ALLOWED_TYPES = [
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
];

export default async function handler(req, res) {
  const hasToken = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
  const hasOidc = Boolean(process.env.BLOB_STORE_ID);

  if (!hasToken && !hasOidc) {
    return res.status(503).json({
      error: "Vercel Blob is not configured. Connect Blob in Vercel Storage and redeploy.",
    });
  }

  const oidcToken = req.headers["x-vercel-oidc-token"] || process.env.VERCEL_OIDC_TOKEN;

  if (req.method === "DELETE") {
    if (!isAdminRequest(req)) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    try {
      const url = String(req.query?.url || req.body?.url || "");
      if (url && url.includes("blob.vercel-storage.com")) {
        await del(url, hasToken ? undefined : { oidcToken, storeId: process.env.BLOB_STORE_ID });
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
    if (hasToken) {
      const jsonResponse = await handleUpload({
        body: req.body,
        request: req,
        onBeforeGenerateToken: async () => {
          if (!isAdminRequest(req)) {
            throw new Error("Unauthorized");
          }
          return {
            allowedContentTypes: ALLOWED_TYPES,
            maximumSizeInBytes: 25 * 1024 * 1024,
            addRandomSuffix: true,
          };
        },
        onUploadCompleted: async () => {},
      });
      return res.status(200).json(jsonResponse);
    }

    const jsonResponse = await handleUploadPresigned({
      body: req.body,
      request: req,
      getSignedToken: async (pathname) => {
        if (!isAdminRequest(req)) {
          throw new Error("Unauthorized");
        }
        const token = await issueSignedToken({
          pathname,
          operations: ["put"],
          allowedContentTypes: ALLOWED_TYPES,
          maximumSizeInBytes: 25 * 1024 * 1024,
          oidcToken,
          storeId: process.env.BLOB_STORE_ID,
        });
        return {
          token,
          urlOptions: { addRandomSuffix: true },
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
