import React, { useState, useEffect } from 'react';
import confetti from 'canvas-confetti';
import { useNetwork } from '../../network/NetworkContext';
import { CipherBoard } from './CipherBoard';
import { audio } from '../../utils/audioService';
import { TeamId } from '../../types/cipher';

export const CipherGame: React.FC = () => {
  const {
    cipherState,
    localPlayer,
    players,
    isHost,
    dispatchCipherAction
  } = useNetwork();

  const [clueInputs, setClueInputs] = useState<[string, string, string]>(['', '', '']);
  const [guessDigits, setGuessDigits] = useState<[number, number, number]>([1, 2, 3]);

  const {
    phase,
    roundNumber,
    activeTeamTurn,
    whiteTeam,
    blackTeam,
    currentTurn,
    history,
    winner,
    winReason
  } = cipherState || {
    phase: 'ENCRYPTING',
    roundNumber: 1,
    activeTeamTurn: 'white' as TeamId,
    whiteTeam: { keywords: { 1: '', 2: '', 3: '', 4: '' }, interceptionTokens: 0, miscommunicationTokens: 0, clueHistory: {}, opponentNotes: {} },
    blackTeam: { keywords: { 1: '', 2: '', 3: '', 4: '' }, interceptionTokens: 0, miscommunicationTokens: 0, clueHistory: {}, opponentNotes: {} },
    currentTurn: null,
    history: [],
    winner: null,
    winReason: undefined
  };

  useEffect(() => {
    if (phase === 'ENCRYPTING') {
      setClueInputs(['', '', '']);
    }
  }, [phase, roundNumber, activeTeamTurn]);

  useEffect(() => {
    if (phase === 'GAME_OVER' && winner) {
      audio.playFanfare();
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 }
      });
    }
  }, [phase, winner]);

  if (!cipherState) {
    return (
      <div className="flex flex-col items-center justify-center p-8 text-slate-400">
        <p>Initializing Cipher Game...</p>
      </div>
    );
  }

  const myTeam: TeamId = localPlayer?.team || 'white';
  const myTeamState = myTeam === 'white' ? whiteTeam : blackTeam;
  const isMyTeamTurn = activeTeamTurn === myTeam;
  const isEncryptor = localPlayer?.id === currentTurn?.encryptorId;
  const activeEncryptorPlayer = players.find(p => p.id === currentTurn?.encryptorId);

  const handleCluesSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (clueInputs.some(c => !c.trim())) return;
    audio.playLockIn();
    dispatchCipherAction({
      type: 'SUBMIT_CLUES',
      clues: [clueInputs[0].trim(), clueInputs[1].trim(), clueInputs[2].trim()]
    });
  };

  const handleGuessSubmit = (isIntercept: boolean) => {
    audio.playLockIn();
    if (isIntercept) {
      dispatchCipherAction({
        type: 'SUBMIT_INTERCEPT_GUESS',
        guess: guessDigits
      });
    } else {
      dispatchCipherAction({
        type: 'SUBMIT_DECRYPT_GUESS',
        guess: guessDigits
      });
    }
  };

  const handleUpdateNote = (team: TeamId, slot: number, note: string) => {
    dispatchCipherAction({
      type: 'UPDATE_OPPONENT_NOTE',
      team,
      slot,
      note
    });
  };

  return (
    <div className="flex flex-col items-center w-full max-w-5xl mx-auto px-4 py-6">
      {/* Game Status Header */}
      <div className="w-full flex items-center justify-between mb-4 bg-slate-900/60 backdrop-blur px-4 py-2.5 rounded-xl border border-slate-800">
        <div className="flex items-center gap-3">
          <span className="text-xs uppercase tracking-wider font-bold text-amber-400 bg-amber-950/60 px-2.5 py-0.5 rounded border border-amber-800">
            Round {roundNumber}
          </span>
          <span className="text-xs text-slate-300">
            Active Turn:{' '}
            <strong className="text-white uppercase font-bold">
              {activeTeamTurn} Team
            </strong>{' '}
            (Encryptor: {activeEncryptorPlayer?.name || 'Assigned'})
          </span>
        </div>
        <div className="text-xs text-slate-400">
          Your Team: <strong className="text-white uppercase font-bold">{myTeam}</strong>
        </div>
      </div>

      {/* Side-by-Side Team Boards */}
      <div className="w-full flex flex-col md:flex-row gap-4 mb-6">
        <CipherBoard
          team="white"
          teamName="White Team"
          isMyTeam={myTeam === 'white'}
          state={whiteTeam}
          onUpdateNote={(slot, note) => handleUpdateNote('white', slot, note)}
        />
        <CipherBoard
          team="black"
          teamName="Black Team"
          isMyTeam={myTeam === 'black'}
          state={blackTeam}
          onUpdateNote={(slot, note) => handleUpdateNote('black', slot, note)}
        />
      </div>

      {/* Game Over Banner */}
      {phase === 'GAME_OVER' && (
        <div className="w-full max-w-lg bg-gradient-to-r from-amber-900/80 to-slate-900 border-2 border-amber-500 p-6 rounded-2xl text-center shadow-2xl animate-fade-in my-4">
          <div className="text-4xl mb-2">🏆</div>
          <h2 className="text-2xl font-black text-amber-300 uppercase tracking-wide">
            {winner === 'tie' ? 'Game Tied!' : `${winner} Team Wins!`}
          </h2>
          <p className="text-slate-200 text-sm mt-1">{winReason}</p>
          {isHost && (
            <button
              type="button"
              onClick={() => dispatchCipherAction({ type: 'RESET_CIPHER' })}
              className="mt-5 px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm shadow-lg transition"
            >
              Play Again ↺
            </button>
          )}
        </div>
      )}

      {/* Active Phase Interaction Panel */}
      {phase !== 'GAME_OVER' && (
        <div className="w-full max-w-xl bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-2xl">
          {/* Phase 1: Encrypting */}
          {phase === 'ENCRYPTING' && (
            <div>
              {isEncryptor ? (
                <form onSubmit={handleCluesSubmit} className="flex flex-col items-center">
                  <div className="w-full bg-slate-950/80 border border-indigo-700/60 rounded-2xl p-4 mb-4 shadow-lg">
                    <div className="text-xs uppercase tracking-wider text-indigo-400 font-bold text-center mb-2.5">
                      🔐 Your Secret Code: <span className="font-mono text-white text-base font-black tracking-widest ml-1">{currentTurn?.secretCode.join(' - ')}</span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center">
                      {currentTurn?.secretCode.map((digit, idx) => {
                        const word = myTeamState.keywords[digit as 1 | 2 | 3 | 4] || `Keyword #${digit}`;
                        return (
                          <div key={idx} className="bg-slate-900 border border-indigo-900/60 rounded-xl p-2.5 shadow-sm">
                            <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                              Clue {idx + 1} (Slot #{digit})
                            </span>
                            <span className="text-sm md:text-base font-bold text-amber-300 block truncate">
                              {word}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <p className="text-xs text-slate-400 text-center mb-4">
                    Enter a distinct 1–2 word clue for each target keyword in the exact order of your code!
                  </p>

                  <div className="w-full flex flex-col gap-3 mb-5">
                    {currentTurn?.secretCode.map((digit, idx) => {
                      const targetWord = myTeamState.keywords[digit as 1 | 2 | 3 | 4] || `Word #${digit}`;
                      return (
                        <div key={idx} className="flex flex-col sm:flex-row sm:items-center gap-2.5 p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                          <div className="flex items-center gap-2.5 sm:w-48 shrink-0">
                            <span className="w-8 h-8 rounded-lg bg-indigo-900/90 text-white font-mono font-black flex items-center justify-center text-sm border border-indigo-600 shrink-0">
                              {digit}
                            </span>
                            <div className="flex flex-col min-w-0">
                              <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">Keyword #{digit}</span>
                              <span className="text-sm font-bold text-amber-300 truncate">{targetWord}</span>
                            </div>
                          </div>
                          <input
                            type="text"
                            placeholder={`Give a clue for "${targetWord}"...`}
                            value={clueInputs[idx]}
                            onChange={(e) => {
                              const copy: [string, string, string] = [...clueInputs];
                              copy[idx] = e.target.value;
                              setClueInputs(copy);
                            }}
                            className="flex-1 bg-slate-900 border border-slate-700 focus:border-indigo-400 rounded-xl px-3 py-2 text-sm text-white outline-none"
                            required
                          />
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-base shadow-lg shadow-indigo-600/30 transition active:scale-98"
                  >
                    Transmit 3 Clues 📡
                  </button>
                </form>
              ) : (
                <div className="text-center py-6">
                  <div className="text-3xl animate-bounce mb-2">⏳</div>
                  <h3 className="text-lg font-bold text-white mb-1">
                    {activeEncryptorPlayer?.name || 'Encryptor'} is composing clues...
                  </h3>
                  <p className="text-xs text-slate-400">
                    Keep an eye on your journal slots and prepare your interception!
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Phase 2: Guessing / Intercepting / Decrypting */}
          {(phase === 'INTERCEPTING' || phase === 'DECRYPTING') && currentTurn && (
            <div className="flex flex-col items-center">
              {/* Broadcast Clues */}
              <div className="w-full bg-slate-950 border border-indigo-900/60 rounded-xl p-4 mb-5 text-center">
                <span className="text-[11px] uppercase tracking-wider text-indigo-400 font-semibold block mb-2">
                  Transmitted Clues for {activeTeamTurn} Team
                </span>
                <div className="flex justify-center gap-3">
                  {currentTurn.clues.map((c, i) => (
                    <span
                      key={i}
                      className="px-3 py-1.5 bg-slate-800 text-white font-bold rounded-lg border border-slate-700 shadow-sm text-sm"
                    >
                      "{c}"
                    </span>
                  ))}
                </div>
              </div>

              {/* Guess Inputs (Choose 3 digits from 1-4) */}
              {!isEncryptor && (
                <div className="w-full flex flex-col items-center">
                  <h4 className="text-xs uppercase tracking-wider font-bold text-slate-300 mb-3">
                    {isMyTeamTurn ? 'Decrypt Your Teammate’s Code' : 'Intercept Opponent Code ⚡'}
                  </h4>

                  <div className="flex items-center gap-3 mb-5">
                    {[0, 1, 2].map((idx) => (
                      <select
                        key={idx}
                        value={guessDigits[idx]}
                        onChange={(e) => {
                          const copy: [number, number, number] = [...guessDigits];
                          copy[idx] = parseInt(e.target.value, 10);
                          setGuessDigits(copy);
                        }}
                        className="w-14 h-12 bg-slate-950 border-2 border-indigo-600 rounded-xl text-center font-mono font-black text-xl text-white outline-none cursor-pointer"
                      >
                        {[1, 2, 3, 4].map((num) => (
                          <option key={num} value={num}>
                            {num}
                          </option>
                        ))}
                      </select>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleGuessSubmit(!isMyTeamTurn)}
                    className={`w-full py-3 rounded-xl font-bold text-sm shadow-lg active:scale-98 transition text-white ${
                      isMyTeamTurn
                        ? 'bg-emerald-600 hover:bg-emerald-500'
                        : 'bg-amber-600 hover:bg-amber-500'
                    }`}
                  >
                    {isMyTeamTurn
                      ? `Lock In Decryption Guess [${guessDigits.join(' - ')}] 🔓`
                      : `Lock In Interception Guess [${guessDigits.join(' - ')}] ⚡`}
                  </button>
                </div>
              )}

              {isEncryptor && (
                <div className="text-center py-4 text-slate-400 text-xs">
                  Your teammates and opponents are currently deducing your code. Stand by!
                </div>
              )}
            </div>
          )}

          {/* Phase 3: Round Reveal */}
          {phase === 'ROUND_REVEAL' && currentTurn && (
            <div className="flex flex-col items-center text-center animate-fade-in">
              <span className="text-xs uppercase tracking-widest text-slate-400 font-bold block mb-1">
                True Code Revealed
              </span>
              <div className="text-3xl font-mono font-black text-indigo-400 tracking-widest mb-4">
                {currentTurn.secretCode.join(' - ')}
              </div>

              <div className="w-full flex flex-col gap-2 mb-5">
                {/* Interception Outcome */}
                <div
                  className={`p-3 rounded-xl border flex items-center justify-between ${
                    currentTurn.interceptSuccess
                      ? 'bg-amber-950/70 border-amber-500 text-amber-300'
                      : 'bg-slate-950/40 border-slate-800 text-slate-400'
                  }`}
                >
                  <span className="text-xs font-semibold">Opponent Intercept:</span>
                  <span className="text-sm font-bold">
                    {currentTurn.interceptSuccess
                      ? '⚡ SUCCESS (+1 Interception Token)'
                      : 'FAILED'}
                  </span>
                </div>

                {/* Decrypt Outcome */}
                <div
                  className={`p-3 rounded-xl border flex items-center justify-between ${
                    !currentTurn.decryptSuccess
                      ? 'bg-rose-950/70 border-rose-500 text-rose-300'
                      : 'bg-emerald-950/40 border-emerald-800 text-emerald-300'
                  }`}
                >
                  <span className="text-xs font-semibold">Teammate Decrypt:</span>
                  <span className="text-sm font-bold">
                    {!currentTurn.decryptSuccess
                      ? '❌ MISCOMMUNICATION (+1 Penalty Token)'
                      : '✓ SUCCESS'}
                  </span>
                </div>
              </div>

              {isHost && (
                <button
                  type="button"
                  onClick={() => dispatchCipherAction({ type: 'NEXT_CIPHER_ROUND' })}
                  className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm shadow-lg active:scale-98 transition"
                >
                  Next Round ➔
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Transmission Log / Round History */}
      {history && history.length > 0 && (
        <div className="w-full max-w-4xl mt-8 bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-xl">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-800">
            <h3 className="text-sm uppercase tracking-wider font-bold text-slate-300 flex items-center gap-2">
              <span>📜 Transmission & Interception History</span>
              <span className="text-xs font-normal text-slate-400 bg-slate-800 px-2.5 py-0.5 rounded-full border border-slate-700">
                {history.length} {history.length === 1 ? 'Turn Recorded' : 'Turns Recorded'}
              </span>
            </h3>
          </div>

          <div className="flex flex-col gap-3">
            {history.map((turn, idx) => {
              const turnEncryptor = players.find(p => p.id === turn.encryptorId);
              const isTurnWhite = turn.team === 'white';
              const teamLabel = isTurnWhite ? 'White Team' : 'Black Team';
              const opposingLabel = isTurnWhite ? 'Black Team' : 'White Team';
              const codeDisplay = turn.secretCode.join(' - ');

              return (
                <div
                  key={idx}
                  className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs shadow-sm"
                >
                  {/* Left: Turn info & transmitted clues */}
                  <div className="flex flex-col gap-1.5 min-w-[240px]">
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-bold uppercase text-[10px] px-2 py-0.5 rounded border ${
                          isTurnWhite
                            ? 'bg-slate-800 text-slate-200 border-slate-600'
                            : 'bg-zinc-900 text-amber-300 border-amber-800'
                        }`}
                      >
                        {teamLabel} Transmission
                      </span>
                      <span className="text-slate-400 text-[11px]">
                        (Encryptor: {turnEncryptor?.name || 'Assigned'})
                      </span>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap mt-0.5">
                      {turn.clues.map((clue, cIdx) => (
                        <span
                          key={cIdx}
                          className="bg-slate-900 text-slate-200 font-medium px-2 py-1 rounded border border-slate-700/80 flex items-center gap-1"
                        >
                          <span className="text-[10px] font-mono font-bold text-indigo-400">
                            #{turn.secretCode[cIdx]}:
                          </span>
                          <span>"{clue}"</span>
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Middle / Right: Code, Decrypt Guess & Intercept Guess Badges */}
                  <div className="flex flex-wrap items-center gap-2 md:justify-end">
                    {/* Secret Code */}
                    <div className="bg-slate-900 px-2.5 py-1.5 rounded-lg border border-slate-800 flex items-center gap-1.5">
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Code:</span>
                      <span className="font-mono font-black text-amber-300">{codeDisplay}</span>
                    </div>

                    {/* Teammate Decrypt Guess */}
                    <div
                      className={`px-2.5 py-1.5 rounded-lg border flex items-center gap-1.5 ${
                        turn.decryptSuccess
                          ? 'bg-emerald-950/50 border-emerald-800 text-emerald-300'
                          : 'bg-rose-950/60 border-rose-800 text-rose-300'
                      }`}
                      title={turn.decryptSuccess ? 'Teammate correctly decrypted code' : 'Teammate guessed incorrectly (Miscommunication)'}
                    >
                      <span className="font-semibold text-[10px]">
                        {teamLabel} Decrypt:
                      </span>
                      <span className="font-mono font-bold">
                        {turn.decryptGuess ? turn.decryptGuess.join(' - ') : '—'}
                      </span>
                      <span>{turn.decryptSuccess ? '✅ Decrypted' : '❌ Miscommunication'}</span>
                    </div>

                    {/* Opponent Intercept Guess */}
                    <div
                      className={`px-2.5 py-1.5 rounded-lg border flex items-center gap-1.5 ${
                        turn.interceptSuccess
                          ? 'bg-amber-950/60 border-amber-600 text-amber-300 shadow-sm shadow-amber-500/20'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                      title={turn.interceptSuccess ? 'Opponent intercepted your code!' : 'Opponent failed to intercept'}
                    >
                      <span className="font-semibold text-[10px]">
                        {opposingLabel} Intercept:
                      </span>
                      <span className="font-mono font-bold">
                        {turn.interceptGuess ? turn.interceptGuess.join(' - ') : '—'}
                      </span>
                      <span>{turn.interceptSuccess ? '⚡ Intercepted!' : '🛡️ Missed'}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
