import Peer, { DataConnection } from 'peerjs';
import {
  ChatMessage,
  EmoteId,
  HostSettings,
  MinigameId,
  NetMessage,
  PlayerInfo,
  PlayerPoseState,
  RoundResultEntry,
} from '../types/game';
import { electNextHost, generateRoomCode } from './rules';

const PEER_PREFIX = 'campus-rumble-v1-';

export interface NetCallbacks {
  onStatus?: (status: 'idle' | 'connecting' | 'connected' | 'error', errorText?: string) => void;
  onRoomUpdate?: (players: PlayerInfo[], hostSettings: HostSettings, hostId: string, countdownSec: number | null) => void;
  onMessage?: (msg: NetMessage, fromPeerId: string) => void;
  onHostMigrated?: (newHostId: string, isSelfHost: boolean) => void;
  onPeerDisconnected?: (peerId: string) => void;
}

/**
 * Serverless browser-to-browser P2P manager built on PeerJS.
 * Supports room creation with 6-char code, joining, controlled state broadcast,
 * chat, host migration when host disconnects, and mid-match disconnect removal.
 */
export class PeerRoomManager {
  private peer: Peer | null = null;
  private connections = new Map<string, DataConnection>();
  private hostConn: DataConnection | null = null;
  private roomCode = '';
  private isHost = false;
  private localPlayerId = '';
  private players: PlayerInfo[] = [];
  private hostId = '';
  private hostSettings: HostSettings | null = null;
  private callbacks: NetCallbacks;

  constructor(callbacks: NetCallbacks) {
    this.callbacks = callbacks;
  }

  public getLocalId(): string {
    return this.localPlayerId;
  }

  public getRoomCode(): string {
    return this.roomCode;
  }

  public getIsHost(): boolean {
    return this.isHost;
  }

  public setLocalContext(players: PlayerInfo[], hostSettings: HostSettings, hostId: string): void {
    this.players = players;
    this.hostSettings = hostSettings;
    this.hostId = hostId;
  }

  public async createRoom(localPlayer: PlayerInfo, hostSettings: HostSettings): Promise<string> {
    this.destroy();
    const code = generateRoomCode();
    this.roomCode = code;
    this.isHost = true;
    this.localPlayerId = localPlayer.id;
    this.hostId = localPlayer.id;
    this.players = [localPlayer];
    this.hostSettings = hostSettings;
    this.callbacks.onStatus?.('connecting');

    return new Promise((resolve, reject) => {
      try {
        const peer = new Peer(`${PEER_PREFIX}${code}`, {
          debug: 0,
        });
        this.peer = peer;

        const timeout = window.setTimeout(() => {
          this.callbacks.onStatus?.('error', '接続がタイムアウトしました');
          reject(new Error('timeout'));
        }, 12000);

        peer.on('open', (id) => {
          window.clearTimeout(timeout);
          this.localPlayerId = id;
          this.hostId = id;
          this.callbacks.onStatus?.('connected');
          resolve(code);
        });

        peer.on('connection', (conn) => {
          this.attachHostConnection(conn);
        });

        peer.on('error', (err) => {
          window.clearTimeout(timeout);
          this.callbacks.onStatus?.('error', err.message || '通信エラーが発生しました');
          reject(err);
        });
      } catch (err) {
        this.callbacks.onStatus?.('error', 'PeerJS初期化に失敗しました');
        reject(err);
      }
    });
  }

  public async joinRoom(
    code: string,
    localPlayer: Omit<PlayerInfo, 'joinOrder' | 'isHost' | 'score' | 'roundScore' | 'lastRank' | 'finished' | 'eliminated' | 'hasTail' | 'tailTime'>
  ): Promise<void> {
    this.destroy();
    const upper = code.trim().toUpperCase();
    this.roomCode = upper;
    this.isHost = false;
    this.callbacks.onStatus?.('connecting');

    return new Promise((resolve, reject) => {
      try {
        const peer = new Peer({ debug: 0 });
        this.peer = peer;

        const timeout = window.setTimeout(() => {
          this.callbacks.onStatus?.('error', 'ルームが見つかりません');
          reject(new Error('timeout'));
        }, 12000);

        peer.on('open', (id) => {
          this.localPlayerId = id;
          const hostPeerId = `${PEER_PREFIX}${upper}`;
          this.hostId = hostPeerId;
          const conn = peer.connect(hostPeerId, { reliable: true });
          this.hostConn = conn;

          conn.on('open', () => {
            window.clearTimeout(timeout);
            this.callbacks.onStatus?.('connected');
            this.sendToHost({
              type: 'hello',
              player: {
                ...localPlayer,
                id,
              },
            });
            resolve();
          });

          conn.on('data', (raw) => {
            this.handleClientData(raw as NetMessage, hostPeerId);
          });

          conn.on('close', () => {
            this.handleHostDisconnect();
          });

          conn.on('error', (err) => {
            window.clearTimeout(timeout);
            this.callbacks.onStatus?.('error', err.message || 'ホストへの接続に失敗しました');
            reject(err);
          });
        });

        // Allow receiving peer-to-peer connections if host migrates later
        peer.on('connection', (conn) => {
          this.attachHostConnection(conn);
        });

        peer.on('error', (err) => {
          window.clearTimeout(timeout);
          this.callbacks.onStatus?.('error', err.message || '接続エラー');
          reject(err);
        });
      } catch (err) {
        this.callbacks.onStatus?.('error', '接続の初期化に失敗しました');
        reject(err);
      }
    });
  }

  private attachHostConnection(conn: DataConnection): void {
    const peerId = conn.peer;
    this.connections.set(peerId, conn);

    conn.on('data', (raw) => {
      const msg = raw as NetMessage;
      this.callbacks.onMessage?.(msg, peerId);
    });

    conn.on('close', () => {
      this.connections.delete(peerId);
      this.callbacks.onPeerDisconnected?.(peerId);
    });

    conn.on('error', () => {
      this.connections.delete(peerId);
      this.callbacks.onPeerDisconnected?.(peerId);
    });
  }

  private handleClientData(msg: NetMessage, fromId: string): void {
    if (msg.type === 'room_state') {
      this.players = msg.players;
      this.hostSettings = msg.hostSettings;
      this.hostId = msg.hostId;
      this.callbacks.onRoomUpdate?.(msg.players, msg.hostSettings, msg.hostId, msg.countdownSec);
      return;
    }
    if (msg.type === 'host_migrate') {
      this.hostId = msg.newHostId;
      this.isHost = msg.newHostId === this.localPlayerId;
      this.callbacks.onHostMigrated?.(msg.newHostId, this.isHost);
      return;
    }
    this.callbacks.onMessage?.(msg, fromId);
  }

  private handleHostDisconnect(): void {
    const oldHostId = this.hostId;
    const newHost = electNextHost(this.players, oldHostId);
    if (!newHost) {
      this.callbacks.onStatus?.('error', 'ホストが切断しました');
      return;
    }
    this.players = this.players
      .filter((p) => p.id !== oldHostId)
      .map((p) => ({ ...p, isHost: p.id === newHost.id }));
    this.hostId = newHost.id;
    const isSelfNowHost = newHost.id === this.localPlayerId;
    this.isHost = isSelfNowHost;

    // If we are NOT the new host, reconnect to the new host's Peer ID
    if (!isSelfNowHost && this.peer) {
      try {
        const nextConn = this.peer.connect(newHost.id, { reliable: true });
        this.hostConn = nextConn;
        nextConn.on('data', (raw) => this.handleClientData(raw as NetMessage, newHost.id));
        nextConn.on('close', () => this.handleHostDisconnect());
      } catch {
        // graceful fallback
      }
    }
    this.callbacks.onHostMigrated?.(newHost.id, isSelfNowHost);
  }

  public broadcast(msg: NetMessage): void {
    this.connections.forEach((conn) => {
      if (conn.open) {
        try {
          conn.send(msg);
        } catch {
          // ignore send errors
        }
      }
    });
  }

  public sendToHost(msg: NetMessage): void {
    if (this.isHost) {
      this.callbacks.onMessage?.(msg, this.localPlayerId);
      return;
    }
    if (this.hostConn && this.hostConn.open) {
      try {
        this.hostConn.send(msg);
      } catch {
        // ignore
      }
    }
  }

  public sendChat(message: ChatMessage): void {
    if (this.isHost) {
      this.broadcast({ type: 'chat', message });
    } else {
      this.sendToHost({ type: 'chat', message });
    }
  }

  public sendEmote(playerId: string, emoteId: EmoteId): void {
    if (this.isHost) {
      this.broadcast({ type: 'emote', playerId, emoteId });
    } else {
      this.sendToHost({ type: 'emote', playerId, emoteId });
    }
  }

  public sendRoomState(players: PlayerInfo[], hostSettings: HostSettings, countdownSec: number | null): void {
    this.players = players;
    this.hostSettings = hostSettings;
    if (!this.isHost) return;
    this.broadcast({
      type: 'room_state',
      players,
      hostSettings,
      hostId: this.hostId,
      countdownSec,
    });
  }

  public sendCountdown(sec: number, minigameId: MinigameId, roundNumber: number): void {
    if (this.isHost) {
      this.broadcast({ type: 'countdown', sec, minigameId, roundNumber });
    }
  }

  public sendRoundStart(minigameId: MinigameId, roundNumber: number, seed: number, totalRounds: number): void {
    if (this.isHost) {
      this.broadcast({ type: 'round_start', minigameId, roundNumber, seed, totalRounds });
    }
  }

  public sendPoseBatch(poses: PlayerPoseState[], timeRemaining: number, safeColorIdx?: number): void {
    if (this.isHost) {
      this.broadcast({ type: 'pose_batch', poses, timeRemaining, safeColorIdx });
    }
  }

  public sendPose(pose: PlayerPoseState): void {
    if (!this.isHost) {
      this.sendToHost({ type: 'pose', pose });
    }
  }

  public sendRoundEnd(results: RoundResultEntry[], isFinal: boolean, players: PlayerInfo[]): void {
    if (this.isHost) {
      this.broadcast({ type: 'round_end', results, isFinal, players });
    }
  }

  public sendReturnLobby(): void {
    if (this.isHost) {
      this.broadcast({ type: 'return_lobby' });
    }
  }

  public sendDoorBreak(doorIdx: number): void {
    if (this.isHost) {
      this.broadcast({ type: 'door_break', doorIdx });
    } else {
      this.sendToHost({ type: 'door_break', doorIdx });
    }
  }

  public sendTailSteal(thiefId: string, victimId: string): void {
    if (this.isHost) {
      this.broadcast({ type: 'tail_steal', thiefId, victimId });
    } else {
      this.sendToHost({ type: 'tail_steal', thiefId, victimId });
    }
  }

  public sendKickNotice(peerId: string, reason: string): void {
    if (!this.isHost) return;
    const conn = this.connections.get(peerId);
    if (conn && conn.open) {
      try {
        conn.send({ type: 'kick_notice', reason });
        window.setTimeout(() => {
          try {
            conn.close();
          } catch {
            // ignore
          }
        }, 120);
      } catch {
        // ignore
      }
    }
  }

  public getConnectedCount(): number {
    return this.connections.size;
  }

  public destroy(): void {
    this.connections.forEach((conn) => {
      try {
        conn.close();
      } catch {
        // ignore
      }
    });
    this.connections.clear();
    if (this.hostConn) {
      try {
        this.hostConn.close();
      } catch {
        // ignore
      }
      this.hostConn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.isHost = false;
    this.roomCode = '';
    this.callbacks.onStatus?.('idle');
  }
}
