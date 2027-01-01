import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Bot, Check, Cpu, Dices, Gamepad2, Gauge, LogOut, MessageSquareQuote, Music, Pencil, Play, Plus, Radio, Settings, Volume2, VolumeX, X } from 'lucide-react';
import { useNetwork } from '../../network/NetworkContext';
import { RadialDial } from '../../games/spectrum/RadialDial';
import { CipherBoard } from '../../games/cipher/CipherBoard';
import { SketchCanvas } from '../../games/sketch/SketchCanvas';
import { BiddingWarGame } from '../../games/biddingWar/BiddingWarGame';
import { CancelOutGame } from '../../games/cancelOut/CancelOutGame';
import { PoisonPillGame } from '../../games/poisonPill/PoisonPillGame';
import { getCurrentStepKind, getLastDrawingEntry } from '../../games/sketch/sketchLogic';
import { BRAND } from '../../config/brand';
import { GAME_META, STRATEGY_PERSONALITIES, getLaunchIssue, partitionPlayersForGame } from '../../config/games';
import { audio, MusicScene } from '../../utils/audioService';
import { BotSettingsModal } from '../modals/BotSettingsModal';
import { AddBotModal } from '../modals/AddBotModal';
import type { GameId } from '../../types/network';
import type { CipherTheme } from '../../App';

interface TvDisplayStageProps {
  cipherTheme?: CipherTheme;
}

export const TvDisplayStage: React.FC<TvDisplayStageProps> = ({ cipherTheme = 'manila' }) => {
  const {
    roomCode,
    isHost,
    players,
    roomSettings,
    spectrumState,
    cipherState,
    sketchState,
    biddingWarState,
    cancelOutState,
    poisonPillState,
    geminiApiKey,
    setGeminiApiKey,
    geminiModel,
    setGeminiModel,
    geminiCreativeModel,
    setGeminiCreativeModel,
    geminiThinkingLevel,
    setGeminiThinkingLevel,
    addBot,
    removeBot,
    updateSettings,
    startActiveGame,
    dispatchSpectrumAction,
    dispatchCipherAction,
    dispatchSketchAction,
    disconnect
  } = useNetwork();

  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [showBotModal, setShowBotModal] = useState<boolean>(false);
  const [showAddBotModal, setShowAddBotModal] = useState<boolean>(false);
  const [sfxOn, setSfxOn] = useState<boolean>(() => audio.isEnabled());
  // In display mode, the TV owns background music (starts on first user gesture if autoplay is blocked)
  const [musicOn, setMusicOn] = useState<boolean>(true);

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
    : 'lobby';

  // Only re-trigger when scene string changes so phone clicks/dial drags NEVER restart TV music!
  useEffect(() => {
    audio.setMusicEnabled(musicOn);
    if (musicOn) {
      audio.startMusic(musicScene);
    } else {
      audio.stopMusic();
    }
  }, [musicOn, musicScene]);

  const toggleMusic = () => {
    const next = !musicOn;
    setMusicOn(next);
    audio.setMusicEnabled(next);
  };

  const toggleSfx = () => {
    const next = !sfxOn;
    setSfxOn(next);
    audio.setEnabled(next);
  };

  useEffect(() => {
    if (roomCode) {
      const joinUrl = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
      QRCode.toDataURL(joinUrl, {
        width: 360,
        margin: 1,
        color: { dark: '#1f2022', light: '#ffffff' }
      })
        .then(setQrDataUrl)
        .catch(console.error);
    }
  }, [roomCode]);

  const activePlayers = players.filter((p) => (p.role === 'player' || p.isBot) && (p.connected || p.isBot));
  const hasActiveGame = !!(spectrumState || cipherState || sketchState || biddingWarState || cancelOutState || poisonPillState);
  const isCipher = hasActiveGame && roomSettings.gameId === 'cipher';
  const isSketch = hasActiveGame && roomSettings.gameId === 'sketch';
  const isBiddingWar = hasActiveGame && !!biddingWarState;
  const isCancelOut = hasActiveGame && !!cancelOutState;
  const isPoisonPill = hasActiveGame && !!poisonPillState;

  const surfaceClass = !hasActiveGame
    ? 'tex-hub text-[#faf6ec]'
    : isCipher
    ? cipherTheme === 'dark'
      ? 'tex-dossier-dark cipher-theme cipher-dark'
      : 'tex-paper cipher-theme'
    : isSketch
    ? 'tex-sketch text-[#1f2022]'
    : isBiddingWar
    ? 'tex-bidding-war text-[#efe6cf]'
    : isCancelOut
    ? 'tex-cancel-out text-[#fef3c7]'
    : isPoisonPill
    ? 'tex-poison-pill text-[#1c2426]'
    : 'tex-felt text-[#f6efe1]';

  const railBg = isCipher ? 'c-card' : 'card-rail';

  // ==================== TV LOBBY STAGE (Huge QR + Honest Waiting Status) ====================
  if (!hasActiveGame) {
    const { activeSeats, overflowSpectators } = partitionPlayersForGame(activePlayers, roomSettings.gameId);
    const leadControllerId =
      activePlayers.find((p) => p.isHost && !p.isBot)?.id ||
      activePlayers.find((p) => !p.isBot)?.id ||
      null;
    const isPlayerReadyForStart = (p: typeof activePlayers[number]) =>
      p.isBot || !!p.ready || p.id === leadControllerId;
    const readyCount = activeSeats.filter(isPlayerReadyForStart).length;
    const launchIssue = getLaunchIssue(players, roomSettings.gameId);
    const botKind = GAME_META[roomSettings.gameId].botKind;
    const statusLine =
      activePlayers.length === 0
        ? 'Scan the QR code with your phone to join the table'
        : readyCount < activeSeats.length
        ? `${readyCount} / ${activeSeats.length} seated players ready — tap Ready Up on your phone`
        : launchIssue?.blocking
        ? launchIssue.message
        : `Ready to launch ${GAME_META[roomSettings.gameId].name}`;

    return (
      <div className="min-h-screen tex-hub text-[#faf6ec] flex flex-col justify-between p-6 md:p-10 select-none">
        <header className="flex items-center justify-between gap-4 flex-wrap">
          <div className="card-print bg-[#faf6ec] px-5 py-2.5 flex items-center gap-3">
            <h1 className="font-display text-3xl md:text-4xl font-extrabold leading-none tracking-wider text-[#1f2022]">
              {BRAND.wordmark}
            </h1>
            <span className="stamp-badge text-[10px] bg-[#2d1f3c] text-[#faf6ec] px-2 py-0.5">
              TV LOBBY
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleMusic}
              className={`btn-stamp px-3 py-2 text-xs inline-flex items-center gap-1.5 ${
                musicOn ? 'bg-[#d9a441] text-[#1f2022]' : 'bg-[#faf6ec] text-[#1f2022]'
              }`}
              title={musicOn ? 'Mute TV music' : 'Play TV music'}
            >
              <Music className="w-4 h-4" />
              <span className="hidden sm:inline">{musicOn ? 'Music On' : 'Music'}</span>
            </button>
            <button
              type="button"
              onClick={toggleSfx}
              className="btn-stamp bg-[#faf6ec] text-[#1f2022] px-2.5 py-2 text-xs"
              title={sfxOn ? 'Mute SFX' : 'Enable SFX'}
            >
              {sfxOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={disconnect}
              className="btn-stamp bg-[#c83e2b] text-[#faf6ec] px-4 py-2 text-sm inline-flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              <span>Exit Display</span>
            </button>
          </div>
        </header>

        <main className="flex-1 flex flex-col items-center justify-center my-6 gap-7">
          <div className="card-print-lg bg-[#faf6ec] p-6 md:p-8 flex flex-col md:flex-row items-center gap-7 md:gap-10 max-w-4xl w-full justify-center">
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt="Scan to join room"
                className="w-60 h-60 md:w-72 md:h-72 rounded-lg bg-white p-2.5 border-[3px] border-[#1f2022] shadow-[5px_5px_0_#2d1f3c] shrink-0"
              />
            )}

            <div className="text-center md:text-left flex flex-col items-center md:items-start gap-2.5">
              <span className="font-mono text-xs uppercase font-bold tracking-widest text-[#6c4d82]">
                Join at {window.location.host}
              </span>
              <span className="font-mono text-5xl md:text-6xl font-extrabold tracking-widest leading-none text-[#1f2022]">
                {roomCode}
              </span>
              <p className="font-mono text-sm text-[#4e4a41] max-w-sm mt-1">
                {statusLine}
              </p>
              {activeSeats.length > 0 && (
                <span className="stamp-badge text-xs bg-[#ede5d4] border-2 border-[#1f2022] text-[#1f2022] px-3 py-1 mt-1">
                  {readyCount}/{activeSeats.length} Ready
                  {overflowSpectators.length > 0 ? ` • ${overflowSpectators.length} Spectating` : ''}
                </span>
              )}
            </div>
          </div>

          {/* Live Player Roster */}
          <div className="flex flex-wrap justify-center gap-3 max-w-4xl">
            {activePlayers.map((p) => {
              const ready = isPlayerReadyForStart(p);
              return (
                <div
                  key={p.id}
                  className={`flex items-center gap-2.5 px-4 py-2 rounded-full border-2 border-[#1f2022] shadow-[3px_3px_0_#140d1b] font-mono text-sm font-bold ${
                    ready ? 'bg-[#e8f2ee] text-[#1f4d43]' : 'bg-[#faf6ec] text-[#1f2022]'
                  }`}
                >
                  <span
                    className="w-8 h-8 rounded-full border-[1.5px] border-[#1f2022] flex items-center justify-center text-lg"
                    style={{ backgroundColor: `${p.color}55` }}
                  >
                    {p.avatar}
                  </span>
                  <span>{p.name}</span>
                  {ready && <Check className="w-4 h-4 text-[#2e6f56]" strokeWidth={3} />}
                  {isHost && p.isBot && (
                    <button
                      type="button"
                      onClick={() => removeBot(p.id)}
                      className="ml-0.5 p-0.5 rounded-full hover:bg-[#fceae7] text-[#c83e2b] transition"
                      title="Remove bot"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
            {activePlayers.length === 0 && (
              <div className="font-mono text-xs uppercase tracking-widest text-[#e6dcf0]/75 border border-dashed border-[#e6dcf0]/40 px-4 py-2 rounded-full">
                Waiting for players to join...
              </div>
            )}
          </div>

          {/* TV / PC Host Bot & Launch Controls (enables all-bot games & PC-hosted local bots) */}
          {isHost && (
            <div className="flex flex-col items-center gap-2 max-w-4xl">
              <div className="card-print bg-[#faf6ec] px-4 py-3 flex flex-wrap items-center justify-center gap-2.5">
                {botKind === 'strategy' ? (
                  STRATEGY_PERSONALITIES.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() =>
                        addBot(
                          sp.id === 'chaos' ? 'chaos' : 'local',
                          undefined,
                          undefined,
                          undefined,
                          undefined,
                          undefined,
                          undefined,
                          sp.id
                        )
                      }
                      className="btn-stamp bg-[#e8f2ee] text-[#1f4d43] px-2.5 py-1.5 text-xs font-mono inline-flex items-center gap-1"
                      title={sp.blurb}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{sp.label}</span>
                    </button>
                  ))
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => addBot('chaos')}
                      className="btn-stamp bg-[#fceae7] text-[#8d2416] px-2.5 py-1.5 text-xs font-mono inline-flex items-center gap-1"
                      title="Add Chaos Bot (Guess Goblin)"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <Dices className="w-3.5 h-3.5" />
                      <span>Chaos</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => addBot('local')}
                      className="btn-stamp bg-[#e8f2ee] text-[#1f4d43] px-2.5 py-1.5 text-xs font-mono inline-flex items-center gap-1"
                      title="Add Free On-Device Local AI Bot (bge-small)"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <Cpu className="w-3.5 h-3.5" />
                      <span>Local AI</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => (geminiApiKey ? setShowAddBotModal(true) : setShowBotModal(true))}
                      className="btn-stamp bg-[#e5f0f2] text-[#1f3b45] px-2.5 py-1.5 text-xs font-mono inline-flex items-center gap-1"
                      title="Add Gemini Bot"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <Bot className="w-3.5 h-3.5" />
                      <span>AI Bot</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowBotModal(true)}
                      className="btn-stamp bg-[#ede5d4] text-[#1f2022] p-1.5"
                      title="AI & Bot Settings"
                      aria-label="AI and Bot Settings"
                    >
                      <Settings className="w-4 h-4" />
                    </button>
                  </>
                )}

                <span className="h-5 border-l border-dashed border-[#b8ae99] mx-0.5 hidden sm:inline" />

                <select
                  value={roomSettings.gameId}
                  onChange={(e) => updateSettings({ gameId: e.target.value as GameId })}
                  className="input-print px-2.5 py-1.5 font-mono text-xs font-bold"
                  aria-label="Select game"
                >
                  <option value="spectrum">Spectrum</option>
                  <option value="cipher">Cipher</option>
                  <option value="sketch">Pass the Picture</option>
                  <option value="bidding_war">Bidding War</option>
                  <option value="cancel_out">Cancel-Out</option>
                  <option value="poison_pill">Poison Pill</option>
                </select>

                <button
                  type="button"
                  onClick={startActiveGame}
                  disabled={
                    activeSeats.length === 0 ||
                    readyCount < activeSeats.length ||
                    !!launchIssue?.blocking
                  }
                  className="btn-stamp bg-[#d9a441] text-[#1f2022] px-4 py-1.5 text-sm inline-flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Start {GAME_META[roomSettings.gameId].name}</span>
                </button>
              </div>
              {launchIssue && (
                <p
                  className={`font-mono text-xs font-bold px-3 py-1 rounded border-2 ${
                    launchIssue.blocking
                      ? 'bg-[#fceae7] border-[#8d2416] text-[#8d2416]'
                      : 'bg-[#fef3c7] border-[#92400e] text-[#78350f]'
                  }`}
                >
                  {launchIssue.message}
                </p>
              )}
            </div>
          )}
        </main>

        <footer className="text-center font-mono text-[11px] uppercase tracking-widest text-[#e6dcf0]/70">
          {BRAND.tagline}
        </footer>

        <BotSettingsModal
          isOpen={showBotModal}
          onClose={() => setShowBotModal(false)}
          apiKey={geminiApiKey}
          onSaveApiKey={setGeminiApiKey}
          model={geminiModel}
          onSaveModel={setGeminiModel}
          creativeModel={geminiCreativeModel}
          onSaveCreativeModel={setGeminiCreativeModel}
          thinkingLevel={geminiThinkingLevel}
          onSaveThinkingLevel={setGeminiThinkingLevel}
        />

        <AddBotModal
          isOpen={showAddBotModal}
          onClose={() => setShowAddBotModal(false)}
          defaultModel={geminiModel}
          gameId={roomSettings.gameId}
          onAddBot={(type, team, model, systemPrompt, name, creativeModel, thinkingLevel) =>
            addBot(type, team, model, systemPrompt, name, creativeModel, thinkingLevel)
          }
        />
      </div>
    );
  }

  return (
    <div className={`min-h-screen flex flex-col justify-between p-5 md:p-8 select-none overflow-hidden ${surfaceClass}`}>
      {/* Top TV Header Rail */}
      <header className={`${railBg} px-5 py-3 flex items-center justify-between gap-4 flex-wrap`}>
        <div className="flex items-center gap-3">
          {isCipher ? (
            <Radio className="w-7 h-7 text-[#c83e2b]" strokeWidth={2.4} />
          ) : isSketch ? (
            <Pencil className="w-7 h-7 text-[#2b5b6c]" strokeWidth={2.4} />
          ) : (
            <Gauge className="w-7 h-7 text-[#c96a42]" strokeWidth={2.4} />
          )}
          <div>
            <h1 className="font-display text-3xl font-extrabold leading-none tracking-wider flex items-center gap-2">
              {BRAND.wordmark}
              <span className="stamp-badge text-[10px] bg-[#1f2022] text-[#faf6ec] px-2 py-0.5">
                TV STAGE
              </span>
            </h1>
            <p className="font-mono text-[11px] uppercase tracking-wider opacity-65 mt-0.5">
              {isCipher
                ? 'Cipher Decryption Dossier'
                : isSketch
                ? 'Pass the Picture & Doodle-Lie'
                : 'Spectrum Analog Dial'}
            </p>
          </div>
        </div>

        {/* Stamped Room Code & QR Ticket */}
        <div className="flex items-center gap-3">
          {qrDataUrl && (
            <img
              src={qrDataUrl}
              alt="Scan to Join"
              className="w-14 h-14 rounded bg-white p-1 border-2 border-[#1f2022] shadow-[2px_2px_0_#1f2022]"
              title="Scan with your phone to join"
            />
          )}
          <div className="text-right">
            <span className="font-mono text-[9px] uppercase font-bold opacity-65 tracking-widest block">
              Join at {window.location.host}
            </span>
            <span className="font-mono text-2xl md:text-3xl font-bold tracking-widest leading-none">
              {roomCode}
            </span>
          </div>
        </div>
      </header>

      {/* Main Public Stage */}
      <main className="flex-1 flex flex-col items-center justify-center my-6">
        {/* Spectrum TV Stage */}
        {roomSettings.gameId === 'spectrum' && (
          <div className="w-full max-w-4xl flex flex-col items-center gap-6">
            {spectrumState ? (
              <>
                {spectrumState.currentCard && (
                  <div className="w-full grid grid-cols-[1fr_1.4fr_1fr] items-stretch drop-shadow-[0_10px_20px_rgba(0,0,0,0.35)]">
                    <div className="bg-[#264247] text-[#f6efe1] border-[2.5px] border-[#16282c] border-r-0 rounded-l-lg p-4 md:p-5 flex flex-col justify-center items-center text-center">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-[#9ab8bd] mb-1">
                        0 &bull; Left Pole
                      </span>
                      <span className="font-display text-3xl md:text-4xl font-extrabold uppercase leading-tight">
                        {spectrumState.currentCard.left}
                      </span>
                    </div>

                    <div className="bg-[#faf6ec] text-[#1f2022] border-[2.5px] border-[#2b1e14] rounded-lg px-5 py-4 flex flex-col justify-center items-center text-center shadow-[inset_0_-4px_0_#dfd4bd] scale-[1.04] z-10">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-[#7a7160] mb-1">
                        {spectrumState.clue ? 'Current Clue' : 'Waiting for Clue'}
                      </span>
                      <span className="font-display text-3xl md:text-5xl font-extrabold uppercase leading-none">
                        {spectrumState.clue ? `"${spectrumState.clue}"` : '— — —'}
                      </span>
                    </div>

                    <div className="bg-[#c96a42] text-[#fffaf0] border-[2.5px] border-[#753820] border-l-0 rounded-r-lg p-4 md:p-5 flex flex-col justify-center items-center text-center">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-[#fae1d4] mb-1">
                        100 &bull; Right Pole
                      </span>
                      <span className="font-display text-3xl md:text-4xl font-extrabold uppercase leading-tight">
                        {spectrumState.currentCard.right}
                      </span>
                    </div>
                  </div>
                )}

                {spectrumState.phase === 'REVEAL' && spectrumState.clueReasoning && (
                  <div className="card-print bg-[#faf6ec] px-5 py-2 font-mono text-xs md:text-sm text-[#1f2022] flex items-center gap-2">
                    <MessageSquareQuote className="w-4 h-4 text-[#c96a42] shrink-0" />
                    <span>
                      <strong>Rationale:</strong> &ldquo;{spectrumState.clueReasoning}&rdquo;
                    </span>
                  </div>
                )}

                <RadialDial
                  value={spectrumState.phase === 'REVEAL' ? spectrumState.secretTarget : 50}
                  target={spectrumState.phase === 'REVEAL' ? spectrumState.secretTarget : undefined}
                  showVisor={spectrumState.phase !== 'REVEAL'}
                  hideMainNeedle={spectrumState.phase !== 'REVEAL'}
                  disabled={true}
                  guesses={spectrumState.guesses}
                  players={players}
                  showAllNeedles={spectrumState.phase === 'REVEAL' || !roomSettings.blindGuessing}
                  meanGuess={spectrumState.roundHistory[0]?.meanGuess}
                  stdDev={spectrumState.roundHistory[0]?.stdDev}
                  className="md:scale-110 my-2"
                />

                {spectrumState.phase === 'REVEAL' && spectrumState.roundHistory[0] && (
                  <div className="flex flex-col items-center gap-3 animate-fade-in">
                    <div className="card-rail px-8 py-3 flex flex-wrap items-center justify-center gap-8">
                      <div className="text-center">
                        <span className="font-mono text-[10px] uppercase text-[#5b564b] block">Target</span>
                        <span className="font-mono text-2xl font-bold text-[#c83e2b]">
                          {spectrumState.secretTarget}
                        </span>
                      </div>
                      <div className="text-center">
                        <span className="font-mono text-[10px] uppercase text-[#5b564b] block">Group Avg</span>
                        <span className="font-mono text-2xl font-bold text-[#2b5b6c]">
                          {spectrumState.roundHistory[0].meanGuess}
                        </span>
                      </div>
                      <div className="text-center">
                        <span className="font-mono text-[10px] uppercase text-[#5b564b] block">Spread</span>
                        <span className="font-mono text-2xl font-bold text-[#b8811d]">
                          ±{spectrumState.roundHistory[0].stdDev}
                        </span>
                      </div>
                      <div className="text-center">
                        <span className="font-mono text-[10px] uppercase text-[#5b564b] block">Consensus</span>
                        <span
                          className={`font-mono text-2xl font-bold ${
                            spectrumState.roundHistory[0].consensusBonus > 0
                              ? 'text-[#2b6c5a]'
                              : 'text-[#8c8473]'
                          }`}
                        >
                          +{spectrumState.roundHistory[0].consensusBonus}
                        </span>
                      </div>
                    </div>
                    {isHost && (
                      <button
                        type="button"
                        onClick={() => dispatchSpectrumAction({ type: 'NEXT_ROUND' })}
                        className="btn-stamp bg-[#d9a441] text-[#1f2022] px-6 py-2 text-base"
                      >
                        Next Round
                      </button>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="card-print-lg bg-[#faf6ec] px-10 py-10 text-center">
                <Gamepad2 className="w-12 h-12 mx-auto mb-3 text-[#c96a42]" strokeWidth={2} />
                <h2 className="font-display text-4xl font-extrabold uppercase tracking-wider text-[#1f2022]">
                  Ready to Play Spectrum
                </h2>
                <p className="font-mono text-xs text-[#5b564b] mt-1">
                  Waiting for the host to start the round...
                </p>
              </div>
            )}
          </div>
        )}

        {/* New Games TV Stage */}
        {biddingWarState && <BiddingWarGame />}
        {cancelOutState && <CancelOutGame />}
        {poisonPillState && <PoisonPillGame />}

        {/* Cipher TV Stage */}
        {roomSettings.gameId === 'cipher' && (
          <div className="w-full max-w-6xl flex flex-col items-center gap-6">
            {cipherState ? (
              <>
                <div className="text-center flex flex-col items-center gap-3">
                  <span className="stamp-round text-xs px-3 py-1 bg-white/10">
                    ROUND {String(cipherState.roundNumber).padStart(2, '0')} &mdash;{' '}
                    {cipherState.parallelTurns
                      ? 'SIMULTANEOUS ROUND'
                      : `${cipherState.activeTeamTurn.toUpperCase()} TEAM TURN`}
                  </span>

                  {cipherState.parallelTurns ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full max-w-4xl">
                      {(['white', 'black'] as const).map((t) => {
                        const turn = cipherState.parallelTurns![t];
                        return (
                          <div key={t} className="flex flex-col items-center gap-2">
                            <span className="font-mono text-[10px] uppercase tracking-widest opacity-70">
                              {t} clues {turn.cluesSubmitted ? '' : '(composing...)'}
                            </span>
                            {turn.cluesSubmitted && (
                              <div className="flex justify-center gap-2 flex-wrap">
                                {turn.clues.map((c, i) => (
                                  <span
                                    key={i}
                                    className="c-clue-slip px-4 py-1.5 font-mono font-bold text-sm uppercase"
                                  >
                                    &ldquo;{c}&rdquo;
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    cipherState.currentTurn?.clues.some(c => !!c) && (
                      <div className="flex justify-center gap-3 flex-wrap">
                        {cipherState.currentTurn.clues.map((c, i) => (
                          <span
                            key={i}
                            className="c-clue-slip px-5 py-2.5 font-mono font-bold text-lg uppercase"
                          >
                            &ldquo;{c}&rdquo;
                          </span>
                        ))}
                      </div>
                    )
                  )}
                  {isHost && sketchState?.phase === 'FINALE_REVEAL' && (
                    <div className="flex justify-center mt-1">
                      <button
                        type="button"
                        onClick={() => dispatchSketchAction({ type: 'ADVANCE_FINALE' })}
                        className="btn-stamp bg-[#d9a441] text-[#1f2022] px-6 py-2 text-base"
                      >
                        {sketchState.activeChainIndex + 1 >= sketchState.chains.length
                          ? 'View Full Chains'
                          : 'Next Drawing'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Never show secret keywords on TV */}
                <div className="w-full flex flex-col md:flex-row gap-5">
                  <CipherBoard
                    team="white"
                    teamName="White Team"
                    isMyTeam={false}
                    state={cipherState.whiteTeam}
                  />
                  <CipherBoard
                    team="black"
                    teamName="Black Team"
                    isMyTeam={false}
                    state={cipherState.blackTeam}
                  />
                </div>

                {isHost && cipherState.phase === 'ROUND_REVEAL' && (
                  <button
                    type="button"
                    onClick={() => dispatchCipherAction({ type: 'NEXT_CIPHER_ROUND' })}
                    className="btn-stamp bg-[#d9a441] text-[#1f2022] px-6 py-2 text-base"
                  >
                    Next Round
                  </button>
                )}
              </>
            ) : (
              <div className="c-card px-10 py-10 text-center">
                <Radio className="w-12 h-12 mx-auto mb-3 text-[#c83e2b]" strokeWidth={2} />
                <h2 className="font-display text-4xl font-extrabold uppercase tracking-wider">
                  Ready to Play Cipher
                </h2>
                <p className="font-mono text-xs opacity-70 mt-1">
                  Waiting for host to open the dossier...
                </p>
              </div>
            )}
          </div>
        )}
        {/* Sketch TV Stage */}
        {roomSettings.gameId === 'sketch' && (
          <div className="w-full max-w-4xl flex flex-col items-center gap-5">
            {sketchState ? (
              sketchState.phase === 'STEP_ACTIVE' ? (
                <div className="card-print-lg bg-[#faf6ec] px-10 py-8 text-center flex flex-col items-center gap-3">
                  <Pencil className="w-10 h-10 text-[#2b5b6c]" strokeWidth={2.2} />
                  <h2 className="font-display text-4xl font-extrabold uppercase tracking-wider text-[#1f2022]">
                    {getCurrentStepKind(sketchState) === 'draw'
                      ? 'Eyes On Your Phones — Draw!'
                      : 'Time To Caption!'}
                  </h2>
                  <p className="font-mono text-sm text-[#5b564b]">
                    Step {sketchState.currentStepIndex + 1} / {sketchState.stepSchedule.length} &bull;{' '}
                    <strong>{Object.keys(sketchState.stepSubmitted).length}</strong> / {sketchState.chains.length} submitted
                  </p>
                </div>
              ) : (
                <div className="w-full max-w-2xl flex flex-col gap-3">
                  <div className="card-print bg-[#faf6ec] px-4 py-2 text-center font-mono text-xs font-bold uppercase tracking-wider text-[#1f2022]">
                    {sketchState.phase === 'FINALE_BLUFF' && 'Write Your Best Bluff'}
                    {sketchState.phase === 'FINALE_VOTE' && 'Vote For The Original Prompt'}
                    {sketchState.phase === 'FINALE_REVEAL' && 'The Truth Revealed!'}
                    {sketchState.phase === 'CHAIN_REVEAL' &&
                      `Chain #${sketchState.activeChainIndex + 1} Complete`}
                  </div>
                  <SketchCanvas
                    strokes={
                      getLastDrawingEntry(sketchState.chains[sketchState.activeChainIndex])?.strokes || []
                    }
                    readOnly
                    replay
                    replayDurationMs={1600}
                  />
                  {(sketchState.phase === 'FINALE_VOTE' || sketchState.phase === 'FINALE_REVEAL') && (
                    <div className="grid grid-cols-2 gap-2.5">
                      {sketchState.chains[sketchState.activeChainIndex].voteOptions.map((opt) => (
                        <div
                          key={opt.id}
                          className={`p-3 rounded-md border-2 text-center font-display text-2xl font-bold uppercase ${
                            sketchState.phase === 'FINALE_REVEAL' && opt.isTruth
                              ? 'bg-[#e8f2ee] border-[#2e6f56] text-[#1f4d43]'
                              : 'bg-[#faf6ec] border-[#1f2022] text-[#1f2022]'
                          }`}
                        >
                          {opt.text}
                        </div>
                      ))}
                    </div>
                  )}
                  {isHost && sketchState?.phase === 'FINALE_REVEAL' && (
                    <div className="flex justify-center mt-1">
                      <button
                        type="button"
                        onClick={() => dispatchSketchAction({ type: 'ADVANCE_FINALE' })}
                        className="btn-stamp bg-[#d9a441] text-[#1f2022] px-6 py-2 text-base"
                      >
                        {sketchState.activeChainIndex + 1 >= sketchState.chains.length
                          ? 'View Full Chains'
                          : 'Next Drawing'}
                      </button>
                    </div>
                  )}
                </div>
              )
            ) : (
              <div className="card-print-lg bg-[#faf6ec] px-10 py-10 text-center">
                <Pencil className="w-12 h-12 mx-auto mb-3 text-[#2b5b6c]" strokeWidth={2} />
                <h2 className="font-display text-4xl font-extrabold uppercase tracking-wider text-[#1f2022]">
                  Ready to Play Pass the Picture
                </h2>
                <p className="font-mono text-xs text-[#5b564b] mt-1">
                  Waiting for the host to deal prompts...
                </p>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Bottom Players Strip */}
      <footer className={`${railBg} px-5 py-2.5 flex items-center justify-between gap-4 flex-wrap`}>
        <div className="flex items-center gap-3 flex-wrap">
          <span className="font-mono text-[10px] uppercase font-bold opacity-65 tracking-wider">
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
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full font-mono text-xs font-bold border-2 border-[#1f2022] ${
                    hasLockedIn
                      ? 'bg-[#d9a441] text-[#1f2022]'
                      : 'bg-white/80 text-[#1f2022]'
                  }`}
                >
                  <span>{p.avatar}</span>
                  <span>{p.name}</span>
                  {hasLockedIn && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                </div>
              );
            })}
            {activePlayers.length === 0 && (
              <span className="font-mono text-xs opacity-55">
                No controllers connected yet
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={disconnect}
          className="font-mono text-[11px] uppercase font-bold hover:text-[#c83e2b] inline-flex items-center gap-1 transition"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Exit Display</span>
        </button>
      </footer>
    </div>
  );
};
