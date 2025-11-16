const statusText = document.getElementById("statusText");
const apiKeyForm = document.getElementById("apiKeyForm");
const apiKeyInput = document.getElementById("apiKeyInput");
const enforceToggle = document.getElementById("enforceToggle");
const lockForm = document.getElementById("lockForm");
const lockMinutesInput = document.getElementById("lockMinutes");
const lockStatus = document.getElementById("lockStatus");
const refreshStatusButton = document.getElementById("refreshStatus");

apiKeyForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const apiKey = apiKeyInput.value.trim();
  try {
    await sendMessage({ type: "SAVE_API_KEY", apiKey });
    statusText.textContent = "API key saved.";
    apiKeyInput.value = "";
  } catch (error) {
    statusText.textContent = error.message;
  }
});

enforceToggle.addEventListener("change", async () => {
  try {
    const isEnabled = enforceToggle.checked;
    await sendMessage({ type: "SET_ENABLED", isEnabled });
    await refreshStatus();
  } catch (error) {
    enforceToggle.checked = !enforceToggle.checked;
    statusText.textContent = error.message;
  }
});

lockForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const minutes = Number(lockMinutesInput.value);
  try {
    await sendMessage({ type: "LOCK_EXTENSION", minutes });
    await refreshStatus();
  } catch (error) {
    statusText.textContent = error.message;
  }
});

refreshStatusButton.addEventListener("click", refreshStatus);

document.addEventListener("DOMContentLoaded", () => {
  refreshStatus();
  setInterval(updateCountdown, 1000);
});

let latestSettings = null;

async function refreshStatus() {
  try {
    const response = await sendMessage({ type: "GET_STATUS" });
    latestSettings = response.settings;
    const { settings, hasApiKey } = response;
    enforceToggle.checked = settings.isEnabled;
    const lockActive = settings.lockUntil > Date.now();
    lockStatus.textContent = lockActive
      ? `Locked until ${new Date(settings.lockUntil).toLocaleTimeString()}`
      : "Lock inactive.";
    statusText.textContent = hasApiKey ? "Ready." : "Add your Gemini API key to begin.";
  } catch (error) {
    statusText.textContent = error.message;
  }
}

function updateCountdown() {
  if (!latestSettings) {
    return;
  }
  const remaining = latestSettings.lockUntil - Date.now();
  if (remaining > 0) {
    const minutes = Math.floor(remaining / 60000);
    const seconds = Math.floor((remaining % 60000) / 1000);
    lockStatus.textContent = `Lock active: ${minutes}m ${seconds}s remaining.`;
  } else {
    lockStatus.textContent = "Lock inactive.";
  }
}

function sendMessage(payload) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(payload, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      if (response?.error) {
        reject(new Error(response.error));
        return;
      }
      resolve(response);
    });
  });
}
