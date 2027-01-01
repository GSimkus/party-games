import { APP_PROTOCOL, BRAND } from '../config/brand';

export type DebugLogLevel = 'info' | 'warn' | 'error';

export interface DebugLogEntry {
  ts: string;
  level: DebugLogLevel;
  scope: string;
  msg: string;
  data?: unknown;
}

export interface FeedbackSnapshot {
  gameId: string;
  phase?: string;
  roundNumber?: number;
  isHost: boolean;
  canControlLobby: boolean;
  playerCount: number;
  players: Array<{
    role: string;
    team?: string;
    isBot: boolean;
    botType?: string;
    botModel?: string;
    connected: boolean;
  }>;
}

const MAX_LOG_ENTRIES = 150;
const GITHUB_ISSUES_NEW_URL = 'https://github.com/GSimkus/party-games/issues/new';
const API_KEY_PATTERN = /AIza[0-9A-Za-z_-]{10,}/g;
const SENSITIVE_KEY_PATTERN = /apikey|api_key|secret|token|authorization|bearer/i;

const buffer: DebugLogEntry[] = [];
let globalHooksInstalled = false;

export function redactSensitive(value: unknown, depth = 0): unknown {
  if (depth > 5) return '[truncated]';
  if (typeof value === 'string') {
    return value.replace(API_KEY_PATTERN, '[REDACTED_API_KEY]');
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item, depth + 1));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSensitive(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

export function recordDebugLog(
  scope: string,
  msg: string,
  data?: unknown,
  level: DebugLogLevel = 'info'
): void {
  const entry: DebugLogEntry = {
    ts: new Date().toISOString(),
    level,
    scope,
    msg: String(redactSensitive(msg)),
    ...(data !== undefined ? { data: redactSensitive(data) } : {})
  };
  buffer.push(entry);
  if (buffer.length > MAX_LOG_ENTRIES) {
    buffer.splice(0, buffer.length - MAX_LOG_ENTRIES);
  }
}

export function getDebugLogs(): DebugLogEntry[] {
  return [...buffer];
}

export function clearDebugLogs(): void {
  buffer.length = 0;
}

export function installGlobalErrorHooks(): void {
  if (globalHooksInstalled || typeof window === 'undefined') return;
  globalHooksInstalled = true;

  window.addEventListener('error', (event) => {
    recordDebugLog(
      'window',
      event.message || 'Unhandled error',
      { filename: event.filename, lineno: event.lineno, colno: event.colno },
      'error'
    );
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason instanceof Error
      ? { name: event.reason.name, message: event.reason.message }
      : String(event.reason);
    recordDebugLog('promise', 'Unhandled rejection', reason, 'error');
  });
}

export function buildFeedbackReport(params: {
  kind: 'bug' | 'feedback';
  note: string;
  includeLog: boolean;
  snapshot: FeedbackSnapshot;
}): {
  title: string;
  fullMarkdown: string;
  fullJson: string;
  githubIssueUrl: string;
} {
  const cleanNote = String(redactSensitive(params.note.trim())) || '(no details entered)';
  const firstLine = cleanNote.split(/\r?\n/)[0].slice(0, 64);
  const prefix = params.kind === 'bug' ? '[Bug]' : '[Feedback]';
  const title = `${prefix} ${firstLine}`;
  const logs = params.includeLog ? getDebugLogs() : [];

  const envInfo = {
    app: `${BRAND.name} v${APP_PROTOCOL.version}`,
    url: typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '',
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
    timestamp: new Date().toISOString()
  };

  const payloadObj = {
    kind: params.kind,
    note: cleanNote,
    env: envInfo,
    snapshot: redactSensitive(params.snapshot),
    logs
  };
  const fullJson = JSON.stringify(payloadObj, null, 2);

  const summaryBlock = [
    `### ${params.kind === 'bug' ? 'Bug Report' : 'Feedback / Idea'}`,
    cleanNote,
    '',
    '### Context',
    `- **App:** ${envInfo.app}`,
    `- **Game / Phase:** ${params.snapshot.gameId}${params.snapshot.phase ? ` / ${params.snapshot.phase}` : ''}${params.snapshot.roundNumber ? ` (RD ${params.snapshot.roundNumber})` : ''}`,
    `- **Role:** ${params.snapshot.isHost ? 'Host' : params.snapshot.canControlLobby ? 'Lead Controller' : 'Player'} (${params.snapshot.playerCount} entries)`,
    `- **Lineup:** ${params.snapshot.players.map((p) => (p.isBot ? `bot:${p.botType || 'chaos'}${p.team ? `(${p.team})` : ''}` : `${p.role}${p.team ? `(${p.team})` : ''}`)).join(', ')}`
  ].join('\n');

  const logSnippet = params.includeLog
    ? [
        '',
        '### Debug Log (redacted)',
        '<details><summary>Last events</summary>',
        '',
        '```json',
        JSON.stringify(logs.slice(-40), null, 2),
        '```',
        '</details>'
      ].join('\n')
    : '';

  const fullMarkdown = `${summaryBlock}${logSnippet}`;

  // Keep URL body comfortably under browser/GitHub query limits
  const urlBody = params.includeLog
    ? `${summaryBlock}\n\n*(Full report & redacted log copied to clipboard — paste below or attach downloaded \`.json\`.)*`
    : summaryBlock;

  const githubIssueUrl =
    `${GITHUB_ISSUES_NEW_URL}?title=${encodeURIComponent(title)}` +
    `&labels=${encodeURIComponent(params.kind === 'bug' ? 'bug' : 'enhancement')}` +
    `&body=${encodeURIComponent(urlBody)}`;

  return { title, fullMarkdown, fullJson, githubIssueUrl };
}

export function downloadDebugLog(filename: string, jsonContent: string): void {
  if (typeof document === 'undefined') return;
  const blob = new Blob([jsonContent], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
