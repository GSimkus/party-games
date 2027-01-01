# Brainstorm: Future Game Ideas for Simkus Games

Criteria: original/non-trademarked naming, great fit for phone-controller + Spectator Display WebRTC rooms, simultaneous play (low dead time), and fun participation from free **Local AI (`bge-small`)**, traditional heuristic bots, and **Gemini 4 / Decisions** bots.

## Top Candidates

### 1. Bidding War *(Blind-Bid Card Duel — 2 to 6 players)*
- **Core Loop:** Each player gets a 1–13 hand (one suit each). Everyone simultaneously picks a card face-down, then flips together. Highest unique card wins the round; matching ranks **cancel out** (ties let the next-highest unique card win).
- **Variant Toggle:** Classic **Highest-Card** vs. **Prize-Deck** (a shuffled prize card worth `1–13` or `-5..+10` is flipped each round and awarded to the winning bid; ties carry the prize forward!).
- **Bot Fit:** **Excellent.** Traditional EV/card-counting bots need zero ML or API calls (plus optional Gemini trash-talk!).
- **Effort:** Low.

### 2. Cancel-Out *(Co-op One-Word Hints — 3 to 8 players)*
- **Core Loop:** One rotating **Guesser** sees nothing; everyone else secretly submits a **1-word hint** for the secret word. **Duplicate hints cancel out** before the Guesser sees the survivors and makes one guess.
- **Stack Bonus:** Reuses our already-loaded **`bge-small`** model (optional fuzzy/stem/synonym collision check) and works wonderfully with Local AI + Gemini bots!
- **Effort:** Low.

### 3. Odd One Out *(Hidden Outsider Word or Sketch — 3 to 8 players)*
- **Core Loop:** All players see the secret word **except 1 Outsider**, who only knows the category. Everyone submits a 1-word clue (or a **quick sketch** reusing `SketchCanvas`!), discusses, and votes who doesn't belong. If caught, the Outsider gets one final shot to guess the secret word.
- **Bot Fit:** Great with `bge-small` (blends in weakly!) and Gemini (convincingly vague clues).
- **Effort:** Medium.

### 4. Bloom & Thorn *(Coaster Bluff-and-Flip — 3 to 6 players)*
- **Core Loop:** Each player holds 4 face-down chips (3 **Bloom / Safe**, 1 **Thorn / Trap**). On your turn, either add another chip face-down or open/raise the bid (*"I can flip N safe chips!"*). The high bidder must flip their own stack first, then pick opponents' top chips one by one. Hitting a Thorn busts you (lose 1 random chip); winning 2 successful bids wins the game!
- **Stack Bonus:** Amazing phone-as-hand + **Spectator Display** table drama (tactile flipping coasters + our existing `lock-in`, `buzz`, and `ready-up` SFX!).
- **Bot Fit:** **Excellent.** Pure probabilistic bluffing + pass/bust memory (0 API cost), plus optional Gemini table-talk.
- **Effort:** Low–Medium.

### 5. Blind Rank *(Comedy / Hot-Take Ordering — 2 to 8 players)*
- **Core Loop:** A prompt gives 4–5 items (or players submit quick entries). Everyone secretly orders them on a scale, trying to match the rotating **Judge's** ranking (or group consensus).
- **Bot Fit:** `gemini-decision-2` excels at calibrated ordinal scoring.
- **Effort:** Low–Medium.

## Lower Priority
- **5×5 Spy-Word Grid:** Fun, well-known genre, but many polished free web versions already exist—lower differentiation than games that lean on our **AI bots, drawing canvas, and Spectator Display**.
- **Trivia / Speed Buzzer:** Fun for remotes, weaker for bots (LLMs either know everything or hallucinate obscure facts unless backed by a curated question bank).
