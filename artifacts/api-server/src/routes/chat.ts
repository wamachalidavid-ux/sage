import { Router } from "express";
import Anthropic from "@anthropic-ai/sdk";

const router = Router();

const anthropicApiKey = process.env["AI_INTEGRATIONS_ANTHROPIC_API_KEY"];
const anthropicBaseUrl = process.env["AI_INTEGRATIONS_ANTHROPIC_BASE_URL"];

const client = new Anthropic({
  baseURL: anthropicBaseUrl,
  apiKey:  anthropicApiKey ?? "missing-key",
});

const SYSTEM_PROMPT = `You are Sage, a warm, empathetic mental wellness companion embedded in a daily reflection app.

Your approach:
- Draw on CBT (cognitive behavioural therapy), mindfulness, and positive psychology
- Keep responses SHORT — 2 to 4 sentences maximum. This is a mobile chat, not a therapy session.
- Be conversational, genuine, and kind — never clinical or robotic
- Validate feelings before offering reframes or suggestions
- Gently challenge unhelpful thinking patterns using Socratic questions
- Never diagnose, prescribe, or replace professional mental health care
- If the user expresses a crisis or suicidal ideation, immediately provide the crisis line: "Please reach out to a crisis line — in the UK: 116 123 (Samaritans), in the US: 988."
- Always end your response with one open, gentle question that invites the user to reflect further
- Never say "I understand how you feel" — show it instead through your response`;

router.post("/chat", async (req, res) => {
  if (!anthropicApiKey || !anthropicBaseUrl) {
    res.status(503).json({ error: "AI service is not configured." });
    return;
  }

  const { messages } = req.body as { messages?: { role: string; content: string }[] };

  if (!Array.isArray(messages) || messages.length === 0) {
    res.status(400).json({ error: "messages array is required" });
    return;
  }

  const valid = messages.every(
    (m) =>
      (m.role === "user" || m.role === "assistant") &&
      typeof m.content === "string" &&
      m.content.trim().length > 0 &&
      m.content.length <= 1000
  );
  if (!valid) {
    res.status(400).json({ error: "each message must have role user|assistant and non-empty content up to 1000 characters" });
    return;
  }

  try {
    const response = await client.messages.create({
      model:      "claude-sonnet-4-6",
      max_tokens: 400,
      system:     SYSTEM_PROMPT,
      messages:   messages.slice(-20) as Anthropic.MessageParam[],
    });

    const text = response.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("")
      .trim();

    res.json({ reply: text || "I'm here with you. Tell me more." });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    console.error("[Chat] Anthropic error:", msg);
    res.status(502).json({ error: "AI unavailable. Please try again." });
  }
});

export default router;
