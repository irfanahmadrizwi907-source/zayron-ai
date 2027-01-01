const MODEL = "gpt-6.3-astra";
const MAX_MESSAGES = 12;
const MAX_MESSAGE_LENGTH = 4000;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 10;

// Best-effort per-instance protection. Add durable user authentication and
// shared rate limiting before opening this endpoint to public traffic.
const requestCounts = new Map();

function redactSecrets(value) {
  return String(value || "unknown")
    .replace(/Bearer\\s+\\S+/gi, "Bearer [REDACTED]")
    .replace(/sk-[A-Za-z0-9_-]+/g, "[REDACTED_API_KEY]")
    .slice(0, 300);
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}

function allowed(ip) {
  const now = Date.now();
  const current = requestCounts.get(ip);
  if (!current || now - current.startedAt >= WINDOW_MS) {
    requestCounts.set(ip, { startedAt: now, count: 1 });
    return true;
  }
  if (current.count >= MAX_REQUESTS_PER_WINDOW) return false;
  current.count += 1;
  return true;
}

export default async (request) => {
  if (request.method === "OPTIONS") return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });

  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

  // Remove accidental surrounding whitespace or copied quote characters.
  // The secret remains server-side and is never included in logs or responses.
  const configuredKey = process.env.OPENAI_API_KEY;
  const apiKey = typeof configuredKey === "string"
    ? configuredKey.trim().replace(/^(['"])(.*)\\1$/, "$2").trim()
    : "";
  if (!apiKey) return json({ error: "AI service is not configured yet." }, 503);

  const ip = request.headers.get("x-nf-client-connection-ip")
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown";
  if (!allowed(ip)) return json({ error: "Too many requests. Please wait a few minutes." }, 429);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid JSON request." }, 400);
  }

  if (!Array.isArray(body?.messages)) return json({ error: "Messages are required." }, 400);

  const messages = body.messages
    .slice(-MAX_MESSAGES)
    .filter((item) => item && ["user", "assistant"].includes(item.role)
      && typeof item.content === "string")
    .map((item) => ({
      role: item.role,
      content: item.content.trim().slice(0, MAX_MESSAGE_LENGTH),
    }))
    .filter((item) => item.content.length > 0);

  if (!messages.length || !messages.some((item) => item.role === "user")) {
    return json({ error: "Please send a message first." }, 400);
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);
    let upstream;
    try {
      upstream = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: MODEL,
          instructions: "You are ZAYRON AI, a helpful, respectful personal AI assistant. Be clear, accurate, and concise. Do not claim to perform device actions unless an authorized integration actually performed them.",
          input: messages,
          reasoning: { effort: "low" },
          max_output_tokens: 700,
          store: false,
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    const result = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const safeErrorMessage = redactSecrets(result?.error?.message || "No error message returned");
      console.error("OpenAI API error details:", JSON.stringify({
        status: upstream.status,
        code: result?.error?.code || "unknown",
        type: result?.error?.type || "unknown",
        message: safeErrorMessage,
        requestId: upstream.headers.get("x-request-id") || "unavailable",
      }));
      if (upstream.status === 429) return json({ error: "AI service is busy or its usage limit has been reached. Please try again later." }, 429);
      return json({ error: "The AI service could not complete this request. Please try again." }, 502);
    }

    const answer = (result.output || [])
      .flatMap((item) => item.content || [])
      .filter((item) => item.type === "output_text")
      .map((item) => item.text || "")
      .join("\n")
      .trim();

    if (!answer) return json({ error: "The AI returned an empty response. Please try again." }, 502);
    return json({ reply: answer });
  } catch (error) {
    if (error?.name === "AbortError") return json({ error: "The AI request timed out. Please try again." }, 504);
    console.error("ZAYRON chat function failed:", JSON.stringify({
      name: error?.name || "Error",
      message: redactSecrets(error?.message || "unknown error"),
    }));
    return json({ error: "Unable to reach the AI service right now." }, 502);
  }
};
