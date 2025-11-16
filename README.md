# Gemini Study Guardian

A Chrome extension that reads the title of the current YouTube video, asks Google Gemini 2.5 Flash Pro if the title sounds educational **or** like focus-friendly music, and automatically redirects you to a focus video if it falls outside those buckets. Lock-in mode keeps enforcement enabled for a chosen number of minutes, preventing accidental toggles.

## Features
- Uses the Gemini API to classify YouTube titles as educational, study-friendly music, or distracting.
- Redirects distracting titles to `https://www.youtube.com/watch?v=8e4Sf6rL3zk` (configurable in storage).
- Popup UI for storing your Gemini API key, toggling enforcement, and enabling lock-in mode.
- Lightweight banner on YouTube confirming Gemini's decision.
- Simple manifest test harness driven by `python main.py`.

## Setup
1. Create an API key inside [Google AI Studio](https://aistudio.google.com/).
2. Update the model name in `extension/background.js` if you prefer a different Gemini endpoint (default: `models/gemini-flash-latest`). The background worker automatically switches to the correct Gemini API version (v1 for 2.5 models, v1beta for others).
3. Load the extension: `chrome://extensions` → Enable **Developer mode** → **Load unpacked** → choose the `extension` folder.
4. Open the extension popup, paste your Gemini API key, and click **Save Key**.
5. (Optional) Enable lock-in mode for a chosen number of minutes to avoid disabling the filter.

### Proxy Support
The extension respects Chrome's proxy settings. If behind a corporate proxy:
- Configure Windows system proxy in Settings → Network & Internet → Proxy
- Or launch Chrome with `--proxy-server="http://your-proxy:8080"`

## Lock-In Notes
- Lock-in forces enforcement on and refuses toggle changes until the countdown expires.
- Chrome does not allow extensions to stop you from disabling them from the browser's extension UI. The lock only shields against in-extension toggles.

## Development
- Manifest v3 with a background service worker and a YouTube content script.
- Popup written with vanilla HTML/CSS/JS.
- Title decisions cached for ten minutes per video id to reduce API calls.

## Tests
Run the lightweight tests (manifest validation) from the repo root:

```pwsh
python main.py
```

The harness checks that `manifest.json` is present, valid JSON, and wired with the expected permissions and scripts.
