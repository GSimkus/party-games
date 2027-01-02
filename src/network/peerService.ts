import Peer, { DataConnection } from 'peerjs';
import { NetworkEnvelope, PlayerProfile } from '../types/network';
import { APP_PROTOCOL } from '../config/brand';
import { getOrCreateClientId } from './reconnectLogic';

export const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' }
];

const HEARTBEAT_INTERVAL_MS = 8000;
const HEARTBEAT_STALE_MS = 22000;
const HOST_SWEEP_INTERVAL_MS = 10000;
const HOST_PEER_STALE_MS = 28000;
const JOIN_CONNECT_TIMEOUT_MS = 12000;
const PROMOTE_MAX_ATTEMPTS = 4;
const PROMOTE_RETRY_DELAY_MS = 600;

export function generateRoomCode(): string {
  const WORDS = [
    'BRAIN', 'WAVE', 'SPARK', 'PULSE', 'NEURON', 'SYNAPSE', 'ECHO', 'BEACON',
    'ORBIT', 'PRISM', 'QUARK', 'SOLAR', 'ATLAS', 'COSMO', 'FROST', 'EMBER',
    'VORTEX', 'TIGER', 'LION', 'FALCON', 'COMET', 'GALAXY', 'SHADOW', 'RADAR'
  ];
  const word = WORDS[Math.floor(Math.random() * WORDS.length)];
  const num = Math.floor(Math.random() * 90) + 10;
  return `${word}${num}`;
}

export function formatPeerRoomId(roomCode: string): string {
  return `${APP_PROTOCOL.peerRoomPrefix}${roomCode.trim().toLowerCase()}`;
}

export type NetworkEventCallback = (envelope: NetworkEnvelope) => void;
export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export class PeerService {
  private peer: Peer | null = null;
  private connections: Map<string, DataConnection> = new Map();
  private peerLastSeenAt: Map<string, number> = new Map();
  private suppressedClosePeers: Set<string> = new Set();
  private hostConnection: DataConnection | null = null;
  private isHost: boolean = false;
  private roomCode: string = '';
  private localPlayerId: string = '';
  private messageListeners: Set<NetworkEventCallback> = new Set();
  private statusListeners: Set<(status: ConnectionStatus, message?: string) => void> = new Set();
  private heartbeatInterval: ReturnType<typeof setInterval> | null = null;
  private hostSweepInterval: ReturnType<typeof setInterval> | null = null;
  private joinRetryInterval: ReturnType<typeof setInterval> | null = null;
  private lastHostActivityAt: number = 0;

  public markRoomUpdateReceived() {
    this.lastHostActivityAt = Date.now();
    if (this.joinRetryInterval) {
      clearInterval(this.joinRetryInterval);
      this.joinRetryInterval = null;
    }
  }

  public getIsHost(): boolean {
    return this.isHost;
  }

  public getRoomCode(): string {
    return this.roomCode;
  }

  public getLocalPlayerId(): string {
    return this.localPlayerId;
  }

  public isConnectionAlive(): boolean {
    if (this.isHost) {
      return !!this.peer && !this.peer.destroyed;
    }
    if (!this.hostConnection || !this.hostConnection.open) return false;
    if (this.lastHostActivityAt > 0 && Date.now() - this.lastHostActivityAt > HEARTBEAT_STALE_MS) {
      return false;
    }
    return true;
  }

  public ensureSignalingConnected() {
    if (this.peer && !this.peer.destroyed && this.peer.disconnected) {
      try {
        this.peer.reconnect();
      } catch {
        // Ignore signaling reconnect race
      }
    }
  }

  /**
   * Closes an existing remote peer DataChannel on the host.
   * When `silent` is true, suppresses the synthetic `PLAYER_DISCONNECTED` event
   * (used when a returning player resumes their seat on a fresh PeerJS ID or is kicked).
   */
  public evictConnection(peerId: string, silent = true) {
    if (!peerId) return;
    const existing = this.connections.get(peerId);
    if (!existing) return;
    if (silent) {
      this.suppressedClosePeers.add(peerId);
    }
    this.connections.delete(peerId);
    this.peerLastSeenAt.delete(peerId);
    try {
      existing.close();
    } catch {
      // Ignore already-closed channel
    }
  }

  public onMessage(callback: NetworkEventCallback): () => void {
    this.messageListeners.add(callback);
    return () => this.messageListeners.delete(callback);
  }

  public onStatus(callback: (status: ConnectionStatus, message?: string) => void): () => void {
    this.statusListeners.add(callback);
    return () => this.statusListeners.delete(callback);
  }

  private notifyStatus(status: ConnectionStatus, message?: string) {
    this.statusListeners.forEach(cb => cb(status, message));
  }

  private dispatchEnvelope(envelope: NetworkEnvelope) {
    this.messageListeners.forEach(cb => cb(envelope));
  }

  private attachSignalingAutoReconnect(peer: Peer) {
    peer.on('disconnected', () => {
      if (this.peer !== peer || peer.destroyed) return;
      setTimeout(() => {
        if (this.peer === peer && !peer.destroyed && peer.disconnected) {
          try {
            peer.reconnect();
          } catch {
            // PeerJS may already be reconnecting or destroyed
          }
        }
      }, 1000);
    });
  }

  // Host creates room
  public async createRoom(roomCode: string, _hostProfile: PlayerProfile): Promise<string> {
    this.disconnect();
    this.isHost = true;
    this.roomCode = roomCode.toUpperCase();
    const targetPeerId = formatPeerRoomId(this.roomCode);
    this.localPlayerId = targetPeerId;
    this.notifyStatus('connecting', 'Registering host room...');

    return new Promise((resolve, reject) => {
      try {
        const peer = new Peer(targetPeerId, {
          config: { iceServers: ICE_SERVERS },
          debug: 1
        });
        let settled = false;

        peer.on('open', (id) => {
          this.peer = peer;
          this.attachSignalingAutoReconnect(peer);
          this.notifyStatus('connected', `Room ${this.roomCode} created!`);
          this.setupHostListeners();
          if (!settled) {
            settled = true;
            resolve(id);
          }
        });

        peer.on('error', (err) => {
          console.error('[PeerService Host Error]', err);
          if (!settled) {
            settled = true;
            this.notifyStatus('error', err.message || 'Failed to create room.');
            reject(err);
          }
        });
      } catch (err) {
        this.notifyStatus('error', 'PeerJS initialization failed.');
        reject(err);
      }
    });
  }

  private setupHostListeners() {
    if (!this.peer) return;

    if (this.hostSweepInterval) {
      clearInterval(this.hostSweepInterval);
      this.hostSweepInterval = null;
    }

    // Detect silently vanished mobile tabs whose WebRTC channel never fired `close`
    this.hostSweepInterval = setInterval(() => {
      if (!this.isHost) return;
      const now = Date.now();
      for (const [peerId, conn] of Array.from(this.connections.entries())) {
        const lastSeen = this.peerLastSeenAt.get(peerId) || 0;
        if (!conn.open || (lastSeen > 0 && now - lastSeen > HOST_PEER_STALE_MS)) {
          this.connections.delete(peerId);
          this.peerLastSeenAt.delete(peerId);
          this.suppressedClosePeers.add(peerId);
          try {
            conn.close();
          } catch {
            // Ignore
          }
          this.dispatchEnvelope({
            type: 'PLAYER_DISCONNECTED',
            senderId: peerId,
            timestamp: now,
            payload: { playerId: peerId }
          });
        }
      }
    }, HOST_SWEEP_INTERVAL_MS);

    this.peer.on('connection', (conn) => {
      this.connections.set(conn.peer, conn);
      this.peerLastSeenAt.set(conn.peer, Date.now());

      conn.on('data', (data: any) => {
        this.peerLastSeenAt.set(conn.peer, Date.now());
        try {
          const envelope: NetworkEnvelope = typeof data === 'string' ? JSON.parse(data) : data;
          if (envelope.type === 'HEARTBEAT') {
            if (conn.open) {
              conn.send(
                JSON.stringify({
                  type: 'HEARTBEAT_ACK',
                  senderId: this.localPlayerId,
                  timestamp: Date.now(),
                  payload: {}
                })
              );
            }
            return;
          }
          this.dispatchEnvelope(envelope);
        } catch (e) {
          console.error('Failed to parse incoming peer message', e);
        }
      });

      conn.on('close', () => {
        const isCurrent = this.connections.get(conn.peer) === conn;
        if (isCurrent) {
          this.connections.delete(conn.peer);
          this.peerLastSeenAt.delete(conn.peer);
        }
        if (this.suppressedClosePeers.has(conn.peer)) {
          this.suppressedClosePeers.delete(conn.peer);
          return;
        }
        if (!isCurrent) return;
        this.dispatchEnvelope({
          type: 'PLAYER_DISCONNECTED',
          senderId: conn.peer,
          timestamp: Date.now(),
          payload: { playerId: conn.peer }
        });
      });

      conn.on('error', (err) => {
        console.warn(`Connection error with peer ${conn.peer}:`, err);
        if (this.connections.get(conn.peer) === conn) {
          this.connections.delete(conn.peer);
          this.peerLastSeenAt.delete(conn.peer);
        }
      });

      const onReady = () => {
        this.connections.set(conn.peer, conn);
        this.peerLastSeenAt.set(conn.peer, Date.now());
        this.dispatchEnvelope({
          type: 'PEER_CONNECTED',
          senderId: conn.peer,
          timestamp: Date.now(),
          payload: { peerId: conn.peer }
        });
      };

      if (conn.open) {
        onReady();
      } else {
        conn.on('open', onReady);
      }
    });
  }

  private startClientHeartbeat(hostPeerId: string, conn: DataConnection) {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    this.lastHostActivityAt = Date.now();

    this.heartbeatInterval = setInterval(() => {
      if (this.hostConnection !== conn) {
        if (this.heartbeatInterval) {
          clearInterval(this.heartbeatInterval);
          this.heartbeatInterval = null;
        }
        return;
      }

      const elapsed = Date.now() - this.lastHostActivityAt;
      if (!conn.open || elapsed > HEARTBEAT_STALE_MS) {
        if (this.heartbeatInterval) {
          clearInterval(this.heartbeatInterval);
          this.heartbeatInterval = null;
        }
        this.hostConnection = null;
        try {
          conn.close();
        } catch {
          // Ignore
        }
        this.notifyStatus('disconnected', 'Connection timed out. Reconnecting...');
        this.dispatchEnvelope({
          type: 'HOST_DISCONNECTED',
          senderId: hostPeerId,
          timestamp: Date.now(),
          payload: { hostPeerId, reason: 'heartbeat_timeout' }
        });
        return;
      }

      try {
        conn.send(
          JSON.stringify({
            type: 'HEARTBEAT',
            senderId: this.localPlayerId,
            timestamp: Date.now(),
            payload: {}
          })
        );
      } catch {
        // Will trip stale/close check on next tick
      }
    }, HEARTBEAT_INTERVAL_MS);
  }

  // Client joins existing room
  public async joinRoom(roomCode: string, playerProfile: PlayerProfile): Promise<void> {
    this.disconnect();
    this.isHost = false;
    this.roomCode = roomCode.toUpperCase();
    const hostPeerId = formatPeerRoomId(this.roomCode);
    const stableClientId = playerProfile.clientId || getOrCreateClientId();
    this.notifyStatus('connecting', `Connecting to room ${this.roomCode}...`);

    return new Promise((resolve, reject) => {
      let settled = false;
      const failOnce = (err: unknown, message?: string) => {
        if (settled) return;
        settled = true;
        clearTimeout(connectTimeout);
        if (message) this.notifyStatus('error', message);
        reject(err);
      };

      const connectTimeout = setTimeout(() => {
        failOnce(
          new Error(`Timed out connecting to room "${this.roomCode}".`),
          `Timed out reaching room "${this.roomCode}". Retrying...`
        );
      }, JOIN_CONNECT_TIMEOUT_MS);

      try {
        const peer = new Peer({
          config: { iceServers: ICE_SERVERS },
          debug: 1
        });

        peer.on('open', (myId) => {
          if (settled) {
            try {
              peer.destroy();
            } catch {
              // Ignore
            }
            return;
          }
          this.peer = peer;
          this.localPlayerId = myId;
          this.attachSignalingAutoReconnect(peer);

          const conn = peer.connect(hostPeerId, { reliable: true });
          let disconnectEmitted = false;

          const sendJoin = () => {
            this.sendToHost({
              type: 'JOIN_REQUEST',
              senderId: myId,
              timestamp: Date.now(),
              payload: {
                player: {
                  ...playerProfile,
                  clientId: stableClientId,
                  id: myId,
                  connected: true,
                  isHost: false
                }
              }
            });
          };

          conn.on('open', () => {
            if (settled) return;
            settled = true;
            clearTimeout(connectTimeout);
            this.hostConnection = conn;
            this.lastHostActivityAt = Date.now();
            this.notifyStatus('connected', 'Connected to room host!');
            this.startClientHeartbeat(hostPeerId, conn);

            sendJoin();
            // Retry join request periodically in case initial host packet was delayed
            if (this.joinRetryInterval) clearInterval(this.joinRetryInterval);
            let retries = 0;
            this.joinRetryInterval = setInterval(() => {
              retries++;
              if (retries > 5 || this.hostConnection !== conn) {
                if (this.joinRetryInterval) {
                  clearInterval(this.joinRetryInterval);
                  this.joinRetryInterval = null;
                }
                return;
              }
              sendJoin();
            }, 1000);

            resolve();
          });

          conn.on('data', (data: any) => {
            this.lastHostActivityAt = Date.now();
            try {
              const envelope: NetworkEnvelope = typeof data === 'string' ? JSON.parse(data) : data;
              if (envelope.type === 'HEARTBEAT_ACK') {
                return;
              }
              this.dispatchEnvelope(envelope);
            } catch (e) {
              console.error('Failed to parse host message', e);
            }
          });

          conn.on('close', () => {
            if (this.peer !== peer) return;
            if (this.hostConnection === conn) {
              this.hostConnection = null;
            }
            if (this.heartbeatInterval) {
              clearInterval(this.heartbeatInterval);
              this.heartbeatInterval = null;
            }
            if (disconnectEmitted) return;
            disconnectEmitted = true;
            this.notifyStatus('disconnected', 'Disconnected from host.');
            this.dispatchEnvelope({
              type: 'HOST_DISCONNECTED',
              senderId: hostPeerId,
              timestamp: Date.now(),
              payload: { hostPeerId, reason: 'close' }
            });
          });

          conn.on('error', (err) => {
            if (this.peer !== peer) return;
            console.error('Host connection error:', err);
            failOnce(err, err.message || 'Connection to host failed.');
          });
        });

        peer.on('error', (err) => {
          if (this.peer && this.peer !== peer) return;
          console.error('[PeerService Client Error]', err);
          failOnce(err, `Could not reach room "${this.roomCode}". Ensure host is active.`);
        });
      } catch (err) {
        failOnce(err, 'Peer connection failed.');
      }
    });
  }

  // Broadcast to remote peers only (used for HOST_HANDOFF before destroying host peer)
  public broadcastRemoteOnly(envelope: NetworkEnvelope) {
    if (!this.isHost) return;
    const serialized = JSON.stringify(envelope);
    this.connections.forEach((conn) => {
      if (conn.open) {
        try {
          conn.send(serialized);
        } catch {
          // Best-effort during pagehide / disconnect
        }
      }
    });
  }

  private promoteOnce(targetPeerId: string): Promise<string> {
    return new Promise((resolve, reject) => {
      let settled = false;
      try {
        const peer = new Peer(targetPeerId, {
          config: { iceServers: ICE_SERVERS },
          debug: 1
        });

        peer.on('open', (id) => {
          this.peer = peer;
          this.attachSignalingAutoReconnect(peer);
          this.notifyStatus('connected', `You are now hosting room ${this.roomCode}!`);
          this.setupHostListeners();
          if (!settled) {
            settled = true;
            resolve(id);
          }
        });

        peer.on('error', (err) => {
          console.error('[PeerService Promote Error]', err);
          if (!settled) {
            settled = true;
            try {
              peer.destroy();
            } catch {
              // Ignore
            }
            reject(err);
          }
        });
      } catch (err) {
        reject(err);
      }
    });
  }

  // Reclaim the room's PeerJS host ID during host handoff / failover (with retry on unavailable-id)
  public async promoteToHost(roomCode: string): Promise<string> {
    this.disconnect();
    this.isHost = true;
    this.roomCode = roomCode.toUpperCase();
    const targetPeerId = formatPeerRoomId(this.roomCode);
    this.localPlayerId = targetPeerId;
    this.notifyStatus('connecting', 'Taking over as room host...');

    let lastErr: unknown;
    for (let attempt = 1; attempt <= PROMOTE_MAX_ATTEMPTS; attempt++) {
      try {
        return await this.promoteOnce(targetPeerId);
      } catch (err: any) {
        lastErr = err;
        const errType = String(err?.type || err?.message || '').toLowerCase();
        const isTaken = errType.includes('unavailable-id') || errType.includes('taken');
        if (!isTaken || attempt === PROMOTE_MAX_ATTEMPTS) {
          throw err;
        }
        await new Promise((r) => setTimeout(r, PROMOTE_RETRY_DELAY_MS));
      }
    }
    throw lastErr;
  }

  // Broadcast to all connected peers (Host only)
  public broadcast(envelope: NetworkEnvelope) {
    if (!this.isHost) return;
    const serialized = JSON.stringify(envelope);
    this.connections.forEach((conn) => {
      if (conn.open) {
        try {
          conn.send(serialized);
        } catch {
          // Ignore broken channel until close fires
        }
      }
    });
    // Also dispatch locally on host so host processes the state
    this.dispatchEnvelope(envelope);
  }

  // Send message from Client to Host
  public sendToHost(envelope: NetworkEnvelope) {
    if (this.isHost) {
      this.dispatchEnvelope(envelope);
      return;
    }
    if (this.hostConnection && this.hostConnection.open) {
      this.hostConnection.send(JSON.stringify(envelope));
    }
  }

  // Send message to a specific peer (Host only)
  public sendToPeer(peerId: string, envelope: NetworkEnvelope) {
    if (!this.isHost) return;
    const conn = this.connections.get(peerId);
    if (conn && conn.open) {
      try {
        conn.send(JSON.stringify(envelope));
      } catch {
        // Ignore broken channel
      }
    }
  }

  public disconnect() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    if (this.hostSweepInterval) {
      clearInterval(this.hostSweepInterval);
      this.hostSweepInterval = null;
    }
    if (this.joinRetryInterval) {
      clearInterval(this.joinRetryInterval);
      this.joinRetryInterval = null;
    }
    this.suppressedClosePeers.clear();
    this.peerLastSeenAt.clear();
    this.connections.forEach((conn, peerId) => {
      this.suppressedClosePeers.add(peerId);
      try {
        conn.close();
      } catch {
        // Ignore
      }
    });
    this.connections.clear();
    if (this.hostConnection) {
      const oldConn = this.hostConnection;
      this.hostConnection = null;
      try {
        oldConn.close();
      } catch {
        // Ignore
      }
    }
    if (this.peer) {
      const oldPeer = this.peer;
      this.peer = null;
      try {
        oldPeer.destroy();
      } catch {
        // Ignore
      }
    }
    this.lastHostActivityAt = 0;
    this.isHost = false;
    this.roomCode = '';
    this.notifyStatus('disconnected', 'Disconnected.');
  }
}

export const peerService = new PeerService();
