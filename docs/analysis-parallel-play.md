# Parallel Play & Dead-Time Analysis

Audit of waiting windows across **Spectrum**, **Cipher**, and **Pass the Picture / Doodle-Lie** where players currently sit idle and could play in parallel without breaking the core rules.

## 1. Cipher *(Biggest Instant Win)*
| Current Flow | Dead Time | Parallel Upgrade | Impact |
|---|---|---|---|
| `White Encryptor` → `White Decrypt/Intercept` → `Black Encryptor` → `Black Decrypt/Intercept` | Non-encrypting team sits idle during every `ENCRYPTING` step (~30–60s × 2 per round) | **Simultaneous Encrypting:** Both White & Black encryptors draw their round's secret code and compose 3 clues **at the same time**. Reveal them sequentially (White then Black) or simultaneously for `DECRYPTING` + `INTERCEPTING`. | **Cuts Cipher round downtime roughly in half** |
| Sequential reveal of clues | Teammates waiting on encryptor | Encourage/highlight **opponent keyword notes** during `ENCRYPTING` with a quick prompt (*"Review past clues while your encryptor writes"*). | Low code, smoother mobile UX |

*(Note: Keep **Round 1 interception** enabled as previously preferred for faster testing; parallel encrypting works seamlessly with it.)*

## 2. Pass the Picture / Doodle-Lie *(Huge Flow Win)*
| Current Flow | Dead Time | Parallel Upgrade | Impact |
|---|---|---|---|
| `FINALE_BLUFF` runs **one chain at a time** (`activeChainIndex = 0, 1, 2...`) | Artist of Chain `i` (and Step 0 author in multi-step chains) sits completely idle during Chain `i` | **Batched Finale Guessing:** Every player writes their final guesses/bluffs for **all** chains they are eligible for in a single parallel phase. Only **voting & reveal** step through one chain at a time with dramatic animated replay! | **Eliminates dead time during Finale guessing** |
| `STEP_ACTIVE` waits for the slowest artist | Fast drawers sit on a static waiting card | Add a mini **"Doodle Scratchpad"** or **animated past-round gallery** on the waiting ticket (no gameplay change, just fun while waiting). | Medium effort, big party feel |

## 3. Spectrum *(Quick Low-Risk Wins)*
| Current Flow | Dead Time | Parallel Upgrade | Impact |
|---|---|---|---|
| `WAITING_FOR_CLUE` → `GUESSING` → `REVEAL` → next player draws card | Everyone except the Clue-Giver waits 15–45s per round; Clue-Giver only sees their card *after* the previous round ends | **"On Deck" Next Clue-Giver:** During `GUESSING` (or `REVEAL`), quietly pre-deal the next round's card + secret target **only to the next Clue-Giver** so they can think ahead and submit almost immediately when Round `N+1` opens. | **Removes awkward pause between rounds** |
| Guessers locked in waiting for last player | Static `"Locked In"` card | Optional **quick reaction stamps** (e.g. 🔥 / 😬 / 🤔) floating on the TV/host screen while waiting. | Tiny effort, high party energy |
| `REVEAL` waits on Host to click Next | Minor pause | Already crisp; keep manual Next so the table can laugh at the reveal. | Keep as-is |

## Recommended Priority Order
1. **Cipher Simultaneous Encrypting** (highest real-time speedup with clean state-machine change).
2. **Pass the Picture Batched Finale Guessing** (turns 3–5 slow waiting turns into 1 brisk parallel round before the TV reveal show!).
3. **Spectrum "On Deck" Next Clue-Giver** (tiny change, noticeably snappier pacing).
