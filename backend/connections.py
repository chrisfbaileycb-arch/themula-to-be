"""Exchange connection management for live trading.

Credentials are entered from the dashboard (never in code), encrypted at rest
with Fernet, and masked in all API responses. Live order routing lives in
broker.py. This module handles storage metadata + a read-only connection test.
"""
import os
import requests
from cryptography.fernet import Fernet
from dotenv import load_dotenv
from pathlib import Path

load_dotenv(Path(__file__).parent / ".env")
_fernet = Fernet(os.environ["EXCHANGE_ENC_KEY"].encode())

# Supported exchanges + the exact "pathways" a user needs to hook up live trading.
EXCHANGES = {
    "alpaca": {
        "id": "alpaca", "name": "Alpaca", "assets": "Stocks + Crypto",
        "fields": [
            {"key": "api_key", "label": "API Key ID", "secret": False},
            {"key": "api_secret", "label": "API Secret Key", "secret": True},
        ],
        "test_supported": True,
        "docs_url": "https://alpaca.markets/",
        "guide": [
            "Sign in at alpaca.markets → Home → API Keys.",
            "Use PAPER keys first (paper-api.alpaca.markets) to test order flow with zero real risk.",
            "For live, generate Live keys; Alpaca keys cannot withdraw funds — only trade.",
            "Paste the Key ID and Secret here. The Secret is shown only once by Alpaca.",
        ],
    },
    "coinbase": {
        "id": "coinbase", "name": "Coinbase Advanced", "assets": "Crypto",
        "fields": [
            {"key": "api_key", "label": "API Key", "secret": False},
            {"key": "api_secret", "label": "API Secret", "secret": True},
        ],
        "test_supported": False,
        "docs_url": "https://www.coinbase.com/settings/api",
        "guide": [
            "Coinbase → Settings → API → New API Key.",
            "Enable ONLY the 'Trade' permission. DO NOT enable 'Transfer' / withdrawal.",
            "Restrict the key to your IP address if possible.",
            "Paste the Key and Secret here.",
        ],
    },
    "kraken": {
        "id": "kraken", "name": "Kraken", "assets": "Crypto",
        "fields": [
            {"key": "api_key", "label": "API Key", "secret": False},
            {"key": "api_secret", "label": "Private Key", "secret": True},
        ],
        "test_supported": False,
        "docs_url": "https://www.kraken.com/u/security/api",
        "guide": [
            "Kraken → Settings → API → Add key.",
            "Enable 'Query Funds' and 'Create & Modify Orders'.",
            "DISABLE 'Withdraw Funds' and 'Deposit'.",
            "Paste the API Key and Private Key here.",
        ],
    },
    "binanceus": {
        "id": "binanceus", "name": "Binance.US", "assets": "Crypto",
        "fields": [
            {"key": "api_key", "label": "API Key", "secret": False},
            {"key": "api_secret", "label": "Secret Key", "secret": True},
        ],
        "test_supported": False,
        "docs_url": "https://www.binance.us/usercenter/settings/api-management",
        "guide": [
            "Binance.US → API Management → Create API.",
            "Enable 'Enable Spot & Margin Trading'. DISABLE withdrawals.",
            "Add an IP access restriction for safety.",
            "Paste the API Key and Secret Key here.",
        ],
    },
}


def encrypt(value: str) -> str:
    return _fernet.encrypt(value.encode()).decode()


def decrypt(token: str) -> str:
    return _fernet.decrypt(token.encode()).decode()


def mask(value: str) -> str:
    if not value or len(value) <= 4:
        return "••••"
    return "••••" + value[-4:]


def test_connection(exchange: str, creds: dict):
    """Best-effort read-only credential check. Fully implemented for Alpaca."""
    if exchange == "alpaca":
        for base in ("https://paper-api.alpaca.markets", "https://api.alpaca.markets"):
            try:
                r = requests.get(
                    f"{base}/v2/account",
                    headers={
                        "APCA-API-KEY-ID": creds["api_key"],
                        "APCA-API-SECRET-KEY": creds["api_secret"],
                    },
                    timeout=12,
                )
                if r.status_code == 200:
                    acct = r.json()
                    env = "paper" if "paper" in base else "live"
                    return {"ok": True, "message": f"Connected ({env}). Buying power ${acct.get('buying_power', '?')}"}
            except Exception:  # noqa: BLE001
                continue
        return {"ok": False, "message": "Alpaca rejected these credentials (checked paper + live)."}

    # Other exchanges: signed read-only test not wired in-app yet.
    return {"ok": None, "message": "Credentials saved (encrypted). Live test for this exchange is verified on your own stack."}
