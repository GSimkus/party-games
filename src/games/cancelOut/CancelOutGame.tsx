import React, { useState, useEffect } from 'react';
import confetti from 'canvas-confetti';
import { ArrowRight, Check, Dices, RotateCcw, Sparkles, Trophy, X } from 'lucide-react';
import { useNetwork } from '../../network/NetworkContext';
import { pickChaosCancelOutHint } from './cancelOutLogic';
import { audio } from '../../utils/audioService';
import { ChaosFillButton } from '../../components/common/ChaosFillButton';

export const CancelOutGame: React.FC = () => {
  const {
    cancelOutState,
    localPlayer,
    players,
    canControlLobby,
    dispatchCancelOutAction
  } = useNetwork();

  const [hintInput, setHintInput] = useState('');
  const [guessInput, setGuessInput] = useState('');
  const [revealedCount, setRevealedCount] = useState(0);

  useEffect(() => {
    setHintInput('');
    setGuessInput('');
    if (cancelOutState?.phase === 'CANCEL_REVEAL') {
      setRevealedCount(0);
    } else if (cancelOutState) {
      setRevealedCount(cancelOutState.evaluatedHints.length);
    }
  }, [cancelOutState?.roundNumber, cancelOutState?.phase]);

  // One-at-a-time dramatic hint reveal during CANCEL_REVEAL
  useEffect(() => {
    if (cancelOutState?.phase !== 'CANCEL_REVEAL') return;
    if (revealedCount >= cancelOutState.evaluatedHints.length) return;
    const t = setTimeout(() => {
      audio.playTick();
      setRevealedCount((c) => c + 1);
    }, 520);
    return () => clearTimeout(t);
  }, [cancelOutState?.phase, cancelOutState?.evaluatedHints.length, revealedCount]);

  useEffect(() => {
    if (cancelOutState?.phase === 'GAME_OVER') {
      audio.playFanfare();
      confetti({
        particleCount: 100,
        spread: 75,
        origin: { y: 0.6 },
        colors: ['#f59e0b', '#e05a47', '#2dd4bf', '#fef3c7']
      });
    }
  }, [cancelOutState?.phase]);

  if (!cancelOutState) {
    return (
      <div className="p-10 font-mono text-sm text-[#fef3c7] opacity-80">
        Warming up the pachinko parlor...
      </div>
    );
  }

  const {
    phase,
    roundNumber,
    totalRounds,
    playerOrder,
    currentGuesserId,
    targetWord,
    submittedHints,
    evaluatedHints,
    guess,
    lastSuccess,
    score
  } = cancelOutState;

  const myId = localPlayer?.id || '';
  const isGuesser = myId === currentGuesserId;
  const guesserName = players.find((p) => p.id === currentGuesserId)?.name || 'Guesser';
  const hintGivers = playerOrder.filter((id) => id !== currentGuesserId);
  const myHint = submittedHints[myId];

  const handleSubmitHint = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = hintInput.trim().split(/\s+/)[0] || '';
    if (!cleaned || myHint !== undefined) return;
    audio.playLockIn();
    dispatchCancelOutAction({ type: 'SUBMIT_HINT', playerId: myId, hint: cleaned });
  };

  const handleSubmitGuess = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guessInput.trim()) return;
    audio.playClueTransmit();
    dispatchCancelOutAction({ type: 'SUBMIT_GUESS', playerId: myId, guess: guessInput.trim() });
  };

  const handleChaosHint = () => {
    if (myHint !== undefined) return;
    const h = pickChaosCancelOutHint(targetWord);
    audio.playLockIn();
    dispatchCancelOutAction({ type: 'SUBMIT_HINT', playerId: myId, hint: h });
  };

  const handleChaosFillWaiting = (offlineOnly = false) => {
    if (phase === 'HINTING') {
      for (const id of hintGivers) {
        if (submittedHints[id] === undefined) {
          const p = players.find((pl) => pl.id === id);
          if (offlineOnly && p && (p.isBot || p.connected)) continue;
          dispatchCancelOutAction({
            type: 'SUBMIT_HINT',
            playerId: id,
            hint: pickChaosCancelOutHint(targetWord)
          });
        }
      }
    } else if (phase === 'GUESSING') {
      const guesser = players.find((pl) => pl.id === currentGuesserId);
      if (offlineOnly && guesser && (guesser.isBot || guesser.connected)) return;
      dispatchCancelOutAction({
        type: 'SUBMIT_GUESS',
        playerId: currentGuesserId,
        guess: Math.random() < 0.35 ? targetWord : 'PASS'
      });
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-4 py-5 md:py-7 flex flex-col gap-5 text-[#f6ecd4]">
      {/* Refined Retro TV Gameshow Stage Header */}
      <div className="flex justify-between px-2 -mb-2">
        {Array.from({ length: 12 }).map((_, i) => (
          <span
            key={i}
            className="w-2.5 h-2.5 rounded-full border border-[#8a6b22]"
            style={{
              background: i % 2 === 0 ? '#f3df9e' : '#e9c97a',
              boxShadow: '0 0 5px rgba(243,223,158,0.55)',
              opacity: i % 2 === 0 ? 1 : 0.78
            }}
          />
        ))}
      </div>

      <div className="rounded-xl border-[2.5px] border-[#c9a23f] bg-[#f6ecd4] text-[#1b2d4a] shadow-[0_3px_0_#8a6b22] px-5 py-3 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="font-display text-3xl md:text-4xl font-extrabold tracking-widest uppercase">
            ★ CANCEL-OUT ★
          </h1>
          <span className="font-mono text-xs font-bold uppercase px-2.5 py-0.5 rounded-full bg-[#1b2d4a] text-[#f6ecd4] border border-[#c9a23f]">
            RD {String(roundNumber).padStart(2, '0')} / {totalRounds}
          </span>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs font-bold uppercase">
          <span className="px-3 py-1 rounded-full bg-[#1b2d4a] border border-[#c9a23f] text-[#f6ecd4]">
            SCORE: {score} / {totalRounds}
          </span>
          <span className="opacity-85">Guesser: {guesserName}</span>
        </div>
      </div>

      {/* Warm Slate-Navy Studio Reveal Board */}
      <div className="rounded-2xl border-[3px] border-[#c9a23f] bg-[#142238] shadow-[inset_0_0_16px_rgba(0,0,0,0.45),6px_6px_0_#0b1220] p-5 md:p-7 flex flex-col items-center gap-6">
        {phase === 'GAME_OVER' ? (
          <div className="text-center py-4 flex flex-col items-center gap-3">
            <div className="w-16 h-16 rounded-full bg-[#f5c451] border-2 border-[#140b18] flex items-center justify-center shadow-[3px_3px_0_#140b18]">
              <Trophy className="w-8 h-8 text-[#140b18]" />
            </div>
            <h2 className="font-display text-4xl font-extrabold uppercase tracking-wider">
              Jackpot Complete: {score} / {totalRounds}
            </h2>
            <p className="font-mono text-xs opacity-80">
              {score >= Math.ceil(totalRounds * 0.75)
                ? 'Parlor legends!'
                : score >= Math.ceil(totalRounds * 0.5)
                ? 'Solid co-op run!'
                : 'Better luck next ball!'}
            </p>
            {canControlLobby && (
              <button
                type="button"
                onClick={() => dispatchCancelOutAction({ type: 'RESET_CANCEL_OUT' })}
                className="btn-stamp mt-2 px-6 py-2.5 bg-[#e05a47] text-[#fef3c7] text-lg inline-flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Play Again</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Target Word Banner (hidden from Guesser & Spectator Display until ROUND_REVEAL) */}
            {(!isGuesser && localPlayer?.role !== 'spectator_tv') || phase === 'ROUND_REVEAL' ? (
              <div className="px-6 py-2.5 rounded-lg border-[2.5px] border-[#c9a23f] bg-[#faf6ec] text-center shadow-[0_3px_0_#8a6b22]">
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#8a6b22] block">
                  The Secret Word Is...
                </span>
                <span className="font-display text-4xl font-extrabold tracking-widest uppercase text-[#1b2d4a]">
                  {targetWord}
                </span>
              </div>
            ) : (
              <div className="px-6 py-2.5 rounded-lg border-2 border-dashed border-[#c9a23f]/60 bg-[#1b2d4a]/70 text-center">
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#f3df9e] block">
                  {isGuesser ? 'Your Turn to Guess' : 'Secret Word Hidden'}
                </span>
                <span className="font-display text-3xl font-extrabold tracking-widest uppercase text-[#f6ecd4]/60">
                  ? ? ?
                </span>
              </div>
            )}

            {/* Phase: HINTING */}
            {phase === 'HINTING' && (
              <div className="w-full max-w-md flex flex-col items-center gap-4">
                <div className="flex flex-wrap justify-center gap-2 font-mono text-[11px]">
                  {hintGivers.map((id) => {
                    const p = players.find((pl) => pl.id === id);
                    const done = submittedHints[id] !== undefined;
                    return (
                      <span
                        key={id}
                        className={`px-2.5 py-1 rounded-full border ${
                          done
                            ? 'bg-[#1e6f68] border-[#5eead4] text-[#fef3c7]'
                            : 'bg-[#1a0f1f]/60 border-[#d9a441]/40 opacity-70'
                        }`}
                      >
                        {p?.name || 'Player'} {done ? '●' : '…'}
                      </span>
                    );
                  })}
                </div>

                {!isGuesser && localPlayer?.role !== 'spectator_tv' && myHint === undefined && (
                  <form onSubmit={handleSubmitHint} className="w-full flex flex-col gap-2.5">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={hintInput}
                        onChange={(e) => setHintInput(e.target.value)}
                        placeholder="Enter 1-word hint..."
                        maxLength={24}
                        className="input-print flex-1 px-3 py-2.5 text-sm font-mono font-bold bg-[#fef3c7] text-[#1f2022]"
                        required
                      />
                      <button
                        type="submit"
                        className="btn-stamp px-5 py-2.5 bg-[#e05a47] text-[#fef3c7] text-base"
                      >
                        LAUNCH
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={handleChaosHint}
                      className="btn-stamp self-center px-4 py-1.5 bg-[#fef3c7] text-[#1f2022] text-xs inline-flex items-center gap-1.5"
                    >
                      <Dices className="w-3.5 h-3.5" />
                      <span>Answer for me</span>
                    </button>
                  </form>
                )}

                {!isGuesser && myHint !== undefined && (
                  <span className="font-mono text-xs uppercase text-[#5eead4]">
                    Hint launched: &ldquo;{myHint}&rdquo; — waiting for teammates...
                  </span>
                )}

                {isGuesser && (
                  <span className="font-mono text-xs uppercase opacity-80 text-center">
                    Teammates are launching 1-word hints — cover your ears!
                  </span>
                )}

                {canControlLobby && (() => {
                  const waitingHintIds = hintGivers.filter((id) => submittedHints[id] === undefined);
                  const offlineHintCount = waitingHintIds.filter((id) => {
                    const p = players.find((pl) => pl.id === id);
                    return !p || (!p.isBot && !p.connected);
                  }).length;
                  const onlineHintCount = Math.max(0, waitingHintIds.length - offlineHintCount);
                  return (
                    <ChaosFillButton
                      offlineCount={offlineHintCount}
                      onlineCount={onlineHintCount}
                      phaseKey={`co-hint-${roundNumber}`}
                      onFillOffline={() => handleChaosFillWaiting(true)}
                      onFillAll={() => handleChaosFillWaiting(false)}
                    />
                  );
                })()}
              </div>
            )}

            {/* Phase: CANCEL_REVEAL (duplicates dropped!) */}
            {(phase === 'CANCEL_REVEAL' || phase === 'GUESSING' || phase === 'ROUND_REVEAL') && (
              <div className="w-full flex flex-col items-center gap-4">
                <div className="flex flex-wrap justify-center gap-3">
                  {evaluatedHints.map((h, idx) => {
                    const isHiddenStep = phase === 'CANCEL_REVEAL' && idx >= revealedCount;
                    // Cancelled cards are ALWAYS masked from both Guesser & Spectator Display until ROUND_REVEAL
                    const hideText =
                      phase !== 'ROUND_REVEAL' &&
                      h.cancelled &&
                      (isGuesser || localPlayer?.role === 'spectator_tv');
                    return (
                      <div
                        key={h.playerId}
                        className={`px-4 py-2.5 rounded-lg border-[2.5px] font-mono font-bold uppercase text-sm flex items-center gap-2 transition-all duration-300 shadow-[0_3px_0_rgba(0,0,0,0.35)] ${
                          isHiddenStep ? 'opacity-15 scale-90' : 'opacity-100 scale-100'
                        } ${
                          h.cancelled
                            ? 'bg-[#8f2d2b] border-[#e6b8b7] text-[#fff5f5] line-through'
                            : 'bg-[#f6ecd4] border-[#c9a23f] text-[#1b2d4a]'
                        }`}
                      >
                        {h.cancelled ? (
                          <X className="w-4 h-4 text-[#fecaca] shrink-0" strokeWidth={3} />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5 text-[#b45309] shrink-0" />
                        )}
                        <span>{isHiddenStep ? '•••' : hideText ? '???' : h.raw}</span>
                        <span className="text-[9px] opacity-65 no-underline">({h.playerName})</span>
                      </div>
                    );
                  })}
                </div>

                {phase === 'CANCEL_REVEAL' && canControlLobby && (
                  <button
                    type="button"
                    onClick={() => dispatchCancelOutAction({ type: 'START_GUESSING' })}
                    className="btn-stamp px-4 py-1.5 bg-[#f5c451]/90 text-[#140b18] text-xs font-mono inline-flex items-center gap-1.5 opacity-85 hover:opacity-100"
                  >
                    <span>Skip Reveal</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}

                {phase === 'GUESSING' && isGuesser && (
                  <form onSubmit={handleSubmitGuess} className="w-full max-w-md flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={guessInput}
                      onChange={(e) => setGuessInput(e.target.value)}
                      placeholder="Guess the secret word..."
                      className="input-print flex-1 min-w-[180px] px-3 py-2.5 text-sm font-mono font-bold bg-[#fef3c7] text-[#1f2022]"
                      required
                    />
                    <button
                      type="submit"
                      className="btn-stamp px-5 py-2.5 bg-[#2dd4bf] text-[#140b18] text-base"
                    >
                      GUESS
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        audio.playTick();
                        dispatchCancelOutAction({
                          type: 'SUBMIT_GUESS',
                          playerId: localPlayer?.id || '',
                          guess: 'PASS'
                        });
                      }}
                      className="btn-stamp px-4 py-2.5 bg-[#fef3c7]/85 text-[#1f2022] text-sm font-mono"
                      title="Skip this round cleanly"
                    >
                      PASS
                    </button>
                  </form>
                )}

                {phase === 'GUESSING' && !isGuesser && (
                  <div className="flex flex-col items-center gap-2">
                    <span className="font-mono text-xs uppercase opacity-80">
                      Waiting for {guesserName} to guess...
                    </span>
                    {canControlLobby && (() => {
                      const guesser = players.find((pl) => pl.id === currentGuesserId);
                      const isOffline = !guesser || (!guesser.isBot && !guesser.connected);
                      return (
                        <ChaosFillButton
                          offlineCount={isOffline ? 1 : 0}
                          onlineCount={isOffline ? 0 : 1}
                          phaseKey={`co-guess-${roundNumber}`}
                          onFillOffline={() => handleChaosFillWaiting(true)}
                          onFillAll={() => handleChaosFillWaiting(false)}
                        />
                      );
                    })()}
                  </div>
                )}

                {phase === 'ROUND_REVEAL' && (
                  <div className="flex flex-col items-center gap-3">
                    <div
                      className={`stamp-badge px-4 py-1.5 text-sm inline-flex items-center gap-2 ${
                        lastSuccess ? 'bg-[#1e6f68] text-[#fef3c7]' : 'bg-[#e05a47] text-[#fef3c7]'
                      }`}
                    >
                      {lastSuccess ? <Check className="w-4 h-4" strokeWidth={3} /> : <X className="w-4 h-4" strokeWidth={3} />}
                      <span>
                        {guesserName} guessed &ldquo;{guess}&rdquo; — {lastSuccess ? 'NAILED IT (+1)!' : 'MISSED!'}
                      </span>
                    </div>
                    {canControlLobby && (
                      <button
                        type="button"
                        onClick={() => dispatchCancelOutAction({ type: 'NEXT_ROUND' })}
                        className="btn-stamp px-6 py-2.5 bg-[#f5c451] text-[#140b18] text-lg inline-flex items-center gap-2"
                      >
                        <span>{roundNumber >= totalRounds ? 'Final Score' : 'Next Ball'}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
