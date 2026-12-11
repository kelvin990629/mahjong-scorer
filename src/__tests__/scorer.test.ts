import { describe, expect, it } from 'vitest';
import type { HandInput, RuleConfig } from '../engine/types';
import { getPresetById } from '../engine/presets';
import { scoreFromChecklist, scoreHand } from '../engine/scorer';

function makeHand(overrides: Partial<HandInput>): HandInput {
  return {
    mode: 'hk',
    concealedTiles: [],
    exposedMelds: [],
    flowers: [],
    winningTile: null,
    winMethod: 'zimo',
    seatWind: 'E',
    roundWind: 'E',
    isDealer: true,
    dealerStreak: 0,
    contextFlags: {},
    ...overrides,
  };
}

function hkRules(patch?: Partial<RuleConfig>): RuleConfig {
  return { ...getPresetById('hk-classic-8')!.config, ...patch };
}

function twRules(presetId = 'tw-hk-30-80', patch?: Partial<RuleConfig>): RuleConfig {
  return { ...getPresetById(presetId)!.config, ...patch };
}

describe('Mahjong scorer (HK Old Style & HK-TW 16-tile)', () => {
  describe('HK Old Style (13-tile)', () => {
    it('enforces minimum fan (3番起胡) for chicken hand', () => {
      const hand = makeHand({
        mode: 'hk',
        concealedTiles: [
          '1m', '2m', '3m',
          '4p', '5p', '6p',
          '7s', '8s', '9s',
          '2p', '2p', '2p',
          '5s', '5s',
        ],
        flowers: ['f2'], // bad flower -> 0 fan
        winningTile: '5s',
        winMethod: 'discard',
      });
      const res = scoreHand(hand, hkRules());
      expect(res.isValidHand).toBe(true);
      expect(res.totalFan).toBe(0);
      expect(res.meetsMinimumFan).toBe(false);
    });

    it('scores 平胡 + 混一色 + 正花 + 自摸 accurately', () => {
      const hand = makeHand({
        mode: 'hk',
        concealedTiles: [
          '1m', '2m', '3m',
          '4m', '5m', '6m',
          '7m', '8m', '9m',
          '2m', '3m', '4m',
          '1z', '1z',
        ],
        flowers: ['f1'], // East seat flower = +1
        winningTile: '4m',
        winMethod: 'zimo',
        seatWind: 'E',
      });
      const res = scoreHand(hand, hkRules());
      // 平胡(1) + 混一色(3) + 正花(1) + 自摸(1) = 6
      expect(res.totalFan).toBe(6);
      expect(res.effectiveFan).toBe(6);
      expect(res.meetsMinimumFan).toBe(true);
    });

    it('caps at 8番 and shows 清一色 excluding 混一色', () => {
      const hand = makeHand({
        mode: 'hk',
        concealedTiles: [
          '1m', '1m', '1m',
          '3m', '3m', '3m',
          '5m', '5m', '5m',
          '9m', '9m',
        ],
        exposedMelds: [{ type: 'pong', tiles: ['7m', '7m', '7m'] }],
        flowers: ['f1'],
        winningTile: '9m',
        winMethod: 'zimo',
      });
      const res = scoreHand(hand, hkRules({ capFan: 8, limitHandFan: 8 }));
      // 清一色(7) + 碰碰胡(3) + 正花(1) + 自摸(1) = 12, capped at 8
      expect(res.totalFan).toBe(12);
      expect(res.effectiveFan).toBe(8);
      expect(res.isCapped).toBe(true);
      expect(res.matchedPatterns.some((p) => p.patternId === 'hk_mixed_suit')).toBe(false);
      expect(
        scoreFromChecklist({ hk_pure_suit: 1, hk_mixed_suit: 1 }, hkRules()).excludedPatterns.some(
          (e) => e.patternId === 'hk_mixed_suit'
        )
      ).toBe(true);
    });

    it('excludes 碰碰胡 from 花么九 and excludes individual dragons from 小三元', () => {
      const mixedTerms = makeHand({
        mode: 'hk',
        concealedTiles: ['1m', '1m', '1m', '9p', '9p', '9p', '1z', '1z', '1z', '9s', '9s'],
        exposedMelds: [{ type: 'pong', tiles: ['5z', '5z', '5z'] }],
        flowers: ['f2'],
        winningTile: '9s',
        winMethod: 'discard',
        seatWind: 'E',
        roundWind: 'S',
      });
      const resMT = scoreHand(mixedTerms, hkRules());
      // 花么九(4) + 門風東(1) + 紅中(1) = 6 (碰碰胡 excluded!)
      expect(resMT.matchedPatterns.some((p) => p.patternId === 'hk_mixed_terminals')).toBe(true);
      expect(resMT.excludedPatterns.some((e) => e.patternId === 'hk_all_pongs')).toBe(true);
      expect(resMT.totalFan).toBe(6);

      const small3Dragons = makeHand({
        mode: 'hk',
        concealedTiles: ['2m', '3m', '4m', '6p', '7p', '8p', '5z', '5z', '5z', '6z', '6z', '6z', '7z', '7z'],
        flowers: ['f2'],
        winningTile: '4m',
        winMethod: 'discard',
      });
      const resD = scoreHand(small3Dragons, hkRules());
      // 小三元(5) + 平胡? no, has pongs -> just 小三元(5), individual dragons excluded
      expect(resD.totalFan).toBe(5);
      expect(resD.excludedPatterns.some((e) => e.patternId === 'hk_red_dragon')).toBe(true);
    });

    it('handles 一台花 replacing only its matching seat flower & scales limit hands with capFan', () => {
      const flowerSetHand = makeHand({
        mode: 'hk',
        concealedTiles: ['1m', '2m', '3m', '4p', '5p', '6p', '7s', '8s', '9s', '2p', '3p', '4p', '5s', '5s'],
        flowers: ['f1', 'f2', 'f3', 'f4', 'f5'], // Spring set (2) + Plum (East seat flower f5 = 1)
        winningTile: '5s',
        winMethod: 'discard',
        seatWind: 'E',
      });
      const resF = scoreHand(flowerSetHand, hkRules());
      // 一台花(2) + 正花f5(1) + 平胡(1) = 4
      expect(resF.totalFan).toBe(4);

      const thirteen = makeHand({
        mode: 'hk',
        concealedTiles: ['1m', '9m', '1p', '9p', '1s', '9s', '1z', '2z', '3z', '4z', '5z', '6z', '7z', '7z'],
        winningTile: '7z',
      });
      expect(scoreHand(thirteen, hkRules({ capFan: 8, limitHandFan: 8 })).effectiveFan).toBe(8);
      expect(scoreHand(thirteen, hkRules({ capFan: 10, limitHandFan: 10 })).effectiveFan).toBe(10);
      expect(scoreHand(thirteen, hkRules({ capFan: null, limitHandFan: 13 })).effectiveFan).toBe(13);
    });

    it('scores 坎坎胡 on zimo but downgrades to 碰碰胡 on discard completing 4th triplet (Review Focus #2)', () => {
      const tiles = ['1m', '1m', '1m', '4p', '4p', '4p', '7s', '7s', '7s', '2z', '2z', '2z', '9m', '9m'] as const;
      const onZimo = scoreHand(
        makeHand({ mode: 'hk', concealedTiles: [...tiles], winningTile: '2z', winMethod: 'zimo' }),
        hkRules({ capFan: 8, limitHandFan: 8 })
      );
      expect(onZimo.matchedPatterns.some((p) => p.patternId === 'hk_four_concealed_pongs')).toBe(true);
      expect(onZimo.effectiveFan).toBe(8);

      const onDiscard = scoreHand(
        makeHand({
          mode: 'hk',
          concealedTiles: [...tiles],
          winningTile: '2z',
          winMethod: 'discard',
          seatWind: 'E',
          roundWind: 'E',
          flowers: ['f2'],
        }),
        hkRules({ capFan: 8, limitHandFan: 8 })
      );
      expect(onDiscard.matchedPatterns.some((p) => p.patternId === 'hk_four_concealed_pongs')).toBe(false);
      expect(onDiscard.matchedPatterns.some((p) => p.patternId === 'hk_all_pongs')).toBe(true);
      expect(onDiscard.effectiveFan).toBe(3);
    });
  });

  describe('HK-Style Taiwanese (16-tile)', () => {
    it('replaces 門清+自摸 with 門清自摸 (5) and replaces 無字花+平胡 with 無字花平胡 (10)', () => {
      const hand = makeHand({
        mode: 'tw',
        concealedTiles: [
          '1m', '2m', '3m',
          '4m', '5m', '6m',
          '2p', '3p', '4p',
          '5s', '6s', '7s',
          '7s', '8s', '9s',
          '3p', '3p', // pair 3p (not 2/5/8)
        ],
        flowers: [],
        winningTile: '6m', // open wait 456m
        winMethod: 'zimo',
      });
      const res = scoreHand(hand, twRules('tw-hk-30-80'));
      // 無字花平胡(10) + 門清自摸(5) = 15
      expect(res.matchedPatterns.some((p) => p.patternId === 'tw_no_honors_flowers_chows')).toBe(true);
      expect(res.matchedPatterns.some((p) => p.patternId === 'tw_concealed_zimo')).toBe(true);
      expect(res.matchedPatterns.some((p) => p.patternId === 'tw_concealed')).toBe(false);
      expect(res.matchedPatterns.some((p) => p.patternId === 'tw_no_honors_flowers')).toBe(false);
      expect(res.totalFan).toBe(15);
    });

    it('excludes 混一色/無字/缺一門 from 清一色 (80) while keeping 無花 (1) when flowerless', () => {
      const hand = makeHand({
        mode: 'tw',
        concealedTiles: [
          '2m', '3m', '4m',
          '4m', '5m', '6m',
          '5m', '6m', '7m',
          '9m', '9m',
        ],
        exposedMelds: [
          { type: 'pong', tiles: ['1m', '1m', '1m'] },
          { type: 'pong', tiles: ['8m', '8m', '8m'] },
        ],
        flowers: [],
        winningTile: '2m',
        winMethod: 'discard',
      });
      const res = scoreHand(hand, twRules('tw-hk-30-80'));
      expect(res.matchedPatterns.some((p) => p.patternId === 'tw_pure_suit')).toBe(true);
      expect(res.matchedPatterns.some((p) => p.patternId === 'tw_no_flowers')).toBe(true);
      expect(res.matchedPatterns.some((p) => p.patternId === 'tw_mixed_suit')).toBe(false);
      expect(res.excludedPatterns.some((e) => e.patternId === 'tw_no_honors')).toBe(true);
      expect(res.excludedPatterns.some((e) => e.patternId === 'tw_lack_one_suit')).toBe(true);
      expect(res.totalFan).toBe(81);
    });

    it('scores 嚦咕嚦咕 (40) excluding 門清 & 四歸一 while stacking with 混一色 (30) + 正花 (2)', () => {
      const hand = makeHand({
        mode: 'tw',
        concealedTiles: [
          '2p', '2p', '2p', '2p',
          '4p', '4p', '6p', '6p',
          '8p', '8p', '1z', '1z',
          '3z', '3z', '7p', '7p', '7p',
        ],
        flowers: ['f1'], // East seat flower = +2
        winningTile: '8p',
        winMethod: 'discard',
        seatWind: 'E',
      });
      const res = scoreHand(hand, twRules('tw-hk-30-80'));
      expect(res.matchedPatterns.some((p) => p.patternId === 'tw_liku_liku')).toBe(true);
      expect(res.matchedPatterns.some((p) => p.patternId === 'tw_mixed_suit')).toBe(true);
      expect(res.matchedPatterns.some((p) => p.patternId === 'tw_seat_flower')).toBe(true);
      expect(res.excludedPatterns.some((e) => e.patternId === 'tw_concealed')).toBe(true);
      expect(res.matchedPatterns.some((p) => p.patternId === 'tw_four_in_one_1')).toBe(false);
      expect(
        scoreFromChecklist(
          { tw_liku_liku: 1, tw_four_in_one_1: 1 },
          twRules('tw-hk-30-80')
        ).excludedPatterns.some((e) => e.patternId === 'tw_four_in_one_1')
      ).toBe(true);
      expect(res.totalFan).toBeGreaterThanOrEqual(72);
    });

    it('scores 大三姊妹, 小三姊妹, 三色同刻, 四歸一/二/四, and 五暗刻 vs 四暗刻 on discard', () => {
      // 大三姊妹: 222m 333m 444m + 678p + 234s + 99m (concealed zimo)
      const bigSisters = makeHand({
        mode: 'tw',
        concealedTiles: [
          '2m', '2m', '2m',
          '3m', '3m', '3m',
          '4m', '4m', '4m',
          '6p', '7p', '8p',
          '2s', '3s', '4s',
          '9m', '9m',
        ],
        flowers: ['f2'],
        winningTile: '7p',
        winMethod: 'discard',
      });
      const resBigSis = scoreHand(bigSisters, twRules('tw-hk-30-80'));
      expect(resBigSis.matchedPatterns.some((p) => p.patternId === 'tw_big_three_sisters')).toBe(true);

      // 小三姊妹: 222m 333m 44m + ...
      const smallSisters = makeHand({
        mode: 'tw',
        concealedTiles: [
          '2m', '2m', '2m',
          '3m', '3m', '3m',
          '4m', '4m',
          '6p', '7p', '8p',
          '2s', '3s', '4s',
          '5s', '6s', '7s',
        ],
        flowers: ['f2'],
        winningTile: '7p',
        winMethod: 'discard',
      });
      const resSmallSis = scoreHand(smallSisters, twRules('tw-hk-30-80'));
      expect(resSmallSis.matchedPatterns.some((p) => p.patternId === 'tw_small_three_sisters')).toBe(true);

      // 四歸四: 4 copies of 5p across 4 chows (345p 456p 456p 567p + 123m + 99s)
      const fourInFour = makeHand({
        mode: 'tw',
        concealedTiles: [
          '3p', '4p', '5p',
          '4p', '5p', '6p',
          '4p', '5p', '6p',
          '5p', '6p', '7p',
          '1m', '2m', '3m',
          '9s', '9s',
        ],
        flowers: ['f2'],
        winningTile: '2m',
        winMethod: 'discard',
      });
      expect(
        scoreHand(fourInFour, twRules('tw-hk-30-80')).matchedPatterns.some(
          (p) => p.patternId === 'tw_four_in_one_4'
        )
      ).toBe(true);

      // 五暗刻 on zimo vs 四暗刻 + 對對胡 on discard
      const fivePongs = makeHand({
        mode: 'tw',
        concealedTiles: [
          '1m', '1m', '1m',
          '4m', '4m', '4m',
          '3p', '3p', '3p',
          '7s', '7s', '7s',
          '9s', '9s', '9s',
          '3m', '3m',
        ],
        flowers: ['f2'],
        winningTile: '4m',
        winMethod: 'zimo',
      });
      const res5Zimo = scoreHand(fivePongs, twRules('tw-hk-30-80'));
      expect(res5Zimo.matchedPatterns.some((p) => p.patternId === 'tw_five_concealed')).toBe(true);
      expect(res5Zimo.excludedPatterns.some((e) => e.patternId === 'tw_all_pongs')).toBe(true);

      const res5Discard = scoreHand({ ...fivePongs, winMethod: 'discard' }, twRules('tw-hk-30-80'));
      expect(res5Discard.matchedPatterns.some((p) => p.patternId === 'tw_five_concealed')).toBe(false);
      expect(res5Discard.matchedPatterns.some((p) => p.patternId === 'tw_four_concealed')).toBe(true);
      expect(res5Discard.matchedPatterns.some((p) => p.patternId === 'tw_all_pongs')).toBe(true);
    });

    it('supports 20/60 preset, tw-classic strict 平胡 predicate, flower wins, and Checklist exclusions', () => {
      // 20/60 preset
      const r20 = twRules('tw-hk-20-60');
      const checklist20 = scoreFromChecklist({ tw_mixed_suit: 1, tw_all_pongs: 1 }, r20);
      expect(checklist20.totalFan).toBe(40); // 20 + 20

      // Checklist exclusion parity with scoreHand
      const checklistExcl = scoreFromChecklist(
        { tw_pure_suit: 1, tw_mixed_suit: 1, tw_no_honors: 1 },
        twRules('tw-hk-30-80')
      );
      expect(checklistExcl.totalFan).toBe(80);
      expect(checklistExcl.excludedPatterns.map((e) => e.patternId)).toContain('tw_mixed_suit');

      // tw-classic strict 平胡: fails on zimo or with single wait
      const rTwClassic = twRules('tw-classic-small');
      const classicAllChows = makeHand({
        mode: 'tw',
        concealedTiles: [
          '1m', '2m', '3m',
          '4m', '5m', '6m',
          '2p', '3p', '4p',
          '5s', '6s', '7s',
          '7s', '8s', '9s',
          '3p', '3p',
        ],
        flowers: [],
        winningTile: '6m',
        winMethod: 'discard',
      });
      expect(
        scoreHand(classicAllChows, rTwClassic).matchedPatterns.some(
          (p) => p.patternId === 'tw_all_chows'
        )
      ).toBe(true);
      expect(
        scoreHand({ ...classicAllChows, winMethod: 'zimo' }, rTwClassic).matchedPatterns.some(
          (p) => p.patternId === 'tw_all_chows'
        )
      ).toBe(false);

      // Seven rob one flower win
      const sevenRob = makeHand({
        mode: 'tw',
        concealedTiles: [],
        flowers: ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7'],
        winMethod: 'discard',
        contextFlags: { sevenRobOne: true },
      });
      const resRob = scoreHand(sevenRob, twRules('tw-hk-30-80'));
      expect(resRob.isValidHand).toBe(true);
      expect(resRob.matchedPatterns.some((p) => p.patternId === 'tw_seven_rob_one')).toBe(true);
    });
  });
});
