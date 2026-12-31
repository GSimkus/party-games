import React from 'react';
import { Lock, Star, X } from 'lucide-react';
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

  return (
    <div className="flex-1 flex flex-col min-w-0">
      {/* Printed Folder Tab */}
      <div className="flex items-end justify-between gap-2 px-0 -mb-[2px] relative z-10">
        <div className="c-tab px-3.5 py-1.5 flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-wider">
          <span
            className={`w-2.5 h-2.5 rounded-full border-[1.5px] border-current shrink-0 ${
              isWhite ? 'bg-[#faf6ec]' : 'bg-[#1f2022]'
            }`}
          />
          <span>{teamName}</span>
          <span className="opacity-60 hidden sm:inline">
            {isMyTeam ? '[CONFIDENTIAL]' : '[INTERCEPT DESK]'}
          </span>
        </div>

        {/* Punched Token Sockets */}
        <div className="flex items-center gap-3 pb-1.5 pr-1 font-mono text-[10px] font-bold uppercase tracking-wider">
          <div className="flex items-center gap-1" title="Interception Tokens (2 to win)">
            <span className="opacity-65 hidden sm:inline">INT</span>
            {[0, 1].map((idx) => {
              const filled = state.interceptionTokens > idx;
              return (
                <span
                  key={idx}
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition ${
                    filled
                      ? 'bg-[#d9a441] border-[#1f2022] text-[#1f2022] shadow-[1px_1px_0_rgba(0,0,0,0.3)]'
                      : 'border-dashed border-current opacity-45'
                  }`}
                >
                  {filled && <Star className="w-3 h-3 fill-current" strokeWidth={2} />}
                </span>
              );
            })}
          </div>

          <div className="flex items-center gap-1" title="Miscommunication Tokens (2 to lose)">
            <span className="opacity-65 hidden sm:inline">MIS</span>
            {[0, 1].map((idx) => {
              const filled = state.miscommunicationTokens > idx;
              return (
                <span
                  key={idx}
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition ${
                    filled
                      ? 'bg-[#c83e2b] border-[#1f2022] text-white shadow-[1px_1px_0_rgba(0,0,0,0.3)]'
                      : 'border-dashed border-current opacity-45'
                  }`}
                >
                  {filled && <X className="w-3 h-3" strokeWidth={3} />}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {/* Dossier Body */}
      <div className="c-card rounded-tl-none p-3.5 md:p-4 flex-1 flex flex-col">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 flex-1">
          {([1, 2, 3, 4] as const).map((slotNum) => {
            const keyword = isMyTeam ? state.keywords[slotNum] : '???';
            const clues = state.clueHistory[slotNum] || [];
            const note = state.opponentNotes[slotNum] || '';

            return (
              <div
                key={slotNum}
                className="c-slot p-2.5 flex flex-col justify-between min-h-[146px]"
              >
                <div className="flex flex-col items-center gap-1.5">
                  <div className="w-full flex items-center justify-between">
                    <span className="font-mono text-xs font-bold opacity-60">
                      0{slotNum}
                    </span>
                    {isMyTeam && (
                      <Lock className="w-3 h-3 opacity-45" strokeWidth={2.2} />
                    )}
                  </div>

                  <div
                    className={`font-display text-xl md:text-2xl font-extrabold leading-tight tracking-wide text-center break-words w-full ${
                      isMyTeam ? '' : 'opacity-40'
                    }`}
                  >
                    {keyword}
                  </div>

                  {/* Typed Clue Slips */}
                  <div className="w-full flex flex-col gap-1.5 mt-1 min-h-[38px]">
                    {clues.map((c, i) => (
                      <span
                        key={i}
                        className="c-clue-slip w-full px-1.5 py-1 font-mono text-[10px] font-semibold uppercase text-center truncate"
                        title={c}
                      >
                        {c}
                      </span>
                    ))}
                    {clues.length === 0 && (
                      <span className="font-mono text-[9px] uppercase tracking-wider opacity-40 text-center mt-2">
                        — empty —
                      </span>
                    )}
                  </div>
                </div>

                {/* Lined Deduction Scratchpad Note */}
                {!isMyTeam && onUpdateNote && (
                  <div className="mt-2.5 pt-1">
                    <input
                      type="text"
                      placeholder="notes..."
                      value={note}
                      onChange={(e) => onUpdateNote(slotNum, e.target.value)}
                      className="c-note-input w-full font-mono text-[11px] py-1"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
