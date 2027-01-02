import { APP_PROTOCOL } from '../config/brand';
import { Player } from '../types/network';
import { SpectrumGameState } from '../types/spectrum';
import { CipherGameState, RoundTurn, TeamCipherState } from '../types/cipher';
import { SketchGameState } from '../types/sketch';
import { BiddingWarGameState, BiddingWarRoundSummary } from '../types/biddingWar';
import { CancelOutGameState } from '../types/cancelOut';
import { PoisonPillGameState } from '../types/poisonPill';

const DEFAULT_GENERIC_NAMES = new Set(['player', 'host', 'spectator display', 'spectator tv', '']);

let memoryClientId: string | null = null;

function generateClientId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `cid-${crypto.randomUUID()}`;
    }
  } catch {
    // Fall through to random string
  }
  return `cid-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Returns a stable per-device clientId for seat resumption across refreshes,
 * app-switches, and host handoffs. Gracefully degrades to sessionStorage or
 * in-memory storage if strict privacy browsers block localStorage.
 *
 * NOTE: Never export clientId in anonymized HumanTraceRecord datasets.
 */
export function getOrCreateClientId(): string {
  const key = APP_PROTOCOL.storageKeys.clientId;
  try {
    const stored = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    if (stored && stored.trim()) {
      memoryClientId = stored.trim();
      return memoryClientId;
    }
  } catch {
    // Ignore storage access restrictions (e.g. strict privacy modes)
  }

  try {
    const sessionStored = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(key) : null;
    if (sessionStored && sessionStored.trim()) {
      memoryClientId = sessionStored.trim();
      return memoryClientId;
    }
  } catch {
    // Ignore sessionStorage restrictions
  }

  if (memoryClientId) return memoryClientId;

  const fresh = generateClientId();
  memoryClientId = fresh;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, fresh);
  } catch {
    // Ignore
  }
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(key, fresh);
  } catch {
    // Ignore
  }
  return fresh;
}

export type SeatMatchKind = 'peer_id' | 'client_id' | 'offline_profile' | 'new';

export interface SeatResolution {
  matchedPlayer: Player | null;
  matchKind: SeatMatchKind;
}

function normalizeName(name?: string): string {
  return (name || '').trim().toLowerCase();
}

/**
 * Matches an incoming JOIN_REQUEST against the current room roster:
 * 1. Exact PeerJS id (live profile update or duplicate join packet)
 * 2. Persistent clientId (reload, app-switch, DuckDuckGo drop, or host handoff)
 * 3. Unique offline human seat with identical non-default name + avatar
 *    (fallback when privacy browser clears localStorage across reloads)
 */
export function resolveReturningSeat(
  players: Player[],
  incoming: Player
): SeatResolution {
  const byPeerId = players.find((p) => !p.isBot && p.id === incoming.id);
  if (byPeerId) {
    return { matchedPlayer: byPeerId, matchKind: 'peer_id' };
  }

  const incomingClientId = incoming.clientId?.trim();
  if (incomingClientId) {
    const byClientId = players.find(
      (p) => !p.isBot && p.clientId && p.clientId === incomingClientId
    );
    if (byClientId) {
      return { matchedPlayer: byClientId, matchKind: 'client_id' };
    }
  }

  const normName = normalizeName(incoming.name);
  if (!DEFAULT_GENERIC_NAMES.has(normName)) {
    const offlineMatches = players.filter(
      (p) =>
        !p.isBot &&
        !p.connected &&
        normalizeName(p.name) === normName &&
        p.avatar === incoming.avatar
    );
    if (offlineMatches.length === 1) {
      return { matchedPlayer: offlineMatches[0], matchKind: 'offline_profile' };
    }
  }

  return { matchedPlayer: null, matchKind: 'new' };
}

export interface UpsertSeatResult {
  players: Player[];
  remappedFromId?: string;
  matchKind: SeatMatchKind;
}

/**
 * Resumes an existing seat in place (preventing duplicates) or appends a new player.
 * Also rewrites bot `ownerId`s when a player's PeerJS ID changes.
 */
export function upsertResumedPlayer(
  currentPlayers: Player[],
  incoming: Player
): UpsertSeatResult {
  const { matchedPlayer, matchKind } = resolveReturningSeat(currentPlayers, incoming);

  if (!matchedPlayer) {
    const added: Player = {
      ...incoming,
      role: incoming.role || 'player',
      connected: true,
      isHost: false
    };
    return {
      players: [...currentPlayers, added],
      matchKind: 'new'
    };
  }

  if (matchKind === 'peer_id') {
    const updated = currentPlayers.map((p) =>
      p.id === matchedPlayer.id
        ? {
            ...p,
            ...incoming,
            clientId: incoming.clientId || p.clientId,
            role: incoming.role || p.role || 'player',
            connected: true,
            isHost: p.isHost
          }
        : p
    );
    return { players: updated, matchKind };
  }

  // Reconnect with a new PeerJS ID (`client_id` or `offline_profile`):
  // Preserve in-room state (role, team, ready, traceOptOut, isHost) and custom name.
  const oldId = matchedPlayer.id;
  const newId = incoming.id;
  const incomingNorm = normalizeName(incoming.name);
  const existingNorm = normalizeName(matchedPlayer.name);
  const preservedName =
    DEFAULT_GENERIC_NAMES.has(incomingNorm) && !DEFAULT_GENERIC_NAMES.has(existingNorm)
      ? matchedPlayer.name
      : incoming.name || matchedPlayer.name;

  const updated = currentPlayers.map((p) => {
    if (p.id === oldId) {
      return {
        ...p,
        id: newId,
        clientId: incoming.clientId || p.clientId,
        name: preservedName,
        avatar: incoming.avatar || p.avatar,
        color: incoming.color || p.color,
        role: p.role || incoming.role || 'player',
        team: p.team ?? incoming.team,
        ready: p.ready ?? incoming.ready,
        traceConsent: incoming.traceConsent ?? p.traceConsent,
        traceOptOut: p.traceOptOut ?? incoming.traceOptOut,
        connected: true,
        isHost: p.isHost
      };
    }
    if (p.isBot && p.ownerId === oldId) {
      return { ...p, ownerId: newId };
    }
    return p;
  });

  return {
    players: updated,
    remappedFromId: oldId !== newId ? oldId : undefined,
    matchKind
  };
}

function swapId(value: string, oldId: string, newId: string): string {
  return value === oldId ? newId : value;
}

function swapOptionalId(value: string | undefined, oldId: string, newId: string): string | undefined {
  if (value === undefined) return undefined;
  return value === oldId ? newId : value;
}

function swapNullableId(value: string | null, oldId: string, newId: string): string | null {
  if (value === null) return null;
  return value === oldId ? newId : value;
}

function remapRecordKeys<T>(
  record: Record<string, T>,
  oldId: string,
  newId: string,
  mapValue?: (val: T) => T
): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [k, v] of Object.entries(record)) {
    const nextKey = k === oldId ? newId : k;
    out[nextKey] = mapValue ? mapValue(v) : v;
  }
  return out;
}

function remapOptionalRecordKeys<T>(
  record: Record<string, T> | undefined,
  oldId: string,
  newId: string,
  mapValue?: (val: T) => T
): Record<string, T> | undefined {
  if (!record) return record;
  return remapRecordKeys(record, oldId, newId, mapValue);
}

export function remapSpectrumPlayerId(
  state: SpectrumGameState | null,
  oldId: string,
  newId: string
): SpectrumGameState | null {
  if (!state || oldId === newId) return state;
  return {
    ...state,
    currentClueGiverId: swapId(state.currentClueGiverId, oldId, newId),
    guesses: remapRecordKeys(state.guesses, oldId, newId, (g) => ({
      ...g,
      playerId: swapId(g.playerId, oldId, newId)
    })),
    scores: remapRecordKeys(state.scores, oldId, newId),
    roundHistory: state.roundHistory.map((r) => ({
      ...r,
      clueGiverId: swapId(r.clueGiverId, oldId, newId),
      guesses: remapRecordKeys(r.guesses, oldId, newId),
      reasonings: remapOptionalRecordKeys(r.reasonings, oldId, newId),
      guesserProximityPoints: remapRecordKeys(r.guesserProximityPoints, oldId, newId),
      guesserPoints: remapRecordKeys(r.guesserPoints, oldId, newId)
    }))
  };
}

function remapCipherTurn(turn: RoundTurn, oldId: string, newId: string): RoundTurn {
  return {
    ...turn,
    encryptorId: swapId(turn.encryptorId, oldId, newId),
    decryptGuesserId: swapOptionalId(turn.decryptGuesserId, oldId, newId),
    interceptGuesserId: swapOptionalId(turn.interceptGuesserId, oldId, newId),
    interceptVotes: remapOptionalRecordKeys(turn.interceptVotes, oldId, newId),
    decryptVotes: remapOptionalRecordKeys(turn.decryptVotes, oldId, newId),
    interceptTiedVotes: remapOptionalRecordKeys(turn.interceptTiedVotes, oldId, newId),
    decryptTiedVotes: remapOptionalRecordKeys(turn.decryptTiedVotes, oldId, newId)
  };
}

function remapTeamCipher(team: TeamCipherState, oldId: string, newId: string): TeamCipherState {
  return {
    ...team,
    lastEncryptorId: swapOptionalId(team.lastEncryptorId, oldId, newId),
    lastDecryptGuesserId: swapOptionalId(team.lastDecryptGuesserId, oldId, newId),
    lastInterceptGuesserId: swapOptionalId(team.lastInterceptGuesserId, oldId, newId)
  };
}

export function remapCipherPlayerId(
  state: CipherGameState | null,
  oldId: string,
  newId: string
): CipherGameState | null {
  if (!state || oldId === newId) return state;
  return {
    ...state,
    whiteTeam: remapTeamCipher(state.whiteTeam, oldId, newId),
    blackTeam: remapTeamCipher(state.blackTeam, oldId, newId),
    currentTurn: state.currentTurn ? remapCipherTurn(state.currentTurn, oldId, newId) : null,
    parallelTurns: state.parallelTurns
      ? {
          white: remapCipherTurn(state.parallelTurns.white, oldId, newId),
          black: remapCipherTurn(state.parallelTurns.black, oldId, newId)
        }
      : undefined,
    lastRevealTurns: state.lastRevealTurns?.map((t) => remapCipherTurn(t, oldId, newId)),
    history: state.history.map((t) => remapCipherTurn(t, oldId, newId))
  };
}

export function remapSketchPlayerId(
  state: SketchGameState | null,
  oldId: string,
  newId: string
): SketchGameState | null {
  if (!state || oldId === newId) return state;
  return {
    ...state,
    playerOrder: state.playerOrder.map((id) => swapId(id, oldId, newId)),
    scores: remapRecordKeys(state.scores, oldId, newId),
    lastFinalePoints: remapRecordKeys(state.lastFinalePoints, oldId, newId),
    chains: state.chains.map((chain) => ({
      ...chain,
      entries: chain.entries.map((entry) => ({
        ...entry,
        authorId: swapId(entry.authorId, oldId, newId)
      })),
      bluffs: remapRecordKeys(chain.bluffs, oldId, newId),
      voteOptions: chain.voteOptions.map((opt) => ({
        ...opt,
        id: opt.isTruth || opt.isDecoy ? opt.id : swapId(opt.id, oldId, newId),
        authorId: swapOptionalId(opt.authorId, oldId, newId),
        mergedAuthorIds: opt.mergedAuthorIds?.map((id) => swapId(id, oldId, newId))
      })),
      votes: remapRecordKeys(chain.votes, oldId, newId, (chosenOptId) =>
        swapId(chosenOptId, oldId, newId)
      )
    }))
  };
}

function remapBiddingWarSummary(
  summary: BiddingWarRoundSummary,
  oldId: string,
  newId: string
): BiddingWarRoundSummary {
  return {
    ...summary,
    cards: remapRecordKeys(summary.cards, oldId, newId),
    bids: remapRecordKeys(summary.bids, oldId, newId),
    winnerId: swapNullableId(summary.winnerId, oldId, newId),
    warCards: remapOptionalRecordKeys(summary.warCards, oldId, newId),
    warCallerId: swapOptionalId(summary.warCallerId, oldId, newId)
  };
}

export function remapBiddingWarPlayerId(
  state: BiddingWarGameState | null,
  oldId: string,
  newId: string
): BiddingWarGameState | null {
  if (!state || oldId === newId) return state;
  return {
    ...state,
    playerOrder: [
      swapId(state.playerOrder[0], oldId, newId),
      swapId(state.playerOrder[1], oldId, newId)
    ],
    firstBidderId: swapId(state.firstBidderId, oldId, newId),
    activePlayerId: swapId(state.activePlayerId, oldId, newId),
    stacks: remapRecordKeys(state.stacks, oldId, newId),
    wonPiles: remapRecordKeys(state.wonPiles, oldId, newId),
    currentCards: remapRecordKeys(state.currentCards, oldId, newId),
    exactBonusWinnerId: swapNullableId(state.exactBonusWinnerId, oldId, newId),
    lastRoundWinnerId: swapNullableId(state.lastRoundWinnerId, oldId, newId),
    warCards: remapRecordKeys(state.warCards, oldId, newId),
    warLastBidderId: swapNullableId(state.warLastBidderId, oldId, newId),
    warCallerId: swapNullableId(state.warCallerId, oldId, newId),
    warWinnerId: swapNullableId(state.warWinnerId, oldId, newId),
    warHistory: state.warHistory.map((h) => ({
      ...h,
      playerId: swapId(h.playerId, oldId, newId)
    })),
    personalities: remapRecordKeys(state.personalities, oldId, newId),
    history: state.history.map((r) => remapBiddingWarSummary(r, oldId, newId)),
    winnerId: state.winnerId === 'tie' ? 'tie' : swapNullableId(state.winnerId, oldId, newId)
  };
}

export function remapCancelOutPlayerId(
  state: CancelOutGameState | null,
  oldId: string,
  newId: string
): CancelOutGameState | null {
  if (!state || oldId === newId) return state;
  return {
    ...state,
    playerOrder: state.playerOrder.map((id) => swapId(id, oldId, newId)),
    currentGuesserId: swapId(state.currentGuesserId, oldId, newId),
    submittedHints: remapRecordKeys(state.submittedHints, oldId, newId),
    evaluatedHints: state.evaluatedHints.map((h) => ({
      ...h,
      playerId: swapId(h.playerId, oldId, newId)
    })),
    history: state.history.map((r) => ({
      ...r,
      guesserId: swapId(r.guesserId, oldId, newId),
      hints: r.hints.map((h) => ({
        ...h,
        playerId: swapId(h.playerId, oldId, newId)
      }))
    }))
  };
}

export function remapPoisonPillPlayerId(
  state: PoisonPillGameState | null,
  oldId: string,
  newId: string
): PoisonPillGameState | null {
  if (!state || oldId === newId) return state;
  return {
    ...state,
    playerOrder: state.playerOrder.map((id) => swapId(id, oldId, newId)),
    playerStates: remapRecordKeys(state.playerStates, oldId, newId, (ps) => ({
      ...ps,
      playerId: swapId(ps.playerId, oldId, newId)
    })),
    activePlayerId: swapId(state.activePlayerId, oldId, newId),
    highBidderId: swapNullableId(state.highBidderId, oldId, newId),
    lastFlipped: state.lastFlipped
      ? {
          ...state.lastFlipped,
          ownerId: swapId(state.lastFlipped.ownerId, oldId, newId)
        }
      : null,
    roundOutcome: state.roundOutcome
      ? {
          ...state.roundOutcome,
          challengerId: swapId(state.roundOutcome.challengerId, oldId, newId),
          hitOwnerId: swapOptionalId(state.roundOutcome.hitOwnerId, oldId, newId)
        }
      : null,
    winnerId: swapNullableId(state.winnerId, oldId, newId)
  };
}

export interface AllGameStates {
  spectrum: SpectrumGameState | null;
  cipher: CipherGameState | null;
  sketch: SketchGameState | null;
  biddingWar: BiddingWarGameState | null;
  cancelOut: CancelOutGameState | null;
  poisonPill: PoisonPillGameState | null;
}

export function remapPlayerIdInAllGames(
  oldId: string,
  newId: string,
  states: AllGameStates
): AllGameStates {
  if (!oldId || !newId || oldId === newId) return states;
  return {
    spectrum: remapSpectrumPlayerId(states.spectrum, oldId, newId),
    cipher: remapCipherPlayerId(states.cipher, oldId, newId),
    sketch: remapSketchPlayerId(states.sketch, oldId, newId),
    biddingWar: remapBiddingWarPlayerId(states.biddingWar, oldId, newId),
    cancelOut: remapCancelOutPlayerId(states.cancelOut, oldId, newId),
    poisonPill: remapPoisonPillPlayerId(states.poisonPill, oldId, newId)
  };
}
