import { describe, expect, it } from 'vitest';
import { Player } from '../../types/network';
import {
  AllGameStates,
  remapPlayerIdInAllGames,
  resolveReturningSeat,
  upsertResumedPlayer
} from '../reconnectLogic';
import { shouldChaosBotActNow } from '../handoffLogic';
import { initSpectrumGameState } from '../../games/spectrum/spectrumLogic';
import { initCipherGameState } from '../../games/cipher/cipherLogic';
import { initSketchGameState, applySketchAction } from '../../games/sketch/sketchLogic';
import { initBiddingWarState } from '../../games/biddingWar/biddingWarLogic';
import { initCancelOutState } from '../../games/cancelOut/cancelOutLogic';
import { initPoisonPillState } from '../../games/poisonPill/poisonPillLogic';

const makeHuman = (overrides: Partial<Player> = {}): Player => ({
  id: 'peer-1',
  clientId: 'cid-alice',
  name: 'Alice',
  avatar: '🦊',
  color: '#3f7e7d',
  role: 'player',
  team: 'white',
  isHost: false,
  connected: true,
  ready: true,
  ...overrides
});

describe('reconnectLogic: seat resolution & resumption', () => {
  it('resumes an existing seat in place by clientId on refresh/app-switch/handoff without duplicating', () => {
    const existing: Player[] = [
      makeHuman({ id: 'host-1', clientId: 'cid-host', name: 'TV', role: 'spectator_tv', isHost: true }),
      makeHuman({ id: 'peer-old-alice', clientId: 'cid-alice', name: 'Alice', team: 'black', ready: true, connected: false }),
      {
        id: 'bot-1',
        name: 'Gemini',
        avatar: '🤖',
        color: '#2b5b6c',
        role: 'player',
        isHost: false,
        connected: true,
        isBot: true,
        botType: 'gemini',
        ownerId: 'peer-old-alice'
      }
    ];

    // Alice reloads with a brand-new PeerJS id and default ready=false / generic name
    const incoming = makeHuman({
      id: 'peer-new-alice',
      clientId: 'cid-alice',
      name: 'Player',
      team: 'white',
      ready: false
    });

    const result = upsertResumedPlayer(existing, incoming);
    expect(result.matchKind).toBe('client_id');
    expect(result.remappedFromId).toBe('peer-old-alice');
    expect(result.players).toHaveLength(3);

    const resumed = result.players.find((p) => p.id === 'peer-new-alice');
    expect(resumed).toBeDefined();
    expect(resumed?.connected).toBe(true);
    expect(resumed?.name).toBe('Alice'); // preserved custom name over generic 'Player'
    expect(resumed?.team).toBe('black'); // preserved team
    expect(resumed?.ready).toBe(true);   // preserved ready state

    // Bot ownerId also remapped cleanly
    const bot = result.players.find((p) => p.id === 'bot-1');
    expect(bot?.ownerId).toBe('peer-new-alice');
  });

  it('recovers a DuckDuckGo/incognito reload via unique offline name+avatar fallback when clientId resets', () => {
    const existing: Player[] = [
      makeHuman({ id: 'peer-old-ddg', clientId: 'cid-old', name: 'Glen', avatar: '🦉', connected: false }),
      makeHuman({ id: 'peer-bob', clientId: 'cid-bob', name: 'Bob', avatar: '🐯', connected: true })
    ];

    const incoming = makeHuman({
      id: 'peer-new-ddg',
      clientId: 'cid-wiped-fresh',
      name: 'Glen',
      avatar: '🦉'
    });

    const res = resolveReturningSeat(existing, incoming);
    expect(res.matchKind).toBe('offline_profile');
    expect(res.matchedPlayer?.id).toBe('peer-old-ddg');
  });

  it('does NOT hijack an online player or ambiguous generic "Player" via fallback', () => {
    const existing: Player[] = [
      makeHuman({ id: 'peer-generic', clientId: 'cid-a', name: 'Player', avatar: '🧠', connected: false }),
      makeHuman({ id: 'peer-online', clientId: 'cid-b', name: 'Glen', avatar: '🦉', connected: true })
    ];

    const genericIncoming = makeHuman({
      id: 'peer-2',
      clientId: 'cid-different',
      name: 'Player',
      avatar: '🧠'
    });
    expect(resolveReturningSeat(existing, genericIncoming).matchKind).toBe('new');

    const onlineSameName = makeHuman({
      id: 'peer-3',
      clientId: 'cid-different-2',
      name: 'Glen',
      avatar: '🦉'
    });
    expect(resolveReturningSeat(existing, onlineSameName).matchKind).toBe('new');
  });

  it('accepts live profile updates (name, team, role, ready) when peer_id matches', () => {
    const existing: Player[] = [makeHuman({ id: 'peer-1', name: 'Alice', team: 'white', ready: false })];
    const updated = upsertResumedPlayer(
      existing,
      makeHuman({ id: 'peer-1', name: 'Alicia', team: 'black', ready: true })
    );
    expect(updated.matchKind).toBe('peer_id');
    expect(updated.remappedFromId).toBeUndefined();
    expect(updated.players[0].name).toBe('Alicia');
    expect(updated.players[0].team).toBe('black');
    expect(updated.players[0].ready).toBe(true);
  });
});

describe('reconnectLogic: remapPlayerIdInAllGames across all 6 games', () => {
  it('rewrites oldId -> newId across Spectrum, Cipher, Sketch, Bidding War, Cancel-Out, and Poison Pill', () => {
    const oldId = 'peer-alice-old';
    const newId = 'peer-alice-new';
    const p1 = makeHuman({ id: oldId, name: 'Alice', team: 'white' });
    const p2 = makeHuman({ id: 'peer-bob', clientId: 'cid-bob', name: 'Bob', team: 'black' });
    const p3 = makeHuman({ id: 'peer-carol', clientId: 'cid-carol', name: 'Carol', team: 'white' });
    const p4 = makeHuman({ id: 'peer-dave', clientId: 'cid-dave', name: 'Dave', team: 'black' });
    const roster = [p1, p2, p3, p4];

    const spectrum = initSpectrumGameState(roster);
    spectrum.currentClueGiverId = oldId;
    spectrum.guesses[oldId] = { playerId: oldId, guess: 42, lockedIn: true };
    spectrum.scores[oldId] = 150;

    const cipher = initCipherGameState(roster);
    if (cipher.currentTurn) cipher.currentTurn.encryptorId = oldId;
    cipher.whiteTeam.lastEncryptorId = oldId;

    let sketch = initSketchGameState([p1, p2, p3], 'doodle_lie');
    const c0 = sketch.chains[0];
    sketch = applySketchAction(
      sketch,
      { type: 'SUBMIT_DRAWING', chainId: c0.id, playerId: oldId, strokes: [{ color: '#1f2022', width: 0.01, pts: [[0.1, 0.1], [0.5, 0.5]] }] },
      [p1, p2, p3]
    );
    sketch.scores[oldId] = 500;

    const biddingWar = initBiddingWarState([p1, p2], {});
    const cancelOut = initCancelOutState([p1, p2, p3]);
    cancelOut.submittedHints[oldId] = 'SPARK';
    const poisonPill = initPoisonPillState([p1, p2, p3]);

    const states: AllGameStates = {
      spectrum,
      cipher,
      sketch,
      biddingWar,
      cancelOut,
      poisonPill
    };

    const remapped = remapPlayerIdInAllGames(oldId, newId, states);

    // Spectrum
    expect(remapped.spectrum?.currentClueGiverId).toBe(newId);
    expect(remapped.spectrum?.guesses[newId]?.playerId).toBe(newId);
    expect(remapped.spectrum?.guesses[oldId]).toBeUndefined();
    expect(remapped.spectrum?.scores[newId]).toBe(150);

    // Cipher
    expect(remapped.cipher?.currentTurn?.encryptorId).toBe(newId);
    expect(remapped.cipher?.whiteTeam.lastEncryptorId).toBe(newId);

    // Sketch
    expect(remapped.sketch?.playerOrder).toContain(newId);
    expect(remapped.sketch?.playerOrder).not.toContain(oldId);
    expect(remapped.sketch?.scores[newId]).toBe(500);
    expect(remapped.sketch?.chains[0].entries.some((e) => e.authorId === newId)).toBe(true);
    expect(remapped.sketch?.chains[0].entries.some((e) => e.authorId === oldId)).toBe(false);

    // Bidding War
    expect(remapped.biddingWar?.playerOrder).toContain(newId);
    expect(remapped.biddingWar?.playerOrder).not.toContain(oldId);
    expect(remapped.biddingWar?.stacks[newId]).toBeDefined();
    expect(remapped.biddingWar?.stacks[oldId]).toBeUndefined();
    expect(remapped.biddingWar?.currentCards[newId]).toBeDefined();

    // Cancel-Out
    expect(remapped.cancelOut?.playerOrder).toContain(newId);
    expect(remapped.cancelOut?.playerOrder).not.toContain(oldId);
    expect(remapped.cancelOut?.submittedHints[newId]).toBe('SPARK');
    expect(remapped.cancelOut?.submittedHints[oldId]).toBeUndefined();

    // Poison Pill
    expect(remapped.poisonPill?.playerOrder).toContain(newId);
    expect(remapped.poisonPill?.playerOrder).not.toContain(oldId);
    expect(remapped.poisonPill?.playerStates[newId]?.playerId).toBe(newId);
    expect(remapped.poisonPill?.playerStates[oldId]).toBeUndefined();
  });
});

describe('handoffLogic: last-minute Chaos bot gating', () => {
  it('holds Chaos bots back while connected humans are still pending', () => {
    expect(shouldChaosBotActNow({ botType: 'chaos' }, ['human-1'])).toBe(false);
    expect(shouldChaosBotActNow({ botType: undefined }, ['human-1'])).toBe(false);
  });

  it('releases Chaos bots as soon as no connected humans are pending', () => {
    expect(shouldChaosBotActNow({ botType: 'chaos' }, [])).toBe(true);
  });

  it('allows non-chaos bots (gemini, local, strategy) to act on normal cadence', () => {
    expect(shouldChaosBotActNow({ botType: 'gemini' }, ['human-1'])).toBe(true);
    expect(shouldChaosBotActNow({ botType: 'local' }, ['human-1'])).toBe(true);
    expect(shouldChaosBotActNow({ botType: 'strategy' }, ['human-1'])).toBe(true);
  });
});
