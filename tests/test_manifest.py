from __future__ import annotations

import json
from pathlib import Path
from typing import Dict, Any

MANIFEST_PATH = Path(__file__).resolve().parent.parent / "extension" / "manifest.json"


def run() -> int:
    """Return number of failures."""
    failures = 0
    if not MANIFEST_PATH.exists():
        print("manifest.json not found at", MANIFEST_PATH)
        return 1

    try:
        manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:  # pragma: no cover - fatal
        print("manifest.json is not valid JSON:", exc)
        return 1

    failures += _expect(manifest.get("manifest_version") == 3, "manifest_version must be 3")
    failures += _expect("background" in manifest, "background block required")
    failures += _expect(
        manifest.get("background", {}).get("service_worker") == "background.js",
        "background service worker should be background.js",
    )
    failures += _expect(
        any(script.get("matches") == ["https://www.youtube.com/*"] for script in manifest.get("content_scripts", [])),
        "content script must match YouTube",
    )
    failures += _expect(
        "https://generativelanguage.googleapis.com/*" in manifest.get("host_permissions", []),
        "Gemini host permission missing",
    )
    failures += _expect(
        manifest.get("action", {}).get("default_popup") == "popup.html",
        "default popup must be popup.html",
    )

    if failures:
        print(f"manifest.json validation failed ({failures} issues)")
    else:
        print("manifest.json validation passed")
    return failures


def _expect(condition: bool, message: str) -> int:
    if condition:
        return 0
    print("-", message)
    return 1


if __name__ == "__main__":
    raise SystemExit(run())
