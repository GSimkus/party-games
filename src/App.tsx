import React, { useState, useEffect } from 'react';
import { ArrowLeft, Bug, Loader2, LogOut, Music, Radio, Gauge, Pencil, SunMedium, Volume2, VolumeX } from 'lucide-react';
import { NetworkProvider, useNetwork } from './network/NetworkContext';
import { LobbyView } from './components/lobby/LobbyView';
import { TvDisplayStage } from './components/display/TvDisplayStage';
import { FeedbackModal } from './components/modals/FeedbackModal';
import { SpectrumGame } from './games/spectrum/SpectrumGame';
import { CipherGame } from './games/cipher/CipherGame';
import { SketchGame } from './games/sketch/SketchGame';
import { BiddingWarGame } from './games/biddingWar/BiddingWarGame';
import { CancelOutGame } from './games/cancelOut/CancelOutGame';
import { PoisonPillGame } from './games/poisonPill/PoisonPillGame';
import { useWakeLock } from './utils/useWakeLock';
import { audio, MusicScene } from './utils/audioService';
import { installGlobalErrorHooks } from './utils/debugLog';
import { APP_PROTOCOL, BRAND } from './config/brand';

export type CipherTheme = 'manila' | 'dark';

const GameRouter: React.FC = () => {
  const {
    roomCode,
    localPlayer,
    players,
    roomSettings,
    spectrumState,
    cipherState,
    sketchState,
    biddingWarState,
    cancelOutState,
    poisonPillState,
    isHost,
    canControlLobby,
    status,
    statusMessage,
    retryReconnect,
    disconnect,
    returnToLobby,
    updateSettings
  } = useNetwork();

  const [cipherTheme, setCipherTheme] = useState<CipherTheme>(() => {
    return localStorage.getItem(APP_PROTOCOL.storageKeys.cipherTheme) === 'dark' ? 'dark' : 'manila';
  });
  const [sfxOn, setSfxOn] = useState<boolean>(() => audio.isEnabled());
  const [musicOn, setMusicOn] = useState<boolean>(() => audio.isMusicEnabled());

  // Keep browser tab title synced with the centralized brand config & capture unhandled errors
  useEffect(() => {
    document.title = BRAND.pageTitle;
    installGlobalErrorHooks();
  }, []);

  const hasTvDisplay = players.some((p) => p.role === 'spectator_tv' && p.connected);
  const displayMusicOn = !roomSettings.displayMusicMuted;
  const musicScene: MusicScene = spectrumState
    ? 'spectrum'
    : cipherState
    ? 'cipher'
    : sketchState
    ? 'sketch'
    : biddingWarState
    ? 'bidding_war'
    : cancelOutState
    ? 'cancel_out'
    : poisonPillState
    ? 'poison_pill'
    : roomSettings.lobbyStage === 'setup'
    ? (roomSettings.gameId as MusicScene)
    : 'lobby';

  // Switch procedural music scene ONLY when the scene string actually changes (never on dial drags / clicks!)
  useEffect(() => {
    if (localPlayer?.role === 'spectator_tv') return;
    if (hasTvDisplay) {
      audio.stopMusic();
      return;
    }
    audio.setMusicEnabled(musicOn);
    if (musicOn) {
      audio.startMusic(musicScene);
    } else {
      audio.stopMusic();
    }
  }, [musicOn, hasTvDisplay, musicScene, localPlayer?.role]);

  const toggleSfx = () => {
    const next = !sfxOn;
    setSfxOn(next);
    audio.setEnabled(next);
  };

  const toggleMusic = () => {
    if (hasTvDisplay && canControlLobby) {
      updateSettings({ displayMusicMuted: displayMusicOn });
      return;
    }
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
  const isPlayingBiddingWar = !!biddingWarState;
  const isPlayingCancelOut = !!cancelOutState;
  const isPlayingPoisonPill = !!poisonPillState;

  if (
    isPlayingSpectrum ||
    isPlayingCipher ||
    isPlayingSketch ||
    isPlayingBiddingWar ||
    isPlayingCancelOut ||
    isPlayingPoisonPill
  ) {
    const surfaceClass = isPlayingSpectrum
      ? 'tex-felt text-[#f6efe1]'
      : isPlayingSketch
      ? 'tex-sketch text-[#1f2022]'
      : isPlayingBiddingWar
      ? 'tex-bidding-war text-[#efe6cf]'
      : isPlayingCancelOut
      ? 'tex-cancel-out text-[#fef3c7]'
      : isPlayingPoisonPill
      ? 'tex-poison-pill text-[#1c2426]'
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
              {isPlayingSpectrum
                ? 'Spectrum'
                : isPlayingSketch
                ? 'Pass the Picture'
                : biddingWarState
                ? 'Bidding War'
                : cancelOutState
                ? 'Cancel-Out'
                : poisonPillState
                ? 'Poison Pill'
                : 'Cipher'}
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
            {(!hasTvDisplay || canControlLobby) && (
              <button
                type="button"
                onClick={toggleMusic}
                className={`font-mono font-semibold text-[11px] px-2 py-1 rounded border border-current/25 inline-flex items-center gap-1 transition ${
                  (hasTvDisplay ? displayMusicOn : musicOn)
                    ? 'bg-[#d9a441] text-[#1f2022] border-[#1f2022]'
                    : 'opacity-70 hover:opacity-100'
                }`}
                title={
                  hasTvDisplay
                    ? displayMusicOn
                      ? 'Mute Display music'
                      : 'Unmute Display music'
                    : musicOn
                    ? 'Mute background music'
                    : 'Play background music'
                }
                aria-label={hasTvDisplay ? 'Toggle Display music' : 'Toggle music'}
              >
                <Music className="w-3.5 h-3.5" />
                {hasTvDisplay && (
                  <span className="hidden sm:inline">{displayMusicOn ? 'TV On' : 'TV Muted'}</span>
                )}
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

        {/* Non-blocking client reconnect bar during active games */}
        {!isHost && roomCode && status !== 'connected' && (
          <div className="w-full bg-[#fff3cd] border-b-2 border-[#d9a441] text-[#6b4e00] px-4 py-2 flex items-center justify-center gap-3 flex-wrap font-mono text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>{statusMessage || 'Reconnecting to room...'}</span>
            </span>
            <button
              type="button"
              onClick={retryReconnect}
              className="btn-stamp bg-[#faf6ec] text-[#1f2022] px-2.5 py-0.5 text-[11px] font-bold"
            >
              Retry
            </button>
          </div>
        )}

        {/* Active Game Screen */}
        <main className="flex-1 flex flex-col items-center justify-start">
          {isPlayingSpectrum && <SpectrumGame />}
          {isPlayingSketch && <SketchGame />}
          {isPlayingBiddingWar && <BiddingWarGame />}
          {isPlayingCancelOut && <CancelOutGame />}
          {isPlayingPoisonPill && <PoisonPillGame />}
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
      <GameRouterWithFeedback />
    </NetworkProvider>
  );
};

const GameRouterWithFeedback: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [updateCommit, setUpdateCommit] = useState<string | null>(null);

  // Check if a newer deployed build is live (version.json emitted by Vite build)
  useEffect(() => {
    if (APP_PROTOCOL.commit === 'dev') return;
    let active = true;
    const checkVersion = async () => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch(`./version.json?t=${Date.now()}`, {
          cache: 'no-store',
          signal: controller.signal
        });
        clearTimeout(timeoutId);
        if (!res.ok) return;
        const data = (await res.json()) as { version?: string; commit?: string };
        if (!active) return;
        if (data?.commit && data.commit !== 'dev' && data.commit !== APP_PROTOCOL.commit) {
          setUpdateCommit(data.commit);
        }
      } catch {
        clearTimeout(timeoutId);
      }
    };
    checkVersion();
    const interval = setInterval(checkVersion, 5 * 60 * 1000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') checkVersion();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  return (
    <>
      <GameRouter />
      <div className="fixed bottom-3 right-3 z-40 flex flex-col items-end gap-1.5">
        {updateCommit ? (
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="font-mono text-[10px] font-bold tracking-wider px-2.5 py-1 rounded-full bg-[#d9a441] text-[#1f2022] border border-[#1f2022] shadow-[2px_2px_0_#10110f] hover:scale-105 transition"
            title={`New build ${updateCommit} is live — click to reload`}
            aria-label="Update available — reload to get latest version"
          >
            v{APP_PROTOCOL.version} &middot; {APP_PROTOCOL.commit} &bull; Update available
          </button>
        ) : (
          <span
            className="font-mono text-[9px] font-semibold tracking-widest px-2 py-0.5 rounded-full bg-[#2d1f3c]/65 text-[#e6dcf0]/85 border border-[#faf6ec]/25 select-none pointer-events-none"
            aria-label="App version"
          >
            v{APP_PROTOCOL.version} &middot; {APP_PROTOCOL.commit}
          </span>
        )}
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="px-2.5 py-1.5 rounded-full bg-[#2d1f3c]/90 text-[#faf6ec] border-[1.5px] border-[#faf6ec]/60 shadow-[2px_2px_0_#1f2022] font-mono text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 hover:bg-[#3e2b52] transition opacity-80 hover:opacity-100"
          title="Report a bug or send feedback"
        >
          <Bug className="w-3.5 h-3.5 text-[#e8b44c]" />
          <span>Feedback</span>
        </button>
      </div>
      <FeedbackModal isOpen={open} onClose={() => setOpen(false)} />
    </>
  );
};

export default App;
