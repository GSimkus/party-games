import React, { useState, useEffect } from 'react';
import confetti from 'canvas-confetti';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Clock,
  Dices,
  Lock,
  MessageSquare,
  Moon,
  Radio,
  RotateCcw,
  Send,
  ShieldCheck,
  ShieldOff,
  Sun,
  Trophy,
  Unlock,
  Zap
} from 'lucide-react';
import { useNetwork } from '../../network/NetworkContext';
import { CipherBoard } from './CipherBoard';
import { getActiveDesignatedGuesserId, getEligibleVoters, getUnusedSlot } from './cipherLogic';
import { canPlayerAccessThread, makeChatThreadKey } from './cipherChat';
import { audio } from '../../utils/audioService';
import { CipherChatKind, RoundTurn, TeamId } from '../../types/cipher';
import { botService } from '../../services/botService';
import type { CipherTheme } from '../../App';

interface CipherGameProps {
  cipherTheme?: CipherTheme;
  onToggleTheme?: () => void;
}

export const CipherGame: React.FC<CipherGameProps> = ({
  cipherTheme = 'manila',
  onToggleTheme
}) => {
  const {
    cipherState,
    cipherChatMessages,
    cipherChatAsking,
    sendCipherChat,
    askCipherBots,
    localPlayer,
    players,
    canControlLobby,
    dispatchCipherAction
  } = useNetwork();

  const [clueInputs, setClueInputs] = useState<[string, string, string]>(['', '', '']);
  const [guessDigits, setGuessDigits] = useState<[number, number, number]>([1, 2, 3]);
  const [chatInput, setChatInput] = useState('');
  const [mobileTab, setMobileTab] = useState<'turn' | 'white' | 'black' | 'log'>('turn');

  const {
    phase,
    roundNumber,
    activeTeamTurn,
    whiteTeam,
    blackTeam,
    currentTurn,
    parallelTurns,
    lastRevealTurns,
    history,
    winner,
    winReason
  } = cipherState || {
    phase: 'ENCRYPTING',
    roundNumber: 1,
    activeTeamTurn: 'white' as TeamId,
    whiteTeam: { keywords: { 1: '', 2: '', 3: '', 4: '' }, interceptionTokens: 0, miscommunicationTokens: 0, clueHistory: {}, opponentNotes: {} },
    blackTeam: { keywords: { 1: '', 2: '', 3: '', 4: '' }, interceptionTokens: 0, miscommunicationTokens: 0, clueHistory: {}, opponentNotes: {} },
    currentTurn: null,
    parallelTurns: undefined,
    lastRevealTurns: undefined,
    history: [],
    winner: null,
    winReason: undefined
  };

  useEffect(() => {
    if (phase === 'ENCRYPTING') {
      setClueInputs(['', '', '']);
    }
    setMobileTab('turn');
  }, [phase, roundNumber, activeTeamTurn]);

  useEffect(() => {
    if (phase === 'GAME_OVER' && winner) {
      audio.playFanfare();
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#c83e2b', '#d9a441', '#2b5b6c', '#f3ede0']
      });
    }
  }, [phase, winner]);

  if (!cipherState) {
    return (
      <div className="flex flex-col items-center justify-center p-10 font-mono text-sm opacity-70">
        <p>Preparing Cipher dossier...</p>
      </div>
    );
  }

  const myId = localPlayer?.id || '';
  const myTeam: TeamId = localPlayer?.team || 'white';
  const oppTeam: TeamId = myTeam === 'white' ? 'black' : 'white';
  const myTeamState = myTeam === 'white' ? whiteTeam : blackTeam;

  // Determine the active turns for Round 1 (sequential) vs Round 2+ (parallel)
  const myTurn: RoundTurn | null = parallelTurns ? parallelTurns[myTeam] : currentTurn;
  const oppTurn: RoundTurn | null = parallelTurns ? parallelTurns[oppTeam] : null;
  const activeEncryptorPlayer = players.find(p => p.id === (myTurn?.encryptorId || currentTurn?.encryptorId));

  // Decide which action panel to show for this player
  const amParallelEncryptor =
    !!parallelTurns &&
    myTurn?.encryptorId === myId &&
    !myTurn.cluesSubmitted;

  const amSequentialEncryptor =
    !parallelTurns &&
    phase === 'ENCRYPTING' &&
    currentTurn?.encryptorId === myId;

  const shouldShowEncryptForm =
    phase !== 'GAME_OVER' &&
    phase !== 'ROUND_REVEAL' &&
    (amParallelEncryptor || amSequentialEncryptor);

  // In Round 2+ parallel mode: immediately allow intercepting opponent clues as soon as they submit!
  const canInterceptParallel =
    !!parallelTurns &&
    roundNumber > 1 &&
    phase !== 'GAME_OVER' &&
    phase !== 'ROUND_REVEAL' &&
    !!oppTurn &&
    !!oppTurn.cluesSubmitted &&
    oppTurn.interceptSuccess === undefined &&
    oppTurn.interceptGuess === undefined;

  // Round 1: decrypt immediately once own clues are in (no intercept).
  // Round 2+: decrypt after intercepting opponent clues (and game isn't over).
  const canDecryptParallel =
    !!parallelTurns &&
    phase !== 'GAME_OVER' &&
    phase !== 'ROUND_REVEAL' &&
    !!myTurn &&
    !!myTurn.cluesSubmitted &&
    myTurn.decryptSuccess === undefined &&
    myTurn.decryptGuess === undefined &&
    myTurn.encryptorId !== myId &&
    (roundNumber === 1 || oppTurn?.interceptSuccess !== undefined);

  const canDecryptSequential =
    !parallelTurns &&
    (phase === 'DECRYPTING' || phase === 'INTERCEPTING') &&
    activeTeamTurn === myTeam &&
    currentTurn?.encryptorId !== myId &&
    currentTurn?.decryptGuess === undefined;

  const canInterceptSequential =
    !parallelTurns &&
    roundNumber > 1 &&
    (phase === 'DECRYPTING' || phase === 'INTERCEPTING') &&
    activeTeamTurn !== myTeam &&
    currentTurn?.interceptGuess === undefined;

  const activeGuessTurn: RoundTurn | null = canInterceptParallel
    ? oppTurn
    : canDecryptParallel
    ? myTurn
    : canInterceptSequential || canDecryptSequential
    ? currentTurn
    : null;

  const activeGuessIsIntercept = canInterceptParallel || canInterceptSequential;
  const activeGuessTeam: TeamId = activeGuessTurn?.team || activeTeamTurn;
  const activeGuessVoterTeam: TeamId = activeGuessIsIntercept
    ? activeGuessTeam === 'white'
      ? 'black'
      : 'white'
    : activeGuessTeam;

  const eligibleVoters = activeGuessTurn
    ? getEligibleVoters(
        players,
        activeGuessVoterTeam,
        activeGuessIsIntercept ? 'intercept' : 'decrypt',
        activeGuessTurn.encryptorId
      )
    : [];

  const currentVotes = activeGuessTurn
    ? activeGuessIsIntercept
      ? activeGuessTurn.interceptVotes || {}
      : activeGuessTurn.decryptVotes || {}
    : {};
  const isTied = activeGuessTurn
    ? activeGuessIsIntercept
      ? !!activeGuessTurn.interceptTie
      : !!activeGuessTurn.decryptTie
    : false;
  const tiedVotes = activeGuessTurn
    ? activeGuessIsIntercept
      ? activeGuessTurn.interceptTiedVotes
      : activeGuessTurn.decryptTiedVotes
    : undefined;
  const myVoteLocked = !!(myId && currentVotes[myId] !== undefined);
  const isVotingMode = cipherState.consensusMode === 'voting';
  const activeChatKind: CipherChatKind = activeGuessIsIntercept ? 'intercept' : 'decrypt';
  const designatedGuesserId = activeGuessTurn
    ? getActiveDesignatedGuesserId(players, activeGuessVoterTeam, activeChatKind, activeGuessTurn)
    : '';
  const designatedGuesserPlayer = players.find((p) => p.id === designatedGuesserId);
  const amDesignatedGuesser = isVotingMode || !designatedGuesserId || designatedGuesserId === myId;
  const canAccessActiveChat = !!(
    activeGuessTurn &&
    canPlayerAccessThread(cipherState, localPlayer, myTeam, activeChatKind)
  );
  const activeChatKey = makeChatThreadKey(roundNumber, myTeam, activeChatKind);
  const activeChatList = cipherChatMessages[activeChatKey] || [];
  const isAskingBots = !!cipherChatAsking[activeChatKey];
  const hasEligibleChatBots = players.some((p) => {
    if (!p.isBot || p.team !== myTeam) return false;
    if (activeChatKind === 'decrypt' && myTurn?.encryptorId === p.id) return false;
    return true;
  });

  const handleChatSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !canAccessActiveChat) return;
    sendCipherChat(myTeam, activeChatKind, chatInput.trim());
    setChatInput('');
  };

  const encryptTurn: RoundTurn | null = parallelTurns ? myTurn : currentTurn;
  const unusedSlot = encryptTurn ? getUnusedSlot(encryptTurn.secretCode) : 4;
  const unusedWord = myTeamState.keywords[unusedSlot] || `Word #${unusedSlot}`;

  const handleCluesSubmit = (e: React.FormEvent, targetTeam: TeamId) => {
    e.preventDefault();
    if (clueInputs.some(c => !c.trim())) return;
    audio.playClueTransmit();
    dispatchCipherAction({
      type: 'SUBMIT_CLUES',
      team: targetTeam,
      clues: [clueInputs[0].trim(), clueInputs[1].trim(), clueInputs[2].trim()]
    });
    setClueInputs(['', '', '']);
  };

  const handleGuessSubmit = (isIntercept: boolean, targetTeam: TeamId) => {
    audio.playLockIn();
    if (isIntercept) {
      dispatchCipherAction({
        type: 'SUBMIT_INTERCEPT_GUESS',
        team: targetTeam,
        guess: guessDigits
      });
    } else {
      dispatchCipherAction({
        type: 'SUBMIT_DECRYPT_GUESS',
        team: targetTeam,
        guess: guessDigits
      });
    }
  };

  const handleChaosClues = async (targetTeam: TeamId) => {
    const turn = parallelTurns ? parallelTurns[targetTeam] : currentTurn;
    if (!turn) return;
    const teamState = targetTeam === 'white' ? whiteTeam : blackTeam;
    const result = await botService.generateCipherClues(
      'chaos',
      turn.secretCode,
      teamState.keywords
    );
    audio.playClueTransmit();
    dispatchCipherAction({
      type: 'SUBMIT_CLUES',
      team: targetTeam,
      clues: result.clues
    });
  };

  const handleChaosGuess = async (isIntercept: boolean, targetTeam: TeamId) => {
    const turn = parallelTurns ? parallelTurns[targetTeam] : currentTurn;
    if (!turn) return;
    const teamState = targetTeam === 'white' ? whiteTeam : blackTeam;
    const result = isIntercept
      ? await botService.generateCipherInterceptGuess('chaos', turn.clues, {})
      : await botService.generateCipherDecryptGuess('chaos', turn.clues, teamState.keywords);
    setGuessDigits(result.guess);
    audio.playLockIn();
    if (isIntercept) {
      dispatchCipherAction({ type: 'SUBMIT_INTERCEPT_GUESS', team: targetTeam, guess: result.guess });
    } else {
      dispatchCipherAction({ type: 'SUBMIT_DECRYPT_GUESS', team: targetTeam, guess: result.guess });
    }
  };

  const handleChaosFillWaiting = async () => {
    const turnsToCheck: RoundTurn[] = parallelTurns
      ? [parallelTurns.white, parallelTurns.black]
      : currentTurn
      ? [currentTurn]
      : [];

    for (const t of turnsToCheck) {
      const tState = t.team === 'white' ? whiteTeam : blackTeam;
      if (!t.cluesSubmitted && t.clues.some(c => !c || !c.trim())) {
        const r = await botService.generateCipherClues('chaos', t.secretCode, tState.keywords);
        dispatchCipherAction({ type: 'SUBMIT_CLUES', team: t.team, clues: r.clues });
        continue;
      }
      if (roundNumber > 1 && t.interceptSuccess === undefined && t.interceptGuess === undefined) {
        const r = await botService.generateCipherInterceptGuess('chaos', t.clues, {});
        dispatchCipherAction({ type: 'SUBMIT_INTERCEPT_GUESS', team: t.team, guess: r.guess });
      }
      if (t.decryptSuccess === undefined && t.decryptGuess === undefined) {
        const r = await botService.generateCipherDecryptGuess('chaos', t.clues, tState.keywords);
        dispatchCipherAction({ type: 'SUBMIT_DECRYPT_GUESS', team: t.team, guess: r.guess });
      }
    }
  };

  const handleUpdateNote = (team: TeamId, slot: number, note: string) => {
    dispatchCipherAction({
      type: 'UPDATE_OPPONENT_NOTE',
      team,
      slot,
      note
    });
  };

  const revealTurns: RoundTurn[] =
    lastRevealTurns && lastRevealTurns.length > 0
      ? lastRevealTurns
      : currentTurn
      ? [currentTurn]
      : [];

  return (
    <div className="flex flex-col items-center w-full max-w-6xl mx-auto px-4 py-5 md:py-7 gap-6">
      {/* Dossier Status Header */}
      <div className="c-card w-full px-4 py-3 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="font-display text-3xl md:text-4xl font-extrabold leading-none tracking-wider">
            CIPHER
          </h1>
          <span className="stamp-round text-[11px] px-2.5 py-0.5">
            ROUND {String(roundNumber).padStart(2, '0')}
          </span>
          <span className="font-mono text-xs uppercase tracking-wider opacity-75">
            {parallelTurns ? (
              <strong>Simultaneous Round</strong>
            ) : (
              <>
                <strong>{activeTeamTurn}</strong> team transmitting &bull; Encryptor:{' '}
                <strong>{activeEncryptorPlayer?.name || 'Assigned'}</strong>
              </>
            )}
          </span>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="stamp-badge text-[10px] px-2 py-1 border-[1.5px] border-current">
            YOUR TEAM: {myTeam}
          </span>
          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              className="font-mono text-[10px] font-bold uppercase tracking-wider px-2.5 py-1.5 rounded border-2 border-current inline-flex items-center gap-1.5 hover:opacity-80 transition"
              title="Toggle Cipher dossier theme"
            >
              {cipherTheme === 'manila' ? (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  <span>Dark Desk</span>
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  <span>Manila</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Mobile Folder-Tab Switcher */}
      <nav
        className="w-full grid gap-1.5 lg:hidden"
        style={{
          gridTemplateColumns: `repeat(${history && history.length > 0 ? 4 : 3}, minmax(0, 1fr))`
        }}
        aria-label="Cipher sections"
      >
        {(
          [
            { id: 'turn', label: 'Turn' },
            { id: 'white', label: myTeam === 'white' ? 'White*' : 'White' },
            { id: 'black', label: myTeam === 'black' ? 'Black*' : 'Black' },
            ...(history && history.length > 0
              ? [{ id: 'log', label: `Log (${history.length})` }]
              : [])
          ] as { id: 'turn' | 'white' | 'black' | 'log'; label: string }[]
        ).map((tab) => {
          const active = mobileTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMobileTab(tab.id)}
              className={`py-2 px-2 rounded border-2 font-mono text-[11px] font-bold uppercase tracking-wider transition ${
                active
                  ? 'bg-[#1f2022] text-[#faf6ec] border-[#1f2022] shadow-[2px_2px_0_#c83e2b]'
                  : 'c-card opacity-75 shadow-none'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Side-by-Side Team Dossier Folders */}
      <div
        className={`w-full flex-col lg:flex-row gap-5 ${
          mobileTab === 'white' || mobileTab === 'black' ? 'flex' : 'hidden lg:flex'
        }`}
      >
        <div className={`flex-1 min-w-0 ${mobileTab === 'white' ? 'block' : 'hidden lg:block'}`}>
          <CipherBoard
            team="white"
            teamName="White Team"
            isMyTeam={myTeam === 'white'}
            state={whiteTeam}
            onUpdateNote={(slot, note) => handleUpdateNote('white', slot, note)}
          />
        </div>
        <div className={`flex-1 min-w-0 ${mobileTab === 'black' ? 'block' : 'hidden lg:block'}`}>
          <CipherBoard
            team="black"
            teamName="Black Team"
            isMyTeam={myTeam === 'black'}
            state={blackTeam}
            onUpdateNote={(slot, note) => handleUpdateNote('black', slot, note)}
          />
        </div>
      </div>

      {/* Game Over Banner */}
      {phase === 'GAME_OVER' && (
        <div className="c-card w-full max-w-lg p-6 text-center animate-fade-in">
          <div className="w-14 h-14 mx-auto mb-3 rounded-full bg-[#d9a441] border-2 border-[#1f2022] shadow-[2px_2px_0_#1f2022] flex items-center justify-center">
            <Trophy className="w-7 h-7 text-[#1f2022]" strokeWidth={2.4} />
          </div>
          <h2 className="font-display text-4xl font-extrabold uppercase tracking-wider">
            {winner === 'tie' ? 'Deadlock — Tie!' : `${winner} Team Wins`}
          </h2>
          <p className="font-mono text-xs opacity-75 mt-1">{winReason}</p>
          {canControlLobby && (
            <button
              type="button"
              onClick={() => dispatchCipherAction({ type: 'RESET_CIPHER' })}
              className="btn-stamp mt-5 px-6 py-2.5 bg-[#d9a441] text-[#1f2022] text-lg inline-flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Play Again</span>
            </button>
          )}

          {/* Post-Game Declassified Team Chat Archive (GAME_OVER only!) */}
          {Object.keys(cipherChatMessages).length > 0 && (
            <details className="mt-6 text-left border-t border-dashed border-current/25 pt-4">
              <summary className="cursor-pointer font-mono text-xs font-bold uppercase tracking-wider opacity-80 inline-flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Declassified Team Chats</span>
              </summary>
              <div className="mt-3 flex flex-col gap-3 max-h-72 overflow-y-auto pr-1">
                {Object.entries(cipherChatMessages).map(([threadKey, msgs]) => (
                  <div key={threadKey} className="c-slot p-2.5 font-mono text-[11px]">
                    <div className="font-bold uppercase opacity-65 mb-1">{threadKey.replace(/:/g, ' · ')}</div>
                    <div className="flex flex-col gap-1">
                      {msgs.map((m) => (
                        <div key={m.id} className="leading-snug">
                          <strong>{m.senderName}:</strong> {m.text}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
      )}

      {/* Active Phase Interaction Folder */}
      {phase !== 'GAME_OVER' && (
        <div className={`w-full max-w-3xl flex-col ${mobileTab === 'turn' ? 'flex' : 'hidden lg:flex'}`}>
          <div className="c-tab self-start px-3.5 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider -mb-[2px] relative z-10">
            {shouldShowEncryptForm && 'TRANSMIT CLUES // SECRET CODE ASSIGNMENT'}
            {!shouldShowEncryptForm && phase === 'ROUND_REVEAL' && 'DECLASSIFIED // ROUND OUTCOME'}
            {!shouldShowEncryptForm && phase !== 'ROUND_REVEAL' && activeGuessTurn && (
              activeGuessIsIntercept
                ? `INTERCEPT // ${oppTeam.toUpperCase()} TRANSMISSION`
                : `DECRYPT // ${myTeam.toUpperCase()} TRANSMISSION`
            )}
            {!shouldShowEncryptForm && phase !== 'ROUND_REVEAL' && !activeGuessTurn && 'STANDBY // AWAITING TRANSMISSIONS'}
          </div>

          <div className="c-card rounded-tl-none p-5 md:p-6 flex flex-col gap-5">
            {/* 1. Encryptor Clue Entry Form (shows 3 target words + 4th NON-target word!) */}
            {shouldShowEncryptForm && encryptTurn && (
              <form
                onSubmit={(e) => handleCluesSubmit(e, encryptTurn.team)}
                className="flex flex-col gap-4"
              >
                <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-dashed border-current/25">
                  <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider">
                    <Lock className="w-4 h-4 text-[#c83e2b]" />
                    <span>Your Secret Code:</span>
                    <strong className="text-base tracking-widest px-2 py-0.5 rounded bg-[#1f2022] text-[#faf6ec]">
                      {encryptTurn.secretCode.join(' - ')}
                    </strong>
                  </div>
                  <span className="font-mono text-[10px] uppercase opacity-65">
                    1–2 word clue per target keyword, in exact order
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {encryptTurn.secretCode.map((digit, idx) => {
                    const targetWord =
                      myTeamState.keywords[digit as 1 | 2 | 3 | 4] || `Word #${digit}`;
                    return (
                      <div key={idx} className="c-slot p-3 flex flex-col gap-2">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-mono text-2xl font-bold leading-none">
                            [{digit}]
                          </span>
                          <span className="font-display text-xl font-extrabold uppercase tracking-wide text-[#c83e2b] truncate">
                            {targetWord}
                          </span>
                        </div>
                        <label className="font-mono text-[10px] uppercase tracking-wider opacity-65">
                          Clue {idx + 1}
                        </label>
                        <input
                          type="text"
                          placeholder={`Clue for "${targetWord}"`}
                          value={clueInputs[idx]}
                          onChange={(e) => {
                            const copy: [string, string, string] = [...clueInputs];
                            copy[idx] = e.target.value;
                            setClueInputs(copy);
                          }}
                          className="input-print w-full px-3 py-2 font-mono text-sm font-semibold"
                          required
                        />
                      </div>
                    );
                  })}
                </div>

                {/* 4th NON-Target Keyword Callout */}
                <div className="c-slot px-3.5 py-2.5 flex items-center justify-between gap-3 flex-wrap border-dashed opacity-90">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest opacity-70">
                    Non-Target Word (Do Not Clue):
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold opacity-65">[{unusedSlot}]</span>
                    <span className="font-display text-lg font-extrabold uppercase tracking-wide opacity-80">
                      {unusedWord}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap md:self-end">
                  <button
                    type="button"
                    onClick={() => handleChaosClues(encryptTurn.team)}
                    className="btn-stamp px-4 py-3 bg-[#fceae7] text-[#8d2416] text-sm inline-flex items-center justify-center gap-1.5"
                    title="Transmit 3 random chaos clues"
                  >
                    <Dices className="w-4 h-4" />
                    <span>Answer for me</span>
                  </button>
                  <button
                    type="submit"
                    className="btn-stamp flex-1 md:flex-none px-8 py-3 bg-[#c83e2b] text-[#faf6ec] text-xl inline-flex items-center justify-center gap-2"
                  >
                    <Radio className="w-5 h-5" />
                    <span>Transmit 3 Clues</span>
                  </button>
                </div>
              </form>
            )}

            {/* 2. Intercept or Decrypt Entry Panel */}
            {!shouldShowEncryptForm && phase !== 'ROUND_REVEAL' && activeGuessTurn && (
              <div className="flex flex-col items-center gap-5">
                {/* Transmitted Clue Slips */}
                <div className="w-full text-center">
                  <span className="font-mono text-[10px] uppercase tracking-widest opacity-70 block mb-2.5">
                    Transmitted Clues for <strong>{activeGuessTurn.team}</strong> Team
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl mx-auto">
                    {activeGuessTurn.clues.map((c, i) => (
                      <div key={i} className="c-clue-slip px-3 py-2.5 text-center">
                        <span className="font-mono text-[9px] uppercase tracking-widest opacity-55 block">
                          Signal 0{i + 1}
                        </span>
                        <span className="font-mono text-base font-bold uppercase">
                          &ldquo;{c}&rdquo;
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Tie / Disagreement Warning Banner */}
                {isTied && (
                  <div className="w-full max-w-lg c-slot border-[#c83e2b] bg-[#fceae7] text-[#8d2416] p-3.5 text-center font-mono text-xs flex flex-col gap-1.5">
                    <div className="flex items-center justify-center gap-1.5 font-bold uppercase">
                      <AlertTriangle className="w-4 h-4" />
                      <span>Team Disagreement — Votes Tied!</span>
                    </div>
                    <p className="opacity-85">
                      Discuss and re-submit your guess to break the tie.
                    </p>
                    {tiedVotes && (
                      <div className="flex flex-wrap justify-center gap-1.5 mt-1">
                        {Object.entries(tiedVotes).map(([pid, code]) => {
                          const p = players.find(pl => pl.id === pid);
                          return (
                            <span
                              key={pid}
                              className="px-2 py-0.5 rounded bg-white/80 border border-[#c83e2b]/40 font-bold text-[10px]"
                            >
                              {p?.name || 'Player'}: [{code.join('-')}]
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {!myVoteLocked ? (
                  <div className="w-full max-w-xl flex flex-col items-center gap-4 pt-3 border-t border-dashed border-current/25">
                    <h4 className="font-display text-2xl font-extrabold uppercase tracking-wide flex items-center gap-2">
                      {activeGuessIsIntercept ? (
                        <>
                          <Zap className="w-5 h-5 text-[#c83e2b]" />
                          <span>Intercept {activeGuessTurn.team.toUpperCase()} Code</span>
                        </>
                      ) : (
                        <>
                          <Unlock className="w-5 h-5 text-[#2b5b6c]" />
                          <span>Decrypt Your Team&rsquo;s Code</span>
                        </>
                      )}
                    </h4>

                    <div className={`w-full grid gap-3 ${activeGuessIsIntercept ? 'grid-cols-3 max-w-xs' : 'grid-cols-1 sm:grid-cols-3'}`}>
                      {[0, 1, 2].map((idx) => (
                        <div key={idx} className="flex flex-col items-center gap-1">
                          <span className="font-mono text-[9px] uppercase opacity-60">
                            Clue 0{idx + 1}: &ldquo;{activeGuessTurn.clues[idx]}&rdquo;
                          </span>
                          <select
                            value={guessDigits[idx]}
                            onChange={(e) => {
                              const copy: [number, number, number] = [...guessDigits];
                              copy[idx] = parseInt(e.target.value, 10);
                              setGuessDigits(copy);
                            }}
                            className={`input-print h-12 font-mono font-bold cursor-pointer ${
                              activeGuessIsIntercept
                                ? 'w-16 text-center text-xl'
                                : 'w-full px-2.5 text-sm'
                            }`}
                          >
                            {([1, 2, 3, 4] as const).map((num) => (
                              <option key={num} value={num}>
                                {activeGuessIsIntercept
                                  ? num
                                  : `${num} — ${myTeamState.keywords[num] || `Word #${num}`}`}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>

                    {isVotingMode && eligibleVoters.length > 1 && (
                      <span className="font-mono text-[10px] uppercase tracking-wider opacity-65">
                        Majority vote: {Object.keys(currentVotes).length} / {eligibleVoters.length} votes logged
                      </span>
                    )}
                    {!isVotingMode && designatedGuesserPlayer && (
                      <span className="font-mono text-[10px] uppercase tracking-wider opacity-75">
                        Designated guesser: <strong>{designatedGuesserPlayer.name}</strong>
                      </span>
                    )}

                    {amDesignatedGuesser ? (
                      <div className="w-full max-w-md flex flex-col gap-2">
                        <button
                          type="button"
                          onClick={() => handleGuessSubmit(activeGuessIsIntercept, activeGuessTurn.team)}
                          className={`btn-stamp w-full py-3 text-lg inline-flex items-center justify-center gap-2 ${
                            activeGuessIsIntercept
                              ? 'bg-[#d9a441] text-[#1f2022]'
                              : 'bg-[#2b5b6c] text-[#faf6ec]'
                          }`}
                        >
                          {activeGuessIsIntercept ? <Zap className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                          <span>
                            Lock In {activeGuessIsIntercept ? 'Intercept' : 'Decrypt'} [{guessDigits.join(' - ')}]
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleChaosGuess(activeGuessIsIntercept, activeGuessTurn.team)}
                          className="btn-stamp w-full py-2 bg-[#fceae7] text-[#8d2416] text-sm inline-flex items-center justify-center gap-1.5"
                          title="Submit a random 3-digit guess for me"
                        >
                          <Dices className="w-4 h-4" />
                          <span>Answer for me</span>
                        </button>
                      </div>
                    ) : (
                      <div className="c-slot w-full max-w-md px-3.5 py-2.5 text-center font-mono text-xs opacity-85">
                        Use the team chat below to advise{' '}
                        <strong>{designatedGuesserPlayer?.name || 'your guesser'}</strong>!
                      </div>
                    )}

                    {/* Private Same-Team Chat Thread */}
                    {canAccessActiveChat && (
                      <div className="w-full max-w-xl c-slot p-3 flex flex-col gap-2.5 text-left mt-1">
                        <div className="flex items-center justify-between gap-2 flex-wrap border-b border-dashed border-current/20 pb-2">
                          <span className="font-mono text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 opacity-80">
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>
                              Secret Team Chat // {activeChatKind === 'intercept' ? 'Intercept' : 'Decrypt'}
                            </span>
                          </span>
                          {hasEligibleChatBots && (
                            <button
                              type="button"
                              disabled={isAskingBots}
                              onClick={() => askCipherBots(myTeam, activeChatKind)}
                              className="btn-stamp px-2.5 py-1 bg-[#ede5d4] text-[#1f2022] text-[10px] inline-flex items-center gap-1 disabled:opacity-50"
                            >
                              <Bot className="w-3.5 h-3.5" />
                              <span>{isAskingBots ? 'Asking...' : 'Ask Bots'}</span>
                            </button>
                          )}
                        </div>

                        <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto pr-1 font-mono text-xs">
                          {activeChatList.length === 0 ? (
                            <span className="text-[11px] opacity-55 italic">
                              No messages yet. Discuss privately with your team{hasEligibleChatBots ? ' or tap Ask Bots' : ''}.
                            </span>
                          ) : (
                            activeChatList.map((m) => (
                              <div key={m.id} className="leading-snug flex flex-col gap-1 bg-white/40 dark:bg-black/20 rounded px-2 py-1.5">
                                <div>
                                  <strong className={m.isBot ? 'text-[#2b5b6c]' : ''}>
                                    {m.isBot ? '🤖 ' : ''}{m.senderName}:
                                  </strong>{' '}
                                  <span>{m.text}</span>
                                </div>
                                {m.suggestedGuess && amDesignatedGuesser && (
                                  <button
                                    type="button"
                                    onClick={() => setGuessDigits(m.suggestedGuess!)}
                                    className="self-start stamp-badge text-[9px] px-2 py-0.5 bg-[#d9a441] text-[#1f2022] border border-[#1f2022] hover:opacity-85 transition"
                                  >
                                    Use [{m.suggestedGuess.join(' - ')}]
                                  </button>
                                )}
                              </div>
                            ))
                          )}
                        </div>

                        <form onSubmit={handleChatSend} className="flex items-center gap-2">
                          <input
                            type="text"
                            maxLength={200}
                            value={chatInput}
                            onChange={(e) => setChatInput(e.target.value)}
                            placeholder="Message your team secretly..."
                            className="input-print flex-1 px-2.5 py-1.5 font-mono text-xs"
                          />
                          <button
                            type="submit"
                            disabled={!chatInput.trim()}
                            className="btn-stamp px-3 py-1.5 bg-[#1f2022] text-[#faf6ec] text-xs inline-flex items-center gap-1 disabled:opacity-40"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Send</span>
                          </button>
                        </form>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="c-slot w-full max-w-md p-4 text-center font-mono text-xs flex flex-col items-center gap-2.5">
                    <span>
                      <strong>Your vote is logged</strong> ({Object.keys(currentVotes).length} /{' '}
                      {Math.max(1, eligibleVoters.length)}). Waiting for teammates...
                    </span>
                    {canControlLobby && (
                      <button
                        type="button"
                        onClick={handleChaosFillWaiting}
                        className="btn-stamp px-3 py-1.5 bg-[#fceae7] text-[#8d2416] text-[11px] inline-flex items-center gap-1.5"
                      >
                        <Dices className="w-3.5 h-3.5" />
                        <span>Chaos-fill waiting</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Parallel note if our own encryptor is still composing clues while we intercept */}
                {canInterceptParallel && myTurn && !myTurn.cluesSubmitted && (
                  <span className="font-mono text-[10px] uppercase opacity-60">
                    Your team&rsquo;s encryptor is composing clues in parallel.
                  </span>
                )}
              </div>
            )}

            {/* 3. Waiting / Standby State */}
            {!shouldShowEncryptForm && phase !== 'ROUND_REVEAL' && !activeGuessTurn && (
              <div className="text-center py-8 flex flex-col items-center">
                <div className="w-12 h-12 rounded-full border-2 border-current flex items-center justify-center mb-3 animate-pulse">
                  <Clock className="w-6 h-6" />
                </div>
                <h3 className="font-display text-3xl font-extrabold uppercase tracking-wide mb-1">
                  {parallelTurns && oppTurn && !oppTurn.cluesSubmitted
                    ? `Waiting for ${oppTeam.toUpperCase()} clues`
                    : parallelTurns && myTurn && !myTurn.cluesSubmitted
                    ? `${activeEncryptorPlayer?.name || 'Your encryptor'} is composing clues`
                    : !parallelTurns && phase === 'ENCRYPTING'
                    ? `${activeEncryptorPlayer?.name || 'Encryptor'} is composing clues`
                    : 'Waiting for other players...'}
                </h3>
                <p className="font-mono text-xs opacity-70 max-w-md">
                  {roundNumber === 1 && !parallelTurns && phase === 'DECRYPTING' && activeTeamTurn !== myTeam
                    ? `Round 1: No interceptions yet — waiting for ${activeTeamTurn.toUpperCase()} team to decrypt.`
                    : 'Review past clue slips above and prepare your next deduction.'}
                </p>
                {parallelTurns && (
                  <div className="w-full max-w-lg grid grid-cols-1 sm:grid-cols-2 gap-2.5 my-3 text-left font-mono text-[11px]">
                    {(['white', 'black'] as const).map((t) => {
                      const turn = parallelTurns[t];
                      const oppT: TeamId = t === 'white' ? 'black' : 'white';
                      const enc = players.find(p => p.id === turn.encryptorId);
                      const decVoters = getEligibleVoters(players, t, 'decrypt', turn.encryptorId);
                      let statusText = '';
                      if (!turn.cluesSubmitted) {
                        statusText = `${enc?.name || 'Encryptor'} composing clues`;
                      } else if (roundNumber > 1 && parallelTurns[oppT].interceptSuccess === undefined) {
                        statusText = 'Intercepting opponent first';
                      } else if (turn.decryptSuccess === undefined) {
                        statusText = `Decrypting (${decVoters.map(v => v.name).join(', ') || 'team'})`;
                      } else {
                        statusText = 'Done';
                      }
                      return (
                        <div key={t} className="c-slot px-3 py-2 flex flex-col gap-0.5">
                          <span className="font-bold uppercase opacity-75">{t} Team</span>
                          <span className="opacity-90">{statusText}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
                {canControlLobby && (
                  <button
                    type="button"
                    onClick={handleChaosFillWaiting}
                    className="btn-stamp mt-4 px-4 py-2 bg-[#fceae7] text-[#8d2416] text-xs inline-flex items-center gap-1.5"
                  >
                    <Dices className="w-3.5 h-3.5" />
                    <span>Chaos-fill waiting</span>
                  </button>
                )}
              </div>
            )}

            {/* 4. Round Reveal */}
            {phase === 'ROUND_REVEAL' && (
              <div className="flex flex-col items-center gap-4 animate-fade-in">
                <div className={`w-full grid gap-4 ${revealTurns.length > 1 ? 'grid-cols-1 md:grid-cols-2' : 'max-w-lg mx-auto'}`}>
                  {revealTurns.map((turn, idx) => (
                    <div key={`${turn.team}-${idx}`} className="c-slot p-4 flex flex-col gap-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-xl font-extrabold uppercase">
                          {turn.team} Team
                        </span>
                        <span className="font-mono text-xl font-bold tracking-[0.15em] px-2.5 py-0.5 rounded bg-[#1f2022] text-[#faf6ec]">
                          {turn.secretCode.join('-')}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {turn.clues.map((c, cIdx) => (
                          <span
                            key={cIdx}
                            className="c-clue-slip px-2 py-0.5 font-mono text-[10px] font-bold uppercase"
                            style={{ transform: 'none' }}
                          >
                            #{turn.secretCode[cIdx]}: {c}
                          </span>
                        ))}
                      </div>

                      {roundNumber > 1 && (
                        <div className="flex items-center justify-between text-xs font-mono">
                          <span>Intercept</span>
                          {turn.interceptSuccess ? (
                            <span className="stamp-badge text-[10px] bg-[#c83e2b] text-white px-2 py-0.5 inline-flex items-center gap-1">
                              <Zap className="w-3 h-3" /> INTERCEPTED (+1)
                            </span>
                          ) : (
                            <span className="stamp-badge text-[10px] bg-[#ede5d4] text-[#1f2022] border border-[#1f2022] px-2 py-0.5 inline-flex items-center gap-1">
                              <ShieldCheck className="w-3 h-3" /> MISSED
                            </span>
                          )}
                        </div>
                      )}

                      <div className="flex items-center justify-between text-xs font-mono">
                        <span>Decrypt</span>
                        {turn.decryptSuccess ? (
                          <span className="stamp-badge text-[10px] bg-[#2b5b6c] text-white px-2 py-0.5 inline-flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3" /> DECRYPTED
                          </span>
                        ) : (
                          <span className="stamp-badge text-[10px] bg-[#d9a441] text-[#1f2022] border border-[#1f2022] px-2 py-0.5 inline-flex items-center gap-1">
                            <ShieldOff className="w-3 h-3" /> MISCOMM (+1)
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {canControlLobby && (
                  <button
                    type="button"
                    onClick={() => dispatchCipherAction({ type: 'NEXT_CIPHER_ROUND' })}
                    className="btn-stamp w-full max-w-lg py-3 bg-[#d9a441] text-[#1f2022] text-xl inline-flex items-center justify-center gap-2"
                  >
                    <span>Next Round</span>
                    <ArrowRight className="w-5 h-5" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Transmission Log / Intercept Archive */}
      {history && history.length > 0 && (
        <div className={`w-full flex-col ${mobileTab === 'log' ? 'flex' : 'hidden lg:flex'}`}>
          <div className="c-tab self-start px-3.5 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider -mb-[2px] relative z-10 flex items-center gap-2">
            <span>TRANSMISSION LOG // INTERCEPT ARCHIVE</span>
            <span className="opacity-60">({history.length})</span>
          </div>

          <div className="c-card rounded-tl-none overflow-x-auto">
            <table className="w-full border-collapse font-mono text-xs min-w-[680px]">
              <thead>
                <tr className="border-b-2 border-current/25 text-[10px] uppercase tracking-widest opacity-65">
                  <th className="py-2.5 px-3 text-left">Turn</th>
                  <th className="py-2.5 px-3 text-left">Team</th>
                  <th className="py-2.5 px-3 text-left">Code</th>
                  <th className="py-2.5 px-3 text-left">Clues</th>
                  <th className="py-2.5 px-3 text-left">Decrypt</th>
                  <th className="py-2.5 px-3 text-left">Intercept</th>
                </tr>
              </thead>
              <tbody>
                {history.map((turn, idx) => {
                  const turnEncryptor = players.find(p => p.id === turn.encryptorId);
                  const turnNumber = history.length - idx;
                  return (
                    <tr
                      key={idx}
                      className="border-b border-dashed border-current/20 last:border-b-0"
                    >
                      <td className="py-2.5 px-3 font-bold opacity-70">
                        #{String(turnNumber).padStart(2, '0')}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-bold uppercase">{turn.team}</span>
                        <span className="block text-[10px] opacity-60">
                          {turnEncryptor?.name || 'Assigned'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-bold tracking-wider">
                        {turn.secretCode.join('-')}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex flex-wrap gap-1.5">
                          {turn.clues.map((clue, cIdx) => (
                            <span
                              key={cIdx}
                              className="c-clue-slip px-1.5 py-0.5 text-[10px] font-semibold uppercase"
                              style={{ transform: 'none' }}
                            >
                              #{turn.secretCode[cIdx]}: {clue}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <span className="opacity-75">
                            {turn.decryptGuess ? turn.decryptGuess.join('-') : '—'}
                          </span>
                          <span
                            className={`stamp-badge text-[9px] px-1.5 py-0.5 ${
                              turn.decryptSuccess
                                ? 'bg-[#2b5b6c] text-white'
                                : 'bg-[#d9a441] text-[#1f2022] border border-[#1f2022]'
                            }`}
                          >
                            {turn.decryptSuccess ? 'DECRYPTED' : 'MISCOMM'}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <span className="opacity-75">
                            {turn.interceptGuess ? turn.interceptGuess.join('-') : '—'}
                          </span>
                          {turn.interceptSuccess ? (
                            <span className="stamp-badge text-[9px] px-1.5 py-0.5 bg-[#c83e2b] text-white">
                              INTERCEPTED
                            </span>
                          ) : (
                            <span className="stamp-badge text-[9px] px-1.5 py-0.5 opacity-60 border border-current/40">
                              MISSED
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
