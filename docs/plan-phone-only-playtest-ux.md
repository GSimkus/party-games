# Plan: Phone-Only Host & Mobile Playtest UX Polish

## Goal
Make hosting and playtesting **Spectrum** and **Cipher** on a single smartphone (with no TV screen) fast, reliable, and thumb-friendly — while preserving the desktop side-by-side layouts unchanged.

## Changes
1. **`src/utils/useWakeLock.ts` (New):** Reusable React hook wrapping `navigator.wakeLock.request('screen')`. Requests wake lock while hosting a room, re-acquires on `visibilitychange`, releases cleanly on exit/unmount, and fails silently when unsupported.
2. **`src/App.tsx`:** Enable `useWakeLock(isHost && !!roomCode)` so host phones don't dim/lock and drop the WebRTC hub mid-game. Add a subtle `Sun`/`Lock` awake indicator tooltip when active on host.
3. **`src/games/cipher/CipherGame.tsx`:** Add a compact printed folder-tab bar visible only on mobile/tablet (`lg:hidden`): **`TURN`**, **`WHITE`**, **`BLACK`**, and **`LOG (n)`** (when history exists). Automatically selects `TURN` when phase changes so the active prompt is always immediate, while keeping desktop (`lg:`) side-by-side boards untouched.
4. **`src/games/spectrum/SpectrumGame.tsx`:** Add a crisp cumulative **Standings** leaderboard inside the Reveal card (ranked descending by total `scores[p.id]`) so players can track overall scores without a shared TV.

## Invariants & Verification
- Zero changes to game logic, WebRTC networking, or bot services.
- Desktop layout unchanged (`lg:` breakpoints for Cipher tabs).
- `npm test` (56/56), `npm run build`, and `npx cf deploy --dry-run` pass cleanly.
- Commit and push to `origin/main`.
