import React, { useState } from 'react';
import { ArrowUpDown, Award, Trash2, X, ZoomIn } from 'lucide-react';
import type { Meld, RulesetMode, TileId, VisionUncertainTile } from '../engine/types';
import { sortTiles } from '../engine/tiles';
import { MahjongTile } from './MahjongTile';

interface HandEditorBarProps {
  mode: RulesetMode;
  concealedTiles: TileId[];
  exposedMelds: Meld[];
  flowers: TileId[];
  winningTile: TileId | null;
  selectedIndex: number | null;
  uncertainTiles?: VisionUncertainTile[];
  photoPreviewUrl?: string | null;
  onSelectIndex: (idx: number | null) => void;
  onSetWinningTile: (tile: TileId | null) => void;
  onRemoveConcealedAt: (idx: number) => void;
  onRemoveMeldAt: (idx: number) => void;
  onRemoveFlowerAt: (idx: number) => void;
  onSortConcealed: () => void;
  onClearAll: () => void;
  lang: 'zh' | 'bilingual' | 'en';
}

export const HandEditorBar: React.FC<HandEditorBarProps> = ({
  mode,
  concealedTiles,
  exposedMelds,
  flowers,
  winningTile,
  selectedIndex,
  uncertainTiles = [],
  photoPreviewUrl,
  onSelectIndex,
  onSetWinningTile,
  onRemoveConcealedAt,
  onRemoveMeldAt,
  onRemoveFlowerAt,
  onSortConcealed,
  onClearAll,
  lang,
}) => {
  const [zoomPhoto, setZoomPhoto] = useState(false);
  const targetCount = mode === 'hk' ? 14 : 17;
  const logicalCount = concealedTiles.length + exposedMelds.length * 3;
  const countOk = logicalCount === targetCount;

  const uncertainConcealedSet = new Set(
    uncertainTiles.filter((u) => u.section === 'concealed').map((u) => u.index)
  );

  // Track which single tile index gets the '胡' badge so duplicates don't all light up
  let winBadgeIdx = -1;
  if (winningTile) {
    for (let i = concealedTiles.length - 1; i >= 0; i--) {
      if (concealedTiles[i] === winningTile) {
        winBadgeIdx = i;
        break;
      }
    }
  }

  const meldLabel = (type: Meld['type']) => {
    if (lang === 'en') {
      if (type === 'chow') return 'Chow';
      if (type === 'pong') return 'Pong';
      if (type === 'kong_exposed') return 'Kong';
      return 'Dark Kong';
    }
    if (type === 'chow') return '上';
    if (type === 'pong') return '碰';
    if (type === 'kong_exposed') return '明槓';
    return '暗槓';
  };

  return (
    <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-3 space-y-3">
      {/* Header status & photo thumbnail */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`px-2.5 py-0.5 rounded-full text-xs font-mono-num font-bold ${
              countOk
                ? 'bg-[var(--accent-jade-soft)] text-[var(--accent-jade)]'
                : 'bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]'
            }`}
          >
            {logicalCount} / {targetCount} {lang === 'en' ? 'tiles' : '張'}
          </span>
          {uncertainConcealedSet.size > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/20 text-amber-300">
              {uncertainConcealedSet.size} {lang === 'en' ? 'uncertain' : '張需核對'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {photoPreviewUrl && (
            <button
              type="button"
              onClick={() => setZoomPhoto(true)}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--bg-card-elevated)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <ZoomIn className="w-3.5 h-3.5" />
              <span>{lang === 'en' ? 'Photo' : '原圖'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onSortConcealed}
            disabled={concealedTiles.length === 0}
            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--bg-card-elevated)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            <span>{lang === 'en' ? 'Sort' : '排序'}</span>
          </button>
          <button
            type="button"
            onClick={onClearAll}
            disabled={concealedTiles.length === 0 && exposedMelds.length === 0 && flowers.length === 0}
            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--accent-red-soft)] text-xs text-[var(--accent-red)] disabled:opacity-40"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{lang === 'en' ? 'Clear' : '清空'}</span>
          </button>
        </div>
      </div>

      {/* Concealed Tiles */}
      <div>
        <div className="text-[11px] text-[var(--text-muted)] mb-1.5">
          {lang === 'en'
            ? 'Concealed Hand (tap a tile to edit or mark winning tile)'
            : '手牌（點選牌面可替換、刪除或設為胡牌張）'}
        </div>
        {concealedTiles.length === 0 ? (
          <div className="py-4 text-center text-xs text-[var(--text-muted)] border border-dashed border-[var(--border-muted)] rounded-xl">
            {lang === 'en' ? 'Tap tiles below to build your hand' : '請於下方點擊麻雀牌砌入手牌'}
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {concealedTiles.map((tile, idx) => (
              <MahjongTile
                key={`${tile}-${idx}`}
                tile={tile}
                size="sm"
                selected={selectedIndex === idx}
                winning={idx === winBadgeIdx}
                uncertain={uncertainConcealedSet.has(idx)}
                onClick={() => onSelectIndex(selectedIndex === idx ? null : idx)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Selected Tile Quick Actions */}
      {selectedIndex !== null && concealedTiles[selectedIndex] && (
        <div className="flex flex-wrap items-center gap-2 px-2.5 py-2 rounded-xl bg-[var(--bg-felt-deep)] border border-[var(--accent-gold)]/40">
          <span className="text-xs text-[var(--accent-gold)] font-semibold">
            {lang === 'en' ? 'Selected tile:' : '已選：'}
          </span>
          <button
            type="button"
            onClick={() => {
              const t = concealedTiles[selectedIndex];
              onSetWinningTile(winningTile === t ? null : t);
            }}
            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--accent-gold)] text-[#0B1F17] text-xs font-bold"
          >
            <Award className="w-3.5 h-3.5" />
            <span>
              {winningTile === concealedTiles[selectedIndex]
                ? lang === 'en'
                  ? 'Unmark Win'
                  : '取消胡牌張'
                : lang === 'en'
                ? 'Set Winning Tile'
                : '設為胡牌張'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onRemoveConcealedAt(selectedIndex)}
            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--accent-red-soft)] text-[var(--accent-red)] text-xs font-bold"
          >
            <X className="w-3.5 h-3.5" />
            <span>{lang === 'en' ? 'Remove' : '刪除'}</span>
          </button>
          <span className="text-[11px] text-[var(--text-muted)]">
            {lang === 'en'
              ? 'Or tap any tile in keyboard to replace'
              : '或直接點下方牌鍵替換'}
          </span>
        </div>
      )}

      {/* Exposed Melds */}
      {exposedMelds.length > 0 && (
        <div>
          <div className="text-[11px] text-[var(--text-muted)] mb-1">
            {lang === 'en' ? 'Exposed / Kong Melds' : '副露／槓牌'}
          </div>
          <div className="flex flex-wrap gap-2">
            {exposedMelds.map((meld, mIdx) => (
              <div
                key={`meld-${mIdx}`}
                className="relative flex items-center gap-0.5 p-1.5 pt-4 rounded-xl bg-[var(--bg-card-elevated)] border border-[var(--border-muted)]"
              >
                <span className="absolute top-0.5 left-1.5 text-[10px] font-bold text-[var(--accent-gold)]">
                  {meldLabel(meld.type)}
                </span>
                <button
                  type="button"
                  onClick={() => onRemoveMeldAt(mIdx)}
                  aria-label="移除副露"
                  className="absolute top-0.5 right-1 text-[var(--text-muted)] hover:text-[var(--accent-red)]"
                >
                  <X className="w-3 h-3" />
                </button>
                {sortTiles(meld.tiles).map((t, tIdx) => (
                  <MahjongTile
                    key={`${t}-${tIdx}`}
                    tile={t}
                    size="xs"
                    concealedBack={
                      meld.type === 'kong_concealed' && (tIdx === 0 || tIdx === 3)
                    }
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Flowers */}
      {flowers.length > 0 && (
        <div>
          <div className="text-[11px] text-[var(--text-muted)] mb-1">
            {lang === 'en' ? 'Flowers (tap to remove)' : '花牌（點擊可移除）'}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {flowers.map((f, idx) => (
              <MahjongTile
                key={`${f}-${idx}`}
                tile={f}
                size="xs"
                onClick={() => onRemoveFlowerAt(idx)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Photo zoom lightbox */}
      {zoomPhoto && photoPreviewUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex flex-col items-center justify-center px-4"
          style={{
            paddingTop: 'max(1rem, env(safe-area-inset-top, 0px))',
            paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 0px))',
          }}
          onClick={() => setZoomPhoto(false)}
        >
          <img
            src={photoPreviewUrl}
            alt="Captured Mahjong Hand"
            className="max-w-full max-h-[82vh] rounded-xl object-contain border border-white/20"
          />
          <button
            type="button"
            onClick={() => setZoomPhoto(false)}
            className="mt-3 px-4 py-2 rounded-xl bg-white/15 text-white text-sm font-semibold"
          >
            {lang === 'en' ? 'Close' : '關閉預覽'}
          </button>
        </div>
      )}
    </div>
  );
};
