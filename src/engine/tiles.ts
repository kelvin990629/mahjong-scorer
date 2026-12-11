import type { Suit, TileId, Wind } from './types';

export const MAN_TILES = [
  '1m', '2m', '3m', '4m', '5m', '6m', '7m', '8m', '9m',
] as const satisfies readonly TileId[];

export const PIN_TILES = [
  '1p', '2p', '3p', '4p', '5p', '6p', '7p', '8p', '9p',
] as const satisfies readonly TileId[];

export const SOU_TILES = [
  '1s', '2s', '3s', '4s', '5s', '6s', '7s', '8s', '9s',
] as const satisfies readonly TileId[];

export const WIND_TILES = ['1z', '2z', '3z', '4z'] as const satisfies readonly TileId[];
export const DRAGON_TILES = ['5z', '6z', '7z'] as const satisfies readonly TileId[];
export const HONOR_TILES = [...WIND_TILES, ...DRAGON_TILES] as const satisfies readonly TileId[];

export const FLOWER_SEASON_TILES = ['f1', 'f2', 'f3', 'f4'] as const satisfies readonly TileId[];
export const FLOWER_PLANT_TILES = ['f5', 'f6', 'f7', 'f8'] as const satisfies readonly TileId[];
export const FLOWER_TILES = [
  ...FLOWER_SEASON_TILES,
  ...FLOWER_PLANT_TILES,
] as const satisfies readonly TileId[];

export const REGULAR_TILES = [
  ...MAN_TILES,
  ...PIN_TILES,
  ...SOU_TILES,
  ...HONOR_TILES,
] as const satisfies readonly TileId[];

export const ALL_TILES = [
  ...REGULAR_TILES,
  ...FLOWER_TILES,
] as const satisfies readonly TileId[];

export const TERMINAL_TILES = [
  '1m', '9m', '1p', '9p', '1s', '9s',
] as const satisfies readonly TileId[];

export const ORPHAN_TILES = [
  ...TERMINAL_TILES,
  ...HONOR_TILES,
] as const satisfies readonly TileId[];

const TILE_SET = new Set<string>(ALL_TILES);
const TILE_ORDER = new Map<TileId, number>(ALL_TILES.map((t, idx) => [t, idx]));

export const REGULAR_TILE_INDEX = new Map<TileId, number>(
  REGULAR_TILES.map((t, idx) => [t, idx])
);

export function isValidTileId(s: string): s is TileId {
  return TILE_SET.has(s);
}

export function parseTile(id: TileId): { suit: Suit; rank: number } {
  if (id.startsWith('f')) {
    return { suit: 'f', rank: Number(id.slice(1)) };
  }
  return {
    suit: id[1] as Exclude<Suit, 'f'>,
    rank: Number(id[0]),
  };
}

export function isFlower(id: TileId): boolean {
  return id.startsWith('f');
}

export function isHonor(id: TileId): boolean {
  return id.endsWith('z');
}

export function isTerminal(id: TileId): boolean {
  if (isFlower(id) || isHonor(id)) return false;
  const r = Number(id[0]);
  return r === 1 || r === 9;
}

export function isSimple(id: TileId): boolean {
  if (isFlower(id) || isHonor(id)) return false;
  const r = Number(id[0]);
  return r >= 2 && r <= 8;
}

export function isOrphan(id: TileId): boolean {
  return isTerminal(id) || isHonor(id);
}

export function getSeatFlowerIds(seatWind: Wind): [TileId, TileId] {
  switch (seatWind) {
    case 'E':
      return ['f1', 'f5'];
    case 'S':
      return ['f2', 'f6'];
    case 'W':
      return ['f3', 'f7'];
    case 'N':
      return ['f4', 'f8'];
  }
}

export function getWindTileId(wind: Wind): TileId {
  switch (wind) {
    case 'E':
      return '1z';
    case 'S':
      return '2z';
    case 'W':
      return '3z';
    case 'N':
      return '4z';
  }
}

export function sortTiles(tiles: readonly TileId[]): TileId[] {
  return [...tiles].sort(
    (a, b) => (TILE_ORDER.get(a) ?? 999) - (TILE_ORDER.get(b) ?? 999)
  );
}

export function makeTileId(suit: 'm' | 'p' | 's' | 'z', rank: number): TileId {
  const id = `${rank}${suit}`;
  if (!isValidTileId(id)) {
    throw new Error(`Invalid tile: ${id}`);
  }
  return id;
}

const ZH_NUMERALS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const HONOR_ZH = ['', '東', '南', '西', '北', '紅中', '發財', '白板'];
const HONOR_SHORT = ['', '東', '南', '西', '北', '中', '發', '白'];
const HONOR_EN = ['', 'East', 'South', 'West', 'North', 'Red Dragon', 'Green Dragon', 'White Dragon'];
const FLOWER_ZH = ['', '春', '夏', '秋', '冬', '梅', '蘭', '菊', '竹'];
const FLOWER_EN = ['', 'Spring', 'Summer', 'Autumn', 'Winter', 'Plum', 'Orchid', 'Chrysanthemum', 'Bamboo'];

export const TILE_LABELS: Record<TileId, { zh: string; en: string; shortZh: string }> =
  Object.fromEntries(
    ALL_TILES.map((id) => {
      const { suit, rank } = parseTile(id);
      if (suit === 'm') {
        return [id, { zh: `${ZH_NUMERALS[rank]}萬`, shortZh: `${rank}萬`, en: `${rank} Wan` }];
      }
      if (suit === 'p') {
        return [id, { zh: `${ZH_NUMERALS[rank]}筒`, shortZh: `${rank}筒`, en: `${rank} Pin` }];
      }
      if (suit === 's') {
        return [id, { zh: `${ZH_NUMERALS[rank]}索`, shortZh: `${rank}索`, en: `${rank} Sou` }];
      }
      if (suit === 'z') {
        return [id, { zh: HONOR_ZH[rank], shortZh: HONOR_SHORT[rank], en: HONOR_EN[rank] }];
      }
      return [
        id,
        {
          zh: `${FLOWER_ZH[rank]}花`,
          shortZh: FLOWER_ZH[rank],
          en: `${FLOWER_EN[rank]} (${((rank - 1) % 4) + 1})`,
        },
      ];
    })
  ) as Record<TileId, { zh: string; en: string; shortZh: string }>;
