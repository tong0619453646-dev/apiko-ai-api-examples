#!/usr/bin/env python3
"""Minimal replay script for GPT-6.3 Astra vs GPT-6.2 Astra compatibility checks on APIKO.

Usage:
    APIKO_API_KEY=your_key python3 replay.py gpt-6.3-astra gpt-6.2-astra
"""
import json, os, sys, time, urllib.error, urllib.request

BASE = "https://api.apiko.app/v1"
KEY = os.environ.get("APIKO_API_KEY", "").strip()
if not KEY:
    raise SystemExit("Set APIKO_API_KEY in your environment before running.")

def post(path: str, body: dict):
    req = urllib.request.Request(
        BASE + path,
        json.dumps(body).encode(),
        method="POST",
        headers={"Authorization": f"Bearer {KEY}", "Content-Type": "application/json", "User-Agent": "apiko-replay/1.0"},
    )
    t = time.time()
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.status, json.loads(r.read()), round(time.time() - t, 2)
    except urllib.error.HTTPError as e:
        raw = e.read().decode(errors="replace")
        try: raw = json.loads(raw)
        except ValueError: pass
        return e.code, raw, round(time.time() - t, 2)

if __name__ == "__main__":
    models = sys.argv[1:] or ["gpt-6.3-astra", "gpt-6.2-astra"]
    for m in models:
        for eff in [None, "none", "minimal", "low", "medium", "high", "xhigh", "max", "ultra"]:
            b = {"model": m, "messages": [{"role": "user", "content": "Reply with exactly: OK"}], "max_completion_tokens": 500}
            if eff: b["reasoning_effort"] = eff
            s, r, secs = post("/chat/completions", b)
            print(f"{s} {m} chat effort={eff} ({secs}s)")
        for tier in ["ultrafast", "fast"]:
            s, r, secs = post("/responses", {"model": m, "input": "Reply with exactly: OK", "service_tier": tier, "max_output_tokens": 500})
            print(f"{s} {m} responses service_tier={tier} ({secs}s) -> reported={r.get('service_tier') if isinstance(r, dict) else None}")
        s, r, secs = post("/responses", {"model": m, "input": "Reply with exactly: OK", "reasoning": {"mode": "pro"}, "max_output_tokens": 500})
        print(f"{s} {m} responses reasoning.mode=pro ({secs}s)")
