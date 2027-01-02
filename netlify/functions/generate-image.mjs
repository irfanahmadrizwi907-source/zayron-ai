const MODEL = "@cf/black-forest-labs/flux-1-schnell";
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

function getEnv(name) {
  const value = typeof Netlify !== "undefined" && Netlify?.env?.get
    ? Netlify.env.get(name)
    : process.env[name];
  return typeof value === "string" ? value.trim().replace(/^(['"])(.*)\1$/, "$2").trim() : "";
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

function dimensions(ratio) {
  switch (ratio) {
    case "9:16": return { width: 576, height: 1024 };
    case "16:9": return { width: 1024, height: 576 };
    case "4:5": return { width: 816, height: 1024 };
    default: return { width: 1024, height: 1024 };
  }
}

function bytesToBase64(bytes) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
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

  const accountId = getEnv("CLOUDFLARE_ACCOUNT_ID");
  const apiToken = getEnv("CLOUDFLARE_API_TOKEN");
  if (!accountId || !apiToken) {
    return json({ error: "Image service setup is incomplete. Add CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in Netlify." }, 503);
  }

  const ip = request.headers.get("x-nf-client-connection-ip")
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown";
  if (!allowed(ip)) return json({ error: "Image generation limit reached. Please wait a few minutes." }, 429);

  let body;
  try { body = await request.json(); } catch { return json({ error: "Invalid JSON request." }, 400); }
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim().slice(0, MAX_PROMPT_LENGTH) : "";
  const aspectRatio = ALLOWED_RATIOS.has(body?.aspectRatio) ? body.aspectRatio : "1:1";
  const category = ["general", "romantic", "sensual", "educational"].includes(body?.category) ? body.category : "general";
  if (category !== "general" && body?.adultMode !== true) return json({ error: "Turn on 18+ Adult Wellness Mode before using Adult Art Studio." }, 403);
  if (prompt.length < 3) return json({ error: "Please describe the image you want to create." }, 400);

  const adultStyleGuidance = {
    romantic: "Create tasteful, non-explicit romantic artwork of consenting adults. Keep all people clearly adult and fully clothed. Focus on affection, warmth, elegant styling and emotional connection. No nudity, sexual activity, pornography or minors. ",
    sensual: "Create a tasteful, non-explicit fine-art portrait of consenting adults who are clearly adults and fully clothed. Use elegant lighting, fashion and atmosphere only. No nudity, sexual activity, pornography or minors. ",
    educational: "Create a respectful, non-graphic educational visual about adult sexual health, wellbeing, consent or relationships. Use clean textbook or infographic styling, neutral clinical language and age-appropriate adult subjects. No eroticization, explicit sexual detail, pornography or minors. ",
  };
  const safePrompt = category === "general" ? prompt : adultStyleGuidance[category] + prompt;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 90000);
    let upstream;
    try {
      upstream = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${MODEL}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiToken}`,
          },
          // FLUX.1 Schnell accepts prompt and steps only; it rejects width/height.
          body: JSON.stringify({ prompt: safePrompt, steps: 4 }),
          signal: controller.signal,
        },
      );
    } finally { clearTimeout(timeout); }

    const contentType = upstream.headers.get("content-type") || "";
    let imageData = "";
    let mimeType = contentType.includes("image/jpeg") ? "image/jpeg" : "image/png";
    let result = {};
    if (contentType.includes("application/json")) {
      result = await upstream.json().catch(() => ({}));
      const image = result?.result?.image || result?.result?.data?.[0]?.image || result?.image;
      if (typeof image === "string" && image.length > 100) imageData = image.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "");
    } else if (contentType.startsWith("image/") && upstream.ok) {
      imageData = bytesToBase64(new Uint8Array(await upstream.arrayBuffer()));
      mimeType = contentType.split(";")[0];
    } else {
      result = await upstream.json().catch(() => ({}));
    }

    if (!upstream.ok || result?.success === false || !imageData) {
      const providerMessage = String(result?.errors?.[0]?.message || result?.error?.message || "unknown")
        .replace(/Bearer\s+[^\s]+/gi, "Bearer [REDACTED]").slice(0, 220);
      console.error("Cloudflare image API error:", JSON.stringify({ status: upstream.status, message: providerMessage }));
      if (upstream.status === 429) return json({ error: "Cloudflare free image quota or rate limit reached. Please try again after the daily limit resets." }, 429);
      if (upstream.status === 401 || upstream.status === 403) return json({ error: "Cloudflare rejected the API token. Check that it has Workers AI permission." }, 502);
      if (upstream.status === 400) return json({ error: "Cloudflare could not process this image prompt or size. Please try a simpler prompt." }, 400);
      if (upstream.status === 503) return json({ error: "Cloudflare image service is busy. Please try again shortly." }, 503);
      return json({ error: "Cloudflare image generation failed. Please check your Workers AI account and quota." }, 502);
    }

    return json({ image: `data:${mimeType};base64,${imageData}`, mimeType, model: MODEL });
  } catch (error) {
    if (error?.name === "AbortError") return json({ error: "Image generation took too long. Please try again." }, 504);
    console.error("ZAYRON image function failed:", JSON.stringify({ name: error?.name || "Error" }));
    return json({ error: "Unable to reach the image service right now." }, 502);
  }
};
