# Trademark & IP Survey (Practical Pre-Donation / Pre-Monetization Audit)

> **Note:** This is an engineering/product risk survey, **not legal advice**. Before taking payments, donations, or selling AI credits publicly, review with an IP attorney if revenue grows meaningfully.

## Summary Verdict
- **Game mechanics** (0–100 sliding dial, 3-of-4 keyword code deduction, pass-and-draw chains, bluff-and-vote captioning) are **not protected by copyright**.
- **However, several third-party trademarks appear directly in live UI strings and Chaos Bot output**, which **should be renamed** before promoting the site publicly, accepting donations, or selling AI credits.
- Our **three suite titles** (`Spectrum`, `Cipher`, `Sketch`) are generic English words, and our custom boardgame-inspired CSS/SVG artwork is original — low conflict risk in general, though *Spectrum* and *Cipher* have some minor overlap risk with unrelated tabletop titles if trademarked later.

---

## Findings by Risk Level

### HIGH — User-Visible Third-Party Trademarks (Rename Before Monetizing)
| Term | Rights Owner | Where Found | Recommended Replacement |
|---|---|---|---|
| **`Scribblish`** | Hasbro (acquired *Cranium* / *Cranium Scribblish*) | `src/components/lobby/LobbyView.tsx:556, 645, 646`; `src/games/sketch/SketchGame.tsx:36, 37, 723, 724` | **`Sketch Chain`** / **`Chain + Bluff`** / **`Pass & Draw`** |
| **`Drawful`** | Jackbox Games, Inc. | `src/components/lobby/LobbyView.tsx:556, 645, 647`; `src/games/sketch/SketchGame.tsx:38, 357, 723, 725` | **`Quick Bluff`** / **`Bluff Finale`** / **`Title Bluff`** |

*(Internal enum values `scribblish_finale`, `scribblish`, `drawful` can also be renamed to `chain_bluff`, `chain_classic`, `quick_bluff` in a quick cleanup pass so nothing lingers in JS bundles.)*

### MEDIUM — Visible Parody / Internal LLM Prompt References
| Term | Rights Owner | Where Found | Recommended Action |
|---|---|---|---|
| **`Rando Cardrissian`** | *Cards Against Humanity* house rule (itself a parody of *Star Wars* / Lando Calrissian — Lucasfilm/Disney) | `src/services/botService.ts:29` (visible in Chaos Bot excuse text!) | Replace with an original line (e.g. `"I channeled my inner Chaos Gremlin."`) |
| **`Decrypto`** | Le Scorpion Masqué | `src/services/botService.ts:411, 441, 517, 590`; `src/games/cipher/__tests__/cipherLogic.test.ts:6` | Replace prompt wording with `"a 4-keyword code deduction game"` |
| **`Pictionary`** | Mattel | `src/services/sketchBotService.ts:231` | Replace prompt wording with `"drawing-chain party game"` |
| **`Wavelength`** | CMYK / Palm Court LLC | `src/games/spectrum/spectrumDecks.ts:26` (code comment only) | Reword comment; audit `DEFAULT_SPECTRUM_CARDS` to ensure none are verbatim commercial card text |

### LOW / WATCH — Game Copy, Trade Dress, & Branding
- **`DEFAULT_SPECTRUM_CARDS` (`src/games/spectrum/spectrumDecks.ts`):** Generic opposites (`Cold / Hot`, `Quiet / Loud`, `Snack / Meal`) are uncopyrightable standard concepts. If commercializing, avoid copying any distinctive multi-word card pairs verbatim from commercial *Wavelength* decks and add more original pairs.
- **`DEFAULT_CIPHER_WORDS` / `SKETCH_PROMPTS`:** Common nouns and original funny compound prompts — clean.
- **Visual trade dress:** Our `Dual-Identity` Lobby Hub, felt/walnut dial, manila/dark dossier cards, and architect graph-paper sketchpad are original CSS/SVG designs. Keep avoiding commercial logos, exact card layouts, or publisher color-marks (e.g. *Decrypto*'s floppy-disk artwork or *Wavelength*'s exact box typography).
- **`BRAINWAVE` (previous marquee):** Removed in favor of **`Simkus Games`** via `src/config/brand.ts`. Note that *Brainwave* is already used by existing apps/games, so moving away from it is strictly cleaner.
- **Future monetization notes (AI credits / donations):**
  - Check **Google Gemini API Terms of Service** before reselling API access ("pay me for AI usage credits") — reselling raw API calls requires proper billing compliance, server-side key proxying (never shipping your key to browsers!), rate limits, and clear privacy/TOS pages.
  - Donations / tip jar (e.g. Ko-fi / Buy Me a Coffee) for an open-source, BYOK free web app are far simpler than prepaid AI credit resale, though removing the **HIGH** trademark labels above is still strongly recommended first.

### Open-Source & Asset Licenses (Quick Check)
- **Fonts:** `Barlow Condensed`, `IBM Plex Sans`, `IBM Plex Mono` — Google Fonts / SIL OFL 1.1 (free for commercial use).
- **Icons:** `lucide-react` — ISC License.
- **Local ML:** `@huggingface/transformers` (Apache 2.0), `Xenova/bge-small-en-v1.5` (MIT), `onnxruntime-web` (MIT).
- **Networking / UI:** `peerjs`, `react`, `qrcode`, `canvas-confetti`, `tailwindcss`, `vite` — MIT / ISC.
- **Custom SVGs & procedural doodles:** Original code written in this repo.

---

## Brand vs Functional Separation Plan
1. Create `src/config/brand.ts` separating:
   - `BRAND` — display strings (`name`, `wordmark`, `pageTitle`, `tagline`, `suiteLabel`) so rebranding only edits one file (plus static `<title>` fallback in `index.html`).
   - `APP_PROTOCOL` — brand-neutral functional identifiers (`peerRoomPrefix: 'party-games-'`, `storageKeys` keeping existing `bw_*` keys so saved API keys and nicknames are not wiped).
2. Update `index.html`, `src/App.tsx`, `src/components/lobby/LobbyView.tsx`, `src/components/display/TvDisplayStage.tsx`, and `src/network/peerService.ts` to consume `src/config/brand.ts`.
3. Verify `npm test`, `npm run build`, and `npx cf deploy --dry-run`; commit and push to `origin/main`.
