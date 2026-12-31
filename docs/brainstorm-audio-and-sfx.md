# Brainstorm: Royalty-Free Music, Tactile SFX & DIY Swap-In Audio Architecture

## 1. Size Budget & Cloudflare Limit Check
- Cloudflare's asset limit is **25 MiB per individual file** (our entire app right now is ~1.5 MB).
- **Target audio budget (~4–5 MB total, lazy-fetched on demand):**
  - **4 seamless music loops** (60–90s each, 96–112 kbps MP3 or Opus/Ogg): ~**750 KB – 1.1 MB each** (~3.8 MB total).
  - **12–16 tactile SFX clips** (0.1–1.5s each, 96 kbps MP3/Opus): ~**250–400 KB total**.
- **Living-room multi-device rule:**
  - Play **music ONLY on the TV Display** (or the Host phone if playing phone-only), **muted by default on guest phones**, so 6 phones don't play the same track out of sync!
  - Start music only after the first user gesture (satisfies Safari/Chrome autoplay rules) with a compact mute/volume toggle in the top bar.

## 2. Thematic Music Palette (Matched to Each Game's Tactile Skin)
1. **Lobby (`Violet / Plum` Parlor):** Warm, bouncy pizzicato strings / upright bass / marimba lounge (~100 BPM) — welcoming while people scan the QR code and pick avatars.
2. **Spectrum (`Felt & Walnut` Analog Dial):** Cool mid-century lounge / Rhodes electric piano + light brushed snare — thoughtful and smooth.
3. **Cipher (`Manila / Dark Desk` Espionage):** Minimalist 1960s spy groove — plucked upright bass, muted brass, subtle teletype/ticking pulse.
4. **Pass the Picture / Doodle-Lie (`Graph-Paper Sketchpad`):** Jaunty, quirky ukulele/clavinet/whistle loop while drawing; upbeat game-show vamp for voting & chain reveals.

## 3. Cleanest Royalty-Free Sources (Safe for Future Donations / Commercial Use)
- **100% CC0 (Public Domain — zero attribution required):**
  - **Kenney.nl** (*Interface Sounds*, *Casino Audio*, *Board Game / Impact Sounds*) — tiny, crisp wooden clicks, card flips, stamps, chimes. Ideal for our tabletop aesthetic.
  - **Freesound.org** (strictly filter by **CC0**) — real paper flips, typewriter keys, rubber stamps, paint splats, dice rattles.
  - **OpenGameArt.org** (filter **CC0**) — short looping puzzle/lounge tracks.
- **CC-BY 4.0 (Commercial OK with one credit line in `README` / About):**
  - **Kevin MacLeod (`incompetech.com`)** — classic party-game loops (e.g. *Local Forecast – Elevator*, *Spy Glass*, *George Street Shuffle*, *Marty Gots a Plan*, *Bossa Antigua*).
  - **Eric Matyas (`soundimage.org`)** — clean seamless puzzle & quirky loops.
- **Zero-Asset Fallback (0 KB):** Keep and expand `src/utils/audioService.ts` Web Audio synthesizer so every sound still works even if an audio file hasn't been added yet.

## 4. SFX Shot List (Drop-In Ready for Your Own Recordings)
If we structure `audioService.ts` to check `public/audio/sfx/<id>.mp3` first and fall back seamlessly to the Web Audio synth:
- **Lobby / Global:** `player-join` (wood chime), `ready-up` (rubber stamp thud), `game-start` (brass bell), `goblin-chaos` (dice rattle / cheeky boing).
- **Spectrum:** `dial-tick` (wooden ratchet), `lock-in` (heavy brass click), `visor-open` (mechanical shutter slide), `bullseye` (marimba/brass fanfare).
- **Cipher:** `clue-transmit` (typewriter carriage / teletype), `intercept-success` (vintage radar ping), `miscomm` (muffled buzzer).
- **Pass the Picture / Doodle-Lie:** `bucket-splat` (soft wet pop), `undo` (eraser zip), `sketch-submit` (paper tear/page flip), `vote-pop` (card tap), `truth-reveal` (ta-da!), `fooled` (cheeky rimshot / slide whistle).

Later, whenever you record your own sound (e.g. `ready-up.mp3` or `goblin-chaos.mp3`), you just drop the file into `public/audio/sfx/` — zero code changes required.
