import type {
  HandDecomposition,
  HandInput,
  Meld,
  ParsedMeld,
  RulesetMode,
  TileId,
  WaitAnalysis,
  WaitKind,
} from './types';
import {
  HONOR_TILES,
  ORPHAN_TILES,
  REGULAR_TILES,
  REGULAR_TILE_INDEX,
  isFlower,
  isValidTileId,
  sortTiles,
} from './tiles';

export interface SpecialHandOptions {
  liku?: boolean;
  thirteenOrphans?: boolean;
  sixteenUnrelated?: boolean;
}

function indexToTile(idx: number): TileId {
  return REGULAR_TILES[idx];
}

function tileToIndex(tile: TileId): number {
  const idx = REGULAR_TILE_INDEX.get(tile);
  if (idx === undefined) {
    throw new Error(`Expected regular tile, got ${tile}`);
  }
  return idx;
}

function convertExposedMeld(meld: Meld): ParsedMeld {
  if (meld.type === 'chow') {
    return { kind: 'chow', tiles: sortTiles(meld.tiles), isConcealed: false };
  }
  if (meld.type === 'pong') {
    return { kind: 'pong', tiles: [...meld.tiles], isConcealed: false };
  }
  if (meld.type === 'kong_exposed') {
    return {
      kind: 'kong',
      tiles: [...meld.tiles],
      isConcealed: false,
      isDeclaredKong: true,
    };
  }
  return {
    kind: 'kong',
    tiles: [...meld.tiles],
    isConcealed: true,
    isDeclaredKong: true,
  };
}

export function validateHandTileCounts(input: HandInput): {
  valid: boolean;
  error?: string;
  isFlowerWin: boolean;
} {
  // Check flowers validity & uniqueness
  const seenFlowers = new Set<string>();
  for (const f of input.flowers) {
    if (!isValidTileId(f) || !isFlower(f)) {
      return { valid: false, error: `無效花牌：${f}`, isFlowerWin: false };
    }
    if (seenFlowers.has(f)) {
      return { valid: false, error: `花牌重複：${f}`, isFlowerWin: false };
    }
    seenFlowers.add(f);
  }

  // Count all regular tiles and verify <= 4 per tile
  const counts = new Uint8Array(34);
  for (const t of input.concealedTiles) {
    if (!isValidTileId(t) || isFlower(t)) {
      return { valid: false, error: `手牌包含無效牌或花牌：${t}`, isFlowerWin: false };
    }
    const idx = tileToIndex(t);
    counts[idx] += 1;
    if (counts[idx] > 4) {
      return {
        valid: false,
        error: `同一款牌（${t}）最多只能有 4 隻`,
        isFlowerWin: false,
      };
    }
  }

  for (const meld of input.exposedMelds) {
    const expectedLen = meld.type === 'kong_exposed' || meld.type === 'kong_concealed' ? 4 : 3;
    if (meld.tiles.length !== expectedLen) {
      return {
        valid: false,
        error: `副露張數不符（${meld.type} 需 ${expectedLen} 隻）`,
        isFlowerWin: false,
      };
    }
    for (const t of meld.tiles) {
      if (!isValidTileId(t) || isFlower(t)) {
        return { valid: false, error: `副露包含無效牌：${t}`, isFlowerWin: false };
      }
      const idx = tileToIndex(t);
      counts[idx] += 1;
      if (counts[idx] > 4) {
        return {
          valid: false,
          error: `同一款牌（${t}）合計不可超過 4 隻`,
          isFlowerWin: false,
        };
      }
    }
  }

  // Flower wins (八仙過海 / 七搶一) bypass standard formed hand check in TW/HK
  if (input.contextFlags.eightFlowers || input.contextFlags.sevenRobOne) {
    return { valid: true, isFlowerWin: true };
  }

  const targetCount = input.mode === 'hk' ? 14 : 17;
  const logicalCount = input.concealedTiles.length + input.exposedMelds.length * 3;
  if (logicalCount !== targetCount) {
    return {
      valid: false,
      error: `${input.mode === 'hk' ? '港麻' : '台麻'}胡牌需 ${targetCount} 張（每組槓計 3 張），現時共 ${logicalCount} 張`,
      isFlowerWin: false,
    };
  }

  if (input.winningTile && !input.concealedTiles.includes(input.winningTile)) {
    return {
      valid: false,
      error: `指定的胡牌張（${input.winningTile}）不在手牌中`,
      isFlowerWin: false,
    };
  }

  return { valid: true, isFlowerWin: false };
}

interface RawMeld {
  kind: 'chow' | 'pong';
  indices: [number, number, number];
}

function solveStandardMelds(
  counts: Uint8Array,
  neededMelds: number,
  startIdx: number,
  allowTripletAtStart: boolean,
  acc: RawMeld[],
  results: RawMeld[][]
): void {
  if (acc.length === neededMelds) {
    results.push([...acc]);
    return;
  }

  let i = startIdx;
  while (i < 34 && counts[i] === 0) {
    i++;
    allowTripletAtStart = true;
  }
  if (i >= 34) return;

  // Triplet at i (must come before chow at the same i to guarantee unique multiset generation)
  if (allowTripletAtStart && counts[i] >= 3) {
    counts[i] -= 3;
    acc.push({ kind: 'pong', indices: [i, i, i] });
    solveStandardMelds(counts, neededMelds, i, true, acc, results);
    acc.pop();
    counts[i] += 3;
  }

  // Chow starting at i (only number suits 0..26, rank 1..7 -> pos % 9 <= 6)
  if (i < 27 && i % 9 <= 6 && counts[i + 1] > 0 && counts[i + 2] > 0) {
    counts[i] -= 1;
    counts[i + 1] -= 1;
    counts[i + 2] -= 1;
    acc.push({ kind: 'chow', indices: [i, i + 1, i + 2] });
    // After choosing a chow at i, disallow triplet at the same i to avoid duplicates
    solveStandardMelds(counts, neededMelds, i, false, acc, results);
    acc.pop();
    counts[i] += 1;
    counts[i + 1] += 1;
    counts[i + 2] += 1;
  }
}

function canFormStandardMelds(counts: Uint8Array, neededMelds: number, startIdx: number): boolean {
  if (neededMelds === 0) return true;
  let i = startIdx;
  while (i < 34 && counts[i] === 0) i++;
  if (i >= 34) return false;

  if (counts[i] >= 3) {
    counts[i] -= 3;
    if (canFormStandardMelds(counts, neededMelds - 1, i)) {
      counts[i] += 3;
      return true;
    }
    counts[i] += 3;
  }

  if (i < 27 && i % 9 <= 6 && counts[i + 1] > 0 && counts[i + 2] > 0) {
    counts[i] -= 1;
    counts[i + 1] -= 1;
    counts[i + 2] -= 1;
    if (canFormStandardMelds(counts, neededMelds - 1, i)) {
      counts[i] += 1;
      counts[i + 1] += 1;
      counts[i + 2] += 1;
      return true;
    }
    counts[i] += 1;
    counts[i + 1] += 1;
    counts[i + 2] += 1;
  }

  return false;
}

function canWinStandardCounts(counts: Uint8Array, neededMelds: number): boolean {
  for (let p = 0; p < 34; p++) {
    if (counts[p] >= 2) {
      counts[p] -= 2;
      const ok = canFormStandardMelds(counts, neededMelds, 0);
      counts[p] += 2;
      if (ok) return true;
    }
  }
  return false;
}

function buildCounts(tiles: readonly TileId[]): Uint8Array {
  const counts = new Uint8Array(34);
  for (const t of tiles) {
    counts[tileToIndex(t)] += 1;
  }
  return counts;
}

function checkThirteenOrphans(
  counts: Uint8Array,
  mode: RulesetMode
): { pairTile: TileId; extraMeld?: ParsedMeld } | null {
  const orphanIndices = ORPHAN_TILES.map(tileToIndex);
  for (const idx of orphanIndices) {
    if (counts[idx] < 1) return null;
  }

  const remaining = new Uint8Array(counts);
  for (const idx of orphanIndices) {
    remaining[idx] -= 1;
  }

  if (mode === 'hk') {
    for (let i = 0; i < 34; i++) {
      if (remaining[i] === 1 && orphanIndices.includes(i)) {
        return { pairTile: indexToTile(i) };
      }
    }
    return null;
  }

  // TW 17-tile 十三么: remaining has 4 tiles = 1 orphan matching for pair + 1 concealed meld of 3 tiles
  for (const pairIdx of orphanIndices) {
    if (remaining[pairIdx] >= 1) {
      remaining[pairIdx] -= 1;
      const meldSolutions: RawMeld[][] = [];
      solveStandardMelds(remaining, 1, 0, true, [], meldSolutions);
      remaining[pairIdx] += 1;
      if (meldSolutions.length > 0) {
        const m = meldSolutions[0][0];
        return {
          pairTile: indexToTile(pairIdx),
          extraMeld: {
            kind: m.kind,
            tiles: m.indices.map(indexToTile),
            isConcealed: true,
          },
        };
      }
    }
  }
  return null;
}

function checkLikuLiku(
  counts: Uint8Array
): Array<{ tripletTile: TileId; pairs: TileId[][] }> {
  const results: Array<{ tripletTile: TileId; pairs: TileId[][] }> = [];
  for (let t = 0; t < 34; t++) {
    if (counts[t] >= 3) {
      counts[t] -= 3;
      let allEven = true;
      const pairs: TileId[][] = [];
      for (let i = 0; i < 34; i++) {
        if (counts[i] % 2 !== 0) {
          allEven = false;
          break;
        }
        const pairCount = counts[i] / 2;
        for (let k = 0; k < pairCount; k++) {
          const tile = indexToTile(i);
          pairs.push([tile, tile]);
        }
      }
      counts[t] += 3;
      if (allEven && pairs.length === 7) {
        results.push({ tripletTile: indexToTile(t), pairs });
      }
    }
  }
  return results;
}

function checkSixteenUnrelated(counts: Uint8Array): { pairTile: TileId } | null {
  for (const h of HONOR_TILES) {
    if (counts[tileToIndex(h)] < 1) return null;
  }

  let pairTile: TileId | null = null;
  for (let i = 0; i < 34; i++) {
    if (counts[i] > 2) return null;
    if (counts[i] === 2) {
      if (pairTile !== null) return null;
      pairTile = indexToTile(i);
    }
  }
  if (!pairTile) return null;

  // Check each number suit has exactly 3 distinct ranks with pairwise distance >= 3
  for (let suitOffset = 0; suitOffset < 27; suitOffset += 9) {
    const ranks: number[] = [];
    for (let r = 0; r < 9; r++) {
      if (counts[suitOffset + r] > 0) ranks.push(r + 1);
    }
    if (ranks.length !== 3) return null;
    if (ranks[1] - ranks[0] < 3 || ranks[2] - ranks[1] < 3) return null;
  }

  return { pairTile };
}

function getWaitKindForMeld(meld: RawMeld, winIdx: number): WaitKind {
  if (meld.kind === 'pong') return 'dual_pong';
  const [a, b, c] = meld.indices;
  if (winIdx === b) return 'closed';
  const rankA = (a % 9) + 1;
  const rankC = (c % 9) + 1;
  if ((winIdx === a && rankC === 9) || (winIdx === c && rankA === 1)) {
    return 'edge';
  }
  return 'open';
}

export function findWaitingTiles(
  concealedWithoutWin: TileId[],
  exposedMelds: Meld[],
  mode: RulesetMode,
  allowSpecials: SpecialHandOptions = {}
): TileId[] {
  const totalMeldsNeeded = mode === 'hk' ? 4 : 5;
  const neededConcealedMelds = totalMeldsNeeded - exposedMelds.length;
  if (neededConcealedMelds < 0) return [];

  const totalCounts = buildCounts(concealedWithoutWin);
  for (const m of exposedMelds) {
    for (const t of m.tiles) {
      totalCounts[tileToIndex(t)] += 1;
    }
  }
  const concealedCounts = buildCounts(concealedWithoutWin);
  const waits: TileId[] = [];

  for (let idx = 0; idx < 34; idx++) {
    if (totalCounts[idx] >= 4) continue;
    concealedCounts[idx] += 1;

    let wins = canWinStandardCounts(concealedCounts, neededConcealedMelds);

    if (!wins && exposedMelds.length === 0) {
      if (mode === 'hk' || allowSpecials.thirteenOrphans) {
        if (checkThirteenOrphans(concealedCounts, mode)) wins = true;
      }
      if (!wins && mode === 'tw' && allowSpecials.liku) {
        if (checkLikuLiku(concealedCounts).length > 0) wins = true;
      }
      if (!wins && mode === 'tw' && allowSpecials.sixteenUnrelated) {
        if (checkSixteenUnrelated(concealedCounts)) wins = true;
      }
    }

    concealedCounts[idx] -= 1;
    if (wins) waits.push(indexToTile(idx));
  }

  return waits;
}

export function analyzeWait(
  input: HandInput,
  decomp: HandDecomposition,
  allowSpecials: SpecialHandOptions = {}
): WaitAnalysis {
  if (!input.winningTile) {
    return {
      waitKind: decomp.shape === 'standard' ? 'unknown' : 'special',
      waitTiles: [],
      isTrueSingleWait: false,
      isFakeSingleWait: false,
    };
  }

  const remaining = [...input.concealedTiles];
  const rmIdx = remaining.indexOf(input.winningTile);
  if (rmIdx >= 0) remaining.splice(rmIdx, 1);

  const waitTiles = findWaitingTiles(remaining, input.exposedMelds, input.mode, {
    liku: allowSpecials.liku ?? true,
    thirteenOrphans: allowSpecials.thirteenOrphans ?? true,
    sixteenUnrelated: allowSpecials.sixteenUnrelated ?? false,
  });

  let waitKind: WaitKind = decomp.waitAnalysis.waitKind;
  if (waitKind === 'unknown' && decomp.shape === 'standard') {
    if (decomp.pair[0] === input.winningTile && decomp.winningTileGroup !== 'meld') {
      waitKind = 'pair';
    }
  }

  const isTrueSingleWait =
    waitTiles.length === 1 && waitTiles[0] === input.winningTile;
  const isSingleShapedWait =
    waitKind === 'pair' || waitKind === 'closed' || waitKind === 'edge';
  const isFakeSingleWait = !isTrueSingleWait && waitTiles.length > 1 && isSingleShapedWait;

  return {
    waitKind,
    waitTiles,
    isTrueSingleWait,
    isFakeSingleWait,
  };
}

export function decomposeHand(
  input: HandInput,
  options: SpecialHandOptions = {}
): HandDecomposition[] {
  const validation = validateHandTileCounts(input);
  if (!validation.valid) return [];

  const exposedParsed = input.exposedMelds.map(convertExposedMeld);
  if (validation.isFlowerWin) {
    return [
      {
        shape: 'flower_win',
        melds: exposedParsed,
        pair: [],
        waitAnalysis: {
          waitKind: 'special',
          waitTiles: [],
          isTrueSingleWait: false,
          isFakeSingleWait: false,
        },
      },
    ];
  }

  const allowLiku = options.liku ?? (input.mode === 'tw');
  const allowThirteenOrphans = options.thirteenOrphans ?? true;
  const allowSixteenUnrelated = options.sixteenUnrelated ?? false;

  const totalMeldsNeeded = input.mode === 'hk' ? 4 : 5;
  const neededConcealedMelds = totalMeldsNeeded - input.exposedMelds.length;
  const counts = buildCounts(input.concealedTiles);
  const results: HandDecomposition[] = [];
  const seenSignatures = new Set<string>();

  // Precompute waiting tiles once per input for speed
  let cachedWaitTiles: TileId[] | null = null;
  const getWaitTilesOnce = (): TileId[] => {
    if (cachedWaitTiles !== null) return cachedWaitTiles;
    if (!input.winningTile) {
      cachedWaitTiles = [];
      return cachedWaitTiles;
    }
    const rem = [...input.concealedTiles];
    const idx = rem.indexOf(input.winningTile);
    if (idx >= 0) rem.splice(idx, 1);
    cachedWaitTiles = findWaitingTiles(rem, input.exposedMelds, input.mode, {
      liku: allowLiku,
      thirteenOrphans: allowThirteenOrphans,
      sixteenUnrelated: allowSixteenUnrelated,
    });
    return cachedWaitTiles;
  };

  // 1. Standard N melds + 1 pair
  const winIdx = input.winningTile ? tileToIndex(input.winningTile) : null;
  for (let p = 0; p < 34; p++) {
    if (counts[p] < 2) continue;
    counts[p] -= 2;
    const rawSolutions: RawMeld[][] = [];
    solveStandardMelds(counts, neededConcealedMelds, 0, true, [], rawSolutions);
    counts[p] += 2;

    const pairTile = indexToTile(p);

    for (const rawMelds of rawSolutions) {
      const placements: Array<{ group: 'pair' | 'meld'; meldIdx?: number }> = [];
      if (winIdx === null) {
        placements.push({ group: 'pair' });
      } else {
        if (p === winIdx) placements.push({ group: 'pair' });
        const seenMeldTypes = new Set<string>();
        rawMelds.forEach((rm, idx) => {
          if (rm.indices.includes(winIdx)) {
            const mKey = `${rm.kind}:${rm.indices.join(',')}`;
            if (!seenMeldTypes.has(mKey)) {
              seenMeldTypes.add(mKey);
              placements.push({ group: 'meld', meldIdx: idx });
            }
          }
        });
        if (placements.length === 0) placements.push({ group: 'pair' });
      }

      for (const placement of placements) {
        const concealedParsed: ParsedMeld[] = rawMelds.map((rm, idx) => {
          const completedByDiscard =
            input.winMethod === 'discard' &&
            placement.group === 'meld' &&
            placement.meldIdx === idx &&
            rm.kind === 'pong';
          return {
            kind: rm.kind,
            tiles: rm.indices.map(indexToTile),
            isConcealed: !completedByDiscard,
          };
        });

        const allMelds = [...exposedParsed, ...concealedParsed];
        const sig =
          `std|${pairTile}|` +
          allMelds
            .map((m) => `${m.kind}:${m.isConcealed ? 'C' : 'O'}:${m.tiles.join(',')}`)
            .sort()
            .join('|') +
          `|w:${placement.group}:${placement.meldIdx ?? -1}`;

        if (seenSignatures.has(sig)) continue;
        seenSignatures.add(sig);

        let waitKind: WaitKind = 'unknown';
        if (winIdx !== null) {
          if (placement.group === 'pair') {
            waitKind = 'pair';
          } else if (placement.meldIdx !== undefined) {
            waitKind = getWaitKindForMeld(rawMelds[placement.meldIdx], winIdx);
          }
        }

        const waitTiles = getWaitTilesOnce();
        const isTrueSingleWait =
          winIdx !== null && waitTiles.length === 1 && waitTiles[0] === input.winningTile;
        const isSingleShaped =
          waitKind === 'pair' || waitKind === 'closed' || waitKind === 'edge';
        const isFakeSingleWait =
          winIdx !== null && !isTrueSingleWait && waitTiles.length > 1 && isSingleShaped;

        results.push({
          shape: 'standard',
          melds: allMelds,
          pair: [pairTile, pairTile],
          waitAnalysis: {
            waitKind,
            waitTiles,
            isTrueSingleWait,
            isFakeSingleWait,
          },
          winningTileGroup: placement.group,
          winningMeldIndex:
            placement.meldIdx !== undefined
              ? exposedParsed.length + placement.meldIdx
              : undefined,
        });
      }
    }
  }

  // 2. Special concealed hands
  if (input.exposedMelds.length === 0) {
    if (allowThirteenOrphans) {
      const to = checkThirteenOrphans(counts, input.mode);
      if (to) {
        const waitTiles = getWaitTilesOnce();
        results.push({
          shape: 'thirteen_orphans',
          melds: to.extraMeld ? [to.extraMeld] : [],
          pair: [to.pairTile, to.pairTile],
          waitAnalysis: {
            waitKind: 'special',
            waitTiles,
            isTrueSingleWait: Boolean(input.winningTile && waitTiles.length === 1 && waitTiles[0] === input.winningTile),
            isFakeSingleWait: false,
          },
          winningTileGroup: 'special',
        });
      }
    }

    if (input.mode === 'tw' && allowLiku) {
      const likus = checkLikuLiku(counts);
      for (const liku of likus) {
        const waitTiles = getWaitTilesOnce();
        results.push({
          shape: 'liku_liku',
          melds: [
            {
              kind: 'pong',
              tiles: [liku.tripletTile, liku.tripletTile, liku.tripletTile],
              isConcealed: !(input.winMethod === 'discard' && input.winningTile === liku.tripletTile),
            },
          ],
          pair: liku.pairs[0],
          pairs: liku.pairs,
          waitAnalysis: {
            waitKind: 'special',
            waitTiles,
            isTrueSingleWait: Boolean(input.winningTile && waitTiles.length === 1 && waitTiles[0] === input.winningTile),
            isFakeSingleWait: false,
          },
          winningTileGroup: 'special',
        });
      }
    }

    if (input.mode === 'tw' && allowSixteenUnrelated) {
      const su = checkSixteenUnrelated(counts);
      if (su) {
        const waitTiles = getWaitTilesOnce();
        results.push({
          shape: 'sixteen_unrelated',
          melds: [],
          pair: [su.pairTile, su.pairTile],
          waitAnalysis: {
            waitKind: 'special',
            waitTiles,
            isTrueSingleWait: Boolean(input.winningTile && waitTiles.length === 1 && waitTiles[0] === input.winningTile),
            isFakeSingleWait: false,
          },
          winningTileGroup: 'special',
        });
      }
    }
  }

  return results;
}
