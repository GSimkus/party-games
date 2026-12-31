import { CipherChatKind, CipherChatMessage, CipherGameState, TeamId } from '../../types/cipher';
import { Player } from '../../types/network';

export const CIPHER_CHAT_MAX_LENGTH = 200;
export const CIPHER_CHAT_MAX_PER_THREAD = 100;

export function makeChatThreadKey(roundNumber: number, team: TeamId, kind: CipherChatKind): string {
  return `r${roundNumber}:${team}:${kind}`;
}

export function isValidSuggestedGuess(value: unknown): value is [number, number, number] {
  if (!Array.isArray(value) || value.length !== 3) return false;
  const nums = value.map(Number);
  if (nums.some((n) => !Number.isInteger(n) || n < 1 || n > 4)) return false;
  return new Set(nums).size === 3;
}

export function sanitizeChatText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, CIPHER_CHAT_MAX_LENGTH);
}

/**
 * Pure ACL helper determining which player IDs are authorized to read/post in a Cipher team chat thread.
 * - Never includes Spectator Display (`spectator_tv`).
 * - Never includes the opposing team (until GAME_OVER reveal).
 * - For `decrypt`: strictly excludes that team's own `encryptorId` so they cannot leak hints.
 * - For `intercept`: includes that team's own `encryptorId` (they are guessing the opponent's code).
 */
export function getAllowedChatRecipients(
  state: CipherGameState,
  players: Player[],
  team: TeamId,
  kind: CipherChatKind
): string[] {
  const ownTurn = state.parallelTurns ? state.parallelTurns[team] : state.currentTurn?.team === team ? state.currentTurn : null;
  const ownEncryptorId = ownTurn?.encryptorId;

  return players
    .filter((p) => {
      if (p.role === 'spectator_tv') return false;
      if (p.isBot) return false;
      if (!p.connected) return false;
      if (p.team !== team) return false;
      if (kind === 'decrypt' && ownEncryptorId && p.id === ownEncryptorId) {
        return false;
      }
      return true;
    })
    .map((p) => p.id);
}

export function canPlayerAccessThread(
  state: CipherGameState,
  player: Player | null,
  team: TeamId,
  kind: CipherChatKind
): boolean {
  if (!player) return false;
  if (state.phase === 'GAME_OVER') return true; // All archived team chats are revealed at GAME_OVER only
  return getAllowedChatRecipients(state, [player], team, kind).includes(player.id);
}

/**
 * Builds a clean, capped chat message or returns null if invalid/empty.
 */
export function buildChatMessage(params: {
  roundNumber: number;
  team: TeamId;
  kind: CipherChatKind;
  senderId: string;
  senderName: string;
  isBot?: boolean;
  text: string;
  suggestedGuess?: unknown;
}): CipherChatMessage | null {
  const text = sanitizeChatText(params.text);
  if (!text) return null;
  const suggestedGuess = isValidSuggestedGuess(params.suggestedGuess)
    ? (params.suggestedGuess.map(Number) as [number, number, number])
    : undefined;
  return {
    id: `${params.roundNumber}-${params.team}-${params.kind}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    roundNumber: params.roundNumber,
    team: params.team,
    kind: params.kind,
    senderId: params.senderId,
    senderName: params.senderName,
    isBot: !!params.isBot,
    text,
    suggestedGuess,
    timestamp: Date.now()
  };
}

/**
 * Formats Gemini Decisions API per-clue probability maps into a concise human-readable chat rationale.
 */
export function formatDecisionsRationale(
  clues: [string, string, string],
  chosenTriple: [number, number, number],
  probsByClue: [Record<string, number>, Record<string, number>, Record<string, number>],
  labelForSlot?: (slot: number) => string
): string {
  const parts = chosenTriple.map((slot, idx) => {
    const rawProb = probsByClue[idx]?.[String(slot)];
    const pct = typeof rawProb === 'number' && isFinite(rawProb)
      ? ` (${Math.round(rawProb * 100)}%)`
      : '';
    const slotLabel = labelForSlot ? `${slot} ${labelForSlot(slot)}` : `#${slot}`;
    return `"${clues[idx]}" → ${slotLabel}${pct}`;
  });
  return `I lean [${chosenTriple.join('-')}]: ${parts.join(' · ')}`;
}
