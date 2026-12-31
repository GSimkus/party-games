import React from 'react';
import { NetworkProvider, useNetwork } from './network/NetworkContext';
import { LobbyView } from './components/lobby/LobbyView';
import { TvDisplayStage } from './components/display/TvDisplayStage';
import { SpectrumGame } from './games/spectrum/SpectrumGame';
import { CipherGame } from './games/cipher/CipherGame';

const GameRouter: React.FC = () => {
  const {
    roomCode,
    localPlayer,
    spectrumState,
    cipherState,
    isHost,
    disconnect,
    returnToLobby
  } = useNetwork();

  // If in TV / Spectator mode, always render the public TV stage
  if (localPlayer?.role === 'spectator_tv') {
    return <TvDisplayStage />;
  }

  // If inside an active game
  const isPlayingSpectrum = !!spectrumState;
  const isPlayingCipher = !!cipherState;

  if (isPlayingSpectrum || isPlayingCipher) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100">
        {/* Navigation Bar for In-Game */}
        <header className="w-full flex items-center justify-between px-4 py-2 bg-slate-900/80 border-b border-slate-800 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-xl">🧠</span>
            <span className="font-mono font-bold text-indigo-400">{roomCode}</span>
            <span className="text-slate-500">•</span>
            <span className="text-slate-300 font-semibold">
              {isPlayingSpectrum ? 'Spectrum' : 'Cipher'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {isHost && (
              <button
                type="button"
                onClick={returnToLobby}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
                title="Return room to lobby"
              >
                Return to Lobby
              </button>
            )}
            <button
              type="button"
              onClick={disconnect}
              className="text-slate-400 hover:text-rose-400 transition"
            >
              Exit
            </button>
          </div>
        </header>

        {/* Active Game Screen */}
        <main className="flex-1 flex flex-col items-center justify-start">
          {isPlayingSpectrum && <SpectrumGame />}
          {isPlayingCipher && <CipherGame />}
        </main>
      </div>
    );
  }

  // Otherwise, render Room Setup / Lobby View
  return <LobbyView />;
};

export const App: React.FC = () => {
  return (
    <NetworkProvider>
      <GameRouter />
    </NetworkProvider>
  );
};

export default App;
