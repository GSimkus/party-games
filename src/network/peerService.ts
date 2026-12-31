import Peer, { DataConnection } from 'peerjs';
import { NetworkEnvelope, PlayerProfile } from '../types/network';
import { APP_PROTOCOL } from '../config/brand';

export const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' }
];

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
  private hostConnection: DataConnection | null = null;
  private isHost: boolean = false;
  private roomCode: string = '';
  private localPlayerId: string = '';
  private messageListeners: Set<NetworkEventCallback> = new Set();
  private statusListeners: Set<(status: ConnectionStatus, message?: string) => void> = new Set();
  private heartbeatInterval: any = null;
  private joinRetryInterval: any = null;

  public markRoomUpdateReceived() {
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

        peer.on('open', (id) => {
          this.peer = peer;
          this.notifyStatus('connected', `Room ${this.roomCode} created!`);
          this.setupHostListeners();
          resolve(id);
        });

        peer.on('error', (err) => {
          console.error('[PeerService Host Error]', err);
          this.notifyStatus('error', err.message || 'Failed to create room.');
          reject(err);
        });
      } catch (err) {
        this.notifyStatus('error', 'PeerJS initialization failed.');
        reject(err);
      }
    });
  }

  private setupHostListeners() {
    if (!this.peer) return;

    this.peer.on('connection', (conn) => {
      this.connections.set(conn.peer, conn);

      conn.on('data', (data: any) => {
        try {
          const envelope = typeof data === 'string' ? JSON.parse(data) : data;
          this.dispatchEnvelope(envelope);
        } catch (e) {
          console.error('Failed to parse incoming peer message', e);
        }
      });

      conn.on('close', () => {
        this.connections.delete(conn.peer);
        this.dispatchEnvelope({
          type: 'PLAYER_DISCONNECTED',
          senderId: conn.peer,
          timestamp: Date.now(),
          payload: { playerId: conn.peer }
        });
      });

      conn.on('error', (err) => {
        console.warn(`Connection error with peer ${conn.peer}:`, err);
        this.connections.delete(conn.peer);
      });

      const onReady = () => {
        this.connections.set(conn.peer, conn);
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

  // Client joins existing room
  public async joinRoom(roomCode: string, playerProfile: PlayerProfile): Promise<void> {
    this.disconnect();
    this.isHost = false;
    this.roomCode = roomCode.toUpperCase();
    const hostPeerId = formatPeerRoomId(this.roomCode);
    this.notifyStatus('connecting', `Connecting to room ${this.roomCode}...`);

    return new Promise((resolve, reject) => {
      try {
        const peer = new Peer({
          config: { iceServers: ICE_SERVERS },
          debug: 1
        });

        peer.on('open', (myId) => {
          this.peer = peer;
          this.localPlayerId = myId;

          const conn = peer.connect(hostPeerId, { reliable: true });

          const sendJoin = () => {
            this.sendToHost({
              type: 'JOIN_REQUEST',
              senderId: myId,
              timestamp: Date.now(),
              payload: {
                player: {
                  ...playerProfile,
                  id: myId,
                  connected: true,
                  isHost: false
                }
              }
            });
          };

          conn.on('open', () => {
            this.hostConnection = conn;
            this.notifyStatus('connected', 'Connected to room host!');

            sendJoin();
            // Retry join request periodically in case initial host packet was delayed
            if (this.joinRetryInterval) clearInterval(this.joinRetryInterval);
            let retries = 0;
            this.joinRetryInterval = setInterval(() => {
              retries++;
              if (retries > 5 || !this.hostConnection) {
                clearInterval(this.joinRetryInterval);
                this.joinRetryInterval = null;
                return;
              }
              sendJoin();
            }, 1000);

            resolve();
          });

          conn.on('data', (data: any) => {
            try {
              const envelope = typeof data === 'string' ? JSON.parse(data) : data;
              this.dispatchEnvelope(envelope);
            } catch (e) {
              console.error('Failed to parse host message', e);
            }
          });

          conn.on('close', () => {
            this.notifyStatus('disconnected', 'Disconnected from host.');
            this.hostConnection = null;
            this.dispatchEnvelope({
              type: 'HOST_DISCONNECTED',
              senderId: hostPeerId,
              timestamp: Date.now(),
              payload: { hostPeerId }
            });
          });

          conn.on('error', (err) => {
            console.error('Host connection error:', err);
            this.notifyStatus('error', err.message || 'Connection to host failed.');
            reject(err);
          });
        });

        peer.on('error', (err) => {
          console.error('[PeerService Client Error]', err);
          this.notifyStatus('error', `Could not reach room "${this.roomCode}". Ensure host is active.`);
          reject(err);
        });
      } catch (err) {
        this.notifyStatus('error', 'Peer connection failed.');
        reject(err);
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

  // Reclaim the room's PeerJS host ID during host handoff / failover
  public async promoteToHost(roomCode: string): Promise<string> {
    this.disconnect();
    this.isHost = true;
    this.roomCode = roomCode.toUpperCase();
    const targetPeerId = formatPeerRoomId(this.roomCode);
    this.localPlayerId = targetPeerId;
    this.notifyStatus('connecting', 'Taking over as room host...');

    return new Promise((resolve, reject) => {
      try {
        const peer = new Peer(targetPeerId, {
          config: { iceServers: ICE_SERVERS },
          debug: 1
        });

        peer.on('open', (id) => {
          this.peer = peer;
          this.notifyStatus('connected', `You are now hosting room ${this.roomCode}!`);
          this.setupHostListeners();
          resolve(id);
        });

        peer.on('error', (err) => {
          console.error('[PeerService Promote Error]', err);
          reject(err);
        });
      } catch (err) {
        reject(err);
      }
    });
  }

  // Broadcast to all connected peers (Host only)
  public broadcast(envelope: NetworkEnvelope) {
    if (!this.isHost) return;
    const serialized = JSON.stringify(envelope);
    this.connections.forEach((conn) => {
      if (conn.open) {
        conn.send(serialized);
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
      conn.send(JSON.stringify(envelope));
    }
  }

  public disconnect() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    if (this.joinRetryInterval) {
      clearInterval(this.joinRetryInterval);
      this.joinRetryInterval = null;
    }
    this.connections.forEach(conn => conn.close());
    this.connections.clear();
    if (this.hostConnection) {
      this.hostConnection.close();
      this.hostConnection = null;
    }
    if (this.peer) {
      this.peer.destroy();
      this.peer = null;
    }
    this.isHost = false;
    this.roomCode = '';
    this.notifyStatus('disconnected', 'Disconnected.');
  }
}

export const peerService = new PeerService();
