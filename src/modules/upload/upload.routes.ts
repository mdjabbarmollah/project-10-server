import { Router } from "express";
import { env } from "../../config/env.js";

export const uploadRouter = Router();

/** Public: forwards an `avatar` file to ImageBB. Used by registration and profile. */
uploadRouter.post("/avatar", async (req, res) => {
  if (!env.imageBbKey) return res.status(503).json({ success: false, message: "ImageBB is not configured." });

  try {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    const bytes = Buffer.concat(chunks);
    if (!bytes.length) return res.status(400).json({ success: false, message: "No image received." });

    const form = new FormData();
    form.append("key", env.imageBbKey);
    form.append("image", new Blob([bytes], { type: "image/jpeg" }), "avatar.jpg");

    const response = await fetch("https://api.imgbb.com/1/upload", { method: "POST", body: form });
    const data: any = await response.json();
    if (!data?.data?.url) return res.status(502).json({ success: false, message: data?.error?.message || "Image upload failed." });
    res.json({ success: true, url: data.data.url });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});
