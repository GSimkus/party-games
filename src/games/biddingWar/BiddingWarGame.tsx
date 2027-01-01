import React, { useState, useEffect } from 'react';
import confetti from 'canvas-confetti';
import { ArrowRight, Dices, Flame, RotateCcw, Trophy } from 'lucide-react';
import { useNetwork } from '../../network/NetworkContext';
import {
  getLegalCounterBids,
  isValidCounterBid,
  pickBiddingWarBotAction
} from './biddingWarLogic';
import { BiddingWarPersonality, PlayingCard } from '../../types/biddingWar';
import { audio } from '../../utils/audioService';

const cardClipStyle: React.CSSProperties = {
  clipPath:
    'polygon(0.8% 0.5%, 24% 0%, 52% 0.7%, 78% 0.1%, 99.2% 0.6%, 99.8% 28%, 99.2% 58%, 99.8% 99.4%, 74% 99.8%, 46% 99.1%, 20% 99.7%, 0.7% 99.3%, 0.1% 68%, 0.8% 36%)',
  background:
    'linear-gradient(128deg, rgba(92,64,30,.12) 0%, transparent 42%, rgba(55,36,16,.11) 50%, transparent 54%), radial-gradient(ellipse at 10% 90%, rgba(72,46,18,.28), transparent 42%), radial-gradient(ellipse at 92% 8%, rgba(72,46,18,.24), transparent 38%), #d8c79b',
  boxShadow: 'inset 0 0 16px rgba(62,40,16,.38), inset 0 0 2px rgba(34,22,10,.5)'
};

const WeatheredCard: React.FC<{ card?: PlayingCard; hidden?: boolean; label?: string; stamp?: string; stampDark?: boolean }> = ({
  card,
  hidden,
  label,
  stamp,
  stampDark
}) => {
  const isRed = card?.suit === '♥' || card?.suit === '♦';
  return (
    <div className="relative" style={{ filter: 'drop-shadow(4px 5px 0 rgba(18,22,12,0.8))' }}>
      <div
        className="w-24 h-32 sm:w-28 sm:h-36 rounded-md flex flex-col items-center justify-center relative text-[#2b2116]"
        style={
          hidden
            ? {
                ...cardClipStyle,
                background:
                  'repeating-linear-gradient(45deg, #2f3825 0 6px, #3f4a32 6px 12px)',
                color: '#d4b26a'
              }
            : cardClipStyle
        }
      >
        <div
          className="absolute inset-1.5 border border-dashed border-[#2b2116]/30 rounded pointer-events-none"
        />
        <div
          className="absolute left-0 right-0 h-[1px] pointer-events-none"
          style={{
            top: '50%',
            background: 'linear-gradient(90deg, transparent, rgba(45,30,12,.2), rgba(255,245,220,.2), transparent)',
            transform: 'rotate(-8deg)'
          }}
        />
        {hidden ? (
          <span className="font-mono text-2xl font-bold opacity-80">★</span>
        ) : card ? (
          <>
            <span className={`font-display text-5xl font-extrabold leading-none ${isRed ? 'text-[#8f2d1e]' : 'text-[#2b2116]'}`}>
              {card.label}
            </span>
            <span className={`text-xl leading-none mt-0.5 ${isRed ? 'text-[#8f2d1e]' : 'text-[#2b2116]'}`}>
              {card.suit}
            </span>
            <span className="font-mono text-[9px] font-bold opacity-60 mt-1">
              val {card.value}
            </span>
          </>
        ) : null}
      </div>
      {(label || stamp) && (
        <div className="flex flex-col items-center gap-1 mt-1.5">
          {label && (
            <span className="block text-center font-mono text-[10px] font-bold uppercase opacity-85">
              {label}
            </span>
          )}
          {stamp && (
            <span
              className={`stamp-badge text-[10px] px-2 py-0.5 whitespace-nowrap border border-[#1a1f14] ${
                stampDark ? 'bg-[#1f2418] text-[#e7dec5]' : 'bg-[#8f2d1e] text-[#f6eedc]'
              }`}
            >
              {stamp}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export const BiddingWarGame: React.FC = () => {
  const {
    biddingWarState,
    localPlayer,
    players,
    roomSettings,
    canControlLobby,
    dispatchBiddingWarAction
  } = useNetwork();

  const [bidValue, setBidValue] = useState<number>(12);
  const [warBidValue, setWarBidValue] = useState<number>(20);
  const [animateReveal, setAnimateReveal] = useState<boolean>(
    () => roomSettings.biddingWarAnimateFlips !== false
  );
  const [warRevealed, setWarRevealed] = useState<number>(4);

  useEffect(() => {
    setAnimateReveal(roomSettings.biddingWarAnimateFlips !== false);
  }, [roomSettings.biddingWarAnimateFlips]);

  useEffect(() => {
    const minWar =
      biddingWarState?.warCurrentBid !== null && biddingWarState?.warCurrentBid !== undefined
        ? biddingWarState.warCurrentBid + 1
        : 4;
    setWarBidValue((prev) => Math.max(minWar, Math.min(40, prev)));
  }, [biddingWarState?.warCurrentBid, biddingWarState?.phase]);

  useEffect(() => {
    if (biddingWarState?.phase === 'WAR_REVEAL') {
      setWarRevealed(animateReveal ? 0 : 4);
    } else {
      setWarRevealed(4);
    }
  }, [biddingWarState?.phase, biddingWarState?.roundNumber, animateReveal]);

  useEffect(() => {
    if (biddingWarState?.phase !== 'WAR_REVEAL' || !animateReveal) return;
    if (warRevealed >= 4) return;
    const t = setTimeout(() => {
      audio.playTick();
      setWarRevealed((c) => c + 1);
    }, 650);
    return () => clearTimeout(t);
  }, [biddingWarState?.phase, warRevealed, animateReveal]);

  useEffect(() => {
    if (!biddingWarState) return;
    if (biddingWarState.phase === 'FIRST_BID') {
      const myVal = biddingWarState.currentCards[localPlayer?.id || '']?.value || 6;
      setBidValue(Math.max(2, Math.min(20, myVal + 6)));
    } else if (biddingWarState.phase === 'COUNTER_BID' && biddingWarState.firstBid !== null) {
      const legal = getLegalCounterBids(biddingWarState.firstBid);
      const myVal = biddingWarState.currentCards[localPlayer?.id || '']?.value || 6;
      const target = myVal + 6;
      legal.sort((a, b) => Math.abs(a - target) - Math.abs(b - target));
      setBidValue(legal[0] || 10);
    } else if (biddingWarState.phase === 'WAR_BIDDING') {
      setWarBidValue(biddingWarState.warCurrentBid === null ? 20 : Math.min(40, biddingWarState.warCurrentBid + 1));
    }
  }, [biddingWarState?.phase, biddingWarState?.roundNumber, biddingWarState?.warCurrentBid, localPlayer?.id]);

  useEffect(() => {
    if (biddingWarState?.phase === 'GAME_OVER') {
      audio.playFanfare();
      confetti({
        particleCount: 90,
        spread: 65,
        origin: { y: 0.6 },
        colors: ['#d4b26a', '#8f2d1e', '#e7dec5', '#4c593b']
      });
    }
  }, [biddingWarState?.phase]);

  if (!biddingWarState) {
    return (
      <div className="p-10 font-mono text-sm text-[#e7dec5] opacity-80">
        Setting up field desk...
      </div>
    );
  }

  const {
    phase,
    roundNumber,
    playerOrder,
    firstBidderId,
    activePlayerId,
    stacks,
    wonPiles,
    currentCards,
    firstBid,
    counterBid,
    exactBonusWinnerId,
    lastRoundWinnerId,
    warCards,
    warCurrentBid,
    warWinnerId,
    warHistory,
    personalities,
    history,
    winnerId
  } = biddingWarState;

  const myId = localPlayer?.id || '';
  const isTv = localPlayer?.role === 'spectator_tv';
  const [p0, p1] = playerOrder;
  const oppId = myId === p0 ? p1 : p0;
  const isMyTurn = activePlayerId === myId;
  const lastSummary = history[0] || null;
  const counterLegal =
    phase === 'COUNTER_BID' && firstBid !== null ? isValidCounterBid(firstBid, bidValue) : true;

  const nameOf = (id: string) => players.find((p) => p.id === id)?.name || 'Player';

  const handleSubmitFirst = (e: React.FormEvent) => {
    e.preventDefault();
    audio.playLockIn();
    dispatchBiddingWarAction({ type: 'SUBMIT_FIRST_BID', playerId: myId, bid: bidValue });
  };

  const handleSubmitCounter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!counterLegal) return;
    audio.playLockIn();
    dispatchBiddingWarAction({ type: 'SUBMIT_COUNTER_BID', playerId: myId, bid: bidValue });
  };

  const handleWarRaise = (e: React.FormEvent) => {
    e.preventDefault();
    audio.playLockIn();
    dispatchBiddingWarAction({ type: 'WAR_RAISE', playerId: myId, amount: warBidValue });
  };

  const handleWarCall = () => {
    audio.playClueTransmit();
    dispatchBiddingWarAction({ type: 'WAR_CALL', playerId: myId });
  };

  const handleAutoPlay = () => {
    const act = pickBiddingWarBotAction(biddingWarState, activePlayerId);
    if (act) dispatchBiddingWarAction(act);
  };

  const rangeHint = (() => {
    if (firstBid === null) return '';
    const lowMax = firstBid - 2;
    const highMin = firstBid + 2;
    const parts: string[] = [];
    if (lowMax >= 2) parts.push(`2–${lowMax}`);
    if (highMin <= 20) parts.push(`${highMin}–20`);
    return parts.join(' or ');
  })();

  return (
    <div className="w-full max-w-5xl mx-auto px-4 py-5 md:py-7 flex flex-col gap-5 text-[#efe6cf]">
      {/* Stenciled Military Crate Header */}
      <div className="rounded-xl border-2 border-[#23291b] bg-[#2c3523] shadow-[4px_4px_0_#1a1f14] px-5 py-3.5 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="font-display text-3xl md:text-4xl font-extrabold tracking-widest uppercase">
            BIDDING WAR
          </h1>
          <span className="font-mono text-xs font-bold uppercase px-2.5 py-0.5 border-2 border-[#d4b26a] text-[#d4b26a] rounded">
            RD {String(roundNumber).padStart(2, '0')}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {playerOrder.map((id) => {
            const p = players.find((pl) => pl.id === id);
            return (
              <div
                key={id}
                className="px-3 py-1 rounded border-2 border-[#1f2418] bg-[#b8974e] text-[#1f2418] font-mono text-xs font-bold shadow-[2px_2px_0_#1a1f14] inline-flex items-center gap-2"
              >
                <span>{nameOf(id)}</span>
                <span className="opacity-70">WON {wonPiles[id]?.length || 0}</span>
                <span className="opacity-55">|</span>
                <span className="opacity-70">LEFT {stacks[id]?.length || 0}</span>
                {p?.isBot && canControlLobby && (
                  <select
                    value={personalities[id] || 'balanced'}
                    onChange={(e) =>
                      dispatchBiddingWarAction({
                        type: 'SET_BOT_PERSONALITY',
                        playerId: id,
                        personality: e.target.value as BiddingWarPersonality
                      })
                    }
                    className="bg-[#e7dec5] border border-[#1a1f14] rounded px-1 py-0.5 text-[10px] font-bold"
                    title="Bot strategy personality"
                  >
                    <option value="balanced">Balanced</option>
                    <option value="aggressive">Aggressive</option>
                    <option value="conservative">Conservative</option>
                    <option value="chaos">Chaos</option>
                  </select>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Olive Drab Field Desk Arena */}
      <div className="rounded-xl border-2 border-[#1a1f14] bg-[#3a452e] shadow-[6px_6px_0_#1a1f14] p-5 md:p-7 flex flex-col items-center gap-6 relative">
        <span className="absolute top-2.5 left-2.5 w-2.5 h-2.5 rounded-full bg-[#c9a85c] border border-[#1a1f14]" />
        <span className="absolute top-2.5 right-2.5 w-2.5 h-2.5 rounded-full bg-[#c9a85c] border border-[#1a1f14]" />
        <span className="absolute bottom-2.5 left-2.5 w-2.5 h-2.5 rounded-full bg-[#c9a85c] border border-[#1a1f14]" />
        <span className="absolute bottom-2.5 right-2.5 w-2.5 h-2.5 rounded-full bg-[#c9a85c] border border-[#1a1f14]" />

        {phase === 'GAME_OVER' ? (
          <div className="text-center py-4 flex flex-col items-center gap-3">
            <div className="w-16 h-16 rounded-full bg-[#d4b26a] border-2 border-[#1a1f14] flex items-center justify-center shadow-[3px_3px_0_#1a1f14]">
              <Trophy className="w-8 h-8 text-[#1a1f14]" />
            </div>
            <h2 className="font-display text-4xl font-extrabold uppercase tracking-wider">
              {winnerId === 'tie' ? 'Stalemate — Tie!' : `${nameOf(winnerId || '')} Wins!`}
            </h2>
            <p className="font-mono text-xs opacity-80">
              {nameOf(p0)}: {wonPiles[p0]?.length || 0} cards · {nameOf(p1)}: {wonPiles[p1]?.length || 0} cards
            </p>
            {canControlLobby && (
              <button
                type="button"
                onClick={() => dispatchBiddingWarAction({ type: 'RESET_BIDDING_WAR' })}
                className="btn-stamp mt-2 px-6 py-2.5 bg-[#d4b26a] text-[#1a1f14] text-lg inline-flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Play Again</span>
              </button>
            )}
          </div>
        ) : phase === 'WAR_BIDDING' || phase === 'WAR_REVEAL' ? (
          <div className="w-full flex flex-col items-center gap-5">
            <div className="stamp-badge px-4 py-1.5 bg-[#8f2d1e] text-[#f6eedc] text-sm inline-flex items-center gap-2 border border-[#1a1f14]">
              <Flame className="w-4 h-4" />
              <span>BIDDING WAR! (Equidistant Bids: {firstBid} vs {counterBid})</span>
            </div>

            <div className="flex flex-wrap justify-center gap-6">
              {playerOrder.map((id, pIdx) => {
                const cards = warCards[id] || [];
                const canSee = phase === 'WAR_REVEAL' || (!isTv && id === myId);
                return (
                  <div key={id} className="flex flex-col items-center gap-2">
                    <span className="font-mono text-xs font-bold uppercase opacity-85">
                      {nameOf(id)}&rsquo;s 2 War Cards
                    </span>
                    <div className="flex gap-2">
                      {cards.map((c, idx) => {
                        const seqIndex = pIdx * 2 + idx;
                        const flipReady = phase !== 'WAR_REVEAL' || !animateReveal || seqIndex < warRevealed;
                        return <WeatheredCard key={idx} card={c} hidden={!canSee || !flipReady} />;
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {warHistory.length > 0 && (
              <div className="flex flex-wrap justify-center gap-1.5 font-mono text-[11px]">
                {warHistory.map((h, i) => (
                  <span key={i} className="px-2 py-0.5 rounded bg-[#2c3523] border border-[#d4b26a]/40">
                    {nameOf(h.playerId)}: {h.action === 'call' ? 'CALL!' : h.amount}
                  </span>
                ))}
              </div>
            )}

            {phase === 'WAR_BIDDING' && isMyTurn && !isTv && (() => {
              const minWar = warCurrentBid === null ? 4 : warCurrentBid + 1;
              const safeWarBid = Math.max(minWar, Math.min(40, warBidValue));
              return (
                <form onSubmit={handleWarRaise} className="w-full max-w-md flex flex-col items-center gap-3">
                  <div className="w-full flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setWarBidValue(Math.max(minWar, safeWarBid - 1))}
                      disabled={safeWarBid <= minWar}
                      className="btn-stamp w-10 h-10 bg-[#e7dec5] text-[#1a1f14] text-xl font-bold disabled:opacity-40 shrink-0"
                      aria-label="Decrease war bid"
                    >
                      &minus;
                    </button>
                    <input
                      type="range"
                      min={minWar}
                      max={40}
                      step={1}
                      value={safeWarBid}
                      onChange={(e) => setWarBidValue(Number(e.target.value))}
                      className="flex-1 h-2.5 accent-[#d4b26a] cursor-pointer"
                      aria-label="War bid amount"
                    />
                    <button
                      type="button"
                      onClick={() => setWarBidValue(Math.min(40, safeWarBid + 1))}
                      disabled={safeWarBid >= 40}
                      className="btn-stamp w-10 h-10 bg-[#e7dec5] text-[#1a1f14] text-xl font-bold disabled:opacity-40 shrink-0"
                      aria-label="Increase war bid"
                    >
                      +
                    </button>
                    <span className="font-mono text-2xl font-extrabold w-12 text-center bg-[#e7dec5] text-[#1a1f14] border-2 border-[#1a1f14] rounded py-1 shrink-0">
                      {safeWarBid}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="submit"
                      className="btn-stamp px-5 py-2 bg-[#d4b26a] text-[#1a1f14] text-sm"
                    >
                      {warCurrentBid === null ? `OPEN BID (${safeWarBid})` : `RAISE TO ${safeWarBid}`}
                    </button>
                    {warCurrentBid !== null && (
                      <button
                        type="button"
                        onClick={handleWarCall}
                        className="btn-stamp px-5 py-2 bg-[#8f2d1e] text-[#f6eedc] text-sm"
                      >
                        CALL! (Win if &lt; {warCurrentBid})
                      </button>
                    )}
                  </div>
                </form>
              );
            })()}

            {phase === 'WAR_BIDDING' && (!isMyTurn || isTv) && (
              <div className="flex flex-col items-center gap-2">
                <span className="font-mono text-xs uppercase opacity-80">
                  Waiting for {nameOf(activePlayerId)} to raise or call...
                </span>
                {canControlLobby && (
                  <button
                    type="button"
                    onClick={handleAutoPlay}
                    className="btn-stamp px-3 py-1.5 bg-[#e7dec5] text-[#1a1f14] text-[11px] inline-flex items-center gap-1"
                  >
                    <Dices className="w-3.5 h-3.5" />
                    <span>Auto-step</span>
                  </button>
                )}
              </div>
            )}

            {phase === 'WAR_REVEAL' && lastSummary && (
              <div className="flex flex-col items-center gap-3">
                <div className="font-mono text-sm font-bold text-[#d4b26a]">
                  4-Card Sum: {lastSummary.warSum} vs Called Bid: {lastSummary.warFinalBid} &rarr;{' '}
                  {nameOf(warWinnerId || '')} wins all 6 cards!
                </div>
                {canControlLobby && (
                  <button
                    type="button"
                    onClick={() => dispatchBiddingWarAction({ type: 'NEXT_ROUND' })}
                    className="btn-stamp px-6 py-2.5 bg-[#d4b26a] text-[#1a1f14] text-lg inline-flex items-center gap-2"
                  >
                    <span>Next Battle</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="w-full flex flex-col items-center gap-6">
            <div className="flex flex-wrap justify-center gap-8 items-start">
              {playerOrder.map((id) => {
                const isReveal = phase === 'ROUND_REVEAL';
                const canSee = isReveal || (!isTv && id === myId);
                const bidShown =
                  id === firstBidderId ? firstBid : counterBid;
                const isWinner = isReveal && lastRoundWinnerId === id;
                const stamp = isWinner
                  ? exactBonusWinnerId === id
                    ? 'EXACT! +4'
                    : 'WON +2'
                  : undefined;

                return (
                  <WeatheredCard
                    key={id}
                    card={currentCards[id]}
                    hidden={!canSee}
                    label={`${nameOf(id)}${bidShown !== null ? ` · bid ${bidShown}` : ''}`}
                    stamp={stamp}
                  />
                );
              })}
            </div>

            {phase === 'ROUND_REVEAL' && lastSummary && (
              <div className="flex flex-col items-center gap-3">
                <div className="font-mono text-sm font-bold text-[#d4b26a]">
                  Actual Sum: {lastSummary.actualSum} &rarr; {nameOf(lastRoundWinnerId || '')} wins{' '}
                  {exactBonusWinnerId ? '4 cards (exact bonus!)' : '2 cards'}
                </div>
                {canControlLobby && (
                  <button
                    type="button"
                    onClick={() => dispatchBiddingWarAction({ type: 'NEXT_ROUND' })}
                    className="btn-stamp px-6 py-2.5 bg-[#d4b26a] text-[#1a1f14] text-lg inline-flex items-center gap-2"
                  >
                    <span>Next Battle</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            {(phase === 'FIRST_BID' || phase === 'COUNTER_BID') && (
              <div className="flex flex-col items-center gap-3">
                {isMyTurn && !isTv ? (
                  <form
                    onSubmit={phase === 'FIRST_BID' ? handleSubmitFirst : handleSubmitCounter}
                    className="w-full max-w-md flex flex-col items-center gap-3"
                  >
                    <span className="font-mono text-xs uppercase text-[#d4b26a] text-center">
                      {phase === 'FIRST_BID'
                        ? `Your turn — bid the sum of both cards (2–20)`
                        : `First bid was ${firstBid}. Counter-bid at least 2 away (${rangeHint})`}
                    </span>
                    <div className="w-full flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setBidValue(Math.max(2, bidValue - 1))}
                        disabled={bidValue <= 2}
                        className="btn-stamp w-10 h-10 bg-[#e7dec5] text-[#1a1f14] text-xl font-bold disabled:opacity-40 shrink-0"
                        aria-label="Decrease bid"
                      >
                        &minus;
                      </button>
                      <input
                        type="range"
                        min={2}
                        max={20}
                        step={1}
                        value={bidValue}
                        onChange={(e) => setBidValue(Number(e.target.value))}
                        className="flex-1 h-2.5 accent-[#d4b26a] cursor-pointer"
                        aria-label="Sum bid"
                      />
                      <button
                        type="button"
                        onClick={() => setBidValue(Math.min(20, bidValue + 1))}
                        disabled={bidValue >= 20}
                        className="btn-stamp w-10 h-10 bg-[#e7dec5] text-[#1a1f14] text-xl font-bold disabled:opacity-40 shrink-0"
                        aria-label="Increase bid"
                      >
                        +
                      </button>
                      <span
                        className={`font-mono text-2xl font-extrabold w-12 text-center border-2 border-[#1a1f14] rounded py-1 shrink-0 ${
                          phase === 'COUNTER_BID' && !counterLegal
                            ? 'bg-[#8f2d1e] text-[#f6eedc]'
                            : 'bg-[#e7dec5] text-[#1a1f14]'
                        }`}
                      >
                        {bidValue}
                      </span>
                    </div>
                    {phase === 'COUNTER_BID' && !counterLegal && (
                      <span className="font-mono text-[11px] font-bold text-[#f4b0a7]">
                        Must be at least 2 away from {firstBid} ({rangeHint})
                      </span>
                    )}
                    <button
                      type="submit"
                      disabled={phase === 'COUNTER_BID' && !counterLegal}
                      className="btn-stamp px-7 py-2 bg-[#d4b26a] text-[#1a1f14] text-base disabled:opacity-45"
                    >
                      {phase === 'FIRST_BID' ? `BID ${bidValue}` : `COUNTER-BID ${bidValue}`}
                    </button>
                  </form>
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <span className="font-mono text-xs uppercase opacity-80">
                      Waiting for {nameOf(activePlayerId)} ({phase === 'FIRST_BID' ? 'first bid' : 'counter-bid'})...
                    </span>
                    {canControlLobby && (
                      <button
                        type="button"
                        onClick={handleAutoPlay}
                        className="btn-stamp px-3 py-1.5 bg-[#e7dec5] text-[#1a1f14] text-[11px] inline-flex items-center gap-1"
                      >
                        <Dices className="w-3.5 h-3.5" />
                        <span>Auto-step</span>
                      </button>
                    )}
                  </div>
                )}

                {!isTv && oppId && (
                  <span className="font-mono text-[10px] opacity-60">
                    Card values: A=1, 2–10=face, J/Q/K=10 (max 2-card sum = 20)
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Expandable Played-Card History & Reveal Animation Toggle */}
      <div className="flex items-center justify-between gap-3 flex-wrap text-xs font-mono">
        <label className="inline-flex items-center gap-2 cursor-pointer opacity-80">
          <input
            type="checkbox"
            checked={animateReveal}
            onChange={(e) => setAnimateReveal(e.target.checked)}
            className="accent-[#d4b26a]"
          />
          <span>One-by-one war card flip</span>
        </label>
        {history.length > 0 && (
          <details className="w-full mt-1 rounded-lg border border-[#d4b26a]/40 bg-[#2c3523]/80 p-3">
            <summary className="cursor-pointer font-bold uppercase text-[#d4b26a]">
              Battle Log ({history.length} rounds)
            </summary>
            <div className="mt-2 flex flex-col gap-1 max-h-36 overflow-y-auto text-[11px]">
              {history.map((h) => (
                <div key={h.roundNumber} className="opacity-85">
                  RD {h.roundNumber}: sum {h.actualSum} · {h.wasWar ? `WAR (${h.warSum} vs ${h.warFinalBid})` : h.exactBonus ? 'EXACT (+4)' : 'won +2'} → {nameOf(h.winnerId || '')}
                </div>
              ))}
            </div>
          </details>
        )}
      </div>
    </div>
  );
};
