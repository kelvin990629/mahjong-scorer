import { describe, expect, it, vi } from 'vitest';
import type { Session } from '../engine/types';
import { getPresetById } from '../engine/presets';
import { InMemoryMockNetwork } from '../sync/transport';
import { RoomController, generateRoomCode } from '../sync/roomController';

function makeSession(): Session {
  return {
    id: 'sess-p2p',
    title: '週六雀局',
    mode: 'tw',
    status: 'active',
    players: [
      { id: 'A', name: '阿明', seatIndex: 0 },
      { id: 'B', name: '阿強', seatIndex: 1 },
      { id: 'C', name: '阿玲', seatIndex: 2 },
      { id: 'D', name: '阿傑', seatIndex: 3 },
    ],
    initialRules: { ...getPresetById('tw-hk-30-80')!.config },
    createdAt: 1000,
    updatedAt: 1000,
  };
}

describe('P2P RoomController co-editing & Host Vision Relay', () => {
  it('generates readable 6-char room codes without ambiguous O/0/I/1', () => {
    for (let i = 0; i < 30; i++) {
      const code = generateRoomCode();
      expect(code).toMatch(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
    }
  });

  it('syncs FULL_SYNC to joining guests and broadcasts sequenced mutations across all 4 peers', async () => {
    const net = new InMemoryMockNetwork();
    const session = makeSession();

    const host = new RoomController(() => net.createTransport('peer-host'));
    const g1 = new RoomController(() => net.createTransport('peer-g1'));
    const g2 = new RoomController(() => net.createTransport('peer-g2'));
    const g3 = new RoomController(() => net.createTransport('peer-g3'));

    const code = await host.createHostRoom(session, [], '阿明', { allowVisionRelay: true });
    await g1.joinGuestRoom(code, '阿強');
    await g2.joinGuestRoom(code, '阿玲');
    await g3.joinGuestRoom(code, '阿傑');

    expect(g1.getSnapshot().session?.title).toBe('週六雀局');
    expect(g3.getSnapshot().peers.length).toBeGreaterThanOrEqual(3);

    const toastSpy = vi.fn();
    g2.subscribe((snap) => {
      if (snap.lastToast) toastSpy(snap.lastToast.text);
    });

    const res = await g1.submitMutation({
      clientMutationId: 'mut-1',
      actorName: '阿強',
      op: {
        kind: 'ADD_EVENT',
        event: {
          id: 'ev-1',
          sessionId: session.id,
          timestamp: 2000,
          actorName: '阿強',
          type: 'HAND_WIN',
          winMethod: 'zimo',
          winners: [{ winnerId: 'B', baseFan: 10, patternsSummary: ['門清自摸'] }],
        },
      },
    });

    expect(res.ok).toBe(true);
    expect(host.getSnapshot().events).toHaveLength(1);
    expect(host.getSnapshot().events[0].seq).toBe(1);
    expect(g1.getSnapshot().events).toHaveLength(1);
    expect(g2.getSnapshot().events).toHaveLength(1);
    expect(g3.getSnapshot().events).toHaveLength(1);
    expect(toastSpy).toHaveBeenCalled();
  });

  it('enforces idempotency, permission boundaries, edit/cut, and host disconnect + manual takeover (Review Focus #5)', async () => {
    const net = new InMemoryMockNetwork();
    const session = makeSession();

    const host = new RoomController(() => net.createTransport('peer-host'));
    const g1 = new RoomController(() => net.createTransport('peer-g1'));

    const code = await host.createHostRoom(session, [], '阿明');
    await g1.joinGuestRoom(code, '阿強');

    // Duplicate clientMutationId sent twice -> recorded ONCE
    const mutReq = {
      clientMutationId: 'dup-id-1',
      actorName: '阿強',
      op: {
        kind: 'ADD_EVENT' as const,
        event: {
          id: 'ev-dup',
          sessionId: session.id,
          timestamp: 2000,
          actorName: '阿強',
          type: 'DRAW' as const,
        },
      },
    };
    const r1 = await g1.submitMutation(mutReq);
    const r2 = await g1.submitMutation(mutReq);
    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    expect(host.getSnapshot().events).toHaveLength(1);

    // Guest CAN edit round or CUT_LAA
    const existingDraw = host.getSnapshot().events[0];
    if (existingDraw.type !== 'DRAW') throw new Error('Expected DRAW');
    const editRes = await g1.submitMutation({
      clientMutationId: 'mut-edit',
      actorName: '阿強',
      op: {
        kind: 'EDIT_EVENT',
        event: {
          ...existingDraw,
          note: '修正筆記',
        },
      },
    });
    expect(editRes.ok).toBe(true);
    const updatedEv = host.getSnapshot().events[0];
    expect(updatedEv.type === 'DRAW' ? updatedEv.note : undefined).toBe('修正筆記');

    // Guest CANNOT send UPDATE_SESSION_RULES or END_SESSION
    const ruleRes = await g1.submitMutation({
      clientMutationId: 'mut-rules',
      actorName: '阿強',
      op: {
        kind: 'ADD_EVENT',
        event: {
          id: 'ev-rule',
          sessionId: session.id,
          timestamp: 2001,
          actorName: '阿強',
          type: 'UPDATE_SESSION_RULES',
          rules: session.initialRules,
        },
      },
    });
    expect(ruleRes.ok).toBe(false);
    expect(ruleRes.error).toBe('HOST_ONLY');

    const endRes = await g1.submitMutation({
      clientMutationId: 'mut-end',
      actorName: '阿強',
      op: { kind: 'END_SESSION' },
    });
    expect(endRes.ok).toBe(false);
    expect(endRes.error).toBe('HOST_ONLY');

    // Host disconnects -> Guest enters waiting_host
    await host.leave();
    expect(g1.getSnapshot().status).toBe('waiting_host');

    // Guest manual takeover -> becomes Host of a brand-new room code preserving cached events
    const newCode = await g1.takeoverAsNewHost();
    expect(newCode).not.toBe(code);
    expect(g1.getSnapshot().role).toBe('host');
    expect(g1.getSnapshot().status).toBe('connected');
    expect(g1.getSnapshot().events).toHaveLength(1);
  });

  it('relays compressed images through Host Vision Relay with toggle & concurrency cap 2 (Review Focus #5)', async () => {
    const net = new InMemoryMockNetwork();
    const session = makeSession();

    let activeCount = 0;
    let peakConcurrency = 0;

    const visionHandler = vi.fn(async () => {
      activeCount++;
      peakConcurrency = Math.max(peakConcurrency, activeCount);
      await new Promise((r) => setTimeout(r, 25));
      activeCount--;
      return {
        concealed: ['1m', '2m', '3m'] as const,
        exposedMelds: [],
        flowers: [],
        winningTile: '3m' as const,
        uncertainTiles: [],
        warnings: [],
      };
    });

    const host = new RoomController(() => net.createTransport('peer-host'), {
      visionHandler: async (req) => {
        const res = await visionHandler();
        return {
          reqId: req.reqId,
          ok: true,
          result: {
            ...res,
            concealed: [...res.concealed],
          },
        };
      },
    });
    const g1 = new RoomController(() => net.createTransport('peer-g1'));

    const code = await host.createHostRoom(session, [], '阿明', { allowVisionRelay: true });
    await g1.joinGuestRoom(code, '阿強');

    // Fire 3 concurrent vision requests -> max 2 execute simultaneously
    const [a, b, c] = await Promise.all([
      g1.requestVisionRelay({ imageBase64: 'A', mimeType: 'image/jpeg', mode: 'hk' }),
      g1.requestVisionRelay({ imageBase64: 'B', mimeType: 'image/jpeg', mode: 'hk' }),
      g1.requestVisionRelay({ imageBase64: 'C', mimeType: 'image/jpeg', mode: 'hk' }),
    ]);

    expect(a.concealed).toEqual(['1m', '2m', '3m']);
    expect(b.concealed).toEqual(['1m', '2m', '3m']);
    expect(c.concealed).toEqual(['1m', '2m', '3m']);
    expect(peakConcurrency).toBeLessThanOrEqual(2);
    expect(visionHandler).toHaveBeenCalledTimes(3);

    // Disable Vision Relay on Host -> Guest cleanly rejected
    await host.setAllowVisionRelay(false);
    await expect(
      g1.requestVisionRelay({ imageBase64: 'D', mimeType: 'image/jpeg', mode: 'hk' })
    ).rejects.toThrow(/VISION_RELAY_DISABLED/);
  });
});
