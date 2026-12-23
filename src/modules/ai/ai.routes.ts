import { Router } from "express";
import { env } from "../../config/env.js";
import { localAnswer, SYSTEM_PROMPT } from "./knowledge.js";

export const aiRouter = Router();

const GEMINI_FALLBACK_MODEL = "gemini-3.5-flash-lite";
const GEMINI_TIMEOUT_MS = 9000;

async function geminiGenerate(model: string, message: string) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  // Flash-Lite models answer much faster with low thinking, which keeps the
  // total response time well under the client and Vercel function limits.
  // Thinking tokens count toward the output limit, so keep it generous.
  const generationConfig: Record<string, unknown> = { maxOutputTokens: 2048 };
  if (model.includes("flash-lite")) generationConfig.thinkingConfig = { thinkingLevel: "low" };
  const body = {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [{ role: "user", parts: [{ text: message }] }],
    generationConfig,
  };
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": env.aiApiKey },
    signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Gemini ${model} HTTP ${res.status}`);
  const data: any = await res.json();
  const candidate = data?.candidates?.[0];
  const text = (candidate?.content?.parts || [])
    .map((part: any) => part?.text || "")
    .join("")
    .trim();
  return { text, finishReason: candidate?.finishReason as string | undefined };
}

async function geminiAnswer(model: string, message: string) {
  // A cut-off answer (MAX_TOKENS) is retried once before giving up.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const { text, finishReason } = await geminiGenerate(model, message);
    if (text && finishReason !== "MAX_TOKENS") return text;
  }
  throw new Error(`Gemini ${model} returned no complete answer`);
}

async function askGemini(message: string) {
  // Try the configured model and the lighter fallback model in parallel and
  // use the first valid answer. A busy primary model (HTTP 503) can no longer
  // delay or block a real AI reply.
  const models = Array.from(new Set([env.aiModel, GEMINI_FALLBACK_MODEL].filter(Boolean)));
  try {
    return await new Promise<string>((resolve, reject) => {
      let pending = models.length;
      for (const model of models) {
        geminiAnswer(model, message)
          .then((answer) => {
            if (answer) resolve(answer);
            else throw new Error(`Gemini ${model} returned an empty answer`);
          })
          .catch((error: any) => {
            pending -= 1;
            if (pending === 0) reject(error);
          });
      }
    });
  } catch (error: any) {
    console.warn("[ai] all Gemini models unavailable:", error?.message || "unknown error");
    throw new Error("All Gemini models failed");
  }
}

async function askOpenAI(message: string, base: string) {
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.aiApiKey}` },
    signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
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
