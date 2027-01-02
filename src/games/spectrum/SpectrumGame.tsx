import React, { useState, useEffect } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowRight,
  CheckCircle2,
  Crosshair,
  Dices,
  Lock,
  MessageSquareQuote,
  RefreshCw,
  Send,
  Trophy,
  Zap
} from 'lucide-react';
import { useNetwork } from '../../network/NetworkContext';
import { RadialDial } from './RadialDial';
import { ChaosFillButton } from '../../components/common/ChaosFillButton';
import { audio } from '../../utils/audioService';
import { calculateGuesserScore } from './spectrumLogic';
import { botService } from '../../services/botService';

export const SpectrumGame: React.FC = () => {
  const {
    spectrumState,
    localPlayer,
    players,
    canControlLobby,
    roomSettings,
    dispatchSpectrumAction
  } = useNetwork();

  const [localGuess, setLocalGuess] = useState<number>(50);
  const [clueInput, setClueInput] = useState<string>('');
  const [clueReasoningInput, setClueReasoningInput] = useState<string>('');
  const [revealCountdown, setRevealCountdown] = useState<number>(30);

  if (!spectrumState) {
    return (
      <div className="flex flex-col items-center justify-center p-10 font-mono text-sm text-[#dce8e3]">
        <p>Setting up Spectrum board...</p>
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
            origin: { y: 0.6 },
            colors: ['#d9a441', '#c96a42', '#3f7e7d', '#faf6ec']
          });
        }, 500);
      }
    }
  }, [phase, roundHistory]);

  useEffect(() => {
    if (phase === 'WAITING_FOR_CLUE') {
      setClueInput('');
      setClueReasoningInput('');
    }
  }, [phase]);

  // Display countdown during REVEAL (host runs the actual 30s auto-advance timer)
  useEffect(() => {
    if (phase !== 'REVEAL') {
      setRevealCountdown(30);
      return;
    }
    setRevealCountdown(30);
    const id = setInterval(() => {
      setRevealCountdown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [phase, roundNumber]);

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

  const handleChaosClue = async () => {
    const result = await botService.generateSpectrumClue(
      'chaos',
      { left: currentCard?.left || '', right: currentCard?.right || '' },
      secretTarget
    );
    audio.playLockIn();
    dispatchSpectrumAction({
      type: 'SUBMIT_CLUE',
      clue: result.clue,
      reasoning: result.reasoning
    });
  };

  const handleChaosGuess = (targetPlayerId?: string) => {
    const pid = targetPlayerId || localPlayer?.id;
    if (!pid) return;
    const result = botService.generateChaosGuess();
    if (pid === localPlayer?.id) {
      setLocalGuess(result.guess);
    }
    audio.playLockIn();
    dispatchSpectrumAction({
      type: 'LOCK_IN_GUESS',
      playerId: pid,
      guess: result.guess,
      reasoning: result.reasoning
    });
  };

  const handleChaosFillWaitingGuessers = (offlineOnly = false) => {
    players
      .filter(
        (p) =>
          (p.role === 'player' || p.isBot) &&
          p.id !== currentClueGiverId &&
          !guesses[p.id]?.lockedIn &&
          (!offlineOnly || (!p.isBot && !p.connected))
      )
      .forEach((p) => {
        const result = botService.generateChaosGuess();
        dispatchSpectrumAction({
          type: 'LOCK_IN_GUESS',
          playerId: p.id,
          guess: result.guess,
          reasoning: result.reasoning
        });
      });
  };

  const lastRoundScore = roundHistory[0];
  const playablePlayers = players.filter((p) => p.role === 'player' || p.isBot);
  const totalRounds = Math.max(6, playablePlayers.length * 2);
  const isFinalRound = roundNumber >= totalRounds;
  const leader = playablePlayers
    .map((p) => ({ p, total: scores[p.id] || 0 }))
    .sort((a, b) => b.total - a.total)[0];

  return (
    <div className="flex flex-col items-center w-full max-w-3xl mx-auto px-4 py-5 md:py-7 gap-5">
      {/* Cream Scoreboard Rail */}
      <div className="card-rail w-full px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5 font-display text-lg font-extrabold tracking-wider">
          <span className="bg-[#1f2022] text-[#faf6ec] font-mono text-[11px] px-2 py-0.5 rounded">
            RD {String(roundNumber).padStart(2, '0')} / {String(totalRounds).padStart(2, '0')}
          </span>
          <span className="text-[#c96a42]">SPECTRUM</span>
          <span className="opacity-30">&bull;</span>
          <span className="font-mono text-[11px] font-semibold text-[#5b564b] uppercase">
            Clue-Giver: <strong className="text-[#1f2022]">{clueGiverPlayer?.name || 'Unknown'}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2 font-mono text-xs font-bold">
          <span className="text-[#5b564b] uppercase text-[10px]">Your Score</span>
          <span className="w-9 h-9 rounded-full bg-[#d9a441] border-2 border-[#2b1e14] flex items-center justify-center text-sm shadow-[inset_0_-2px_0_rgba(0,0,0,0.2)]">
            {scores[localPlayer?.id || ''] || 0}
          </span>
        </div>
      </div>

      {/* Split Pole + Clue Card */}
      {currentCard && (
        <div className="w-full max-w-2xl grid grid-cols-2 sm:grid-cols-[1fr_1.35fr_1fr] items-stretch drop-shadow-[0_8px_16px_rgba(0,0,0,0.32)]">
          <div className="bg-[#264247] text-[#f6efe1] border-[2.5px] border-[#16282c] sm:border-r-0 rounded-l-lg sm:rounded-r-none rounded-tr-none p-3.5 md:p-4 flex flex-col justify-center items-center text-center">
            <span className="font-mono text-[9px] uppercase tracking-widest text-[#9ab8bd] mb-0.5">
              0 &bull; Left Pole
            </span>
            <span className="font-display text-2xl md:text-3xl font-extrabold leading-tight tracking-wide uppercase">
              {currentCard.left}
            </span>
          </div>

          <div className="col-span-2 sm:col-span-1 order-first sm:order-none bg-[#faf6ec] text-[#1f2022] border-[2.5px] border-[#2b1e14] rounded-lg sm:rounded-md px-4 py-3.5 flex flex-col justify-center items-center text-center shadow-[inset_0_-4px_0_#dfd4bd] z-10 mb-2 sm:mb-0 sm:scale-[1.04]">
            <span className="font-mono text-[9px] uppercase tracking-widest text-[#7a7160] mb-0.5">
              {phase === 'WAITING_FOR_CLUE' ? 'Composing Clue' : `Clue from ${clueGiverPlayer?.name || 'Host'}`}
            </span>
            <span className="font-display text-2xl md:text-3xl font-extrabold leading-tight tracking-wide uppercase">
              {clue ? `"${clue}"` : '— — —'}
            </span>
          </div>

          <div className="bg-[#c96a42] text-[#fffaf0] border-[2.5px] border-[#753820] sm:border-l-0 rounded-r-lg sm:rounded-l-none rounded-tl-none p-3.5 md:p-4 flex flex-col justify-center items-center text-center">
            <span className="font-mono text-[9px] uppercase tracking-widest text-[#fae1d4] mb-0.5">
              100 &bull; Right Pole
            </span>
            <span className="font-display text-2xl md:text-3xl font-extrabold leading-tight tracking-wide uppercase">
              {currentCard.right}
            </span>
          </div>
        </div>
      )}

      {/* ==================== PHASE 1: WAITING FOR CLUE ==================== */}
      {phase === 'WAITING_FOR_CLUE' && (
        <div className="w-full flex flex-col items-center">
          {isClueGiver ? (
            <div className="card-print-lg bg-[#faf6ec] w-full max-w-2xl p-5 md:p-6 flex flex-col items-center">
              <div className="inline-flex items-center gap-2 bg-[#c83e2b] text-[#faf6ec] border-2 border-[#1f2022] shadow-[2px_2px_0_#1f2022] px-3.5 py-1 rounded font-mono text-xs font-bold mb-3">
                <Crosshair className="w-4 h-4" />
                <span>SECRET TARGET: {secretTarget} / 100</span>
              </div>

              <p className="text-sm text-[#3d3a33] text-center mb-1 max-w-lg">
                Give a <strong>2 to 5 word noun phrase</strong> showing where this lands between{' '}
                <strong className="text-[#264247]">{currentCard?.left}</strong> and{' '}
                <strong className="text-[#a84f2b]">{currentCard?.right}</strong>.
              </p>
              <p className="font-mono text-[11px] text-[#6d6759] text-center mb-3 max-w-lg">
                No pole words or synonyms. Be specific (e.g. &ldquo;A Shark&rdquo;, &ldquo;A Purring Kitten&rdquo;, &ldquo;Roast Turkey&rdquo;).
              </p>

              <RadialDial
                value={secretTarget}
                target={secretTarget}
                showVisor={false}
                disabled={true}
                className="my-2"
              />

              <form onSubmit={handleClueSubmit} className="w-full max-w-md mt-4 flex flex-col gap-3">
                <input
                  type="text"
                  value={clueInput}
                  onChange={(e) => setClueInput(e.target.value)}
                  placeholder="e.g. A Shark, A Purring Kitten..."
                  maxLength={50}
                  className="input-print w-full px-4 py-3 text-lg font-bold text-center"
                />

                <input
                  type="text"
                  value={clueReasoningInput}
                  onChange={(e) => setClueReasoningInput(e.target.value)}
                  placeholder="Optional secret rationale (shown on reveal)"
                  maxLength={120}
                  className="input-print w-full px-3.5 py-2 font-mono text-xs text-center"
                />

                <div className="flex gap-2.5 flex-wrap">
                  {spectrumState.redrawsUsed < 1 && (
                    <button
                      type="button"
                      onClick={() => dispatchSpectrumAction({ type: 'REDRAW_CARD' })}
                      className="btn-stamp bg-[#ede5d4] text-[#1f2022] px-4 py-3 text-sm flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>Redraw</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleChaosClue}
                    className="font-mono text-[11px] font-semibold text-[#7a7160] hover:text-[#8d2416] px-2.5 py-2 rounded border border-dashed border-[#b8ae99] hover:border-[#c83e2b] flex items-center gap-1.5 transition"
                    title="Send a random chaos clue instead"
                  >
                    <Dices className="w-3.5 h-3.5" />
                    <span>Answer for me</span>
                  </button>
                  <button
                    type="submit"
                    disabled={!clueInput.trim()}
                    className="btn-stamp flex-1 py-3 bg-[#c96a42] text-[#fffaf0] text-lg flex items-center justify-center gap-2"
                  >
                    <Send className="w-4 h-4" />
                    <span>Send Clue</span>
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="card-print-lg bg-[#faf6ec] w-full max-w-md p-8 text-center my-4">
              <div className="w-14 h-14 mx-auto mb-3 rounded-full border-2 border-[#1f2022] bg-[#e7decb] flex items-center justify-center text-3xl animate-bounce shadow-[2px_2px_0_#1f2022]">
                {clueGiverPlayer?.avatar || '?'}
              </div>
              <h3 className="font-display text-3xl font-extrabold uppercase tracking-wide text-[#1f2022] mb-1">
                {clueGiverPlayer?.name} is thinking
              </h3>
              <p className="font-mono text-xs text-[#5b564b]">
                Target is hidden under the visor. Stand by to turn the dial.
              </p>
              {canControlLobby && (
                <ChaosFillButton
                  offlineCount={clueGiverPlayer && !clueGiverPlayer.isBot && !clueGiverPlayer.connected ? 1 : 0}
                  onlineCount={clueGiverPlayer && !clueGiverPlayer.isBot && !clueGiverPlayer.connected ? 0 : 1}
                  phaseKey={`spec-clue-${roundNumber}`}
                  onFillOffline={handleChaosClue}
                  onFillAll={handleChaosClue}
                  className="mt-4"
                />
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================== PHASE 2: GUESSING ==================== */}
      {phase === 'GUESSING' && (
        <div className="w-full flex flex-col items-center gap-5">
          {isClueGiver ? (
            <div className="w-full max-w-2xl flex flex-col items-center gap-4">
              <div className="font-mono text-xs uppercase tracking-widest text-[#d7e5df] bg-[#162b26] border border-[#52786f] px-4 py-1.5 rounded-full">
                Locked In: <strong className="text-[#f6efe1]">{lockedCount} / {activeGuessers.length}</strong> players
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

              {canControlLobby && (
                <div className="flex items-center gap-2.5 flex-wrap justify-center">
                  {(() => {
                    const waitingGuessers = players.filter(
                      (p) =>
                        (p.role === 'player' || p.isBot) &&
                        p.id !== currentClueGiverId &&
                        !guesses[p.id]?.lockedIn
                    );
                    const offlineGuessers = waitingGuessers.filter((p) => !p.isBot && !p.connected).length;
                    const onlineGuessers = Math.max(0, waitingGuessers.length - offlineGuessers);
                    return (
                      <ChaosFillButton
                        offlineCount={offlineGuessers}
                        onlineCount={onlineGuessers}
                        phaseKey={`spec-guess-${roundNumber}`}
                        onFillOffline={() => handleChaosFillWaitingGuessers(true)}
                        onFillAll={() => handleChaosFillWaitingGuessers(false)}
                      />
                    );
                  })()}
                  <button
                    type="button"
                    onClick={() => dispatchSpectrumAction({ type: 'TRIGGER_REVEAL' })}
                    className="btn-stamp bg-[#d9a441] text-[#1f2022] px-6 py-2.5 text-base flex items-center gap-2"
                  >
                    <Zap className="w-4 h-4" />
                    <span>Force Reveal Early</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="w-full max-w-2xl flex flex-col items-center gap-5">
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

              <div className="w-full max-w-md flex flex-col items-center gap-3">
                {/* Compact wooden pawn status row */}
                <div className="flex flex-wrap items-center justify-center gap-3">
                  {activeGuessers.map((p) => {
                    const locked = !!guesses[p.id]?.lockedIn;
                    return (
                      <div
                        key={p.id}
                        className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#e4efe9]"
                      >
                        <span
                          className="w-4 h-4 rounded-full border-[1.5px] border-[#1f2022] shadow"
                          style={{ backgroundColor: locked ? p.color : '#2c4c45' }}
                        />
                        <span className={locked ? 'font-bold text-[#f6efe1]' : 'opacity-70'}>
                          {p.name}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {hasLockedIn ? (
                  <div className="card-print bg-[#e8f2ee] w-full p-4 text-center">
                    <div className="font-display text-2xl font-extrabold uppercase text-[#1f4d43] flex items-center justify-center gap-2">
                      <CheckCircle2 className="w-5 h-5" />
                      <span>Locked In at {localGuess}</span>
                    </div>
                    <div className="font-mono text-[11px] text-[#356358] mt-1">
                      Waiting for remaining players ({lockedCount} / {activeGuessers.length})
                    </div>
                  </div>
                ) : (
                  <div className="w-full flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={handleLockIn}
                      className="btn-stamp w-full py-3.5 bg-[#c96a42] text-[#fffaf0] text-xl flex items-center justify-center gap-2"
                    >
                      <Lock className="w-5 h-5" />
                      <span>Lock In Guess ({localGuess})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleChaosGuess()}
                      className="self-center font-mono text-[11px] font-semibold text-[#d7e5df]/80 hover:text-[#faf6ec] px-3 py-1 rounded border border-dashed border-[#52786f] inline-flex items-center gap-1.5 transition"
                      title="Submit a random chaos guess for me"
                    >
                      <Dices className="w-3.5 h-3.5" />
                      <span>Answer for me</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== PHASE 3: REVEAL ==================== */}
      {phase === 'REVEAL' && lastRoundScore && (
        <div className="w-full flex flex-col items-center gap-5 animate-fade-in">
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

          <div className="card-print-lg bg-[#faf6ec] w-full max-w-xl p-5">
            {/* Score Summary Strip */}
            <div className="grid grid-cols-4 gap-2 border-b-2 border-dashed border-[#c9bfa9] pb-4 mb-4 text-center">
              <div>
                <span className="font-mono text-[10px] uppercase text-[#6d6759] block">Target</span>
                <span className="font-mono text-2xl font-bold text-[#c83e2b]">{secretTarget}</span>
              </div>
              <div>
                <span className="font-mono text-[10px] uppercase text-[#6d6759] block">Avg</span>
                <span className="font-mono text-2xl font-bold text-[#2b5b6c]">{lastRoundScore.meanGuess}</span>
              </div>
              <div>
                <span className="font-mono text-[10px] uppercase text-[#6d6759] block">Spread</span>
                <span className="font-mono text-2xl font-bold text-[#b8811d]">±{lastRoundScore.stdDev}</span>
              </div>
              <div>
                <span className="font-mono text-[10px] uppercase text-[#6d6759] block">Consensus</span>
                <span
                  className={`font-mono text-2xl font-bold ${
                    lastRoundScore.consensusBonus > 0 ? 'text-[#2b6c5a]' : 'text-[#8c8473]'
                  }`}
                >
                  +{lastRoundScore.consensusBonus}
                </span>
              </div>
            </div>

            <h4 className="font-mono text-[10px] uppercase tracking-widest font-bold text-[#6d6759] mb-2.5">
              Round Points Awarded
            </h4>

            <div className="flex flex-col gap-2.5 max-h-64 overflow-y-auto pr-1">
              {/* Clue-Giver Score Row */}
              <div className="p-3 rounded-md bg-[#ede5d4] border-2 border-[#1f2022]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-7 h-7 rounded-full border-[1.5px] border-[#1f2022] bg-[#faf6ec] flex items-center justify-center text-sm shrink-0">
                      {clueGiverPlayer?.avatar || '?'}
                    </span>
                    <span className="text-sm font-bold text-[#1f2022] truncate">
                      {clueGiverPlayer?.name}{' '}
                      <span className="font-mono text-[10px] uppercase text-[#5b564b]">(Clue-Giver)</span>
                    </span>
                    {clueGiverPlayer?.isBot && (
                      <span className="stamp-badge text-[9px] bg-[#1f2022] text-[#faf6ec] px-1.5 py-0.5">BOT</span>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono text-sm font-bold text-[#1f2022]">
                      +{lastRoundScore.clueGiverPoints} pts
                    </span>
                    <div className="font-mono text-[10px] text-[#5b564b]">
                      {lastRoundScore.clueGiverProximityPoints} + {lastRoundScore.consensusBonus} bonus
                    </div>
                  </div>
                </div>

                {lastRoundScore.clueReasoning && (
                  <div className="mt-2 p-2 rounded bg-[#faf6ec] border border-[#b8ae99] font-mono text-[11px] text-[#3d3a33] flex items-start gap-1.5">
                    <MessageSquareQuote className="w-3.5 h-3.5 text-[#c96a42] shrink-0 mt-0.5" />
                    <span>
                      <strong>Rationale:</strong> &ldquo;{lastRoundScore.clueReasoning}&rdquo;
                    </span>
                  </div>
                )}
              </div>

              {/* Guesser Rows */}
              {Object.entries(lastRoundScore.guesserPoints).map(([pid, pts]) => {
                const p = players.find(x => x.id === pid);
                const gVal = lastRoundScore.guesses[pid];
                const scoreInfo = calculateGuesserScore(gVal, secretTarget);
                const reasonText = lastRoundScore.reasonings?.[pid];
                const proxPts = lastRoundScore.guesserProximityPoints?.[pid] ?? scoreInfo.points;

                return (
                  <div key={pid} className="p-3 rounded-md bg-[#fffdf8] border-[1.5px] border-[#b8ae99]">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-7 h-7 rounded-full border-[1.5px] border-[#1f2022] flex items-center justify-center text-sm shrink-0"
                          style={{ backgroundColor: `${p?.color || '#3f7e7d'}35` }}
                        >
                          {p?.avatar || '?'}
                        </span>
                        <span className="text-sm font-bold text-[#1f2022] truncate">{p?.name}</span>
                        {p?.isBot && (
                          <span className="stamp-badge text-[9px] bg-[#1f2022] text-[#faf6ec] px-1.5 py-0.5">BOT</span>
                        )}
                        <span className="font-mono text-xs text-[#5b564b]">({gVal})</span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="stamp-badge text-[9px] bg-[#e7decb] border border-[#1f2022] px-1.5 py-0.5 hidden sm:inline">
                          {scoreInfo.label}
                        </span>
                        <div className="text-right">
                          <span className="font-mono text-sm font-bold text-[#2b6c5a]">+{pts} pts</span>
                          <div className="font-mono text-[10px] text-[#6d6759]">
                            {proxPts} + {lastRoundScore.consensusBonus}
                          </div>
                        </div>
                      </div>
                    </div>

                    {reasonText && (
                      <div className="mt-2 p-2 rounded bg-[#f3ede0] border border-dashed border-[#b8ae99] font-mono text-[11px] text-[#3d3a33] flex items-start gap-1.5">
                        <MessageSquareQuote className="w-3.5 h-3.5 text-[#3f7e7d] shrink-0 mt-0.5" />
                        <span>&ldquo;{reasonText}&rdquo;</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Cumulative Total Standings (useful for phone-only play with no TV) */}
            <div className="mt-4 pt-3 border-t-2 border-dashed border-[#c9bfa9]">
              <h4 className="font-mono text-[10px] uppercase tracking-widest font-bold text-[#6d6759] mb-2 flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-[#c58b2a]" />
                <span>Total Standings</span>
              </h4>
              <div className="flex flex-wrap gap-2">
                {players
                  .filter(p => p.role === 'player' || p.isBot)
                  .map(p => ({ p, total: scores[p.id] || 0 }))
                  .sort((a, b) => b.total - a.total)
                  .map(({ p, total }, idx) => (
                    <div
                      key={p.id}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border-[1.5px] font-mono text-xs ${
                        idx === 0
                          ? 'bg-[#d9a441]/30 border-[#1f2022] font-bold text-[#1f2022]'
                          : 'bg-[#ede5d4] border-[#b8ae99] text-[#3d3a33]'
                      }`}
                    >
                      <span className="opacity-60">#{idx + 1}</span>
                      <span>{p.avatar}</span>
                      <span className="max-w-[90px] truncate">{p.name}</span>
                      <strong className="ml-0.5">{total}</strong>
                    </div>
                  ))}
              </div>
            </div>

            {isFinalRound && leader && (
              <div className="mt-4 p-3 rounded-md bg-[#d9a441]/30 border-2 border-[#1f2022] text-center">
                <div className="font-mono text-[10px] uppercase tracking-widest font-bold text-[#6d4f12]">
                  Final Round Complete &bull; High Score Wins
                </div>
                <div className="font-display text-2xl font-extrabold uppercase text-[#1f2022] mt-0.5">
                  {leader.p.avatar} {leader.p.name} Leads With {leader.total} pts!
                </div>
              </div>
            )}

            <div className="mt-4 flex flex-col gap-2">
              {canControlLobby ? (
                isFinalRound ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => dispatchSpectrumAction({ type: 'RESET_GAME' })}
                      className="btn-stamp flex-1 py-3 bg-[#d9a441] text-[#1f2022] text-lg"
                    >
                      Play Again
                    </button>
                    <button
                      type="button"
                      onClick={() => dispatchSpectrumAction({ type: 'NEXT_ROUND' })}
                      className="btn-stamp px-4 py-3 bg-[#ede5d4] text-[#1f2022] text-sm"
                    >
                      Overtime ({revealCountdown}s)
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => dispatchSpectrumAction({ type: 'NEXT_ROUND' })}
                    className="btn-stamp w-full py-3 bg-[#d9a441] text-[#1f2022] text-xl flex items-center justify-center gap-2"
                  >
                    <span>Next Round ({revealCountdown}s)</span>
                    <ArrowRight className="w-5 h-5" />
                  </button>
                )
              ) : (
                <div className="text-center font-mono text-[11px] text-[#5b564b] py-1.5">
                  Next round starting in <strong>{revealCountdown}s</strong>...
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
