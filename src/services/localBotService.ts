import { TeamKeywords } from '../types/cipher';
import {
  ClueBankData,
  EMBEDDING_DIM,
  SPECTRUM_CALIBRATION_K,
  averageVectors,
  cosineSimilarity,
  cosineWithQuantized,
  diffToSpectrumRating,
  pickCipherClues,
  pickSpectrumClue,
  solveBest3of4Permutation
} from './localBotMath';
import { normalizeHintToken } from '../games/cancelOut/cancelOutLogic';
import type { BotClueResult, BotGuessResult, CipherBotCluesResult, CipherBotGuessResult } from './botService';

export type LocalBotLoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface LocalBotState {
  status: LocalBotLoadStatus;
  progress: number; // 0..100
  message: string;
}

const MODEL_ID = 'Xenova/bge-small-en-v1.5';
const MODEL_TIMEOUT_MS = 90000;

class LocalBotService {
  private extractor: any = null;
  private clueBank: ClueBankData | null = null;
  private initPromise: Promise<void> | null = null;
  private listeners: Set<(state: LocalBotState) => void> = new Set();
  private state: LocalBotState = { status: 'idle', progress: 0, message: '' };

  public getState(): LocalBotState {
    return this.state;
  }

  public subscribe(cb: (state: LocalBotState) => void): () => void {
    this.listeners.add(cb);
    cb(this.state);
    return () => this.listeners.delete(cb);
  }

  private setState(next: LocalBotState) {
    this.state = next;
    this.listeners.forEach(cb => cb(next));
  }

  public async ensureLoaded(): Promise<void> {
    if (this.extractor && this.clueBank) return;
    if (this.initPromise) return this.initPromise;

    this.setState({ status: 'loading', progress: 2, message: 'Loading local AI engine...' });

    this.initPromise = (async () => {
      try {
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Local model load timed out')), MODEL_TIMEOUT_MS)
        );

        const loadTask = (async () => {
          // Load precomputed clue bank in parallel with Transformers.js dynamic import
          const bankPromise = this.loadClueBank();
          const tfPromise = import('@huggingface/transformers');
          const [{ pipeline, env }, bank] = await Promise.all([tfPromise, bankPromise]);

          // Load ONNX Runtime WASM from jsDelivr on demand (keeps Workers static assets tiny)
          if (env.backends?.onnx?.wasm) {
            env.backends.onnx.wasm.wasmPaths =
              'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
          }

          this.clueBank = bank;
          this.setState({ status: 'loading', progress: 15, message: 'Downloading bge-small model (~33 MB)...' });

          const fileProgress = new Map<string, number>();
          const extractor = await pipeline('feature-extraction', MODEL_ID, {
            dtype: 'q8',
            progress_callback: (info: any) => {
              if (info?.status === 'progress' && info?.file && typeof info?.progress === 'number') {
                fileProgress.set(info.file, info.progress);
                const vals = Array.from(fileProgress.values());
                const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
                const mapped = Math.min(98, Math.round(15 + avg * 0.83));
                this.setState({
                  status: 'loading',
                  progress: mapped,
                  message: `Caching model... ${Math.round(avg)}%`
                });
              }
            }
          });

          this.extractor = extractor;
        })();

        await Promise.race([loadTask, timeoutPromise]);
        this.setState({ status: 'ready', progress: 100, message: 'Local AI ready' });
      } catch (err: any) {
        this.initPromise = null;
        this.setState({
          status: 'error',
          progress: 0,
          message: err?.message || 'Local AI unavailable'
        });
        throw err;
      }
    })();

    return this.initPromise;
  }

  private async loadClueBank(): Promise<ClueBankData> {
    if (this.clueBank) return this.clueBank;
    const [phrasesRes, scalesRes, vecsRes] = await Promise.all([
      fetch('./clue-bank/phrases.json'),
      fetch('./clue-bank/bge-small-scales.f32'),
      fetch('./clue-bank/bge-small-vecs.i8')
    ]);

    if (!phrasesRes.ok || !scalesRes.ok || !vecsRes.ok) {
      throw new Error('Failed to load local clue bank assets');
    }

    const [phrases, scalesBuf, vecsBuf] = await Promise.all([
      phrasesRes.json() as Promise<string[]>,
      scalesRes.arrayBuffer(),
      vecsRes.arrayBuffer()
    ]);

    return {
      phrases,
      scales: new Float32Array(scalesBuf),
      vecs: new Int8Array(vecsBuf),
      dim: EMBEDDING_DIM
    };
  }

  private async embed(text: string): Promise<Float32Array> {
    await this.ensureLoaded();
    const out = await this.extractor(text, { pooling: 'mean', normalize: true });
    return out.data as Float32Array;
  }

  public async generateSpectrumGuess(
    poles: { left: string; right: string },
    clue: string
  ): Promise<BotGuessResult> {
    const [eL, eR, eC] = await Promise.all([
      this.embed(`Very ${poles.left.toLowerCase()}`),
      this.embed(`Very ${poles.right.toLowerCase()}`),
      this.embed(clue)
    ]);

    const sL = cosineSimilarity(eC, eL);
    const sR = cosineSimilarity(eC, eR);
    const diff = sR - sL;
    const rating = diffToSpectrumRating(diff, SPECTRUM_CALIBRATION_K);

    return {
      guess: rating,
      reasoning: `Local bge-small vector margin ${diff >= 0 ? '+' : ''}${diff.toFixed(3)} toward ${
        diff >= 0 ? poles.right : poles.left
      }.`
    };
  }

  public async generateSpectrumClue(
    poles: { left: string; right: string },
    target: number
  ): Promise<BotClueResult> {
    await this.ensureLoaded();
    const [eL, eR] = await Promise.all([
      this.embed(`Very ${poles.left.toLowerCase()}`),
      this.embed(`Very ${poles.right.toLowerCase()}`)
    ]);

    const result = pickSpectrumClue(target, poles.left, poles.right, eL, eR, this.clueBank!);
    return {
      clue: result.clue,
      reasoning: result.reasoning
    };
  }

  public async generateCipherClues(
    secretCode: [number, number, number],
    keywords: TeamKeywords,
    usedClues?: string[]
  ): Promise<CipherBotCluesResult> {
    await this.ensureLoaded();
    const keywordVecs: Record<number, Float32Array> = {};
    await Promise.all(
      [1, 2, 3, 4].map(async (slot) => {
        const kw = keywords[slot];
        if (kw) {
          keywordVecs[slot] = await this.embed(kw.toLowerCase());
        }
      })
    );

    return pickCipherClues(secretCode, keywords, keywordVecs, this.clueBank!, { usedClues });
  }

  public async generateCipherDecryptGuess(
    clues: [string, string, string],
    keywords: TeamKeywords
  ): Promise<CipherBotGuessResult> {
    const kwVecs = await Promise.all(
      [1, 2, 3, 4].map(slot => this.embed((keywords[slot] || `word ${slot}`).toLowerCase()))
    );
    const clueVecs = await Promise.all(clues.map(c => this.embed(c.toLowerCase())));
    const sim = clueVecs.map(cv => kwVecs.map(kv => cosineSimilarity(cv, kv)));
    const { perm } = solveBest3of4Permutation(sim);

    return {
      guess: perm,
      reasoning: `Matched clues to keywords via local bge-small embeddings: [${perm.join(' - ')}].`
    };
  }

  public async generateCipherInterceptGuess(
    clues: [string, string, string],
    clueHistory: Record<number, string[]>
  ): Promise<CipherBotGuessResult> {
    const hasAnyHistory = [1, 2, 3, 4].some(s => (clueHistory[s] || []).length > 0);
    if (!hasAnyHistory) {
      const digits = [1, 2, 3, 4].sort(() => Math.random() - 0.5);
      return {
        guess: [digits[0], digits[1], digits[2]],
        reasoning: 'Round 1 has no prior clue slips yet — blind intercept guess.'
      };
    }

    const slotCentroids: Float32Array[] = [];
    for (const slot of [1, 2, 3, 4]) {
      const hist = clueHistory[slot] || [];
      if (hist.length === 0) {
        slotCentroids.push(new Float32Array(EMBEDDING_DIM));
      } else {
        const vecs = await Promise.all(hist.map(w => this.embed(w.toLowerCase())));
        slotCentroids.push(averageVectors(vecs));
      }
    }

    const clueVecs = await Promise.all(clues.map(c => this.embed(c.toLowerCase())));
    const sim = clueVecs.map(cv => slotCentroids.map(sv => cosineSimilarity(cv, sv)));
    const { perm } = solveBest3of4Permutation(sim);

    return {
      guess: perm,
      reasoning: `Compared clues against past slot centroids via local bge-small: [${perm.join(' - ')}].`
    };
  }

  public async generateCancelOutHint(targetWord: string): Promise<{ hint: string; reasoning: string }> {
    await this.ensureLoaded();
    const targetNorm = normalizeHintToken(targetWord);
    const targetVec = await this.embed(targetWord.toLowerCase());
    const bank = this.clueBank!;

    const scored: Array<{ word: string; sim: number }> = [];
    for (let i = 0; i < bank.phrases.length; i++) {
      const phrase = bank.phrases[i].trim();
      if (!phrase || /\s/.test(phrase)) continue;
      const norm = normalizeHintToken(phrase);
      if (!norm || norm === targetNorm) continue;
      if (targetNorm && (norm.includes(targetNorm) || targetNorm.includes(norm))) continue;
      scored.push({ word: phrase, sim: cosineWithQuantized(targetVec, bank, i) });
    }

    scored.sort((a, b) => b.sim - a.sim);
    const lo = Math.min(5, Math.max(0, scored.length - 1));
    const hi = Math.min(20, scored.length);
    const band = scored.slice(lo, Math.max(lo + 1, hi));
    const chosen = band[Math.floor(Math.random() * band.length)];

    return {
      hint: chosen ? chosen.word.toUpperCase() : 'MYSTERY',
      reasoning: chosen
        ? `Picked sideways band rank ${lo}–${hi} via bge-small (sim ${chosen.sim.toFixed(2)}).`
        : 'Fallback hint: no safe single-word neighbor found.'
    };
  }

  public async generateCancelOutGuess(
    survivingHints: string[],
    candidates: string[]
  ): Promise<{ guess: string; reasoning: string }> {
    await this.ensureLoaded();
    const cleanHints = survivingHints.map((h) => h.trim()).filter(Boolean);
    if (cleanHints.length === 0 || candidates.length === 0) {
      const pick = candidates[Math.floor(Math.random() * candidates.length)] || 'PASS';
      return {
        guess: pick,
        reasoning: 'All hints cancelled — blind guess.'
      };
    }

    const hintVecs = await Promise.all(cleanHints.map((h) => this.embed(h.toLowerCase())));
    const centroid = averageVectors(hintVecs);
    const candVecs = await Promise.all(candidates.map((c) => this.embed(c.toLowerCase())));

    let bestIdx = 0;
    let bestSim = -Infinity;
    for (let i = 0; i < candidates.length; i++) {
      const sim = cosineSimilarity(centroid, candVecs[i]);
      if (sim > bestSim) {
        bestSim = sim;
        bestIdx = i;
      }
    }

    return {
      guess: candidates[bestIdx],
      reasoning: `Matched hint centroid via local bge-small (sim ${bestSim.toFixed(2)}).`
    };
  }

  public async findSemanticDuplicates(
    hints: string[],
    threshold = 0.76
  ): Promise<Array<{ i: number; j: number; similarity: number }>> {
    if (this.state.status !== 'ready' || !this.extractor || hints.length < 2) return [];
    const vecs = await Promise.all(hints.map((h) => this.embed(h.toLowerCase())));
    const pairs: Array<{ i: number; j: number; similarity: number }> = [];
    for (let i = 0; i < vecs.length; i++) {
      for (let j = i + 1; j < vecs.length; j++) {
        const sim = cosineSimilarity(vecs[i], vecs[j]);
        if (sim >= threshold) {
          pairs.push({ i, j, similarity: sim });
        }
      }
    }
    return pairs;
  }

  public async dispose(): Promise<void> {
    if (this.extractor?.dispose) {
      await this.extractor.dispose();
    }
    this.extractor = null;
    this.initPromise = null;
    this.setState({ status: 'idle', progress: 0, message: '' });
  }
}

export const localBotService = new LocalBotService();
