import { describe, expect, it } from 'vitest';
import {
  ALL_TILES,
  FLOWER_TILES,
  REGULAR_TILES,
  getSeatFlowerIds,
  getWindTileId,
  isFlower,
  isHonor,
  isOrphan,
  isSimple,
  isTerminal,
  isValidTileId,
  parseTile,
  sortTiles,
} from '../engine/tiles';

describe('tiles domain model', () => {
  it('defines exactly 42 tiles (34 regular + 8 flowers)', () => {
    expect(ALL_TILES.length).toBe(42);
    expect(REGULAR_TILES.length).toBe(34);
    expect(FLOWER_TILES.length).toBe(8);
  });

  it('validates tile IDs strictly', () => {
    expect(isValidTileId('1m')).toBe(true);
    expect(isValidTileId('9m')).toBe(true);
    expect(isValidTileId('7z')).toBe(true);
    expect(isValidTileId('f1')).toBe(true);
    expect(isValidTileId('f8')).toBe(true);
    expect(isValidTileId('0m')).toBe(false);
    expect(isValidTileId('8z')).toBe(false);
    expect(isValidTileId('f9')).toBe(false);
    expect(isValidTileId('red')).toBe(false);
  });

  it('maps seat wind to seat flowers and wind tiles', () => {
    expect(getSeatFlowerIds('E')).toEqual(['f1', 'f5']);
    expect(getSeatFlowerIds('S')).toEqual(['f2', 'f6']);
    expect(getSeatFlowerIds('W')).toEqual(['f3', 'f7']);
    expect(getSeatFlowerIds('N')).toEqual(['f4', 'f8']);

    expect(getWindTileId('E')).toBe('1z');
    expect(getWindTileId('S')).toBe('2z');
    expect(getWindTileId('W')).toBe('3z');
    expect(getWindTileId('N')).toBe('4z');
  });

  it('classifies terminal, honor, simple, orphan, and flower tiles accurately', () => {
    expect(isTerminal('1m')).toBe(true);
    expect(isTerminal('9s')).toBe(true);
    expect(isTerminal('5p')).toBe(false);
    expect(isHonor('1z')).toBe(true);
    expect(isHonor('7z')).toBe(true);
    expect(isHonor('f1')).toBe(false);
    expect(isFlower('f4')).toBe(true);
    expect(isSimple('5p')).toBe(true);
    expect(isSimple('1p')).toBe(false);

    expect(isOrphan('1m') && isOrphan('9s') && isOrphan('7z')).toBe(true);
    expect(isOrphan('5p')).toBe(false);
    expect(isOrphan('f1')).toBe(false);
    expect(parseTile('6z')).toEqual({ suit: 'z', rank: 6 });
  });

  it('sorts tiles deterministically: m -> p -> s -> z -> f', () => {
    const sorted = sortTiles(['f2', '5z', '3s', '1m', '9p', '1z', 'f1']);
    expect(sorted).toEqual(['1m', '9p', '3s', '1z', '5z', 'f1', 'f2']);
  });
});
