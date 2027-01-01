import {
  PillKind,
  PoisonPillAction,
  PoisonPillGameState,
  PoisonPillPlayerState
} from '../../types/poisonPill';
import { Player } from '../../types/network';

export function getPlayablePoisonPillPlayers(players: Player[]): Player[] {
  return players.filter(
    (p) => p.role !== 'spectator_tv' && (p.role === 'player' || p.isBot) && (p.connected || p.isBot)
  );
}

export function getAlivePlayerIds(state: PoisonPillGameState): string[] {
  return state.playerOrder.filter((id) => !state.playerStates[id]?.eliminated);
}

export function getTotalChipsOnTable(state: PoisonPillGameState): number {
  return Object.values(state.playerStates).reduce((sum, ps) => sum + ps.stack.length, 0);
}

function getNextAlivePlayerId(state: PoisonPillGameState, afterId: string, skipPassed = false): string {
  const order = state.playerOrder;
  const start = Math.max(0, order.indexOf(afterId));
  for (let i = 1; i <= order.length; i++) {
    const id = order[(start + i) % order.length];
    const ps = state.playerStates[id];
    if (!ps || ps.eliminated) continue;
    if (skipPassed && ps.passed) continue;
    return id;
  }
  return afterId;
}

export function initPoisonPillState(players: Player[]): PoisonPillGameState {
  const active = getPlayablePoisonPillPlayers(players);
  const playerOrder = active.map((p) => p.id);
  const playerStates: Record<string, PoisonPillPlayerState> = {};

  for (const id of playerOrder) {
    playerStates[id] = {
      playerId: id,
      safeRemaining: 3,
      poisonRemaining: 1,
      stack: [],
      revealedCount: 0,
      wins: 0,
      eliminated: false,
      passed: false
    };
  }

  return {
    phase: 'FIRST_PLACE',
    roundNumber: 1,
    playerOrder,
    playerStates,
    activePlayerId: playerOrder[0] || '',
    highBidderId: null,
    currentBid: 0,
    safeFlipped: 0,
    lastFlipped: null,
    roundOutcome: null,
    winnerId: null
  };
}

function resetStacksForRound(state: PoisonPillGameState): Record<string, PoisonPillPlayerState> {
  const next: Record<string, PoisonPillPlayerState> = {};
  for (const [id, ps] of Object.entries(state.playerStates)) {
    next[id] = {
      ...ps,
      stack: [],
      revealedCount: 0,
      passed: false
    };
  }
  return next;
}

export function reducePoisonPillAction(
  current: PoisonPillGameState,
  action: PoisonPillAction,
  players: Player[]
): PoisonPillGameState {
  switch (action.type) {
    case 'PLACE_CHIP': {
      const ps = current.playerStates[action.playerId];
      if (!ps || ps.eliminated) return current;
      const inHand = action.kind === 'safe' ? ps.safeRemaining - ps.stack.filter(c => c === 'safe').length : ps.poisonRemaining - ps.stack.filter(c => c === 'poison').length;
      if (inHand <= 0) return current;

      if (current.phase === 'FIRST_PLACE') {
        if (ps.stack.length > 0) return current;
        const updatedPs: PoisonPillPlayerState = { ...ps, stack: [action.kind] };
        const nextStates = { ...current.playerStates, [action.playerId]: updatedPs };
        const alive = getAlivePlayerIds(current);
        const allPlaced = alive.every((id) => nextStates[id].stack.length >= 1);
        return {
          ...current,
          playerStates: nextStates,
          phase: allPlaced ? 'ACTION' : 'FIRST_PLACE'
        };
      }

      if (current.phase === 'ACTION') {
        if (action.playerId !== current.activePlayerId) return current;
        const updatedPs: PoisonPillPlayerState = { ...ps, stack: [...ps.stack, action.kind] };
        const nextStates = { ...current.playerStates, [action.playerId]: updatedPs };
        const nextPlayerId = getNextAlivePlayerId({ ...current, playerStates: nextStates }, action.playerId, false);
        return {
          ...current,
          playerStates: nextStates,
          activePlayerId: nextPlayerId
        };
      }

      return current;
    }

    case 'BID': {
      if (current.phase !== 'ACTION' && current.phase !== 'BIDDING') return current;
      if (action.playerId !== current.activePlayerId) return current;
      const ps = current.playerStates[action.playerId];
      if (!ps || ps.eliminated || ps.passed) return current;

      const totalOnTable = getTotalChipsOnTable(current);
      if (action.amount <= current.currentBid || action.amount > totalOnTable) return current;

      // If bid equals total chips on table, jump immediately to FLIPPING!
      if (action.amount === totalOnTable) {
        return {
          ...current,
          phase: 'FLIPPING',
          currentBid: action.amount,
          highBidderId: action.playerId,
          activePlayerId: action.playerId,
          safeFlipped: 0,
          lastFlipped: null
        };
      }

      const nextActive = getNextAlivePlayerId(current, action.playerId, true);
      if (nextActive === action.playerId) {
        return {
          ...current,
          phase: 'FLIPPING',
          currentBid: action.amount,
          highBidderId: action.playerId,
          activePlayerId: action.playerId,
          safeFlipped: 0,
          lastFlipped: null
        };
      }

      return {
        ...current,
        phase: 'BIDDING',
        currentBid: action.amount,
        highBidderId: action.playerId,
        activePlayerId: nextActive
      };
    }

    case 'PASS_BID': {
      if (current.phase !== 'BIDDING') return current;
      if (action.playerId !== current.activePlayerId) return current;
      const ps = current.playerStates[action.playerId];
      if (!ps || ps.eliminated || ps.passed) return current;

      const nextStates = {
        ...current.playerStates,
        [action.playerId]: { ...ps, passed: true }
      };
      const remainingBidders = getAlivePlayerIds({ ...current, playerStates: nextStates }).filter(
        (id) => !nextStates[id].passed
      );

      if (remainingBidders.length <= 1) {
        const challengerId = current.highBidderId || remainingBidders[0] || action.playerId;
        return {
          ...current,
          playerStates: nextStates,
          phase: 'FLIPPING',
          highBidderId: challengerId,
          activePlayerId: challengerId,
          safeFlipped: 0,
          lastFlipped: null
        };
      }

      const nextActive = getNextAlivePlayerId({ ...current, playerStates: nextStates }, action.playerId, true);
      return {
        ...current,
        playerStates: nextStates,
        activePlayerId: nextActive
      };
    }

    case 'FLIP_STACK': {
      if (current.phase !== 'FLIPPING') return current;
      const challengerId = current.highBidderId;
      if (!challengerId || action.challengerId !== challengerId) return current;

      const ownPs = current.playerStates[challengerId];
      if (!ownPs) return current;

      // Must flip own entire stack before picking any opponent stack!
      const ownUnrevealed = ownPs.stack.length - ownPs.revealedCount;
      if (ownUnrevealed > 0 && action.targetOwnerId !== challengerId) {
        return current;
      }

      const targetPs = current.playerStates[action.targetOwnerId];
      if (!targetPs || targetPs.eliminated) return current;
      if (targetPs.revealedCount >= targetPs.stack.length) return current;

      const chipIndex = targetPs.stack.length - 1 - targetPs.revealedCount;
      const flippedKind: PillKind = targetPs.stack[chipIndex];
      const nextTargetPs: PoisonPillPlayerState = {
        ...targetPs,
        revealedCount: targetPs.revealedCount + 1
      };
      const nextStates = {
        ...current.playerStates,
        [action.targetOwnerId]: nextTargetPs
      };

      if (flippedKind === 'poison') {
        // BUST! Challenger loses 1 random remaining chip
        const cPs = nextStates[challengerId];
        const total = cPs.safeRemaining + cPs.poisonRemaining;
        const pickSafe = Math.random() * total < cPs.safeRemaining;
        const lostChipKind: PillKind = pickSafe && cPs.safeRemaining > 0 ? 'safe' : 'poison';
        const nextSafe = lostChipKind === 'safe' ? Math.max(0, cPs.safeRemaining - 1) : cPs.safeRemaining;
        const nextPoison = lostChipKind === 'poison' ? Math.max(0, cPs.poisonRemaining - 1) : cPs.poisonRemaining;
        const eliminated = nextSafe + nextPoison === 0;
        nextStates[challengerId] = {
          ...cPs,
          safeRemaining: nextSafe,
          poisonRemaining: nextPoison,
          eliminated
        };

        const aliveAfter = Object.values(nextStates).filter((p) => !p.eliminated);
        const winnerId = aliveAfter.length === 1 ? aliveAfter[0].playerId : null;
        return {
          ...current,
          playerStates: nextStates,
          lastFlipped: { ownerId: action.targetOwnerId, kind: flippedKind },
          roundOutcome: {
            challengerId,
            succeeded: false,
            hitOwnerId: action.targetOwnerId,
            lostChipKind
          },
          phase: winnerId ? 'GAME_OVER' : 'ROUND_END',
          winnerId
        };
      }

      // Safe flip!
      const nextSafeFlipped = current.safeFlipped + 1;
      if (nextSafeFlipped >= current.currentBid) {
        const cPs = nextStates[challengerId];
        const nextWins = cPs.wins + 1;
        nextStates[challengerId] = { ...cPs, wins: nextWins };
        const winnerId = nextWins >= 2 ? challengerId : null;
        return {
          ...current,
          playerStates: nextStates,
          safeFlipped: nextSafeFlipped,
          lastFlipped: { ownerId: action.targetOwnerId, kind: flippedKind },
          roundOutcome: { challengerId, succeeded: true },
          phase: winnerId ? 'GAME_OVER' : 'ROUND_END',
          winnerId
        };
      }

      return {
        ...current,
        playerStates: nextStates,
        safeFlipped: nextSafeFlipped,
        lastFlipped: { ownerId: action.targetOwnerId, kind: flippedKind }
      };
    }

    case 'NEXT_ROUND': {
      if (current.phase !== 'ROUND_END') return current;
      const nextStates = resetStacksForRound(current);
      const prevStart = current.roundOutcome?.challengerId || current.activePlayerId;
      const nextStart = nextStates[prevStart] && !nextStates[prevStart].eliminated
        ? prevStart
        : getNextAlivePlayerId({ ...current, playerStates: nextStates }, prevStart, false);

      return {
        ...current,
        phase: 'FIRST_PLACE',
        roundNumber: current.roundNumber + 1,
        playerStates: nextStates,
        activePlayerId: nextStart,
        highBidderId: null,
        currentBid: 0,
        safeFlipped: 0,
        lastFlipped: null,
        roundOutcome: null
      };
    }

    case 'RESET_POISON_PILL': {
      return initPoisonPillState(players);
    }

    default:
      return current;
  }
}

/**
 * Pure probabilistic bluffing bot for Poison Pill (0 API cost).
 */
export function pickPoisonPillBotAction(
  state: PoisonPillGameState,
  botId: string,
  personality: 'balanced' | 'aggressive' | 'conservative' | 'chaos' = 'balanced'
): PoisonPillAction | null {
  const ps = state.playerStates[botId];
  if (!ps || ps.eliminated) return null;

  const safeInHand = ps.safeRemaining - ps.stack.filter((c) => c === 'safe').length;
  const poisonInHand = ps.poisonRemaining - ps.stack.filter((c) => c === 'poison').length;
  const poisonChance =
    personality === 'aggressive' ? 0.38 :
    personality === 'conservative' ? 0.14 :
    personality === 'chaos' ? 0.5 :
    0.26;
  const riskCap =
    personality === 'aggressive' ? 0.72 :
    personality === 'conservative' ? 0.38 :
    personality === 'chaos' ? 0.85 :
    0.55;

  if (state.phase === 'FIRST_PLACE') {
    if (ps.stack.length > 0) return null;
    const choosePoison = poisonInHand > 0 && (safeInHand === 0 || Math.random() < poisonChance);
    return { type: 'PLACE_CHIP', playerId: botId, kind: choosePoison ? 'poison' : 'safe' };
  }

  if (state.phase === 'ACTION' && state.activePlayerId === botId) {
    const totalOnTable = getTotalChipsOnTable(state);
    const hasPoisonOnOwnStack = ps.stack.includes('poison');
    const canPlace = safeInHand + poisonInHand > 0;
    if (canPlace && (hasPoisonOnOwnStack || totalOnTable < 3 || Math.random() < 0.5)) {
      const choosePoison = poisonInHand > 0 && (safeInHand === 0 || Math.random() < poisonChance * 0.9);
      return { type: 'PLACE_CHIP', playerId: botId, kind: choosePoison ? 'poison' : 'safe' };
    }
    return { type: 'BID', playerId: botId, amount: Math.max(1, Math.min(totalOnTable, 1)) };
  }

  if (state.phase === 'BIDDING' && state.activePlayerId === botId) {
    const totalOnTable = getTotalChipsOnTable(state);
    const hasPoisonOnOwnStack = ps.stack.includes('poison');
    const nextBid = currentBidSafe(state.currentBid, totalOnTable);
    if (!hasPoisonOnOwnStack && nextBid !== null && nextBid <= Math.ceil(totalOnTable * riskCap) && Math.random() < 0.58) {
      return { type: 'BID', playerId: botId, amount: nextBid };
    }
    return { type: 'PASS_BID', playerId: botId };
  }

  if (state.phase === 'FLIPPING' && state.highBidderId === botId) {
    if (ps.revealedCount < ps.stack.length) {
      return { type: 'FLIP_STACK', challengerId: botId, targetOwnerId: botId };
    }
    const candidates = state.playerOrder.filter((id) => {
      const p = state.playerStates[id];
      return p && !p.eliminated && p.revealedCount < p.stack.length;
    });
    if (candidates.length === 0) return null;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    return { type: 'FLIP_STACK', challengerId: botId, targetOwnerId: pick };
  }

  return null;
}

function currentBidSafe(currentBid: number, totalOnTable: number): number | null {
  return currentBid + 1 <= totalOnTable ? currentBid + 1 : null;
}
