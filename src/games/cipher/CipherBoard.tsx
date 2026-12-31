import React from 'react';
import { TeamCipherState, TeamId } from '../../types/cipher';

interface CipherBoardProps {
  team: TeamId;
  teamName: string;
  isMyTeam: boolean;
  state: TeamCipherState;
  onUpdateNote?: (slot: number, note: string) => void;
}

export const CipherBoard: React.FC<CipherBoardProps> = ({
  team,
  teamName,
  isMyTeam,
  state,
  onUpdateNote
}) => {
  const isWhite = team === 'white';
  const badgeColor = isWhite
    ? 'bg-slate-100 text-slate-900'
    : 'bg-slate-900 text-slate-100 border border-slate-700';

  return (
    <div className="flex-1 bg-slate-900/80 border border-slate-800 rounded-2xl p-4 shadow-xl flex flex-col">
      {/* Team Header & Tokens */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-3">
        <div className="flex items-center gap-2">
          <span className={`text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full ${badgeColor}`}>
            {teamName}
          </span>
          {isMyTeam && (
            <span className="text-xs bg-emerald-950/80 text-emerald-400 border border-emerald-800 px-2 py-0.5 rounded-full font-medium">
              Your Team
            </span>
          )}
        </div>

        {/* Tokens */}
        <div className="flex items-center gap-3">
          {/* Interception Tokens */}
          <div className="flex items-center gap-1" title="Interception Tokens (2 to win)">
            <span className="text-xs font-bold text-amber-400">⚡</span>
            <div className="flex gap-1">
              {[0, 1].map((idx) => (
                <div
                  key={idx}
                  className={`w-4 h-4 rounded-full border border-amber-400 flex items-center justify-center text-[9px] font-bold ${
                    state.interceptionTokens > idx
                      ? 'bg-amber-400 text-slate-950 shadow-sm shadow-amber-400/50'
                      : 'bg-slate-950/40 text-transparent'
                  }`}
                >
                  ✓
                </div>
              ))}
            </div>
          </div>

          {/* Miscommunication Tokens */}
          <div className="flex items-center gap-1" title="Miscommunication Tokens (2 to lose)">
            <span className="text-xs font-bold text-rose-400">❌</span>
            <div className="flex gap-1">
              {[0, 1].map((idx) => (
                <div
                  key={idx}
                  className={`w-4 h-4 rounded-full border border-rose-500 flex items-center justify-center text-[9px] font-bold ${
                    state.miscommunicationTokens > idx
                      ? 'bg-rose-500 text-white shadow-sm shadow-rose-500/50'
                      : 'bg-slate-950/40 text-transparent'
                  }`}
                >
                  ✕
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 4 Slots */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 flex-1">
        {([1, 2, 3, 4] as const).map((slotNum) => {
          const keyword = isMyTeam ? state.keywords[slotNum] : '???';
          const clues = state.clueHistory[slotNum] || [];
          const note = state.opponentNotes[slotNum] || '';

          return (
            <div
              key={slotNum}
              className={`p-3 rounded-xl flex flex-col justify-between border ${
                isMyTeam ? 'bg-slate-950/60 border-indigo-900/40' : 'bg-slate-950/40 border-slate-800/80'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-mono font-black text-indigo-400 bg-indigo-950/80 w-5 h-5 rounded flex items-center justify-center">
                    {slotNum}
                  </span>
                  {isMyTeam && (
                    <span className="text-[10px] text-slate-500 uppercase tracking-wider">Secret</span>
                  )}
                </div>

                <div className="text-sm font-black tracking-wide text-white mb-2">
                  {keyword}
                </div>

                {/* Past Clues List */}
                <div className="flex flex-col gap-1 min-h-[50px]">
                  {clues.map((c, i) => (
                    <span
                      key={i}
                      className="text-[11px] bg-slate-800/80 text-slate-200 px-1.5 py-0.5 rounded border border-slate-700/50 truncate"
                    >
                      {c}
                    </span>
                  ))}
                  {clues.length === 0 && (
                    <span className="text-[10px] text-slate-600 italic">No clues yet</span>
                  )}
                </div>
              </div>

              {/* Deduction scratchpad note for opponents */}
              {!isMyTeam && onUpdateNote && (
                <div className="mt-2 pt-2 border-t border-slate-800">
                  <input
                    type="text"
                    placeholder="Notes/guess..."
                    value={note}
                    onChange={(e) => onUpdateNote(slotNum, e.target.value)}
                    className="w-full bg-slate-900 text-xs px-2 py-1 rounded border border-slate-700 focus:border-indigo-400 outline-none text-slate-200 placeholder:text-slate-600"
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
