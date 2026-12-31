import React, { useState, useEffect } from 'react';
import confetti from 'canvas-confetti';
import { useNetwork } from '../../network/NetworkContext';
import { RadialDial } from './RadialDial';
import { audio } from '../../utils/audioService';
import { calculateGuesserScore } from './spectrumLogic';

export const SpectrumGame: React.FC = () => {
  const {
    spectrumState,
    localPlayer,
    players,
    isHost,
    roomSettings,
    dispatchSpectrumAction
  } = useNetwork();

  const [localGuess, setLocalGuess] = useState<number>(50);
  const [clueInput, setClueInput] = useState<string>('');
  const [clueReasoningInput, setClueReasoningInput] = useState<string>('');

  if (!spectrumState) {
    return (
      <div className="flex flex-col items-center justify-center p-8 text-slate-400">
        <p>Initializing Spectrum Game...</p>
      </div>
    );
  }

  const {
    phase,
    roundNumber,
    currentClueGiverId,
    currentCard,
    secretTarget,
    clue,
    guesses,
    scores,
    roundHistory
  } = spectrumState;

  const isClueGiver = localPlayer?.id === currentClueGiverId;
  const clueGiverPlayer = players.find(p => p.id === currentClueGiverId);
  const myGuess = localPlayer ? guesses[localPlayer.id] : undefined;
  const hasLockedIn = myGuess?.lockedIn || false;

  const activeGuessers = players.filter(
    p => (p.role === 'player' || p.isBot) && (p.connected || p.isBot) && p.id !== currentClueGiverId
  );
  const lockedCount = Object.values(guesses).filter(g => g.lockedIn).length;

  // Sound & confetti on reveal
  useEffect(() => {
    if (phase === 'REVEAL') {
      audio.playVisorOpen();
      const lastRound = roundHistory[0];
      if (lastRound && lastRound.clueGiverPoints >= 70) {
        setTimeout(() => {
          audio.playFanfare();
          confetti({
            particleCount: 70,
            spread: 60,
            origin: { y: 0.6 }
          });
        }, 500);
      }
    }
  }, [phase, roundHistory]);

  // Reset inputs on new clue phase
  useEffect(() => {
    if (phase === 'WAITING_FOR_CLUE') {
      setClueInput('');
      setClueReasoningInput('');
    }
  }, [phase]);

  const handleClueSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clueInput.trim()) return;
    dispatchSpectrumAction({
      type: 'SUBMIT_CLUE',
      clue: clueInput.trim(),
      reasoning: clueReasoningInput.trim() || undefined
    });
    audio.playLockIn();
  };

  const handleDialChange = (val: number) => {
    setLocalGuess(val);
    if (localPlayer && phase === 'GUESSING' && !hasLockedIn) {
      dispatchSpectrumAction({
        type: 'UPDATE_GUESS',
        playerId: localPlayer.id,
        guess: val
      });
    }
  };

  const handleLockIn = () => {
    if (!localPlayer) return;
    audio.playLockIn();
    dispatchSpectrumAction({
      type: 'LOCK_IN_GUESS',
      playerId: localPlayer.id
    });
  };

  const lastRoundScore = roundHistory[0];

  return (
    <div className="flex flex-col items-center w-full max-w-2xl mx-auto px-4 py-6">
      {/* Round & Role Header */}
      <div className="w-full flex items-center justify-between mb-4 bg-slate-900/60 backdrop-blur px-4 py-2 rounded-xl border border-slate-800">
        <div className="flex items-center gap-2">
          <span className="text-xs uppercase tracking-wider font-semibold text-indigo-400 bg-indigo-950/60 px-2 py-0.5 rounded border border-indigo-800">
            Round {roundNumber}
          </span>
          <span className="text-xs text-slate-400">
            Clue-Giver: <strong className="text-slate-200">{clueGiverPlayer?.name || 'Unknown'}</strong>
          </span>
        </div>
        <div className="text-xs text-slate-400">
          Your Score: <strong className="text-indigo-300 font-mono text-sm">{scores[localPlayer?.id || ''] || 0}</strong> pts
        </div>
      </div>

      {/* Spectrum Left & Right Cards Banner */}
      {currentCard && (
        <div className="w-full flex items-center justify-between gap-4 my-2 px-2">
          <div className="flex-1 p-3 rounded-xl bg-gradient-to-r from-sky-950/80 to-slate-900 border border-sky-800/60 text-center shadow-lg">
            <span className="text-xs uppercase tracking-widest text-sky-400 font-semibold block mb-0.5">◀ Left</span>
            <span className="text-lg md:text-xl font-bold text-white drop-shadow">{currentCard.left}</span>
          </div>

          <div className="text-slate-500 font-black text-sm uppercase">VS</div>

          <div className="flex-1 p-3 rounded-xl bg-gradient-to-l from-rose-950/80 to-slate-900 border border-rose-800/60 text-center shadow-lg">
            <span className="text-xs uppercase tracking-widest text-rose-400 font-semibold block mb-0.5">Right ▶</span>
            <span className="text-lg md:text-xl font-bold text-white drop-shadow">{currentCard.right}</span>
          </div>
        </div>
      )}

      {/* Clue-Giver Thinking Phase View */}
      {phase === 'WAITING_FOR_CLUE' && (
        <div className="w-full my-4 flex flex-col items-center">
          {isClueGiver ? (
            <div className="w-full bg-slate-900/80 border border-indigo-900/80 p-6 rounded-2xl shadow-xl flex flex-col items-center">
              <div className="inline-flex items-center gap-2 bg-indigo-950/80 border border-indigo-700 px-3 py-1 rounded-full text-indigo-300 text-xs font-semibold mb-3">
                <span>🎯 Secret Target:</span>
                <span className="text-base font-mono font-bold text-white">{secretTarget} / 100</span>
              </div>

              <p className="text-sm text-slate-300 text-center mb-1">
                Give a <strong>2 to 5 word noun phrase</strong> that hints where this number lands between{' '}
                <strong className="text-sky-300">{currentCard?.left}</strong> and{' '}
                <strong className="text-rose-300">{currentCard?.right}</strong>.
              </p>
              <p className="text-xs text-slate-400 text-center mb-3">
                Do not use either pole word or any synonyms. Be specific (e.g. &ldquo;A Shark&rdquo;, &ldquo;A Purring Kitten&rdquo;, &ldquo;Roast Turkey&rdquo;).
              </p>

              {/* Secret Dial Preview with Visor OPEN for Clue-Giver */}
              <RadialDial
                value={secretTarget}
                target={secretTarget}
                showVisor={false}
                disabled={true}
                className="my-2"
              />

              {/* Clue Input Form */}
              <form onSubmit={handleClueSubmit} className="w-full max-w-md mt-4 flex flex-col gap-3">
                <input
                  type="text"
                  value={clueInput}
                  onChange={(e) => setClueInput(e.target.value)}
                  placeholder="e.g. A Shark, A Purring Kitten, Roast Turkey..."
                  maxLength={50}
                  className="w-full bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl px-4 py-3 text-lg font-bold text-white text-center shadow-inner outline-none transition"
                  autoFocus
                />

                <input
                  type="text"
                  value={clueReasoningInput}
                  onChange={(e) => setClueReasoningInput(e.target.value)}
                  placeholder="Optional secret rationale (revealed after guessing)"
                  maxLength={120}
                  className="w-full bg-slate-950/70 border border-slate-700/70 focus:border-indigo-500 rounded-xl px-3.5 py-2 text-xs text-slate-300 text-center outline-none transition"
                />

                <div className="flex gap-2">
                  {spectrumState.redrawsUsed < 1 && (
                    <button
                      type="button"
                      onClick={() => dispatchSpectrumAction({ type: 'REDRAW_CARD' })}
                      className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-sm transition"
                    >
                      🔄 Redraw Card
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={!clueInput.trim()}
                    className="flex-1 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold shadow-lg shadow-indigo-600/30 active:scale-98 transition"
                  >
                    Send Clue to Guessers 📢
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="w-full bg-slate-900/60 border border-slate-800 p-8 rounded-2xl text-center shadow-lg my-6">
              <div className="text-4xl animate-bounce mb-3">
                {clueGiverPlayer?.avatar || '🔮'}
              </div>
              <h3 className="text-xl font-bold text-white mb-1">
                {clueGiverPlayer?.name} is pondering a clue...
              </h3>
              <p className="text-slate-400 text-sm">
                Target is being kept secret. Get ready to turn the dial!
              </p>
            </div>
          )}
        </div>
      )}

      {/* Guessing Phase View */}
      {phase === 'GUESSING' && (
        <div className="w-full flex flex-col items-center my-4">
          {/* Public Clue Display Banner */}
          <div className="w-full max-w-md bg-gradient-to-r from-indigo-950 via-slate-900 to-indigo-950 border-2 border-indigo-500/50 p-4 rounded-2xl shadow-xl text-center mb-6">
            <span className="text-xs uppercase tracking-widest text-indigo-400 font-semibold block mb-1">
              Clue from {clueGiverPlayer?.name}
            </span>
            <div className="text-2xl md:text-3xl font-black text-white tracking-wide">
              "{clue}"
            </div>
          </div>

          {isClueGiver ? (
            <div className="w-full bg-slate-900/70 border border-slate-800 p-6 rounded-2xl text-center shadow-lg">
              <p className="text-slate-300 font-medium mb-3">
                Guessers are positioning their needles!
              </p>
              <div className="text-sm font-semibold text-indigo-400 mb-4">
                Locked In: {lockedCount} / {activeGuessers.length} players
              </div>
              <RadialDial
                value={secretTarget}
                target={secretTarget}
                showVisor={false}
                disabled={true}
                guesses={guesses}
                players={players}
                showAllNeedles={true}
              />
              {isHost && (
                <button
                  type="button"
                  onClick={() => dispatchSpectrumAction({ type: 'TRIGGER_REVEAL' })}
                  className="mt-6 px-6 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-sm shadow-md"
                >
                  Force Reveal Early ⚡
                </button>
              )}
            </div>
          ) : (
            <div className="w-full flex flex-col items-center">
              <RadialDial
                value={localGuess}
                onChange={handleDialChange}
                disabled={hasLockedIn}
                showVisor={true}
                guesses={guesses}
                players={players}
                myPlayerId={localPlayer?.id}
                showAllNeedles={!roomSettings.blindGuessing}
              />

              <div className="w-full max-w-md mt-6 flex flex-col items-center">
                {hasLockedIn ? (
                  <div className="w-full p-4 rounded-xl bg-emerald-950/60 border border-emerald-700/80 text-center shadow-md">
                    <div className="text-emerald-300 font-bold text-base mb-1">
                      ✅ Guess Locked In at {localGuess}!
                    </div>
                    <div className="text-xs text-emerald-400/80">
                      Waiting for remaining players ({lockedCount} / {activeGuessers.length})
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleLockIn}
                    className="w-full py-3.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-bold text-lg shadow-xl shadow-indigo-600/30 active:scale-98 transition"
                  >
                    Lock In Guess ({localGuess}) 🔒
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Reveal Phase View */}
      {phase === 'REVEAL' && lastRoundScore && (
        <div className="w-full flex flex-col items-center my-4 animate-fade-in">
          {/* Target Revealed Dial */}
          <RadialDial
            value={secretTarget}
            target={secretTarget}
            showVisor={false}
            disabled={true}
            guesses={guesses}
            players={players}
            showAllNeedles={true}
            meanGuess={lastRoundScore.meanGuess}
            stdDev={lastRoundScore.stdDev}
          />

          {/* Reveal Stats Summary */}
          <div className="w-full max-w-md bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-2xl mt-4">
            <div className="grid grid-cols-4 gap-2 border-b border-slate-800 pb-3 mb-3 text-center">
              <div>
                <span className="text-[11px] text-slate-400 block">Secret Target</span>
                <span className="text-xl font-mono font-black text-rose-400">{secretTarget}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 block">Group Avg</span>
                <span className="text-xl font-mono font-black text-sky-400">{lastRoundScore.meanGuess}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 block">Spread</span>
                <span className="text-xl font-mono font-black text-amber-400">±{lastRoundScore.stdDev}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 block">Consensus</span>
                <span className={`text-xl font-mono font-black ${lastRoundScore.consensusBonus > 0 ? 'text-emerald-400' : 'text-slate-500'}`}>
                  +{lastRoundScore.consensusBonus}
                </span>
              </div>
            </div>

            {/* Points Awarded List */}
            <h4 className="text-xs uppercase tracking-wider font-semibold text-slate-400 mb-2">
              Round Points Awarded
            </h4>
            <div className="flex flex-col gap-2 max-h-56 overflow-y-auto pr-1">
              {/* Clue Giver Score */}
              <div className="flex flex-col p-2.5 rounded-xl bg-indigo-950/40 border border-indigo-800/40">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span>{clueGiverPlayer?.avatar || '🔮'}</span>
                    <span className="text-sm font-semibold text-indigo-200">
                      {clueGiverPlayer?.name} <span className="text-xs text-slate-400">(Clue-Giver)</span>
                      {clueGiverPlayer?.isBot && (
                        <span className="text-[10px] ml-1.5 px-1 py-0.2 rounded bg-slate-700 text-indigo-300 font-mono">
                          BOT
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-mono font-bold text-indigo-300">
                      +{lastRoundScore.clueGiverPoints} pts
                    </span>
                    <div className="text-[10px] text-indigo-400/80">
                      {lastRoundScore.clueGiverProximityPoints} prox + {lastRoundScore.consensusBonus} consensus
                    </div>
                  </div>
                </div>

                {/* Clue-Giver Rationale Thought Bubble */}
                {lastRoundScore.clueReasoning && (
                  <div className="mt-2 text-xs italic text-indigo-200 bg-indigo-900/40 p-2 rounded-lg border border-indigo-700/50 flex items-start gap-1.5">
                    <span className="text-sm not-italic">💭</span>
                    <div className="leading-snug">
                      <span className="font-semibold text-indigo-300 not-italic">Clue Rationale: </span>
                      "{lastRoundScore.clueReasoning}"
                    </div>
                  </div>
                )}
              </div>

              {/* Guessers with Thought Bubbles */}
              {Object.entries(lastRoundScore.guesserPoints).map(([pid, pts]) => {
                const p = players.find(x => x.id === pid);
                const gVal = lastRoundScore.guesses[pid];
                const scoreInfo = calculateGuesserScore(gVal, secretTarget);
                const reasonText = lastRoundScore.reasonings?.[pid];
                const proxPts = lastRoundScore.guesserProximityPoints?.[pid] ?? scoreInfo.points;

                return (
                  <div key={pid} className="flex flex-col p-2.5 rounded-xl bg-slate-800/50 border border-slate-700/40">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span>{p?.avatar || '👤'}</span>
                        <span className="text-sm text-slate-200 font-medium">
                          {p?.name}
                          {p?.isBot && (
                            <span className="text-[10px] ml-1.5 px-1 py-0.2 rounded bg-slate-700 text-indigo-300 font-mono">
                              BOT
                            </span>
                          )}
                        </span>
                        <span className="text-xs text-slate-400 font-mono">({gVal})</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs px-2 py-0.5 rounded bg-slate-700 text-slate-300">
                          {scoreInfo.label}
                        </span>
                        <div className="text-right">
                          <span className="text-sm font-mono font-bold text-emerald-400">
                            +{pts} pts
                          </span>
                          <div className="text-[10px] text-slate-400">
                            {proxPts} prox + {lastRoundScore.consensusBonus} bonus
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Reasoning Thought Bubble */}
                    {reasonText && (
                      <div className="mt-2 text-xs italic text-indigo-300 bg-indigo-950/60 p-2 rounded-lg border border-indigo-800/50 flex items-start gap-1.5">
                        <span className="text-sm not-italic">💭</span>
                        <span className="leading-snug">"{reasonText}"</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Host Next Round Button */}
            {isHost && (
              <button
                type="button"
                onClick={() => dispatchSpectrumAction({ type: 'NEXT_ROUND' })}
                className="w-full mt-4 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-base shadow-lg shadow-indigo-600/30 active:scale-98 transition"
              >
                Next Round ➔
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
