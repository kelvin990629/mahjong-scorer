import { describe, expect, it } from 'vitest';
import { getPresetById } from '../engine/presets';
import {
  calculateHkPayout,
  calculateTwPayout,
  generateHkPayoutTable,
  generateTwPayoutTable,
  getHkBasePoints,
} from '../engine/payout';

describe('payout calculator', () => {
  it('computes half-spicy (半辣上) and full-spicy (全辣上) basic points accurately', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((f) => getHkBasePoints(f, 'half_spicy'))).toEqual([
      1, 2, 4, 8, 16, 24, 32, 48, 64, 96, 128,
    ]);
    expect([5, 6, 7, 8, 9, 10].map((f) => getHkBasePoints(f, 'full_spicy'))).toEqual([
      32, 64, 128, 256, 512, 1024,
    ]);
  });

  it('calculates HK full-gun (全銃) payouts across 五一, 一二蚊, 二五雞', () => {
    const r51 = getPresetById('hk-classic-8')!.config; // 五一 unit=0.5
    const p3 = calculateHkPayout(3, 'discard', r51);
    expect(p3.discarderPays).toBe(16);
    const p3Zimo = calculateHkPayout(3, 'zimo', r51);
    expect(p3Zimo.zimoEachPays).toBe(8);
    expect(p3Zimo.zimoTotal).toBe(24);

    const p8 = calculateHkPayout(8, 'discard', r51);
    expect(p8.discarderPays).toBe(128);
    expect(p8.zimoEachPays).toBe(64);
    expect(p8.zimoTotal).toBe(192);
    expect(p8.baoPays).toBe(192);

    const r12 = { ...r51, hkUnitPerPoint: 1, capFan: 10, limitHandFan: 10 };
    expect(calculateHkPayout(8, 'discard', r12).discarderPays).toBe(256);
    expect(calculateHkPayout(10, 'discard', r12).discarderPays).toBe(512);

    const r25g = { ...r51, hkUnitPerPoint: 0.25, capFan: 10, limitHandFan: 10 };
    expect(calculateHkPayout(8, 'discard', r25g).discarderPays).toBe(64);
    expect(calculateHkPayout(10, 'discard', r25g).discarderPays).toBe(128);
  });

  it('calculates HK half-gun (半銃) payouts cleanly', () => {
    const rHalfGun = {
      ...getPresetById('hk-classic-8')!.config,
      gunMode: 'half_gun' as const,
      hkUnitPerPoint: 1,
    };
    const p8 = calculateHkPayout(8, 'discard', rHalfGun);
    expect(p8.discarderPays).toBe(128);
    expect(p8.otherPlayerPays).toBe(64);
  });

  it('calculates TW base + fan * perFan payouts and generates reference tables', () => {
    const tw = getPresetById('tw-hk-30-80')!.config; // $10 base, $2/fan
    // baseFan 15 + dealerStreak 1 (2*1+1 = 3) = 18 fan -> 10 + 18*2 = 46
    expect(calculateTwPayout(15, tw, 3)).toBe(46);

    const hkTable = generateHkPayoutTable(getPresetById('hk-classic-8')!.config);
    expect(hkTable.find((r) => r.fan === 8)?.discarderPays).toBe(128);

    const twTable = generateTwPayoutTable(tw);
    expect(twTable.find((r) => r.fan === 30)?.amount).toBe(70);
  });
});
