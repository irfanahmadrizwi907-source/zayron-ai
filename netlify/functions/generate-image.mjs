const MODEL = "gemini-3.1-flash-image";
const MAX_PROMPT_LENGTH = 2000;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 3;
const requestCounts = new Map();
const ALLOWED_RATIOS = new Set(["1:1", "9:16", "16:9", "4:5"]);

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

function getApiKey() {
  const key = typeof Netlify !== "undefined" && Netlify?.env?.get
    ? Netlify.env.get("GEMINI_API_KEY")
    : process.env.GEMINI_API_KEY;
  return typeof key === "string" ? key.trim().replace(/^(['"])(.*)\1$/, "$2").trim() : "";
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

  const apiKey = getApiKey();
  if (!apiKey) return json({ error: "Image service is not configured yet. Add GEMINI_API_KEY in Netlify." }, 503);

  const ip = request.headers.get("x-nf-client-connection-ip")
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown";
  if (!allowed(ip)) return json({ error: "Image generation limit reached. Please wait a few minutes." }, 429);

  let body;
  try { body = await request.json(); } catch { return json({ error: "Invalid JSON request." }, 400); }
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim().slice(0, MAX_PROMPT_LENGTH) : "";
  const aspectRatio = ALLOWED_RATIOS.has(body?.aspectRatio) ? body.aspectRatio : "1:1";
  if (prompt.length < 3) return json({ error: "Please describe the image you want to create." }, 400);

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 90000);
    let upstream;
    try {
      upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + MODEL + ":generateContent", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: "Create a high-quality image based on this request. Follow the requested aspect ratio. Prompt: " + prompt }] }],
          generationConfig: {
            responseModalities: ["IMAGE"],
            imageConfig: { aspectRatio },
          },
        }),
        signal: controller.signal,
      });
    } finally { clearTimeout(timeout); }

    const result = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const safeMessage = String(result?.error?.message || "unknown").replace(/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED]").slice(0, 240);
      console.error("Gemini image API error:", JSON.stringify({ status: upstream.status, message: safeMessage }));
      if (upstream.status === 429) return json({ error: "Gemini image quota or rate limit reached. Try again later." }, 429);
      if (upstream.status === 503) return json({ error: "The image service is busy. Please try again shortly." }, 503);
      if (upstream.status === 400 || upstream.status === 403) return json({ error: "Gemini image generation is unavailable for this API key or request. Check model access and billing in Google AI Studio." }, 502);
      return json({ error: "The image service could not complete this request." }, 502);
    }

    const parts = result.candidates?.[0]?.content?.parts || [];
    const imagePart = parts.find((part) => part.inlineData?.data && /^image\/(png|jpeg|webp)$/.test(part.inlineData.mimeType || ""));
    if (!imagePart) {
      const blocked = result.promptFeedback?.blockReason || result.candidates?.[0]?.finishReason;
      return json({ error: blocked ? "This prompt could not be generated. Please revise it and try again." : "The image service returned no image. Please try again." }, 502);
    }
    const mimeType = imagePart.inlineData.mimeType;
    return json({ image: "data:" + mimeType + ";base64," + imagePart.inlineData.data, mimeType, model: MODEL });
  } catch (error) {
    if (error?.name === "AbortError") return json({ error: "Image generation took too long. Please try again." }, 504);
    console.error("ZAYRON image function failed:", JSON.stringify({ name: error?.name || "Error" }));
    return json({ error: "Unable to reach the image service right now." }, 502);
  }
};
