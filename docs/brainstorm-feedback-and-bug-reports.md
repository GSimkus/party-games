# Brainstorm: In-App Feedback & Bug Report Features

## Goal
Add a subtle **bottom-right Feedback / Bug Report button** (on the host / app shell) that lets the host submit a comment plus a **redacted rolling debug log** (phase transitions, bot calls/fallbacks, WebRTC events, errors) without adding heavy infrastructure or cost.

## Critical Safety Constraints
- **Never** log or transmit `geminiApiKey`, raw `localStorage`, or unredacted user secrets.
- The repo (`GSimkus/party-games`) is **public** — anything filed to GitHub Issues is publicly visible.
- Cap the rolling ring buffer (e.g., last ~150 structured events) and cap payload size so logs never bloat memory.

## Options Compared

| Option | Infra / Cost | Reporter Needs GitHub? | Full Log File? | Spam Risk |
|---|---|---|---|---|
| **A. Client-Only Pre-filled GitHub Issue** | **None / \$0** (no secrets, no Worker code) | Yes (1 click on GitHub) | Download `.json` + paste/attach (URL carries compact summary) | None (GitHub auth protects repo) |
| **B1. Worker `POST /api/feedback` → GitHub Issues API** | **Tiny / \$0** (1 route on existing Cloudflare Worker + fine-grained PAT) | **No** (1-click in app) | Yes (inline `<details>` block) | Needs rate limit + optional free Turnstile |
| **B2. Worker `POST /api/feedback` → Private Discord Webhook** | **Tiny / \$0** (1 route + webhook URL secret) | **No** (1-click in app) | **Yes** (real `.json` file attachment!) | Private (doesn't clutter public GitHub), still add rate limit |

## Recommendation
**Option A now** (ships in one clean commit with zero secrets, zero backend, and immediate usefulness during playtests), designed so a **tiny `/api/feedback` Worker endpoint** (Option B1 or B2) can be plugged in behind the exact same modal later if you want 1-click submissions from non-GitHub playtesters.

## Shared Client Building Blocks (All Options)
1. **`src/utils/debugLog.ts`:** Rolling ring buffer (last 150 events) capturing:
   - App version (`APP_PROTOCOL.version`), timestamp, game ID, phase, round number
   - Player count, roles (`player` / `bot` / `spectator_tv`), bot types & model names (no API keys!)
   - Bot lifecycle events (`[CipherBot]`, fallbacks, timeouts), peer connect/disconnect, `window.onerror` / `unhandledrejection`
   - Redaction helper stripping anything matching `AIza...`, `apiKey`, or `token`
2. **Floating bottom-right button + compact modal (`src/components/modals/FeedbackModal.tsx`):**
   - Visible to host / `canControlLobby` (or always toggleable)
   - Type selector: `Bug Report` / `Idea / Feedback`
   - Comment box + checkbox `Include redacted debug log` + collapsible preview of exactly what will be attached
   - Action buttons:
     - **Download Log (`.json`)**
     - **Open GitHub Issue** (copies full report to clipboard + opens pre-filled `github.com/GSimkus/party-games/issues/new`)
