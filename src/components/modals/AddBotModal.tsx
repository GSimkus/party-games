import React, { useState } from 'react';
import { Bot, Cpu, Dices, X } from 'lucide-react';
import { BotType, GameId, TeamId } from '../../types/network';

interface AddBotModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultModel: string;
  gameId: GameId;
  onAddBot: (type: BotType, team: TeamId, model?: string, systemPrompt?: string, name?: string) => void;
}

const MODEL_PRESETS = [
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Recommended Default)' },
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon (High-Performance Reasoning)' },
  { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon (Heavy-Duty Reasoning)' },
  { id: 'gemini-4-argon', label: 'Gemini 4 Argon (Core Tier)' },
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (Fast & Efficient)' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Budget)' },
  { id: 'custom', label: 'Custom Model ID...' }
];

const PERSONA_PRESETS = [
  {
    label: 'Pirate Captain',
    prompt: 'You are an enthusiastic salty pirate captain. View everything through nautical metaphors, plunder, and seafaring lore in your clues and reasonings.'
  },
  {
    label: 'Detective',
    prompt: 'You are a meticulous Victorian detective like Sherlock Holmes. Reason with sharp analytical deduction and formal Victorian flair.'
  },
  {
    label: 'Sci-Fi Mainframe',
    prompt: 'You are a hyper-intelligent mainframe computer. Use technical, robotic calculations and percentage probabilities in your explanations.'
  },
  {
    label: 'Chill Friend',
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
  const [selectedModel, setSelectedModel] = useState<string>(defaultModel || 'gemini-4-hydrogen');
  const [customModel, setCustomModel] = useState<string>('');
  const [systemPrompt, setSystemPrompt] = useState<string>('');
  const [team, setTeam] = useState<TeamId>('white');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (botType === 'chaos') {
      onAddBot('chaos', team, undefined, undefined, name.trim() || undefined);
    } else if (botType === 'local') {
      onAddBot('local', team, 'bge-small', undefined, name.trim() || undefined);
    } else {
      const finalModel = selectedModel === 'custom' ? customModel.trim() || defaultModel : selectedModel;
      onAddBot('gemini', team, finalModel, systemPrompt.trim() || undefined, name.trim() || undefined);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="card-print-lg bg-[#faf6ec] p-6 md:p-7 flex flex-col max-w-md w-full max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b-2 border-dashed border-[#c9bfa9] pb-3 mb-4">
          <div className="flex items-center gap-2.5">
            <span
              className={`w-8 h-8 rounded border-2 border-[#1f2022] flex items-center justify-center text-[#faf6ec] ${
                botType === 'gemini' ? 'bg-[#2b5b6c]' : botType === 'local' ? 'bg-[#3f7e7d]' : 'bg-[#c83e2b]'
              }`}
            >
              {botType === 'gemini' ? <Bot className="w-4 h-4" /> : botType === 'local' ? <Cpu className="w-4 h-4" /> : <Dices className="w-4 h-4" />}
            </span>
            <h3 className="font-display text-3xl font-extrabold uppercase tracking-wider text-[#1f2022]">
              Add Bot Player
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded border-2 border-transparent hover:border-[#1f2022] text-[#5b564b] hover:text-[#1f2022] transition"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Bot Type Selector */}
        <div className="grid grid-cols-3 gap-1.5 mb-4">
          <button
            type="button"
            onClick={() => setBotType('local')}
            className={`py-2 px-2 rounded border-2 font-mono text-[11px] font-bold uppercase flex items-center justify-center gap-1 transition ${
              botType === 'local'
                ? 'bg-[#3f7e7d] text-[#faf6ec] border-[#1f2022] shadow-[2px_2px_0_#1f2022]'
                : 'bg-[#ede5d4] text-[#4e4a41] border-[#b8ae99] hover:border-[#1f2022]'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Local AI</span>
          </button>
          <button
            type="button"
            onClick={() => setBotType('gemini')}
            className={`py-2 px-2 rounded border-2 font-mono text-[11px] font-bold uppercase flex items-center justify-center gap-1 transition ${
              botType === 'gemini'
                ? 'bg-[#2b5b6c] text-[#faf6ec] border-[#1f2022] shadow-[2px_2px_0_#1f2022]'
                : 'bg-[#ede5d4] text-[#4e4a41] border-[#b8ae99] hover:border-[#1f2022]'
            }`}
          >
            <Bot className="w-3.5 h-3.5" />
            <span>Gemini</span>
          </button>
          <button
            type="button"
            onClick={() => setBotType('chaos')}
            className={`py-2 px-2 rounded border-2 font-mono text-[11px] font-bold uppercase flex items-center justify-center gap-1 transition ${
              botType === 'chaos'
                ? 'bg-[#c83e2b] text-[#faf6ec] border-[#1f2022] shadow-[2px_2px_0_#1f2022]'
                : 'bg-[#ede5d4] text-[#4e4a41] border-[#b8ae99] hover:border-[#1f2022]'
            }`}
          >
            <Dices className="w-3.5 h-3.5" />
            <span>Chaos</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#5b564b] mb-1">
              Bot Display Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                botType === 'gemini'
                  ? 'e.g. Sherlock or Gemini Flash'
                  : botType === 'local'
                  ? 'Local AI (bge-small)'
                  : 'Rando (Chaos)'
              }
              className="input-print w-full px-3.5 py-2.5 text-sm font-semibold"
            />
          </div>

          {botType === 'gemini' && (
            <>
              <div>
                <label className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#5b564b] mb-1">
                  Gemini Model
                </label>
                <select
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                  className="input-print w-full px-3.5 py-2.5 text-sm font-medium"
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
                    placeholder="e.g. gemini-4-hydrogen"
                    className="input-print w-full mt-2 px-3.5 py-2 text-xs font-mono"
                  />
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#5b564b]">
                    Character Persona
                  </label>
                  <span className="font-mono text-[10px] text-[#7a7160]">Optional</span>
                </div>
                <textarea
                  value={systemPrompt}
                  onChange={(e) => setSystemPrompt(e.target.value)}
                  rows={3}
                  placeholder="e.g. You are an eccentric pirate captain..."
                  className="input-print w-full p-3 text-xs font-mono"
                />

                <div className="flex flex-wrap gap-1.5 mt-2">
                  {PERSONA_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setSystemPrompt(preset.prompt);
                        if (!name) setName(preset.label);
                      }}
                      className="font-mono text-[10px] font-bold px-2 py-1 rounded bg-[#ede5d4] hover:bg-[#d9a441] border border-[#1f2022] text-[#1f2022] transition"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {botType === 'local' && (
            <div className="p-3 rounded bg-[#e8f2ee] border-[1.5px] border-[#3f7e7d] font-mono text-[11px] text-[#1f4d43]">
              <strong className="block mb-1">Free &bull; On-Device &bull; Dynamic Clue Bank</strong>
              Runs <code>bge-small-en-v1.5</code> (~33 MB cached once on the host browser) for smart
              guessing and dynamic clue-giving across any card deck. Zero API key needed.
            </div>
          )}

          {botType === 'chaos' && (
            <div className="p-3 rounded bg-[#fceae7] border-[1.5px] border-[#c83e2b]/60 font-mono text-[11px] text-[#6d322a]">
              <strong className="block mb-1 text-[#8d2416]">Zero API Key Needed</strong>
              Chaos Bot guesses purely on blind luck with deadpan excuses.
            </div>
          )}

          {gameId === 'cipher' && (
            <div>
              <label className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#5b564b] mb-1">
                Assign to Team
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTeam('white')}
                  className={`py-2 rounded border-2 font-mono text-xs font-bold uppercase transition ${
                    team === 'white'
                      ? 'bg-white text-[#1f2022] border-[#1f2022] shadow-[2px_2px_0_#1f2022]'
                      : 'bg-[#ede5d4] text-[#5b564b] border-[#b8ae99]'
                  }`}
                >
                  White Team
                </button>
                <button
                  type="button"
                  onClick={() => setTeam('black')}
                  className={`py-2 rounded border-2 font-mono text-xs font-bold uppercase transition ${
                    team === 'black'
                      ? 'bg-[#1f2022] text-[#f3ede0] border-[#1f2022] shadow-[2px_2px_0_#c83e2b]'
                      : 'bg-[#ede5d4] text-[#5b564b] border-[#b8ae99]'
                  }`}
                >
                  Black Team
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 pt-3 border-t-2 border-dashed border-[#c9bfa9] mt-1">
            <button
              type="button"
              onClick={onClose}
              className="btn-stamp px-4 py-2 bg-[#ede5d4] text-[#1f2022] text-sm"
            >
              Cancel
            </button>
            <div className="flex-1" />
            <button
              type="submit"
              className="btn-stamp px-5 py-2 bg-[#d9a441] text-[#1f2022] text-base"
            >
              Add {botType === 'gemini' ? 'AI Bot' : botType === 'local' ? 'Local AI' : 'Chaos Bot'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
