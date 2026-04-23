const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  const openAiKey = Deno.env.get("OPENAI_API_KEY");
  const openRouterKey = Deno.env.get("OPENROUTER_API_KEY");
  if (!openAiKey && !openRouterKey) {
    return json({ error: "Sage AI is not configured. Add OPENAI_API_KEY or OPENROUTER_API_KEY to Supabase Edge Function secrets." }, 503);
  }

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
      const model = Deno.env.get("SAGE_OPENROUTER_MODEL") ?? "openrouter/auto";
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${openRouterKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages: input,
          max_tokens: 450,
          temperature: 0.7,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        const message = data?.error?.message ?? "Sage AI request failed.";
        return json({ error: message }, response.status);
      }

      const reply = extractOpenRouterText(data);
      if (!reply) {
        return json({ error: "Sage returned an empty response." }, 502);
      }

      return json({ reply, provider: "openrouter", model: data?.model ?? model });
    }

    if (openAiKey) {
      const model = Deno.env.get("SAGE_OPENAI_MODEL") ?? "gpt-5-mini";
      const response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${openAiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          input,
          max_output_tokens: 450,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        const message = data?.error?.message ?? "Sage AI request failed.";
        return json({ error: message }, response.status);
      }

      const reply = extractOpenAIText(data);
      if (!reply) {
        return json({ error: "Sage returned an empty response." }, 502);
      }

      return json({ reply, provider: "openai", model });
    }

    return json({ error: "Sage AI is not configured." }, 503);
  } catch {
    return json({ error: "Sage AI is temporarily unavailable." }, 502);
  }
});
