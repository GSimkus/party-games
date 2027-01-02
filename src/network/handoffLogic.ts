import { Player } from '../types/network';

/**
 * Deterministically picks the next surviving human host.
 * Prefers connected human players (`role === 'player'`), falling back to
 * any connected non-bot spectator/TV display if no humans remain.
 */
export function pickNextHostId(
  players: Player[],
  departingHostId: string,
  preferredHostId?: string
): string | null {
  const candidates = players.filter(
    (p) => !p.isBot && p.connected && p.id !== departingHostId
  );
  if (candidates.length === 0) return null;

  if (preferredHostId) {
    const preferred = candidates.find((p) => p.id === preferredHostId);
    if (preferred) return preferred.id;
  }

  const humanControllers = candidates.filter((p) => p.role === 'player');
  if (humanControllers.length > 0) {
    // Deterministic order so every surviving client elects the exact same peer
    humanControllers.sort((a, b) => a.id.localeCompare(b.id));
    return humanControllers[0].id;
  }

  candidates.sort((a, b) => a.id.localeCompare(b.id));
  return candidates[0].id;
}

/**
 * Downgrades any Gemini bots owned by a departed device to `chaos`
 * (Guess Goblin) so orphaned bots never stall the game or leak keys.
 */
export function downgradeOrphanedBots(
  players: Player[],
  departedOwnerId: string
): Player[] {
  return players.map((p) => {
    if (p.isBot && p.botType === 'gemini' && p.ownerId === departedOwnerId) {
      return {
        ...p,
        botType: 'chaos',
        botModel: undefined,
        botCreativeModel: undefined,
        botThinkingLevel: undefined,
        name: p.name.includes('(Fallback)') ? p.name : `${p.name} (Fallback)`
      };
    }
    return p;
  });
}

/**
 * True if the local device is the host, OR if the host is a TV Display
 * and this device is the first connected human controller.
 */
export function getCanControlLobby(
  players: Player[],
  localPlayer: Player | null,
  isHost: boolean
): boolean {
  if (isHost) return true;
  if (!localPlayer) return false;
  const hostIsTv = players.some((p) => p.isHost && p.role === 'spectator_tv');
  if (!hostIsTv) return false;
  const firstController = players.find(
    (p) => !p.isBot && p.role === 'player' && p.connected
  );
  return !!firstController && firstController.id === localPlayer.id;
}

/**
 * Chaos bots should act as a last-minute fill rather than firing proactively
 * while connected humans are still working on a simultaneous phase.
 *
 * Returns true if the bot is allowed to act now:
 * - Non-chaos bots (Gemini, Local AI, Strategy) always act on their normal cadence.
 * - Chaos bots wait until all connected humans required for this step have submitted
 *   (or act normally when no connected humans are pending, e.g. all-bot rooms or solo turns).
 */
export function shouldChaosBotActNow(
  bot: Pick<Player, 'botType'>,
  pendingConnectedHumanIds: string[]
): boolean {
  if ((bot.botType || 'chaos') !== 'chaos') return true;
  return pendingConnectedHumanIds.length === 0;
}
