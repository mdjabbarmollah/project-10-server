import { Router } from "express";
import { env } from "../../config/env.js";
import { localAnswer, SYSTEM_PROMPT } from "./knowledge.js";

export const aiRouter = Router();

async function askGemini(message: string) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${env.aiModel}:generateContent`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": env.aiApiKey },
    signal: AbortSignal.timeout(5500),
    body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] }, contents: [{ role: "user", parts: [{ text: message }] }] }),
  });
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
  const data: any = await res.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text;
}

async function askOpenAI(message: string, base: string) {
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.aiApiKey}` },
    signal: AbortSignal.timeout(5500),
    body: JSON.stringify({ model: env.aiModel, messages: [{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: message }] }),
  });
  if (!res.ok) throw new Error(`AI provider HTTP ${res.status}`);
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

    // If the provider returns an empty or blocked answer, fall back to the
    // built-in knowledge base so the assistant never shows an error to users.
    if (!answer) return res.json({ success: true, answer: localAnswer(message), local: true });
    res.json({ success: true, answer });
  } catch (error: any) {
    console.warn("[ai] provider unavailable, using local knowledge:", error?.message || "unknown error");
    res.json({ success: true, answer: localAnswer(message), local: true });
  }
});
