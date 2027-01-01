import React, { useEffect, useMemo, useState } from 'react';
import { Bug, Check, Copy, Download, ExternalLink, MessageSquarePlus, Trash2, X } from 'lucide-react';
import { useNetwork } from '../../network/NetworkContext';
import {
  buildFeedbackReport,
  downloadDebugLog,
  FeedbackSnapshot
} from '../../utils/debugLog';
import {
  clearLocalTraces,
  exportTracesJsonl,
  getTraceConsent,
  loadLocalTraces,
  setTraceConsent
} from '../../games/sketch/traceExport';

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({ isOpen, onClose }) => {
  const {
    roomSettings,
    spectrumState,
    cipherState,
    sketchState,
    isHost,
    canControlLobby,
    players,
    localPlayer,
    updateLocalPlayer
  } = useNetwork();

  const [kind, setKind] = useState<'bug' | 'feedback'>('bug');
  const [note, setNote] = useState('');
  const [includeLog, setIncludeLog] = useState(true);
  const [copied, setCopied] = useState(false);
  const [traceConsent, setTraceConsentState] = useState<boolean>(() => getTraceConsent());
  const [traceCount, setTraceCount] = useState<number>(() => loadLocalTraces().length);

  useEffect(() => {
    if (isOpen) {
      setTraceConsentState(getTraceConsent());
      setTraceCount(loadLocalTraces().length);
    }
  }, [isOpen]);

  const snapshot: FeedbackSnapshot = useMemo(() => {
    const activeGame = spectrumState
      ? { id: 'spectrum', phase: spectrumState.phase, round: spectrumState.roundNumber }
      : cipherState
      ? { id: 'cipher', phase: cipherState.phase, round: cipherState.roundNumber }
      : sketchState
      ? { id: 'sketch', phase: sketchState.phase, round: sketchState.roundNumber }
      : { id: roomSettings.gameId || 'lobby', phase: 'LOBBY', round: undefined };

    return {
      gameId: activeGame.id,
      phase: activeGame.phase,
      roundNumber: activeGame.round,
      isHost,
      canControlLobby,
      playerCount: players.length,
      players: players.map((p) => ({
        role: p.role,
        team: p.team,
        isBot: !!p.isBot,
        botType: p.botType,
        botModel: p.botModel,
        connected: p.connected
      }))
    };
  }, [roomSettings.gameId, spectrumState, cipherState, sketchState, isHost, canControlLobby, players]);

  const report = useMemo(
    () => buildFeedbackReport({ kind, note, includeLog, snapshot }),
    [kind, note, includeLog, snapshot]
  );

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(report.fullMarkdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in some contexts
    }
  };

  const handleOpenGitHub = async () => {
    try {
      await navigator.clipboard.writeText(report.fullMarkdown);
    } catch {
      // Continue opening URL even if clipboard fails
    }
    window.open(report.githubIssueUrl, '_blank', 'noopener,noreferrer');
  };

  const handleDownloadLog = () => {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    downloadDebugLog(`simkus-games-log-${stamp}.json`, report.fullJson);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1f2022]/65 flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-[#faf6ec] text-[#1f2022] border-2 border-[#1f2022] rounded-xl shadow-[6px_6px_0_#1f2022] overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#2d1f3c] text-[#faf6ec] border-b-2 border-[#1f2022] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {kind === 'bug' ? (
              <Bug className="w-5 h-5 text-[#e8b44c]" />
            ) : (
              <MessageSquarePlus className="w-5 h-5 text-[#e8b44c]" />
            )}
            <h2 className="font-display text-2xl font-extrabold uppercase tracking-wider leading-none">
              Feedback &amp; Bug Report
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-white/15 transition"
            aria-label="Close feedback modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 flex flex-col gap-4 overflow-y-auto">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setKind('bug')}
              className={`btn-stamp py-2 text-xs inline-flex items-center justify-center gap-1.5 ${
                kind === 'bug'
                  ? 'bg-[#c83e2b] text-[#faf6ec]'
                  : 'bg-[#ede5d4] text-[#1f2022]'
              }`}
            >
              <Bug className="w-3.5 h-3.5" />
              <span>Bug Report</span>
            </button>
            <button
              type="button"
              onClick={() => setKind('feedback')}
              className={`btn-stamp py-2 text-xs inline-flex items-center justify-center gap-1.5 ${
                kind === 'feedback'
                  ? 'bg-[#2b5b6c] text-[#faf6ec]'
                  : 'bg-[#ede5d4] text-[#1f2022]'
              }`}
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>Idea / Feedback</span>
            </button>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider opacity-75">
              What happened / what would you like?
            </span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={4}
              maxLength={1500}
              placeholder={
                kind === 'bug'
                  ? 'Describe what you did and where it got stuck...'
                  : 'Share an idea, balance tweak, or UX note...'
              }
              className="input-print w-full p-3 font-mono text-xs resize-y"
            />
          </label>

          <label className="inline-flex items-center gap-2 font-mono text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={includeLog}
              onChange={(e) => setIncludeLog(e.target.checked)}
              className="w-4 h-4 accent-[#c83e2b] cursor-pointer"
            />
            <span>Include redacted debug log (no API keys included)</span>
          </label>

          <details className="border border-dashed border-[#1f2022]/35 rounded-lg p-2.5 bg-[#f3ede0]">
            <summary className="cursor-pointer font-mono text-[11px] font-bold uppercase tracking-wider opacity-75">
              Preview attached report
            </summary>
            <pre className="mt-2 font-mono text-[10px] whitespace-pre-wrap break-words max-h-40 overflow-y-auto opacity-85">
              {report.fullMarkdown}
            </pre>
          </details>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={handleOpenGitHub}
              className="btn-stamp w-full py-2.5 bg-[#d9a441] text-[#1f2022] text-sm inline-flex items-center justify-center gap-2"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Open GitHub Issue (copies full report)</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="btn-stamp py-2 bg-[#ede5d4] text-[#1f2022] text-xs inline-flex items-center justify-center gap-1.5"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied!' : 'Copy Report'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadLog}
                className="btn-stamp py-2 bg-[#ede5d4] text-[#1f2022] text-xs inline-flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Log (.json)</span>
              </button>
            </div>

            <p className="font-mono text-[10px] opacity-60 text-center mt-0.5">
              No GitHub account? Use Copy Report or Download Log and send it directly to the host.
            </p>
          </div>

          {/* Opt-In Anonymized Drawing Trace Collection (Procedrawal v1 JSONL) */}
          <div className="pt-3 border-t border-dashed border-[#1f2022]/30 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#2b5b6c]">
                Drawing Dataset (Opt-In)
              </span>
              <span className="font-mono text-[10px] opacity-70">
                {traceCount} saved trace{traceCount === 1 ? '' : 's'}
              </span>
            </div>
            <label className="inline-flex items-start gap-2 font-mono text-[11px] cursor-pointer">
              <input
                type="checkbox"
                checked={traceConsent}
                onChange={(e) => {
                  const next = e.target.checked;
                  setTraceConsentState(next);
                  setTraceConsent(next);
                  if (localPlayer) {
                    updateLocalPlayer({ traceConsent: next });
                  }
                }}
                className="w-4 h-4 mt-0.5 accent-[#2b5b6c] cursor-pointer shrink-0"
              />
              <span>
                Allow saving my anonymized Pass the Picture drawings &amp; guess outcomes locally (and on the room host) for offline `.jsonl` export. Zero names, IDs, or room codes stored.
              </span>
            </label>
            {traceCount > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void exportTracesJsonl(loadLocalTraces());
                  }}
                  className="btn-stamp flex-1 py-1.5 bg-[#e8f2ee] text-[#1f4d43] text-xs font-mono inline-flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Traces (.jsonl)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearLocalTraces();
                    setTraceCount(0);
                  }}
                  className="btn-stamp px-3 py-1.5 bg-[#fceae7] text-[#8d2416] text-xs font-mono inline-flex items-center gap-1"
                  title="Clear locally saved drawing traces"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
