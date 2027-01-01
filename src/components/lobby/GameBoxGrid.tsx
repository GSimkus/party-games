import React from 'react';
import { GameId } from '../../types/network';

const SpectrumBoxArt: React.FC = () => (
  <svg className="w-full h-32 md:h-36" viewBox="0 0 360 185" aria-hidden="true">
    <path d="M58 148 A122 122 0 0 1 302 148" fill="none" stroke="#1f2022" strokeWidth="5" />
    <path d="M58 148 A122 122 0 0 1 302 148 L244 148 A64 64 0 0 0 116 148 Z" fill="#efe6d2" stroke="#1f2022" strokeWidth="2.5" />
    <path d="M122 46 A122 122 0 0 1 168 27 L174 85 A64 64 0 0 0 150 94 Z" fill="#e6be67" stroke="#1f2022" strokeWidth="2" />
    <path d="M168 27 A122 122 0 0 1 206 29 L194 86 A64 64 0 0 0 174 85 Z" fill="#cf7349" stroke="#1f2022" strokeWidth="2" />
    <path d="M206 29 A122 122 0 0 1 248 51 L216 97 A64 64 0 0 0 194 86 Z" fill="#3a6b7d" stroke="#1f2022" strokeWidth="2" />
    <g transform="translate(180,148) rotate(-6)">
      <path d="M-9 0 L0 -126 L9 0 Z" fill="#c83e2b" stroke="#1f2022" strokeWidth="2.5" strokeLinejoin="round" />
    </g>
    <circle cx="180" cy="148" r="19" fill="#1f2022" />
    <circle cx="180" cy="148" r="9" fill="#f3ede0" />
  </svg>
);

const CipherBoxArt: React.FC = () => (
  <svg className="w-full h-32 md:h-36" viewBox="0 0 360 185" aria-hidden="true">
    <rect x="3" y="3" width="354" height="179" rx="10" fill="none" stroke="#f3ede0" strokeWidth="3.5" />
    <line x1="18" y1="92" x2="342" y2="92" stroke="#353831" strokeWidth="1" />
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
  <svg className="w-full h-32 md:h-36" viewBox="0 0 360 185" aria-hidden="true">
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

const BiddingWarBoxArt: React.FC = () => (
  <svg className="w-full h-32 md:h-36" viewBox="0 0 360 185" aria-hidden="true">
    <g transform="translate(132,92) rotate(-14)">
      <rect x="-40" y="-58" width="80" height="116" rx="7" fill="#ede2c4" stroke="#1a1f14" strokeWidth="3" />
      <text x="0" y="10" textAnchor="middle" fontFamily="monospace" fontWeight="900" fontSize="34" fill="#1a1f14">7♠</text>
    </g>
    <g transform="translate(228,92) rotate(12)">
      <rect x="-40" y="-58" width="80" height="116" rx="7" fill="#d4b26a" stroke="#1a1f14" strokeWidth="3" />
      <text x="0" y="10" textAnchor="middle" fontFamily="monospace" fontWeight="900" fontSize="34" fill="#1a1f14">?</text>
    </g>
    <rect x="135" y="128" width="90" height="32" rx="4" fill="#8b2e22" stroke="#1a1f14" strokeWidth="2.5" />
    <text x="180" y="149" textAnchor="middle" fontFamily="monospace" fontWeight="900" fontSize="14" fill="#efe6cf">BID: 13</text>
  </svg>
);

const CancelOutBoxArt: React.FC = () => (
  <svg className="w-full h-32 md:h-36" viewBox="0 0 360 185" aria-hidden="true">
    <rect x="38" y="34" width="120" height="44" rx="6" fill="#fef3c7" stroke="#f5c451" strokeWidth="2.5" />
    <text x="98" y="62" textAnchor="middle" fontFamily="monospace" fontWeight="900" fontSize="18" fill="#1f2738">OCEAN</text>
    <rect x="202" y="34" width="120" height="44" rx="6" fill="#e05a47" stroke="#140b18" strokeWidth="2.5" />
    <text x="262" y="62" textAnchor="middle" fontFamily="monospace" fontWeight="900" fontSize="18" fill="#fef3c7">✖ ??? ✖</text>
    <rect x="115" y="104" width="130" height="48" rx="6" fill="#161c29" stroke="#f5c451" strokeWidth="3" />
    <text x="180" y="135" textAnchor="middle" fontFamily="monospace" fontWeight="900" fontSize="22" fill="#f5c451">ANCHOR</text>
  </svg>
);

const PoisonPillBoxArt: React.FC = () => (
  <svg className="w-full h-32 md:h-36" viewBox="0 0 360 185" aria-hidden="true">
    <rect x="88" y="24" width="68" height="136" rx="14" fill="rgba(255,255,255,0.65)" stroke="#1c2426" strokeWidth="3" />
    <rect x="98" y="114" width="48" height="28" rx="14" fill="#2e856e" stroke="#1c2426" strokeWidth="2.5" />
    <rect x="98" y="80" width="48" height="28" rx="14" fill="#e0483e" stroke="#1c2426" strokeWidth="2.5" />
    <rect x="204" y="24" width="68" height="136" rx="14" fill="rgba(255,255,255,0.65)" stroke="#1c2426" strokeWidth="3" />
    <rect x="214" y="114" width="48" height="28" rx="14" fill="#2e856e" stroke="#1c2426" strokeWidth="2.5" />
    <rect x="214" y="80" width="48" height="28" rx="14" fill="#2e856e" stroke="#1c2426" strokeWidth="2.5" />
    <rect x="214" y="46" width="48" height="28" rx="14" fill="#d9a441" stroke="#1c2426" strokeWidth="2.5" />
    <text x="122" y="100" textAnchor="middle" fontSize="16">☠️</text>
    <text x="238" y="66" textAnchor="middle" fontSize="16">?</text>
  </svg>
);

interface GameBoxGridProps {
  selectedGameId: GameId;
  canControlLobby: boolean;
  onSelectGame: (gameId: GameId) => void;
}

export const GameBoxGrid: React.FC<GameBoxGridProps> = ({
  selectedGameId,
  canControlLobby,
  onSelectGame
}) => {
  return (
    <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5">
      {/* SPECTRUM */}
      <button
        type="button"
        disabled={!canControlLobby}
        onClick={() => canControlLobby && onSelectGame('spectrum')}
        className={`text-left p-4 md:p-5 rounded-xl border-[3px] flex flex-col justify-between transition duration-150 ${
          selectedGameId === 'spectrum'
            ? 'bg-[#faf6ec] text-[#1f2022] border-[#d9a441] shadow-[6px_6px_0_#d9a441] -translate-y-0.5'
            : 'bg-[#faf6ec] text-[#1f2022] border-[#1f2022] shadow-[5px_5px_0_#0f100e] opacity-90 hover:opacity-100 hover:-translate-y-0.5'
        } ${!canControlLobby ? 'cursor-default' : 'cursor-pointer'}`}
      >
        <div className="w-full flex items-center justify-between mb-1">
          <span
            className={`stamp-badge text-[10px] px-2 py-0.5 border-[1.5px] ${
              selectedGameId === 'spectrum'
                ? 'bg-[#d9a441] text-[#1f2022] border-[#1f2022]'
                : 'bg-[#ede5d4] text-[#5b564b] border-[#1f2022]'
            }`}
          >
            {selectedGameId === 'spectrum' ? 'OPEN SETUP' : 'SELECT BOX'}
          </span>
          <span className="stamp-badge text-[10px] px-2 py-0.5 border-[1.5px] border-[#1f2022] bg-[#fffaf0]">
            2–12 PLAYERS
          </span>
        </div>
        <SpectrumBoxArt />
        <div className="text-center mt-1">
          <h2 className="font-display text-4xl font-extrabold leading-none tracking-wider">
            SPECTRUM
          </h2>
          <p className="font-mono text-[11px] uppercase tracking-wider text-[#5b564b] mt-1.5">
            Read the room on a 0–100 analog dial
          </p>
        </div>
      </button>

      {/* CIPHER */}
      <button
        type="button"
        disabled={!canControlLobby}
        onClick={() => canControlLobby && onSelectGame('cipher')}
        className={`text-left p-4 md:p-5 rounded-xl border-[3px] flex flex-col justify-between transition duration-150 ${
          selectedGameId === 'cipher'
            ? 'bg-[#1a1b19] text-[#f3ede0] border-[#c83e2b] shadow-[6px_6px_0_#c83e2b] -translate-y-0.5'
            : 'bg-[#1a1b19] text-[#f3ede0] border-[#f3ede0] shadow-[5px_5px_0_#0f100e] opacity-90 hover:opacity-100 hover:-translate-y-0.5'
        } ${!canControlLobby ? 'cursor-default' : 'cursor-pointer'}`}
      >
        <div className="w-full flex items-center justify-between mb-1">
          <span
            className={`stamp-badge text-[10px] px-2 py-0.5 border-[1.5px] ${
              selectedGameId === 'cipher'
                ? 'bg-[#c83e2b] text-[#faf6ec] border-[#faf6ec]'
                : 'bg-[#2a2c28] text-[#dfd7c5] border-[#f3ede0]'
            }`}
          >
            {selectedGameId === 'cipher' ? 'OPEN SETUP' : 'SELECT BOX'}
          </span>
          <span className="stamp-badge text-[10px] px-2 py-0.5 border-[1.5px] border-[#f3ede0] bg-[#292b27] text-[#f3ede0]">
            4–12 PLAYERS
          </span>
        </div>
        <CipherBoxArt />
        <div className="text-center mt-1">
          <h2 className="font-display text-4xl font-extrabold leading-none tracking-wider">
            CIPHER
          </h2>
          <p className="font-mono text-[11px] uppercase tracking-wider text-[#c5bdaa] mt-1.5">
            Transmit clues. Intercept the code.
          </p>
        </div>
      </button>

      {/* PASS THE PICTURE */}
      <button
        type="button"
        disabled={!canControlLobby}
        onClick={() => canControlLobby && onSelectGame('sketch')}
        className={`text-left p-4 md:p-5 rounded-xl border-[3px] flex flex-col justify-between transition duration-150 ${
          selectedGameId === 'sketch'
            ? 'bg-[#fffdf8] text-[#1f2022] border-[#2b5b6c] shadow-[6px_6px_0_#2b5b6c] -translate-y-0.5'
            : 'bg-[#fffdf8] text-[#1f2022] border-[#1f2022] shadow-[5px_5px_0_#0f100e] opacity-90 hover:opacity-100 hover:-translate-y-0.5'
        } ${!canControlLobby ? 'cursor-default' : 'cursor-pointer'}`}
      >
        <div className="w-full flex items-center justify-between mb-1">
          <span
            className={`stamp-badge text-[10px] px-2 py-0.5 border-[1.5px] ${
              selectedGameId === 'sketch'
                ? 'bg-[#2b5b6c] text-[#faf6ec] border-[#1f2022]'
                : 'bg-[#ede5d4] text-[#5b564b] border-[#1f2022]'
            }`}
          >
            {selectedGameId === 'sketch' ? 'OPEN SETUP' : 'SELECT BOX'}
          </span>
          <span className="stamp-badge text-[10px] px-2 py-0.5 border-[1.5px] border-[#1f2022] bg-[#f4efe4]">
            2–10 PLAYERS
          </span>
        </div>
        <SketchBoxArt />
        <div className="text-center mt-1">
          <h2 className="font-display text-3xl md:text-[2.15rem] font-extrabold leading-none tracking-wider">
            PASS THE PICTURE
          </h2>
          <p className="font-mono text-[11px] uppercase tracking-wider text-[#5b564b] mt-1.5">
            Pass-and-draw chains &amp; Doodle-Lie bluffs
          </p>
        </div>
      </button>

      {/* BIDDING WAR */}
      <button
        type="button"
        disabled={!canControlLobby}
        onClick={() => canControlLobby && onSelectGame('bidding_war')}
        className={`text-left p-4 md:p-5 rounded-xl border-[3px] flex flex-col justify-between transition duration-150 ${
          selectedGameId === 'bidding_war'
            ? 'bg-[#3f4a32] text-[#efe6cf] border-[#d4b26a] shadow-[6px_6px_0_#d4b26a] -translate-y-0.5'
            : 'bg-[#3f4a32] text-[#efe6cf] border-[#1f2022] shadow-[5px_5px_0_#0f100e] opacity-90 hover:opacity-100 hover:-translate-y-0.5'
        } ${!canControlLobby ? 'cursor-default' : 'cursor-pointer'}`}
      >
        <div className="w-full flex items-center justify-between mb-1">
          <span
            className={`stamp-badge text-[10px] px-2 py-0.5 border-[1.5px] ${
              selectedGameId === 'bidding_war'
                ? 'bg-[#d4b26a] text-[#1a1f14] border-[#1a1f14]'
                : 'bg-[#2f3825] text-[#efe6cf] border-[#d4b26a]/60'
            }`}
          >
            {selectedGameId === 'bidding_war' ? 'OPEN SETUP' : 'SELECT BOX'}
          </span>
          <span className="stamp-badge text-[10px] px-2 py-0.5 border-[1.5px] border-[#d4b26a]/70 bg-[#2f3825]">
            2 PLAYERS
          </span>
        </div>
        <BiddingWarBoxArt />
        <div className="text-center mt-1">
          <h2 className="font-display text-4xl font-extrabold leading-none tracking-wider">
            BIDDING WAR
          </h2>
          <p className="font-mono text-[11px] uppercase tracking-wider text-[#efe6cf]/75 mt-1.5">
            Sum-bidding duel &amp; 4-card war
          </p>
        </div>
      </button>

      {/* CANCEL-OUT */}
      <button
        type="button"
        disabled={!canControlLobby}
        onClick={() => canControlLobby && onSelectGame('cancel_out')}
        className={`text-left p-4 md:p-5 rounded-xl border-[3px] flex flex-col justify-between transition duration-150 ${
          selectedGameId === 'cancel_out'
            ? 'bg-[#1f2738] text-[#fef3c7] border-[#f5c451] shadow-[6px_6px_0_#f5c451] -translate-y-0.5'
            : 'bg-[#1f2738] text-[#fef3c7] border-[#1f2022] shadow-[5px_5px_0_#0f100e] opacity-90 hover:opacity-100 hover:-translate-y-0.5'
        } ${!canControlLobby ? 'cursor-default' : 'cursor-pointer'}`}
      >
        <div className="w-full flex items-center justify-between mb-1">
          <span
            className={`stamp-badge text-[10px] px-2 py-0.5 border-[1.5px] ${
              selectedGameId === 'cancel_out'
                ? 'bg-[#e05a47] text-[#fef3c7] border-[#140b18]'
                : 'bg-[#161c29] text-[#fef3c7] border-[#f5c451]/60'
            }`}
          >
            {selectedGameId === 'cancel_out' ? 'OPEN SETUP' : 'SELECT BOX'}
          </span>
          <span className="stamp-badge text-[10px] px-2 py-0.5 border-[1.5px] border-[#f5c451]/70 bg-[#161c29]">
            2–8 PLAYERS
          </span>
        </div>
        <CancelOutBoxArt />
        <div className="text-center mt-1">
          <h2 className="font-display text-4xl font-extrabold leading-none tracking-wider">
            CANCEL-OUT
          </h2>
          <p className="font-mono text-[11px] uppercase tracking-wider text-[#fef3c7]/75 mt-1.5">
            Co-op 1-word hints &bull; dupes drop
          </p>
        </div>
      </button>

      {/* POISON PILL */}
      <button
        type="button"
        disabled={!canControlLobby}
        onClick={() => canControlLobby && onSelectGame('poison_pill')}
        className={`text-left p-4 md:p-5 rounded-xl border-[3px] flex flex-col justify-between transition duration-150 ${
          selectedGameId === 'poison_pill'
            ? 'bg-[#e9f2ee] text-[#1c2426] border-[#e0483e] shadow-[6px_6px_0_#e0483e] -translate-y-0.5'
            : 'bg-[#e9f2ee] text-[#1c2426] border-[#1c2426] shadow-[5px_5px_0_#0f100e] opacity-90 hover:opacity-100 hover:-translate-y-0.5'
        } ${!canControlLobby ? 'cursor-default' : 'cursor-pointer'}`}
      >
        <div className="w-full flex items-center justify-between mb-1">
          <span
            className={`stamp-badge text-[10px] px-2 py-0.5 border-[1.5px] ${
              selectedGameId === 'poison_pill'
                ? 'bg-[#e0483e] text-white border-[#1c2426]'
                : 'bg-[#fafcf9] text-[#1c2426] border-[#1c2426]'
            }`}
          >
            {selectedGameId === 'poison_pill' ? 'OPEN SETUP' : 'SELECT BOX'}
          </span>
          <span className="stamp-badge text-[10px] px-2 py-0.5 border-[1.5px] border-[#1c2426] bg-[#fafcf9]">
            2–6 PLAYERS
          </span>
        </div>
        <PoisonPillBoxArt />
        <div className="text-center mt-1">
          <h2 className="font-display text-4xl font-extrabold leading-none tracking-wider">
            POISON PILL
          </h2>
          <p className="font-mono text-[11px] uppercase tracking-wider text-[#1c2426]/70 mt-1.5">
            Bluff-and-flip &bull; dodge the trap
          </p>
        </div>
      </button>
    </section>
  );
};
