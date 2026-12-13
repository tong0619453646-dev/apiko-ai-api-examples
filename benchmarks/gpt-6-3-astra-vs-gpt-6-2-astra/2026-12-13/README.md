# GPT-6.3 Astra vs GPT-6.2 Astra — APIKO Compatibility Check Archive (2026-12-13)

Sanitized HTTP request/response summaries supporting the article [GPT-6.3 Astra vs GPT-6.2 Astra](https://apiko.app/blog/gpt-6-3-astra-vs-gpt-6-2-astra).

## Files

- `compat_2026-12-13.jsonl` — 42 HTTP requests (21 per model across `/v1/chat/completions` and `/v1/responses`: reasoning efforts `None`, `none`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`, `ultra`, single-turn tool calls, and two-turn tool loops at `medium`).
- `breaking_2026-12-13.jsonl` — 6 HTTP requests (3 per model on `/v1/responses`: `service_tier: "ultrafast"`, `service_tier: "fast"`, and `reasoning.mode: "pro"`).
- `example_responses_loop_2026-12-13.jsonl` — 2 additional two-turn `/v1/responses` verification runs (4 HTTP requests total) preserving full `resp.output` via `history.extend(resp.output)`.
- `replay.py` — Standalone replay script (`APIKO_API_KEY=... python3 replay.py`).

## Scope & Limitations

- Performed on **2026-12-13** against `https://api.apiko.app/v1`.
- Each configuration was exercised once with short prompts; multi-turn tool loops contain two HTTP requests.
- These are gateway acceptance checks for text and tool calls only. They do **not** verify native audio, `video_read`, persistent reasoning, >272K long-context billing, upstream tier execution, or production latency distributions.
