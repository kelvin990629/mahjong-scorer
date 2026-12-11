import type {
  RoundEvent,
  RulesetMode,
  Session,
  VisionRecognitionResult,
} from '../engine/types';
import type {
  MutationRequestPayload,
  MutationResponsePayload,
  PeerPresence,
  RoomConnection,
  SyncTransport,
  VisionRelayRequest,
  VisionRelayResponse,
} from './transport';
import { acquireScreenWakeLock } from './wakeLock';

export type RoomRole = 'none' | 'host' | 'guest';
export type RoomConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'waiting_host';

export interface RoomToast {
  id: string;
  text: string;
  timestamp: number;
}

export interface RoomControllerSnapshot {
  roomCode: string | null;
  role: RoomRole;
  status: RoomConnectionStatus;
  selfPeerId: string | null;
  selfName: string;
  hostPeerId: string | null;
  allowVisionRelay: boolean;
  peers: PeerPresence[];
  session: Session | null;
  events: RoundEvent[];
  lastToast: RoomToast | null;
}

export interface RoomControllerOptions {
  visionHandler?: (req: VisionRelayRequest) => Promise<VisionRelayResponse>;
  onStatePersisted?: (session: Session, events: RoundEvent[]) => Promise<void> | void;
  visionTimeoutMs?: number;
}

const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const MAX_CONCURRENT_VISION = 2;

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

export class RoomController {
  private conn: RoomConnection | null = null;
  private unsubs: Array<() => void> = [];
  private releaseWakeLock: (() => void) | null = null;
  private listeners = new Set<(snap: RoomControllerSnapshot) => void>();
  private processedMutations = new Map<string, MutationResponsePayload>();
  private peerPresenceMap = new Map<string, PeerPresence>();

  private activeVisionCount = 0;
  private visionWaitQueue: Array<() => void> = [];

  private state: RoomControllerSnapshot = {
    roomCode: null,
    role: 'none',
    status: 'disconnected',
    selfPeerId: null,
    selfName: '',
    hostPeerId: null,
    allowVisionRelay: true,
    peers: [],
    session: null,
    events: [],
    lastToast: null,
  };

  constructor(
    private readonly createTransport: () => SyncTransport,
    private readonly options: RoomControllerOptions = {}
  ) {}

  getSnapshot(): RoomControllerSnapshot {
    return this.state;
  }

  subscribe(cb: (snap: RoomControllerSnapshot) => void): () => void {
    this.listeners.add(cb);
    cb(this.state);
    return () => this.listeners.delete(cb);
  }

  private emit(patch?: Partial<RoomControllerSnapshot>) {
    if (patch) {
      this.state = { ...this.state, ...patch };
    }
    this.state = {
      ...this.state,
      peers: [...this.peerPresenceMap.values()],
    };
    for (const cb of this.listeners) cb(this.state);
  }

  async createHostRoom(
    session: Session,
    events: RoundEvent[],
    hostName: string,
    opts?: { allowVisionRelay?: boolean; roomCode?: string }
  ): Promise<string> {
    await this.leave();
    const roomCode = (opts?.roomCode ?? generateRoomCode()).toUpperCase();
    const allowVisionRelay = opts?.allowVisionRelay ?? true;
    const updatedSession: Session = { ...session, roomCode };

    this.state = {
      roomCode,
      role: 'host',
      status: 'connecting',
      selfPeerId: null,
      selfName: hostName,
      hostPeerId: null,
      allowVisionRelay,
      peers: [],
      session: updatedSession,
      events: [...events].sort((a, b) => a.seq - b.seq),
      lastToast: null,
    };

    const transport = this.createTransport();
    const conn = await transport.join(roomCode);
    this.conn = conn;
    this.peerPresenceMap.set(conn.selfPeerId, {
      peerId: conn.selfPeerId,
      name: hostName,
      isHost: true,
    });
    this.emit({
      status: 'connected',
      selfPeerId: conn.selfPeerId,
      hostPeerId: conn.selfPeerId,
    });

    this.releaseWakeLock = await acquireScreenWakeLock();

    this.unsubs.push(
      conn.onPeerJoin((peerId) => {
        if (!this.peerPresenceMap.has(peerId)) {
          this.peerPresenceMap.set(peerId, { peerId, name: '牌腳', isHost: false });
        }
        this.emit();
        if (this.state.session) {
          void conn.sendMessage(
            {
              type: 'FULL_SYNC',
              session: this.state.session,
              events: this.state.events,
              allowVisionRelay: this.state.allowVisionRelay,
              hostPeerId: conn.selfPeerId,
            },
            peerId
          );
        }
      }),
      conn.onPeerLeave((peerId) => {
        this.peerPresenceMap.delete(peerId);
        this.emit();
      }),
      conn.onMessage((msg, fromPeerId) => {
        if (msg.type === 'HELLO' || msg.type === 'PRESENCE') {
          this.peerPresenceMap.set(fromPeerId, {
            peerId: fromPeerId,
            name: msg.peerName,
            isHost: false,
          });
          this.emit();
          if (msg.type === 'HELLO' && this.state.session) {
            void conn.sendMessage(
              {
                type: 'FULL_SYNC',
                session: this.state.session,
                events: this.state.events,
                allowVisionRelay: this.state.allowVisionRelay,
                hostPeerId: conn.selfPeerId,
              },
              fromPeerId
            );
          }
        }
      }),
      conn.onMutationRequest((req, fromPeerId) =>
        this.handleHostMutation(req, fromPeerId === conn.selfPeerId)
      ),
      conn.onVisionRequest((req) => this.handleHostVisionRelay(req))
    );

    await this.options.onStatePersisted?.(updatedSession, this.state.events);
    return roomCode;
  }

  async joinGuestRoom(roomCode: string, guestName: string): Promise<void> {
    await this.leave();
    const cleanCode = roomCode.trim().toUpperCase();
    this.state = {
      roomCode: cleanCode,
      role: 'guest',
      status: 'connecting',
      selfPeerId: null,
      selfName: guestName,
      hostPeerId: null,
      allowVisionRelay: false,
      peers: [],
      session: null,
      events: [],
      lastToast: null,
    };

    const transport = this.createTransport();
    const conn = await transport.join(cleanCode);
    this.conn = conn;
    for (const existingPeerId of conn.getPeers()) {
      if (!this.peerPresenceMap.has(existingPeerId)) {
        this.peerPresenceMap.set(existingPeerId, {
          peerId: existingPeerId,
          name: '牌腳',
          isHost: false,
        });
      }
    }
    this.peerPresenceMap.set(conn.selfPeerId, {
      peerId: conn.selfPeerId,
      name: guestName,
      isHost: false,
    });
    this.emit({ selfPeerId: conn.selfPeerId });

    let resolvedInitialSync = false;
    let resolveSync: (() => void) | null = null;
    const waitForFirstSync = new Promise<void>((resolve) => {
      resolveSync = resolve;
      setTimeout(() => resolve(), 2500);
    });

    const sayHello = (target?: string) => {
      const lastSeq = this.state.events.reduce((m, e) => Math.max(m, e.seq), 0);
      void conn.sendMessage(
        { type: 'HELLO', peerName: guestName, isHost: false, lastSeq },
        target
      );
    };

    this.unsubs.push(
      conn.onPeerJoin((peerId) => {
        if (!this.peerPresenceMap.has(peerId)) {
          this.peerPresenceMap.set(peerId, { peerId, name: '牌腳', isHost: false });
        }
        this.emit();
        sayHello(peerId);
      }),
      conn.onPeerLeave((peerId) => {
        this.peerPresenceMap.delete(peerId);
        if (peerId === this.state.hostPeerId) {
          this.emit({ status: 'waiting_host' });
        } else {
          this.emit();
        }
      }),
      conn.onMessage((msg, fromPeerId) => {
        if (msg.type === 'FULL_SYNC') {
          this.peerPresenceMap.set(fromPeerId, {
            peerId: fromPeerId,
            name: msg.session.players[0]?.name ?? '房主',
            isHost: true,
          });
          const toast =
            msg.lastActorName && msg.summaryText
              ? {
                  id: `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                  text: `${msg.lastActorName} ${msg.summaryText}`,
                  timestamp: Date.now(),
                }
              : this.state.lastToast;

          this.emit({
            status: 'connected',
            hostPeerId: msg.hostPeerId,
            allowVisionRelay: msg.allowVisionRelay,
            session: msg.session,
            events: msg.events,
            lastToast: toast,
          });
          void this.options.onStatePersisted?.(msg.session, msg.events);

          if (!resolvedInitialSync) {
            resolvedInitialSync = true;
            resolveSync?.();
          }
        } else if (msg.type === 'HELLO' || msg.type === 'PRESENCE') {
          this.peerPresenceMap.set(fromPeerId, {
            peerId: fromPeerId,
            name: msg.peerName,
            isHost: msg.isHost,
          });
          this.emit();
          if (msg.type === 'HELLO') {
            void conn.sendMessage(
              { type: 'PRESENCE', peerName: guestName, isHost: false },
              fromPeerId
            );
          }
        }
      })
    );

    sayHello();
    await waitForFirstSync;
  }

  private async handleHostMutation(
    req: MutationRequestPayload,
    isFromHost: boolean
  ): Promise<MutationResponsePayload> {
    if (this.state.role !== 'host' || !this.state.session) {
      return { ok: false, error: 'NOT_HOST' };
    }

    const cached = this.processedMutations.get(req.clientMutationId);
    if (cached) return cached;

    const { op } = req;

    // Permission check: Guest cannot mutate session rules or end session
    if (!isFromHost) {
      if (
        op.kind === 'END_SESSION' ||
        (op.kind === 'ADD_EVENT' && op.event.type === 'UPDATE_SESSION_RULES') ||
        (op.kind === 'EDIT_EVENT' && op.event.type === 'UPDATE_SESSION_RULES')
      ) {
        return { ok: false, error: 'HOST_ONLY' };
      }
    }

    let nextSession = { ...this.state.session, updatedAt: Date.now() };
    let nextEvents = [...this.state.events];
    let assignedSeq: number | undefined;
    let summaryText = '';

    if (op.kind === 'ADD_EVENT') {
      const nextSeq = nextEvents.reduce((m, e) => Math.max(m, e.seq), 0) + 1;
      const fullEvent = { ...op.event, seq: nextSeq } as RoundEvent;
      nextEvents.push(fullEvent);
      assignedSeq = nextSeq;
      summaryText = `新增第 ${nextSeq} 筆紀錄`;
    } else if (op.kind === 'EDIT_EVENT') {
      const idx = nextEvents.findIndex((e) => e.id === op.event.id);
      if (idx < 0) {
        return { ok: false, error: 'EVENT_NOT_FOUND' };
      }
      nextEvents[idx] = op.event;
      assignedSeq = op.event.seq;
      summaryText = `修改第 ${op.event.seq} 筆紀錄`;
    } else if (op.kind === 'SOFT_DELETE_EVENT') {
      const idx = nextEvents.findIndex((e) => e.id === op.eventId);
      if (idx < 0) {
        return { ok: false, error: 'EVENT_NOT_FOUND' };
      }
      nextEvents[idx] = { ...nextEvents[idx], deleted: op.deleted };
      assignedSeq = nextEvents[idx].seq;
      summaryText = op.deleted
        ? `撤銷第 ${assignedSeq} 筆紀錄`
        : `恢復第 ${assignedSeq} 筆紀錄`;
    } else if (op.kind === 'END_SESSION') {
      nextSession = { ...nextSession, status: 'ended' };
      summaryText = '已結束牌局';
    }

    const res: MutationResponsePayload = { ok: true, seq: assignedSeq };
    this.processedMutations.set(req.clientMutationId, res);

    const toast: RoomToast = {
      id: `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      text: `${req.actorName} ${summaryText}`,
      timestamp: Date.now(),
    };

    this.emit({
      session: nextSession,
      events: nextEvents,
      lastToast: toast,
    });

    await this.options.onStatePersisted?.(nextSession, nextEvents);

    if (this.conn) {
      await this.conn.sendMessage({
        type: 'FULL_SYNC',
        session: nextSession,
        events: nextEvents,
        allowVisionRelay: this.state.allowVisionRelay,
        hostPeerId: this.conn.selfPeerId,
        lastActorName: req.actorName,
        summaryText,
      });
    }

    return res;
  }

  async submitMutation(req: MutationRequestPayload): Promise<MutationResponsePayload> {
    if (this.state.role === 'host') {
      return this.handleHostMutation(req, true);
    }
    if (!this.conn || !this.state.hostPeerId || this.state.status === 'waiting_host') {
      return { ok: false, error: 'HOST_DISCONNECTED' };
    }
    return this.conn.requestMutation(this.state.hostPeerId, req);
  }

  private async acquireVisionSlot(): Promise<void> {
    if (this.activeVisionCount < MAX_CONCURRENT_VISION) {
      this.activeVisionCount++;
      return;
    }
    await new Promise<void>((resolve) => {
      this.visionWaitQueue.push(resolve);
    });
    this.activeVisionCount++;
  }

  private releaseVisionSlot(): void {
    this.activeVisionCount = Math.max(0, this.activeVisionCount - 1);
    const next = this.visionWaitQueue.shift();
    if (next) next();
  }

  private async handleHostVisionRelay(
    req: VisionRelayRequest
  ): Promise<VisionRelayResponse> {
    if (!this.state.allowVisionRelay) {
      return { reqId: req.reqId, ok: false, error: 'VISION_RELAY_DISABLED' };
    }
    if (!this.options.visionHandler) {
      return { reqId: req.reqId, ok: false, error: 'HOST_MISSING_API_KEY' };
    }

    await this.acquireVisionSlot();
    const timeoutMs = this.options.visionTimeoutMs ?? 30000;
    try {
      const res = await Promise.race([
        this.options.visionHandler(req),
        new Promise<VisionRelayResponse>((_, reject) =>
          setTimeout(() => reject(new Error('VISION_RELAY_TIMEOUT')), timeoutMs)
        ),
      ]);
      return res;
    } catch (err) {
      return {
        reqId: req.reqId,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      };
    } finally {
      this.releaseVisionSlot();
    }
  }

  async requestVisionRelay(params: {
    imageBase64: string;
    mimeType: string;
    mode: RulesetMode;
  }): Promise<VisionRecognitionResult> {
    if (!this.conn || !this.state.hostPeerId) {
      throw new Error('尚未連線至房間房主');
    }
    if (!this.state.allowVisionRelay) {
      throw new Error('VISION_RELAY_DISABLED');
    }
    const req: VisionRelayRequest = {
      reqId: `vis_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      ...params,
    };
    const res = await this.conn.requestVisionRelay(this.state.hostPeerId, req);
    if (!res.ok || !res.result) {
      throw new Error(res.error ?? 'VISION_RELAY_FAILED');
    }
    return res.result;
  }

  async setAllowVisionRelay(allowed: boolean): Promise<void> {
    if (this.state.role !== 'host') return;
    this.emit({ allowVisionRelay: allowed });
    if (this.conn && this.state.session) {
      await this.conn.sendMessage({
        type: 'FULL_SYNC',
        session: this.state.session,
        events: this.state.events,
        allowVisionRelay: allowed,
        hostPeerId: this.conn.selfPeerId,
      });
    }
  }

  async takeoverAsNewHost(): Promise<string> {
    if (!this.state.session) {
      throw new Error('沒有可接管的牌局資料');
    }
    const savedSession = this.state.session;
    const savedEvents = [...this.state.events];
    const myName = this.state.selfName || '新房主';
    const newCode = generateRoomCode();
    await this.createHostRoom(savedSession, savedEvents, myName, {
      roomCode: newCode,
      allowVisionRelay: true,
    });
    return newCode;
  }

  async leave(): Promise<void> {
    this.releaseWakeLock?.();
    this.releaseWakeLock = null;
    for (const u of this.unsubs) u();
    this.unsubs = [];
    this.peerPresenceMap.clear();
    this.processedMutations.clear();
    if (this.conn) {
      await this.conn.leave();
      this.conn = null;
    }
    this.emit({
      roomCode: null,
      role: 'none',
      status: 'disconnected',
      selfPeerId: null,
      hostPeerId: null,
      peers: [],
    });
  }
}
