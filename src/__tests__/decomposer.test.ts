import { describe, expect, it } from 'vitest';
import type { HandInput, TileId } from '../engine/types';
import {
  analyzeWait,
  decomposeHand,
  findWaitingTiles,
  validateHandTileCounts,
} from '../engine/decomposer';

function makeInput(overrides: Partial<HandInput>): HandInput {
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

describe('hand decomposer & wait analyzer', () => {
  it('validates tile counts including kong normalization and rejects >4 identical tiles', () => {
    const hkValidWithKongs = makeInput({
      mode: 'hk',
      concealedTiles: ['1m', '1m', '1m', '2p', '2p', '2p', '9s', '9s'],
      exposedMelds: [
        { type: 'kong_exposed', tiles: ['3m', '3m', '3m', '3m'] },
        { type: 'kong_concealed', tiles: ['5z', '5z', '5z', '5z'] },
      ],
    });
    expect(validateHandTileCounts(hkValidWithKongs)).toEqual({
      valid: true,
      isFlowerWin: false,
    });

    const twValidWithKong = makeInput({
      mode: 'tw',
      concealedTiles: ['1m', '2m', '3m', '4p', '5p', '6p', '7s', '8s', '9s', '2p', '2p', '2p', '6z', '6z'],
      exposedMelds: [{ type: 'kong_concealed', tiles: ['7z', '7z', '7z', '7z'] }],
    });
    expect(validateHandTileCounts(twValidWithKong)).toEqual({
      valid: true,
      isFlowerWin: false,
    });

    // Review Focus #1: 5 copies of 1m must be rejected immediately
    const fiveCopies = makeInput({
      mode: 'hk',
      concealedTiles: ['1m', '1m', '1m', '1m', '1m', '2m', '3m', '4m', '5m', '6m', '7m', '8m', '9m', '9m'],
    });
    const res = validateHandTileCounts(fiveCopies);
    expect(res.valid).toBe(false);
    expect(res.error).toBeDefined();

    // Flower win bypasses formed hand check
    const flowerWin = makeInput({
      mode: 'tw',
      concealedTiles: [],
      flowers: ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8'],
      contextFlags: { eightFlowers: true },
    });
    expect(validateHandTileCounts(flowerWin)).toEqual({
      valid: true,
      isFlowerWin: true,
    });
  });

  it('enumerates both chow and pong decompositions for ambiguous hands (111222333m)', () => {
    const input = makeInput({
      mode: 'hk',
      concealedTiles: ['1m', '1m', '1m', '2m', '2m', '2m', '3m', '3m', '3m', '5p', '5p', '7s', '8s', '9s'],
      winningTile: '9s',
    });
    const decomps = decomposeHand(input);
    const hasAllPongsInM = decomps.some(
      (d) => d.melds.filter((m) => m.kind === 'pong').length === 3
    );
    const hasAllChows = decomps.some((d) => d.melds.every((m) => m.kind === 'chow'));
    expect(hasAllPongsInM).toBe(true);
    expect(hasAllChows).toBe(true);
  });

  it('marks discard-completed triplet as not concealed (Review Focus #2)', () => {
    const baseTiles: TileId[] = [
      '2m', '2m', '2m',
      '3p', '3p', '3p',
      '4s', '4s', '4s',
      '5z', '5z', '5z',
      '9m', '9m',
    ];
    const discardDecomps = decomposeHand(
      makeInput({
        mode: 'hk',
        concealedTiles: baseTiles,
        winningTile: '5z',
        winMethod: 'discard',
      })
    );
    expect(discardDecomps.length).toBeGreaterThan(0);
    const bestDiscard = discardDecomps.find((d) => d.shape === 'standard')!;
    const dragonMeld = bestDiscard.melds.find((m) => m.tiles[0] === '5z')!;
    expect(dragonMeld.isConcealed).toBe(false);

    const zimoDecomps = decomposeHand(
      makeInput({
        mode: 'hk',
        concealedTiles: baseTiles,
        winningTile: '5z',
        winMethod: 'zimo',
      })
    );
    const bestZimo = zimoDecomps.find((d) => d.shape === 'standard')!;
    const zimoDragon = bestZimo.melds.find((m) => m.tiles[0] === '5z')!;
    expect(zimoDragon.isConcealed).toBe(true);
  });

  it('distinguishes 真獨 vs 假獨 vs multi-wait accurately (Review Focus #2)', () => {
    // True closed wait on 5m: 4m + 6m waiting ONLY on 5m
    const trueSingle = makeInput({
      mode: 'tw',
      concealedTiles: [
        '1m', '2m', '3m',
        '4m', '5m', '6m',
        '2p', '3p', '4p',
        '6s', '7s', '8s',
        '1z', '1z', '1z',
        '9p', '9p',
      ],
      winningTile: '5m',
      winMethod: 'discard',
    });
    const td = decomposeHand(trueSingle).find(
      (d) => d.waitAnalysis.waitKind === 'closed'
    )!;
    expect(td).toBeDefined();
    expect(td.waitAnalysis.waitTiles).toEqual(['5m']);
    expect(td.waitAnalysis.isTrueSingleWait).toBe(true);
    expect(td.waitAnalysis.isFakeSingleWait).toBe(false);

    // Multi-wait 23456m waiting on 1m, 4m, 7m or 2m/5m (here 1234m + 4m = waiting on 1m & 4m)
    // Hand without winning tile: 1m 2m 3m 2p 3p 4p 6s 7s 8s 5z 5z 5z 4m (waiting on 1m and 4m!)
    // Actually: 123m + 4m pair wait -> wait tiles are 1m and 4m (both win!)
    const fakeSingle = makeInput({
      mode: 'tw',
      concealedTiles: [
        '1m', '2m', '3m', '4m', '4m',
        '2p', '3p', '4p',
        '5p', '6p', '7p',
        '6s', '7s', '8s',
        '5z', '5z', '5z',
      ],
      winningTile: '4m',
      winMethod: 'discard',
    });
    const waitList = findWaitingTiles(
      ['1m', '2m', '3m', '4m', '2p', '3p', '4p', '5p', '6p', '7p', '6s', '7s', '8s', '5z', '5z', '5z'],
      [],
      'tw'
    );
    expect(waitList).toEqual(['1m', '4m']);
    const pairDecomp = decomposeHand(fakeSingle).find(
      (d) => d.waitAnalysis.waitKind === 'pair'
    )!;
    const analysis = analyzeWait(fakeSingle, pairDecomp);
    expect(analysis.isTrueSingleWait).toBe(false);
    expect(analysis.isFakeSingleWait).toBe(true);

    // 23456m winning on 3m must not score 真獨 either
    const multiWait23456 = makeInput({
      mode: 'tw',
      concealedTiles: [
        '2m', '3m', '4m', '5m', '6m',
        '1p', '2p', '3p',
        '4s', '5s', '6s',
        '6z', '6z', '6z',
        '9p', '9p', '3m',
      ],
      winningTile: '3m',
      winMethod: 'discard',
    });
    const d23456 = decomposeHand(multiWait23456);
    expect(d23456.some((d) => d.waitAnalysis.isTrueSingleWait)).toBe(false);
  });

  it('decomposes special hands: HK 十三么, TW 嚦咕嚦咕 (including 4-of-a-kind), TW 17-tile 十三么, TW 十六不搭', () => {
    const hk13 = makeInput({
      mode: 'hk',
      concealedTiles: ['1m', '9m', '1p', '9p', '1s', '9s', '1z', '2z', '3z', '4z', '5z', '6z', '7z', '7z'],
      winningTile: '7z',
    });
    expect(decomposeHand(hk13).some((d) => d.shape === 'thirteen_orphans')).toBe(true);

    // Liku Liku with 4 copies of 2p (counts as 2 pairs) + 5 pairs + 1 triplet (5z)
    const twLiku = makeInput({
      mode: 'tw',
      concealedTiles: [
        '2p', '2p', '2p', '2p',
        '4p', '4p', '6p', '6p',
        '8p', '8p', '1z', '1z',
        '3z', '3z', '5z', '5z', '5z',
      ],
      winningTile: '8p',
    });
    expect(
      decomposeHand(twLiku, { liku: true }).some((d) => d.shape === 'liku_liku')
    ).toBe(true);
    expect(
      decomposeHand(twLiku, { liku: false }).some((d) => d.shape === 'liku_liku')
    ).toBe(false);

    // TW 17-tile 十三么: 13 orphans + 1 pair + 1 concealed chow (456p)
    const tw13 = makeInput({
      mode: 'tw',
      concealedTiles: [
        '1m', '9m', '1p', '9p', '1s', '9s',
        '1z', '2z', '3z', '4z', '5z', '6z', '7z',
        '1m', '4p', '5p', '6p',
      ],
      winningTile: '1m',
    });
    expect(
      decomposeHand(tw13, { thirteenOrphans: true }).some(
        (d) => d.shape === 'thirteen_orphans'
      )
    ).toBe(true);

    // TW 十六不搭: 7 honors + 147m + 258p + 369s + 1z pair
    const tw16Unrelated = makeInput({
      mode: 'tw',
      concealedTiles: [
        '1m', '4m', '7m',
        '2p', '5p', '8p',
        '3s', '6s', '9s',
        '1z', '1z', '2z', '3z', '4z', '5z', '6z', '7z',
      ],
      winningTile: '9s',
    });
    expect(
      decomposeHand(tw16Unrelated, { sixteenUnrelated: true }).some(
        (d) => d.shape === 'sixteen_unrelated'
      )
    ).toBe(true);
    expect(
      decomposeHand(tw16Unrelated, { sixteenUnrelated: false }).some(
        (d) => d.shape === 'sixteen_unrelated'
      )
    ).toBe(false);
  });
});
