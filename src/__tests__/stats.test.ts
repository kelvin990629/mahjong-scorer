import { describe, expect, it } from 'vitest';
import type { RoundEvent, Session } from '../engine/types';
import { getPresetById } from '../engine/presets';
import { computePlayerLifetimeStats } from '../db/stats';

describe('player lifetime stats', () => {
  it('aggregates wins, zimo, discard losses, net totals, highest fan, and favorite pattern', () => {
    const twRules = getPresetById('tw-hk-30-80')!.config;
    const s1: Session = {
      id: 's1',
      title: 'Session 1',
      mode: 'tw',
      status: 'ended',
      players: [
        { id: '1', name: '阿明', seatIndex: 0 },
        { id: '2', name: '阿強', seatIndex: 1 },
        { id: '3', name: '阿玲', seatIndex: 2 },
        { id: '4', name: '阿傑', seatIndex: 3 },
      ],
      initialRules: twRules,
      createdAt: 1000,
      updatedAt: 2000,
    };
    const s2: Session = {
      ...s1,
      id: 's2',
      title: 'Session 2',
      createdAt: 3000,
      updatedAt: 4000,
    };

    const e1: RoundEvent[] = [
      {
        id: 'r1',
        sessionId: 's1',
        seq: 1,
        timestamp: 1001,
        actorName: '阿明',
        type: 'HAND_WIN',
        winMethod: 'zimo',
        winners: [{ winnerId: '1', baseFan: 30, patternsSummary: ['混一色', '對對胡'] }],
      },
      {
        id: 'r2',
        sessionId: 's1',
        seq: 2,
        timestamp: 1002,
        actorName: '阿強',
        type: 'HAND_WIN',
        winMethod: 'discard',
        loserId: '2',
        winners: [{ winnerId: '1', baseFan: 10, patternsSummary: ['混一色'] }],
      },
    ];

    const e2: RoundEvent[] = [
      {
        id: 'r3',
        sessionId: 's2',
        seq: 1,
        timestamp: 3001,
        actorName: '阿玲',
        type: 'HAND_WIN',
        winMethod: 'discard',
        loserId: '1',
        winners: [{ winnerId: '3', baseFan: 40, patternsSummary: ['嚦咕嚦咕'] }],
      },
    ];

    const stats = computePlayerLifetimeStats([s1, s2], { s1: e1, s2: e2 });
    const ming = stats.find((p) => p.playerName === '阿明')!;
    const keung = stats.find((p) => p.playerName === '阿強')!;
    const ling = stats.find((p) => p.playerName === '阿玲')!;

    expect(ming.gamesPlayed).toBe(2);
    expect(ming.totalHandsWon).toBe(2);
    expect(ming.zimoCount).toBe(1);
    expect(ming.discardWinCount).toBe(1);
    expect(ming.discardLossCount).toBe(1);
    expect(ming.highestFan).toBe(30);
    expect(ming.favoritePatternZh).toBe('混一色');

    expect(keung.discardLossCount).toBe(1);
    expect(ling.highestFan).toBe(40);
    // Net sum across all 4 players across all sessions must be 0
    const totalNet = stats.reduce((s, x) => s + x.netTotal, 0);
    expect(totalNet).toBe(0);
  });
});
