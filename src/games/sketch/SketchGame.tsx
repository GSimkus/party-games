import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  Check,
  Dices,
  Eye,
  Hourglass,
  Layers,
  Pencil,
  RotateCcw,
  Send,
  Sparkles,
  Trophy,
  Vote
} from 'lucide-react';
import { useNetwork } from '../../network/NetworkContext';
import { SketchMode, SketchStroke } from '../../types/sketch';
import { SketchCanvas, SketchCanvasHandle, renderStrokesToWebP } from './SketchCanvas';
import { ChaosFillButton } from '../../components/common/ChaosFillButton';
import { buildChaosDoodle } from './doodleLibrary';
import { CHAOS_CAPTIONS } from './sketchPrompts';
import { sketchBotService } from '../../services/sketchBotService';
import { audio } from '../../utils/audioService';
import {
  buildHumanTraceRecord,
  exportTracesJsonl,
  loadLocalTraces,
  saveLocalTrace
} from './traceExport';
import {
  getAssignedChain,
  getCurrentStepKind,
  getExpectedBluffers,
  getExpectedVoters,
  getFinaleArtistId,
  getLastDrawingEntry,
  getLastEntry,
  getPlayerIdForChain,
  getPlayerStandings
} from './sketchLogic';

const MODE_LABELS: Record<SketchMode, string> = {
  pass_and_bluff: 'Pass the Picture + Doodle-Lie',
  pass_the_picture: 'Pass the Picture (Classic)',
  doodle_lie: 'Doodle-Lie (Quick Play)'
};

export const SketchGame: React.FC = () => {
  const {
    sketchState,
    roomSettings,
    players,
    localPlayer,
    canControlLobby,
    updateLocalPlayer,
    dispatchSketchAction
  } = useNetwork();

  const canvasRef = useRef<SketchCanvasHandle | null>(null);
  const drawStartedAtRef = useRef<number>(Date.now());
  const [draftStrokes, setDraftStrokes] = useState<SketchStroke[]>([]);
  const [captionInput, setCaptionInput] = useState<string>('');
  const [bluffInput, setBluffInput] = useState<string>('');
  const [viewingChainIndex, setViewingChainIndex] = useState<number>(0);

  // Clear local drafts when stepping to a new turn or chain
  useEffect(() => {
    setDraftStrokes([]);
    setCaptionInput('');
    drawStartedAtRef.current = Date.now();
  }, [sketchState?.roundNumber, sketchState?.currentStepIndex, sketchState?.phase]);

  useEffect(() => {
    setBluffInput('');
  }, [sketchState?.activeChainIndex, sketchState?.phase]);

  // Reset independent chain viewer whenever a new CHAIN_REVEAL starts
  useEffect(() => {
    if (sketchState?.phase === 'CHAIN_REVEAL') {
      setViewingChainIndex(0);
    }
  }, [sketchState?.roundNumber, sketchState?.phase]);

  if (!sketchState || !localPlayer) return null;

  const getPlayer = (id?: string) => players.find((p) => p.id === id);
  const stepKind = getCurrentStepKind(sketchState);
  const assignedChain = getAssignedChain(sketchState, localPlayer.id);
  const submittedCount = Object.keys(sketchState.stepSubmitted).length;
  const totalChains = sketchState.chains.length;
  const activeChain = sketchState.chains[sketchState.activeChainIndex];
  const standings = getPlayerStandings(sketchState, players);

  // ==================== PHASE: STEP_ACTIVE ====================
  if (sketchState.phase === 'STEP_ACTIVE') {
    const alreadySubmitted = assignedChain ? !!sketchState.stepSubmitted[assignedChain.id] : false;
    const prevEntry = assignedChain ? getLastEntry(assignedChain) : null;
    const lastDrawing = assignedChain ? getLastDrawingEntry(assignedChain) : null;

    const handleSubmitDrawing = () => {
      if (!assignedChain || draftStrokes.length === 0) return;
      audio.playSketchSubmit();
      const imageDataUrl = canvasRef.current?.exportWebP(448, 0.72) || undefined;
      if (
        !localPlayer.isHost &&
        !localPlayer.isBot &&
        !localPlayer.traceOptOut &&
        localPlayer.traceConsent
      ) {
        const promptForStep =
          prevEntry && (prevEntry.kind === 'prompt' || prevEntry.kind === 'caption')
            ? prevEntry.text
            : assignedChain.originPrompt;
        saveLocalTrace(
          buildHumanTraceRecord({
            prompt: promptForStep,
            strokes: draftStrokes,
            canvasAspect: '1:1',
            evalSignals: {
              draw_duration_ms: Math.max(0, Date.now() - drawStartedAtRef.current)
            }
          })
        );
      }
      dispatchSketchAction({
        type: 'SUBMIT_DRAWING',
        chainId: assignedChain.id,
        playerId: localPlayer.id,
        strokes: draftStrokes,
        imageDataUrl
      });
    };

    const handleSubmitCaption = (e: React.FormEvent) => {
      e.preventDefault();
      if (!assignedChain || !captionInput.trim()) return;
      audio.playSketchSubmit();
      dispatchSketchAction({
        type: 'SUBMIT_CAPTION',
        chainId: assignedChain.id,
        playerId: localPlayer.id,
        text: captionInput.trim()
      });
    };

    const pickRandomCaption = () =>
      CHAOS_CAPTIONS[Math.floor(Math.random() * CHAOS_CAPTIONS.length)];

    const handleChaosDraw = () => {
      if (!assignedChain) return;
      const strokes = buildChaosDoodle();
      const imageDataUrl = renderStrokesToWebP(strokes, 384, 0.68) || undefined;
      dispatchSketchAction({
        type: 'SUBMIT_DRAWING',
        chainId: assignedChain.id,
        playerId: localPlayer.id,
        strokes,
        imageDataUrl
      });
    };

    const handleChaosCaption = () => {
      if (!assignedChain) return;
      dispatchSketchAction({
        type: 'SUBMIT_CAPTION',
        chainId: assignedChain.id,
        playerId: localPlayer.id,
        text: pickRandomCaption()
      });
    };

    const handleChaosFillWaitingStep = (offlineOnly = false) => {
      sketchState.chains.forEach((c, idx) => {
        if (sketchState.stepSubmitted[c.id]) return;
        const ownerId = getPlayerIdForChain(sketchState, idx) || localPlayer.id;
        const owner = getPlayer(ownerId);
        // Treat departed (!owner) and disconnected (!owner.connected) seats as offline
        if (offlineOnly && owner && (owner.isBot || owner.connected)) return;
        if (stepKind === 'draw') {
          const strokes = buildChaosDoodle();
          dispatchSketchAction({
            type: 'SUBMIT_DRAWING',
            chainId: c.id,
            playerId: ownerId,
            strokes,
            imageDataUrl: renderStrokesToWebP(strokes, 384, 0.68) || undefined
          });
        } else {
          dispatchSketchAction({
            type: 'SUBMIT_CAPTION',
            chainId: c.id,
            playerId: ownerId,
            text: pickRandomCaption()
          });
        }
      });
    };

    const unsubmittedChains = sketchState.chains
      .map((c, idx) => (!sketchState.stepSubmitted[c.id] ? getPlayer(getPlayerIdForChain(sketchState, idx) || undefined) : 'DONE' as const))
      .filter((entry) => entry !== 'DONE');
    const offlineWaitingStep = unsubmittedChains.filter((p) => !p || (!p.isBot && !p.connected)).length;
    const onlineWaitingStep = Math.max(0, totalChains - submittedCount - offlineWaitingStep);

    return (
      <div className="w-full max-w-3xl mx-auto px-4 py-5 flex flex-col gap-4">
        {/* Progress Header Ticket */}
        <div className="card-print bg-[#faf6ec] px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="stamp-badge text-[10px] bg-[#2b5b6c] text-[#faf6ec] px-2 py-0.5">
              {MODE_LABELS[sketchState.mode]}
            </span>
            <span className="font-mono text-xs font-bold text-[#1f2022]">
              Step {sketchState.currentStepIndex + 1} / {sketchState.stepSchedule.length}:{' '}
              <span className="uppercase text-[#c83e2b]">
                {stepKind === 'draw' ? 'Draw It' : 'Caption It'}
              </span>
            </span>
          </div>
          <span className="font-mono text-xs font-semibold text-[#5b564b]">
            Submitted: <strong className="text-[#1f2022]">{submittedCount}/{totalChains}</strong>
          </span>
        </div>

        {/* Waiting State */}
        {alreadySubmitted ? (
          <div className="card-print-lg bg-[#faf6ec] p-8 text-center flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-[#e8f2ee] border-2 border-[#1f2022] flex items-center justify-center shadow-[2px_2px_0_#1f2022]">
              <Hourglass className="w-6 h-6 text-[#2b5b6c] animate-pulse" />
            </div>
            <h2 className="font-display text-3xl font-extrabold uppercase tracking-wider text-[#1f2022]">
              {stepKind === 'draw' ? 'Sketch Locked In' : 'Caption Filed'}
            </h2>
            <p className="font-mono text-xs text-[#5b564b]">
              Waiting for the rest of the table ({submittedCount}/{totalChains} ready)...
            </p>
            <div className="flex flex-wrap justify-center gap-2 mt-2">
              {sketchState.chains.map((c, idx) => {
                const done = !!sketchState.stepSubmitted[c.id];
                return (
                  <span
                    key={c.id}
                    className={`stamp-badge text-[10px] px-2 py-1 border-[1.5px] border-[#1f2022] inline-flex items-center gap-1 ${
                      done ? 'bg-[#e8f2ee] text-[#1f4d43]' : 'bg-[#ede5d4] text-[#5b564b]'
                    }`}
                  >
                    {done && <Check className="w-3 h-3" strokeWidth={3} />}
                    <span>Pad #{idx + 1}</span>
                  </span>
                );
              })}
            </div>
            {canControlLobby && submittedCount < totalChains && (
              <ChaosFillButton
                offlineCount={offlineWaitingStep}
                onlineCount={onlineWaitingStep}
                phaseKey={`step-${sketchState.roundNumber}-${sketchState.currentStepIndex}`}
                onFillOffline={() => handleChaosFillWaitingStep(true)}
                onFillAll={() => handleChaosFillWaitingStep(false)}
                className="mt-2"
              />
            )}
          </div>
        ) : stepKind === 'draw' ? (
          /* Draw Turn */
          <div className="flex flex-col gap-3">
            <div className="card-print bg-[#fff9ec] border-[#1f2022] px-5 py-3 text-center">
              <span className="font-mono text-[10px] uppercase font-bold tracking-widest text-[#7a7160] block">
                {sketchState.currentStepIndex === 0 ? 'Your Secret Prompt' : 'Draw This Caption'}
              </span>
              <h2 className="font-display text-3xl md:text-4xl font-extrabold uppercase tracking-wide text-[#1f2022] mt-0.5">
                &ldquo;
                {prevEntry && (prevEntry.kind === 'prompt' || prevEntry.kind === 'caption')
                  ? prevEntry.text
                  : assignedChain?.originPrompt}
                &rdquo;
              </h2>
              <span className="font-mono text-[10px] text-[#7a7160] block mt-0.5">
                Drawings only &mdash; no letters, words, or numbers
              </span>
              {roomSettings.collectTraces && !localPlayer.isBot && (
                <div className="mt-1.5 inline-flex items-center gap-2 font-mono text-[10px] text-[#2b5b6c]">
                  <span>
                    {localPlayer.traceOptOut
                      ? 'Your drawings are opted out of dataset capture.'
                      : 'Saving anonymized drawings for dataset.'}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateLocalPlayer({ traceOptOut: !localPlayer.traceOptOut })}
                    className="underline font-bold"
                  >
                    {localPlayer.traceOptOut ? 'Re-enable' : 'Opt out'}
                  </button>
                </div>
              )}
            </div>

            <SketchCanvas
              ref={canvasRef}
              strokes={draftStrokes}
              onChange={setDraftStrokes}
            />

            <div className="flex items-center justify-between gap-2.5 flex-wrap">
              <button
                type="button"
                onClick={handleChaosDraw}
                className="font-mono text-[11px] font-semibold text-[#7a7160] hover:text-[#8d2416] px-2.5 py-1.5 rounded border border-dashed border-[#b8ae99] hover:border-[#c83e2b] inline-flex items-center gap-1.5 transition"
                title="Submit a random chaos doodle instead"
              >
                <Dices className="w-3.5 h-3.5" />
                <span>Answer for me</span>
              </button>
              <button
                type="button"
                onClick={handleSubmitDrawing}
                disabled={draftStrokes.length === 0}
                className="btn-stamp bg-[#d9a441] text-[#1f2022] px-7 py-2.5 text-lg flex items-center gap-2 ml-auto"
              >
                <Send className="w-4 h-4" strokeWidth={2.5} />
                <span>Lock In Sketch</span>
              </button>
            </div>
          </div>
        ) : (
          /* Caption Turn */
          <div className="flex flex-col gap-3">
            <div className="card-print bg-[#fff9ec] px-5 py-3 text-center">
              <span className="font-mono text-[10px] uppercase font-bold tracking-widest text-[#7a7160] block">
                Describe What You See
              </span>
              <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide text-[#1f2022] mt-0.5">
                What On Earth Is This?
              </h2>
            </div>

            <SketchCanvas
              strokes={lastDrawing?.strokes || []}
              readOnly
              replay
              replayDurationMs={1400}
            />

            <form onSubmit={handleSubmitCaption} className="flex flex-col gap-2">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={captionInput}
                  onChange={(e) => setCaptionInput(e.target.value)}
                  placeholder="Type a short funny description..."
                  maxLength={72}
                  className="input-print flex-1 px-4 py-3 text-base font-semibold"
                />
                <button
                  type="submit"
                  disabled={!captionInput.trim()}
                  className="btn-stamp bg-[#2b5b6c] text-[#faf6ec] px-6 py-3 text-lg flex items-center justify-center gap-2 shrink-0"
                >
                  <Send className="w-4 h-4" strokeWidth={2.5} />
                  <span>Submit</span>
                </button>
              </div>
              <div className="flex justify-start">
                <button
                  type="button"
                  onClick={handleChaosCaption}
                  className="font-mono text-[11px] font-semibold text-[#7a7160] hover:text-[#8d2416] px-2.5 py-1 rounded border border-dashed border-[#b8ae99] hover:border-[#c83e2b] inline-flex items-center gap-1.5 transition"
                  title="Submit a random chaos caption"
                >
                  <Dices className="w-3.5 h-3.5" />
                  <span>Answer for me</span>
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // ==================== PHASE: FINALE_BLUFF (Guess in Pass the Picture, Bluff in Doodle-Lie) ====================
  if (sketchState.phase === 'FINALE_BLUFF' && activeChain) {
    const isBluffMode = sketchState.mode === 'doodle_lie';
    const lastDraw = getLastDrawingEntry(activeChain);
    const artistId = getFinaleArtistId(activeChain);
    const originAuthorId = sketchState.stepSchedule.length > 1 ? activeChain.entries[0]?.authorId : undefined;
    const artist = getPlayer(artistId || undefined);
    const expected = getExpectedBluffers(sketchState, activeChain);
    const isExcluded = !expected.includes(localPlayer.id);
    const isArtist = artistId === localPlayer.id;
    const sawOrigin = !!originAuthorId && originAuthorId === localPlayer.id && !isArtist;
    const hasBluffed = activeChain.bluffs[localPlayer.id] !== undefined;
    const bluffCount = Object.keys(activeChain.bluffs).length;

    const handleSubmitBluff = (e: React.FormEvent) => {
      e.preventDefault();
      if (!bluffInput.trim() || isExcluded || hasBluffed) return;
      audio.playSketchSubmit();
      dispatchSketchAction({
        type: 'SUBMIT_BLUFF',
        chainId: activeChain.id,
        playerId: localPlayer.id,
        text: bluffInput.trim()
      });
    };

    const handleChaosBluff = () => {
      if (isExcluded || hasBluffed) return;
      dispatchSketchAction({
        type: 'SUBMIT_BLUFF',
        chainId: activeChain.id,
        playerId: localPlayer.id,
        text: CHAOS_CAPTIONS[Math.floor(Math.random() * CHAOS_CAPTIONS.length)]
      });
    };

    const handleChaosFillWaitingBluffs = (offlineOnly = false) => {
      expected.forEach((pid) => {
        if (activeChain.bluffs[pid] !== undefined) return;
        const p = getPlayer(pid);
        if (offlineOnly && p && (p.isBot || p.connected)) return;
        dispatchSketchAction({
          type: 'SUBMIT_BLUFF',
          chainId: activeChain.id,
          playerId: pid,
          text: CHAOS_CAPTIONS[Math.floor(Math.random() * CHAOS_CAPTIONS.length)]
        });
      });
    };

    const waitingBlufferIds = expected.filter((pid) => activeChain.bluffs[pid] === undefined);
    const offlineWaitingBluffs = waitingBlufferIds.filter((pid) => {
      const p = getPlayer(pid);
      return !p || (!p.isBot && !p.connected);
    }).length;
    const onlineWaitingBluffs = Math.max(0, waitingBlufferIds.length - offlineWaitingBluffs);

    return (
      <div className="w-full max-w-2xl mx-auto px-4 py-5 flex flex-col gap-4">
        <div className="card-print bg-[#faf6ec] px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap">
          <span className="stamp-badge text-[10px] bg-[#c83e2b] text-[#faf6ec] px-2 py-0.5 inline-flex items-center gap-1">
            <Sparkles className="w-3 h-3" />
            <span>
              {isBluffMode ? 'Doodle-Lie' : 'Final Guess'} &bull; Drawing {sketchState.activeChainIndex + 1}/{totalChains}
            </span>
          </span>
          <span className="font-mono text-xs font-semibold text-[#5b564b]">
            Guesses:{' '}
            <strong className="text-[#1f2022]">{bluffCount}/{expected.length}</strong>
          </span>
        </div>

        <SketchCanvas
          strokes={lastDraw?.strokes || []}
          readOnly
          replay
          replayDurationMs={1600}
        />

        {isExcluded ? (
          <div className="card-print bg-[#fff9ec] p-5 text-center">
            <h3 className="font-display text-2xl font-extrabold uppercase tracking-wider text-[#1f2022]">
              {isArtist
                ? 'Your Masterpiece Is On The Stand'
                : sawOrigin
                ? 'You Started This Chain!'
                : 'Sit Tight For This Round'}
            </h3>
            <p className="font-mono text-xs text-[#5b564b] mt-1">
              Other players are writing their best guess for what this drawing is ({bluffCount}/{expected.length}).
            </p>
            {canControlLobby && bluffCount < expected.length && (
              <ChaosFillButton
                offlineCount={offlineWaitingBluffs}
                onlineCount={onlineWaitingBluffs}
                phaseKey={`bluff-${sketchState.roundNumber}-${sketchState.activeChainIndex}`}
                onFillOffline={() => handleChaosFillWaitingBluffs(true)}
                onFillAll={() => handleChaosFillWaitingBluffs(false)}
                className="mt-3"
              />
            )}
          </div>
        ) : hasBluffed ? (
          <div className="card-print bg-[#e8f2ee] p-5 text-center">
            <h3 className="font-display text-2xl font-extrabold uppercase tracking-wider text-[#1f4d43]">
              Guess Submitted!
            </h3>
            <p className="font-mono text-xs text-[#1f4d43] mt-1">
              Waiting for remaining players ({bluffCount}/{expected.length})...
            </p>
            {canControlLobby && bluffCount < expected.length && (
              <ChaosFillButton
                offlineCount={offlineWaitingBluffs}
                onlineCount={onlineWaitingBluffs}
                phaseKey={`bluff-${sketchState.roundNumber}-${sketchState.activeChainIndex}`}
                onFillOffline={() => handleChaosFillWaitingBluffs(true)}
                onFillAll={() => handleChaosFillWaitingBluffs(false)}
                className="mt-3"
              />
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmitBluff} className="card-print bg-[#faf6ec] p-4 flex flex-col gap-3">
            <div>
              <h3 className="font-display text-2xl font-extrabold uppercase tracking-wider text-[#1f2022]">
                {isBluffMode ? 'Make Your Best Guess' : 'Guess The Original Prompt'}
              </h3>
              <p className="font-mono text-[11px] text-[#5b564b]">
                Artist: <strong>{artist?.name || 'Someone'}</strong>.{' '}
                {isBluffMode
                  ? 'What do you think this drawing is? (+500 pts if someone picks yours!)'
                  : 'What prompt do you think started this picture chain?'}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={bluffInput}
                onChange={(e) => setBluffInput(e.target.value)}
                placeholder={
                  isBluffMode
                    ? 'Your best guess for what this is...'
                    : 'Your guess for the original prompt...'
                }
                maxLength={72}
                className="input-print flex-1 px-3.5 py-2.5 text-base font-semibold"
              />
              <button
                type="submit"
                disabled={!bluffInput.trim()}
                className="btn-stamp bg-[#c83e2b] text-[#faf6ec] px-5 py-2.5 text-lg shrink-0"
              >
                Submit Guess
              </button>
            </div>
            <div className="flex justify-start">
              <button
                type="button"
                onClick={handleChaosBluff}
                className="font-mono text-[11px] font-semibold text-[#7a7160] hover:text-[#8d2416] px-2.5 py-1 rounded border border-dashed border-[#b8ae99] hover:border-[#c83e2b] inline-flex items-center gap-1.5 transition"
                title="Submit a random guess instead"
              >
                <Dices className="w-3.5 h-3.5" />
                <span>Answer for me</span>
              </button>
            </div>
          </form>
        )}
      </div>
    );
  }

  // ==================== PHASE: FINALE_VOTE ====================
  if (sketchState.phase === 'FINALE_VOTE' && activeChain) {
    const lastDraw = getLastDrawingEntry(activeChain);
    const artistId = getFinaleArtistId(activeChain);
    const originAuthorId = sketchState.stepSchedule.length > 1 ? activeChain.entries[0]?.authorId : undefined;
    const expectedVoters = getExpectedVoters(sketchState, activeChain);
    const isExcludedFromVote = expectedVoters.length > 0 && !expectedVoters.includes(localPlayer.id);
    const isArtist = artistId === localPlayer.id;
    const sawOrigin = !!originAuthorId && originAuthorId === localPlayer.id && !isArtist;
    const hasVoted = activeChain.votes[localPlayer.id] !== undefined;
    const voteCount = Object.keys(activeChain.votes).length;

    return (
      <div className="w-full max-w-2xl mx-auto px-4 py-5 flex flex-col gap-4">
        <div className="card-print bg-[#faf6ec] px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap">
          <span className="stamp-badge text-[10px] bg-[#d9a441] text-[#1f2022] border border-[#1f2022] px-2 py-0.5 inline-flex items-center gap-1">
            <Vote className="w-3 h-3" />
            <span>Spot The Original Prompt</span>
          </span>
          <span className="font-mono text-xs font-semibold text-[#5b564b]">
            Votes: <strong className="text-[#1f2022]">{voteCount}/{Math.max(1, expectedVoters.length)}</strong>
          </span>
        </div>

        <SketchCanvas strokes={lastDraw?.strokes || []} readOnly />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {activeChain.voteOptions.map((opt) => {
            const isOwnBluff = opt.authorId === localPlayer.id;
            const picked = activeChain.votes[localPlayer.id] === opt.id;
            const disabled = isExcludedFromVote || hasVoted || isOwnBluff;

            return (
              <button
                key={opt.id}
                type="button"
                disabled={disabled}
                onClick={() =>
                  dispatchSketchAction({
                    type: 'SUBMIT_VOTE',
                    chainId: activeChain.id,
                    voterId: localPlayer.id,
                    optionId: opt.id
                  })
                }
                className={`p-3.5 rounded-md border-2 text-left font-display text-xl font-bold uppercase tracking-wide transition ${
                  picked
                    ? 'bg-[#d9a441] text-[#1f2022] border-[#1f2022] shadow-[3px_3px_0_#1f2022]'
                    : isOwnBluff
                    ? 'bg-[#ede5d4] text-[#7a7160] border-dashed border-[#b8ae99] cursor-not-allowed'
                    : 'bg-[#faf6ec] text-[#1f2022] border-[#1f2022] shadow-[3px_3px_0_#1f2022] hover:-translate-y-0.5 disabled:opacity-65'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span>{opt.text}</span>
                  {picked && <Check className="w-5 h-5 shrink-0" strokeWidth={3} />}
                </div>
                {isOwnBluff && (
                  <span className="font-mono text-[9px] uppercase tracking-wider block mt-1">
                    Your guess
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {!isExcludedFromVote && !hasVoted && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => {
                const optionId = sketchBotService.pickBotVote(
                  activeChain.voteOptions,
                  localPlayer.id
                );
                dispatchSketchAction({
                  type: 'SUBMIT_VOTE',
                  chainId: activeChain.id,
                  voterId: localPlayer.id,
                  optionId
                });
              }}
              className="btn-stamp bg-[#fceae7] text-[#8d2416] px-4 py-2 text-xs inline-flex items-center gap-1.5"
              title="Cast a random valid vote (never your own bluff)"
            >
              <Dices className="w-3.5 h-3.5" />
              <span>Answer for me</span>
            </button>
          </div>
        )}

        {(isExcludedFromVote || hasVoted) && (
          <div className="font-mono text-xs text-center text-[#5b564b] flex flex-col items-center gap-2">
            <span>
              {isArtist
                ? 'Watch the table guess your drawing...'
                : sawOrigin
                ? 'You started this chain — watch the others vote!'
                : 'Vote locked in — waiting for others...'}
            </span>
            {canControlLobby && voteCount < expectedVoters.length && (() => {
              const waitingVoterIds = expectedVoters.filter((vid) => activeChain.votes[vid] === undefined);
              const offlineVoters = waitingVoterIds.filter((vid) => {
                const p = getPlayer(vid);
                return !p || (!p.isBot && !p.connected);
              }).length;
              const onlineVoters = Math.max(0, waitingVoterIds.length - offlineVoters);
              const fillVotes = (offlineOnly: boolean) => {
                expectedVoters.forEach((vid) => {
                  if (activeChain.votes[vid] !== undefined) return;
                  const p = getPlayer(vid);
                  if (offlineOnly && p && (p.isBot || p.connected)) return;
                  const optionId = sketchBotService.pickBotVote(activeChain.voteOptions, vid);
                  dispatchSketchAction({
                    type: 'SUBMIT_VOTE',
                    chainId: activeChain.id,
                    voterId: vid,
                    optionId
                  });
                });
              };
              return (
                <ChaosFillButton
                  offlineCount={offlineVoters}
                  onlineCount={onlineVoters}
                  phaseKey={`vote-${sketchState.roundNumber}-${sketchState.activeChainIndex}`}
                  onFillOffline={() => fillVotes(true)}
                  onFillAll={() => fillVotes(false)}
                />
              );
            })()}
          </div>
        )}
      </div>
    );
  }

  // ==================== PHASE: FINALE_REVEAL ====================
  if (sketchState.phase === 'FINALE_REVEAL' && activeChain) {
    const lastDraw = getLastDrawingEntry(activeChain);
    const artist = getPlayer(getFinaleArtistId(activeChain) || undefined);
    const isLastChain = sketchState.activeChainIndex + 1 >= sketchState.chains.length;

    return (
      <div className="w-full max-w-3xl mx-auto px-4 py-5 flex flex-col gap-4">
        <div className="card-print bg-[#faf6ec] px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap">
          <span className="stamp-badge text-[10px] bg-[#2e6f56] text-[#faf6ec] px-2 py-0.5 inline-flex items-center gap-1">
            <Award className="w-3 h-3" />
            <span>Reveal &bull; Drawing {sketchState.activeChainIndex + 1}/{totalChains}</span>
          </span>
          <span className="font-mono text-xs font-semibold text-[#5b564b]">
            Artist: <strong className="text-[#1f2022]">{artist?.name || '—'}</strong>
          </span>
        </div>

        <SketchCanvas strokes={lastDraw?.strokes || []} readOnly replay replayDurationMs={1200} />

        {/* Reveal Option Breakdown */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {activeChain.voteOptions.map((opt) => {
            const voters = Object.entries(activeChain.votes)
              .filter(([, chosen]) => chosen === opt.id)
              .map(([vid]) => getPlayer(vid))
              .filter(Boolean);
            const author = opt.authorId ? getPlayer(opt.authorId) : null;
            const mergedAuthors = (opt.mergedAuthorIds || [])
              .map((mid) => getPlayer(mid)?.name)
              .filter(Boolean);
            const allBluffNames = [author?.name, ...mergedAuthors].filter(Boolean).join(' & ');

            return (
              <div
                key={opt.id}
                className={`p-3.5 rounded-md border-2 ${
                  opt.isTruth
                    ? 'bg-[#e8f2ee] border-[#2e6f56] shadow-[4px_4px_0_#2e6f56]'
                    : 'bg-[#faf6ec] border-[#1f2022] shadow-[3px_3px_0_#1f2022]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span
                    className={`stamp-badge text-[9px] px-1.5 py-0.5 ${
                      opt.isTruth
                        ? 'bg-[#2e6f56] text-[#faf6ec]'
                        : opt.isDecoy
                        ? 'bg-[#ede5d4] text-[#5b564b] border border-[#1f2022]'
                        : 'bg-[#c83e2b] text-[#faf6ec]'
                    }`}
                  >
                    {opt.isTruth
                      ? mergedAuthors.length > 0
                        ? `TRUE PROMPT (matched ${mergedAuthors.join(' & ')})`
                        : 'TRUE PROMPT'
                      : opt.isDecoy
                      ? 'HOUSE DECOY'
                      : `GUESS BY ${allBluffNames || 'PLAYER'}`}
                  </span>
                </div>
                <p className="font-display text-2xl font-bold uppercase text-[#1f2022] leading-tight">
                  {opt.text}
                </p>
                {voters.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {voters.map((v) => (
                      <span
                        key={v!.id}
                        className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-[#1f2022]"
                      >
                        {v!.avatar} {v!.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Standings Strip */}
        <div className="card-print bg-[#faf6ec] p-4 flex flex-col gap-2">
          <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#5b564b]">
            <Trophy className="w-3.5 h-3.5 text-[#d9a441]" />
            <span>Standings</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {standings.map(({ player, score }, idx) => {
              const delta = sketchState.lastFinalePoints[player.id] || 0;
              return (
                <div
                  key={player.id}
                  className="px-3 py-1.5 rounded bg-[#ede5d4] border border-[#1f2022] flex items-center justify-between text-xs font-mono"
                >
                  <span className="font-bold text-[#1f2022] truncate">
                    #{idx + 1} {player.avatar} {player.name}
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    {delta > 0 && (
                      <span className="text-[#2e6f56] font-bold">+{delta}</span>
                    )}
                    <strong className="text-[#1f2022]">{score}</strong>
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {canControlLobby && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => dispatchSketchAction({ type: 'ADVANCE_FINALE' })}
              className="btn-stamp bg-[#d9a441] text-[#1f2022] px-7 py-2.5 text-lg flex items-center gap-2"
            >
              <span>{isLastChain ? 'View Full Chains' : 'Next Drawing'}</span>
              <ArrowRight className="w-4 h-4" strokeWidth={2.5} />
            </button>
          </div>
        )}
      </div>
    );
  }

  // ==================== PHASE: CHAIN_REVEAL ====================
  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-5 flex flex-col gap-4">
      <div className="card-print bg-[#faf6ec] px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Layers className="w-5 h-5 text-[#2b5b6c]" strokeWidth={2.4} />
          <div>
            <h2 className="font-display text-2xl font-extrabold uppercase leading-none text-[#1f2022]">
              Full Sketch Chains
            </h2>
            <p className="font-mono text-[10px] uppercase text-[#5b564b] mt-0.5">
              Round {sketchState.roundNumber} &bull; {MODE_LABELS[sketchState.mode]}
            </p>
          </div>
        </div>

        {canControlLobby && (
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={sketchState.mode}
              onChange={(e) =>
                dispatchSketchAction({
                  type: 'SET_SKETCH_MODE',
                  mode: e.target.value as SketchMode
                })
              }
              className="input-print px-2.5 py-1.5 font-mono text-xs font-bold"
              aria-label="Sketch mode"
            >
              <option value="pass_and_bluff">Pass the Picture + Doodle-Lie</option>
              <option value="pass_the_picture">Pass the Picture (Classic)</option>
              <option value="doodle_lie">Doodle-Lie (Quick Play)</option>
            </select>
            <button
              type="button"
              onClick={() => dispatchSketchAction({ type: 'RESET_SKETCH' })}
              className="btn-stamp bg-[#d9a441] text-[#1f2022] px-4 py-1.5 text-sm flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={2.5} />
              <span>Play Again</span>
            </button>
            {loadLocalTraces().length > 0 && (
              <button
                type="button"
                onClick={() => {
                  void exportTracesJsonl(loadLocalTraces());
                }}
                className="btn-stamp bg-[#e8f2ee] text-[#1f4d43] px-3 py-1.5 text-xs font-mono"
                title="Download opted-in anonymized drawing traces (.jsonl)"
              >
                Export Traces ({loadLocalTraces().length})
              </button>
            )}
          </div>
        )}
      </div>

      {/* Chain Selector Tabs (local per player so everyone can browse independently!) */}
      <div className="flex flex-wrap gap-2">
        {sketchState.chains.map((chain, idx) => {
          const clampedIdx = Math.min(viewingChainIndex, Math.max(0, sketchState.chains.length - 1));
          const active = idx === clampedIdx;
          return (
            <button
              key={chain.id}
              type="button"
              onClick={() => setViewingChainIndex(idx)}
              className={`btn-stamp px-3.5 py-1.5 text-sm flex items-center gap-1.5 ${
                active
                  ? 'bg-[#2b5b6c] text-[#faf6ec]'
                  : 'bg-[#ede5d4] text-[#1f2022]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Chain #{idx + 1}</span>
            </button>
          );
        })}
      </div>

      {/* Active Chain Timeline (independent per viewer) */}
      {(() => {
        const viewedChain =
          sketchState.chains[Math.min(viewingChainIndex, Math.max(0, sketchState.chains.length - 1))];
        if (!viewedChain) return null;
        return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {viewedChain.entries.map((entry, idx) => {
            const author = getPlayer(entry.authorId);
            if (entry.kind === 'prompt') {
              return (
                <div
                  key={idx}
                  className="md:col-span-2 card-print bg-[#fff9ec] px-5 py-3 flex items-center justify-between gap-3 flex-wrap"
                >
                  <div>
                    <span className="stamp-badge text-[9px] bg-[#1f2022] text-[#faf6ec] px-1.5 py-0.5">
                      START PROMPT
                    </span>
                    <h3 className="font-display text-3xl font-extrabold uppercase text-[#1f2022] mt-1">
                      &ldquo;{entry.text}&rdquo;
                    </h3>
                  </div>
                  <span className="font-mono text-xs text-[#5b564b]">
                    Category: <strong className="uppercase">{viewedChain.category.replace('_', ' ')}</strong>
                  </span>
                </div>
              );
            }

            if (entry.kind === 'caption') {
              return (
                <div
                  key={idx}
                  className="card-print bg-[#faf6ec] p-4 flex flex-col justify-center gap-1"
                >
                  <span className="stamp-badge text-[9px] bg-[#c96a42] text-[#faf6ec] px-1.5 py-0.5 self-start inline-flex items-center gap-1">
                    <Pencil className="w-2.5 h-2.5" />
                    <span>CAPTION BY {author?.name || 'PLAYER'}</span>
                  </span>
                  <p className="font-display text-3xl font-bold uppercase text-[#1f2022] leading-tight mt-1">
                    &ldquo;{entry.text}&rdquo;
                  </p>
                </div>
              );
            }

            return (
              <div key={idx} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between px-1">
                  <span className="stamp-badge text-[9px] bg-[#2b5b6c] text-[#faf6ec] px-1.5 py-0.5">
                    DRAWING BY {author?.name || 'PLAYER'}
                  </span>
                </div>
                <SketchCanvas
                  strokes={entry.strokes}
                  readOnly
                  replay
                  replayDurationMs={1400}
                />
              </div>
            );
          })}
        </div>
        );
      })()}

      {/* Final Standings */}
      {standings.some((s) => s.score > 0) && (
        <div className="card-print bg-[#faf6ec] p-4 flex flex-col gap-2">
          <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#5b564b]">
            <Trophy className="w-3.5 h-3.5 text-[#d9a441]" />
            <span>Leaderboard</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {standings.map(({ player, score }, idx) => (
              <div
                key={player.id}
                className="px-3 py-1.5 rounded bg-[#ede5d4] border border-[#1f2022] flex items-center justify-between text-xs font-mono"
              >
                <span className="font-bold text-[#1f2022] truncate">
                  #{idx + 1} {player.avatar} {player.name}
                </span>
                <strong className="text-[#1f2022]">{score}</strong>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
