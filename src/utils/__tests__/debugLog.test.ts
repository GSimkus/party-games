import { describe, it, expect, beforeEach } from 'vitest';
import {
  buildFeedbackReport,
  clearDebugLogs,
  getDebugLogs,
  recordDebugLog,
  redactSensitive
} from '../debugLog';

describe('debugLog & feedback report helpers', () => {
  beforeEach(() => {
    clearDebugLogs();
  });

  it('redacts API keys and sensitive object fields recursively', () => {
    const cleaned = redactSensitive({
      msg: 'Failed call with key AIzaSyFAKEKEY1234567890',
      apiKey: 'should-vanish',
      nested: {
        authorization: 'Bearer xyz',
        safe: 'ok'
      }
    }) as Record<string, any>;

    expect(cleaned.msg).toContain('[REDACTED_API_KEY]');
    expect(cleaned.msg).not.toContain('AIzaSyFAKEKEY');
    expect(cleaned.apiKey).toBe('[REDACTED]');
    expect(cleaned.nested.authorization).toBe('[REDACTED]');
    expect(cleaned.nested.safe).toBe('ok');
  });

  it('caps the rolling ring buffer at 150 entries', () => {
    for (let i = 0; i < 180; i++) {
      recordDebugLog('test', `entry-${i}`);
    }
    const logs = getDebugLogs();
    expect(logs).toHaveLength(150);
    expect(logs[0].msg).toBe('entry-30');
    expect(logs[149].msg).toBe('entry-179');
  });

  it('builds redacted GitHub issue URL and JSON report without leaking secrets', () => {
    recordDebugLog('cipher', 'Bot failed with AIzaSySECRET9876543210', { token: 'abc' }, 'warn');
    const report = buildFeedbackReport({
      kind: 'bug',
      note: 'Cipher stalled on round 1',
      includeLog: true,
      snapshot: {
        gameId: 'cipher',
        phase: 'DECRYPTING',
        roundNumber: 1,
        isHost: true,
        canControlLobby: true,
        playerCount: 2,
        players: [
          { role: 'player', team: 'white', isBot: false, connected: true },
          { role: 'player', team: 'black', isBot: true, botType: 'local', connected: true }
        ]
      }
    });

    expect(report.title).toBe('[Bug] Cipher stalled on round 1');
    expect(report.githubIssueUrl).toContain('https://github.com/GSimkus/party-games/issues/new?title=');
    expect(report.fullJson).not.toContain('AIzaSySECRET');
    expect(report.fullJson).toContain('[REDACTED_API_KEY]');
    expect(report.fullJson).toContain('[REDACTED]');
  });
});
