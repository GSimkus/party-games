import React, { useState, useEffect } from 'react';
import { ArrowLeft, LogOut, Music, Radio, Gauge, Pencil, SunMedium, Volume2, VolumeX } from 'lucide-react';
import { NetworkProvider, useNetwork } from './network/NetworkContext';
import { LobbyView } from './components/lobby/LobbyView';
import { TvDisplayStage } from './components/display/TvDisplayStage';
import { SpectrumGame } from './games/spectrum/SpectrumGame';
import { CipherGame } from './games/cipher/CipherGame';
import { SketchGame } from './games/sketch/SketchGame';
import { useWakeLock } from './utils/useWakeLock';
import { audio, MusicScene } from './utils/audioService';
import { APP_PROTOCOL, BRAND } from './config/brand';

export type CipherTheme = 'manila' | 'dark';

const GameRouter: React.FC = () => {
  const {
    roomCode,
    localPlayer,
    players,
    spectrumState,
    cipherState,
    sketchState,
    isHost,
    canControlLobby,
    disconnect,
    returnToLobby
  } = useNetwork();

  const [cipherTheme, setCipherTheme] = useState<CipherTheme>(() => {
    return localStorage.getItem(APP_PROTOCOL.storageKeys.cipherTheme) === 'dark' ? 'dark' : 'manila';
  });
  const [sfxOn, setSfxOn] = useState<boolean>(() => audio.isEnabled());
  const [musicOn, setMusicOn] = useState<boolean>(() => audio.isMusicEnabled());

  // Keep browser tab title synced with the centralized brand config
  useEffect(() => {
    document.title = BRAND.pageTitle;
  }, []);

  const hasTvDisplay = players.some((p) => p.role === 'spectator_tv' && p.connected);

  // Switch procedural music scene automatically when music is enabled (silenced on phones when a TV Display is present)
  useEffect(() => {
    if (localPlayer?.role === 'spectator_tv') return;
    if (hasTvDisplay) {
      audio.stopMusic();
      return;
    }
    const scene: MusicScene = spectrumState
      ? 'spectrum'
      : cipherState
      ? 'cipher'
      : sketchState
      ? 'sketch'
      : 'lobby';
    audio.setMusicEnabled(musicOn);
    if (musicOn) {
      audio.startMusic(scene);
    } else {
      audio.stopMusic();
    }
  }, [musicOn, hasTvDisplay, spectrumState, cipherState, sketchState, localPlayer?.role]);

  const toggleSfx = () => {
    const next = !sfxOn;
    setSfxOn(next);
    audio.setEnabled(next);
  };

  const toggleMusic = () => {
    const next = !musicOn;
    setMusicOn(next);
    audio.setMusicEnabled(next);
  };

  // Prevent host smartphone from sleeping and dropping the WebRTC room
  const wakeLockActive = useWakeLock(isHost && !!roomCode);

  useEffect(() => {
    localStorage.setItem(APP_PROTOCOL.storageKeys.cipherTheme, cipherTheme);
  }, [cipherTheme]);

  // If in TV / Spectator mode, always render the public TV stage
  if (localPlayer?.role === 'spectator_tv') {
    return <TvDisplayStage cipherTheme={cipherTheme} />;
  }

  const isPlayingSpectrum = !!spectrumState;
  const isPlayingCipher = !!cipherState;
  const isPlayingSketch = !!sketchState;

  if (isPlayingSpectrum || isPlayingCipher || isPlayingSketch) {
    const surfaceClass = isPlayingSpectrum
      ? 'tex-felt text-[#f6efe1]'
      : isPlayingSketch
      ? 'tex-sketch text-[#1f2022]'
      : cipherTheme === 'dark'
      ? 'tex-dossier-dark cipher-theme cipher-dark'
      : 'tex-paper cipher-theme';

    const headerClass = isPlayingSpectrum
      ? 'bg-[#f6efe1] text-[#1f2022] border-b-2 border-[#2b231b] shadow-sm'
      : isPlayingSketch
      ? 'bg-[#faf6ec] text-[#1f2022] border-b-2 border-[#1f2022] shadow-sm'
      : cipherTheme === 'dark'
      ? 'bg-[#181917] text-[#f3ede0] border-b-2 border-[#d9d0bd]/40'
      : 'bg-[#e7decb] text-[#1f2022] border-b-2 border-[#1f2022]';

    return (
      <div className={`min-h-screen flex flex-col transition-colors duration-200 ${surfaceClass}`}>
        {/* Top Game Navigation Rail */}
        <header className={`w-full flex items-center justify-between px-4 py-2.5 text-xs ${headerClass}`}>
          <div className="flex items-center gap-2.5">
            {isPlayingSpectrum ? (
              <Gauge className="w-4 h-4 text-[#c96a42] shrink-0" strokeWidth={2.5} />
            ) : isPlayingSketch ? (
              <Pencil className="w-4 h-4 text-[#2b5b6c] shrink-0" strokeWidth={2.5} />
            ) : (
              <Radio className="w-4 h-4 text-[#c83e2b] shrink-0" strokeWidth={2.5} />
            )}
            <span className="font-display text-lg font-extrabold tracking-wider leading-none">
              {BRAND.wordmark}
            </span>
            <span className="opacity-35">/</span>
            <span className="font-mono font-bold tracking-wider px-2 py-0.5 rounded border border-current/25 text-[11px]">
              {roomCode}
            </span>
            <span className="hidden sm:inline font-mono uppercase tracking-wider text-[11px] opacity-75">
              {isPlayingSpectrum ? 'Spectrum' : isPlayingSketch ? 'Pass the Picture' : 'Cipher'}
            </span>
            {wakeLockActive && (
              <span
                className="hidden sm:inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border border-current/25 opacity-75"
                title="Screen wake lock active while hosting"
              >
                <SunMedium className="w-3 h-3" />
                <span>Awake</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!hasTvDisplay && (
              <button
                type="button"
                onClick={toggleMusic}
                className={`font-mono font-semibold text-[11px] px-2 py-1 rounded border border-current/25 inline-flex items-center gap-1 transition ${
                  musicOn ? 'bg-[#d9a441] text-[#1f2022] border-[#1f2022]' : 'opacity-70 hover:opacity-100'
                }`}
                title={musicOn ? 'Mute background music' : 'Play background music'}
                aria-label="Toggle music"
              >
                <Music className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={toggleSfx}
              className="font-mono font-semibold text-[11px] px-2 py-1 rounded border border-current/25 inline-flex items-center gap-1 opacity-80 hover:opacity-100 transition"
              title={sfxOn ? 'Mute sound effects' : 'Enable sound effects'}
              aria-label="Toggle sound effects"
            >
              {sfxOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>
            {canControlLobby && (
              <button
                type="button"
                onClick={returnToLobby}
                className="btn-stamp bg-[#faf6ec] text-[#1f2022] px-2.5 py-1 text-[12px] flex items-center gap-1"
                title="Return room to lobby"
              >
                <ArrowLeft className="w-3.5 h-3.5" strokeWidth={2.5} />
                <span>Lobby</span>
              </button>
            )}
            <button
              type="button"
              onClick={disconnect}
              className="font-mono font-semibold text-[11px] uppercase tracking-wider px-2 py-1 rounded hover:bg-black/10 flex items-center gap-1 transition"
              title="Leave room"
            >
              <LogOut className="w-3.5 h-3.5" strokeWidth={2.2} />
              <span className="hidden sm:inline">Exit</span>
            </button>
          </div>
        </header>

        {/* Active Game Screen */}
        <main className="flex-1 flex flex-col items-center justify-start">
          {isPlayingSpectrum && <SpectrumGame />}
          {isPlayingSketch && <SketchGame />}
          {isPlayingCipher && (
            <CipherGame
              cipherTheme={cipherTheme}
              onToggleTheme={() =>
                setCipherTheme((t) => (t === 'manila' ? 'dark' : 'manila'))
              }
            />
          )}
        </main>
      </div>
    );
  }

  // Otherwise, render Room Setup / Tabletop Lobby Hub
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
