# Brainstorm: Boardgame-Inspired UI Redesign

## Goal
Replace the generic dark-mode SaaS look (`bg-slate-950`, `indigo-600`, `rounded-3xl`, `backdrop-blur`, default emojis, `Fredoka`/`Plus Jakarta Sans`) with a tactile, authentic **boardgame-inspired visual system** drawing from *Decrypto*, *Wavelength*, and modern digital Euro/party games.

## What Makes the Current UI Look "AI-y"
1. **Default dark palette:** `slate-950` / `slate-900/90` / `slate-800` + `indigo-600` buttons.
2. **Soft SaaS card soup:** `rounded-2xl` / `rounded-3xl` + `backdrop-blur` + soft glow shadows (`shadow-indigo-600/30`).
3. **Emoji-as-icons:** `🧠`, `⚡`, `❌`, `📡`, `🔐`, `🏆`, `⏳` used instead of cohesive stamped/geometric vector icons (`lucide-react` is already installed in `package.json` and unused!).
4. **Generic typography:** `Fredoka` + `Plus Jakarta Sans` without monospace code/log hierarchy.
5. **No game identity:** Lobby, Spectrum, and Cipher all look like identical dark-mode dashboard forms.

## Three Candidate Directions (Mockups Pending Review)

### Direction A — Cold War Dossier & Signal Desk (*Decrypto* throughout)
- Warm cream/manila cardstock (`#F3EDE0`), deep charcoal ink (`#1F2022`), signal vermilion (`#C83E2B`), muted brass (`#C58B2A`), slate teal (`#2B5B6C`).
- Hard offset print shadows (`3px 3px 0 #1F2022`), 1.5–2px ink borders, perforated index cards, punched token sockets, rubber-stamped status badges.
- Fonts: Condensed geometric display (`Barlow Condensed` or `Space Grotesk`) + `IBM Plex Mono`.

### Direction B — Mid-Century Euro Tabletop (*Felt & Birch*)
- Deep billiard-green/sage-teal felt background (`#1E3A34`) with warm linen cards (`#F7F3EA`), ink text (`#1D2220`), terracotta (`#C96A42`), mustard gold (`#D9A441`), sky-teal (`#4A8B8C`).
- Tactile molded-plastic/painted-wood Spectrum radial dial and recessed cardboard token tracks on Cipher boards.
- Fonts: Warm geometric/editorial display (`Bricolage Grotesque` or `Fraunces`) + `IBM Plex Mono`.

### Direction C — Dual-Identity Suite (*Tabletop Hub + Per-Game Skins*, Recommended)
- **Lobby / Shared Shell:** Warm matte charcoal-olive tabletop (`#232622`) with two distinct "game box" launch cards and crisp printed index-card player strips.
- **Spectrum Skin:** Bright mid-century tabletop cream/teal/mustard/coral (*Wavelength* analog dial).
- **Cipher Skin:** *Decrypto*-inspired retro espionage desk — charcoal/cream/vermilion folders, red-lens accents, typewriter monospace clues, and stamped outcome badges.

## Constraints & Risks
- **Mobile-first legibility:** Phone controllers must stay crisp, high-contrast, and thumb-friendly (no heavy textures hurting contrast or touch targets).
- **Zero-asset performance:** Use CSS patterns, inline SVG, Google Fonts, and already-installed `lucide-react` icons — keep bundle tiny (~400 KB) and fast on Cloudflare Workers.
- **Pure visual layer:** Keep all game logic (`spectrumLogic.ts`, `cipherLogic.ts`), WebRTC (`peerService.ts`), and tests untouched.
- **Negative-space considerations:** Avoid heavy box-in-box nesting on small phone screens; use single-stroke dividers, perforated rules, and generous whitespace.

## Acceptance Criteria (after user picks direction)
1. Zero `slate-950` / `indigo-*` / `backdrop-blur` SaaS card soup remaining across Lobby, Spectrum, Cipher, Modals, and TV stage.
2. Cohesive `lucide-react` / custom SVG boardgame iconography replacing UI emojis.
3. Distinct typography hierarchy (display + body + monospace for codes/numbers).
4. CSS design tokens in `src/index.css` / `tailwind.config.js` supporting clean theming.
5. `npm test` (49/49) and `npm run build` / `npx cf deploy --dry-run` pass.
