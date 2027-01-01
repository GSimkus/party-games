export interface SketchStroke {
  kind?: 'stroke' | 'fill' | 'fill_poly' | 'bg'; // Defaults to 'stroke' for backwards compatibility
  color: string;
  width: number; // Relative to canvas width (e.g. 0.008, 0.016, 0.03)
  pts: [number, number][]; // Normalized 0..1 coordinates
  fillPt?: [number, number]; // Normalized 0..1 seed point for kind === 'fill'
  isEraser?: boolean;
}

export type SketchMode = 'pass_and_bluff' | 'pass_the_picture' | 'doodle_lie';

export type SketchPhase =
  | 'STEP_ACTIVE'   // Players simultaneously draw or caption their assigned chain
  | 'FINALE_BLUFF'  // Doodle-Lie finale: players submit fake captions for current finale chain
  | 'FINALE_VOTE'   // Doodle-Lie finale: players vote for the original prompt
  | 'FINALE_REVEAL' // Doodle-Lie finale: reveal bluffs, votes, truth, and points
  | 'CHAIN_REVEAL'; // End-of-game reveal: browse every full chain step by step

export type SketchStepKind = 'draw' | 'caption';

export type ChainEntry =
  | { kind: 'prompt'; authorId: string; text: string }
  | { kind: 'draw'; authorId: string; strokes: SketchStroke[]; imageDataUrl?: string }
  | { kind: 'caption'; authorId: string; text: string };

export interface VoteOption {
  id: string; // '__truth__' | bluffAuthorId | 'decoy-<idx>'
  text: string;
  authorId?: string;
  mergedAuthorIds?: string[]; // Additional players whose similar bluff merged into this option
  isTruth: boolean;
  isDecoy?: boolean;
}

export interface SketchChain {
  id: string;
  category: string;
  originPrompt: string;
  entries: ChainEntry[];
  bluffs: Record<string, string>; // playerId -> fake caption
  decoyBluffs: string[];          // Auto-injected decoys for small rooms
  voteOptions: VoteOption[];      // Shuffled deterministically when entering FINALE_VOTE
  votes: Record<string, string>;  // voterId -> VoteOption.id
}

export interface SketchGameState {
  mode: SketchMode;
  phase: SketchPhase;
  playerOrder: string[];               // Shuffled once for collision-free round-robin
  stepSchedule: SketchStepKind[];      // e.g. ['draw', 'caption', 'draw']
  currentStepIndex: number;
  chains: SketchChain[];
  /** Active submission tracker for current step: chainId -> true */
  stepSubmitted: Record<string, boolean>;
  /** Index of chain currently displayed during FINALE_* or CHAIN_REVEAL */
  activeChainIndex: number;
  scores: Record<string, number>;
  /** Per-player round delta for the active finale reveal */
  lastFinalePoints: Record<string, number>;
  roundNumber: number;
  /** Optional active prompt deck categories chosen in lobby */
  allowedCategories?: string[];
}

export type SketchAction =
  | { type: 'SUBMIT_DRAWING'; chainId: string; playerId: string; strokes: SketchStroke[]; imageDataUrl?: string }
  | { type: 'SUBMIT_CAPTION'; chainId: string; playerId: string; text: string }
  | { type: 'SUBMIT_BLUFF'; chainId: string; playerId: string; text: string }
  | { type: 'SUBMIT_VOTE'; chainId: string; voterId: string; optionId: string }
  | { type: 'ADVANCE_FINALE' }
  | { type: 'SELECT_REVEAL_CHAIN'; index: number }
  | { type: 'SET_SKETCH_MODE'; mode: SketchMode }
  | { type: 'RESET_SKETCH' };
