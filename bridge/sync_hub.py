#!/usr/bin/env python3
"""
Zero-dependency local state hub for syncing Gemini Quota Radar across multiple
isolated Chrome Profiles on the same workstation (http://127.0.0.1:18960).

Usage:
    python3 bridge/sync_hub.py
"""
import json
import os
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import unquote

STATE_DIR = Path.home() / ".config" / "gemini-quota-radar"
STATE_FILE = STATE_DIR / "fleet-accounts.json"
HOST = "127.0.0.1"
PORT = 18960


def load_accounts():
    if not STATE_FILE.exists():
        return {}
    try:
        return json.loads(STATE_FILE.read_text(encoding="utf-8"))
    except Exception:
        return {}


def save_accounts(data):
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    tmp = STATE_FILE.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.chmod(tmp, 0o600)
    os.replace(tmp, STATE_FILE)


class Handler(BaseHTTPRequestHandler):
    def _send(self, code, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, PUT, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self._send(200, {"ok": True})

    def do_GET(self):
        if self.path == "/health":
            self._send(200, {"ok": True, "service": "gemini-quota-radar-bridge"})
            return
        if self.path == "/accounts":
            self._send(200, list(load_accounts().values()))
            return
        self._send(404, {"error": "not_found"})

    def do_PUT(self):
        if not self.path.startswith("/accounts/"):
            self._send(404, {"error": "not_found"})
            return
        acc_id = unquote(self.path[len("/accounts/"):]).strip()
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length).decode("utf-8", errors="ignore")
        try:
            obj = json.loads(raw)
        except Exception:
            self._send(400, {"error": "invalid_json"})
            return
        obj["id"] = acc_id
        store = load_accounts()
        store[acc_id] = obj
        save_accounts(store)
        self._send(200, {"ok": True, "count": len(store)})

    def do_DELETE(self):
        if not self.path.startswith("/accounts/"):
            self._send(404, {"error": "not_found"})
            return
        acc_id = unquote(self.path[len("/accounts/"):]).strip()
        store = load_accounts()
        store.pop(acc_id, None)
        save_accounts(store)
        self._send(200, {"ok": True, "count": len(store)})

    def log_message(self, fmt, *args):
        return  # quiet background service


if __name__ == "__main__":
    print(f"Gemini Quota Radar local multi-profile bridge running on http://{HOST}:{PORT}")
    print(f"State stored locally at {STATE_FILE} (0600)")
    HTTPServer((HOST, PORT), Handler).serve_forever()
