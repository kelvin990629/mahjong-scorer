import type { RoundEvent, RulesetMode, Session, VisionRecognitionResult } from '../engine/types';

export interface PeerPresence {
  peerId: string;
  name: string;
  isHost: boolean;
}

export type RoomWireMessage =
  | {
      type: 'HELLO';
      peerName: string;
      isHost: boolean;
      lastSeq: number;
    }
  | {
      type: 'FULL_SYNC';
      session: Session;
      events: RoundEvent[];
      allowVisionRelay: boolean;
      hostPeerId: string;
      lastActorName?: string;
      summaryText?: string;
    }
  | {
      type: 'PRESENCE';
      peerName: string;
      isHost: boolean;
    };

export type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

export type MutationOp =
  | { kind: 'ADD_EVENT'; event: DistributiveOmit<RoundEvent, 'seq'> }
  | { kind: 'EDIT_EVENT'; event: RoundEvent }
  | { kind: 'SOFT_DELETE_EVENT'; eventId: string; deleted: boolean }
  | { kind: 'END_SESSION' };

export interface MutationRequestPayload {
  clientMutationId: string;
  actorName: string;
  op: MutationOp;
}

export interface MutationResponsePayload {
  ok: boolean;
  error?: string;
  seq?: number;
}

export interface VisionRelayRequest {
  reqId: string;
  imageBase64: string;
  mimeType: string;
  mode: RulesetMode;
}

export interface VisionRelayResponse {
  reqId: string;
  ok: boolean;
  result?: VisionRecognitionResult;
  error?: string;
}

export interface RoomConnection {
  selfPeerId: string;
  sendMessage(msg: RoomWireMessage, targetPeerId?: string): Promise<void>;
  onMessage(cb: (msg: RoomWireMessage, fromPeerId: string) => void): () => void;
  requestMutation(
    targetPeerId: string,
    req: MutationRequestPayload
  ): Promise<MutationResponsePayload>;
  onMutationRequest(
    cb: (req: MutationRequestPayload, fromPeerId: string) => Promise<MutationResponsePayload>
  ): () => void;
  requestVisionRelay(
    targetPeerId: string,
    req: VisionRelayRequest
  ): Promise<VisionRelayResponse>;
  onVisionRequest(
    cb: (req: VisionRelayRequest, fromPeerId: string) => Promise<VisionRelayResponse>
  ): () => void;
  onPeerJoin(cb: (peerId: string) => void): () => void;
  onPeerLeave(cb: (peerId: string) => void): () => void;
  getPeers(): string[];
  leave(): Promise<void>;
}

export interface SyncTransport {
  join(roomCode: string): Promise<RoomConnection>;
}

/** Deterministic in-memory mock transport for multi-peer unit tests */
export class InMemoryMockNetwork {
  private rooms = new Map<string, Map<string, MockEndpoint>>();

  createTransport(peerId: string): SyncTransport {
    return {
      join: async (roomCode: string) => {
        let roomMap = this.rooms.get(roomCode);
        if (!roomMap) {
          roomMap = new Map();
          this.rooms.set(roomCode, roomMap);
        }
        const endpoint = new MockEndpoint(peerId, roomCode, roomMap);
        const existingPeers = [...roomMap.values()];
        roomMap.set(peerId, endpoint);
        // Notify existing peers & self synchronously after microtask
        queueMicrotask(() => {
          for (const other of existingPeers) {
            other.emitPeerJoin(peerId);
            endpoint.emitPeerJoin(other.peerId);
          }
        });
        return endpoint.connection;
      },
    };
  }
}

class MockEndpoint {
  private msgHandlers = new Set<(msg: RoomWireMessage, from: string) => void>();
  private mutHandler:
    | ((req: MutationRequestPayload, from: string) => Promise<MutationResponsePayload>)
    | null = null;
  private visHandler:
    | ((req: VisionRelayRequest, from: string) => Promise<VisionRelayResponse>)
    | null = null;
  private joinHandlers = new Set<(peerId: string) => void>();
  private leaveHandlers = new Set<(peerId: string) => void>();

  readonly connection: RoomConnection;

  constructor(
    readonly peerId: string,
    _roomCode: string,
    private readonly roomMap: Map<string, MockEndpoint>
  ) {
    this.connection = {
      selfPeerId: peerId,
      sendMessage: async (msg, targetPeerId) => {
        if (targetPeerId) {
          this.roomMap.get(targetPeerId)?.deliverMessage(msg, peerId);
        } else {
          for (const [id, ep] of this.roomMap) {
            if (id !== peerId) ep.deliverMessage(msg, peerId);
          }
        }
      },
      onMessage: (cb) => {
        this.msgHandlers.add(cb);
        return () => this.msgHandlers.delete(cb);
      },
      requestMutation: async (targetPeerId, req) => {
        const target = this.roomMap.get(targetPeerId);
        if (!target || !target.mutHandler) {
          return { ok: false, error: 'HOST_DISCONNECTED' };
        }
        return target.mutHandler(req, peerId);
      },
      onMutationRequest: (cb) => {
        this.mutHandler = cb;
        return () => {
          if (this.mutHandler === cb) this.mutHandler = null;
        };
      },
      requestVisionRelay: async (targetPeerId, req) => {
        const target = this.roomMap.get(targetPeerId);
        if (!target || !target.visHandler) {
          return { reqId: req.reqId, ok: false, error: 'HOST_DISCONNECTED' };
        }
        return target.visHandler(req, peerId);
      },
      onVisionRequest: (cb) => {
        this.visHandler = cb;
        return () => {
          if (this.visHandler === cb) this.visHandler = null;
        };
      },
      onPeerJoin: (cb) => {
        this.joinHandlers.add(cb);
        return () => this.joinHandlers.delete(cb);
      },
      onPeerLeave: (cb) => {
        this.leaveHandlers.add(cb);
        return () => this.leaveHandlers.delete(cb);
      },
      getPeers: () => [...this.roomMap.keys()].filter((id) => id !== peerId),
      leave: async () => {
        this.roomMap.delete(peerId);
        for (const ep of this.roomMap.values()) {
          ep.emitPeerLeave(peerId);
        }
      },
    };
  }

  deliverMessage(msg: RoomWireMessage, from: string) {
    for (const cb of this.msgHandlers) cb(msg, from);
  }

  emitPeerJoin(peerId: string) {
    for (const cb of this.joinHandlers) cb(peerId);
  }

  emitPeerLeave(peerId: string) {
    for (const cb of this.leaveHandlers) cb(peerId);
  }
}
