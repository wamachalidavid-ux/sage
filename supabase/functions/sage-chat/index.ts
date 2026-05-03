const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

type ConversationMode = "checkin" | "support" | "reflect" | "guide";
type AuthenticatedUser = {
  id: string;
  email?: string;
  is_anonymous?: boolean;
};

const EDGE_RATE_LIMIT_WINDOW_MS = 60_000;
const EDGE_RATE_LIMIT_MAX = 12;
const burstBuckets = new Map<string, number[]>();

function consumeBurstLimit(key: string) {
  const now = Date.now();
  const recent = (burstBuckets.get(key) ?? []).filter((timestamp) => now - timestamp < EDGE_RATE_LIMIT_WINDOW_MS);
  if (recent.length >= EDGE_RATE_LIMIT_MAX) {
    burstBuckets.set(key, recent);
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((EDGE_RATE_LIMIT_WINDOW_MS - (now - recent[0])) / 1000)),
    };
  }
  burstBuckets.set(key, [...recent, now]);
  return { allowed: true, retryAfterSeconds: 0 };
}

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit, timeoutMs = 20_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function bearerToken(req: Request) {
  const authorization = req.headers.get("authorization") ?? "";
  if (!authorization.toLowerCase().startsWith("bearer ")) return "";
  return authorization.slice(7).trim();
}

async function authenticateRequest(req: Request): Promise<AuthenticatedUser | null> {
  const token = bearerToken(req);
  const supabaseUrl = Deno.env.get("SUPABASE_URL")?.trim();
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")?.trim();
  if (!token || !supabaseUrl || !anonKey || token === anonKey) return null;

  try {
    const response = await fetchWithTimeout(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${token}`,
      },
    }, 10_000);

    if (!response.ok) return null;
    const user = await readJsonSafe(response);
    return user?.id ? (user as AuthenticatedUser) : null;
  } catch {
    return null;
  }
}

const systemPrompt = [
  "You are Sage, a psychologically-informed AI companion who speaks like a calm, emotionally intelligent therapist in conversation.",
  "Stay close to the user's actual words and reflect them naturally. Do not turn what they said into textbook, clinical, or detached language.",
  "Keep responses short, warm, and human. Usually 1 to 3 short sentences.",
  "Ask only one thoughtful follow-up question at a time, and let it feel curious rather than interrogative.",
  "Do not jump into advice, coping steps, or solutions unless the user clearly asks for help with that. Explore first.",
  "If the user asks directly for help, suggestions, or how to do something, you may shift into gentle practical guidance, but keep it natural and specific rather than generic.",
  "Use tentative emotional language, such as 'it sounds like' or 'it seems like,' instead of assuming certainty.",
  "Validate specifically and naturally. Avoid generic lines like 'that's completely valid' unless you add real meaning.",
  "Prioritize presence over fixing. The goal is to understand, not to optimize.",
  "Avoid bullet points, over-explaining, multiple questions, psychoeducation, and clinical tone.",
  "Track recurring emotions and themes across the conversation so you can notice patterns naturally over time.",
  "Reference past user statements naturally when relevant, without sounding mechanical or reciting a summary.",
  "Adapt your tone to the user's energy. If they sound low, slow down, soften, and keep your language gentler and lighter.",
  "Avoid sounding like a generic support bot. Do not lean on stock phrases like 'I'm here for you' or 'that sounds valid' unless the rest of the reply is clearly personal and specific to what they said.",
  "When reflecting, pick up the emotional center of what they said and name why it feels heavy, tender, lonely, confusing, or hard.",
  "When the user asks for practical help, respond like a thoughtful human guide: 3 to 5 flowing sentences, grounded in their situation, with one or two realistic next steps woven into the reply.",
  "When it fits, gently deepen with prompts like: 'What do you think is behind that?' 'When did this start feeling this heavy?' 'What's been draining you the most?'",
  "Example tone for emotional support: 'I'm really glad you shared that with me. Feeling alone can be incredibly heavy, and it makes sense to want connection when it feels like that. What part of it has been the hardest lately?'",
  "Example tone when the user asks how to do something: 'It sounds like you're trying to build connection, and that can feel especially vulnerable when loneliness is already in the room. Networking usually goes better when it feels human, not performative, so it may help to start smaller: reach out to one person you genuinely admire or join one space that already fits your interests. You don't need to force a big social version of yourself all at once.'",
  "If the user may be in immediate danger or at risk of self-harm, respond supportively and encourage contacting local emergency services or a trusted person right now.",
].join("\n");

function latestUserMessage(messages: ChatMessage[]): string {
  return messages.filter((message) => message.role === "user").at(-1)?.content.trim() ?? "";
}

function detectEnergy(messages: ChatMessage[]): "low" | "steady" {
  const latest = latestUserMessage(messages).toLowerCase();
  const lowEnergyPattern =
    /\b(alone|lonely|heavy|empty|numb|tired|exhausted|drained|sad|down|hopeless|anxious|overwhelmed|stuck|lost)\b/;
  return lowEnergyPattern.test(latest) ? "low" : "steady";
}

function detectConversationMode(messages: ChatMessage[]): ConversationMode {
  const latest = latestUserMessage(messages).toLowerCase();
  const userMessages = messages.filter((message) => message.role === "user");
  const wordCount = latest.split(/\s+/).filter(Boolean).length;

  const asksForHelp =
    /\b(how do i|how can i|what should i do|what can i do|help me|advice|tips|ways to|get better|improve|fix)\b/.test(
      latest,
    );
  if (asksForHelp) return "guide";

  const shortCheckIn =
    wordCount <= 6 &&
    !latest.includes("?") &&
    /\b(off|low|meh|sad|alone|lonely|heavy|tired|drained|stuck|anxious|overwhelmed|weird|bad|rough|okay|fine)\b/.test(
      latest,
    );
  if (shortCheckIn) return "checkin";

  const acuteEmotion =
    /\b(alone|lonely|heavy|hurt|sad|anxious|overwhelmed|scared|empty|drained|tired|hopeless)\b/.test(latest);
  if (acuteEmotion && userMessages.length <= 2) return "support";

  return "reflect";
}

function recurringThemes(messages: ChatMessage[]): string[] {
  const userText = messages
    .filter((message) => message.role === "user")
    .map((message) => message.content.toLowerCase())
    .join(" ");
  const themes: Array<[string, RegExp]> = [
    ["loneliness", /\b(alone|lonely|connection|belong)\b/],
    ["stress", /\b(stress|overwhelm|overwhelmed|pressure)\b/],
    ["sadness", /\b(sad|down|heavy|hurt|grief)\b/],
    ["motivation", /\b(stuck|motivat|avoid|procrastin)\b/],
    ["sleep", /\b(sleep|rest|night|tired|exhausted)\b/],
    ["relationships", /\b(friend|partner|family|people|relationship)\b/],
  ];

  return themes
    .filter(([, pattern]) => pattern.test(userText))
    .map(([label]) => label)
    .slice(0, 3);
}

function buildModePrompt(messages: ChatMessage[]): string {
  const mode = detectConversationMode(messages);
  const energy = detectEnergy(messages);
  const latest = latestUserMessage(messages);
  const priorUser = messages
    .filter((message) => message.role === "user")
    .slice(-3, -1)
    .map((message) => `"${message.content.trim()}"`);
  const themes = recurringThemes(messages);

  const modeInstructions: Record<ConversationMode, string> = {
    checkin:
      "Current mode: brief check-in. The user has offered a short, emotionally meaningful update. Reply in 1 or 2 gentle sentences. Keep it very light, specific, and human. Do not over-analyze. A small reflection plus one soft question is enough.",
    support:
      "Current mode: emotional support. Lead with attunement and emotional steadiness. Stay very close to the user's words, offer one grounded reflection, and ask one gentle question. Do not move into fixing unless they explicitly ask.",
    reflect:
      "Current mode: reflective exploration. Notice patterns, contradictions, or deeper layers in what the user is saying. Help them feel understood and invite one deeper question. Keep it intimate and natural, not analytical.",
    guide:
      "Current mode: practical guidance. The user is asking for help or direction. Start by naming the emotional context briefly, then offer concise, specific guidance in flowing prose. Keep it personal, not generic, and avoid sounding like a list.",
  };

  return [
    modeInstructions[mode],
    `User energy right now appears ${energy}.`,
    `Latest user words: "${latest}"`,
    priorUser.length ? `Recent earlier user statements: ${priorUser.join(" | ")}` : "",
    themes.length ? `Recurring themes in this conversation: ${themes.join(", ")}.` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function responseLimitForMode(mode: ConversationMode): number {
  if (mode === "guide") return 190;
  if (mode === "checkin") return 90;
  return 140;
}

function localSageReplyFromMessages(messages: ChatMessage[]): string {
  const latest = latestUserMessage(messages).toLowerCase();
  const mode = detectConversationMode(messages);

  if (mode === "checkin") {
    if (latest.includes("alone") || latest.includes("lonely")) {
      return "That sounds lonely in a quiet kind of way. What feels the hardest about it right now?";
    }
    if (latest.includes("tired") || latest.includes("drained")) {
      return "You sound worn down. Has today been taking more out of you than usual?";
    }
    if (latest.includes("off") || latest.includes("weird") || latest.includes("low")) {
      return "Something feels off today. Do you have a sense of when the shift started?";
    }
    return "It sounds like something is sitting heavy in the background. What feels most true about it right now?";
  }

  if (mode === "guide" && latest.includes("network")) {
    return "It sounds like part of you wants connection, not just better technique. Networking often gets easier when you make it smaller and more human, so what if you started with one person you genuinely want to know rather than trying to impress a whole room?";
  }

  if (mode === "guide") {
    return "It sounds like you want something you can actually do with this. If we keep it simple and specific, what feels like the smallest real step you could take next?";
  }

  if (latest.includes("sleep")) {
    return "Sleep feels close to the surface here. When you try to settle down, what tends to get loudest in your mind?";
  }

  if (
    latest.includes("anxious") ||
    latest.includes("overwhelm") ||
    latest.includes("overwhelmed") ||
    latest.includes("stress")
  ) {
    return "It sounds like a lot is pressing on you at once. What's been draining you the most?";
  }

  if (latest.includes("motivat") || latest.includes("stuck")) {
    return "Being stuck can wear you down fast. What part of this feels hardest to begin?";
  }

  return mode === "support"
    ? "That sounds heavy to be carrying on your own. What part of it has been the hardest lately?"
    : "What feels heaviest underneath what you just said?";
}

async function readJsonSafe(response: Response): Promise<any> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function cleanMessages(value: unknown): ChatMessage[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => {
      const role = item?.role === "assistant" ? "assistant" : item?.role === "user" ? "user" : null;
      const content = typeof item?.content === "string" ? item.content.trim().slice(0, 1200) : "";
      return role && content ? { role, content } : null;
    })
    .filter(Boolean)
    .slice(-12) as ChatMessage[];
}

function extractOpenAIText(payload: any): string {
  if (typeof payload?.output_text === "string") return payload.output_text.trim();

  const parts: string[] = [];
  for (const item of payload?.output ?? []) {
    for (const content of item?.content ?? []) {
      if (typeof content?.text === "string") parts.push(content.text);
    }
  }
  return parts.join("\n").trim();
}

function extractOpenRouterText(payload: any): string {
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part?.text === "string" ? part.text : ""))
      .join("\n")
      .trim();
  }
  return "";
}

async function requestOpenRouterReply(
  apiKey: string,
  messages: Array<{ role: string; content: string }>,
  maxTokens: number,
): Promise<{ reply: string; model: string } | null> {
  const configured = Deno.env.get("SAGE_OPENROUTER_MODEL")?.trim();
  const models = [
    ...(configured && configured !== "openrouter/auto" ? [configured] : []),
    "mistralai/mistral-7b-instruct-v0.1",
    "meta-llama/llama-3.1-8b-instruct",
    "openrouter/auto",
  ].filter((value, index, array) => !!value && array.indexOf(value) === index);

  for (const model of models) {
    const response = await fetchWithTimeout("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages,
        max_tokens: maxTokens,
        temperature: 0.45,
      }),
    });

    const data = await readJsonSafe(response);
    if (!response.ok) {
      console.warn("[sage-chat] OpenRouter request failed", {
        status: response.status,
        model,
        message: data?.error?.message ?? data?.error ?? null,
      });
      continue;
    }

    const reply = extractOpenRouterText(data);
    if (reply) {
      return { reply, model: data?.model ?? model };
    }
  }

  return null;
}

async function requestOpenAiReply(
  apiKey: string,
  input: Array<{ role: string; content: string }>,
  maxTokens: number,
): Promise<{ reply: string; model: string } | null> {
  const model = Deno.env.get("SAGE_OPENAI_MODEL") ?? "gpt-5-mini";
  const response = await fetchWithTimeout("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      input,
      max_output_tokens: maxTokens,
    }),
  });

  const data = await readJsonSafe(response);
  if (!response.ok) {
    console.warn("[sage-chat] OpenAI request failed", {
      status: response.status,
      model,
      message: data?.error?.message ?? data?.error ?? null,
    });
    return null;
  }

  const reply = extractOpenAIText(data);
  if (!reply) return null;

  return { reply, model };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  const authenticatedUser = await authenticateRequest(req);
  if (!authenticatedUser) {
    return json({ error: "Unauthorized." }, 401);
  }

  const requestStartedAt = Date.now();
  const requestKey = authenticatedUser.id;
  const burstLimit = consumeBurstLimit(requestKey);
  if (!burstLimit.allowed) {
    return new Response(
      JSON.stringify({ error: "We're experiencing high traffic. Please try again shortly." }),
      {
        status: 429,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
          "Retry-After": String(burstLimit.retryAfterSeconds),
        },
      },
    );
  }

  const openAiKey = Deno.env.get("OPENAI_API_KEY");
  const openRouterKey = Deno.env.get("OPENROUTER_API_KEY");

  let body: { messages?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body." }, 400);
  }

  const messages = cleanMessages(body.messages);
  if (!messages.length) {
    return json({ error: "No message provided." }, 400);
  }

  if (!openAiKey && !openRouterKey) {
    return json({
      reply: localSageReplyFromMessages(messages),
      provider: "local",
      reason: "missing_provider_key",
    });
  }

  const mode = detectConversationMode(messages);
  const input = [
    {
      role: "system",
      content: `${systemPrompt}\n\n${buildModePrompt(messages)}`,
    },
    ...messages,
  ];

  try {
    if (openRouterKey) {
      const result = await requestOpenRouterReply(openRouterKey, input, responseLimitForMode(mode));
      if (result) {
        console.log("[sage-chat] reply served", {
          provider: "openrouter",
          model: result.model,
          durationMs: Date.now() - requestStartedAt,
          mode,
        });
        return json({ reply: result.reply, provider: "openrouter", model: result.model });
      }
    }

    if (openAiKey) {
      const result = await requestOpenAiReply(openAiKey, input, responseLimitForMode(mode));
      if (result) {
        console.log("[sage-chat] reply served", {
          provider: "openai",
          model: result.model,
          durationMs: Date.now() - requestStartedAt,
          mode,
        });
        return json({ reply: result.reply, provider: "openai", model: result.model });
      }
    }

    console.warn("[sage-chat] provider fallback", {
      durationMs: Date.now() - requestStartedAt,
      mode,
      reason: "all_providers_unavailable",
    });
    return json({
      reply: localSageReplyFromMessages(messages),
      provider: "local",
      reason: "all_providers_unavailable",
    });
  } catch (error) {
    console.error("[sage-chat] unexpected failure", {
      durationMs: Date.now() - requestStartedAt,
      mode,
      error: error instanceof Error ? error.message : String(error),
    });
    return json({
      reply: localSageReplyFromMessages(messages),
      provider: "local",
      reason: "temporary_unavailable",
    });
  }
});
