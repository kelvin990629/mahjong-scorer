import React, { useMemo, useState } from 'react';
import type { Meld, MeldType, TileId } from '../engine/types';
import {
  FLOWER_TILES,
  HONOR_TILES,
  MAN_TILES,
  PIN_TILES,
  SOU_TILES,
  isFlower,
  parseTile,
} from '../engine/tiles';
import { MahjongTile } from './MahjongTile';

export type PickTargetMode = 'concealed' | 'replace' | 'chow' | 'pong' | 'kong_exposed' | 'kong_concealed';

interface TileKeyboardProps {
  concealedTiles: TileId[];
  exposedMelds: Meld[];
  flowers: TileId[];
  pickTarget: PickTargetMode;
  onChangePickTarget: (target: PickTargetMode) => void;
  onPickTile: (tile: TileId) => void;
  onAddMeld: (meld: Meld) => void;
  hasSelectedConcealed: boolean;
  lang: 'zh' | 'bilingual' | 'en';
}

type SuitTab = 'm' | 'p' | 's' | 'z' | 'f';

export const TileKeyboard: React.FC<TileKeyboardProps> = ({
  concealedTiles,
  exposedMelds,
  flowers,
  pickTarget,
  onChangePickTarget,
  onPickTile,
  onAddMeld,
  hasSelectedConcealed,
  lang,
}) => {
  const [suitTab, setSuitTab] = useState<SuitTab>('m');

  const usedCounts = useMemo(() => {
    const map = new Map<TileId, number>();
    const add = (t: TileId) => map.set(t, (map.get(t) ?? 0) + 1);
    concealedTiles.forEach(add);
    exposedMelds.forEach((m) => m.tiles.forEach(add));
    flowers.forEach(add);
    return map;
  }, [concealedTiles, exposedMelds, flowers]);

  const tilesInTab: readonly TileId[] = useMemo(() => {
    switch (suitTab) {
      case 'm':
        return MAN_TILES;
      case 'p':
        return PIN_TILES;
      case 's':
        return SOU_TILES;
      case 'z':
        return HONOR_TILES;
      case 'f':
        return FLOWER_TILES;
    }
  }, [suitTab]);

  const handleTileTap = (tile: TileId) => {
    if (isFlower(tile) || pickTarget === 'concealed' || pickTarget === 'replace') {
      onPickTile(tile);
      return;
    }

    if (pickTarget === 'chow') {
      const { suit, rank } = parseTile(tile);
      if (suit === 'z' || suit === 'f') return;
      const startRank = Math.min(7, rank);
      const t1 = `${startRank}${suit}` as TileId;
      const t2 = `${startRank + 1}${suit}` as TileId;
      const t3 = `${startRank + 2}${suit}` as TileId;
      const canUse = [t1, t2, t3].every((t) => (usedCounts.get(t) ?? 0) < 4);
      if (!canUse) return;
      onAddMeld({ type: 'chow', tiles: [t1, t2, t3] });
      return;
    }

    if (pickTarget === 'pong') {
      if ((usedCounts.get(tile) ?? 0) + 3 > 4) return;
      onAddMeld({ type: 'pong', tiles: [tile, tile, tile] });
      return;
    }

    if (pickTarget === 'kong_exposed' || pickTarget === 'kong_concealed') {
      if ((usedCounts.get(tile) ?? 0) > 0) return;
      onAddMeld({
        type: pickTarget as MeldType,
        tiles: [tile, tile, tile, tile],
      });
    }
  };

  const targetOptions: Array<{ id: PickTargetMode; zh: string; en: string }> = [
    ...(hasSelectedConcealed ? [{ id: 'replace' as const, zh: '替換選中', en: 'Replace' }] : []),
    { id: 'concealed', zh: '加手牌', en: 'Hand' },
    { id: 'chow', zh: '加上順', en: 'Chow' },
    { id: 'pong', zh: '加碰刻', en: 'Pong' },
    { id: 'kong_exposed', zh: '加明槓', en: 'Open Kong' },
    { id: 'kong_concealed', zh: '加暗槓', en: 'Dark Kong' },
  ];

  const suitTabs: Array<{ id: SuitTab; zh: string; en: string }> = [
    { id: 'm', zh: '萬', en: 'Wan' },
    { id: 'p', zh: '筒', en: 'Pin' },
    { id: 's', zh: '索', en: 'Sou' },
    { id: 'z', zh: '番子', en: 'Honor' },
    { id: 'f', zh: '花', en: 'Flower' },
  ];

  return (
    <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-muted)] p-3 space-y-2.5">
      {/* Pick target bar */}
      <div className="flex flex-wrap gap-1.5">
        {targetOptions.map((opt) => {
          const active = pickTarget === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangePickTarget(opt.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                active
                  ? 'bg-[var(--accent-gold)] text-[#0B1F17]'
                  : 'bg-[var(--bg-card-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {lang === 'en' ? opt.en : opt.zh}
            </button>
          );
        })}
      </div>

      {/* Suit tabs */}
      <div className="grid grid-cols-5 gap-1 bg-[var(--bg-felt-deep)] p-1 rounded-xl">
        {suitTabs.map((st) => {
          const active = suitTab === st.id;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => setSuitTab(st.id)}
              className={`py-1.5 rounded-lg text-xs font-bold transition ${
                active
                  ? 'bg-[var(--accent-jade)] text-[#07150F] shadow'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {lang === 'en' ? st.en : st.zh}
            </button>
          );
        })}
      </div>

      {/* Tile grid */}
      <div className="flex flex-wrap gap-2 justify-center pt-1">
        {tilesInTab.map((tile) => {
          const maxCopies = isFlower(tile) ? 1 : 4;
          const used = usedCounts.get(tile) ?? 0;
          const remaining = Math.max(0, maxCopies - used);

          let disabled = remaining === 0;
          if (!isFlower(tile)) {
            if (pickTarget === 'chow') {
              const { suit, rank } = parseTile(tile);
              if (suit === 'z' || suit === 'f') {
                disabled = true;
              } else {
                const startRank = Math.min(7, rank);
                disabled = ![0, 1, 2].every(
                  (d) => (usedCounts.get(`${startRank + d}${suit}` as TileId) ?? 0) < 4
                );
              }
            } else if (pickTarget === 'pong') {
              disabled = remaining < 3;
            } else if (pickTarget === 'kong_exposed' || pickTarget === 'kong_concealed') {
              disabled = remaining < 4;
            }
          }

          return (
            <div key={tile} className="relative flex flex-col items-center">
              <MahjongTile
                tile={tile}
                size="sm"
                disabled={disabled}
                onClick={() => handleTileTap(tile)}
              />
              <span
                className={`mt-0.5 text-[10px] font-mono-num leading-none ${
                  remaining === 0 ? 'text-[var(--text-muted)]' : 'text-[var(--text-secondary)]'
                }`}
              >
                {remaining}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
