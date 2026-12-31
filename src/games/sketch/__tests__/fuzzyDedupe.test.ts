import { describe, expect, it } from 'vitest';
import { areCaptionsTooSimilar, normalizeCaption } from '../fuzzyDedupe';
import { buildVoteOptions, scoreFinaleVotes, initSketchGameState } from '../sketchLogic';
import { Player } from '../../../types/network';

const makePlayers = (): Player[] => [
  { id: 'p1', name: 'A', avatar: '🧠', color: '#111', role: 'player', isHost: true, connected: true },
  { id: 'p2', name: 'B', avatar: '🦊', color: '#222', role: 'player', isHost: false, connected: true },
  { id: 'p3', name: 'C', avatar: '🐙', color: '#333', role: 'player', isHost: false, connected: true },
  { id: 'p4', name: 'D', avatar: '🚀', color: '#444', role: 'player', isHost: false, connected: true }
];

describe('fuzzyDedupe', () => {
  it('normalizes articles, punctuation, and light plurals', () => {
    expect(normalizeCaption('A shark riding a bicycle!')).toBe('shark riding bicycle');
    expect(normalizeCaption('The sharks riding bicycles')).toBe('shark riding bicycle');
  });

  it('catches duplicates across articles, typos, and reordered tokens', () => {
    expect(areCaptionsTooSimilar('A shark riding a bicycle', 'shark riding bicycle')).toBe(true);
    expect(areCaptionsTooSimilar('A shark riding a bicycle', 'sharks riding a bicycel')).toBe(true);
    expect(areCaptionsTooSimilar('A shark riding a bicycle', 'bicycle riding shark')).toBe(true);
    expect(areCaptionsTooSimilar("Help, I'm buried under a pile of bananas!", 'help im buried under pile of banana')).toBe(true);
  });

  it('keeps genuinely distinct prompts separate', () => {
    expect(areCaptionsTooSimilar('A shark riding a bicycle', 'My dad cannot stop sneezing')).toBe(false);
    expect(areCaptionsTooSimilar('A monkey on a unicycle', 'Penguin robbing a bank')).toBe(false);
  });

  it('merges near-identical bluffs into truth or existing bluff in buildVoteOptions', () => {
    const state = initSketchGameState(makePlayers(), 'doodle_lie');
    const chain = {
      ...state.chains[0],
      originPrompt: 'A shark riding a bicycle',
      bluffs: {
        p2: 'shark riding bicycle',       // matches truth -> merged into __truth__
        p3: 'angry toaster shooting toast',
        p4: 'angry toasters shooting toasts!' // matches p3 -> merged into p3
      },
      decoyBluffs: []
    };

    const opts = buildVoteOptions(chain, 3);
    const truthOpt = opts.find((o) => o.isTruth)!;
    const p3Opt = opts.find((o) => o.authorId === 'p3')!;

    expect(truthOpt.mergedAuthorIds).toEqual(['p2']);
    expect(p3Opt.mergedAuthorIds).toEqual(['p4']);
    expect(opts.filter((o) => !o.isDecoy)).toHaveLength(2);
    // One decoy injected to bring total back to minOptions (3)
    expect(opts).toHaveLength(3);

    // If p1 falls for the merged bluff, both p3 and p4 earn +500
    const votedChain = { ...chain, voteOptions: opts, votes: { p1: p3Opt.id } };
    const { deltas } = scoreFinaleVotes(state, votedChain);
    expect(deltas.p3).toBe(500);
    expect(deltas.p4).toBe(500);
  });
});
