import React, { useState, useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeftRight,
  Check,
  Copy,
  Cpu,
  Crown,
  Dices,
  Gauge,
  LogOut,
  Plus,
  QrCode,
  Radio,
  Settings,
  Smartphone,
  Sparkles,
  Tv,
  X,
  AlertTriangle,
  Loader2,
  Bot,
  EyeOff
} from 'lucide-react';
import { useNetwork } from '../../network/NetworkContext';
import { generateRoomCode } from '../../network/peerService';
import { PlayerRole, StrategyBotPersonality, TeamId } from '../../types/network';
import {
  cycleStrategyPersonality,
  GAME_META,
  getLaunchIssue,
  partitionPlayersForGame,
  STRATEGY_PERSONALITIES
} from '../../config/games';
import { SketchMode } from '../../types/sketch';
import { BotSettingsModal } from '../modals/BotSettingsModal';
import { AddBotModal } from '../modals/AddBotModal';
import { localBotService, LocalBotState } from '../../services/localBotService';
import { APP_PROTOCOL, BRAND } from '../../config/brand';
import { audio } from '../../utils/audioService';

const AVATARS = ['🧠', '🦊', '🐯', '🐙', '🚀', '💎', '🍕', '🍄', '🦄', '⚡', '🦉', '🎨'];
const COLORS = [
  '#3f7e7d', '#2b5b6c', '#5aa6c8', '#6c4d82',
  '#b55d9a', '#e07a9a', '#c83e2b', '#c96a42',
  '#d9a441', '#f2d64b', '#7ea172', '#5c3d28'
];

const SpectrumBoxArt: React.FC = () => (
  <svg className="w-full h-36 md:h-44" viewBox="0 0 360 185" aria-hidden="true">
    <g transform="translate(180,162)">
      <path d="M-132 0 A132 132 0 0 1 -88 -98 L0 0 Z" fill="#2d8a85" stroke="#1f2022" strokeWidth="3" />
      <path d="M-88 -98 A132 132 0 0 1 -34 -127 L0 0 Z" fill="#4aa39c" stroke="#1f2022" strokeWidth="3" />
      <path d="M-34 -127 A132 132 0 0 1 24 -129 L0 0 Z" fill="#e0a833" stroke="#1f2022" strokeWidth="3" />
      <path d="M24 -129 A132 132 0 0 1 83 -102 L0 0 Z" fill="#ea8447" stroke="#1f2022" strokeWidth="3" />
      <path d="M83 -102 A132 132 0 0 1 132 0 L0 0 Z" fill="#d95d42" stroke="#1f2022" strokeWidth="3" />
      <path d="M-132 0 A132 132 0 0 1 132 0" fill="none" stroke="#1f2022" strokeWidth="4.5" />
      <line x1="-132" y1="0" x2="132" y2="0" stroke="#1f2022" strokeWidth="3.5" />
      <line x1="0" y1="0" x2="58" y2="-114" stroke="#1f2022" strokeWidth="9" strokeLinecap="round" />
      <line x1="0" y1="0" x2="58" y2="-114" stroke="#f6efe1" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="0" cy="0" r="16" fill="#f6efe1" stroke="#1f2022" strokeWidth="3" />
      <circle cx="0" cy="0" r="6" fill="#c96a42" stroke="#1f2022" strokeWidth="2.5" />
    </g>
  </svg>
);

const CipherBoxArt: React.FC = () => (
  <svg className="w-full h-36 md:h-44" viewBox="0 0 360 185" aria-hidden="true">
    <rect x="20" y="10" width="320" height="165" fill="none" stroke="#474a42" strokeWidth="1.5" />
    <line x1="20" y1="51" x2="340" y2="51" stroke="#353831" strokeWidth="1" />
    <line x1="20" y1="92" x2="340" y2="92" stroke="#353831" strokeWidth="1" />
    <line x1="20" y1="133" x2="340" y2="133" stroke="#353831" strokeWidth="1" />
    <line x1="100" y1="10" x2="100" y2="175" stroke="#353831" strokeWidth="1" />
    <line x1="180" y1="10" x2="180" y2="175" stroke="#353831" strokeWidth="1" />
    <line x1="260" y1="10" x2="260" y2="175" stroke="#353831" strokeWidth="1" />
    <g fill="#f3ede0">
      <circle cx="44" cy="32" r="3.8" />
      <circle cx="62" cy="32" r="3.8" />
      <circle cx="44" cy="52" r="3.8" />
      <circle cx="80" cy="52" r="3.8" />
      <circle cx="62" cy="72" r="3.8" />
      <circle cx="44" cy="92" r="3.8" />
    </g>
    <g transform="translate(180,92)">
      <circle r="68" fill="none" stroke="#f3ede0" strokeWidth="1.5" />
      <circle r="51" fill="none" stroke="#f3ede0" strokeWidth="1.2" opacity="0.8" />
      <circle r="34" fill="none" stroke="#f3ede0" strokeWidth="1.2" opacity="0.6" />
      <circle r="17" fill="none" stroke="#f3ede0" strokeWidth="1.2" opacity="0.5" />
      <path d="M0 0 L64 22 A68 68 0 0 1 18 65 Z" fill="#c83e2b" opacity="0.82" />
    </g>
    <g transform="translate(270,116)">
      <rect x="-24" y="-24" width="48" height="48" rx="10" fill="#f3ede0" stroke="#1a1b19" strokeWidth="2" />
      <circle cx="0" cy="0" r="17" fill="#c83e2b" stroke="#1a1b19" strokeWidth="2" />
      <circle cx="-5" cy="-5" r="4.5" fill="#fff" opacity="0.38" />
    </g>
  </svg>
);

const SketchBoxArt: React.FC = () => (
  <svg className="w-full h-36 md:h-44" viewBox="0 0 360 185" aria-hidden="true">
    <rect x="26" y="16" width="308" height="154" rx="10" fill="#fffdf8" stroke="#1f2022" strokeWidth="3.5" />
    <path d="M26 56 H334 M26 96 H334 M26 136 H334 M96 16 V170 M166 16 V170 M236 16 V170 M306 16 V170" stroke="#2b5b6c" strokeWidth="0.9" opacity="0.22" />
    <path d="M72 126 C92 70, 146 68, 174 106 S246 138, 266 78" fill="none" stroke="#c83e2b" strokeWidth="6" strokeLinecap="round" />
    <path d="M88 52 L106 34 L124 52 Z" fill="#d9a441" stroke="#1f2022" strokeWidth="2.5" strokeLinejoin="round" />
    <circle cx="248" cy="54" r="16" fill="#2b5b6c" stroke="#1f2022" strokeWidth="2.5" />
    <g transform="translate(242,118) rotate(-28)">
      <rect x="-42" y="-7" width="70" height="14" rx="2" fill="#d9a441" stroke="#1f2022" strokeWidth="2.5" />
      <polygon points="28,-7 46,0 28,7" fill="#faf6ec" stroke="#1f2022" strokeWidth="2.5" strokeLinejoin="round" />
      <polygon points="39,-3 46,0 39,3" fill="#1f2022" />
      <rect x="-52" y="-7" width="10" height="14" rx="2" fill="#c96a42" stroke="#1f2022" strokeWidth="2.5" />
    </g>
  </svg>
);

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
    setPlayerTeam,
    setBotPersonality,
    passHostTo,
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
  const [lobbyStage, setLobbyStage] = useState<'pick' | 'setup'>('pick');
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [localBotState, setLocalBotState] = useState<LocalBotState>(() => localBotService.getState());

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
          ready: false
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
      ready: targetRole === 'spectator_tv' ? true : false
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
      ready: false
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
        <span
          className="fixed top-3 right-4 font-mono text-[10px] font-semibold tracking-widest text-[#e6dcf0]/45 select-none pointer-events-none"
          aria-label="App version"
        >
          v{APP_PROTOCOL.version}
        </span>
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

  const currentGameMeta = GAME_META[roomSettings.gameId];
  const { activeSeats, overflowSpectators } = partitionPlayersForGame(players, roomSettings.gameId);
  const overflowIds = new Set(overflowSpectators.map((p) => p.id));
  const launchIssue = getLaunchIssue(players, roomSettings.gameId);
  const launchBlocked = !!launchIssue?.blocking;
  const isStrategyGame = currentGameMeta.botKind === 'strategy';
  const usesTeams = currentGameMeta.usesTeams;

  // ==================== INSIDE ROOM: DUAL-IDENTITY TABLETOP HUB ====================
  const playablePlayers = activeSeats;
  const playableCount = playablePlayers.length;
  const hostIsTv = players.some((p) => p.isHost && p.role === 'spectator_tv');
  const controllerPlayerId = hostIsTv
    ? players.find((p) => !p.isBot && p.role === 'player' && p.connected)?.id
    : players.find((p) => p.isHost)?.id;
  const isPlayerReadyOrController = (p: typeof players[number]) =>
    p.isBot || !!p.ready || p.id === controllerPlayerId;
  const readyCount = playablePlayers.filter(isPlayerReadyOrController).length;
  const allReady = playableCount > 0 && readyCount === playableCount;
  const isMyReady = !!localPlayer?.ready;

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

          <button
            type="button"
            onClick={disconnect}
            className="btn-stamp bg-[#c83e2b] text-[#faf6ec] px-3.5 py-2 text-sm flex items-center gap-1.5"
          >
            <LogOut className="w-4 h-4" strokeWidth={2.4} />
            <span>Leave</span>
          </button>
        </header>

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

        {/* STAGE 1: Six Physical Game Boxes (Host clicks a box to enter Stage 2 setup) */}
        <section className={`grid grid-cols-1 md:grid-cols-3 gap-5 ${canControlLobby && lobbyStage === 'setup' ? 'hidden' : ''}`}>
          {/* SPECTRUM BOX */}
          <button
            type="button"
            disabled={!canControlLobby}
            onClick={() => {
              if (!canControlLobby) return;
              updateSettings({ gameId: 'spectrum' });
              setLobbyStage('setup');
            }}
            className={`text-left p-5 md:p-6 rounded-xl border-[3px] flex flex-col justify-between transition duration-150 ${
              roomSettings.gameId === 'spectrum'
                ? 'bg-[#f6efe1] text-[#1f2022] border-[#d9a441] shadow-[6px_6px_0_#d9a441] -translate-y-0.5'
                : 'bg-[#f6efe1] text-[#1f2022] border-[#1f2022] shadow-[5px_5px_0_#0f100e] opacity-80 hover:opacity-100 hover:-translate-y-0.5'
            } ${!canControlLobby ? 'cursor-default' : 'cursor-pointer'}`}
          >
            <div className="w-full flex items-center justify-between mb-1">
              <span
                className={`stamp-badge text-[10px] px-2 py-0.5 border-[1.5px] ${
                  roomSettings.gameId === 'spectrum'
                    ? 'bg-[#d9a441] text-[#1f2022] border-[#1f2022]'
                    : 'bg-[#ede5d4] text-[#5b564b] border-[#1f2022]'
                }`}
              >
                {roomSettings.gameId === 'spectrum' ? 'SELECTED' : 'SELECT BOX'}
              </span>
              <span className="stamp-badge text-[10px] px-2 py-0.5 border-[1.5px] border-[#1f2022] bg-[#fffaf0]">
                2–12 PLAYERS
              </span>
            </div>

            <SpectrumBoxArt />

            <div className="text-center mt-1">
              <h2 className="font-display text-5xl md:text-6xl font-extrabold leading-none tracking-wider">
                SPECTRUM
              </h2>
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#5b564b] mt-2">
                Read the room on a 0–100 analog dial
              </p>
            </div>
          </button>

          {/* CIPHER BOX */}
          <button
            type="button"
            disabled={!canControlLobby}
            onClick={() => {
              if (!canControlLobby) return;
              updateSettings({ gameId: 'cipher' });
              setLobbyStage('setup');
            }}
            className={`text-left p-5 md:p-6 rounded-xl border-[3px] flex flex-col justify-between transition duration-150 ${
              roomSettings.gameId === 'cipher'
                ? 'bg-[#1a1b19] text-[#f3ede0] border-[#c83e2b] shadow-[6px_6px_0_#c83e2b] -translate-y-0.5'
                : 'bg-[#1a1b19] text-[#f3ede0] border-[#f3ede0] shadow-[5px_5px_0_#0f100e] opacity-80 hover:opacity-100 hover:-translate-y-0.5'
            } ${!canControlLobby ? 'cursor-default' : 'cursor-pointer'}`}
          >
            <div className="w-full flex items-center justify-between mb-1">
              <span
                className={`stamp-badge text-[10px] px-2 py-0.5 border-[1.5px] ${
                  roomSettings.gameId === 'cipher'
                    ? 'bg-[#c83e2b] text-[#faf6ec] border-[#faf6ec]'
                    : 'bg-[#2a2c28] text-[#dfd7c5] border-[#f3ede0]'
                }`}
              >
                {roomSettings.gameId === 'cipher' ? 'SELECTED' : 'SELECT BOX'}
              </span>
              <span className="stamp-badge text-[10px] px-2 py-0.5 border-[1.5px] border-[#f3ede0] bg-[#292b27] text-[#f3ede0]">
                4–8 PLAYERS
              </span>
            </div>

            <CipherBoxArt />

            <div className="text-center mt-1">
              <h2 className="font-display text-5xl md:text-6xl font-extrabold leading-none tracking-wider">
                CIPHER
              </h2>
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#c5bdaa] mt-2">
                Transmit clues. Intercept the code.
              </p>
            </div>
          </button>

          {/* SKETCH BOX */}
          <button
            type="button"
            disabled={!canControlLobby}
            onClick={() => {
              if (!canControlLobby) return;
              updateSettings({ gameId: 'sketch' });
              setLobbyStage('setup');
            }}
            className={`text-left p-5 md:p-6 rounded-xl border-[3px] flex flex-col justify-between transition duration-150 ${
              roomSettings.gameId === 'sketch'
                ? 'bg-[#fffdf8] text-[#1f2022] border-[#2b5b6c] shadow-[6px_6px_0_#2b5b6c] -translate-y-0.5'
                : 'bg-[#fffdf8] text-[#1f2022] border-[#1f2022] shadow-[5px_5px_0_#0f100e] opacity-80 hover:opacity-100 hover:-translate-y-0.5'
            } ${!canControlLobby ? 'cursor-default' : 'cursor-pointer'}`}
          >
            <div className="w-full flex items-center justify-between mb-1">
              <span
                className={`stamp-badge text-[10px] px-2 py-0.5 border-[1.5px] ${
                  roomSettings.gameId === 'sketch'
                    ? 'bg-[#2b5b6c] text-[#faf6ec] border-[#1f2022]'
                    : 'bg-[#ede5d4] text-[#5b564b] border-[#1f2022]'
                }`}
              >
                {roomSettings.gameId === 'sketch' ? 'SELECTED' : 'SELECT BOX'}
              </span>
              <span className="stamp-badge text-[10px] px-2 py-0.5 border-[1.5px] border-[#1f2022] bg-[#f4efe4]">
                2–10 PLAYERS
              </span>
            </div>

            <SketchBoxArt />

            <div className="text-center mt-1">
              <h2 className="font-display text-4xl md:text-[2.6rem] font-extrabold leading-none tracking-wider">
                PASS THE PICTURE
              </h2>
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#5b564b] mt-2">
                Pass-and-draw chains &amp; Doodle-Lie bluffs
              </p>
            </div>
          </button>

          {/* Box 4: BIDDING WAR */}
          <button
            type="button"
            disabled={!canControlLobby}
            onClick={() => {
              if (!canControlLobby) return;
              updateSettings({ gameId: 'bidding_war' });
              setLobbyStage('setup');
            }}
            className={`text-left p-5 md:p-6 rounded-xl border-[3px] flex flex-col justify-between transition duration-150 ${
              roomSettings.gameId === 'bidding_war'
                ? 'bg-[#3f4a32] text-[#efe6cf] border-[#d4b26a] shadow-[6px_6px_0_#d4b26a] -translate-y-0.5'
                : 'bg-[#3f4a32] text-[#efe6cf] border-[#1f2022] shadow-[5px_5px_0_#0f100e] opacity-85 hover:opacity-100 hover:-translate-y-0.5'
            } ${!canControlLobby ? 'cursor-default' : 'cursor-pointer'}`}
          >
            <div className="w-full flex items-center justify-between mb-3">
              <span
                className={`stamp-badge text-[10px] px-2 py-0.5 border-[1.5px] ${
                  roomSettings.gameId === 'bidding_war'
                    ? 'bg-[#d4b26a] text-[#1a1f14] border-[#1a1f14]'
                    : 'bg-[#2f3825] text-[#efe6cf] border-[#d4b26a]/60'
                }`}
              >
                {roomSettings.gameId === 'bidding_war' ? 'SELECTED' : 'SELECT BOX'}
              </span>
              <span className="stamp-badge text-[10px] px-2 py-0.5 border-[1.5px] border-[#d4b26a]/70 bg-[#2f3825]">
                2 PLAYERS
              </span>
            </div>
            <div className="text-center my-2">
              <span className="font-mono text-4xl font-extrabold tracking-widest text-[#d4b26a]">
                ⚔️ 13
              </span>
            </div>
            <div className="text-center mt-1">
              <h2 className="font-display text-4xl font-extrabold leading-none tracking-wider">
                BIDDING WAR
              </h2>
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#efe6cf]/75 mt-2">
                Sum-bidding duel &amp; 4-card war
              </p>
            </div>
          </button>

          {/* Box 5: CANCEL-OUT */}
          <button
            type="button"
            disabled={!canControlLobby}
            onClick={() => {
              if (!canControlLobby) return;
              updateSettings({ gameId: 'cancel_out' });
              setLobbyStage('setup');
            }}
            className={`text-left p-5 md:p-6 rounded-xl border-[3px] flex flex-col justify-between transition duration-150 ${
              roomSettings.gameId === 'cancel_out'
                ? 'bg-[#2a1930] text-[#fef3c7] border-[#f5c451] shadow-[6px_6px_0_#f5c451] -translate-y-0.5'
                : 'bg-[#2a1930] text-[#fef3c7] border-[#1f2022] shadow-[5px_5px_0_#0f100e] opacity-85 hover:opacity-100 hover:-translate-y-0.5'
            } ${!canControlLobby ? 'cursor-default' : 'cursor-pointer'}`}
          >
            <div className="w-full flex items-center justify-between mb-3">
              <span
                className={`stamp-badge text-[10px] px-2 py-0.5 border-[1.5px] ${
                  roomSettings.gameId === 'cancel_out'
                    ? 'bg-[#e05a47] text-[#fef3c7] border-[#140b18]'
                    : 'bg-[#1a0f1f] text-[#fef3c7] border-[#f5c451]/60'
                }`}
              >
                {roomSettings.gameId === 'cancel_out' ? 'SELECTED' : 'SELECT BOX'}
              </span>
              <span className="stamp-badge text-[10px] px-2 py-0.5 border-[1.5px] border-[#f5c451]/70 bg-[#1a0f1f]">
                3–8 PLAYERS
              </span>
            </div>
            <div className="text-center my-2">
              <span className="font-mono text-4xl font-extrabold tracking-widest text-[#5eead4]">
                ✖ 🎱
              </span>
            </div>
            <div className="text-center mt-1">
              <h2 className="font-display text-4xl font-extrabold leading-none tracking-wider">
                CANCEL-OUT
              </h2>
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#fef3c7]/75 mt-2">
                Co-op 1-word hints &bull; dupes drop
              </p>
            </div>
          </button>

          {/* Box 6: POISON PILL */}
          <button
            type="button"
            disabled={!canControlLobby}
            onClick={() => {
              if (!canControlLobby) return;
              updateSettings({ gameId: 'poison_pill' });
              setLobbyStage('setup');
            }}
            className={`text-left p-5 md:p-6 rounded-xl border-[3px] flex flex-col justify-between transition duration-150 ${
              roomSettings.gameId === 'poison_pill'
                ? 'bg-[#e9f2ee] text-[#1c2426] border-[#e0483e] shadow-[6px_6px_0_#e0483e] -translate-y-0.5'
                : 'bg-[#e9f2ee] text-[#1c2426] border-[#1c2426] shadow-[5px_5px_0_#0f100e] opacity-85 hover:opacity-100 hover:-translate-y-0.5'
            } ${!canControlLobby ? 'cursor-default' : 'cursor-pointer'}`}
          >
            <div className="w-full flex items-center justify-between mb-3">
              <span
                className={`stamp-badge text-[10px] px-2 py-0.5 border-[1.5px] ${
                  roomSettings.gameId === 'poison_pill'
                    ? 'bg-[#e0483e] text-white border-[#1c2426]'
                    : 'bg-[#fafcf9] text-[#1c2426] border-[#1c2426]'
                }`}
              >
                {roomSettings.gameId === 'poison_pill' ? 'SELECTED' : 'SELECT BOX'}
              </span>
              <span className="stamp-badge text-[10px] px-2 py-0.5 border-[1.5px] border-[#1c2426] bg-[#fafcf9]">
                2–6 PLAYERS
              </span>
            </div>
            <div className="text-center my-2">
              <span className="font-mono text-4xl font-extrabold tracking-widest">
                💊 ☠️
              </span>
            </div>
            <div className="text-center mt-1">
              <h2 className="font-display text-4xl font-extrabold leading-none tracking-wider">
                POISON PILL
              </h2>
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#1c2426]/70 mt-2">
                Bluff-and-flip &bull; dodge the trap
              </p>
            </div>
          </button>
        </section>

        {/* STAGE 2: Game-Specific Setup & Players Strip */}
        <section className={`relative pt-3 ${canControlLobby && lobbyStage === 'pick' ? 'hidden' : ''}`}>
          <div className="inline-flex items-center gap-2 bg-[#e3d8c1] text-[#1f2022] border-2 border-[#1f2022] border-b-0 rounded-t-md px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest ml-4 relative z-10 -mb-[2px]">
            <span>Players in Room ({players.length})</span>
            <span className="opacity-40">&bull;</span>
            <span>{canControlLobby ? (isHost ? 'You are Host' : 'Room Leader') : 'Host controls launch'}</span>
          </div>

          <div className="card-print-lg bg-[#faf6ec] rounded-tl-md p-4 md:p-5 flex flex-col gap-4">
            {/* Host / Room Leader Toolbar (Game-Aware!) */}
            {canControlLobby && (
              <div className="flex items-center justify-between gap-3 flex-wrap pb-3 border-b border-dashed border-[#c9bfa9]">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setLobbyStage('pick')}
                    className="btn-stamp bg-[#ede5d4] text-[#1f2022] px-2.5 py-1.5 text-xs font-mono"
                  >
                    ← Change Game
                  </button>
                  {isStrategyGame ? (
                    STRATEGY_PERSONALITIES.map((pers) => (
                      <button
                        key={pers.id}
                        type="button"
                        onClick={() =>
                          addBot(
                            pers.id === 'chaos' ? 'chaos' : 'local',
                            'white',
                            undefined,
                            undefined,
                            `${pers.label} Bot`,
                            undefined,
                            undefined,
                            pers.id
                          )
                        }
                        className="btn-stamp bg-[#f3ead6] text-[#1f2022] px-2.5 py-1.5 text-xs font-mono flex items-center gap-1"
                        title={pers.blurb}
                      >
                        <Plus className="w-3 h-3" />
                        <span>{pers.label}</span>
                      </button>
                    ))
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => addBot('chaos')}
                        className="btn-stamp bg-[#fceae7] text-[#8d2416] px-2.5 py-1.5 text-xs font-mono flex items-center gap-1"
                        title="Add Chaos Bot (Guess Goblin)"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <Dices className="w-3.5 h-3.5" />
                        <span>Chaos Bot</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => addBot('local')}
                        className="btn-stamp bg-[#e8f2ee] text-[#1f4d43] px-2.5 py-1.5 text-xs font-mono flex items-center gap-1"
                        title="Add Free On-Device Local AI Bot (bge-small, ~33 MB cached once)"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <Cpu className="w-3.5 h-3.5" />
                        <span>Local AI</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!geminiApiKey) {
                            setShowBotModal(true);
                          } else {
                            setShowAddBotModal(true);
                          }
                        }}
                        className="btn-stamp bg-[#e5f0f2] text-[#1f3b45] px-2.5 py-1.5 text-xs font-mono flex items-center gap-1"
                        title="Add Gemini LLM Bot"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <Bot className="w-3.5 h-3.5" />
                        <span>AI Bot</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowBotModal(true)}
                        className="btn-stamp bg-[#ede5d4] text-[#1f2022] p-1.5"
                        title="Bot & API Settings"
                        aria-label="Bot and API Settings"
                      >
                        <Settings className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>

                {roomSettings.gameId === 'spectrum' && (
                  <label className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-[#1f2022] cursor-pointer select-none">
                    <EyeOff className="w-3.5 h-3.5 text-[#5b564b]" />
                    <span>Blind Guessing</span>
                    <input
                      type="checkbox"
                      checked={roomSettings.blindGuessing}
                      onChange={(e) => updateSettings({ blindGuessing: e.target.checked })}
                      className="w-4 h-4 accent-[#c96a42] rounded cursor-pointer"
                    />
                  </label>
                )}

                {roomSettings.gameId === 'cipher' && (
                  <label className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-[#1f2022]">
                    <span>Guessing:</span>
                    <select
                      value={roomSettings.cipherConsensusMode || 'rotating'}
                      onChange={(e) =>
                        updateSettings({ cipherConsensusMode: e.target.value as 'rotating' | 'voting' })
                      }
                      className="input-print px-2 py-1 text-xs font-bold"
                    >
                      <option value="rotating">Rotating Guesser + Team Chat</option>
                      <option value="voting">Majority Vote + Team Chat</option>
                    </select>
                  </label>
                )}

                {roomSettings.gameId === 'sketch' && (
                  <label className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-[#1f2022]">
                    <span>Mode:</span>
                    <select
                      value={roomSettings.sketchMode || 'pass_and_bluff'}
                      onChange={(e) =>
                        updateSettings({ sketchMode: e.target.value as SketchMode })
                      }
                      className="input-print px-2 py-1 text-xs font-bold"
                    >
                      <option value="pass_and_bluff">Pass the Picture + Doodle-Lie</option>
                      <option value="pass_the_picture">Pass the Picture (Classic)</option>
                      <option value="doodle_lie">Doodle-Lie (Quick Play)</option>
                    </select>
                  </label>
                )}
              </div>
            )}

            {/* Local AI download status indicator */}
            {canControlLobby && localBotState.status !== 'idle' && players.some(p => p.botType === 'local') && (
              <div
                className={`px-3 py-1.5 rounded border font-mono text-[11px] flex items-center justify-between gap-2 ${
                  localBotState.status === 'ready'
                    ? 'bg-[#e8f2ee] border-[#3f7e7d] text-[#1f4d43]'
                    : localBotState.status === 'error'
                    ? 'bg-[#fceae7] border-[#c83e2b] text-[#8d2416]'
                    : 'bg-[#fff9ec] border-[#d9a441] text-[#6d4f12]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  {localBotState.status === 'loading' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Cpu className="w-3.5 h-3.5" />
                  )}
                  <span>{localBotState.message}</span>
                </span>
                {localBotState.status === 'loading' && (
                  <span className="font-bold">{localBotState.progress}%</span>
                )}
              </div>
            )}

            {/* Player Token Chips */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1">
              {players.map((p) => {
                const isMe = p.id === localPlayer?.id;
                return (
                  <div
                    key={p.id}
                    className={`p-2.5 rounded-md border-2 flex items-center justify-between gap-2 ${
                      isMe
                        ? 'bg-[#fff9ec] border-[#1f2022] shadow-[2px_2px_0_#d9a441]'
                        : p.isBot
                        ? 'bg-[#ede5d4]/75 border-dashed border-[#7d7564]'
                        : 'bg-[#ede5d4]/50 border-[#b8ae99]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-9 h-9 rounded-full border-2 border-[#1f2022] flex items-center justify-center text-base shrink-0 shadow-[1.5px_1.5px_0_rgba(0,0,0,0.2)]"
                        style={{ backgroundColor: `${p.color}38` }}
                      >
                        {p.avatar}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#1f2022] flex items-center gap-1.5 flex-wrap leading-tight">
                          <span className="truncate">{p.name}</span>
                          {isMe && (
                            <span className="font-mono text-[9px] uppercase text-[#2b5b6c] font-bold">
                              (You)
                            </span>
                          )}
                          {p.isBot && (
                            <span className="stamp-badge text-[9px] bg-[#1f2022] text-[#f3ede0] px-1.5 py-0.5">
                              {isStrategyGame
                                ? (p.botPersonality || 'balanced').toUpperCase()
                                : p.botModel
                                ? p.botModel.replace(/^models\//, '').replace(/^gemini-/, '')
                                : 'BOT'}
                            </span>
                          )}
                          {overflowIds.has(p.id) && (
                            <span className="stamp-badge text-[9px] bg-[#d9a441]/30 border border-[#1f2022] text-[#1f2022] px-1.5 py-0.5">
                              Spectating (Full)
                            </span>
                          )}
                          {p.systemPrompt && (
                            <span
                              className="stamp-badge text-[9px] bg-[#d9a441]/30 border border-[#1f2022] text-[#1f2022] px-1 py-0.5 inline-flex items-center gap-0.5 cursor-help"
                              title={`Persona: "${p.systemPrompt}"`}
                            >
                              <Sparkles className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 font-mono text-[10px] font-semibold">
                          {p.isHost && (
                            <span className="inline-flex items-center gap-0.5 text-[#9c6b14]">
                              <Crown className="w-3 h-3" /> Host
                            </span>
                          )}
                          {p.role !== 'spectator_tv' && isPlayerReadyOrController(p) && (
                            <span className="stamp-badge text-[9px] bg-[#2e6f56] text-[#faf6ec] px-1.5 py-0.5 inline-flex items-center gap-0.5">
                              <Check className="w-2.5 h-2.5" strokeWidth={3} />
                              Ready
                            </span>
                          )}
                          {p.role === 'spectator_tv' ? (
                            <span className="inline-flex items-center gap-0.5 text-[#2b5b6c]">
                              <Tv className="w-3 h-3" /> Spectator Display
                            </span>
                          ) : usesTeams ? (
                            <span
                              className={`px-1.5 py-0.2 rounded border text-[9px] uppercase font-bold ${
                                p.team === 'white'
                                  ? 'bg-white text-[#1f2022] border-[#1f2022]'
                                  : 'bg-[#1f2022] text-[#f3ede0] border-[#1f2022]'
                              }`}
                            >
                              {p.team}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {isMe && p.role === 'player' && usesTeams && (
                      <button
                        type="button"
                        onClick={() => {
                          const nextTeam: TeamId = p.team === 'white' ? 'black' : 'white';
                          updateLocalPlayer({ team: nextTeam });
                        }}
                        className="font-mono text-[10px] font-bold px-2 py-1 rounded border-[1.5px] border-[#1f2022] bg-[#faf6ec] hover:bg-[#e3d8c1] inline-flex items-center gap-1 shrink-0 transition"
                        title="Switch team"
                      >
                        <ArrowLeftRight className="w-3 h-3" />
                        <span>Team</span>
                      </button>
                    )}

                    {canControlLobby && p.isBot && (
                      <div className="flex items-center gap-1 shrink-0">
                        {isStrategyGame && (
                          <button
                            type="button"
                            onClick={() =>
                              setBotPersonality(
                                p.id,
                                cycleStrategyPersonality(p.botPersonality as StrategyBotPersonality)
                              )
                            }
                            className="font-mono text-[9px] font-bold uppercase px-1.5 py-1 rounded border-[1.5px] border-[#1f2022] bg-[#faf6ec] hover:bg-[#e3d8c1] transition"
                            title="Cycle strategy personality"
                          >
                            {(p.botPersonality || 'balanced').slice(0, 4)}
                          </button>
                        )}
                        {usesTeams && (
                          <button
                            type="button"
                            onClick={() => {
                              const nextTeam: TeamId = p.team === 'white' ? 'black' : 'white';
                              setPlayerTeam(p.id, nextTeam);
                            }}
                            className="font-mono text-[10px] font-bold px-1.5 py-1 rounded border-[1.5px] border-[#1f2022] bg-[#faf6ec] hover:bg-[#e3d8c1] transition"
                            title={`Move ${p.name} to ${p.team === 'white' ? 'Black' : 'White'} Team`}
                          >
                            <ArrowLeftRight className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => removeBot(p.id)}
                          className="p-1 rounded border-[1.5px] border-transparent hover:border-[#c83e2b] text-[#c83e2b] hover:bg-[#fceae7] transition"
                          title="Remove bot"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {isHost && !isMe && !p.isBot && p.connected && p.role === 'player' && (
                      <button
                        type="button"
                        onClick={() => passHostTo(p.id)}
                        className="font-mono text-[10px] font-bold px-1.5 py-1 rounded border-[1.5px] border-[#1f2022] bg-[#faf6ec] hover:bg-[#d9a441] inline-flex items-center gap-1 shrink-0 transition"
                        title={`Pass host role to ${p.name}`}
                      >
                        <Crown className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Footer Launch Bar */}
            <div className="flex items-center justify-between gap-4 pt-3 border-t border-dashed border-[#c9bfa9] flex-wrap">
              <div className="font-mono text-[11px] text-[#5b564b] flex items-center gap-2 flex-wrap">
                <span className="stamp-badge text-[10px] bg-[#ede5d4] border border-[#1f2022] px-2 py-0.5 text-[#1f2022]">
                  {readyCount}/{playableCount} Ready
                </span>
                <span>
                  Selected: <strong className="uppercase text-[#1f2022]">{currentGameMeta.name}</strong>
                </span>
                {launchIssue && (
                  <span
                    className={`font-mono text-[11px] font-bold px-2 py-0.5 rounded border ${
                      launchIssue.blocking
                        ? 'bg-[#fceae7] text-[#8d2416] border-[#c83e2b]'
                        : 'bg-[#fff3cd] text-[#6b4e00] border-[#d9a441]'
                    }`}
                  >
                    {launchIssue.message}
                  </span>
                )}
              </div>

              {canControlLobby ? (
                <button
                  type="button"
                  onClick={() => {
                    audio.playGameStart();
                    startActiveGame();
                  }}
                  disabled={!allReady || launchBlocked}
                  title={launchBlocked ? launchIssue?.message : !allReady ? 'Waiting for all players to Ready Up' : undefined}
                  className="btn-stamp bg-[#d9a441] text-[#1f2022] px-8 py-3 text-xl disabled:opacity-45"
                >
                  Start {currentGameMeta.name}
                </button>
              ) : (
                <span className="font-mono text-xs text-[#5b564b] bg-[#ede5d4] border border-dashed border-[#7d7564] px-3 py-2 rounded">
                  {allReady ? 'Waiting for host to launch...' : 'Tap Ready Up to start'}
                </span>
              )}
            </div>
          </div>
        </section>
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
