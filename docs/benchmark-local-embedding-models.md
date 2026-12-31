# Benchmark: Free In-Browser Local Bot Models (Spectrum & Cipher)

**Date:** 2026-12-31  
**Test Suite:**
- **Spectrum:** 12 clues across 4 scales (*Scary↔Pleasant*, *Snack↔Meal*, *Cold↔Hot*, *Cheap↔Expensive*) — measuring directional accuracy (11 non-neutral clues), Pearson correlation `r`, and logistic-calibrated MAE (`rating = 100 / (1 + exp(-k * (simR - simL)))`).
- **Cipher Decrypt:** 4 rounds (12 slots total) using exact optimal 3-of-4 permutation solver on cosine similarity.
- **Cipher Intercept:** 2 rounds (6 slots total) using centroid embeddings of past clues per slot.

## Results Summary

| Model | Size (q8) | Load | ms/card | Spectrum Dir | Pearson `r` | Spectrum MAE | Cipher Decrypt | Cipher Intercept |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Cactus Needle 3 (`embed`) | ~35 MB | 0.1s* | ~185ms | Poor (anisotropic `0.90–0.96`) | — | — | `0/1` (`3-4-2` vs `3-1-4`) | — |
| `Xenova/all-MiniLM-L6-v2` | ~23 MB | 1.5s | 17ms | `8/11` raw · `10/11` `"Very X"` | `0.460` · `0.496` | `25.8` (k=12) | `3/4` (`11/12`) | `2/2` (`6/6`) |
| `Snowflake/snowflake-arctic-embed-xs` | ~23 MB | 0.9s | 12ms | `8/11` raw · `7/11` `"Very X"` | `0.666` · `0.579` | `18.6` (k=35) | `3/4` (`11/12`) | `2/2` (`6/6`) |
| `TaylorAI/bge-micro-v2` (`"Very X"`) | ~17 MB | — | — | `8/11` | — | `17.5` (k=24) | `4/4` (`12/12`) | `2/2` (`6/6`) |
| `Xenova/gte-small` | ~33 MB | 1.2s | 21ms | `8/11` raw · `10/11` `"Very X"` | `0.799` · `0.877` | `18.3` (k=50) | `4/4` (`12/12`) | `2/2` (`6/6`) |
| **`Xenova/bge-small-en-v1.5` (Winner)** | **~33 MB** | **1.2s** | **25ms** | **`9/11` raw · `11/11` `"Very X"`** | **`0.864` · `0.910`** | **`13.4` raw · `9.6` `"Very X"` (k=32)** | **`4/4` (`12/12`)** | **`2/2` (`6/6`)** |

*\*Needle 3 load after 2.0s first download. Clue-giving with Needle 3 `generate()` failed across all prompts (copied prompt words with confidence `0.008–0.020`, all suppressed).*

## Winner Breakdown: `Xenova/bge-small-en-v1.5` (`"Very <pole>"`, `k = 32`)

| Scale | Clue | Guess | Expected | Abs Error |
| :--- | :--- | :---: | :---: | :---: |
| Scary ↔ Pleasant | `"A Shark"` | **24** | 15 | 9 |
| Scary ↔ Pleasant | `"A Purring Kitten"` | **87** | 90 | 3 |
| Scary ↔ Pleasant | `"A mildly annoying mosquito"` | **31** | 35 | 4 |
| Scary ↔ Pleasant | `"A thunderstorm indoors"` | **7** | 42 | 35 |
| Snack ↔ Meal | `"A handful of almonds"` | **5** | 15 | 10 |
| Snack ↔ Meal | `"Roast turkey with mashed potatoes"` | **92** | 95 | 3 |
| Snack ↔ Meal | `"A single slice of pizza"` | **54** | 55 | 1 |
| Cold ↔ Hot | `"Fresh brewed coffee"` | **72** | 85 | 13 |
| Cold ↔ Hot | `"An ice cube in Antarctica"` | **5** | 5 | 0 |
| Cold ↔ Hot | `"Room temperature water"` | **18** | 50 | 32 |
| Cheap ↔ Expensive | `"A luxury yacht"` | **99** | 95 | 4 |
| Cheap ↔ Expensive | `"A plastic paperclip"` | **4** | 5 | 1 |

## Recommendation
Use **`Xenova/bge-small-en-v1.5`** (`@huggingface/transformers`, `dtype: 'q8'`, dynamic `import()` on host only when a Local Bot is added):
- **0 KB** added to initial page load; **~33 MB** fetched once from Hugging Face and cached in the host browser.
- Use `"Very <pole>"` prompt templating with logistic sharpness `k = 32` for Spectrum guessing.
- Use exact optimal 3-of-4 permutation solver on cosine similarity (keywords for Decrypt, averaged past clue centroids for Intercept).
- Keep v1 **guessing-only** (skip Local Bot in clue-giver/encryptor rotation until a precompiled clue bank is added).
