import { joinRoom as joinNostrRoom } from '@trystero-p2p/nostr';
import { joinRoom as joinMqttRoom } from '@trystero-p2p/mqtt';
import type {
  MutationRequestPayload,
  MutationResponsePayload,
  RoomConnection,
  RoomWireMessage,
  SyncTransport,
  VisionRelayRequest,
  VisionRelayResponse,
} from './transport';

const APP_ID = 'kelvin990629/mahjong-scorer';

export function createTrysteroTransport(
  relay: 'nostr' | 'mqtt' = 'nostr'
): SyncTransport {
  const joinFn = relay === 'mqtt' ? joinMqttRoom : joinNostrRoom;

  return {
    async join(roomCode: string): Promise<RoomConnection> {
      const room = joinFn(
        {
          appId: APP_ID,
          maxUsers: 8,
          relayConfig: {
            warnOnRelayFailure: false,
          },
        },
        roomCode
      );
      const self = await room.getSelf();

      const msgAction = room.makeAction<string>('sync');
      const mutRpc = room.makeAction<string, string>('mut', { kind: 'request' });
      const visionRpc = room.makeAction<string, string>('vis', { kind: 'request' });

      return {
        selfPeerId: self.peerId,
        async sendMessage(msg: RoomWireMessage, targetPeerId?: string) {
          await msgAction.send(JSON.stringify(msg), {
            target: targetPeerId ?? null,
          });
        },
        onMessage(cb) {
          return msgAction.onMessage((raw, ctx) => {
            try {
              const parsed = JSON.parse(raw) as RoomWireMessage;
              cb(parsed, ctx.peerId);
            } catch {
              // Ignore malformed wire message
            }
          });
        },
        async requestMutation(targetPeerId: string, req: MutationRequestPayload) {
          const rawRes = await mutRpc.request(JSON.stringify(req), {
            target: targetPeerId,
            timeoutMs: 12000,
          });
          return JSON.parse(rawRes) as MutationResponsePayload;
        },
        onMutationRequest(cb) {
          return mutRpc.onRequest(async (rawReq, ctx) => {
            const parsed = JSON.parse(rawReq) as MutationRequestPayload;
            const res = await cb(parsed, ctx.peerId);
            return JSON.stringify(res);
          });
        },
        async requestVisionRelay(targetPeerId: string, req: VisionRelayRequest) {
          const rawRes = await visionRpc.request(JSON.stringify(req), {
            target: targetPeerId,
            timeoutMs: 32000,
          });
          return JSON.parse(rawRes) as VisionRelayResponse;
        },
        onVisionRequest(cb) {
          return visionRpc.onRequest(async (rawReq, ctx) => {
            const parsed = JSON.parse(rawReq) as VisionRelayRequest;
            const res = await cb(parsed, ctx.peerId);
            return JSON.stringify(res);
          });
        },
        onPeerJoin(cb) {
          return room.onPeerJoin(({ peerId }) => cb(peerId), { replay: true });
        },
        onPeerLeave(cb) {
          return room.onPeerLeave(({ peerId }) => cb(peerId));
        },
        getPeers() {
          return Object.keys(room.getPeers());
        },
        async leave() {
          await room.leave();
        },
      };
    },
  };
}
