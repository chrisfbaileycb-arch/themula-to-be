"""Discord alerts endpoint tests — CRUD + validation + graceful test failure."""
import os
import pytest
import requests

BASE = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE:
    # Fallback to frontend .env
    from pathlib import Path
    for line in Path("/app/frontend/.env").read_text().splitlines():
        if line.startswith("REACT_APP_BACKEND_URL="):
            BASE = line.split("=", 1)[1].strip().rstrip("/")

URL = f"{BASE}/api/discord"
FAKE_WEBHOOK = "https://discord.com/api/webhooks/1234567890/abcdefghijklmnopqrstuvwxyz_fake_token_TEST"


@pytest.fixture(autouse=True)
def _cleanup():
    # Ensure clean state before and after each test
    requests.delete(URL, timeout=10)
    yield
    requests.delete(URL, timeout=10)


def test_get_default_when_unset():
    r = requests.get(URL, timeout=10)
    assert r.status_code == 200
    d = r.json()
    assert d["configured"] is False
    assert d["enabled"] is False
    assert "webhook_masked" not in d or not d.get("webhook_masked")
    assert d["min_confidence"] == 60
    assert d["events"] == {"signals": True, "digest": True}


def test_save_and_mask():
    r = requests.post(URL, json={"webhook_url": FAKE_WEBHOOK, "enabled": True,
                                 "events": {"signals": True, "digest": False},
                                 "min_confidence": 70}, timeout=10)
    assert r.status_code == 200, r.text

    g = requests.get(URL, timeout=10).json()
    assert g["configured"] is True
    assert g["enabled"] is True
    assert g["min_confidence"] == 70
    assert g["events"]["digest"] is False
    assert g["events"]["signals"] is True
    # Masked, not full URL
    assert "webhook_masked" in g
    assert FAKE_WEBHOOK not in str(g)
    assert g["webhook_masked"].startswith("••••")


def test_reject_non_https():
    r = requests.post(URL, json={"webhook_url": "http://discord.com/api/webhooks/x/y"}, timeout=10)
    assert r.status_code == 400


def test_test_no_webhook_saved():
    r = requests.post(f"{URL}/test", timeout=10)
    assert r.status_code == 400
    assert "webhook" in r.json().get("detail", "").lower()


def test_test_fake_webhook_graceful():
    requests.post(URL, json={"webhook_url": FAKE_WEBHOOK}, timeout=10)
    r = requests.post(f"{URL}/test", timeout=15)
    # Should NOT be 500 — should be 400 (either "Failed to reach" or "Discord rejected")
    assert r.status_code == 400, f"Expected 400, got {r.status_code}: {r.text}"


def test_delete():
    requests.post(URL, json={"webhook_url": FAKE_WEBHOOK}, timeout=10)
    assert requests.get(URL, timeout=10).json()["configured"] is True
    d = requests.delete(URL, timeout=10)
    assert d.status_code == 200
    assert requests.get(URL, timeout=10).json()["configured"] is False


def test_save_settings_without_new_url_preserves_webhook():
    # Save with URL first
    requests.post(URL, json={"webhook_url": FAKE_WEBHOOK, "min_confidence": 50}, timeout=10)
    # Update just settings (no webhook_url)
    r = requests.post(URL, json={"min_confidence": 80, "enabled": False}, timeout=10)
    assert r.status_code == 200
    g = requests.get(URL, timeout=10).json()
    assert g["configured"] is True
    assert g["min_confidence"] == 80
    assert g["enabled"] is False
