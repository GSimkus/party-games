import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Player, StrategyBotPersonality, TeamId } from '../../types/network';
import { STRATEGY_PERSONALITIES, getStrategyPersonalityMeta } from '../../config/games';

const BOT_AVATARS = [
  '⚖️', '⚔️', '🛡️', '🎲', '🤖', '🧠', '🦊', '🦉', '🐙', '🐻',
  '🐺', '🦁', '🐸', '🐧', '🦅', '🎩', '🧪', '💀', '🃏', '🎯',
  '🚀', '⚡', '🔥', '🧊', '🕵️', '👾', '🤡'
];

const BOT_COLORS = [
  '#3f7e7d', '#2b5b6c', '#b45309', '#c83e2b', '#6c4d82',
  '#2e6f56', '#d9a441', '#7ea172', '#9d174d', '#5c3d28'
];

interface EditBotModalProps {
  bot: Player | null;
  isStrategyGame: boolean;
  usesTeams: boolean;
  onClose: () => void;
  onSave: (
    botId: string,
    patch: Partial<Pick<Player, 'name' | 'avatar' | 'color' | 'botPersonality' | 'team'>>
  ) => void;
}

export const EditBotModal: React.FC<EditBotModalProps> = ({
  bot,
  isStrategyGame,
  usesTeams,
  onClose,
  onSave
}) => {
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState('⚖️');
  const [color, setColor] = useState('#3f7e7d');
  const [personality, setPersonality] = useState<StrategyBotPersonality>('balanced');
  const [team, setTeam] = useState<TeamId>('white');

  useEffect(() => {
    if (!bot) return;
    setName(bot.name);
    setAvatar(bot.avatar);
    setColor(bot.color);
    setPersonality(bot.botPersonality || (bot.botType === 'chaos' ? 'chaos' : 'balanced'));
    setTeam(bot.team || 'white');
  }, [bot]);

  if (!bot) return null;

  const handlePersonalitySelect = (next: StrategyBotPersonality) => {
    const prevMeta = getStrategyPersonalityMeta(personality);
    const nextMeta = getStrategyPersonalityMeta(next);
    setPersonality(next);
    // Convenience: if user hasn't picked a custom icon/name yet, swap defaults with personality
    if (avatar === prevMeta.icon) setAvatar(nextMeta.icon);
    if (color === prevMeta.color) setColor(nextMeta.color);
    if (name === prevMeta.defaultName || name === `${prevMeta.label} Bot`) {
      setName(nextMeta.defaultName);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(bot.id, {
      name: name.trim() || bot.name,
      avatar,
      color,
      botPersonality: personality,
      ...(usesTeams ? { team } : {})
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50 animate-fade-in"
      onClick={onClose}
    >
      <form
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        className="card-print-lg bg-[#faf6ec] text-[#1f2022] p-5 md:p-6 max-w-md w-full flex flex-col gap-4"
      >
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-dashed border-[#c9bfa9]">
          <div className="flex items-center gap-2.5">
            <span
              className="w-10 h-10 rounded-full border-2 border-[#1f2022] flex items-center justify-center text-xl shadow-[2px_2px_0_rgba(0,0,0,0.2)]"
              style={{ backgroundColor: `${color}45` }}
            >
              {avatar}
            </span>
            <div>
              <h3 className="font-display text-2xl font-extrabold uppercase tracking-wider leading-none">
                Edit Bot
              </h3>
              <span className="font-mono text-[10px] uppercase text-[#5b564b]">
                Saved automatically for this browser
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-[#ede5d4] text-[#5b564b]"
            aria-label="Close edit bot modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <label className="flex flex-col gap-1">
          <span className="font-mono text-[10px] uppercase font-bold tracking-wider text-[#5b564b]">
            Bot Name
          </span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={28}
            className="input-print px-3 py-2 font-mono text-sm font-bold text-[#1f2022]"
            placeholder="Bot name..."
          />
        </label>

        {isStrategyGame && (
          <div className="flex flex-col gap-1.5">
            <span className="font-mono text-[10px] uppercase font-bold tracking-wider text-[#5b564b]">
              Strategy Personality
            </span>
            <div className="grid grid-cols-2 gap-2">
              {STRATEGY_PERSONALITIES.map((sp) => {
                const selected = personality === sp.id;
                return (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => handlePersonalitySelect(sp.id)}
                    className={`p-2 rounded border-2 text-left transition ${
                      selected
                        ? 'bg-[#1f2022] text-[#faf6ec] border-[#1f2022]'
                        : 'bg-[#fffaf0] text-[#1f2022] border-[#b8ae99] hover:border-[#1f2022]'
                    }`}
                  >
                    <div className="font-mono text-xs font-bold flex items-center gap-1.5">
                      <span>{sp.icon}</span>
                      <span>{sp.label}</span>
                    </div>
                    <p
                      className={`font-mono text-[9px] leading-tight mt-0.5 ${
                        selected ? 'text-[#e3d8c1]' : 'text-[#5b564b]'
                      }`}
                    >
                      {sp.blurb}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {usesTeams && (
          <div className="flex flex-col gap-1.5">
            <span className="font-mono text-[10px] uppercase font-bold tracking-wider text-[#5b564b]">
              Team
            </span>
            <div className="flex gap-2">
              {(['white', 'black'] as TeamId[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTeam(t)}
                  className={`flex-1 py-1.5 rounded border-2 font-mono text-xs font-bold uppercase ${
                    team === t
                      ? t === 'white'
                        ? 'bg-white text-[#1f2022] border-[#1f2022] shadow-[2px_2px_0_#1f2022]'
                        : 'bg-[#1f2022] text-[#faf6ec] border-[#1f2022] shadow-[2px_2px_0_#d9a441]'
                      : 'bg-[#ede5d4] text-[#5b564b] border-[#b8ae99]'
                  }`}
                >
                  {t} Team
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <span className="font-mono text-[10px] uppercase font-bold tracking-wider text-[#5b564b]">
            Icon
          </span>
          <div className="grid grid-cols-7 gap-1.5">
            {BOT_AVATARS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => setAvatar(emoji)}
                className={`h-9 rounded border-2 text-lg flex items-center justify-center transition ${
                  avatar === emoji
                    ? 'bg-[#d9a441]/40 border-[#1f2022] scale-105'
                    : 'bg-[#fffaf0] border-[#d5ccb8] hover:border-[#1f2022]'
                }`}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="font-mono text-[10px] uppercase font-bold tracking-wider text-[#5b564b]">
            Badge Color
          </span>
          <div className="flex flex-wrap gap-2">
            {BOT_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setColor(hex)}
                className={`w-7 h-7 rounded-full border-2 transition ${
                  color === hex ? 'border-[#1f2022] scale-110 ring-2 ring-[#d9a441]' : 'border-[#1f2022]/40'
                }`}
                style={{ backgroundColor: hex }}
                aria-label={`Select color ${hex}`}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-dashed border-[#c9bfa9]">
          <button
            type="button"
            onClick={onClose}
            className="btn-stamp bg-[#ede5d4] text-[#1f2022] px-4 py-2 text-xs font-mono"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn-stamp bg-[#d9a441] text-[#1f2022] px-5 py-2 text-sm font-mono font-bold"
          >
            Save Bot
          </button>
        </div>
      </form>
    </div>
  );
};
