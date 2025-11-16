const TITLE_SELECTOR = "h1.title.ytd-watch-metadata, h1.style-scope.ytd-watch-metadata";
const STATUS_ID = "gemini-study-guardian-status";
const FALLBACK_REDIRECT = "https://www.youtube.com/watch?v=8e4Sf6rL3zk";
const AUTO_DISMISS_MS = 5000;
let lastVideoId = null;
let titleObserver;
let dismissTimer = null;

function init() {
  observeTitleChanges();
  listenForNavigation();
  evaluateCurrentVideo();
}

function observeTitleChanges() {
  if (titleObserver) {
    titleObserver.disconnect();
  }
  titleObserver = new MutationObserver(() => evaluateCurrentVideo());
  titleObserver.observe(document.body, { childList: true, subtree: true });
}

function listenForNavigation() {
  window.addEventListener("yt-navigate-finish", evaluateCurrentVideo);
  window.addEventListener("popstate", evaluateCurrentVideo);
  window.addEventListener("yt-page-data-updated", evaluateCurrentVideo);
}

async function evaluateCurrentVideo() {
  const videoId = new URLSearchParams(window.location.search).get("v");
  if (!videoId || videoId === lastVideoId) {
    return;
  }
  const titleEl = document.querySelector(TITLE_SELECTOR);
  const title = titleEl?.innerText?.trim();
  if (!title) {
    return;
  }
  lastVideoId = videoId;
  showStatus("Checking Gemini…", "info");
  try {
    const response = await sendMessage({
      type: "CHECK_VIDEO",
      videoId,
      title,
      url: window.location.href
    });
    handleDecision(response);
  } catch (error) {
    console.error(error);
    showStatus("Could not reach background script.", "error");
  }
}

function handleDecision(decision) {
  if (!decision) {
    showStatus("No decision received.", "error");
    return;
  }

  if (decision.error) {
    showStatus(decision.error, "error");
    return;
  }

  if (decision.action === "redirect") {
    showStatus(decision.reason || "Redirecting to study mode…", "warn");
    window.location.replace(decision.redirectUrl || FALLBACK_REDIRECT);
    return;
  }

  showStatus(decision.reason || "Gemini approved this video.", "success");
}

function showStatus(message, variant) {
  if (dismissTimer) {
    clearTimeout(dismissTimer);
    dismissTimer = null;
  }

  let banner = document.getElementById(STATUS_ID);
  if (!banner) {
    banner = document.createElement("div");
    banner.id = STATUS_ID;
    banner.style.position = "fixed";
    banner.style.bottom = "24px";
    banner.style.right = "24px";
    banner.style.zIndex = "999999";
    banner.style.padding = "12px 16px 12px 16px";
    banner.style.borderRadius = "8px";
    banner.style.fontSize = "14px";
    banner.style.fontFamily = "Roboto, Arial, sans-serif";
    banner.style.boxShadow = "0 2px 12px rgba(0,0,0,0.25)";
    banner.style.maxWidth = "320px";
    banner.style.display = "flex";
    banner.style.alignItems = "center";
    banner.style.gap = "12px";
    document.body.appendChild(banner);
  }

  const palette = {
    info: ["#0b57d0", "#e8f0fe"],
    success: ["#137333", "#e6f4ea"],
    warn: ["#c5221f", "#fce8e6"],
    error: ["#b31412", "#fbeaea"]
  };
  const [color, background] = palette[variant] || palette.info;
  banner.style.color = color;
  banner.style.background = background;

  banner.innerHTML = `
    <span style="flex: 1;">${escapeHtml(message)}</span>
    <button id="${STATUS_ID}-close" style="
      background: transparent;
      border: none;
      color: inherit;
      cursor: pointer;
      font-size: 18px;
      padding: 0;
      width: 20px;
      height: 20px;
      display: flex;
      align-items: center;
      justify-content: center;
      opacity: 0.7;
    " title="Close">×</button>
  `;

  const closeBtn = banner.querySelector(`#${STATUS_ID}-close`);
  closeBtn.addEventListener("click", () => dismissBanner());

  banner.style.display = "flex";

  if (variant === "success" || variant === "info") {
    dismissTimer = setTimeout(() => dismissBanner(), AUTO_DISMISS_MS);
  }
}

function dismissBanner() {
  const banner = document.getElementById(STATUS_ID);
  if (banner) {
    banner.style.display = "none";
  }
  if (dismissTimer) {
    clearTimeout(dismissTimer);
    dismissTimer = null;
  }
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function sendMessage(payload) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(payload, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve(response);
    });
  });
}

init();
