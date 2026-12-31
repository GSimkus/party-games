import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useNetwork } from '../../network/NetworkContext';
import { RadialDial } from '../../games/spectrum/RadialDial';
import { CipherBoard } from '../../games/cipher/CipherBoard';

export const TvDisplayStage: React.FC = () => {
  const {
    roomCode,
    players,
    roomSettings,
    spectrumState,
    cipherState,
    disconnect
  } = useNetwork();

  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    if (roomCode) {
      const joinUrl = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
      QRCode.toDataURL(joinUrl, { width: 180, margin: 1, color: { dark: '#0f172a', light: '#ffffff' } })
        .then(setQrDataUrl)
        .catch(console.error);
    }
  }, [roomCode]);

  const activePlayers = players.filter(p => p.role === 'player' && p.connected);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between p-6 md:p-10 select-none overflow-hidden font-sans">
      {/* Top TV Header Bar */}
      <header className="flex items-center justify-between border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <span className="text-3xl">🧠</span>
          <div>
            <h1 className="text-2xl font-black tracking-tight text-white flex items-center gap-2">
              BRAINWAVE <span className="text-xs uppercase bg-indigo-900/60 text-indigo-400 border border-indigo-700 px-2 py-0.5 rounded-full">TV Display</span>
            </h1>
            <p className="text-xs text-slate-400">
              {roomSettings.gameId === 'spectrum' ? 'Spectrum Dial Game' : 'Cipher Decryption Game'}
            </p>
          </div>
        </div>

        {/* Big Room Code & QR Pill */}
        <div className="flex items-center gap-4 bg-slate-900/90 border-2 border-indigo-600/50 rounded-2xl px-5 py-2.5 shadow-xl">
          {qrDataUrl && (
            <img
              src={qrDataUrl}
              alt="Scan to Join"
              className="w-12 h-12 rounded-lg bg-white p-0.5"
              title="Scan with your phone to join"
            />
          )}
          <div className="text-right">
            <span className="text-[10px] uppercase font-bold text-indigo-400 tracking-wider block">
              Join at {window.location.host}
            </span>
            <span className="text-2xl md:text-3xl font-mono font-black text-white tracking-widest">
              {roomCode}
            </span>
          </div>
        </div>
      </header>

      {/* Main Public Stage Area */}
      <main className="flex-1 flex flex-col items-center justify-center my-6">
        {/* Spectrum TV Stage */}
        {roomSettings.gameId === 'spectrum' && (
          <div className="w-full max-w-4xl flex flex-col items-center">
            {spectrumState ? (
              <>
                {/* Spectrum Prompt Pair in Big Typography */}
                {spectrumState.currentCard && (
                  <div className="w-full flex items-center justify-between gap-6 mb-6">
                    <div className="flex-1 p-5 rounded-2xl bg-gradient-to-r from-sky-950 to-slate-900 border border-sky-600/60 text-center shadow-2xl">
                      <span className="text-xs uppercase tracking-widest text-sky-400 font-bold block mb-1">
                        ◀ Left Pole
                      </span>
                      <span className="text-2xl md:text-3xl font-black text-white">
                        {spectrumState.currentCard.left}
                      </span>
                    </div>

                    <div className="text-slate-600 font-black text-xl">VS</div>

                    <div className="flex-1 p-5 rounded-2xl bg-gradient-to-l from-rose-950 to-slate-900 border border-rose-600/60 text-center shadow-2xl">
                      <span className="text-xs uppercase tracking-widest text-rose-400 font-bold block mb-1">
                        Right Pole ▶
                      </span>
                      <span className="text-2xl md:text-3xl font-black text-white">
                        {spectrumState.currentCard.right}
                      </span>
                    </div>
                  </div>
                )}

                {/* Big Public Clue Banner */}
                {spectrumState.clue ? (
                  <div className="bg-slate-900 border-2 border-indigo-500/80 px-8 py-4 rounded-2xl shadow-2xl mb-4 text-center">
                    <span className="text-xs uppercase tracking-wider text-indigo-400 font-semibold block mb-1">
                      Current Clue
                    </span>
                    <span className="text-3xl md:text-5xl font-black text-white tracking-wide">
                      "{spectrumState.clue}"
                    </span>
                    {spectrumState.phase === 'REVEAL' && spectrumState.clueReasoning && (
                      <div className="mt-3 flex items-center justify-center gap-2 text-indigo-200 text-sm md:text-base italic">
                        <span className="not-italic">💭</span>
                        <span className="font-semibold text-indigo-300 not-italic">Clue Rationale:</span>
                        <span>"{spectrumState.clueReasoning}"</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center mb-6 text-slate-400 text-lg">
                    🔮 Waiting for clue-giver to transmit a clue...
                  </div>
                )}

                {/* Giant Radial Dial */}
                <RadialDial
                  value={spectrumState.secretTarget}
                  target={spectrumState.phase === 'REVEAL' ? spectrumState.secretTarget : undefined}
                  showVisor={spectrumState.phase !== 'REVEAL'}
                  disabled={true}
                  guesses={spectrumState.guesses}
                  players={players}
                  showAllNeedles={spectrumState.phase === 'REVEAL' || !roomSettings.blindGuessing}
                  meanGuess={spectrumState.roundHistory[0]?.meanGuess}
                  stdDev={spectrumState.roundHistory[0]?.stdDev}
                  className="scale-110 md:scale-125 my-8"
                />

                {/* Reveal Summary Stats */}
                {spectrumState.phase === 'REVEAL' && spectrumState.roundHistory[0] && (
                  <div className="flex flex-wrap items-center justify-center gap-6 md:gap-8 bg-slate-900/90 border border-slate-700 px-8 py-3.5 rounded-2xl shadow-xl mt-6 animate-fade-in">
                    <div className="text-center">
                      <span className="text-xs text-slate-400 block">Target</span>
                      <span className="text-2xl font-mono font-black text-rose-400">
                        {spectrumState.secretTarget}
                      </span>
                    </div>
                    <div className="text-center">
                      <span className="text-xs text-slate-400 block">Group Average</span>
                      <span className="text-2xl font-mono font-black text-sky-400">
                        {spectrumState.roundHistory[0].meanGuess}
                      </span>
                    </div>
                    <div className="text-center">
                      <span className="text-xs text-slate-400 block">Consensus Spread</span>
                      <span className="text-2xl font-mono font-black text-amber-400">
                        ±{spectrumState.roundHistory[0].stdDev}
                      </span>
                    </div>
                    <div className="text-center">
                      <span className="text-xs text-slate-400 block">Consensus Bonus</span>
                      <span className={`text-2xl font-mono font-black ${spectrumState.roundHistory[0].consensusBonus > 0 ? 'text-emerald-400' : 'text-slate-500'}`}>
                        +{spectrumState.roundHistory[0].consensusBonus} pts
                      </span>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="text-center py-12">
                <div className="text-5xl animate-bounce mb-4">🎮</div>
                <h2 className="text-3xl font-black text-white mb-2">Ready to Play Spectrum</h2>
                <p className="text-slate-400 text-base">
                  Waiting for the host to launch the game...
                </p>
              </div>
            )}
          </div>
        )}

        {/* Cipher TV Stage */}
        {roomSettings.gameId === 'cipher' && (
          <div className="w-full max-w-5xl flex flex-col items-center">
            {cipherState ? (
              <>
                <div className="text-center mb-6">
                  <span className="text-xs uppercase font-bold text-amber-400 bg-amber-950/80 px-3 py-1 rounded-full border border-amber-800">
                    Round {cipherState.roundNumber} — {cipherState.activeTeamTurn.toUpperCase()} TEAM TURN
                  </span>
                  {cipherState.currentTurn?.clues.some(c => !!c) && (
                    <div className="mt-4 flex justify-center gap-4">
                      {cipherState.currentTurn.clues.map((c, i) => (
                        <span
                          key={i}
                          className="px-4 py-2 bg-slate-800 text-white font-black text-lg rounded-xl border border-slate-700 shadow-md"
                        >
                          "{c}"
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Side by side boards (Keywords are hidden with ??? on TV) */}
                <div className="w-full flex flex-col md:flex-row gap-6">
                  <CipherBoard
                    team="white"
                    teamName="White Team"
                    isMyTeam={false} // Never show secret words on TV!
                    state={cipherState.whiteTeam}
                  />
                  <CipherBoard
                    team="black"
                    teamName="Black Team"
                    isMyTeam={false}
                    state={cipherState.blackTeam}
                  />
                </div>
              </>
            ) : (
              <div className="text-center py-12">
                <div className="text-5xl animate-bounce mb-4">🕵️‍♂️</div>
                <h2 className="text-3xl font-black text-white mb-2">Ready to Play Cipher</h2>
                <p className="text-slate-400 text-base">
                  Waiting for host to start...
                </p>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Bottom Connected Players Tray */}
      <footer className="w-full flex items-center justify-between border-t border-slate-800 pt-4">
        <div className="flex items-center gap-3">
          <span className="text-xs uppercase font-semibold text-slate-400">
            Players ({activePlayers.length}):
          </span>
          <div className="flex flex-wrap gap-2">
            {activePlayers.map((p) => {
              const hasLockedIn =
                spectrumState?.phase === 'GUESSING' &&
                spectrumState.guesses[p.id]?.lockedIn;

              return (
                <div
                  key={p.id}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${
                    hasLockedIn
                      ? 'bg-emerald-950/80 border-emerald-500 text-emerald-300'
                      : 'bg-slate-900 border-slate-700 text-slate-200'
                  }`}
                >
                  <span>{p.avatar}</span>
                  <span>{p.name}</span>
                  {hasLockedIn && <span className="text-[10px]">✓</span>}
                </div>
              );
            })}
            {activePlayers.length === 0 && (
              <span className="text-xs text-slate-500 italic">No phone controllers connected yet</span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={disconnect}
          className="text-xs text-slate-500 hover:text-rose-400 transition"
        >
          Exit Display Mode ✕
        </button>
      </footer>
    </div>
  );
};
