import type { ParsedMeld, PatternDef, PatternDetectContext, TileId } from '../types';
import {
  DRAGON_TILES,
  FLOWER_PLANT_TILES,
  FLOWER_SEASON_TILES,
  WIND_TILES,
  getSeatFlowerIds,
  getWindTileId,
  isHonor,
  isOrphan,
  isSimple,
  isTerminal,
  parseTile,
} from '../tiles';

function hasFlowerSet(flowers: TileId[], set: readonly TileId[]): boolean {
  return set.every((f) => flowers.includes(f));
}

function getSuitCounts(tiles: readonly TileId[]) {
  const numberSuits = new Set<'m' | 'p' | 's'>();
  let winds = 0;
  let dragons = 0;
  for (const t of tiles) {
    const { suit, rank } = parseTile(t);
    if (suit === 'z') {
      if (rank <= 4) winds++;
      else dragons++;
    } else if (suit !== 'f') {
      numberSuits.add(suit);
    }
  }
  return { numberSuits, winds, dragons, honors: winds + dragons };
}

function hasTripletOrKongOf(ctx: PatternDetectContext, tile: TileId): boolean {
  return ctx.allMelds.some(
    (m) => (m.kind === 'pong' || m.kind === 'kong') && m.tiles[0] === tile
  );
}

function getChowKey(m: ParsedMeld): { suit: 'm' | 'p' | 's'; start: number } | null {
  if (m.kind !== 'chow') return null;
  const p = parseTile(m.tiles[0]);
  if (p.suit === 'z' || p.suit === 'f') return null;
  return { suit: p.suit, start: p.rank };
}

function getPongKey(m: ParsedMeld): { suit: 'm' | 'p' | 's' | 'z'; rank: number } | null {
  if (m.kind !== 'pong' && m.kind !== 'kong') return null;
  const p = parseTile(m.tiles[0]);
  if (p.suit === 'f') return null;
  return { suit: p.suit, rank: p.rank };
}

function countDoubleChowPairs(melds: ParsedMeld[]): number {
  const map = new Map<string, number>();
  for (const m of melds) {
    const ck = getChowKey(m);
    if (!ck) continue;
    const key = `${ck.suit}${ck.start}`;
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  let pairs = 0;
  for (const c of map.values()) {
    pairs += Math.floor(c / 2);
  }
  return pairs;
}

function countFourInOneByType(ctx: PatternDetectContext): {
  type1: number;
  type2: number;
  type4: number;
} {
  if (ctx.decomp.shape !== 'standard') return { type1: 0, type2: 0, type4: 0 };
  const stats = new Map<TileId, { pongs: number; chows: number; pair: number }>();
  const ensure = (t: TileId) => {
    let s = stats.get(t);
    if (!s) {
      s = { pongs: 0, chows: 0, pair: 0 };
      stats.set(t, s);
    }
    return s;
  };
  for (const m of ctx.allMelds) {
    if (m.kind === 'kong') continue; // Declared kongs don't count as 四歸X
    if (m.kind === 'pong') {
      ensure(m.tiles[0]).pongs += 1;
    } else if (m.kind === 'chow') {
      for (const t of m.tiles) ensure(t).chows += 1;
    }
  }
  if (ctx.decomp.pair.length === 2) {
    ensure(ctx.decomp.pair[0]).pair += 1;
  }

  let type1 = 0;
  let type2 = 0;
  let type4 = 0;
  for (const s of stats.values()) {
    if (s.chows === 4) type4++;
    else if (s.chows === 2 && s.pair === 1) type2++;
    else if (s.pongs === 1 && s.chows === 1) type1++;
  }
  return { type1, type2, type4 };
}

function isNonDeclaredAllExposed(ctx: PatternDetectContext): boolean {
  const needed = ctx.input.mode === 'hk' ? 4 : 5;
  return (
    ctx.decomp.shape === 'standard' &&
    ctx.input.exposedMelds.length === needed &&
    ctx.input.exposedMelds.every((m) => m.type !== 'kong_concealed')
  );
}

export const TW_PATTERNS: readonly PatternDef[] = [
  {
    id: 'tw_zimo',
    mode: 'tw',
    category: 'basic',
    nameZh: '自摸',
    nameEn: 'Self-Draw',
    defaultFan: 1,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['5m', '5m'],
    descriptionZh: '自己摸牌食胡。',
    descriptionEn: 'Win by drawing the winning tile yourself.',
    detect: ({ input, decomp }) =>
      input.winMethod === 'zimo' && decomp.shape !== 'flower_win' ? 1 : 0,
  },
  {
    id: 'tw_no_honors',
    mode: 'tw',
    category: 'basic',
    nameZh: '無字',
    nameEn: 'No Honors',
    defaultFan: 1,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['1m', '2m', '3m', '4p', '5p', '6p'],
    descriptionZh: '手牌及副露沒有任何風牌或三元牌。',
    descriptionEn: 'No Wind or Dragon honor tiles in hand.',
    detect: ({ decomp, allRegularTiles }) =>
      decomp.shape !== 'flower_win' &&
      allRegularTiles.length > 0 &&
      allRegularTiles.every((t) => !isHonor(t))
        ? 1
        : 0,
  },
  {
    id: 'tw_no_flowers',
    mode: 'tw',
    category: 'flower',
    nameZh: '無花',
    nameEn: 'No Flowers',
    defaultFan: 1,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['1s', '2s', '3s'],
    descriptionZh: '沒有摸到任何花牌。',
    descriptionEn: 'Win with zero flower tiles.',
    detect: ({ input, decomp }) =>
      decomp.shape !== 'flower_win' && input.flowers.length === 0 ? 1 : 0,
  },
  {
    id: 'tw_no_honors_flowers',
    mode: 'tw',
    category: 'basic',
    nameZh: '無字花',
    nameEn: 'No Honors & No Flowers',
    defaultFan: 5,
    defaultEnabled: true,
    excludes: ['tw_no_honors', 'tw_no_flowers'],
    exampleTiles: ['1m', '2m', '3m', '5p', '5p', '5p'],
    descriptionZh: '同時沒有字牌亦沒有花牌。',
    descriptionEn: 'Win with neither honor tiles nor flowers.',
    exclusionNoteZh: '已包含無字及無花，不另重複計算',
    exclusionNoteEn: 'Replaces No Honors and No Flowers',
    detect: ({ input, decomp, allRegularTiles }) =>
      decomp.shape !== 'flower_win' &&
      input.flowers.length === 0 &&
      allRegularTiles.length > 0 &&
      allRegularTiles.every((t) => !isHonor(t))
        ? 1
        : 0,
  },
  {
    id: 'tw_fake_single_wait',
    mode: 'tw',
    category: 'basic',
    nameZh: '假獨',
    nameEn: 'Pseudo Single Wait',
    defaultFan: 1,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['1m', '2m', '3m', '4m', '4m'],
    descriptionZh: '多面聽牌型中以單吊、卡張或邊張拆法食胡（聽超過一門）。',
    descriptionEn: 'Win on a pair/closed/edge wait decomposition of a multi-wait hand.',
    detect: ({ decomp }) => (decomp.waitAnalysis.isFakeSingleWait ? 1 : 0),
  },
  {
    id: 'tw_true_single_wait',
    mode: 'tw',
    category: 'basic',
    nameZh: '獨獨',
    nameEn: 'True Single Wait',
    defaultFan: 2,
    defaultEnabled: true,
    excludes: ['tw_fake_single_wait'],
    exampleTiles: ['4m', '5m', '6m'],
    descriptionZh: '叫胡時整副牌唯一只聽那一張牌（單吊、卡張或邊張）。',
    descriptionEn: 'Pre-win hand has strictly one winning tile across all decompositions.',
    exclusionNoteZh: '不另計假獨',
    exclusionNoteEn: 'Excludes Pseudo Single Wait',
    detect: ({ decomp }) => (decomp.waitAnalysis.isTrueSingleWait ? 1 : 0),
  },
  {
    id: 'tw_eye_258',
    mode: 'tw',
    category: 'basic',
    nameZh: '將眼',
    nameEn: '2 / 5 / 8 Pair',
    defaultFan: 1,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['2m', '2m', '5p', '5p', '8s', '8s'],
    descriptionZh: '使用 2、5 或 8（萬/筒/索）作將眼。',
    descriptionEn: 'Pair consists of 2, 5, or 8 in any number suit.',
    detect: ({ decomp }) => {
      if (decomp.shape !== 'standard' || decomp.pair.length !== 2) return 0;
      const { suit, rank } = parseTile(decomp.pair[0]);
      if (suit === 'z' || suit === 'f') return 0;
      return rank === 2 || rank === 5 || rank === 8 ? 1 : 0;
    },
  },
  {
    id: 'tw_bad_flower',
    mode: 'tw',
    category: 'flower',
    nameZh: '爛花',
    nameEn: 'Off-Seat Flower',
    defaultFan: 1,
    defaultEnabled: true,
    repeatable: true,
    excludes: [],
    exampleTiles: ['f2', 'f6'],
    descriptionZh: '每隻非本門風對應號碼嘅花牌（正宗台灣小台通常不計）。',
    descriptionEn: 'Each flower not matching your current seat wind.',
    detect: ({ input }) => {
      const seasonSet = hasFlowerSet(input.flowers, FLOWER_SEASON_TILES);
      const plantSet = hasFlowerSet(input.flowers, FLOWER_PLANT_TILES);
      const seatFlowers = getSeatFlowerIds(input.seatWind);
      let count = 0;
      for (const f of input.flowers) {
        if (seatFlowers.includes(f)) continue;
        if (seasonSet && FLOWER_SEASON_TILES.includes(f as (typeof FLOWER_SEASON_TILES)[number])) {
          continue;
        }
        if (plantSet && FLOWER_PLANT_TILES.includes(f as (typeof FLOWER_PLANT_TILES)[number])) {
          continue;
        }
        count++;
      }
      return count;
    },
  },
  {
    id: 'tw_seat_flower',
    mode: 'tw',
    category: 'flower',
    nameZh: '正花',
    nameEn: 'Seat Flower',
    defaultFan: 2,
    defaultEnabled: true,
    repeatable: true,
    excludes: [],
    exampleTiles: ['f1', 'f5'],
    descriptionZh: '每隻與當局門風吻合嘅花牌（東=1、南=2、西=3、北=4）。',
    descriptionEn: 'Each flower matching your current seat wind.',
    detect: ({ input }) => {
      const seasonSet = hasFlowerSet(input.flowers, FLOWER_SEASON_TILES);
      const plantSet = hasFlowerSet(input.flowers, FLOWER_PLANT_TILES);
      const seatFlowers = getSeatFlowerIds(input.seatWind);
      let count = 0;
      for (const sf of seatFlowers) {
        if (!input.flowers.includes(sf)) continue;
        if (seasonSet && FLOWER_SEASON_TILES.includes(sf as (typeof FLOWER_SEASON_TILES)[number])) {
          continue;
        }
        if (plantSet && FLOWER_PLANT_TILES.includes(sf as (typeof FLOWER_PLANT_TILES)[number])) {
          continue;
        }
        count++;
      }
      return count;
    },
  },
  {
    id: 'tw_one_flower_set',
    mode: 'tw',
    category: 'flower',
    nameZh: '一台花',
    nameEn: 'Full Flower Set',
    defaultFan: 10,
    defaultEnabled: true,
    repeatable: true,
    excludes: [],
    exampleTiles: ['f1', 'f2', 'f3', 'f4'],
    descriptionZh: '集齊春夏秋冬或梅蘭菊竹整套 4 隻花牌。',
    descriptionEn: 'Collect all 4 seasons or all 4 plants.',
    exclusionNoteZh: '取代該 4 張花牌之正花及爛花番數',
    exclusionNoteEn: 'Replaces Seat/Off-Seat Flowers inside that 4-flower set',
    detect: ({ input }) => {
      let sets = 0;
      if (hasFlowerSet(input.flowers, FLOWER_SEASON_TILES)) sets++;
      if (hasFlowerSet(input.flowers, FLOWER_PLANT_TILES)) sets++;
      return sets;
    },
  },
  {
    id: 'tw_eight_flowers',
    mode: 'tw',
    category: 'flower',
    nameZh: '八仙過海（兩台花）',
    nameEn: 'All Eight Flowers',
    defaultFan: 40,
    defaultEnabled: true,
    excludes: [
      'tw_one_flower_set',
      'tw_seat_flower',
      'tw_bad_flower',
      'tw_no_flowers',
      'tw_no_honors_flowers',
    ],
    exampleTiles: ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8'],
    descriptionZh: '集齊全部 8 隻花牌可即時食胡（三家皆付）。',
    descriptionEn: 'Collect all 8 flower tiles to win immediately against all 3 opponents.',
    exclusionNoteZh: '不另計一台花、正花及爛花',
    exclusionNoteEn: 'Replaces all other flower bonuses',
    detect: ({ input }) =>
      input.flowers.length === 8 || Boolean(input.contextFlags.eightFlowers) ? 1 : 0,
  },
  {
    id: 'tw_seven_rob_one',
    mode: 'tw',
    category: 'flower',
    nameZh: '七搶一',
    nameEn: 'Seven Rob One',
    defaultFan: 30,
    defaultEnabled: true,
    isContextOnly: true,
    excludes: [
      'tw_one_flower_set',
      'tw_seat_flower',
      'tw_bad_flower',
      'tw_no_flowers',
      'tw_no_honors_flowers',
      'tw_eight_flowers',
    ],
    exampleTiles: ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8'],
    descriptionZh: '持有 7 隻花牌時搶取別家第 8 隻花直接食胡（由被搶者獨付）。',
    descriptionEn: 'Hold 7 flowers and rob the 8th flower; robbed opponent pays.',
    exclusionNoteZh: '不另計其他花牌番數',
    exclusionNoteEn: 'Replaces all other flower bonuses',
    detect: ({ input }) => (input.contextFlags.sevenRobOne ? 1 : 0),
  },
  {
    id: 'tw_concealed',
    mode: 'tw',
    category: 'basic',
    nameZh: '門清',
    nameEn: 'Concealed Hand',
    defaultFan: 3,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['1m', '2m', '3m', '4p', '5p', '6p'],
    descriptionZh: '食胡前無上、碰、明槓（暗槓可）。',
    descriptionEn: 'No chows, pongs, or exposed kongs (concealed kongs allowed).',
    detect: ({ isFullyConcealed, decomp }) =>
      decomp.shape !== 'flower_win' && isFullyConcealed ? 1 : 0,
  },
  {
    id: 'tw_concealed_zimo',
    mode: 'tw',
    category: 'basic',
    nameZh: '門清自摸（一摸三）',
    nameEn: 'Concealed Self-Draw',
    defaultFan: 5,
    defaultEnabled: true,
    excludes: ['tw_concealed', 'tw_zimo'],
    exampleTiles: ['1m', '2m', '3m', '5z', '5z'],
    descriptionZh: '門清兼自摸食胡（港式台牌 5 番；正宗台灣一摸三 3 台）。',
    descriptionEn: 'Fully concealed hand won by self-draw.',
    exclusionNoteZh: '取代門清及自摸，不重複計算',
    exclusionNoteEn: 'Replaces Concealed Hand and Self-Draw',
    detect: ({ input, isFullyConcealed, decomp }) =>
      decomp.shape !== 'flower_win' && isFullyConcealed && input.winMethod === 'zimo' ? 1 : 0,
  },
  {
    id: 'tw_red_dragon',
    mode: 'tw',
    category: 'honor',
    nameZh: '紅中',
    nameEn: 'Red Dragon',
    defaultFan: 2,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['5z', '5z', '5z'],
    descriptionZh: '紅中刻子或槓。',
    descriptionEn: 'Red Dragon triplet/kong.',
    detect: (ctx) => (hasTripletOrKongOf(ctx, '5z') ? 1 : 0),
  },
  {
    id: 'tw_green_dragon',
    mode: 'tw',
    category: 'honor',
    nameZh: '發財',
    nameEn: 'Green Dragon',
    defaultFan: 2,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['6z', '6z', '6z'],
    descriptionZh: '發財刻子或槓。',
    descriptionEn: 'Green Dragon triplet/kong.',
    detect: (ctx) => (hasTripletOrKongOf(ctx, '6z') ? 1 : 0),
  },
  {
    id: 'tw_white_dragon',
    mode: 'tw',
    category: 'honor',
    nameZh: '白板',
    nameEn: 'White Dragon',
    defaultFan: 2,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['7z', '7z', '7z'],
    descriptionZh: '白板刻子或槓。',
    descriptionEn: 'White Dragon triplet/kong.',
    detect: (ctx) => (hasTripletOrKongOf(ctx, '7z') ? 1 : 0),
  },
  {
    id: 'tw_seat_wind',
    mode: 'tw',
    category: 'honor',
    nameZh: '門風',
    nameEn: 'Seat Wind',
    defaultFan: 2,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['2z', '2z', '2z'],
    descriptionZh: '當局門風刻子或槓。',
    descriptionEn: 'Triplet/kong of your seat wind.',
    detect: (ctx) =>
      ctx.input.seatWind !== ctx.input.roundWind &&
      hasTripletOrKongOf(ctx, getWindTileId(ctx.input.seatWind))
        ? 1
        : 0,
  },
  {
    id: 'tw_round_wind',
    mode: 'tw',
    category: 'honor',
    nameZh: '圈風',
    nameEn: 'Round Wind',
    defaultFan: 2,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['1z', '1z', '1z'],
    descriptionZh: '當局圈風刻子或槓。',
    descriptionEn: 'Triplet/kong of the prevailing round wind.',
    detect: (ctx) =>
      ctx.input.seatWind !== ctx.input.roundWind &&
      hasTripletOrKongOf(ctx, getWindTileId(ctx.input.roundWind))
        ? 1
        : 0,
  },
  {
    id: 'tw_double_wind',
    mode: 'tw',
    category: 'honor',
    nameZh: '雙番風',
    nameEn: 'Double Wind',
    defaultFan: 4,
    defaultEnabled: true,
    excludes: ['tw_seat_wind', 'tw_round_wind'],
    exampleTiles: ['1z', '1z', '1z'],
    descriptionZh: '門風與圈風相同且持有該風牌刻子／槓。',
    descriptionEn: 'Seat wind matches round wind and you hold its triplet/kong.',
    exclusionNoteZh: '取代門風及圈風',
    exclusionNoteEn: 'Replaces Seat Wind and Round Wind',
    detect: (ctx) =>
      ctx.input.seatWind === ctx.input.roundWind &&
      hasTripletOrKongOf(ctx, getWindTileId(ctx.input.seatWind))
        ? 1
        : 0,
  },
  {
    id: 'tw_all_chows',
    mode: 'tw',
    category: 'chow',
    nameZh: '平胡',
    nameEn: 'All Chows',
    defaultFan: 3,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['1m', '2m', '3m', '4p', '5p', '6p', '7s', '8s', '9s', '2s', '3s', '4s', '5p', '6p', '7p', '3p', '3p'],
    descriptionZh: '五副全為順子（正宗台灣小台另須無字、無花、非自摸、非獨聽）。',
    descriptionEn: 'All 5 melds are chows (strict Classic TW additionally requires no honors/flowers, discard win, open wait).',
    detect: ({ input, decomp, rules, allMelds, allRegularTiles }) => {
      if (decomp.shape !== 'standard' || !allMelds.every((m) => m.kind === 'chow')) return 0;
      if (rules.ruleVariant === 'tw-classic') {
        if (input.winMethod !== 'discard') return 0;
        if (input.flowers.length > 0) return 0;
        if (allRegularTiles.some(isHonor)) return 0;
        if (decomp.waitAnalysis.isTrueSingleWait || decomp.waitAnalysis.isFakeSingleWait) return 0;
      }
      return 1;
    },
  },
  {
    id: 'tw_no_honors_flowers_chows',
    mode: 'tw',
    category: 'chow',
    nameZh: '無字花平胡',
    nameEn: 'No-Honor No-Flower All Chows',
    defaultFan: 10,
    defaultEnabled: true,
    excludes: ['tw_no_honors_flowers', 'tw_all_chows', 'tw_no_honors', 'tw_no_flowers'],
    exampleTiles: ['1m', '2m', '3m', '4m', '5m', '6m', '2p', '3p', '4p', '5s', '6s', '7s', '7s', '8s', '9s', '3p', '3p'],
    descriptionZh: '無字無花兼全副牌為順子食胡。',
    descriptionEn: 'All Chows with zero honor tiles and zero flowers.',
    exclusionNoteZh: '取代無字花及平胡',
    exclusionNoteEn: 'Replaces No Honors & No Flowers and All Chows',
    detect: ({ input, decomp, allMelds, allRegularTiles }) =>
      decomp.shape === 'standard' &&
      input.flowers.length === 0 &&
      allRegularTiles.every((t) => !isHonor(t)) &&
      allMelds.every((m) => m.kind === 'chow')
        ? 1
        : 0,
  },
  {
    id: 'tw_pure_double_chow',
    mode: 'tw',
    category: 'chow',
    nameZh: '一般高',
    nameEn: 'Pure Double Chow',
    defaultFan: 3,
    defaultEnabled: true,
    repeatable: true,
    excludes: [],
    exampleTiles: ['2m', '3m', '4m', '2m', '3m', '4m'],
    descriptionZh: '同一花色兩副完全相同數字嘅順子（如兩個 234 萬）。',
    descriptionEn: 'Two identical sequences of the same suit.',
    detect: ({ decomp, allMelds }) =>
      decomp.shape === 'standard' && countDoubleChowPairs(allMelds) === 1 ? 1 : 0,
  },
  {
    id: 'tw_two_pure_double_chows',
    mode: 'tw',
    category: 'chow',
    nameZh: '雙般高',
    nameEn: 'Two Pure Double Chows',
    defaultFan: 10,
    defaultEnabled: true,
    excludes: ['tw_pure_double_chow'],
    exampleTiles: ['2m', '3m', '4m', '2m', '3m', '4m', '5p', '6p', '7p', '5p', '6p', '7p'],
    descriptionZh: '牌中出現兩組一般高。',
    descriptionEn: 'Two pairs of identical sequences.',
    exclusionNoteZh: '不另計一般高',
    exclusionNoteEn: 'Excludes Pure Double Chow',
    detect: ({ decomp, allMelds }) =>
      decomp.shape === 'standard' && countDoubleChowPairs(allMelds) >= 2 ? 1 : 0,
  },
  {
    id: 'tw_mixed_triple_chow',
    mode: 'tw',
    category: 'chow',
    nameZh: '三相逢（三色同順）',
    nameEn: 'Mixed Triple Chow',
    defaultFan: 5,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['2m', '3m', '4m', '2p', '3p', '4p', '2s', '3s', '4s'],
    descriptionZh: '萬、筒、索各有相同數字嘅順子。',
    descriptionEn: 'Same sequence numbers across all three suits.',
    detect: ({ decomp, allMelds }) => {
      if (decomp.shape !== 'standard') return 0;
      for (let r = 1; r <= 7; r++) {
        const hasM = allMelds.some((m) => {
          const ck = getChowKey(m);
          return ck?.suit === 'm' && ck.start === r;
        });
        const hasP = allMelds.some((m) => {
          const ck = getChowKey(m);
          return ck?.suit === 'p' && ck.start === r;
        });
        const hasS = allMelds.some((m) => {
          const ck = getChowKey(m);
          return ck?.suit === 's' && ck.start === r;
        });
        if (hasM && hasP && hasS) return 1;
      }
      return 0;
    },
  },
  {
    id: 'tw_old_young',
    mode: 'tw',
    category: 'chow',
    nameZh: '老少',
    nameEn: 'Terminal Chows (123+789)',
    defaultFan: 2,
    defaultEnabled: true,
    repeatable: true,
    excludes: [],
    exampleTiles: ['1m', '2m', '3m', '7m', '8m', '9m'],
    descriptionZh: '同一花色擁有 123 順子與 789 順子各一組。',
    descriptionEn: 'Both 123 and 789 chows in the same suit.',
    detect: ({ decomp, allMelds }) => {
      if (decomp.shape !== 'standard') return 0;
      let count = 0;
      for (const s of ['m', 'p', 's'] as const) {
        const c123 = allMelds.filter((m) => {
          const ck = getChowKey(m);
          return ck?.suit === s && ck.start === 1;
        }).length;
        const c789 = allMelds.filter((m) => {
          const ck = getChowKey(m);
          return ck?.suit === s && ck.start === 7;
        }).length;
        count += Math.min(c123, c789);
      }
      return count;
    },
  },
  {
    id: 'tw_mixed_straight',
    mode: 'tw',
    category: 'chow',
    nameZh: '雜龍（三色一條龍）',
    nameEn: 'Mixed Straight',
    defaultFan: 8,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['1m', '2m', '3m', '4p', '5p', '6p', '7s', '8s', '9s'],
    descriptionZh: '萬、筒、索三門分別組成 123、456 及 789 連成一條龍。',
    descriptionEn: '123, 456, and 789 distributed across the three different suits.',
    detect: ({ decomp, allMelds }) => {
      if (decomp.shape !== 'standard') return 0;
      const perms: Array<['m' | 'p' | 's', 'm' | 'p' | 's', 'm' | 'p' | 's']> = [
        ['m', 'p', 's'],
        ['m', 's', 'p'],
        ['p', 'm', 's'],
        ['p', 's', 'm'],
        ['s', 'm', 'p'],
        ['s', 'p', 'm'],
      ];
      const hasChow = (suit: 'm' | 'p' | 's', start: number) =>
        allMelds.some((m) => {
          const ck = getChowKey(m);
          return ck?.suit === suit && ck.start === start;
        });
      return perms.some(([a, b, c]) => hasChow(a, 1) && hasChow(b, 4) && hasChow(c, 7)) ? 1 : 0;
    },
  },
  {
    id: 'tw_pure_straight',
    mode: 'tw',
    category: 'chow',
    nameZh: '清龍（一氣通貫）',
    nameEn: 'Pure Straight',
    defaultFan: 15,
    defaultEnabled: true,
    excludes: ['tw_old_young', 'tw_mixed_straight'],
    exampleTiles: ['1m', '2m', '3m', '4m', '5m', '6m', '7m', '8m', '9m'],
    descriptionZh: '同一花色齊集 123、456、789 三組順子。',
    descriptionEn: '123, 456, and 789 chows all in the same suit.',
    exclusionNoteZh: '不另計老少及雜龍',
    exclusionNoteEn: 'Excludes Terminal Chows and Mixed Straight',
    detect: ({ decomp, allMelds }) => {
      if (decomp.shape !== 'standard') return 0;
      const hasChow = (suit: 'm' | 'p' | 's', start: number) =>
        allMelds.some((m) => {
          const ck = getChowKey(m);
          return ck?.suit === suit && ck.start === start;
        });
      return (['m', 'p', 's'] as const).some(
        (s) => hasChow(s, 1) && hasChow(s, 4) && hasChow(s, 7)
      )
        ? 1
        : 0;
    },
  },
  {
    id: 'tw_lack_one_suit',
    mode: 'tw',
    category: 'suit',
    nameZh: '缺一門',
    nameEn: 'Lack One Suit',
    defaultFan: 5,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['1m', '2m', '3m', '4p', '5p', '6p', '1z', '1z', '1z'],
    descriptionZh: '萬、筒、索三門中缺少其中一門。',
    descriptionEn: 'Uses at most two of the three number suits.',
    detect: ({ decomp, allRegularTiles }) => {
      if (decomp.shape === 'flower_win') return 0;
      const { numberSuits } = getSuitCounts(allRegularTiles);
      return numberSuits.size <= 2 ? 1 : 0;
    },
  },
  {
    id: 'tw_five_gates',
    mode: 'tw',
    category: 'suit',
    nameZh: '五門齊',
    nameEn: 'Five Gates',
    defaultFan: 5,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['1m', '2m', '3m', '4p', '5p', '6p', '7s', '8s', '9s', '1z', '1z', '1z', '5z', '5z'],
    descriptionZh: '齊集萬、筒、索、風牌及三元牌五種牌類。',
    descriptionEn: 'Contains Man, Pin, Sou, Wind, and Dragon tiles.',
    detect: ({ decomp, allRegularTiles }) => {
      if (decomp.shape === 'flower_win') return 0;
      const { numberSuits, winds, dragons } = getSuitCounts(allRegularTiles);
      return numberSuits.size === 3 && winds > 0 && dragons > 0 ? 1 : 0;
    },
  },
  {
    id: 'tw_all_simples',
    mode: 'tw',
    category: 'basic',
    nameZh: '斷么',
    nameEn: 'All Simples',
    defaultFan: 5,
    defaultEnabled: true,
    excludes: ['tw_no_honors'],
    exampleTiles: ['2m', '3m', '4m', '5p', '5p', '5p', '6s', '7s', '8s'],
    descriptionZh: '整副牌全為 2–8 數字牌，沒有 1、9 及任何字牌。',
    descriptionEn: 'Only number tiles 2–8; no terminals or honors.',
    exclusionNoteZh: '部分牌局不另計無字',
    exclusionNoteEn: 'Includes No Honors',
    detect: ({ decomp, allRegularTiles }) =>
      decomp.shape !== 'flower_win' &&
      allRegularTiles.length > 0 &&
      allRegularTiles.every(isSimple)
        ? 1
        : 0,
  },
  {
    id: 'tw_four_in_one_1',
    mode: 'tw',
    category: 'special',
    nameZh: '四歸一',
    nameEn: 'Four in One (Triplet + Chow)',
    defaultFan: 5,
    defaultEnabled: true,
    repeatable: true,
    excludes: [],
    exampleTiles: ['2m', '2m', '2m', '1m', '2m', '3m'],
    descriptionZh: '用盡同款四隻牌（非開槓），分佈於一刻子及一順子中。',
    descriptionEn: 'All 4 copies of a tile (not a kong) used across 1 triplet and 1 chow.',
    detect: (ctx) => countFourInOneByType(ctx).type1,
  },
  {
    id: 'tw_four_in_one_2',
    mode: 'tw',
    category: 'special',
    nameZh: '四歸二',
    nameEn: 'Four in Two (2 Chows + Pair)',
    defaultFan: 10,
    defaultEnabled: true,
    repeatable: true,
    excludes: [],
    exampleTiles: ['2p', '3p', '4p', '2p', '3p', '4p', '3p', '3p'],
    descriptionZh: '用盡同款四隻牌（非開槓），分佈於兩副順子及一對眼。',
    descriptionEn: 'All 4 copies of a tile used across 2 chows and the pair.',
    detect: (ctx) => countFourInOneByType(ctx).type2,
  },
  {
    id: 'tw_four_in_one_4',
    mode: 'tw',
    category: 'special',
    nameZh: '四歸四',
    nameEn: 'Four in Four (4 Chows)',
    defaultFan: 20,
    defaultEnabled: true,
    repeatable: true,
    excludes: [],
    exampleTiles: ['3p', '4p', '5p', '4p', '5p', '6p', '4p', '5p', '6p', '5p', '6p', '7p'],
    descriptionZh: '用盡同款四隻牌於四副順子中。',
    descriptionEn: 'All 4 copies of a tile distributed across 4 chows.',
    detect: (ctx) => countFourInOneByType(ctx).type4,
  },
  {
    id: 'tw_two_concealed',
    mode: 'tw',
    category: 'pong',
    nameZh: '二暗刻',
    nameEn: 'Two Concealed Triplets',
    defaultFan: 3,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['2m', '2m', '2m', '6p', '6p', '6p'],
    descriptionZh: '手中有兩組暗刻或暗槓。',
    descriptionEn: 'Two concealed triplets or concealed kongs.',
    detect: ({ decomp, allMelds }) => {
      if (decomp.shape !== 'standard') return 0;
      const c = allMelds.filter((m) => (m.kind === 'pong' || m.kind === 'kong') && m.isConcealed);
      return c.length === 2 ? 1 : 0;
    },
  },
  {
    id: 'tw_three_concealed',
    mode: 'tw',
    category: 'pong',
    nameZh: '三暗刻',
    nameEn: 'Three Concealed Triplets',
    defaultFan: 10,
    defaultEnabled: true,
    excludes: ['tw_two_concealed'],
    exampleTiles: ['2m', '2m', '2m', '6p', '6p', '6p', '9s', '9s', '9s'],
    descriptionZh: '手中有三組暗刻或暗槓。',
    descriptionEn: 'Three concealed triplets or concealed kongs.',
    exclusionNoteZh: '不另計二暗刻',
    exclusionNoteEn: 'Excludes Two Concealed Triplets',
    detect: ({ decomp, allMelds }) => {
      if (decomp.shape !== 'standard') return 0;
      const c = allMelds.filter((m) => (m.kind === 'pong' || m.kind === 'kong') && m.isConcealed);
      return c.length === 3 ? 1 : 0;
    },
  },
  {
    id: 'tw_four_concealed',
    mode: 'tw',
    category: 'pong',
    nameZh: '四暗刻',
    nameEn: 'Four Concealed Triplets',
    defaultFan: 30,
    defaultEnabled: true,
    excludes: ['tw_three_concealed', 'tw_two_concealed'],
    exampleTiles: ['1m', '1m', '1m', '4p', '4p', '4p', '7s', '7s', '7s', '5z', '5z', '5z'],
    descriptionZh: '手中有四組暗刻或暗槓。',
    descriptionEn: 'Four concealed triplets or concealed kongs.',
    exclusionNoteZh: '不另計二／三暗刻',
    exclusionNoteEn: 'Excludes Two/Three Concealed Triplets',
    detect: ({ decomp, allMelds }) => {
      if (decomp.shape !== 'standard') return 0;
      const c = allMelds.filter((m) => (m.kind === 'pong' || m.kind === 'kong') && m.isConcealed);
      return c.length === 4 ? 1 : 0;
    },
  },
  {
    id: 'tw_five_concealed',
    mode: 'tw',
    category: 'pong',
    nameZh: '五暗刻（坎坎胡）',
    nameEn: 'Five Concealed Triplets',
    defaultFan: 80,
    defaultEnabled: true,
    excludes: [
      'tw_four_concealed',
      'tw_three_concealed',
      'tw_two_concealed',
      'tw_all_pongs',
      'tw_concealed',
    ],
    exampleTiles: ['1m', '1m', '1m', '4m', '4m', '4m', '3p', '3p', '3p', '7s', '7s', '7s', '9s', '9s', '9s', '3m', '3m'],
    descriptionZh: '五組暗刻或暗槓（自摸或單吊眼食胡）。',
    descriptionEn: 'Five concealed triplets or concealed kongs.',
    exclusionNoteZh: '不計對對胡及門清',
    exclusionNoteEn: 'Excludes All Triplets and Concealed Hand',
    detect: ({ decomp, allMelds }) => {
      if (decomp.shape !== 'standard') return 0;
      const c = allMelds.filter((m) => (m.kind === 'pong' || m.kind === 'kong') && m.isConcealed);
      return c.length === 5 ? 1 : 0;
    },
  },
  {
    id: 'tw_small_three_sisters',
    mode: 'tw',
    category: 'pong',
    nameZh: '小三姊妹',
    nameEn: 'Little Three Sisters',
    defaultFan: 8,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['2m', '2m', '2m', '3m', '3m', '3m', '4m', '4m'],
    descriptionZh: '同門三個連續數字中，兩組為刻子／槓、餘下一組為對子（如 222、333、44 萬）。',
    descriptionEn: 'Two consecutive triplets/kongs and the adjacent rank as pair in the same suit.',
    detect: ({ decomp, allMelds }) => {
      if (decomp.shape !== 'standard' || decomp.pair.length !== 2) return 0;
      const pairParsed = parseTile(decomp.pair[0]);
      if (pairParsed.suit === 'z' || pairParsed.suit === 'f') return 0;
      const pongs = allMelds.map(getPongKey).filter((x): x is NonNullable<typeof x> => x !== null);
      for (const s of ['m', 'p', 's'] as const) {
        for (let r = 1; r <= 7; r++) {
          const tripletRanks = new Set(pongs.filter((p) => p.suit === s).map((p) => p.rank));
          const hits = [r, r + 1, r + 2].filter((x) => tripletRanks.has(x));
          const missing = [r, r + 1, r + 2].find((x) => !tripletRanks.has(x));
          if (hits.length === 2 && pairParsed.suit === s && pairParsed.rank === missing) {
            return 1;
          }
        }
      }
      return 0;
    },
  },
  {
    id: 'tw_big_three_sisters',
    mode: 'tw',
    category: 'pong',
    nameZh: '大三姊妹（三連刻）',
    nameEn: 'Big Three Sisters',
    defaultFan: 15,
    defaultEnabled: true,
    excludes: ['tw_small_three_sisters'],
    exampleTiles: ['2m', '2m', '2m', '3m', '3m', '3m', '4m', '4m', '4m'],
    descriptionZh: '同門三個連續數字各有一組刻子／槓（如 222、333、444 萬）。',
    descriptionEn: 'Three consecutive triplets/kongs of the same suit.',
    exclusionNoteZh: '不另計小三姊妹',
    exclusionNoteEn: 'Excludes Little Three Sisters',
    detect: ({ decomp, allMelds }) => {
      if (decomp.shape !== 'standard') return 0;
      const pongs = allMelds.map(getPongKey).filter((x): x is NonNullable<typeof x> => x !== null);
      for (const s of ['m', 'p', 's'] as const) {
        const ranks = new Set(pongs.filter((p) => p.suit === s).map((p) => p.rank));
        for (let r = 1; r <= 7; r++) {
          if (ranks.has(r) && ranks.has(r + 1) && ranks.has(r + 2)) return 1;
        }
      }
      return 0;
    },
  },
  {
    id: 'tw_triple_pong',
    mode: 'tw',
    category: 'pong',
    nameZh: '三色同刻',
    nameEn: 'Triple Triplets',
    defaultFan: 15,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['5m', '5m', '5m', '5p', '5p', '5p', '5s', '5s', '5s'],
    descriptionZh: '萬、筒、索各有一組相同數字嘅刻子／槓。',
    descriptionEn: 'Triplets/kongs of the same rank in all three suits.',
    detect: ({ decomp, allMelds }) => {
      if (decomp.shape !== 'standard') return 0;
      const pongs = allMelds.map(getPongKey).filter((x): x is NonNullable<typeof x> => x !== null);
      for (let r = 1; r <= 9; r++) {
        const hasM = pongs.some((p) => p.suit === 'm' && p.rank === r);
        const hasP = pongs.some((p) => p.suit === 'p' && p.rank === r);
        const hasS = pongs.some((p) => p.suit === 's' && p.rank === r);
        if (hasM && hasP && hasS) return 1;
      }
      return 0;
    },
  },
  {
    id: 'tw_mixed_all_terminals_chows',
    mode: 'tw',
    category: 'special',
    nameZh: '全帶混么',
    nameEn: 'All Melds With 1/9/Honor',
    defaultFan: 10,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['1m', '2m', '3m', '7p', '8p', '9p', '1z', '1z', '1z', '9s', '9s'],
    descriptionZh: '每副面子及將眼都含么九牌或字牌，且有順子及字牌。',
    descriptionEn: 'Every meld and the pair contains at least one 1, 9, or honor tile.',
    detect: ({ decomp, allMelds, allRegularTiles }) => {
      if (decomp.shape !== 'standard' || decomp.pair.length !== 2) return 0;
      const allGroupsHaveOrphan =
        isOrphan(decomp.pair[0]) && allMelds.every((m) => m.tiles.some(isOrphan));
      const hasHonor = allRegularTiles.some(isHonor);
      const hasChow = allMelds.some((m) => m.kind === 'chow');
      return allGroupsHaveOrphan && hasHonor && hasChow ? 1 : 0;
    },
  },
  {
    id: 'tw_pure_all_terminals_chows',
    mode: 'tw',
    category: 'special',
    nameZh: '全帶清么',
    nameEn: 'All Melds With 1/9 (No Honors)',
    defaultFan: 15,
    defaultEnabled: true,
    excludes: ['tw_mixed_all_terminals_chows', 'tw_no_honors'],
    exampleTiles: ['1m', '2m', '3m', '7p', '8p', '9p', '1s', '2s', '3s', '9s', '9s'],
    descriptionZh: '每副面子及將眼都含有 1 或 9，無字牌且含順子。',
    descriptionEn: 'Every meld and pair contains 1 or 9, with no honors and at least one chow.',
    exclusionNoteZh: '不另計全帶混么',
    exclusionNoteEn: 'Excludes All Melds With 1/9/Honor',
    detect: ({ decomp, allMelds, allRegularTiles }) => {
      if (decomp.shape !== 'standard' || decomp.pair.length !== 2) return 0;
      const allGroupsHaveTerm =
        isTerminal(decomp.pair[0]) && allMelds.every((m) => m.tiles.some(isTerminal));
      const noHonors = allRegularTiles.every((t) => !isHonor(t));
      const hasChow = allMelds.some((m) => m.kind === 'chow');
      return allGroupsHaveTerm && noHonors && hasChow ? 1 : 0;
    },
  },
  {
    id: 'tw_half_beggar',
    mode: 'tw',
    category: 'special',
    nameZh: '半求人',
    nameEn: 'Half Beggar (5 Melds Exposed + Zimo)',
    defaultFan: 8,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['1m', '2m', '3m', '5z', '5z', '5z', '9p', '9p'],
    descriptionZh: '五組牌全上碰落地，最後單吊自摸食胡。',
    descriptionEn: 'All 5 melds exposed/open-konged, winning the pair by self-draw.',
    detect: (ctx) => (isNonDeclaredAllExposed(ctx) && ctx.input.winMethod === 'zimo' ? 1 : 0),
  },
  {
    id: 'tw_all_beggar',
    mode: 'tw',
    category: 'special',
    nameZh: '全求人',
    nameEn: 'Full Beggar (5 Melds Exposed + Discard)',
    defaultFan: 15,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['1m', '2m', '3m', '5z', '5z', '5z', '9p', '9p'],
    descriptionZh: '五組牌全上碰落地，最後單吊別家出銃食胡。',
    descriptionEn: 'All 5 melds exposed/open-konged, winning the pair on an opponent discard.',
    detect: (ctx) => (isNonDeclaredAllExposed(ctx) && ctx.input.winMethod === 'discard' ? 1 : 0),
  },
  {
    id: 'tw_all_pongs',
    mode: 'tw',
    category: 'pong',
    nameZh: '對對胡',
    nameEn: 'All Triplets',
    defaultFan: 30,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['2m', '2m', '2m', '5p', '5p', '5p', '8s', '8s', '8s', '1z', '1z', '1z', '5z', '5z', '5z', '9m', '9m'],
    descriptionZh: '五副面子全為刻子或槓，加一對眼。',
    descriptionEn: 'Five triplets/kongs plus one pair.',
    detect: ({ decomp, allMelds }) =>
      decomp.shape === 'standard' &&
      allMelds.length === 5 &&
      allMelds.every((m) => m.kind === 'pong' || m.kind === 'kong')
        ? 1
        : 0,
  },
  {
    id: 'tw_mixed_suit',
    mode: 'tw',
    category: 'suit',
    nameZh: '混一色',
    nameEn: 'Half Flush',
    defaultFan: 30,
    defaultEnabled: true,
    excludes: ['tw_lack_one_suit'],
    exampleTiles: ['1m', '2m', '3m', '5m', '5m', '5m', '1z', '1z', '1z', '5z', '5z'],
    descriptionZh: '整副牌只由同一門花色加字牌組成。',
    descriptionEn: 'Single number suit combined with honor tiles.',
    exclusionNoteZh: '不另計缺一門',
    exclusionNoteEn: 'Excludes Lack One Suit',
    detect: ({ decomp, allRegularTiles }) => {
      if (decomp.shape === 'flower_win') return 0;
      const { numberSuits, honors } = getSuitCounts(allRegularTiles);
      return numberSuits.size === 1 && honors > 0 ? 1 : 0;
    },
  },
  {
    id: 'tw_mixed_terminals',
    mode: 'tw',
    category: 'special',
    nameZh: '混么九',
    nameEn: 'All Terminals & Honors',
    defaultFan: 30,
    defaultEnabled: true,
    excludes: ['tw_mixed_all_terminals_chows', 'tw_pure_all_terminals_chows'],
    exampleTiles: ['1m', '1m', '1m', '9p', '9p', '9p', '1z', '1z', '1z', '5z', '5z', '5z', '9s', '9s'],
    descriptionZh: '全副牌皆由 1、9 及字牌組成（可另計對對胡）。',
    descriptionEn: 'All tiles are 1s, 9s, or honors (stacks with All Triplets).',
    detect: ({ decomp, allRegularTiles }) => {
      if (decomp.shape === 'flower_win' || allRegularTiles.length === 0) return 0;
      const { numberSuits, honors } = getSuitCounts(allRegularTiles);
      return numberSuits.size > 0 && honors > 0 && allRegularTiles.every(isOrphan) ? 1 : 0;
    },
  },
  {
    id: 'tw_liku_liku',
    mode: 'tw',
    category: 'special',
    nameZh: '嚦咕嚦咕（八對半）',
    nameEn: 'Liku Liku (7 Pairs + 1 Triplet)',
    defaultFan: 40,
    defaultEnabled: true,
    excludes: ['tw_concealed', 'tw_four_in_one_1'],
    exampleTiles: ['2p', '2p', '4p', '4p', '6p', '6p', '8p', '8p', '1z', '1z', '3z', '3z', '5z', '5z', '7p', '7p', '7p'],
    descriptionZh: '門清七對子加一組暗刻（四張同牌可計為兩對）；可疊花、一色、獨獨。',
    descriptionEn: 'Concealed 7 pairs + 1 triplet (4 identical tiles can count as 2 pairs); stacks with suits/flowers/wait.',
    exclusionNoteZh: '不另計門清及四歸一',
    exclusionNoteEn: 'Excludes Concealed Hand and Four in One',
    detect: ({ decomp }) => (decomp.shape === 'liku_liku' ? 1 : 0),
  },
  {
    id: 'tw_pure_suit',
    mode: 'tw',
    category: 'suit',
    nameZh: '清一色',
    nameEn: 'Full Flush',
    defaultFan: 80,
    defaultEnabled: true,
    excludes: ['tw_mixed_suit', 'tw_no_honors', 'tw_lack_one_suit', 'tw_no_honors_flowers'],
    exampleTiles: ['1m', '2m', '3m', '4m', '4m', '4m', '5m', '6m', '7m', '8m', '8m', '8m', '9m', '9m'],
    descriptionZh: '全副牌只得一門花色，全無字牌。',
    descriptionEn: 'Entire hand from one number suit with zero honors.',
    exclusionNoteZh: '不另計混一色、無字、缺一門及無字花（無花時仍可計無花）',
    exclusionNoteEn: 'Excludes Half Flush, No Honors, Lack One Suit, No Honors & No Flowers',
    detect: ({ decomp, allRegularTiles }) => {
      if (decomp.shape === 'flower_win') return 0;
      const { numberSuits, honors } = getSuitCounts(allRegularTiles);
      return numberSuits.size === 1 && honors === 0 ? 1 : 0;
    },
  },
  {
    id: 'tw_all_terminals',
    mode: 'tw',
    category: 'special',
    nameZh: '清么九',
    nameEn: 'All Terminals',
    defaultFan: 80,
    defaultEnabled: true,
    excludes: [
      'tw_all_pongs',
      'tw_mixed_terminals',
      'tw_mixed_all_terminals_chows',
      'tw_pure_all_terminals_chows',
      'tw_no_honors',
    ],
    exampleTiles: ['1m', '1m', '1m', '9m', '9m', '9m', '1p', '1p', '1p', '9p', '9p', '9p', '1s', '1s', '1s', '9s', '9s'],
    descriptionZh: '全副牌由 1 及 9 刻子加對組成，無字牌。',
    descriptionEn: 'Strictly 1s and 9s across the entire hand.',
    exclusionNoteZh: '不另計對對胡及混么九',
    exclusionNoteEn: 'Excludes All Triplets and Mixed Terminals',
    detect: ({ decomp, allRegularTiles }) =>
      decomp.shape === 'standard' && allRegularTiles.every(isTerminal) ? 1 : 0,
  },
  {
    id: 'tw_small_three_dragons',
    mode: 'tw',
    category: 'honor',
    nameZh: '小三元',
    nameEn: 'Little Three Dragons',
    defaultFan: 20,
    defaultEnabled: true,
    excludes: ['tw_red_dragon', 'tw_green_dragon', 'tw_white_dragon'],
    exampleTiles: ['5z', '5z', '5z', '6z', '6z', '6z', '7z', '7z'],
    descriptionZh: '中、發、白其中兩組刻子／槓及一組眼。',
    descriptionEn: 'Two dragon triplets/kongs and the third dragon as the pair.',
    exclusionNoteZh: '不另計個別三元牌',
    exclusionNoteEn: 'Excludes individual Dragon triplets',
    detect: (ctx) => {
      if (ctx.decomp.shape !== 'standard') return 0;
      const triCount = DRAGON_TILES.filter((d) => hasTripletOrKongOf(ctx, d)).length;
      const pairIsDragon = (DRAGON_TILES as readonly TileId[]).includes(ctx.decomp.pair[0]);
      return triCount === 2 && pairIsDragon ? 1 : 0;
    },
  },
  {
    id: 'tw_big_three_dragons',
    mode: 'tw',
    category: 'honor',
    nameZh: '大三元',
    nameEn: 'Big Three Dragons',
    defaultFan: 40,
    defaultEnabled: true,
    excludes: [
      'tw_small_three_dragons',
      'tw_red_dragon',
      'tw_green_dragon',
      'tw_white_dragon',
    ],
    exampleTiles: ['5z', '5z', '5z', '6z', '6z', '6z', '7z', '7z', '7z'],
    descriptionZh: '集齊紅中、發財、白板三組刻子／槓。',
    descriptionEn: 'Triplets or kongs of all three Dragons.',
    exclusionNoteZh: '不另計小三元及個別三元牌',
    exclusionNoteEn: 'Excludes Little Three Dragons and individual Dragons',
    detect: (ctx) =>
      ctx.decomp.shape === 'standard' &&
      DRAGON_TILES.every((d) => hasTripletOrKongOf(ctx, d))
        ? 1
        : 0,
  },
  {
    id: 'tw_small_four_winds',
    mode: 'tw',
    category: 'honor',
    nameZh: '小四喜',
    nameEn: 'Little Four Winds',
    defaultFan: 40,
    defaultEnabled: true,
    excludes: ['tw_seat_wind', 'tw_round_wind', 'tw_double_wind'],
    exampleTiles: ['1z', '1z', '1z', '2z', '2z', '2z', '3z', '3z', '3z', '4z', '4z'],
    descriptionZh: '東南西北其中三組刻子／槓加一組眼。',
    descriptionEn: 'Three wind triplets/kongs and the fourth wind as the pair.',
    exclusionNoteZh: '不另計門風、圈風及雙番風',
    exclusionNoteEn: 'Excludes Seat Wind, Round Wind, Double Wind',
    detect: (ctx) => {
      if (ctx.decomp.shape !== 'standard') return 0;
      const triCount = WIND_TILES.filter((w) => hasTripletOrKongOf(ctx, w)).length;
      const pairIsWind = (WIND_TILES as readonly TileId[]).includes(ctx.decomp.pair[0]);
      return triCount === 3 && pairIsWind ? 1 : 0;
    },
  },
  {
    id: 'tw_big_four_winds',
    mode: 'tw',
    category: 'honor',
    nameZh: '大四喜',
    nameEn: 'Big Four Winds',
    defaultFan: 80,
    defaultEnabled: true,
    excludes: [
      'tw_small_four_winds',
      'tw_all_pongs',
      'tw_seat_wind',
      'tw_round_wind',
      'tw_double_wind',
    ],
    exampleTiles: ['1z', '1z', '1z', '2z', '2z', '2z', '3z', '3z', '3z', '4z', '4z', '4z'],
    descriptionZh: '集齊東、南、西、北四組刻子／槓。',
    descriptionEn: 'Triplets or kongs of all four Winds.',
    exclusionNoteZh: '不另計對對胡、小四喜及門圈風',
    exclusionNoteEn: 'Excludes All Triplets, Little Four Winds, and Winds',
    detect: (ctx) =>
      ctx.decomp.shape === 'standard' &&
      WIND_TILES.every((w) => hasTripletOrKongOf(ctx, w))
        ? 1
        : 0,
  },
  {
    id: 'tw_all_honors',
    mode: 'tw',
    category: 'special',
    nameZh: '字一色',
    nameEn: 'All Honors',
    defaultFan: 120,
    defaultEnabled: true,
    excludes: ['tw_mixed_suit', 'tw_all_pongs', 'tw_mixed_terminals', 'tw_lack_one_suit'],
    exampleTiles: ['1z', '1z', '1z', '2z', '2z', '2z', '3z', '3z', '3z', '5z', '5z', '5z', '6z', '6z', '6z', '7z', '7z'],
    descriptionZh: '全副牌全為風牌及三元牌。',
    descriptionEn: 'Entire hand made of wind and dragon honors.',
    exclusionNoteZh: '不另計混一色、對對胡及混么九',
    exclusionNoteEn: 'Excludes Half Flush, All Triplets, Mixed Terminals',
    detect: ({ decomp, allRegularTiles }) =>
      decomp.shape !== 'flower_win' && allRegularTiles.length > 0 && allRegularTiles.every(isHonor)
        ? 1
        : 0,
  },
  {
    id: 'tw_thirteen_orphans',
    mode: 'tw',
    category: 'special',
    nameZh: '十三么（16張）',
    nameEn: 'Thirteen Orphans (16-Tile)',
    defaultFan: 100,
    defaultEnabled: true,
    excludes: ['tw_concealed'],
    exampleTiles: ['1m', '9m', '1p', '9p', '1s', '9s', '1z', '2z', '3z', '4z', '5z', '6z', '7z', '7z', '2m', '3m', '4m'],
    descriptionZh: '門清集齊 13 隻么九字牌各一，加一對眼及一副暗面子。',
    descriptionEn: 'Concealed 13 unique orphans + 1 orphan pair + 1 concealed meld.',
    exclusionNoteZh: '不另計門清',
    exclusionNoteEn: 'Excludes Concealed Hand',
    detect: ({ decomp }) => (decomp.shape === 'thirteen_orphans' ? 1 : 0),
  },
  {
    id: 'tw_sixteen_unrelated',
    mode: 'tw',
    category: 'special',
    nameZh: '十六不搭',
    nameEn: 'Sixteen Unrelated',
    defaultFan: 40,
    defaultEnabled: false,
    excludes: ['tw_concealed', 'tw_five_gates'],
    exampleTiles: ['1m', '4m', '7m', '2p', '5p', '8p', '3s', '6s', '9s', '1z', '1z', '2z', '3z', '4z', '5z', '6z', '7z'],
    descriptionZh: '門清齊 7 隻不同字牌、三門各 3 張間距至少 3（如 147/258/369）加任意一隻作眼（預設關閉）。',
    descriptionEn: '7 unique honors + 3 spaced tiles (gap >= 3) per suit + 1 duplicate pair (off by default).',
    detect: ({ decomp }) => (decomp.shape === 'sixteen_unrelated' ? 1 : 0),
  },
  // Context-only TW patterns
  {
    id: 'tw_ting',
    mode: 'tw',
    category: 'context',
    nameZh: '叮（聽牌）',
    nameEn: 'Ting (Declared Ready)',
    defaultFan: 5,
    defaultEnabled: true,
    isContextOnly: true,
    excludes: [],
    exampleTiles: ['4m', '5m', '6m'],
    descriptionZh: '叫胡時宣告「叮」，鎖定手牌不可換牌至食胡。',
    descriptionEn: 'Win after declaring Ting (ready) and locking your hand.',
    detect: ({ input }) => (input.contextFlags.ting ? 1 : 0),
  },
  {
    id: 'tw_ippatsu',
    mode: 'tw',
    category: 'context',
    nameZh: '一發',
    nameEn: 'Ippatsu (1-Turn After Ting)',
    defaultFan: 5,
    defaultEnabled: true,
    isContextOnly: true,
    excludes: [],
    exampleTiles: ['4m', '5m', '6m'],
    descriptionZh: '宣告叮後一巡內（且無人上碰槓）即食胡。',
    descriptionEn: 'Win within one uninterrupted go-around after declaring Ting.',
    detect: ({ input }) => (input.contextFlags.ippatsu ? 1 : 0),
  },
  {
    id: 'tw_flower_win_draw',
    mode: 'tw',
    category: 'context',
    nameZh: '花上食胡',
    nameEn: 'Win on Flower Draw',
    defaultFan: 1,
    defaultEnabled: true,
    isContextOnly: true,
    excludes: [],
    exampleTiles: ['f1'],
    descriptionZh: '摸花補牌後直接自摸食胡。',
    descriptionEn: 'Win on replacement tile drawn after a flower.',
    detect: ({ input }) => (input.contextFlags.flowerWin ? 1 : 0),
  },
  {
    id: 'tw_kong_win',
    mode: 'tw',
    category: 'context',
    nameZh: '槓上開花',
    nameEn: 'Win on Kong Draw',
    defaultFan: 5,
    defaultEnabled: true,
    isContextOnly: true,
    excludes: [],
    exampleTiles: ['8p', '8p', '8p', '8p'],
    descriptionZh: '開槓後補牌自摸食胡。',
    descriptionEn: 'Win on replacement tile after a kong.',
    detect: ({ input }) => (input.contextFlags.kongWin ? 1 : 0),
  },
  {
    id: 'tw_robbing_kong',
    mode: 'tw',
    category: 'context',
    nameZh: '搶槓',
    nameEn: 'Robbing a Kong',
    defaultFan: 5,
    defaultEnabled: true,
    isContextOnly: true,
    excludes: [],
    exampleTiles: ['4m', '4m', '4m', '4m'],
    descriptionZh: '別家加槓時搶胡該隻牌。',
    descriptionEn: 'Win by robbing another player’s added kong.',
    detect: ({ input }) => (input.contextFlags.robbingKong ? 1 : 0),
  },
  {
    id: 'tw_double_kong_win',
    mode: 'tw',
    category: 'context',
    nameZh: '槓上槓',
    nameEn: 'Double Kong Win',
    defaultFan: 30,
    defaultEnabled: true,
    isContextOnly: true,
    excludes: ['tw_kong_win'],
    exampleTiles: ['3m', '3m', '3m', '3m', '7p', '7p', '7p', '7p'],
    descriptionZh: '連續開槓兩次或以上補牌自摸食胡。',
    descriptionEn: 'Self-draw win after 2+ consecutive kongs.',
    exclusionNoteZh: '不另計槓上開花',
    exclusionNoteEn: 'Excludes Win on Kong Draw',
    detect: ({ input }) => (input.contextFlags.doubleKongWin ? 1 : 0),
  },
  {
    id: 'tw_last_tile',
    mode: 'tw',
    category: 'context',
    nameZh: '海底撈月',
    nameEn: 'Last Tile Win',
    defaultFan: 20,
    defaultEnabled: true,
    isContextOnly: true,
    excludes: [],
    exampleTiles: ['9s'],
    descriptionZh: '摸最後一張牌自摸食胡。',
    descriptionEn: 'Self-draw win on the last tile of the wall.',
    detect: ({ input }) => (input.contextFlags.lastTile ? 1 : 0),
  },
  {
    id: 'tw_last_discard',
    mode: 'tw',
    category: 'context',
    nameZh: '河底撈魚',
    nameEn: 'Last Discard Win',
    defaultFan: 10,
    defaultEnabled: true,
    isContextOnly: true,
    excludes: [],
    exampleTiles: ['9s'],
    descriptionZh: '食最後一家打出嘅牌（河底最後一張）。',
    descriptionEn: 'Win off the very last discarded tile of the hand.',
    detect: ({ input }) => (input.contextFlags.lastDiscard ? 1 : 0),
  },
  {
    id: 'tw_within_ten_tiles',
    mode: 'tw',
    category: 'context',
    nameZh: '十隻內',
    nameEn: 'Win Within 10 Discards',
    defaultFan: 10,
    defaultEnabled: true,
    isContextOnly: true,
    excludes: [],
    exampleTiles: ['1m', '2m', '3m'],
    descriptionZh: '牌河未滿十隻捨牌時食胡。',
    descriptionEn: 'Win before 10 tiles are discarded to the table.',
    detect: ({ input }) => (input.contextFlags.withinTenTiles ? 1 : 0),
  },
  {
    id: 'tw_heavenly',
    mode: 'tw',
    category: 'context',
    nameZh: '天胡',
    nameEn: 'Heavenly Hand',
    defaultFan: 100,
    defaultEnabled: true,
    isContextOnly: true,
    excludes: ['tw_concealed', 'tw_concealed_zimo', 'tw_zimo', 'tw_within_ten_tiles'],
    exampleTiles: ['1m', '2m', '3m'],
    descriptionZh: '莊家開牌補花後即刻食胡。',
    descriptionEn: 'Dealer wins immediately on the opening deal.',
    exclusionNoteZh: '不另計門清、自摸及十隻內',
    exclusionNoteEn: 'Excludes Concealed, Self-Draw, Within 10',
    detect: ({ input }) => (input.contextFlags.heavenly ? 1 : 0),
  },
  {
    id: 'tw_earthly',
    mode: 'tw',
    category: 'context',
    nameZh: '地胡',
    nameEn: 'Earthly Hand',
    defaultFan: 90,
    defaultEnabled: true,
    isContextOnly: true,
    excludes: ['tw_concealed', 'tw_concealed_zimo', 'tw_zimo', 'tw_within_ten_tiles'],
    exampleTiles: ['4p', '5p', '6p'],
    descriptionZh: '閒家起手第一巡自摸食胡。',
    descriptionEn: 'Non-dealer self-draw win on very first draw.',
    exclusionNoteZh: '不另計門清、自摸及十隻內',
    exclusionNoteEn: 'Excludes Concealed, Self-Draw, Within 10',
    detect: ({ input }) => (input.contextFlags.earthly ? 1 : 0),
  },
  {
    id: 'tw_human',
    mode: 'tw',
    category: 'context',
    nameZh: '人胡',
    nameEn: 'Human Hand',
    defaultFan: 80,
    defaultEnabled: true,
    isContextOnly: true,
    excludes: ['tw_concealed', 'tw_within_ten_tiles'],
    exampleTiles: ['7s', '8s', '9s'],
    descriptionZh: '閒家食頭一巡（自己未摸牌前）別人打出之牌。',
    descriptionEn: 'Non-dealer wins off a discard before their own first draw.',
    exclusionNoteZh: '不另計門清及十隻內',
    exclusionNoteEn: 'Excludes Concealed and Within 10',
    detect: ({ input }) => (input.contextFlags.human ? 1 : 0),
  },
];
