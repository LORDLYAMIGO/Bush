const REDIRECT_URL = "https://www.youtube.com/watch?v=8e4Sf6rL3zk";
const DEFAULT_MODEL = "models/gemini-flash-latest";
const SETTINGS_KEY = "guardianSettings";
const API_KEY_FIELD = "geminiApiKey";
const CACHE_KEY = "decisionCache";
const CACHE_TTL_MS = 10 * 60 * 1000;

const defaultSettings = {
  isEnabled: true,
  lockUntil: 0,
  redirectUrl: REDIRECT_URL,
  geminiModel: DEFAULT_MODEL
};

chrome.runtime.onInstalled.addListener(async () => {
  const stored = await chrome.storage.local.get([SETTINGS_KEY]);
  if (!stored[SETTINGS_KEY]) {
    await chrome.storage.local.set({ [SETTINGS_KEY]: defaultSettings });
  }
  const cache = await chrome.storage.local.get([CACHE_KEY]);
  if (!cache[CACHE_KEY]) {
    await chrome.storage.local.set({ [CACHE_KEY]: {} });
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const handler = messageRouter[message?.type];
  if (!handler) {
    sendResponse({ error: "Unknown message" });
    return;
  }
  handler(message)
    .then(sendResponse)
    .catch((error) => {
      console.error(error);
      sendResponse({ error: error.message || "Unexpected error" });
    });
  return true;
});

const messageRouter = {
  async CHECK_VIDEO(payload) {
    const [{ [SETTINGS_KEY]: settings = defaultSettings }, { [API_KEY_FIELD]: apiKey }, { [CACHE_KEY]: cache = {} }] =
      await Promise.all([
        chrome.storage.local.get([SETTINGS_KEY]),
        chrome.storage.local.get([API_KEY_FIELD]),
        chrome.storage.local.get([CACHE_KEY])
      ]);

    const mergedSettings = { ...defaultSettings, ...settings };
    const now = Date.now();
    const lockActive = mergedSettings.lockUntil > now;
    const enforcementActive = mergedSettings.isEnabled || lockActive;

    if (!enforcementActive) {
      return { action: "allow", reason: "Extension paused" };
    }

    if (!apiKey) {
      return { action: "allow", error: "Add a Gemini API key in the popup." };
    }

    const cacheEntry = cache[payload.videoId];
    if (cacheEntry && cacheEntry.expiry > now) {
      return cacheEntry.decision;
    }

    const decision = await scoreTitle({
      title: payload.title,
      apiKey,
      model: mergedSettings.geminiModel,
      redirectUrl: mergedSettings.redirectUrl
    });

    const updatedCache = {
      ...cache,
      [payload.videoId]: {
        decision,
        expiry: now + CACHE_TTL_MS
      }
    };
    await chrome.storage.local.set({ [CACHE_KEY]: updatedCache });
    return decision;
  },

  async SAVE_API_KEY({ apiKey }) {
    if (!apiKey || apiKey.length < 10) {
      throw new Error("API key looks invalid");
    }
    await chrome.storage.local.set({ [API_KEY_FIELD]: apiKey });
    return { ok: true };
  },

  async SET_ENABLED({ isEnabled }) {
    const { [SETTINGS_KEY]: settings = defaultSettings } = await chrome.storage.local.get([SETTINGS_KEY]);
    const now = Date.now();
    if (settings.lockUntil > now && !isEnabled) {
      throw new Error("Lock-in mode prevents disabling right now.");
    }
    const nextSettings = { ...defaultSettings, ...settings, isEnabled: Boolean(isEnabled) };
    await chrome.storage.local.set({ [SETTINGS_KEY]: nextSettings });
    return { ok: true, settings: nextSettings };
  },

  async LOCK_EXTENSION({ minutes }) {
    const duration = Number(minutes);
    if (!Number.isFinite(duration) || duration <= 0) {
      throw new Error("Minutes must be a positive number");
    }
    const lockUntil = Date.now() + duration * 60 * 1000;
    const { [SETTINGS_KEY]: settings = defaultSettings } = await chrome.storage.local.get([SETTINGS_KEY]);
    const nextSettings = { ...defaultSettings, ...settings, lockUntil, isEnabled: true };
    await chrome.storage.local.set({ [SETTINGS_KEY]: nextSettings });
    return { ok: true, settings: nextSettings };
  },

  async GET_STATUS() {
    const [{ [SETTINGS_KEY]: settings = defaultSettings }, { [API_KEY_FIELD]: apiKey }] = await Promise.all([
      chrome.storage.local.get([SETTINGS_KEY]),
      chrome.storage.local.get([API_KEY_FIELD])
    ]);
    return {
      settings: { ...defaultSettings, ...settings },
      hasApiKey: Boolean(apiKey)
    };
  }
};

async function scoreTitle({ title, apiKey, model, redirectUrl }) {
  const prompt = [
    "You judge whether a YouTube title is acceptable during study sessions.",
    "Respond with exactly one of the following:",
    "ALLOW_EDUCATION  -> Clearly educational (learning, tutorials, science, history, math, research, documentaries, study tips).",
    "ALLOW_MUSIC      -> Music that helps studying (lofi, classical, jazz, ambient, white noise, focus mixes, instrumental, rain sounds).",
    "BLOCK: <reason>  -> Everything else.",
    "Do not add extra commentary.",
    `Title: "${title}"`
  ].join("\n");

  const endpoint = buildGeminiUrl(model);
  console.log(`[Gemini] Calling ${endpoint}`);
  
  const response = await fetch(`${endpoint}?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0 }
    })
  });

  if (!response.ok) {
    const text = await response.text();
    console.error(`[Gemini] Request failed (${response.status}):`, text);
    throw new Error(`Gemini request failed: ${text}`);
  }

  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  const normalized = rawText.trim();
  const verdict = normalized.toUpperCase();

  if (verdict.startsWith("ALLOW_EDUCATION")) {
    return { action: "allow", reason: "Gemini marked title as educational." };
  }

  if (verdict.startsWith("ALLOW_MUSIC")) {
    return { action: "allow", reason: "Gemini marked title as music suited for studying." };
  }

  if (verdict.startsWith("ALLOW")) {
    return { action: "allow", reason: "Gemini approved this title." };
  }

  const reason = normalized.split(":")[1]?.trim() || "Gemini flagged as non-educational.";
  return {
    action: "redirect",
    reason,
    redirectUrl
  };
}

function buildGeminiUrl(model) {
  const lower = (model || "").toLowerCase();
  // Gemini 2.5 models use v1, everything else uses v1beta
  const version = (lower.includes("gemini-2.5") || lower.includes("gemini-2-5")) ? "v1" : "v1beta";
  return `https://generativelanguage.googleapis.com/${version}/${model}:generateContent`;
}
