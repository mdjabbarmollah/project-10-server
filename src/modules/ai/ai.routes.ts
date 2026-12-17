import { Router } from "express";
import { env } from "../../config/env";
import { localAnswer, SYSTEM_PROMPT } from "./knowledge";

export const aiRouter = Router();

async function askGemini(message: string) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${env.aiModel}:generateContent?key=${env.aiApiKey}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] }, contents: [{ role: "user", parts: [{ text: message }] }] }),
  });
  const data: any = await res.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text;
}

async function askOpenAI(message: string, base: string) {
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.aiApiKey}` },
    body: JSON.stringify({ model: env.aiModel, messages: [{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: message }] }),
  });
  const data: any = await res.json();
  return data?.choices?.[0]?.message?.content;
}

aiRouter.post("/chat", async (req, res) => {
  const message = String(req.body?.message || "").trim();
  if (!message) return res.status(400).json({ success: false, message: "Message is required." });
  if (!env.aiApiKey) return res.json({ success: true, answer: localAnswer(message), local: true });

  try {
    let answer: string | undefined;
    if (env.aiProvider === "gemini") answer = await askGemini(message);
    else if (env.aiProvider === "groq") answer = await askOpenAI(message, "https://api.groq.com/openai/v1");
    else answer = await askOpenAI(message, "https://api.openai.com/v1");

    if (!answer) return res.status(502).json({ success: false, message: "No answer from the AI provider." });
    res.json({ success: true, answer });
  } catch (error: any) {
    res.status(502).json({ success: false, message: error.message });
  }
});
