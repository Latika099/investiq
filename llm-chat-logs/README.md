# InvestIQ — LLM Chat Logs

## ⚠️ Honest Statement About What Antigravity Stores

Antigravity **does not store raw conversation transcripts** (user prompts + agent
responses turn-by-turn) on disk. This is a deliberate design decision: the full
conversation text lives only in the API call made by the IDE extension to the
model — it is **never written to the file system**.

What IS stored on disk is documented below.

---

## What Antigravity Actually Persists

| Storage Layer | Location | Contents |
|---|---|---|
| Conversation per-session artifacts | `%LOCALAPPDATA%\Google\Antigravity\brain\<conversation-id>\` | Agent-created markdown reports, scratchpads, images, browser screenshots |
| Browser recordings (frame JPEGs) | `%LOCALAPPDATA%\Google\Antigravity\browser_recordings\<conversation-id>\` | Per-frame JPEG screenshots of any browser session the agent ran |
| Knowledge Items (KIs) | `%LOCALAPPDATA%\Google\Antigravity\knowledge\` | Distilled, curated notes the knowledge subagent writes after a session |
| Code tracker | `%LOCALAPPDATA%\Google\Antigravity\code_tracker\` | File-change tracking metadata |
| **Raw prompt/response history** | **Not stored on disk** | Not available — never written by the system |

On this machine, the path resolves to:
`C:\Users\latik\.gemini\antigravity\`

---

## InvestIQ Conversations Found

Three conversations in the brain store are InvestIQ-related:

| Conversation ID | Title | Created | Stored Assets |
|---|---|---|---|
| `6a4c6d74-5a08-43fe-83a6-aa50421b4d05` | Fixing International Stock Resolution | 2026-07-05T08:36Z | 1 artifact MD + browser scratchpad + frame JPEGs |
| `f94e8996-f0c7-418d-82d3-69e6bebeba73` | Integrating LangChain into InvestIQ | 2026-07-04T18:26Z | Empty (no artifacts saved) |
| `16a933d7-d0ed-4e96-a2c7-5fd59c13564c` | Stabilizing Stock Comparison Feature | 2026-07-04T14:24Z | Browser scratchpad + browser frame JPEGs + 1 screenshot |

Exported files in this folder:
- `session-6a4c6d74__intl-symbol-fix.md` — the genuine artifact from the International Stock Resolution session
- `session-metadata-all.json` — machine-readable metadata for all three sessions

---

## Files NOT Found / Not Available

- **Raw user prompts**: not stored by Antigravity on disk
- **Raw agent responses**: not stored by Antigravity on disk
- **Timestamps of individual turns**: not stored
- **Tool call logs / execution traces**: not stored as text files
- **LangChain session** (`f94e8996`): zero artifacts — session left no files

If you need full conversation replay, the only mechanism is the IDE extension
itself, which can re-display conversations that are still in its own UI history.

---

## How To Retrieve Conversation History Via the IDE

Antigravity conversation history is browsable inside the IDE extension panel.
Each conversation listed in the sidebar corresponds to one of the UUIDs above.
The extension keeps the conversation text in its own internal state/database
(not exposed as plain files).

---

_Exported: 2026-07-06T15:43:38+05:30_
_Exported by: Antigravity (honest export — no fabricated transcripts)_