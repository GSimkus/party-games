import React, { useState, useEffect } from 'react';
import confetti from 'canvas-confetti';
import { ArrowRight, Dices, Flame, Pill, RotateCcw, ShieldCheck, Trophy } from 'lucide-react';
import { useNetwork } from '../../network/NetworkContext';
import { getTotalChipsOnTable, pickPoisonPillBotAction } from './poisonPillLogic';
import { audio } from '../../utils/audioService';

export const PoisonPillGame: React.FC = () => {
  const {
    poisonPillState,
    localPlayer,
    players,
    canControlLobby,
    dispatchPoisonPillAction
  } = useNetwork();

  const [bidInput, setBidInput] = useState(1);
  const [showTableOnPhone, setShowTableOnPhone] = useState(false);

  useEffect(() => {
    if (poisonPillState) {
      setBidInput(Math.max(1, poisonPillState.currentBid + 1));
    }
  }, [poisonPillState?.currentBid, poisonPillState?.roundNumber, poisonPillState?.phase]);

  useEffect(() => {
    if (poisonPillState?.phase === 'GAME_OVER') {
      audio.playFanfare();
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#18968a', '#e0483e', '#f4c542', '#e9f2ee']
      });
    }
  }, [poisonPillState?.phase]);

  if (!poisonPillState) {
    return (
      <div className="p-10 font-mono text-sm text-[#1c2426] opacity-80">
        Dispensing capsules...
      </div>
    );
  }

  const {
    phase,
    roundNumber,
    playerOrder,
    playerStates,
    activePlayerId,
    highBidderId,
    currentBid,
    safeFlipped,
    roundOutcome,
    winnerId
  } = poisonPillState;

  const myId = localPlayer?.id || '';
  const myPs = playerStates[myId];
  const isMyTurn = activePlayerId === myId;
  const totalOnTable = getTotalChipsOnTable(poisonPillState);

  const safeInHand = myPs ? myPs.safeRemaining - myPs.stack.filter((c) => c === 'safe').length : 0;
  const poisonInHand = myPs ? myPs.poisonRemaining - myPs.stack.filter((c) => c === 'poison').length : 0;
  const myOwnUnrevealed = myPs ? myPs.stack.length - myPs.revealedCount : 0;

  const handlePlace = (kind: 'safe' | 'poison') => {
    audio.playReadyUp();
    dispatchPoisonPillAction({ type: 'PLACE_CHIP', playerId: myId, kind });
  };

  const handleBid = () => {
    const amount = Math.max(currentBid + 1, Math.min(totalOnTable, bidInput));
    audio.playLockIn();
    dispatchPoisonPillAction({ type: 'BID', playerId: myId, amount });
  };

  const handlePass = () => {
    audio.playTick();
    dispatchPoisonPillAction({ type: 'PASS_BID', playerId: myId });
  };

  const handleFlip = (ownerId: string) => {
    audio.playClueTransmit();
    dispatchPoisonPillAction({ type: 'FLIP_STACK', challengerId: myId, targetOwnerId: ownerId });
  };

  const handleChaos = () => {
    const act = pickPoisonPillBotAction(poisonPillState, myId);
    if (act) dispatchPoisonPillAction(act);
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-4 py-5 md:py-7 flex flex-col gap-5 text-[#1c2426]">
      {/* Retro Clinical Enamel Header */}
      <div className="rounded-xl border-2 border-[#1c2426] bg-[#fafcf9] shadow-[4px_4px_0_#1c2426] px-5 py-3.5 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3 flex-wrap">
          <Pill className="w-7 h-7 text-[#e0483e]" strokeWidth={2.5} />
          <h1 className="font-display text-3xl md:text-4xl font-extrabold tracking-wider uppercase">
            POISON PILL
          </h1>
          <span className="font-mono text-xs font-bold uppercase px-2.5 py-0.5 rounded bg-[#18968a] text-[#fafcf9] border border-[#1c2426]">
            RD {String(roundNumber).padStart(2, '0')}
          </span>
        </div>

        <div className="flex items-center gap-2.5 font-mono text-xs font-bold uppercase">
          {currentBid > 0 && (
            <span className="px-3 py-1 rounded-full bg-[#e0483e] text-[#fafcf9] border border-[#1c2426]">
              BID: {currentBid} SAFE ({safeFlipped}/{currentBid})
            </span>
          )}
          <span className="px-2.5 py-1 rounded-full bg-[#e9f2ee] border border-[#1c2426]">
            TABLE: {totalOnTable}
          </span>
        </div>
      </div>

      {/* Ceramic Tile Lab Mat */}
      <div className={`rounded-2xl border-2 border-[#1c2426] bg-[#e9f2ee] shadow-[6px_6px_0_#1c2426] p-5 md:p-7 flex-col items-center gap-6 ${localPlayer?.role !== 'spectator_tv' && !showTableOnPhone ? 'hidden md:flex' : 'flex'}`}>
        {phase === 'GAME_OVER' ? (
          <div className="text-center py-4 flex flex-col items-center gap-3">
            <div className="w-16 h-16 rounded-full bg-[#f4c542] border-2 border-[#1c2426] flex items-center justify-center shadow-[3px_3px_0_#1c2426]">
              <Trophy className="w-8 h-8 text-[#1c2426]" />
            </div>
            <h2 className="font-display text-4xl font-extrabold uppercase">
              {players.find((p) => p.id === winnerId)?.name || 'Winner'} Survives!
            </h2>
            {canControlLobby && (
              <button
                type="button"
                onClick={() => dispatchPoisonPillAction({ type: 'RESET_POISON_PILL' })}
                className="btn-stamp mt-2 px-6 py-2.5 bg-[#18968a] text-[#fafcf9] text-lg inline-flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Play Again</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Player Coaster Stacks */}
            <div className="flex flex-wrap justify-center gap-5 w-full">
              {playerOrder.map((id) => {
                const p = players.find((pl) => pl.id === id);
                const ps = playerStates[id];
                const isActive = activePlayerId === id && (phase === 'ACTION' || phase === 'BIDDING');
                const isChallenger = highBidderId === id && phase === 'FLIPPING';
                const unrevealed = ps.stack.length - ps.revealedCount;
                const canFlipThis =
                  phase === 'FLIPPING' &&
                  highBidderId === myId &&
                  !ps.eliminated &&
                  unrevealed > 0 &&
                  (myOwnUnrevealed === 0 || id === myId);

                return (
                  <button
                    key={id}
                    type="button"
                    disabled={!canFlipThis}
                    onClick={() => handleFlip(id)}
                    className={`w-36 p-3 rounded-xl border-2 border-[#1c2426] flex flex-col items-center gap-2 transition ${
                      ps.eliminated
                        ? 'bg-[#cfd8d4] opacity-50'
                        : isChallenger
                        ? 'bg-[#fff2cc] shadow-[4px_4px_0_#e0483e]'
                        : isActive
                        ? 'bg-[#ffffff] shadow-[4px_4px_0_#18968a]'
                        : 'bg-[#fafcf9] shadow-[3px_3px_0_#1c2426]'
                    } ${canFlipThis ? 'hover:-translate-y-1 cursor-pointer ring-2 ring-[#e0483e]' : 'cursor-default'}`}
                  >
                    <div className="w-full flex items-center justify-between text-[11px] font-mono font-bold">
                      <span className="truncate">{p?.name || 'Player'}</span>
                      <span className="text-[#18968a]">★{ps.wins}</span>
                    </div>

                    {/* Clear Frosted Prescription Case with Stacked Pill Capsules */}
                    <div
                      className="w-20 h-28 rounded-xl border-[2.5px] border-[#1c2426] p-1.5 flex flex-col-reverse gap-1 relative"
                      style={{
                        background:
                          'linear-gradient(100deg, rgba(255,255,255,0.75) 0%, rgba(255,255,255,0.22) 28%, rgba(215,235,230,0.42) 66%, rgba(255,255,255,0.7) 100%)',
                        boxShadow: 'inset 0 0 10px rgba(255,255,255,0.65), 3px 3px 0 #1c2426'
                      }}
                    >
                      <div
                        className="absolute -top-2.5 left-0 right-0 h-2.5 rounded-t border-2 border-[#1c2426]"
                        style={{
                          background: 'repeating-linear-gradient(90deg, #fafcf9 0 4px, #cbd5d1 4px 6px)'
                        }}
                      />
                      {ps.eliminated ? (
                        <span className="m-auto font-mono text-[10px] font-bold opacity-60">OUT</span>
                      ) : (
                        Array.from({ length: ps.stack.length }).map((_, idx) => {
                          const isFlipped = idx >= ps.stack.length - ps.revealedCount;
                          const kind = ps.stack[idx];
                          return (
                            <div
                              key={idx}
                              className="h-4 rounded-full border-[1.5px] border-[#1c2426] flex items-center justify-center font-mono text-[8px] font-bold"
                              style={{
                                background: isFlipped
                                  ? kind === 'poison'
                                    ? 'linear-gradient(90deg, #e0483e 50%, #1c2426 50%)'
                                    : 'linear-gradient(90deg, #18968a 50%, #fafcf9 50%)'
                                  : 'linear-gradient(90deg, #d7e4df 50%, #b7ccc4 50%)',
                                color: isFlipped && kind === 'poison' ? '#fff' : '#1c2426'
                              }}
                            >
                              {isFlipped ? (kind === 'poison' ? '!' : 'OK') : '?'}
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="font-mono text-[10px] opacity-70">
                      {ps.passed ? 'PASSED' : canFlipThis ? 'TAP TO FLIP' : `${ps.safeRemaining + ps.poisonRemaining} chips`}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Phase Banner / Outcome */}
            {phase === 'ROUND_END' && roundOutcome && (
              <div className="flex flex-col items-center gap-3">
                <div
                  className={`stamp-badge px-4 py-2 text-sm inline-flex items-center gap-2 ${
                    roundOutcome.succeeded
                      ? 'bg-[#18968a] text-white'
                      : 'bg-[#e0483e] text-white'
                  }`}
                >
                  {roundOutcome.succeeded ? (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>
                        {players.find((p) => p.id === roundOutcome.challengerId)?.name} cleared the bid (+1 win)!
                      </span>
                    </>
                  ) : (
                    <>
                      <Flame className="w-4 h-4" />
                      <span>
                        {players.find((p) => p.id === roundOutcome.challengerId)?.name} hit a POISON PILL!{' '}
                        {roundOutcome.challengerId === myId && roundOutcome.lostChipKind
                          ? `(You privately lost 1 ${roundOutcome.lostChipKind.toUpperCase()} pill.)`
                          : 'Lost 1 chip.'}
                      </span>
                    </>
                  )}
                </div>
                {canControlLobby && (
                  <button
                    type="button"
                    onClick={() => dispatchPoisonPillAction({ type: 'NEXT_ROUND' })}
                    className="btn-stamp px-6 py-2.5 bg-[#f4c542] text-[#1c2426] text-lg inline-flex items-center gap-2"
                  >
                    <span>Next Round</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            {phase === 'FLIPPING' && (
              <span className="font-mono text-xs font-bold uppercase text-[#e0483e]">
                {highBidderId === myId
                  ? myOwnUnrevealed > 0
                    ? `Flip your own ${myOwnUnrevealed} chip(s) first!`
                    : `Pick ${currentBid - safeFlipped} more safe chip(s) from opponents!`
                  : `${players.find((p) => p.id === highBidderId)?.name} is flipping chips...`}
              </span>
            )}
          </>
        )}
      </div>

      {/* Bottom Hand Tray */}
      {phase !== 'GAME_OVER' && phase !== 'ROUND_END' && myPs && !myPs.eliminated && (
        <div className="rounded-xl border-2 border-[#1c2426] bg-[#fafcf9] shadow-[4px_4px_0_#1c2426] p-4 flex flex-col items-center gap-3">
          {localPlayer?.role !== 'spectator_tv' && (
            <button
              type="button"
              onClick={() => setShowTableOnPhone((v) => !v)}
              className="md:hidden font-mono text-[11px] font-bold uppercase px-3 py-1 rounded-full border border-[#1c2426] bg-[#e9f2ee]"
            >
              {showTableOnPhone ? 'Hide table (back to hand)' : 'Look up at table'}
            </button>
          )}
          <div className="flex items-center gap-3 flex-wrap justify-center">
            {(phase === 'FIRST_PLACE' && myPs.stack.length === 0) || (phase === 'ACTION' && isMyTurn) ? (
              <>
                <button
                  type="button"
                  disabled={safeInHand <= 0}
                  onClick={() => handlePlace('safe')}
                  className="btn-stamp px-5 py-2.5 bg-[#18968a] text-white text-sm disabled:opacity-40"
                >
                  PLACE SAFE ({safeInHand})
                </button>
                <button
                  type="button"
                  disabled={poisonInHand <= 0}
                  onClick={() => handlePlace('poison')}
                  className="btn-stamp px-5 py-2.5 bg-[#e0483e] text-white text-sm disabled:opacity-40"
                >
                  PLACE POISON ({poisonInHand})
                </button>
              </>
            ) : null}

            {(phase === 'ACTION' || phase === 'BIDDING') && isMyTurn && currentBid < totalOnTable && (
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={currentBid + 1}
                  max={totalOnTable}
                  value={bidInput}
                  onChange={(e) => setBidInput(Number(e.target.value))}
                  className="input-print w-16 px-2 py-2 text-center font-mono font-bold text-sm"
                />
                <button
                  type="button"
                  onClick={handleBid}
                  className="btn-stamp px-5 py-2.5 bg-[#f4c542] text-[#1c2426] text-sm"
                >
                  BID / RAISE
                </button>
              </div>
            )}

            {phase === 'BIDDING' && isMyTurn && (
              <button
                type="button"
                onClick={handlePass}
                className="btn-stamp px-4 py-2.5 bg-[#ede5d4] text-[#1c2426] text-sm"
              >
                PASS
              </button>
            )}

            <button
              type="button"
              onClick={handleChaos}
              className="btn-stamp px-3 py-2 bg-[#fceae7] text-[#8d2416] text-xs inline-flex items-center gap-1"
            >
              <Dices className="w-3.5 h-3.5" />
              <span>Auto</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
