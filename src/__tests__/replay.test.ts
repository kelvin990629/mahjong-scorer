import { describe, expect, it } from 'vitest';
import type { RoundEvent, Session } from '../engine/types';
import { getPresetById } from '../engine/presets';
import {
  computeSettlement,
  formatWhatsAppSettlement,
  getPlayerSeatWind,
  replaySession,
  roundLaaAmount,
} from '../engine/replay';

function makeSession(presetId = 'tw-hk-30-80'): Session {
  return {
    id: 'sess-1',
    title: '週五晚台牌',
    mode: presetId.startsWith('hk') ? 'hk' : 'tw',
    status: 'active',
    players: [
      { id: 'A', name: '阿明', seatIndex: 0 },
      { id: 'B', name: '阿強', seatIndex: 1 },
      { id: 'C', name: '阿玲', seatIndex: 2 },
      { id: 'D', name: '阿傑', seatIndex: 3 },
    ],
    initialRules: { ...getPresetById(presetId)!.config },
    createdAt: 1000,
    updatedAt: 1000,
  };
}

describe('event-sourced scoreboard replay engine', () => {
  it('computes rotating and fixed seat winds accurately', () => {
    expect(getPlayerSeatWind(0, 0, 'rotate')).toBe('E');
    expect(getPlayerSeatWind(1, 0, 'rotate')).toBe('S');
    expect(getPlayerSeatWind(1, 1, 'rotate')).toBe('E');
    expect(getPlayerSeatWind(0, 1, 'rotate')).toBe('N');
    expect(getPlayerSeatWind(0, 1, 'fixed')).toBe('E');
    expect(getPlayerSeatWind(2, 1, 'fixed')).toBe('W');
  });

  it('rounds laa amounts across ceil, round, and ceil5', () => {
    expect(roundLaaAmount(45.5, 'ceil')).toBe(46);
    expect(roundLaaAmount(45.4, 'round')).toBe(45);
    expect(roundLaaAmount(45.5, 'round')).toBe(46);
    expect(roundLaaAmount(37.5, 'ceil5')).toBe(40);
  });

  it('tracks wind rotation, dealer streak, and completed round sets', () => {
    const session = makeSession('hk-classic-8');
    const events: RoundEvent[] = [
      // Round 1: dealer A wins -> keeps deal, streak = 1
      {
        id: 'e1',
        sessionId: 'sess-1',
        seq: 1,
        timestamp: 1001,
        actorName: '阿明',
        type: 'HAND_WIN',
        winMethod: 'discard',
        loserId: 'B',
        winners: [{ winnerId: 'A', baseFan: 3, patternsSummary: ['混一色'] }],
      },
      // Round 2: B wins -> rotates to B (1), streak = 0
      {
        id: 'e2',
        sessionId: 'sess-1',
        seq: 2,
        timestamp: 1002,
        actorName: '阿強',
        type: 'HAND_WIN',
        winMethod: 'discard',
        loserId: 'C',
        winners: [{ winnerId: 'B', baseFan: 3, patternsSummary: ['碰碰胡'] }],
      },
      // Round 3: C wins -> rotates to C (2)
      {
        id: 'e3',
        sessionId: 'sess-1',
        seq: 3,
        timestamp: 1003,
        actorName: '阿玲',
        type: 'HAND_WIN',
        winMethod: 'discard',
        loserId: 'D',
        winners: [{ winnerId: 'C', baseFan: 3, patternsSummary: ['混一色'] }],
      },
      // Round 4: D wins -> rotates to D (3)
      {
        id: 'e4',
        sessionId: 'sess-1',
        seq: 4,
        timestamp: 1004,
        actorName: '阿傑',
        type: 'HAND_WIN',
        winMethod: 'discard',
        loserId: 'A',
        winners: [{ winnerId: 'D', baseFan: 3, patternsSummary: ['平胡'] }],
      },
      // Round 5: A wins -> wraps back to A (0), roundWind becomes S!
      {
        id: 'e5',
        sessionId: 'sess-1',
        seq: 5,
        timestamp: 1005,
        actorName: '阿明',
        type: 'HAND_WIN',
        winMethod: 'discard',
        loserId: 'B',
        winners: [{ winnerId: 'A', baseFan: 3, patternsSummary: ['混一色'] }],
      },
    ];

    const r = replaySession(session, events);
    expect(r.windState.dealerIndex).toBe(0);
    expect(r.windState.dealerStreak).toBe(0);
    expect(r.windState.roundWind).toBe('S');
    expect(r.windState.handNumber).toBe(6);
  });

  it('executes HK-TW classic 拉/踢半/斷拉 lifecycle and cascades cleanly on edit/undo (Review Focus #3)', () => {
    const session = makeSession('tw-hk-30-80'); // $10 base, $2/fan
    // Make D dealer or A dealer? A is dealerIndex 0 initially.
    // Let's have C be dealer via ADJUST_STATE? No, if A & B are non-dealers after D wins? Wait:
    // Let's keep A as dealer? Wait if A is dealer, Round 1 (A discards to B) includes dealer 1番!
    // To test exact $30 / $75 / $38 without dealer bonus, start with C as dealer via ADJUST_STATE!
    const events: RoundEvent[] = [
      {
        id: 'adj0',
        sessionId: 'sess-1',
        seq: 0,
        timestamp: 1000,
        actorName: 'Host',
        type: 'ADJUST_STATE',
        roundWind: 'E',
        dealerIndex: 2, // C is dealer; A and B are non-dealers
        dealerStreak: 0,
      },
      // Round 1: A discards 10番 to B ($10 + 10*2 = $30) -> pendingLaa['A->B'] = 30 (拉1)
      // Since C was dealer and B won, dealer rotates to D (index 3)! Still neither A nor B is dealer!
      {
        id: 'r1',
        sessionId: 'sess-1',
        seq: 1,
        timestamp: 1001,
        actorName: '阿強',
        type: 'HAND_WIN',
        winMethod: 'discard',
        loserId: 'A',
        winners: [{ winnerId: 'B', baseFan: 10, patternsSummary: ['三暗刻'] }],
      },
      // Round 2: B zimos 10番 (D is dealer so D pays 10+1=11番=$32, A pays $30, C pays $30)
      // Wait let's adjust dealer to C again so A, C, D? No, one of A/B/C/D MUST be dealer!
      // For Round 2, D is dealer so D->B is 32, A->B is ceil(30*1.5)+30 = 75 (拉2), C->B is 30 (拉1)
      {
        id: 'r2',
        sessionId: 'sess-1',
        seq: 2,
        timestamp: 1002,
        actorName: '阿強',
        type: 'HAND_WIN',
        winMethod: 'zimo',
        winners: [{ winnerId: 'B', baseFan: 10, patternsSummary: ['門清自摸'] }],
      },
      // Round 3: B discards 5番 to A (dealer was rotated from D to A on Round 2? Yes! Round 2 winner B != D so dealer rotated D(3) -> A(0)!)
      // So on Round 3, A IS dealer (+1番 => 5+1=6番 => $10+6*2=$22)!
      // Kick-back: A->B ($75) kicks in half => ceil(75/2) = $38 (A pays B $38)
      // 斷拉: C->B ($30) and D->B ($32) settle!
      // New 拉1: B->A ($22)
      {
        id: 'r3',
        sessionId: 'sess-1',
        seq: 3,
        timestamp: 1003,
        actorName: '阿明',
        type: 'HAND_WIN',
        winMethod: 'discard',
        loserId: 'B',
        winners: [{ winnerId: 'A', baseFan: 5, patternsSummary: ['斷么'] }],
      },
    ];

    const res = replaySession(session, events);
    expect(res.balances.A).toBe(-38);
    expect(res.balances.C).toBe(-30);
    expect(res.balances.D).toBe(-32);
    expect(res.balances.B).toBe(100);
    expect(res.pendingLaa).toEqual([
      { loserId: 'B', winnerId: 'A', amount: 22, count: 1 },
    ]);

    const sumSettled = Object.values(res.balances).reduce((a, b) => a + b, 0);
    expect(sumSettled).toBe(0);
    const sumWithLaa = Object.values(res.netWithLaaBalances).reduce((a, b) => a + b, 0);
    expect(sumWithLaa).toBe(0);

    // Edit Round 2 (soft-delete r2) -> Round 3 kicks Round 1's $30 in half (ceil(30/2) = $15)!
    // Wait: if r2 is deleted, on Round 3 dealer is STILL D (index 3), so A is NOT dealer -> 5番 = $20!
    const editedEvents = events.map((e) =>
      e.id === 'r2' ? { ...e, deleted: true } : e
    );
    const resEdited = replaySession(session, editedEvents);
    expect(resEdited.balances.A).toBe(-15);
    expect(resEdited.balances.B).toBe(15);
    expect(resEdited.pendingLaa).toEqual([
      { loserId: 'B', winnerId: 'A', amount: 20, count: 1 },
    ]);
  });

  it('handles DRAW, 包自摸 (with dealer once), 一炮雙響, CUT_LAA, INSTANT_TRANSFER, and forward-only rule updates', () => {
    const session = makeSession('tw-hk-30-80'); // A is dealer (index 0)
    const events: RoundEvent[] = [
      // Round 1: 一炮雙響! B discards to A (dealer, +1番) and C (non-dealer)
      {
        id: 'e1',
        sessionId: 'sess-1',
        seq: 1,
        timestamp: 1001,
        actorName: 'Host',
        type: 'HAND_WIN',
        winMethod: 'discard',
        loserId: 'B',
        winners: [
          { winnerId: 'A', baseFan: 5, patternsSummary: ['無字花'] }, // 5+1=6番 -> $22
          { winnerId: 'C', baseFan: 5, patternsSummary: ['斷么'] },   // 5番 -> $20
        ],
      },
      // DRAW: preserves pendingLaa by default (drawBreaksLaa: false)
      {
        id: 'e2',
        sessionId: 'sess-1',
        seq: 2,
        timestamp: 1002,
        actorName: 'Host',
        type: 'DRAW',
      },
      // INSTANT_TRANSFER: 暗槓每人 $10 from B,C,D -> A; does NOT break pendingLaa!
      {
        id: 'e3',
        sessionId: 'sess-1',
        seq: 3,
        timestamp: 1003,
        actorName: 'Host',
        type: 'INSTANT_TRANSFER',
        fromIds: ['B', 'C', 'D'],
        toId: 'A',
        amountPerPayer: 10,
        reason: '暗槓',
      },
      // 包自摸: C wins zimo 10番, D pays all 3 shares! Dealer at round is A (streak 1 -> 2*1+1 = 3番)
      // Shares: A pays 10+3=13番 ($36), B pays 10番 ($30), D pays 10番 ($30) => total $96 paid by D immediately!
      // Does NOT break B->A or B->C? Wait: C won zimo so B->C escalates? No! D paid C (not B), so B->A AND B->C BOTH break (斷拉)!
      {
        id: 'e4',
        sessionId: 'sess-1',
        seq: 4,
        timestamp: 1004,
        actorName: 'Host',
        type: 'HAND_WIN',
        winMethod: 'zimo',
        baoPlayerId: 'D',
        winners: [{ winnerId: 'C', baseFan: 10, patternsSummary: ['門清自摸'] }],
      },
    ];

    const mid = replaySession(session, events.slice(0, 3));
    expect(mid.pendingLaa).toHaveLength(2);
    expect(mid.balances.A).toBe(30);
    expect(mid.balances.B).toBe(-10);

    const end = replaySession(session, events);
    // D paid $96 bao + $10 instant = -106; C got $96 + $20 (斷拉 B->C) - $10 (instant) = +106
    expect(end.balances.D).toBe(-106);
    expect(end.balances.C).toBe(106);
    expect(end.pendingLaa).toEqual([]); // B->A & B->C settled by 斷拉 when C won off D's bao!
    expect(Object.values(end.balances).reduce((a, b) => a + b, 0)).toBe(0);
  });

  it('computes minimal transfers and WhatsApp summary cleanly', () => {
    const session = makeSession('tw-hk-30-80');
    const balances = { A: 120, B: -70, C: -50, D: 0 };
    const { finalBalances, transfers } = computeSettlement(
      balances,
      [{ loserId: 'D', winnerId: 'A', amount: 30, count: 1 }],
      session.players
    );
    expect(finalBalances).toEqual({ A: 150, B: -70, C: -50, D: -30 });
    expect(transfers.length).toBeLessThanOrEqual(3);
    const totalTransferred = transfers.reduce((s, t) => s + t.amount, 0);
    expect(totalTransferred).toBe(150);

    const replay = replaySession(session, [
      {
        id: 'r1',
        sessionId: 'sess-1',
        seq: 1,
        timestamp: 1001,
        actorName: 'Host',
        type: 'HAND_WIN',
        winMethod: 'discard',
        loserId: 'B',
        winners: [{ winnerId: 'A', baseFan: 30, patternsSummary: ['混一色'] }],
      },
    ]);
    const text = formatWhatsAppSettlement(session, replay, 'zh');
    expect(text).toContain('週五晚台牌');
    expect(text).toContain('阿明');
    expect(text).toContain('俾');
  });
});
