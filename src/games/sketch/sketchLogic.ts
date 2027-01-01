import { Player } from '../../types/network';
import {
  ChainEntry,
  SketchAction,
  SketchChain,
  SketchGameState,
  SketchMode,
  SketchStepKind,
  VoteOption
} from '../../types/sketch';
import { dealUniquePrompts, getDecoyBluffs, SketchPromptCategory } from './sketchPrompts';
import { areCaptionsTooSimilar } from './fuzzyDedupe';

export function getStepSchedule(mode: SketchMode): SketchStepKind[] {
  switch (mode) {
    case 'doodle_lie':
      return ['draw'];
    case 'pass_the_picture':
      return ['draw', 'caption', 'draw'];
    case 'pass_and_bluff':
    default:
      return ['draw', 'caption', 'draw'];
  }
}

export function hasFinalePhase(mode: SketchMode): boolean {
  return mode === 'doodle_lie' || mode === 'pass_and_bluff';
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function getActiveSketchPlayers(players: Player[]): Player[] {
  return players.filter((p) => (p.role === 'player' || p.isBot) && (p.connected || p.isBot));
}

export function initSketchGameState(
  players: Player[],
  mode: SketchMode = 'pass_and_bluff',
  roundNumber = 1,
  existingScores: Record<string, number> = {},
  allowedCategories?: SketchPromptCategory[]
): SketchGameState {
  const active = getActiveSketchPlayers(players);
  const playerOrder = shuffle(active.map((p) => p.id));
  // With exactly 2 players, a 3-step chain forces Step 2 back onto Step 0's author.
  // Cap at 2 steps (['draw', 'caption']) for N=2 so neither player sees their own chain twice.
  const baseSchedule = getStepSchedule(mode);
  const stepSchedule =
    playerOrder.length === 2 && baseSchedule.length > 2
      ? baseSchedule.slice(0, 2)
      : baseSchedule;
  const prompts = dealUniquePrompts(Math.max(1, playerOrder.length), [], allowedCategories);

  const chains: SketchChain[] = playerOrder.map((ownerId, idx) => {
    const prompt = prompts[idx % prompts.length];
    return {
      id: `chain-${roundNumber}-${idx}`,
      category: prompt.category,
      originPrompt: prompt.text,
      entries: [{ kind: 'prompt', authorId: ownerId, text: prompt.text }],
      bluffs: {},
      decoyBluffs: [],
      voteOptions: [],
      votes: {}
    };
  });

  const scores: Record<string, number> = { ...existingScores };
  active.forEach((p) => {
    if (scores[p.id] === undefined) {
      scores[p.id] = 0;
    }
  });

  return {
    mode,
    phase: 'STEP_ACTIVE',
    playerOrder,
    stepSchedule,
    currentStepIndex: 0,
    chains,
    stepSubmitted: {},
    activeChainIndex: 0,
    scores,
    lastFinalePoints: {},
    roundNumber,
    allowedCategories
  };
}

/**
 * Collision-free round-robin assignment.
 * Chain i is assigned to playerOrder[(i + stepIndex) % N].
 * Works cleanly for N >= 1 (if N === 1 solo playtest, player always gets chain 0).
 */
export function getAssignedChainIndex(
  state: SketchGameState,
  playerId: string,
  stepIndex: number = state.currentStepIndex
): number {
  const N = state.playerOrder.length;
  if (N === 0) return -1;
  const pIdx = state.playerOrder.indexOf(playerId);
  if (pIdx === -1) return -1;
  const offset = ((stepIndex % N) + N) % N;
  return (pIdx - offset + N) % N;
}

export function getAssignedChain(
  state: SketchGameState,
  playerId: string
): SketchChain | null {
  const idx = getAssignedChainIndex(state, playerId);
  if (idx < 0 || idx >= state.chains.length) return null;
  return state.chains[idx];
}

export function getPlayerIdForChain(
  state: SketchGameState,
  chainIndex: number,
  stepIndex: number = state.currentStepIndex
): string | null {
  const N = state.playerOrder.length;
  if (N === 0 || chainIndex < 0 || chainIndex >= N) return null;
  return state.playerOrder[(chainIndex + stepIndex) % N];
}

export function getCurrentStepKind(state: SketchGameState): SketchStepKind {
  return state.stepSchedule[state.currentStepIndex] || 'draw';
}

export function getLastEntry(chain: SketchChain): ChainEntry | null {
  return chain.entries.length > 0 ? chain.entries[chain.entries.length - 1] : null;
}

export function getLastDrawingEntry(
  chain: SketchChain
): Extract<ChainEntry, { kind: 'draw' }> | null {
  for (let i = chain.entries.length - 1; i >= 0; i--) {
    const entry = chain.entries[i];
    if (entry.kind === 'draw') return entry;
  }
  return null;
}

export function getFinaleArtistId(chain: SketchChain): string | null {
  const lastDraw = getLastDrawingEntry(chain);
  return lastDraw ? lastDraw.authorId : null;
}

export function getExpectedBluffers(state: SketchGameState, chain: SketchChain): string[] {
  const artistId = getFinaleArtistId(chain);
  const originAuthorId = chain.entries[0]?.authorId;
  const firstDrawerId = chain.entries[1]?.kind === 'draw' ? chain.entries[1].authorId : undefined;
  const nonArtists = state.playerOrder.filter((id) => id !== artistId);

  // In multi-step Pass the Picture chains, exclude anyone who saw/drew
  // the origin prompt in Step 0 so they never get asked to "guess" their own prompt!
  if (state.stepSchedule.length > 1) {
    const freshPlayers = nonArtists.filter(
      (id) => id !== originAuthorId && id !== firstDrawerId
    );
    if (freshPlayers.length > 0) {
      return freshPlayers;
    }
    return [];
  }

  return nonArtists;
}

export function getExpectedVoters(state: SketchGameState, chain: SketchChain): string[] {
  const artistId = getFinaleArtistId(chain);
  const originAuthorId = chain.entries[0]?.authorId;
  const nonArtists = state.playerOrder.filter((id) => id !== artistId);

  if (state.stepSchedule.length > 1 && originAuthorId) {
    const freshVoters = nonArtists.filter((id) => id !== originAuthorId);
    if (freshVoters.length > 0) {
      return freshVoters;
    }
  }
  return nonArtists;
}

export function isStepComplete(state: SketchGameState): boolean {
  if (state.chains.length === 0) return false;
  return state.chains.every((c) => !!state.stepSubmitted[c.id]);
}

/**
 * Builds shuffled voting options for the Doodle-Lie Finale:
 * 1 truth option + submitted bluffs + auto-injected decoys if < 3 total options.
 */
export function buildVoteOptions(chain: SketchChain, minOptions = 3): VoteOption[] {
  const options: VoteOption[] = [
    {
      id: '__truth__',
      text: chain.originPrompt,
      isTruth: true
    }
  ];

  const takenTexts: string[] = [chain.originPrompt];

  Object.entries(chain.bluffs).forEach(([authorId, text]) => {
    const cleaned = text.trim();
    if (!cleaned) return;

    // Fuzzy-match against truth first — truth always wins so players don't see near-identical duplicates
    if (areCaptionsTooSimilar(cleaned, chain.originPrompt)) {
      const truthOpt = options[0];
      truthOpt.mergedAuthorIds = [...(truthOpt.mergedAuthorIds || []), authorId];
      return;
    }

    // Fuzzy-match against already added bluffs — merge similar bluffs into a single option
    const existingBluff = options.find(
      (opt) => !opt.isTruth && !opt.isDecoy && areCaptionsTooSimilar(cleaned, opt.text)
    );
    if (existingBluff) {
      existingBluff.mergedAuthorIds = [...(existingBluff.mergedAuthorIds || []), authorId];
      return;
    }

    takenTexts.push(cleaned);
    options.push({
      id: authorId,
      text: cleaned,
      authorId,
      isTruth: false
    });
  });

  const needed = Math.max(0, minOptions - options.length);
  const rawDecoys =
    chain.decoyBluffs.length >= needed
      ? chain.decoyBluffs
      : getDecoyBluffs(chain.category, takenTexts, needed + 5);

  let decoyCount = 0;
  for (const text of rawDecoys) {
    if (decoyCount >= needed) break;
    const isDup = takenTexts.some((t) => areCaptionsTooSimilar(text, t));
    if (isDup) continue;
    takenTexts.push(text);
    options.push({
      id: `decoy-${decoyCount}`,
      text,
      isTruth: false,
      isDecoy: true
    });
    decoyCount++;
  }

  return shuffle(options);
}

export function scoreFinaleVotes(
  state: SketchGameState,
  chain: SketchChain
): { deltas: Record<string, number>; updatedScores: Record<string, number> } {
  const deltas: Record<string, number> = {};
  const updatedScores: Record<string, number> = { ...state.scores };
  const artistId = getFinaleArtistId(chain);

  let foundTruthCount = 0;
  const optionMap = new Map(chain.voteOptions.map((o) => [o.id, o]));

  Object.entries(chain.votes).forEach(([voterId, optionId]) => {
    const opt = optionMap.get(optionId);
    if (!opt) return;
    if (opt.isTruth) {
      deltas[voterId] = (deltas[voterId] || 0) + 1000;
      foundTruthCount++;
    } else if (!opt.isDecoy) {
      // Credit primary bluff author and any merged authors whose bluff was too similar
      const owners = [opt.authorId, ...(opt.mergedAuthorIds || [])].filter(
        (id): id is string => !!id && id !== voterId
      );
      owners.forEach((ownerId) => {
        deltas[ownerId] = (deltas[ownerId] || 0) + 500;
      });
    }
  });

  // Artist bonus for every player who guessed the truth from their drawing
  if (artistId && foundTruthCount > 0) {
    deltas[artistId] = (deltas[artistId] || 0) + foundTruthCount * 250;
  }

  Object.entries(deltas).forEach(([pid, pts]) => {
    updatedScores[pid] = (updatedScores[pid] || 0) + pts;
  });

  return { deltas, updatedScores };
}

function enterFinaleBluffForChain(
  state: SketchGameState,
  chainIndex: number
): SketchGameState {
  const chain = state.chains[chainIndex];
  if (!chain) {
    return { ...state, phase: 'CHAIN_REVEAL', activeChainIndex: 0 };
  }

  const expectedBluffers = getExpectedBluffers(state, chain);
  // If no non-artist bluffers exist (e.g. solo playtest), jump directly to voting with decoys
  if (expectedBluffers.length === 0) {
    const voteOptions = buildVoteOptions(chain, 3);
    const updatedChains = state.chains.map((c, idx) =>
      idx === chainIndex ? { ...c, voteOptions, votes: {} } : c
    );
    return {
      ...state,
      phase: 'FINALE_VOTE',
      activeChainIndex: chainIndex,
      chains: updatedChains,
      lastFinalePoints: {}
    };
  }

  return {
    ...state,
    phase: 'FINALE_BLUFF',
    activeChainIndex: chainIndex,
    lastFinalePoints: {}
  };
}

/**
 * Pure reducer for host state transitions. Idempotent for duplicate submissions.
 */
export function applySketchAction(
  state: SketchGameState,
  action: SketchAction,
  players: Player[]
): SketchGameState {
  switch (action.type) {
    case 'SUBMIT_DRAWING': {
      if (state.phase !== 'STEP_ACTIVE') return state;
      if (getCurrentStepKind(state) !== 'draw') return state;
      if (state.stepSubmitted[action.chainId]) return state;

      const updatedChains = state.chains.map((c) =>
        c.id === action.chainId
          ? {
              ...c,
              entries: [
                ...c.entries,
                {
                  kind: 'draw' as const,
                  authorId: action.playerId,
                  strokes: action.strokes,
                  imageDataUrl: action.imageDataUrl
                }
              ]
            }
          : c
      );

      const next: SketchGameState = {
        ...state,
        chains: updatedChains,
        stepSubmitted: { ...state.stepSubmitted, [action.chainId]: true }
      };

      return isStepComplete(next) ? advanceAfterStep(next) : next;
    }

    case 'SUBMIT_CAPTION': {
      if (state.phase !== 'STEP_ACTIVE') return state;
      if (getCurrentStepKind(state) !== 'caption') return state;
      if (state.stepSubmitted[action.chainId]) return state;
      const text = action.text.trim();
      if (!text) return state;

      const updatedChains = state.chains.map((c) =>
        c.id === action.chainId
          ? {
              ...c,
              entries: [
                ...c.entries,
                {
                  kind: 'caption' as const,
                  authorId: action.playerId,
                  text
                }
              ]
            }
          : c
      );

      const next: SketchGameState = {
        ...state,
        chains: updatedChains,
        stepSubmitted: { ...state.stepSubmitted, [action.chainId]: true }
      };

      return isStepComplete(next) ? advanceAfterStep(next) : next;
    }

    case 'SUBMIT_BLUFF': {
      if (state.phase !== 'FINALE_BLUFF') return state;
      const chain = state.chains[state.activeChainIndex];
      if (!chain || chain.id !== action.chainId) return state;
      if (chain.bluffs[action.playerId] !== undefined) return state;
      const text = action.text.trim();
      if (!text) return state;

      const updatedChain: SketchChain = {
        ...chain,
        bluffs: { ...chain.bluffs, [action.playerId]: text }
      };

      const expected = getExpectedBluffers(state, updatedChain);
      const allDone = expected.every((id) => updatedChain.bluffs[id] !== undefined);

      if (allDone) {
        const voteOptions = buildVoteOptions(updatedChain, 3);
        const finalizedChain: SketchChain = {
          ...updatedChain,
          voteOptions,
          votes: {}
        };
        return {
          ...state,
          phase: 'FINALE_VOTE',
          chains: state.chains.map((c, idx) =>
            idx === state.activeChainIndex ? finalizedChain : c
          )
        };
      }

      return {
        ...state,
        chains: state.chains.map((c, idx) =>
          idx === state.activeChainIndex ? updatedChain : c
        )
      };
    }

    case 'SUBMIT_VOTE': {
      if (state.phase !== 'FINALE_VOTE') return state;
      const chain = state.chains[state.activeChainIndex];
      if (!chain || chain.id !== action.chainId) return state;
      if (chain.votes[action.voterId] !== undefined) return state;

      const option = chain.voteOptions.find((o) => o.id === action.optionId);
      if (!option) return state;

      const updatedChain: SketchChain = {
        ...chain,
        votes: { ...chain.votes, [action.voterId]: action.optionId }
      };

      const expected = getExpectedVoters(state, updatedChain);
      // In solo playtest, allow the single player to vote even though they drew it
      const allVoted =
        expected.length === 0
          ? true
          : expected.every((id) => updatedChain.votes[id] !== undefined);

      if (allVoted) {
        const { deltas, updatedScores } = scoreFinaleVotes(state, updatedChain);
        return {
          ...state,
          phase: 'FINALE_REVEAL',
          chains: state.chains.map((c, idx) =>
            idx === state.activeChainIndex ? updatedChain : c
          ),
          scores: updatedScores,
          lastFinalePoints: deltas
        };
      }

      return {
        ...state,
        chains: state.chains.map((c, idx) =>
          idx === state.activeChainIndex ? updatedChain : c
        )
      };
    }

    case 'ADVANCE_FINALE': {
      if (state.phase !== 'FINALE_REVEAL') return state;
      const nextIdx = state.activeChainIndex + 1;
      if (nextIdx < state.chains.length) {
        return enterFinaleBluffForChain(state, nextIdx);
      }
      return {
        ...state,
        phase: 'CHAIN_REVEAL',
        activeChainIndex: 0
      };
    }

    case 'SELECT_REVEAL_CHAIN': {
      if (state.phase !== 'CHAIN_REVEAL') return state;
      const clamped = Math.max(0, Math.min(state.chains.length - 1, action.index));
      return { ...state, activeChainIndex: clamped };
    }

    case 'SET_SKETCH_MODE': {
      return initSketchGameState(
        players,
        action.mode,
        state.roundNumber + 1,
        state.scores,
        state.allowedCategories as SketchPromptCategory[] | undefined
      );
    }

    case 'RESET_SKETCH': {
      return initSketchGameState(
        players,
        state.mode,
        state.roundNumber + 1,
        state.scores,
        state.allowedCategories as SketchPromptCategory[] | undefined
      );
    }

    default:
      return state;
  }
}

function advanceAfterStep(state: SketchGameState): SketchGameState {
  const nextStep = state.currentStepIndex + 1;
  if (nextStep < state.stepSchedule.length) {
    return {
      ...state,
      phase: 'STEP_ACTIVE',
      currentStepIndex: nextStep,
      stepSubmitted: {}
    };
  }

  if (hasFinalePhase(state.mode)) {
    return enterFinaleBluffForChain(state, 0);
  }

  return {
    ...state,
    phase: 'CHAIN_REVEAL',
    activeChainIndex: 0
  };
}

export function getPlayerStandings(
  state: SketchGameState,
  players: Player[]
): { player: Player; score: number }[] {
  return state.playerOrder
    .map((id) => {
      const player = players.find((p) => p.id === id);
      if (!player) return null;
      return { player, score: state.scores[id] || 0 };
    })
    .filter((entry): entry is { player: Player; score: number } => entry !== null)
    .sort((a, b) => b.score - a.score);
}
