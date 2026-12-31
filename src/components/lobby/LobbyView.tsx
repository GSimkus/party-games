import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import { useNetwork } from '../../network/NetworkContext';
import { generateRoomCode } from '../../network/peerService';
import { PlayerRole, TeamId } from '../../types/network';
import { BotSettingsModal } from '../modals/BotSettingsModal';
import { AddBotModal } from '../modals/AddBotModal';

const AVATARS = ['🧠', '🦊', '🐯', '🐙', '🚀', '💎', '🍕', '🍄', '🦄', '⚡', '🦉', '🎨'];
const COLORS = ['#38bdf8', '#818cf8', '#c084fc', '#f43f5e', '#fb923c', '#4ade80', '#facc15'];

export const LobbyView: React.FC = () => {
  const {
    status,
    statusMessage,
    roomCode,
    isHost,
    localPlayer,
    players,
    roomSettings,
    geminiApiKey,
    setGeminiApiKey,
    geminiModel,
    setGeminiModel,
    addBot,
    removeBot,
    setPlayerTeam,
    createRoom,
    joinRoom,
    disconnect,
    updateSettings,
    updateLocalPlayer,
    startActiveGame
  } = useNetwork();

  // Local form states
  const [name, setName] = useState<string>(() => localStorage.getItem('bw_name') || '');
  const [avatar, setAvatar] = useState<string>(() => localStorage.getItem('bw_avatar') || '🧠');
  const [color, setColor] = useState<string>(() => localStorage.getItem('bw_color') || '#818cf8');
  const [role, setRole] = useState<PlayerRole>('player');
  const [team] = useState<TeamId>('white');
  const [inputRoomCode, setInputRoomCode] = useState<string>('');
  const [showQrModal, setShowQrModal] = useState<boolean>(false);
  const [showBotModal, setShowBotModal] = useState<boolean>(false);
  const [showAddBotModal, setShowAddBotModal] = useState<boolean>(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  // Check URL params for room code
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const codeParam = params.get('room');
    if (codeParam) {
      setInputRoomCode(codeParam.toUpperCase());
    }
  }, []);

  // Save profile to localStorage
  useEffect(() => {
    if (name) localStorage.setItem('bw_name', name);
    localStorage.setItem('bw_avatar', avatar);
    localStorage.setItem('bw_color', color);
  }, [name, avatar, color]);

  // Generate QR code for current room
  useEffect(() => {
    if (roomCode) {
      const joinUrl = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
      QRCode.toDataURL(joinUrl, { width: 250, margin: 1, color: { dark: '#0f172a', light: '#ffffff' } })
        .then(setQrDataUrl)
        .catch(console.error);
    }
  }, [roomCode]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() && role !== 'spectator_tv') return;
    const finalName = role === 'spectator_tv' ? 'Living Room TV' : name.trim();
    const code = inputRoomCode.trim() || generateRoomCode();

    await createRoom(code, {
      name: finalName,
      avatar: role === 'spectator_tv' ? '📺' : avatar,
      color,
      role,
      team
    });
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() && role !== 'spectator_tv') return;
    if (!inputRoomCode.trim()) return;
    const finalName = role === 'spectator_tv' ? 'Spectator TV' : name.trim();

    await joinRoom(inputRoomCode.trim().toUpperCase(), {
      name: finalName,
      avatar: role === 'spectator_tv' ? '📺' : avatar,
      color,
      role,
      team
    });
  };

  const shareLink = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;

  const copyShareLink = () => {
    navigator.clipboard.writeText(shareLink);
    alert('Room link copied to clipboard!');
  };

  // Not in a room yet: Show Join / Host Form
  if (status !== 'connected' && !roomCode) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-slate-900/90 border border-slate-800 rounded-3xl p-6 md:p-8 shadow-2xl backdrop-blur">
          {/* Logo & Title */}
          <div className="flex flex-col items-center mb-6 text-center">
            <span className="text-5xl mb-2 drop-shadow-md">🧠</span>
            <h1 className="text-3xl font-black tracking-tight text-white">BRAINWAVE</h1>
            <p className="text-xs text-indigo-400 font-medium mt-1">
              Static WebRTC Party Games (Spectrum & Cipher)
            </p>
          </div>

          {status === 'connecting' && (
            <div className="mb-4 p-3 rounded-xl bg-indigo-950/60 border border-indigo-700 text-indigo-200 text-xs text-center animate-pulse">
              ⏳ {statusMessage || 'Establishing P2P mesh connection...'}
            </div>
          )}

          {status === 'error' && (
            <div className="mb-4 p-3 rounded-xl bg-rose-950/60 border border-rose-700 text-rose-200 text-xs text-center">
              ⚠️ {statusMessage || 'Connection failed. Check room code or try again.'}
            </div>
          )}

          {/* Player Profile Setup */}
          <div className="flex flex-col gap-4 mb-6">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Your Nickname
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Alex, Sam, Captain..."
                maxLength={15}
                className="w-full bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl px-4 py-2.5 text-base font-semibold text-white outline-none transition"
              />
            </div>

            {/* Avatar & Color Picker */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Avatar & Color
              </label>
              <div className="flex flex-wrap gap-2 mb-3">
                {AVATARS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setAvatar(emoji)}
                    className={`w-9 h-9 rounded-xl flex items-center justify-center text-lg transition ${
                      avatar === emoji
                        ? 'bg-indigo-600 scale-110 shadow-md ring-2 ring-indigo-400'
                        : 'bg-slate-800 hover:bg-slate-700'
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>

              <div className="flex gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    style={{ backgroundColor: c }}
                    className={`w-7 h-7 rounded-full transition ${
                      color === c ? 'scale-125 ring-2 ring-white shadow' : 'opacity-80 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Play Style Toggle */}
            <div className="pt-2 border-t border-slate-800">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Device Mode
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRole('player')}
                  className={`p-2.5 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-2 ${
                    role === 'player'
                      ? 'bg-indigo-600/30 border-indigo-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  📱 Phone Controller
                </button>
                <button
                  type="button"
                  onClick={() => setRole('spectator_tv')}
                  className={`p-2.5 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-2 ${
                    role === 'spectator_tv'
                      ? 'bg-indigo-600/30 border-indigo-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  📺 Shared TV Screen
                </button>
              </div>
            </div>
          </div>

          {/* Action Buttons: Join or Host */}
          <div className="flex flex-col gap-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={inputRoomCode}
                onChange={(e) => setInputRoomCode(e.target.value.toUpperCase())}
                placeholder="ROOM CODE"
                maxLength={10}
                className="flex-1 bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl px-4 py-2.5 text-center font-mono font-bold text-sm tracking-wider text-white uppercase outline-none"
              />
              <button
                type="button"
                onClick={handleJoin}
                disabled={!inputRoomCode.trim() || (!name.trim() && role !== 'spectator_tv')}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-bold text-sm transition shadow-md"
              >
                Join
              </button>
            </div>

            <div className="relative flex py-1 items-center">
              <div className="flex-grow border-t border-slate-800"></div>
              <span className="flex-shrink mx-3 text-[11px] text-slate-500 uppercase font-semibold">
                Or Start a New Game
              </span>
              <div className="flex-grow border-t border-slate-800"></div>
            </div>

            <button
              type="button"
              onClick={handleCreate}
              disabled={!name.trim() && role !== 'spectator_tv'}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 disabled:opacity-40 text-white font-bold text-sm shadow-lg shadow-indigo-600/20 active:scale-98 transition"
            >
              Create New Room 🚀
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Inside Lobby (Connected to room)
  return (
    <div className="min-h-screen flex flex-col items-center justify-between p-4 md:p-8 max-w-4xl mx-auto">
      {/* Header Bar */}
      <header className="w-full flex items-center justify-between bg-slate-900/80 border border-slate-800 rounded-2xl p-4 shadow-xl mb-6">
        <div className="flex items-center gap-3">
          <span className="text-3xl">🧠</span>
          <div>
            <span className="text-[10px] uppercase tracking-wider text-indigo-400 font-bold block">
              Room Code
            </span>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-mono font-black text-white tracking-wider">
                {roomCode}
              </span>
              <button
                type="button"
                onClick={copyShareLink}
                className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 px-2.5 py-1 rounded-lg border border-slate-700 transition"
                title="Copy share link"
              >
                📋 Copy
              </button>
              <button
                type="button"
                onClick={() => setShowQrModal(true)}
                className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 px-2.5 py-1 rounded-lg border border-slate-700 transition"
                title="Show QR code"
              >
                📱 QR
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={disconnect}
          className="text-xs bg-rose-950/80 hover:bg-rose-900 text-rose-300 px-3 py-1.5 rounded-xl border border-rose-800 transition"
        >
          Leave Room
        </button>
      </header>

      {/* Main Lobby Grid */}
      <div className="w-full grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
        {/* Connected Players List */}
        <div className="md:col-span-2 bg-slate-900/70 border border-slate-800 rounded-3xl p-6 shadow-xl flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">
                Players In Room ({players.length})
              </h2>
              <span className="text-xs text-slate-500">
                {isHost ? 'You are the Host' : 'Host is in charge'}
              </span>
            </div>

            {/* Host Bot Controls */}
            {isHost && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => addBot('chaos')}
                  className="text-xs bg-rose-950/80 hover:bg-rose-900 text-rose-300 px-2.5 py-1 rounded-xl border border-rose-800 font-bold transition flex items-center gap-1 shadow-sm"
                  title="Add Chaos Bot (Rando)"
                >
                  + 🎲 Chaos Bot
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
                  className="text-xs bg-indigo-950/80 hover:bg-indigo-900 text-indigo-300 px-2.5 py-1 rounded-xl border border-indigo-800 font-bold transition flex items-center gap-1 shadow-sm"
                  title="Add Gemini LLM Bot (Configure Model & Persona)"
                >
                  + 🤖 Add AI Bot
                </button>
                <button
                  type="button"
                  onClick={() => setShowBotModal(true)}
                  className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 p-1 rounded-xl border border-slate-700 transition"
                  title="Bot & API Settings"
                >
                  ⚙️
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 overflow-y-auto max-h-80 pr-1">
            {players.map((p) => {
              const isMe = p.id === localPlayer?.id;
              return (
                <div
                  key={p.id}
                  className={`p-3 rounded-2xl border flex items-center justify-between ${
                    isMe
                      ? 'bg-indigo-950/60 border-indigo-600/70'
                      : p.isBot
                      ? 'bg-slate-950/70 border-dashed border-slate-700'
                      : 'bg-slate-950/50 border-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-xl shadow"
                      style={{ backgroundColor: `${p.color}33`, borderColor: p.color, borderWidth: 1 }}
                    >
                      {p.avatar}
                    </span>
                    <div>
                      <div className="text-sm font-bold text-white flex items-center gap-1.5 flex-wrap">
                        {p.name}
                        {isMe && <span className="text-[10px] text-indigo-400 font-normal">(You)</span>}
                        {p.isBot && (
                          <span className="text-[10px] bg-slate-800 text-indigo-300 px-1.5 py-0.5 rounded font-mono">
                            {p.botModel ? p.botModel.replace(/^models\//, '').replace(/^gemini-/, '') : 'BOT'}
                          </span>
                        )}
                        {p.systemPrompt && (
                          <span
                            className="text-[10px] bg-purple-950/80 border border-purple-800/80 text-purple-300 px-1.5 py-0.5 rounded cursor-help"
                            title={`Persona: "${p.systemPrompt}"`}
                          >
                            🎭 Persona
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                        {p.isHost && (
                          <span className="text-amber-400 font-semibold">👑 Host</span>
                        )}
                        {p.role === 'spectator_tv' ? (
                          <span className="text-sky-400">📺 TV Display</span>
                        ) : (
                          <span className="uppercase text-[10px]">{p.team} Team</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Team Switcher for local player */}
                  {isMe && p.role === 'player' && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextTeam: TeamId = p.team === 'white' ? 'black' : 'white';
                        updateLocalPlayer({ team: nextTeam });
                      }}
                      className="text-[11px] px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
                      title="Switch team"
                    >
                      Swap Team ⇄
                    </button>
                  )}

                  {/* Host Bot Controls: Team Swap & Remove */}
                  {isHost && p.isBot && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const nextTeam: TeamId = p.team === 'white' ? 'black' : 'white';
                          setPlayerTeam(p.id, nextTeam);
                        }}
                        className="text-[11px] px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
                        title={`Move ${p.name} to ${p.team === 'white' ? 'Black' : 'White'} Team`}
                      >
                        Swap ⇄
                      </button>
                      <button
                        type="button"
                        onClick={() => removeBot(p.id)}
                        className="text-xs text-rose-400 hover:text-rose-300 p-1 rounded hover:bg-rose-950/40 transition"
                        title="Remove bot"
                      >
                        ✕
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Game Settings & Launch Controls */}
        <div className="bg-slate-900/70 border border-slate-800 rounded-3xl p-6 shadow-xl flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300 border-b border-slate-800 pb-3 mb-4">
              Game Selection
            </h2>

            {/* Game Selector */}
            <div className="flex flex-col gap-2.5 mb-6">
              <button
                type="button"
                disabled={!isHost}
                onClick={() => updateSettings({ gameId: 'spectrum' })}
                className={`p-3.5 rounded-2xl border text-left transition flex items-center gap-3 ${
                  roomSettings.gameId === 'spectrum'
                    ? 'bg-indigo-600/30 border-indigo-500 shadow-md ring-1 ring-indigo-500'
                    : 'bg-slate-950 border-slate-800 hover:border-slate-700 opacity-70'
                }`}
              >
                <span className="text-2xl">🎯</span>
                <div>
                  <div className="text-sm font-bold text-white">Spectrum</div>
                  <div className="text-xs text-slate-400">Wavelength dial & consensus</div>
                </div>
              </button>

              <button
                type="button"
                disabled={!isHost}
                onClick={() => updateSettings({ gameId: 'cipher' })}
                className={`p-3.5 rounded-2xl border text-left transition flex items-center gap-3 ${
                  roomSettings.gameId === 'cipher'
                    ? 'bg-indigo-600/30 border-indigo-500 shadow-md ring-1 ring-indigo-500'
                    : 'bg-slate-950 border-slate-800 hover:border-slate-700 opacity-70'
                }`}
              >
                <span className="text-2xl">🕵️‍♂️</span>
                <div>
                  <div className="text-sm font-bold text-white">Cipher</div>
                  <div className="text-xs text-slate-400">Decrypto codebreaking teams</div>
                </div>
              </button>
            </div>

            {/* Options */}
            {roomSettings.gameId === 'spectrum' && (
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950/80 border border-slate-800 mb-4">
                <div>
                  <span className="text-xs font-bold text-white block">Blind Guessing</span>
                  <span className="text-[10px] text-slate-400 block">
                    Hide other needles until reveal
                  </span>
                </div>
                <input
                  type="checkbox"
                  disabled={!isHost}
                  checked={roomSettings.blindGuessing}
                  onChange={(e) => updateSettings({ blindGuessing: e.target.checked })}
                  className="w-5 h-5 accent-indigo-600 rounded cursor-pointer"
                />
              </div>
            )}
          </div>

          {/* Launch Game Button */}
          {isHost ? (
            <button
              type="button"
              onClick={startActiveGame}
              disabled={players.filter(p => p.role === 'player' || p.isBot).length < 1}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-base shadow-xl shadow-emerald-600/20 active:scale-98 transition disabled:opacity-40"
            >
              Start Game 🚀
            </button>
          ) : (
            <div className="text-center p-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-400 text-xs">
              Waiting for the host to launch the game...
            </div>
          )}
        </div>
      </div>

      {/* QR Code Modal */}
      {showQrModal && (
        <div
          className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          onClick={() => setShowQrModal(false)}
        >
          <div
            className="bg-slate-900 border border-slate-700 rounded-3xl p-6 flex flex-col items-center max-w-sm w-full shadow-2xl text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-white mb-1">Scan to Join Room</h3>
            <span className="text-xs font-mono font-bold text-indigo-400 mb-4">
              CODE: {roomCode}
            </span>
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt="Room QR Code"
                className="w-56 h-56 rounded-2xl bg-white p-2 shadow-inner mb-4"
              />
            )}
            <p className="text-xs text-slate-400 mb-4">
              Point your phone camera at this QR code to join immediately.
            </p>
            <button
              type="button"
              onClick={() => setShowQrModal(false)}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-sm transition"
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
      />

      {/* Add Bot Modal */}
      <AddBotModal
        isOpen={showAddBotModal}
        onClose={() => setShowAddBotModal(false)}
        defaultModel={geminiModel}
        gameId={roomSettings.gameId}
        onAddBot={(type, team, model, systemPrompt, name) =>
          addBot(type, team, model, systemPrompt, name)
        }
      />
    </div>
  );
};
