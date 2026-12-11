import type { PatternDef, PatternDetectContext, TileId } from '../types';
import {
  FLOWER_PLANT_TILES,
  FLOWER_SEASON_TILES,
  getSeatFlowerIds,
  getWindTileId,
  isHonor,
  isOrphan,
  isTerminal,
  parseTile,
} from '../tiles';

function hasFlowerSet(flowers: TileId[], set: readonly TileId[]): boolean {
  return set.every((f) => flowers.includes(f));
}

function getSuitCounts(tiles: readonly TileId[]) {
  const suits = new Set<string>();
  let honors = 0;
  for (const t of tiles) {
    const { suit } = parseTile(t);
    if (suit === 'z') honors++;
    else if (suit !== 'f') suits.add(suit);
  }
  return { numberSuits: suits, honors };
}

function hasTripletOrKongOf(ctx: PatternDetectContext, tile: TileId): boolean {
  return ctx.allMelds.some(
    (m) => (m.kind === 'pong' || m.kind === 'kong') && m.tiles[0] === tile
  );
}

function countExposedAndConcealedKongs(ctx: PatternDetectContext): number {
  return ctx.allMelds.filter((m) => m.kind === 'kong').length;
}

export const HK_PATTERNS: readonly PatternDef[] = [
  {
    id: 'hk_zimo',
    mode: 'hk',
    category: 'basic',
    nameZh: '自摸',
    nameEn: 'Self-Draw',
    defaultFan: 1,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['5m', '5m'],
    descriptionZh: '自己摸到最後一隻牌而胡牌。',
    descriptionEn: 'Win by drawing the winning tile yourself.',
    detect: ({ input, decomp }) =>
      input.winMethod === 'zimo' && decomp.shape !== 'flower_win' ? 1 : 0,
  },
  {
    id: 'hk_no_flower',
    mode: 'hk',
    category: 'flower',
    nameZh: '無花',
    nameEn: 'No Flowers',
    defaultFan: 1,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['1m', '2m', '3m', '4p', '5p', '6p', '7s', '8s', '9s'],
    descriptionZh: '整鋪牌沒有摸到任何花牌。',
    descriptionEn: 'Win with zero flower tiles.',
    detect: ({ input }) => (input.flowers.length === 0 ? 1 : 0),
  },
  {
    id: 'hk_seat_flower',
    mode: 'hk',
    category: 'flower',
    nameZh: '正花',
    nameEn: 'Seat Flower',
    defaultFan: 1,
    defaultEnabled: true,
    repeatable: true,
    excludes: [],
    exampleTiles: ['f1', 'f5'],
    descriptionZh: '花牌號碼與當局門風吻合（東=1春梅、南=2夏蘭、西=3秋菊、北=4冬竹）。',
    descriptionEn: 'Each flower tile matching your current seat wind.',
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
    id: 'hk_one_flower_set',
    mode: 'hk',
    category: 'flower',
    nameZh: '一台花',
    nameEn: 'Full Flower Set',
    defaultFan: 2,
    defaultEnabled: true,
    repeatable: true,
    excludes: [],
    exampleTiles: ['f1', 'f2', 'f3', 'f4'],
    descriptionZh: '集齊春夏秋冬或梅蘭菊竹整套 4 隻花牌。',
    descriptionEn: 'Collect all 4 seasons or all 4 plants.',
    exclusionNoteZh: '取代該套花牌中的正花番數',
    exclusionNoteEn: 'Replaces the seat flower inside that set',
    detect: ({ input }) => {
      let sets = 0;
      if (hasFlowerSet(input.flowers, FLOWER_SEASON_TILES)) sets++;
      if (hasFlowerSet(input.flowers, FLOWER_PLANT_TILES)) sets++;
      return sets;
    },
  },
  {
    id: 'hk_all_chows',
    mode: 'hk',
    category: 'chow',
    nameZh: '平胡',
    nameEn: 'All Chows',
    defaultFan: 1,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['1m', '2m', '3m', '4p', '5p', '6p', '7s', '8s', '9s', '2s', '3s', '4s', '5p', '5p'],
    descriptionZh: '四副牌全為順子，沒有刻子或槓牌。',
    descriptionEn: 'Four sequences (chows) plus a pair, with no triplets.',
    detect: ({ decomp, allMelds }) =>
      decomp.shape === 'standard' && allMelds.every((m) => m.kind === 'chow') ? 1 : 0,
  },
  {
    id: 'hk_concealed',
    mode: 'hk',
    category: 'basic',
    nameZh: '門前清',
    nameEn: 'Fully Concealed',
    defaultFan: 1,
    defaultEnabled: false,
    excludes: [],
    exampleTiles: ['1m', '2m', '3m', '4p', '5p', '6p'],
    descriptionZh: '無上、碰或明槓（舊章預設 0 番關閉，可於家規開啟）。',
    descriptionEn: 'No exposed melds (off by default in Classic HK; toggleable in House Rules).',
    detect: ({ isFullyConcealed, decomp }) =>
      decomp.shape !== 'flower_win' && isFullyConcealed ? 1 : 0,
  },
  {
    id: 'hk_red_dragon',
    mode: 'hk',
    category: 'honor',
    nameZh: '紅中',
    nameEn: 'Red Dragon',
    defaultFan: 1,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['5z', '5z', '5z'],
    descriptionZh: '擁有紅中刻子或槓。',
    descriptionEn: 'Triplet or kong of Red Dragon.',
    detect: (ctx) => (hasTripletOrKongOf(ctx, '5z') ? 1 : 0),
  },
  {
    id: 'hk_green_dragon',
    mode: 'hk',
    category: 'honor',
    nameZh: '發財',
    nameEn: 'Green Dragon',
    defaultFan: 1,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['6z', '6z', '6z'],
    descriptionZh: '擁有發財刻子或槓。',
    descriptionEn: 'Triplet or kong of Green Dragon.',
    detect: (ctx) => (hasTripletOrKongOf(ctx, '6z') ? 1 : 0),
  },
  {
    id: 'hk_white_dragon',
    mode: 'hk',
    category: 'honor',
    nameZh: '白板',
    nameEn: 'White Dragon',
    defaultFan: 1,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['7z', '7z', '7z'],
    descriptionZh: '擁有白板刻子或槓。',
    descriptionEn: 'Triplet or kong of White Dragon.',
    detect: (ctx) => (hasTripletOrKongOf(ctx, '7z') ? 1 : 0),
  },
  {
    id: 'hk_seat_wind',
    mode: 'hk',
    category: 'honor',
    nameZh: '門風',
    nameEn: 'Seat Wind',
    defaultFan: 1,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['1z', '1z', '1z'],
    descriptionZh: '擁有與自己當局門風相同的風牌刻子或槓。',
    descriptionEn: 'Triplet or kong of your current seat wind.',
    detect: (ctx) => (hasTripletOrKongOf(ctx, getWindTileId(ctx.input.seatWind)) ? 1 : 0),
  },
  {
    id: 'hk_round_wind',
    mode: 'hk',
    category: 'honor',
    nameZh: '圈風',
    nameEn: 'Round Wind',
    defaultFan: 1,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['2z', '2z', '2z'],
    descriptionZh: '擁有與當局圈風相同的風牌刻子或槓。',
    descriptionEn: 'Triplet or kong of the prevailing round wind.',
    detect: (ctx) => (hasTripletOrKongOf(ctx, getWindTileId(ctx.input.roundWind)) ? 1 : 0),
  },
  {
    id: 'hk_robbing_kong',
    mode: 'hk',
    category: 'context',
    nameZh: '搶槓',
    nameEn: 'Robbing a Kong',
    defaultFan: 1,
    defaultEnabled: true,
    isContextOnly: true,
    excludes: [],
    exampleTiles: ['4m', '4m', '4m', '4m'],
    descriptionZh: '別家加槓時搶胡該張牌（當作該家出銃）。',
    descriptionEn: 'Win by robbing another player’s added kong.',
    detect: ({ input }) => (input.contextFlags.robbingKong ? 1 : 0),
  },
  {
    id: 'hk_kong_win',
    mode: 'hk',
    category: 'context',
    nameZh: '槓上自摸',
    nameEn: 'Win on Kong Draw',
    defaultFan: 1,
    defaultEnabled: true,
    isContextOnly: true,
    excludes: [],
    exampleTiles: ['8p', '8p', '8p', '8p'],
    descriptionZh: '開槓後於槓尾補牌直接自摸食胡。',
    descriptionEn: 'Self-draw win on the replacement tile after a kong.',
    detect: ({ input }) => (input.contextFlags.kongWin ? 1 : 0),
  },
  {
    id: 'hk_flower_win_draw',
    mode: 'hk',
    category: 'context',
    nameZh: '花上自摸',
    nameEn: 'Win on Flower Draw',
    defaultFan: 1,
    defaultEnabled: true,
    isContextOnly: true,
    excludes: [],
    exampleTiles: ['f1'],
    descriptionZh: '摸花補牌後直接自摸食胡。',
    descriptionEn: 'Self-draw win on the replacement tile after drawing a flower.',
    detect: ({ input }) => (input.contextFlags.flowerWin ? 1 : 0),
  },
  {
    id: 'hk_last_tile',
    mode: 'hk',
    category: 'context',
    nameZh: '海底撈月',
    nameEn: 'Last Tile Win',
    defaultFan: 1,
    defaultEnabled: true,
    isContextOnly: true,
    excludes: [],
    exampleTiles: ['9s'],
    descriptionZh: '摸牌山最後一張牌自摸食胡。',
    descriptionEn: 'Win on the very last tile of the wall.',
    detect: ({ input }) => (input.contextFlags.lastTile ? 1 : 0),
  },
  {
    id: 'hk_all_pongs',
    mode: 'hk',
    category: 'pong',
    nameZh: '碰碰胡',
    nameEn: 'All Triplets',
    defaultFan: 3,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['2m', '2m', '2m', '5p', '5p', '5p', '8s', '8s', '8s', '1z', '1z', '1z', '9m', '9m'],
    descriptionZh: '四副牌全為刻子或槓，加一對眼。',
    descriptionEn: 'Four triplets/kongs plus one pair.',
    detect: ({ decomp, allMelds }) =>
      decomp.shape === 'standard' &&
      allMelds.length === 4 &&
      allMelds.every((m) => m.kind === 'pong' || m.kind === 'kong')
        ? 1
        : 0,
  },
  {
    id: 'hk_mixed_suit',
    mode: 'hk',
    category: 'suit',
    nameZh: '混一色',
    nameEn: 'Half Flush',
    defaultFan: 3,
    defaultEnabled: true,
    excludes: [],
    exampleTiles: ['1m', '2m', '3m', '5m', '5m', '5m', '1z', '1z', '1z', '5z', '5z', '5z', '9m', '9m'],
    descriptionZh: '整副牌只由同一門花色（萬/筒/索）及字牌組成。',
    descriptionEn: 'Tiles from a single number suit plus honor tiles.',
    detect: ({ decomp, allRegularTiles }) => {
      if (decomp.shape === 'flower_win') return 0;
      const { numberSuits, honors } = getSuitCounts(allRegularTiles);
      return numberSuits.size === 1 && honors > 0 ? 1 : 0;
    },
  },
  {
    id: 'hk_seven_rob_one',
    mode: 'hk',
    category: 'flower',
    nameZh: '七搶一',
    nameEn: 'Seven Rob One',
    defaultFan: 3,
    defaultEnabled: true,
    isContextOnly: true,
    excludes: ['hk_one_flower_set', 'hk_seat_flower'],
    exampleTiles: ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8'],
    descriptionZh: '持有 7 隻花牌時搶別家第 8 隻花直接食胡（可於設定調至 8 番）。',
    descriptionEn: 'Hold 7 flowers and rob the 8th flower from an opponent to win.',
    exclusionNoteZh: '不另計一台花及正花',
    exclusionNoteEn: 'Excludes Full Flower Set and Seat Flower',
    detect: ({ input }) => (input.contextFlags.sevenRobOne ? 1 : 0),
  },
  {
    id: 'hk_mixed_terminals',
    mode: 'hk',
    category: 'special',
    nameZh: '花么九',
    nameEn: 'All Terminals & Honors',
    defaultFan: 4,
    defaultEnabled: true,
    excludes: ['hk_all_pongs'],
    exampleTiles: ['1m', '1m', '1m', '9p', '9p', '9p', '1z', '1z', '1z', '5z', '5z', '5z', '9s', '9s'],
    descriptionZh: '全副牌由么九（1/9）及字牌刻子與眼組成。',
    descriptionEn: 'Hand made entirely of terminals (1/9) and honors.',
    exclusionNoteZh: '不另計碰碰胡',
    exclusionNoteEn: 'Excludes All Triplets',
    detect: ({ decomp, allRegularTiles }) => {
      if (decomp.shape !== 'standard') return 0;
      const { numberSuits, honors } = getSuitCounts(allRegularTiles);
      return numberSuits.size > 0 && honors > 0 && allRegularTiles.every(isOrphan) ? 1 : 0;
    },
  },
  {
    id: 'hk_small_three_dragons',
    mode: 'hk',
    category: 'honor',
    nameZh: '小三元',
    nameEn: 'Little Three Dragons',
    defaultFan: 5,
    defaultEnabled: true,
    excludes: ['hk_red_dragon', 'hk_green_dragon', 'hk_white_dragon'],
    exampleTiles: ['5z', '5z', '5z', '6z', '6z', '6z', '7z', '7z'],
    descriptionZh: '中、發、白其中兩組為刻子／槓，餘下一組作眼。',
    descriptionEn: 'Two dragon triplets/kongs and the third dragon as the pair.',
    exclusionNoteZh: '不另計個別三元牌',
    exclusionNoteEn: 'Excludes individual Dragon triplets',
    detect: (ctx) => {
      if (ctx.decomp.shape !== 'standard') return 0;
      const dragons: TileId[] = ['5z', '6z', '7z'];
      const triCount = dragons.filter((d) => hasTripletOrKongOf(ctx, d)).length;
      const pairIsDragon = dragons.includes(ctx.decomp.pair[0]);
      return triCount === 2 && pairIsDragon ? 1 : 0;
    },
  },
  {
    id: 'hk_small_four_winds',
    mode: 'hk',
    category: 'honor',
    nameZh: '小四喜',
    nameEn: 'Little Four Winds',
    defaultFan: 6,
    defaultEnabled: true,
    excludes: ['hk_seat_wind', 'hk_round_wind'],
    exampleTiles: ['1z', '1z', '1z', '2z', '2z', '2z', '3z', '3z', '3z', '4z', '4z'],
    descriptionZh: '東南西北其中三組為刻子／槓，餘下一風作眼。',
    descriptionEn: 'Three wind triplets/kongs and the fourth wind as the pair.',
    exclusionNoteZh: '不另計門風及圈風',
    exclusionNoteEn: 'Excludes Seat Wind and Round Wind',
    detect: (ctx) => {
      if (ctx.decomp.shape !== 'standard') return 0;
      const winds: TileId[] = ['1z', '2z', '3z', '4z'];
      const triCount = winds.filter((w) => hasTripletOrKongOf(ctx, w)).length;
      const pairIsWind = winds.includes(ctx.decomp.pair[0]);
      return triCount === 3 && pairIsWind ? 1 : 0;
    },
  },
  {
    id: 'hk_pure_suit',
    mode: 'hk',
    category: 'suit',
    nameZh: '清一色',
    nameEn: 'Full Flush',
    defaultFan: 7,
    defaultEnabled: true,
    excludes: ['hk_mixed_suit'],
    exampleTiles: ['1m', '1m', '1m', '2m', '3m', '4m', '5m', '6m', '7m', '8m', '8m', '8m', '9m', '9m'],
    descriptionZh: '整副牌全屬同一門花色（全萬、全筒或全索），無字牌。',
    descriptionEn: 'All tiles from a single number suit with no honors.',
    exclusionNoteZh: '不另計混一色',
    exclusionNoteEn: 'Excludes Half Flush',
    detect: ({ decomp, allRegularTiles }) => {
      if (decomp.shape === 'flower_win') return 0;
      const { numberSuits, honors } = getSuitCounts(allRegularTiles);
      return numberSuits.size === 1 && honors === 0 ? 1 : 0;
    },
  },
  {
    id: 'hk_big_three_dragons',
    mode: 'hk',
    category: 'honor',
    nameZh: '大三元',
    nameEn: 'Big Three Dragons',
    defaultFan: 8,
    defaultEnabled: true,
    excludes: ['hk_red_dragon', 'hk_green_dragon', 'hk_white_dragon'],
    exampleTiles: ['5z', '5z', '5z', '6z', '6z', '6z', '7z', '7z', '7z'],
    descriptionZh: '集齊紅中、發財、白板三副刻子或槓。',
    descriptionEn: 'Triplets or kongs of all three Dragons.',
    exclusionNoteZh: '不另計個別三元牌',
    exclusionNoteEn: 'Excludes individual Dragon triplets',
    detect: (ctx) => {
      if (ctx.decomp.shape !== 'standard') return 0;
      return (['5z', '6z', '7z'] as TileId[]).every((d) => hasTripletOrKongOf(ctx, d)) ? 1 : 0;
    },
  },
  {
    id: 'hk_big_four_winds',
    mode: 'hk',
    category: 'honor',
    nameZh: '大四喜',
    nameEn: 'Big Four Winds',
    defaultFan: 'limit',
    defaultEnabled: true,
    excludes: [
      'hk_all_pongs',
      'hk_seat_wind',
      'hk_round_wind',
      'hk_small_four_winds',
      'hk_zimo',
      'hk_no_flower',
      'hk_seat_flower',
      'hk_one_flower_set',
      'hk_concealed',
    ],
    exampleTiles: ['1z', '1z', '1z', '2z', '2z', '2z', '3z', '3z', '3z', '4z', '4z', '4z', '5p', '5p'],
    descriptionZh: '集齊東、南、西、北四副刻子或槓。',
    descriptionEn: 'Triplets or kongs of all four Winds.',
    exclusionNoteZh: '爆棚例牌，不計碰碰胡、門風、圈風',
    exclusionNoteEn: 'Limit hand; excludes All Triplets & Winds',
    detect: (ctx) => {
      if (ctx.decomp.shape !== 'standard') return 0;
      return (['1z', '2z', '3z', '4z'] as TileId[]).every((w) => hasTripletOrKongOf(ctx, w)) ? 1 : 0;
    },
  },
  {
    id: 'hk_all_honors',
    mode: 'hk',
    category: 'special',
    nameZh: '字一色',
    nameEn: 'All Honors',
    defaultFan: 'limit',
    defaultEnabled: true,
    excludes: [
      'hk_mixed_suit',
      'hk_all_pongs',
      'hk_mixed_terminals',
      'hk_red_dragon',
      'hk_green_dragon',
      'hk_white_dragon',
      'hk_seat_wind',
      'hk_round_wind',
      'hk_zimo',
      'hk_no_flower',
      'hk_seat_flower',
      'hk_one_flower_set',
      'hk_concealed',
    ],
    exampleTiles: ['1z', '1z', '1z', '2z', '2z', '2z', '5z', '5z', '5z', '6z', '6z', '6z', '7z', '7z'],
    descriptionZh: '全副牌全由風牌及三元牌組成。',
    descriptionEn: 'Every tile in the hand is an honor tile.',
    exclusionNoteZh: '爆棚例牌，不計混一色、碰碰胡、字牌刻子',
    exclusionNoteEn: 'Limit hand; excludes Half Flush, All Triplets, Honors',
    detect: ({ decomp, allRegularTiles }) =>
      decomp.shape !== 'flower_win' && allRegularTiles.length > 0 && allRegularTiles.every(isHonor)
        ? 1
        : 0,
  },
  {
    id: 'hk_all_terminals',
    mode: 'hk',
    category: 'special',
    nameZh: '清么九',
    nameEn: 'All Terminals',
    defaultFan: 'limit',
    defaultEnabled: true,
    excludes: [
      'hk_all_pongs',
      'hk_mixed_terminals',
      'hk_zimo',
      'hk_no_flower',
      'hk_seat_flower',
      'hk_one_flower_set',
      'hk_concealed',
    ],
    exampleTiles: ['1m', '1m', '1m', '9m', '9m', '9m', '1p', '1p', '1p', '9s', '9s', '9s', '1s', '1s'],
    descriptionZh: '全副牌只由一、九數字牌組成，不含任何字牌。',
    descriptionEn: 'Hand made strictly of 1 and 9 terminal tiles.',
    exclusionNoteZh: '爆棚例牌，不計碰碰胡、花么九',
    exclusionNoteEn: 'Limit hand; excludes All Triplets & Mixed Terminals',
    detect: ({ decomp, allRegularTiles }) =>
      decomp.shape === 'standard' && allRegularTiles.every(isTerminal) ? 1 : 0,
  },
  {
    id: 'hk_thirteen_orphans',
    mode: 'hk',
    category: 'special',
    nameZh: '十三么',
    nameEn: 'Thirteen Orphans',
    defaultFan: 'limit',
    defaultEnabled: true,
    excludes: [
      'hk_zimo',
      'hk_no_flower',
      'hk_seat_flower',
      'hk_one_flower_set',
      'hk_concealed',
    ],
    exampleTiles: ['1m', '9m', '1p', '9p', '1s', '9s', '1z', '2z', '3z', '4z', '5z', '6z', '7z', '7z'],
    descriptionZh: '集齊一九萬、一九筒、一九索及東南西北中發白各一，再加其中任意一隻作眼。',
    descriptionEn: 'One of each terminal and honor tile plus one duplicate.',
    exclusionNoteZh: '爆棚例牌',
    exclusionNoteEn: 'Limit hand',
    detect: ({ decomp }) => (decomp.shape === 'thirteen_orphans' ? 1 : 0),
  },
  {
    id: 'hk_four_concealed_pongs',
    mode: 'hk',
    category: 'pong',
    nameZh: '坎坎胡',
    nameEn: 'Four Concealed Triplets',
    defaultFan: 'limit',
    defaultEnabled: true,
    excludes: [
      'hk_all_pongs',
      'hk_zimo',
      'hk_no_flower',
      'hk_seat_flower',
      'hk_one_flower_set',
      'hk_concealed',
    ],
    exampleTiles: ['1m', '1m', '1m', '4p', '4p', '4p', '7s', '7s', '7s', '5z', '5z', '5z', '9m', '9m'],
    descriptionZh: '四組暗刻（自摸或單吊眼食胡）加一對眼，無碰無明槓。',
    descriptionEn: 'Four concealed triplets/kongs plus a pair (no open calls; discard allowed only on pair wait).',
    exclusionNoteZh: '爆棚例牌，不計碰碰胡',
    exclusionNoteEn: 'Limit hand; excludes All Triplets',
    detect: ({ decomp, allMelds }) => {
      if (decomp.shape !== 'standard') return 0;
      const concealedPongs = allMelds.filter(
        (m) => (m.kind === 'pong' || m.kind === 'kong') && m.isConcealed
      );
      return concealedPongs.length === 4 ? 1 : 0;
    },
  },
  {
    id: 'hk_nine_gates',
    mode: 'hk',
    category: 'special',
    nameZh: '九子連環',
    nameEn: 'Nine Gates',
    defaultFan: 'limit',
    defaultEnabled: true,
    excludes: [
      'hk_pure_suit',
      'hk_mixed_suit',
      'hk_zimo',
      'hk_no_flower',
      'hk_seat_flower',
      'hk_one_flower_set',
      'hk_concealed',
    ],
    exampleTiles: ['1m', '1m', '1m', '2m', '3m', '4m', '5m', '6m', '7m', '8m', '9m', '9m', '9m', '5m'],
    descriptionZh: '門清清一色「1112345678999」再加同門任意一隻胡牌。',
    descriptionEn: 'Concealed pure suit 1112345678999 plus any tile of the same suit.',
    exclusionNoteZh: '爆棚例牌，不計清一色',
    exclusionNoteEn: 'Limit hand; excludes Full Flush',
    detect: ({ decomp, isFullyConcealed, allRegularTiles }) => {
      if (decomp.shape !== 'standard' || !isFullyConcealed || allRegularTiles.length !== 14) {
        return 0;
      }
      const { numberSuits, honors } = getSuitCounts(allRegularTiles);
      if (numberSuits.size !== 1 || honors > 0) return 0;
      const rankCounts = new Array<number>(10).fill(0);
      for (const t of allRegularTiles) {
        rankCounts[parseTile(t).rank]++;
      }
      if (rankCounts[1] < 3 || rankCounts[9] < 3) return 0;
      for (let r = 2; r <= 8; r++) {
        if (rankCounts[r] < 1) return 0;
      }
      return 1;
    },
  },
  {
    id: 'hk_four_kongs',
    mode: 'hk',
    category: 'special',
    nameZh: '十八羅漢',
    nameEn: 'Four Kongs',
    defaultFan: 'limit',
    defaultEnabled: true,
    excludes: [
      'hk_all_pongs',
      'hk_zimo',
      'hk_no_flower',
      'hk_seat_flower',
      'hk_one_flower_set',
      'hk_concealed',
    ],
    exampleTiles: ['1m', '1m', '1m', '1m', '5p', '5p', '5p', '5p', '9s', '9s', '9s', '9s', '1z', '1z'],
    descriptionZh: '開出四組槓（明暗槓皆可）加一對眼食胡。',
    descriptionEn: 'Four declared kongs (exposed or concealed) plus a pair.',
    exclusionNoteZh: '爆棚例牌，不計碰碰胡',
    exclusionNoteEn: 'Limit hand; excludes All Triplets',
    detect: (ctx) => (countExposedAndConcealedKongs(ctx) === 4 ? 1 : 0),
  },
  {
    id: 'hk_eight_flowers',
    mode: 'hk',
    category: 'flower',
    nameZh: '八仙過海',
    nameEn: 'All Eight Flowers',
    defaultFan: 'limit',
    defaultEnabled: true,
    excludes: [
      'hk_one_flower_set',
      'hk_seat_flower',
      'hk_seven_rob_one',
      'hk_zimo',
      'hk_no_flower',
      'hk_concealed',
    ],
    exampleTiles: ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8'],
    descriptionZh: '摸齊全部 8 隻花牌即刻食胡。',
    descriptionEn: 'Collect all 8 flowers to win immediately.',
    exclusionNoteZh: '爆棚例牌，不計一台花及正花',
    exclusionNoteEn: 'Limit hand; excludes Full Flower Set & Seat Flowers',
    detect: ({ input }) =>
      input.flowers.length === 8 || Boolean(input.contextFlags.eightFlowers) ? 1 : 0,
  },
  {
    id: 'hk_heavenly',
    mode: 'hk',
    category: 'context',
    nameZh: '天胡',
    nameEn: 'Heavenly Hand',
    defaultFan: 'limit',
    defaultEnabled: true,
    isContextOnly: true,
    excludes: [
      'hk_zimo',
      'hk_no_flower',
      'hk_seat_flower',
      'hk_one_flower_set',
      'hk_concealed',
    ],
    exampleTiles: ['1m', '2m', '3m', '4p', '5p', '6p', '7s', '8s', '9s', '1z', '1z', '1z', '5z', '5z'],
    descriptionZh: '莊家配牌補花後即刻成胡（未打過第一張牌）。',
    descriptionEn: 'Dealer wins immediately on the opening deal.',
    exclusionNoteZh: '爆棚例牌',
    exclusionNoteEn: 'Limit hand',
    detect: ({ input }) => (input.contextFlags.heavenly ? 1 : 0),
  },
  {
    id: 'hk_earthly',
    mode: 'hk',
    category: 'context',
    nameZh: '地胡',
    nameEn: 'Earthly Hand',
    defaultFan: 'limit',
    defaultEnabled: true,
    isContextOnly: true,
    excludes: [
      'hk_zimo',
      'hk_no_flower',
      'hk_seat_flower',
      'hk_one_flower_set',
      'hk_concealed',
    ],
    exampleTiles: ['1m', '2m', '3m', '4p', '5p', '6p', '7s', '8s', '9s', '2z', '2z', '2z', '6z', '6z'],
    descriptionZh: '閒家摸入第一張牌即自摸，或食莊家打出嘅第一隻牌。',
    descriptionEn: 'Non-dealer wins on first drawn tile or dealer’s first discard.',
    exclusionNoteZh: '爆棚例牌',
    exclusionNoteEn: 'Limit hand',
    detect: ({ input }) => (input.contextFlags.earthly ? 1 : 0),
  },
  {
    id: 'hk_double_kong_win',
    mode: 'hk',
    category: 'context',
    nameZh: '連槓開花',
    nameEn: 'Double Kong Win',
    defaultFan: 'limit',
    defaultEnabled: true,
    isContextOnly: true,
    excludes: [
      'hk_kong_win',
      'hk_zimo',
      'hk_no_flower',
      'hk_seat_flower',
      'hk_one_flower_set',
      'hk_concealed',
    ],
    exampleTiles: ['3m', '3m', '3m', '3m', '7p', '7p', '7p', '7p'],
    descriptionZh: '連續開槓兩次（或以上）後補牌自摸食胡。',
    descriptionEn: 'Self-draw win after two or more consecutive kongs.',
    exclusionNoteZh: '爆棚例牌，不計槓上自摸',
    exclusionNoteEn: 'Limit hand; excludes Win on Kong Draw',
    detect: ({ input }) => (input.contextFlags.doubleKongWin ? 1 : 0),
  },
];
