# Plan: Boardgame-Inspired UI Redesign (Dual-Identity Suite)

## Approved Design Decisions
- **Direction:** Dual-identity combo:
  - **Lobby Hub (`C`)**: Matte olive-charcoal tabletop (`#262925`) with cream printed nameplates, stamped room ticket, QR square, physical **SPECTRUM** & **CIPHER** game-box cards, and player token strip.
  - **Spectrum (`B`)**: Deep billiard-green felt (`#1E3A34`), cream/walnut molded analog radial dial, split pole + clue card, wooden disc/pawn statuses, terracotta/mustard accents.
  - **Cipher (`A`)**: *Decrypto*-inspired **Manila Dossier** default (`#F3EDE0` cardstock, ink borders, hard offset print shadows, folder tabs, perforated `01`–`04` keyword slots, tilted clue slips, punched token sockets, rubber-stamped log badges), plus a persisted **Manila Dossier / Dark Espionage** toggle (`localStorage: bw_cipher_theme`).
- **Icons:** Replace all UI chrome emojis with `lucide-react` icons and bespoke inline SVG game-box artwork. Keep selectable player avatars fun/clean.
- **Fonts:** `Barlow Condensed` (display), `IBM Plex Sans` (body), `IBM Plex Mono` (codes, numbers, clue slips, logs, stamps).

## Invariants & Constraints
- Zero edits to game logic (`spectrumLogic.ts`, `cipherLogic.ts`), networking (`peerService.ts`, `NetworkContext.tsx`), bot service (`botService.ts`), or tests.
- Mobile-first legibility and thumb-friendly touch targets preserved across all screens.
- Avoid `bg-slate-950` / `indigo-*` / `backdrop-blur` SaaS card styling across the app.
- Keep `npm test` (49/49), `npm run build`, and `npx cf deploy --dry-run` green.

## File Changes
1. `index.html` — Load `Barlow Condensed`, `IBM Plex Sans`, and `IBM Plex Mono`; update theme-color and base body classes.
2. `tailwind.config.js` — Add tabletop color palette and font family aliases (`display`, `sans`, `mono`).
3. `src/index.css` — Add tabletop textures (`.tex-hub`, `.tex-felt`, `.tex-paper`, `.tex-dossier-dark`), print card/button utilities (`.card-print`, `.btn-stamp`), Cipher light/dark CSS variables, and custom scrollbars.
4. `src/App.tsx` — Theme-aware top navigation bar matching active game identity (felt/walnut for Spectrum, dossier cardstock/charcoal for Cipher).
5. `src/components/lobby/LobbyView.tsx` — Tabletop join/create card + Dual-Identity Hub with clickable `SPECTRUM` & `CIPHER` SVG game boxes, stamped room ticket, QR button, player token strip, and crisp `lucide-react` controls.
6. `src/games/spectrum/RadialDial.tsx` — Molded walnut & cream analog dial, matte teal/mustard/terracotta target wedges, linen/brass sliding visor, terracotta needle with brass pivot cap, even tick marks, and crisp tactile nudge controls.
7. `src/games/spectrum/SpectrumGame.tsx` — Felt tabletop stage, cream scoreboard rail, split pole + clue card, tactile stamped buttons, and crisp rationale cards with `lucide-react` icons.
8. `src/games/cipher/CipherBoard.tsx` — Manila/dark dossier folder tabs, perforated `01`–`04` keyword cards, tilted clue slips, punched circular token sockets, lined opponent deduction scratchpad inputs.
9. `src/games/cipher/CipherGame.tsx` — Dossier header with `ROUND XX` rubber stamp + **Manila / Dark Espionage** toggle, folder-tabbed `TRANSMIT CLUES` secret-code mapping panel, guessing panel, reveal panel, and stamped `TRANSMISSION LOG` table.
10. `src/components/display/TvDisplayStage.tsx` — Tabletop-themed public TV stage matching active game (felt for Spectrum, dark/manila dossier for Cipher, never exposing secrets).
11. `src/components/modals/BotSettingsModal.tsx` & `src/components/modals/AddBotModal.tsx` — Printed cardstock modals with crisp ink borders, offset shadows, and `lucide-react` icons.

## Verification Plan
- `npm test` (all 49 tests pass).
- `npm run build` (0 TypeScript errors, clean Vite 7 + Cloudflare output).
- `npx cf deploy --dry-run` (passes cleanly).
- Visual verification in built-in browser against local `vite preview` server (Lobby join/create, Lobby hub, Spectrum, Cipher).
- Commit & push to `origin/main` so `https://games.cameron-simkus.ca` auto-deploys via Workers Builds.
