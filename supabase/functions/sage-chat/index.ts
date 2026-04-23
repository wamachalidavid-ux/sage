const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

function localSageReplyFromMessages(messages: ChatMessage[]): string {
  const latest = messages.filter((message) => message.role === "user").at(-1)?.content.toLowerCase() ?? "";

  if (latest.includes("sleep")) {
    return "For tonight, try one slow breath in and a longer breath out. Let your shoulders soften, unclench your jaw, and choose one thought that can wait until morning.";
  }

  if (
    latest.includes("anxious") ||
    latest.includes("overwhelm") ||
    latest.includes("overwhelmed") ||
    latest.includes("stress")
  ) {
    return "You sound really overloaded right now. Pause and name five things you can see, four you can feel, and three you can hear. Then take one slow breath and ask yourself what needs attention first, not everything at once.";
  }

  if (latest.includes("motivat") || latest.includes("stuck")) {
    return "Let’s make the next step smaller. Pick one action that takes under five minutes, finish only that, and let that be enough to restart your momentum.";
  }

  return "What feels heaviest in this moment, and what would make the next hour feel even slightly gentler or more manageable?";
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
): Promise<{ reply: string; model: string } | null> {
  const configured = Deno.env.get("SAGE_OPENROUTER_MODEL")?.trim();
  const models = [
    configured || "openrouter/auto",
    "mistralai/mistral-7b-instruct-v0.1",
    "meta-llama/llama-3.1-8b-instruct",
  ].filter((value, index, array) => !!value && array.indexOf(value) === index);

  for (const model of models) {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages,
        max_tokens: 450,
        temperature: 0.7,
      }),
    });

    const data = await readJsonSafe(response);
    if (!response.ok) continue;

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
): Promise<{ reply: string; model: string } | null> {
  const model = Deno.env.get("SAGE_OPENAI_MODEL") ?? "gpt-5-mini";
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      input,
      max_output_tokens: 450,
    }),
  });

  const data = await readJsonSafe(response);
  if (!response.ok) return null;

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

  const input = [
    {
      role: "system",
      content:
        "You are Sage, a warm AI wellbeing companion. Be concise, practical, emotionally grounded, and conversational. Ask at most one gentle follow-up question. Do not diagnose. If the user may be in immediate danger or self-harm risk, encourage contacting local emergency services or a trusted person now.",
    },
    ...messages,
  ];

  try {
    if (openRouterKey) {
      const result = await requestOpenRouterReply(openRouterKey, input);
      if (result) {
        return json({ reply: result.reply, provider: "openrouter", model: result.model });
      }
    }

    if (openAiKey) {
      const result = await requestOpenAiReply(openAiKey, input);
      if (result) {
        return json({ reply: result.reply, provider: "openai", model: result.model });
      }
    }

    return json({
      reply: localSageReplyFromMessages(messages),
      provider: "local",
      reason: "all_providers_unavailable",
    });
  } catch {
    return json({
      reply: localSageReplyFromMessages(messages),
      provider: "local",
      reason: "temporary_unavailable",
    });
  }
});
