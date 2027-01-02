import React, { useState, useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Gauge,
  Loader2,
  LogOut,
  Music,
  QrCode,
  Radio,
  Smartphone,
  Tv,
  AlertTriangle
} from 'lucide-react';
import { useNetwork } from '../../network/NetworkContext';
import { generateRoomCode } from '../../network/peerService';
import { GameId, PlayerRole, TeamId } from '../../types/network';
import { BotSettingsModal } from '../modals/BotSettingsModal';
import { AddBotModal } from '../modals/AddBotModal';
import { GameBoxGrid } from './GameBoxGrid';
import { GameSetupPanel } from './GameSetupPanel';
import { localBotService, LocalBotState } from '../../services/localBotService';
import { APP_PROTOCOL, BRAND } from '../../config/brand';
import { audio } from '../../utils/audioService';
import { getTraceConsent } from '../../games/sketch/traceExport';

const AVATARS = ['🧠', '🦊', '🐯', '🐙', '🚀', '💎', '🍕', '🍄', '🦄', '⚡', '🦉', '🎨'];
const COLORS = [
  '#3f7e7d', '#2b5b6c', '#5aa6c8', '#6c4d82',
  '#b55d9a', '#e07a9a', '#c83e2b', '#c96a42',
  '#d9a441', '#f2d64b', '#7ea172', '#5c3d28'
];

export const LobbyView: React.FC = () => {
  const {
    status,
    statusMessage,
    roomCode,
    isHost,
    canControlLobby,
    localPlayer,
    players,
    roomSettings,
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
    updateBot,
    restoreSavedStrategyBots,
    setPlayerTeam,
    setBotPersonality,
    passHostTo,
    kickPlayer,
    retryReconnect,
    createRoom,
    joinRoom,
    disconnect,
    updateSettings,
    updateLocalPlayer,
    startActiveGame
  } = useNetwork();

  // Local form states
  const [name, setName] = useState<string>(() => localStorage.getItem(APP_PROTOCOL.storageKeys.playerName) || '');
  const [avatar, setAvatar] = useState<string>(() => localStorage.getItem(APP_PROTOCOL.storageKeys.playerAvatar) || '🧠');
  const [color, setColor] = useState<string>(() => localStorage.getItem(APP_PROTOCOL.storageKeys.playerColor) || '#3f7e7d');
  const [role] = useState<PlayerRole>('player');
  const [team] = useState<TeamId>('white');
  const [inputRoomCode, setInputRoomCode] = useState<string>('');
  const [showQrModal, setShowQrModal] = useState<boolean>(false);
  const [showBotModal, setShowBotModal] = useState<boolean>(false);
  const [showAddBotModal, setShowAddBotModal] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [localBotState, setLocalBotState] = useState<LocalBotState>(() => localBotService.getState());
  const lobbyStage: 'pick' | 'setup' = roomSettings.lobbyStage || 'pick';

  useEffect(() => {
    return localBotService.subscribe(setLocalBotState);
  }, []);

  const autoJoinAttemptedRef = useRef<boolean>(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const codeParam = params.get('room');
    if (codeParam) {
      const normalized = codeParam.trim().toUpperCase();
      setInputRoomCode(normalized);
      if (!autoJoinAttemptedRef.current && !roomCode && status === 'disconnected') {
        autoJoinAttemptedRef.current = true;
        joinRoom(normalized, {
          name: name.trim() || 'Player',
          avatar,
          color,
          role: 'player',
          team,
          ready: false,
          traceConsent: getTraceConsent()
        }).catch(() => {
          // Stay on entry screen with room code pre-filled so user can retry
        });
      }
    }
  }, []);

  useEffect(() => {
    if (name) localStorage.setItem(APP_PROTOCOL.storageKeys.playerName, name);
    localStorage.setItem(APP_PROTOCOL.storageKeys.playerAvatar, avatar);
    localStorage.setItem(APP_PROTOCOL.storageKeys.playerColor, color);
  }, [name, avatar, color]);

  useEffect(() => {
    if (roomCode) {
      const joinUrl = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
      QRCode.toDataURL(joinUrl, {
        width: 260,
        margin: 1,
        color: { dark: '#1f2022', light: '#ffffff' }
      })
        .then(setQrDataUrl)
        .catch(console.error);
    }
  }, [roomCode]);

  const handleCreateWithRole = async (targetRole: PlayerRole) => {
    const finalName =
      targetRole === 'spectator_tv' ? 'Spectator Display' : name.trim() || 'Host';
    const code = inputRoomCode.trim() || generateRoomCode();

    await createRoom(code, {
      name: finalName,
      avatar: targetRole === 'spectator_tv' ? '📺' : avatar,
      color,
      role: targetRole,
      team,
      ready: targetRole === 'spectator_tv' ? true : false,
      traceConsent: getTraceConsent()
    });
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputRoomCode.trim()) return;
    const finalName =
      role === 'spectator_tv' ? 'Spectator TV' : name.trim() || 'Player';

    await joinRoom(inputRoomCode.trim().toUpperCase(), {
      name: finalName,
      avatar: role === 'spectator_tv' ? '📺' : avatar,
      color,
      role,
      team,
      ready: false,
      traceConsent: getTraceConsent()
    });
  };

  const shareLink = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;

  const copyShareLink = () => {
    navigator.clipboard.writeText(shareLink);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  // ==================== NOT IN ROOM: JOIN / HOST CARD ====================
  if (status !== 'connected' && !roomCode) {
    return (
      <div className="min-h-screen tex-hub flex flex-col items-center justify-center p-4 relative">
        <div className="w-full max-w-md relative">
          {/* Index tab above card */}
          <div className="inline-flex items-center gap-2 bg-[#e3d8c1] text-[#1f2022] border-2 border-[#1f2022] border-b-0 rounded-t-md px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest ml-4 relative z-10 -mb-[2px]">
            <Gauge className="w-3 h-3 text-[#c96a42]" strokeWidth={2.5} />
            <span>{BRAND.suiteLabel}</span>
          </div>

          <div className="card-print-lg bg-[#faf6ec] p-6 md:p-8 rounded-tl-md">
            {/* Logo & Nameplate */}
            <div className="flex flex-col items-center mb-6 pb-4 border-b-2 border-dashed border-[#c9bfa9] text-center">
              <div className="flex items-center gap-2.5 mb-2">
                <span className="w-9 h-9 rounded-full bg-[#3f7e7d] border-2 border-[#1f2022] shadow-[2px_2px_0_#1f2022] flex items-center justify-center shrink-0">
                  <Gauge className="w-5 h-5 text-[#faf6ec]" strokeWidth={2.4} />
                </span>
                <h1 className="font-display text-4xl sm:text-5xl font-extrabold leading-none tracking-wider text-[#1f2022] whitespace-nowrap">
                  {BRAND.wordmark}
                </h1>
                <span className="w-9 h-9 rounded-full bg-[#c83e2b] border-2 border-[#1f2022] shadow-[2px_2px_0_#1f2022] flex items-center justify-center shrink-0">
                  <Radio className="w-5 h-5 text-[#faf6ec]" strokeWidth={2.4} />
                </span>
              </div>
              <p className="font-mono text-[11px] uppercase tracking-widest text-[#5b564b] font-medium">
                {BRAND.tagline}
              </p>
            </div>

            {status === 'connecting' && (
              <div className="mb-4 p-3 rounded border-2 border-[#2b5b6c] bg-[#e5f0f2] text-[#1f3b45] font-mono text-xs flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>{statusMessage || 'Establishing peer connection...'}</span>
              </div>
            )}

            {status === 'error' && (
              <div className="mb-4 p-3 rounded border-2 border-[#c83e2b] bg-[#fceae7] text-[#8d2416] font-mono text-xs flex items-center justify-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{statusMessage || 'Connection failed. Check room code or retry.'}</span>
              </div>
            )}

            {/* Clean 3-Action Entry: Join, Host (Player), Host (TV Display) */}
            <form onSubmit={handleJoin} className="flex flex-col gap-3">
              <div>
                <label className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#5b564b] mb-1.5">
                  Join Existing Table
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={inputRoomCode}
                    onChange={(e) => setInputRoomCode(e.target.value.toUpperCase())}
                    placeholder="ROOM CODE"
                    maxLength={10}
                    className="input-print flex-1 px-3 py-3 text-center font-mono font-bold text-base tracking-widest uppercase"
                  />
                  <button
                    type="submit"
                    disabled={!inputRoomCode.trim()}
                    className="btn-stamp bg-[#2b5b6c] text-[#faf6ec] px-6 py-3 text-base"
                  >
                    Join
                  </button>
                </div>
              </div>

              <div className="relative flex py-2 items-center">
                <div className="flex-grow border-t border-dashed border-[#b8ae99]"></div>
                <span className="flex-shrink mx-3 font-mono text-[10px] text-[#6d6759] uppercase font-bold tracking-wider">
                  Or Host a New Table
                </span>
                <div className="flex-grow border-t border-dashed border-[#b8ae99]"></div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleCreateWithRole('player')}
                  className="btn-stamp py-3.5 px-4 bg-[#d9a441] text-[#1f2022] text-lg flex items-center justify-center gap-2"
                >
                  <Smartphone className="w-4 h-4 shrink-0" strokeWidth={2.4} />
                  <span>Host (Player)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCreateWithRole('spectator_tv')}
                  className="btn-stamp py-3.5 px-4 bg-[#4e3463] text-[#faf6ec] text-lg flex items-center justify-center gap-2"
                >
                  <Tv className="w-4 h-4 shrink-0" strokeWidth={2.4} />
                  <span>Host (Display)</span>
                </button>
              </div>
              <p className="font-mono text-[10px] text-[#6d6759] text-center mt-1">
                Customize your name, icon &amp; color once inside the lobby.
              </p>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const isMyReady = !!localPlayer?.ready;

  const handleSelectGame = (gameId: GameId) => {
    updateSettings({ gameId, lobbyStage: 'setup' });
  };

  return (
    <div className="min-h-screen tex-hub flex flex-col justify-between px-4 py-6 md:px-8 md:py-8">
      <div className="w-full max-w-5xl mx-auto flex flex-col gap-7">
        {/* Top Nameplate & Room Ticket */}
        <header className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-stretch gap-2.5 flex-wrap">
            <div className="card-print bg-[#faf6ec] px-5 py-2 flex items-center gap-2.5">
              <span className="font-display text-3xl md:text-4xl font-extrabold leading-none tracking-wider text-[#1f2022]">
                {BRAND.wordmark}
              </span>
            </div>

            <div className="bg-[#e7decb] text-[#1f2022] border-2 border-[#1f2022] border-l-2 border-l-dashed shadow-[3px_3px_0_#10110f] rounded-md px-3.5 py-1.5 flex flex-col justify-center">
              <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-[#5b564b]">
                Room Code
              </span>
              <span className="font-mono text-lg font-bold tracking-widest leading-tight">
                {roomCode}
              </span>
            </div>

            <button
              type="button"
              onClick={copyShareLink}
              className="btn-stamp bg-[#faf6ec] text-[#1f2022] px-3 py-1.5 text-xs font-mono flex items-center gap-1.5"
              title="Copy share link"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-[#2b5b6c]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'COPIED' : 'LINK'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="btn-stamp bg-[#faf6ec] text-[#1f2022] px-3 py-1.5 text-xs font-mono flex items-center gap-1.5"
              title="Show QR code"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>QR</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {canControlLobby && players.some((p) => p.role === 'spectator_tv' && p.connected) && (
              <button
                type="button"
                onClick={() => updateSettings({ displayMusicMuted: !roomSettings.displayMusicMuted })}
                className={`btn-stamp px-3 py-2 text-xs font-mono flex items-center gap-1.5 ${
                  !roomSettings.displayMusicMuted
                    ? 'bg-[#d9a441] text-[#1f2022]'
                    : 'bg-[#ede5d4] text-[#5b564b]'
                }`}
                title={!roomSettings.displayMusicMuted ? 'Mute Display music' : 'Unmute Display music'}
              >
                <Music className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {!roomSettings.displayMusicMuted ? 'TV On' : 'TV Muted'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={disconnect}
              className="btn-stamp bg-[#c83e2b] text-[#faf6ec] px-3.5 py-2 text-sm flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4" strokeWidth={2.4} />
              <span>Leave</span>
            </button>
          </div>
        </header>

        {/* Non-blocking reconnect banner when a client is recovering from a blip / app switch */}
        {!isHost && status !== 'connected' && (
          <div className="card-print bg-[#fff3cd] border-[#d9a441] text-[#6b4e00] px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap font-mono text-xs">
            <span className="inline-flex items-center gap-2 font-bold">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>{statusMessage || 'Reconnecting to room host...'}</span>
            </span>
            <button
              type="button"
              onClick={retryReconnect}
              className="btn-stamp bg-[#faf6ec] text-[#1f2022] px-3 py-1 text-[11px] font-bold"
            >
              Retry Now
            </button>
          </div>
        )}

        {/* In-Lobby Player Customization & Ready Up Bar */}
        {localPlayer && localPlayer.role === 'player' && (
          <section className="card-print-lg bg-[#faf6ec] p-4 md:p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2.5 flex-1 min-w-[200px]">
                <span
                  className="w-10 h-10 rounded-full border-2 border-[#1f2022] flex items-center justify-center text-xl shrink-0 shadow-[2px_2px_0_#1f2022]"
                  style={{ backgroundColor: `${color}45` }}
                >
                  {avatar}
                </span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    setName(nextName);
                    updateLocalPlayer({ name: nextName.trim() || (isHost ? 'Host' : 'Player') });
                  }}
                  placeholder="Your nickname..."
                  maxLength={15}
                  className="input-print flex-1 max-w-xs px-3 py-2 text-sm font-bold"
                />
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() =>
                    updateLocalPlayer({
                      role: 'spectator_tv',
                      name: 'Spectator Display',
                      avatar: '📺',
                      ready: true
                    })
                  }
                  className="btn-stamp bg-[#ede5d4] text-[#1f2022] px-3 py-2 text-xs font-mono inline-flex items-center gap-1.5"
                  title="Switch this device to Spectator Display (TV mode)"
                >
                  <Tv className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Switch to Display</span>
                  <span className="sm:hidden">Display</span>
                </button>
                {!canControlLobby && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = !isMyReady;
                      if (next) audio.playReadyUp();
                      updateLocalPlayer({ ready: next });
                    }}
                    className={`btn-stamp px-5 py-2 text-base flex items-center gap-1.5 ${
                      isMyReady
                        ? 'bg-[#2e6f56] text-[#faf6ec]'
                        : 'bg-[#d9a441] text-[#1f2022]'
                    }`}
                  >
                    {isMyReady && <Check className="w-4 h-4" strokeWidth={3} />}
                    <span>{isMyReady ? 'Ready!' : 'Ready Up'}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-dashed border-[#c9bfa9]">
              <div className="flex flex-wrap gap-1.5">
                {AVATARS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      setAvatar(emoji);
                      updateLocalPlayer({ avatar: emoji });
                    }}
                    className={`w-8 h-8 rounded border-2 flex items-center justify-center text-base transition ${
                      avatar === emoji
                        ? 'bg-[#d9a441] border-[#1f2022] shadow-[1.5px_1.5px_0_#1f2022] -translate-y-0.5'
                        : 'bg-[#ede5d4] border-[#c4b9a3] hover:border-[#1f2022]'
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setColor(c);
                      updateLocalPlayer({ color: c });
                    }}
                    style={{ backgroundColor: c }}
                    className={`w-6 h-6 rounded-full border-2 border-[#1f2022] transition ${
                      color === c
                        ? 'scale-110 ring-2 ring-[#2d1f3c] ring-offset-1 ring-offset-[#faf6ec]'
                        : 'opacity-85 hover:opacity-100'
                    }`}
                    aria-label={`Select color ${c}`}
                  />
                ))}
              </div>
            </div>
          </section>
        )}

        {/* STAGE 1: Six Tactile Game Boxes (Host/Leader clicks a box to open themed Stage 2 setup) */}
        {(!canControlLobby || lobbyStage === 'pick') && (
          <GameBoxGrid
            selectedGameId={roomSettings.gameId}
            canControlLobby={canControlLobby}
            onSelectGame={handleSelectGame}
          />
        )}

        {/* STAGE 2: Themed Game-Specific Setup & Player Roster */}
        {(!canControlLobby || lobbyStage === 'setup') && (
          <GameSetupPanel
            gameId={roomSettings.gameId}
            players={players}
            localPlayer={localPlayer}
            roomSettings={roomSettings}
            isHost={isHost}
            canControlLobby={canControlLobby}
            geminiApiKey={geminiApiKey}
            localBotState={localBotState}
            onChangeGame={() => updateSettings({ lobbyStage: 'pick' })}
            onUpdateSettings={updateSettings}
            onAddBot={addBot}
            onRestoreSavedBots={restoreSavedStrategyBots}
            onRemoveBot={removeBot}
            onUpdateBot={updateBot}
            onSetBotPersonality={setBotPersonality}
            onSetPlayerTeam={setPlayerTeam}
            onUpdateLocalPlayer={updateLocalPlayer}
            onPassHostTo={passHostTo}
            onKickPlayer={kickPlayer}
            onOpenBotSettings={() => setShowBotModal(true)}
            onOpenAddGeminiBot={() => setShowAddBotModal(true)}
            onStartGame={() => {
              audio.playGameStart();
              startActiveGame();
            }}
          />
        )}
      </div>

      {/* QR Code Modal */}
      {showQrModal && (
        <div
          className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50 animate-fade-in"
          onClick={() => setShowQrModal(false)}
        >
          <div
            className="card-print-lg bg-[#faf6ec] p-6 flex flex-col items-center max-w-sm w-full text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-3xl font-extrabold uppercase tracking-wider text-[#1f2022]">
              Scan to Join Table
            </h3>
            <span className="stamp-badge text-xs bg-[#e3d8c1] border border-[#1f2022] px-2.5 py-0.5 mt-1 mb-4">
              CODE: {roomCode}
            </span>
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt="Room QR Code"
                className="w-56 h-56 rounded-md bg-white p-2 border-2 border-[#1f2022] shadow-[3px_3px_0_#1f2022] mb-4"
              />
            )}
            <p className="font-mono text-[11px] text-[#5b564b] mb-4">
              Point any phone camera at this ticket to join immediately.
            </p>
            <button
              type="button"
              onClick={() => setShowQrModal(false)}
              className="btn-stamp w-full py-2.5 bg-[#1f2022] text-[#faf6ec] text-base"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Bot & AI Settings Modal */}
      <BotSettingsModal
        isOpen={showBotModal}
        onClose={() => setShowBotModal(false)}
        apiKey={geminiApiKey}
        onSaveApiKey={(key) => setGeminiApiKey(key)}
        model={geminiModel}
        onSaveModel={(model) => setGeminiModel(model)}
        creativeModel={geminiCreativeModel}
        onSaveCreativeModel={(m) => setGeminiCreativeModel(m)}
        thinkingLevel={geminiThinkingLevel}
        onSaveThinkingLevel={(lvl) => setGeminiThinkingLevel(lvl)}
      />

      {/* Add Bot Modal */}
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
};
