import React, { useState } from 'react';
import { BotType, GameId, TeamId } from '../../types/network';

interface AddBotModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultModel: string;
  gameId: GameId;
  onAddBot: (type: BotType, team: TeamId, model?: string, systemPrompt?: string, name?: string) => void;
}

const MODEL_PRESETS = [
  { id: 'gemini-3-flash-preview', label: 'Gemini 3 Flash Preview (Default & Latest)' },
  { id: 'gemini-3.7-flash', label: 'Gemini 3.7 Flash' },
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
  { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash' },
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro (High Intelligence)' },
  { id: 'gemini-2.0-pro-exp', label: 'Gemini 2.0 Pro Experimental' },
  { id: 'custom', label: '✏️ Custom Model ID...' }
];

const PERSONA_PRESETS = [
  {
    label: '🏴‍☠️ Pirate',
    prompt: 'You are an enthusiastic salty pirate captain. View everything through nautical metaphors, plunder, and seafaring lore in your clues and reasonings.'
  },
  {
    label: '🕵️‍♂️ Detective',
    prompt: 'You are a meticulous Victorian detective like Sherlock Holmes. Reason with sharp analytical deduction and formal Victorian flair.'
  },
  {
    label: '🔬 Sci-Fi AI',
    prompt: 'You are a hyper-intelligent mainframe computer. Use technical, robotic calculations and percentage probabilities in your explanations.'
  },
  {
    label: '☕ Chill Friend',
    prompt: 'You are a super laid-back, chill buddy. Speak casually and rely on casual everyday vibes.'
  }
];

export const AddBotModal: React.FC<AddBotModalProps> = ({
  isOpen,
  onClose,
  defaultModel,
  gameId,
  onAddBot
}) => {
  const [botType, setBotType] = useState<BotType>('gemini');
  const [name, setName] = useState<string>('');
  const [selectedModel, setSelectedModel] = useState<string>(defaultModel || 'gemini-3-flash-preview');
  const [customModel, setCustomModel] = useState<string>('');
  const [systemPrompt, setSystemPrompt] = useState<string>('');
  const [team, setTeam] = useState<TeamId>('white');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (botType === 'chaos') {
      onAddBot('chaos', team, undefined, undefined, name.trim() || undefined);
    } else {
      const finalModel = selectedModel === 'custom' ? customModel.trim() || defaultModel : selectedModel;
      onAddBot('gemini', team, finalModel, systemPrompt.trim() || undefined, name.trim() || undefined);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="bg-slate-900 border border-slate-700 rounded-3xl p-6 md:p-8 flex flex-col max-w-md w-full shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
          <div className="flex items-center gap-2">
            <span className="text-2xl">{botType === 'gemini' ? '🤖' : '🎲'}</span>
            <h3 className="text-lg font-bold text-white">Add Bot Player</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white text-lg font-bold"
          >
            ✕
          </button>
        </div>

        {/* Bot Type Selector */}
        <div className="flex rounded-xl bg-slate-950 p-1 border border-slate-800 mb-4">
          <button
            type="button"
            onClick={() => setBotType('gemini')}
            className={`flex-1 py-2 rounded-lg font-bold text-xs transition flex items-center justify-center gap-1.5 ${
              botType === 'gemini'
                ? 'bg-indigo-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <span>🤖</span> Gemini LLM Bot
          </button>
          <button
            type="button"
            onClick={() => setBotType('chaos')}
            className={`flex-1 py-2 rounded-lg font-bold text-xs transition flex items-center justify-center gap-1.5 ${
              botType === 'chaos'
                ? 'bg-rose-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <span>🎲</span> Chaos Bot (Rando)
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {/* Bot Name */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1">
              Bot Display Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={botType === 'gemini' ? 'e.g. Gemini (3-flash) or Sherlock' : 'Rando (Chaos)'}
              className="w-full bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl px-4 py-2.5 text-sm text-white outline-none transition"
            />
          </div>

          {/* Gemini-specific settings */}
          {botType === 'gemini' && (
            <>
              {/* Per-Bot Model Selection */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1">
                  Gemini Model for this Bot
                </label>
                <select
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl px-4 py-2.5 text-sm text-white outline-none transition"
                >
                  {MODEL_PRESETS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>

                {selectedModel === 'custom' && (
                  <input
                    type="text"
                    value={customModel}
                    onChange={(e) => setCustomModel(e.target.value)}
                    placeholder="e.g. gemini-3-flash-preview or custom/tuned-model"
                    className="w-full mt-2 bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl px-4 py-2 text-xs font-mono text-white outline-none transition"
                  />
                )}
              </div>

              {/* Character Persona / System Prompt */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Character Persona (System Prompt)
                  </label>
                  <span className="text-[10px] text-slate-500">Optional</span>
                </div>
                <textarea
                  value={systemPrompt}
                  onChange={(e) => setSystemPrompt(e.target.value)}
                  rows={3}
                  placeholder="e.g. You are an eccentric pirate captain who relates all clues to the seven seas..."
                  className="w-full bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl p-3 text-xs text-white outline-none transition"
                />

                {/* Quick Persona Chips */}
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {PERSONA_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setSystemPrompt(preset.prompt);
                        if (!name) setName(preset.label);
                      }}
                      className="text-[10px] px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Chaos Bot info */}
          {botType === 'chaos' && (
            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-400">
              <span className="font-bold text-amber-400 block mb-1">🎲 Zero API Key Needed</span>
              Chaos Bot guesses purely on blind luck and gives hilarious deadpan excuses for its dials and clues.
            </div>
          )}

          {/* Cipher Team Picker */}
          {gameId === 'cipher' && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1">
                Assign to Team
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setTeam('white')}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold border transition ${
                    team === 'white'
                      ? 'bg-slate-100 text-slate-950 border-white shadow'
                      : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                  }`}
                >
                  White Team
                </button>
                <button
                  type="button"
                  onClick={() => setTeam('black')}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold border transition ${
                    team === 'black'
                      ? 'bg-slate-800 text-amber-400 border-amber-500/80 shadow'
                      : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                  }`}
                >
                  Black Team
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 pt-3 border-t border-slate-800 mt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
            >
              Cancel
            </button>
            <div className="flex-1"></div>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md transition"
            >
              Add {botType === 'gemini' ? 'AI Bot' : 'Chaos Bot'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
