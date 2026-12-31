import { describe, expect, it } from 'vitest';
import { Player } from '../../../types/network';
import {
  applySketchAction,
  buildVoteOptions,
  getAssignedChain,
  getExpectedBluffers,
  getPlayerIdForChain,
  getStepSchedule,
  initSketchGameState
} from '../sketchLogic';

function makePlayers(count: number): Player[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Player ${i + 1}`,
    avatar: '🧠',
    color: '#3f7e7d',
    role: 'player' as const,
    team: i % 2 === 0 ? ('white' as const) : ('black' as const),
    isHost: i === 0,
    connected: true
  }));
}

describe('sketchLogic', () => {
  it('defines expected step schedules for all three modes', () => {
    expect(getStepSchedule('pass_and_bluff')).toEqual(['draw', 'caption', 'draw']);
    expect(getStepSchedule('pass_the_picture')).toEqual(['draw', 'caption', 'draw']);
    expect(getStepSchedule('doodle_lie')).toEqual(['draw']);
  });

  it('produces collision-free derangement across steps for N=2,3,4,5', () => {
    for (const n of [2, 3, 4, 5]) {
      const state = initSketchGameState(makePlayers(n), 'pass_and_bluff');
      expect(state.chains).toHaveLength(n);
      for (let step = 0; step < state.stepSchedule.length; step++) {
        const seenChains = new Set<number>();
        const owners = state.playerOrder;
        for (let ci = 0; ci < n; ci++) {
          const assignee = getPlayerIdForChain(state, ci, step)!;
          expect(assignee).toBeTruthy();
          expect(seenChains.has(ci)).toBe(false);
          seenChains.add(ci);
          // For step >= 1, nobody should receive the same chain they had in step - 1
          if (step > 0) {
            const prevAssignee = getPlayerIdForChain(state, ci, step - 1);
            expect(assignee).not.toBe(prevAssignee);
          }
          expect(owners).toContain(assignee);
        }
      }
    }
  });

  it('runs pass_the_picture mode straight to CHAIN_REVEAL without finale bluff/vote', () => {
    const players = makePlayers(3);
    let state = initSketchGameState(players, 'pass_the_picture');
    expect(state.phase).toBe('STEP_ACTIVE');

    // Step 0: draw
    for (const p of players) {
      const chain = getAssignedChain(state, p.id)!;
      state = applySketchAction(
        state,
        { type: 'SUBMIT_DRAWING', chainId: chain.id, playerId: p.id, strokes: [] },
        players
      );
    }
    expect(state.currentStepIndex).toBe(1);
    expect(state.phase).toBe('STEP_ACTIVE');

    // Step 1: caption
    for (const p of players) {
      const chain = getAssignedChain(state, p.id)!;
      state = applySketchAction(
        state,
        { type: 'SUBMIT_CAPTION', chainId: chain.id, playerId: p.id, text: `Caption by ${p.id}` },
        players
      );
    }
    expect(state.currentStepIndex).toBe(2);

    // Step 2: draw
    for (const p of players) {
      const chain = getAssignedChain(state, p.id)!;
      state = applySketchAction(
        state,
        { type: 'SUBMIT_DRAWING', chainId: chain.id, playerId: p.id, strokes: [] },
        players
      );
    }
    expect(state.phase).toBe('CHAIN_REVEAL');
    expect(state.chains[0].entries).toHaveLength(4); // prompt + draw + caption + draw
  });

  it('runs doodle_lie mode with small-room decoy injection and scores truth/bluff/artist properly', () => {
    const players = makePlayers(3);
    let state = initSketchGameState(players, 'doodle_lie');
    expect(state.stepSchedule).toEqual(['draw']);

    // Everyone draws
    for (const p of players) {
      const chain = getAssignedChain(state, p.id)!;
      state = applySketchAction(
        state,
        { type: 'SUBMIT_DRAWING', chainId: chain.id, playerId: p.id, strokes: [] },
        players
      );
    }
    expect(state.phase).toBe('FINALE_BLUFF');

    const activeChain = state.chains[0];
    const artistId = activeChain.entries[1].authorId;
    const others = state.playerOrder.filter((id) => id !== artistId);

    // Duplicate bluff submission should be idempotent
    state = applySketchAction(
      state,
      { type: 'SUBMIT_BLUFF', chainId: activeChain.id, playerId: others[0], text: 'Fake One' },
      players
    );
    state = applySketchAction(
      state,
      { type: 'SUBMIT_BLUFF', chainId: activeChain.id, playerId: others[0], text: 'Ignored Override' },
      players
    );
    expect(state.chains[0].bluffs[others[0]]).toBe('Fake One');

    state = applySketchAction(
      state,
      { type: 'SUBMIT_BLUFF', chainId: activeChain.id, playerId: others[1], text: 'Fake Two' },
      players
    );

    expect(state.phase).toBe('FINALE_VOTE');
    expect(state.chains[0].voteOptions.length).toBeGreaterThanOrEqual(3);

    // others[0] votes truth; others[1] falls for others[0]'s bluff
    state = applySketchAction(
      state,
      { type: 'SUBMIT_VOTE', chainId: activeChain.id, voterId: others[0], optionId: '__truth__' },
      players
    );
    state = applySketchAction(
      state,
      { type: 'SUBMIT_VOTE', chainId: activeChain.id, voterId: others[1], optionId: others[0] },
      players
    );

    expect(state.phase).toBe('FINALE_REVEAL');
    expect(state.lastFinalePoints[others[0]]).toBe(1500); // +1000 truth + 500 fooled
    expect(state.lastFinalePoints[artistId]).toBe(250); // +250 truth found once
    expect(state.lastFinalePoints[others[1]] || 0).toBe(0);
  });

  it('injects decoy options when fewer than 3 options exist', () => {
    const state = initSketchGameState(makePlayers(2), 'doodle_lie');
    const chain = {
      ...state.chains[0],
      bluffs: {}
    };
    const opts = buildVoteOptions(chain, 3);
    expect(opts).toHaveLength(3);
    expect(opts.filter((o) => o.isTruth)).toHaveLength(1);
    expect(opts.filter((o) => o.isDecoy)).toHaveLength(2);
  });

  it('excludes Step 0 author from guessing their own prompt in Pass the Picture finale (N=3 and N=2)', () => {
    const players3 = makePlayers(3);
    let state3 = initSketchGameState(players3, 'pass_and_bluff');
    // Step 0 draw
    for (const p of players3) {
      const chain = getAssignedChain(state3, p.id)!;
      state3 = applySketchAction(state3, { type: 'SUBMIT_DRAWING', chainId: chain.id, playerId: p.id, strokes: [] }, players3);
    }
    // Step 1 caption
    for (const p of players3) {
      const chain = getAssignedChain(state3, p.id)!;
      state3 = applySketchAction(state3, { type: 'SUBMIT_CAPTION', chainId: chain.id, playerId: p.id, text: `Cap ${p.id}` }, players3);
    }
    // Step 2 draw
    for (const p of players3) {
      const chain = getAssignedChain(state3, p.id)!;
      state3 = applySketchAction(state3, { type: 'SUBMIT_DRAWING', chainId: chain.id, playerId: p.id, strokes: [] }, players3);
    }
    const chain0 = state3.chains[0];
    const originAuthor = chain0.entries[0].authorId;
    const expected = getExpectedBluffers(state3, chain0);
    expect(expected).not.toContain(originAuthor);
    expect(expected.length).toBeGreaterThanOrEqual(1);

    // For N=2, Step 0 author and Step 2 artist leave 0 fresh guessers -> jumps cleanly to FINALE_VOTE with decoys
    const players2 = makePlayers(2);
    let state2 = initSketchGameState(players2, 'pass_and_bluff');
    for (const p of players2) {
      const chain = getAssignedChain(state2, p.id)!;
      state2 = applySketchAction(state2, { type: 'SUBMIT_DRAWING', chainId: chain.id, playerId: p.id, strokes: [] }, players2);
    }
    for (const p of players2) {
      const chain = getAssignedChain(state2, p.id)!;
      state2 = applySketchAction(state2, { type: 'SUBMIT_CAPTION', chainId: chain.id, playerId: p.id, text: `Cap ${p.id}` }, players2);
    }
    for (const p of players2) {
      const chain = getAssignedChain(state2, p.id)!;
      state2 = applySketchAction(state2, { type: 'SUBMIT_DRAWING', chainId: chain.id, playerId: p.id, strokes: [] }, players2);
    }
    // For N=2, Step 0 author === Step 2 artist, so the other player (who only saw the drawing, not the prompt text) can guess
    const expected2 = getExpectedBluffers(state2, state2.chains[0]);
    expect(expected2).not.toContain(state2.chains[0].entries[0].authorId);
    expect(expected2).toHaveLength(1);
    expect(state2.phase).toBe('FINALE_BLUFF');
  });

  it('handles duplicate drawing submissions idempotently', () => {
    const players = makePlayers(2);
    let state = initSketchGameState(players, 'doodle_lie');
    const chain = getAssignedChain(state, players[0].id)!;
    state = applySketchAction(
      state,
      { type: 'SUBMIT_DRAWING', chainId: chain.id, playerId: players[0].id, strokes: [] },
      players
    );
    state = applySketchAction(
      state,
      { type: 'SUBMIT_DRAWING', chainId: chain.id, playerId: players[0].id, strokes: [] },
      players
    );
    expect(state.chains.find((c) => c.id === chain.id)!.entries).toHaveLength(2); // prompt + 1 draw
  });
});
