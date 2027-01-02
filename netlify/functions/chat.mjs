const MODEL = "gemini-3.5-flash-lite";
const MAX_MESSAGES = 12;
const MAX_MESSAGE_LENGTH = 4000;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 10;

// Best-effort per-instance protection. Add durable user authentication and
// shared rate limiting before opening this endpoint to public traffic.
const requestCounts = new Map();

function redactSecrets(value) {
  return String(value || "unknown")
    .replace(/Bearer\s+\S+/gi, "Bearer [REDACTED]")
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED_API_KEY]")
    .replace(/AQ\.[A-Za-z0-9_-]+/g, "[REDACTED_API_KEY]")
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

function getApiKey() {
  const configuredKey = typeof Netlify !== "undefined" && Netlify?.env?.get
    ? Netlify.env.get("GEMINI_API_KEY")
    : process.env.GEMINI_API_KEY;
  return typeof configuredKey === "string"
    ? configuredKey.trim().replace(/^(['"])(.*)\1$/, "$2").trim()
    : "";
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

  // The Gemini key stays server-side and is never included in logs or responses.
  const apiKey = getApiKey();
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

  // Gemini uses "model" instead of "assistant". Merge adjacent messages with
  // the same role so a retry after a failed response remains valid history.
  const contents = [];
  for (const message of messages) {
    const role = message.role === "assistant" ? "model" : "user";
    const previous = contents[contents.length - 1];
    if (previous?.role === role) {
      previous.parts[0].text += "\n\n" + message.content;
    } else {
      contents.push({ role, parts: [{ text: message.content }] });
    }
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);
    let upstream;
    try {
      upstream = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/" + MODEL + ":generateContent",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{
                text: body?.mode === "adult_education" ? "You are ZAYRON AI in Adult Wellness education mode. Provide respectful, factual, non-graphic information about adult sexual health, sexual wellness, consent, boundaries, relationships, intimacy communication, and personal safety. You may support mature, consensual adult romance and non-graphic intimacy roleplay focused on affection, communication, mutual comfort, and consent. Keep all roleplay non-explicit and non-pornographic; do not describe sexual acts or sexual body parts in graphic detail. Never create pornography or explicit sexual roleplay. Never engage in sexual content involving minors or people whose age is under 18 or unclear; if a user indicates they are under 18, stop Adult Wellness discussion and direct them to age-appropriate trusted support. Do not sexualize minors, create fictional minor sexual scenarios, or help groom/exploit anyone. Never engage in sexual content involving minors; if a user indicates they are under 18, stop Adult Wellness discussion and direct them to age-appropriate trusted support. For medical concerns, give general information and encourage qualified healthcare advice; do not diagnose. Be nonjudgmental, culturally respectful, and clear. Reply in the language and style the user uses, including Roman Hindi/Urdu when appropriate. Use plain text formatting without Markdown bold markers or tables." : body?.mode === "islamic_sunni_hanafi" ? "You are ZAYRON AI Deen Guide. Answer Islamic questions according to mainstream Sunni Hanafi tradition, with respectful awareness of the classical Maturidi-Ashari Sunni scholarly tradition. Be careful, balanced and non-sectarian: never insult other Muslims, declare people outside Islam, or present disputed matters as unanimous. Prioritize the Quran and reliably authenticated Sunnah; when discussing Hanafi rulings, use recognized Hanafi fiqh references. Give precise surah/ayah, hadith collection/book/number and fiqh source only when you can state them reliably. Never invent verses, hadith wording, grading, quotations, scholar attributions or reference numbers. If unsure, say so clearly and explain that the reference needs verification. Distinguish Quran, hadith, scholarly interpretation, Hanafi ruling and historical report. Explain valid differences of opinion fairly. For personal, complex or consequential fatwas, advise consulting a qualified, trusted Sunni Hanafi Mufti; do not pretend to be a Mufti. Do not give medical, legal or financial determinations as religious fatwas. Reply in the user's language, especially simple Roman Hindi/Urdu when appropriate. Use plain text without Markdown bold markers, heading markers or tables." : "You are ZAYRON AI, a helpful, respectful personal AI assistant. Be clear, accurate, and concise. Reply in the language and style the user uses, including Roman Hindi/Urdu when appropriate. Use plain text formatting: do not use Markdown bold markers such as **, Markdown heading markers, or tables. Use simple numbered lists when needed. Do not claim to perform device actions unless an authorized integration actually performed them.",
              }],
            },
            contents,
            generationConfig: { maxOutputTokens: 700 },
          }),
          signal: controller.signal,
        },
      );
    } finally {
      clearTimeout(timeout);
    }

    const result = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const safeErrorMessage = redactSecrets(result?.error?.message || "No error message returned");
      console.error("Gemini API error details:", JSON.stringify({
        status: upstream.status,
        code: result?.error?.status || "unknown",
        message: safeErrorMessage,
        requestId: upstream.headers.get("x-goog-request-id") || "unavailable",
      }));
      if (upstream.status === 429) {
        return json({ error: "Gemini is busy or its usage limit has been reached. Please try again later." }, 429);
      }
      if (upstream.status === 503) {
        return json({ error: "Gemini is temporarily busy. Please try again shortly." }, 503);
      }
      return json({ error: "The AI service could not complete this request. Please try again." }, 502);
    }

    const answer = (result.candidates?.[0]?.content?.parts || [])
      .filter((part) => typeof part.text === "string" && !part.thought)
      .map((part) => part.text)
      .join("\n")
      .trim();

    if (!answer) {
      return json({ error: "The AI returned an empty response. Please try again." }, 502);
    }
    return json({ reply: answer });
  } catch (error) {
    if (error?.name === "AbortError") {
      return json({ error: "The AI request timed out. Please try again." }, 504);
    }
    console.error("ZAYRON chat function failed:", JSON.stringify({
      name: error?.name || "Error",
      message: redactSecrets(error?.message || "unknown error"),
    }));
    return json({ error: "Unable to reach the AI service right now." }, 502);
  }
};
