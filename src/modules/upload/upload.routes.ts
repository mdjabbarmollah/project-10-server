import { Router } from "express";
import { env } from "../../config/env";
import { authMiddleware } from "../../middleware/auth";

export const uploadRouter = Router();

/** Accepts multipart/form-data with an `avatar` file, forwards it to ImageBB. */
uploadRouter.post("/avatar", authMiddleware, async (req, res) => {
  if (!env.imageBbKey) return res.status(503).json({ success: false, message: "ImageBB is not configured." });

  try {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    const body = Buffer.concat(chunks);

    const boundary = "----BloodBondhuBoundary";
    const filename = "avatar.jpg";
    const head = Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="${filename}"\r\nContent-Type: image/jpeg\r\n\r\n`
    );
    const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
    const payload = Buffer.concat([head, body, tail]);

    const response = await fetch(`https://api.imgbb.com/1/upload?key=${env.imageBbKey}`, {
      method: "POST",
      headers: { "Content-Type": `multipart/form-data; boundary=${boundary}` },
      body: payload,
    });
    const data: any = await response.json();
    if (!data?.data?.url) return res.status(502).json({ success: false, message: "Image upload failed." });
    res.json({ success: true, url: data.data.url });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});
