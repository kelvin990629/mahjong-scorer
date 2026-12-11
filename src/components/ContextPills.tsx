import React from 'react';
import type { ContextFlagId, RulesetMode, Wind } from '../engine/types';

interface ContextPillsProps {
  mode: RulesetMode;
  winMethod: 'zimo' | 'discard';
  roundWind: Wind;
  seatWind: Wind;
  isDealer: boolean;
  dealerStreak: number;
  contextFlags: Partial<Record<ContextFlagId, boolean>>;
  tableSyncedHint?: boolean;
  onChangeWinMethod: (m: 'zimo' | 'discard') => void;
  onChangeRoundWind: (w: Wind) => void;
  onChangeSeatWind: (w: Wind) => void;
  onChangeIsDealer: (d: boolean) => void;
  onChangeDealerStreak: (s: number) => void;
  onToggleFlag: (flag: ContextFlagId) => void;
  lang: 'zh' | 'bilingual' | 'en';
}

const WINDS: Array<{ id: Wind; zh: string; en: string }> = [
  { id: 'E', zh: '東', en: 'E' },
  { id: 'S', zh: '南', en: 'S' },
  { id: 'W', zh: '西', en: 'W' },
  { id: 'N', zh: '北', en: 'N' },
];

const HK_FLAGS: Array<{ id: ContextFlagId; zh: string; en: string }> = [
  { id: 'kongWin', zh: '槓上自摸', en: 'Kong Win' },
  { id: 'flowerWin', zh: '花上自摸', en: 'Flower Win' },
  { id: 'robbingKong', zh: '搶槓', en: 'Rob Kong' },
  { id: 'lastTile', zh: '海底撈月', en: 'Last Tile' },
  { id: 'doubleKongWin', zh: '連槓開花', en: 'Double Kong' },
  { id: 'sevenRobOne', zh: '七搶一', en: '7 Rob 1' },
  { id: 'eightFlowers', zh: '八仙過海', en: '8 Flowers' },
  { id: 'heavenly', zh: '天胡', en: 'Heavenly' },
  { id: 'earthly', zh: '地胡', en: 'Earthly' },
];

const TW_FLAGS: Array<{ id: ContextFlagId; zh: string; en: string }> = [
  { id: 'ting', zh: '叮 (聽牌)', en: 'Ting' },
  { id: 'ippatsu', zh: '一發', en: 'Ippatsu' },
  { id: 'flowerWin', zh: '花上食胡', en: 'Flower Win' },
  { id: 'kongWin', zh: '槓上開花', en: 'Kong Win' },
  { id: 'robbingKong', zh: '搶槓', en: 'Rob Kong' },
  { id: 'doubleKongWin', zh: '槓上槓', en: 'Double Kong' },
  { id: 'lastTile', zh: '海底撈月', en: 'Last Tile' },
  { id: 'lastDiscard', zh: '河底撈魚', en: 'Last Discard' },
  { id: 'withinTenTiles', zh: '十隻內', en: 'Within 10' },
  { id: 'sevenRobOne', zh: '七搶一', en: '7 Rob 1' },
  { id: 'eightFlowers', zh: '八仙過海', en: '8 Flowers' },
  { id: 'heavenly', zh: '天胡', en: 'Heavenly' },
  { id: 'earthly', zh: '地胡', en: 'Earthly' },
  { id: 'human', zh: '人胡', en: 'Human' },
];

export const ContextPills: React.FC<ContextPillsProps> = ({
  mode,
  winMethod,
  roundWind,
  seatWind,
  isDealer,
  dealerStreak,
  contextFlags,
  tableSyncedHint,
  onChangeWinMethod,
  onChangeRoundWind,
  onChangeSeatWind,
  onChangeIsDealer,
  onChangeDealerStreak,
  onToggleFlag,
  lang,
}) => {
  const flags = mode === 'hk' ? HK_FLAGS : TW_FLAGS;

  return (
    <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-muted)] p-3 space-y-3">
      {tableSyncedHint && (
        <div className="text-[11px] font-semibold text-[var(--accent-jade)]">
          ✓ {lang === 'en' ? 'Pre-filled from active table wind & dealer' : '已自動帶入目前牌桌圈風與莊家設定'}
        </div>
      )}

      {/* Win method & Winds */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div>
          <div className="text-[11px] text-[var(--text-muted)] mb-1">
            {lang === 'en' ? 'Win Method' : '食胡方式'}
          </div>
          <div className="grid grid-cols-2 gap-1 bg-[var(--bg-felt-deep)] p-1 rounded-xl">
            <button
              type="button"
              onClick={() => onChangeWinMethod('zimo')}
              className={`py-1.5 rounded-lg text-xs font-bold ${
                winMethod === 'zimo'
                  ? 'bg-[var(--accent-gold)] text-[#0B1F17]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {lang === 'en' ? 'Self-Draw' : '自摸'}
            </button>
            <button
              type="button"
              onClick={() => onChangeWinMethod('discard')}
              className={`py-1.5 rounded-lg text-xs font-bold ${
                winMethod === 'discard'
                  ? 'bg-[var(--accent-gold)] text-[#0B1F17]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {lang === 'en' ? 'Discard' : '出銃'}
            </button>
          </div>
        </div>

        <div>
          <div className="text-[11px] text-[var(--text-muted)] mb-1">
            {lang === 'en' ? 'Round Wind' : '圈風'}
          </div>
          <div className="grid grid-cols-4 gap-1 bg-[var(--bg-felt-deep)] p-1 rounded-xl">
            {WINDS.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => onChangeRoundWind(w.id)}
                className={`py-1.5 rounded-lg text-xs font-bold ${
                  roundWind === w.id
                    ? 'bg-[var(--accent-jade)] text-[#07150F]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {lang === 'en' ? w.en : w.zh}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="text-[11px] text-[var(--text-muted)] mb-1">
            {lang === 'en' ? 'Seat Wind (Flowers)' : '門風（決定正花）'}
          </div>
          <div className="grid grid-cols-4 gap-1 bg-[var(--bg-felt-deep)] p-1 rounded-xl">
            {WINDS.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => onChangeSeatWind(w.id)}
                className={`py-1.5 rounded-lg text-xs font-bold ${
                  seatWind === w.id
                    ? 'bg-[var(--accent-jade)] text-[#07150F]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {lang === 'en' ? w.en : w.zh}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Dealer toggle for TW */}
      {mode === 'tw' && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-muted)]">
          <button
            type="button"
            onClick={() => onChangeIsDealer(!isDealer)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
              isDealer
                ? 'bg-[var(--accent-gold-soft)] border-[var(--accent-gold)] text-[var(--accent-gold)]'
                : 'bg-[var(--bg-card-elevated)] border-transparent text-[var(--text-secondary)]'
            }`}
          >
            {isDealer
              ? lang === 'en'
                ? `Dealer (+${2 * dealerStreak + 1} Fan)`
                : `莊家（+${2 * dealerStreak + 1} 番）`
              : lang === 'en'
              ? 'Non-Dealer'
              : '閒家（點擊轉莊）'}
          </button>

          {isDealer && (
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-[var(--text-secondary)]">
                {lang === 'en' ? 'Streak:' : '連莊：'}
              </span>
              {[0, 1, 2, 3, 4].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => onChangeDealerStreak(s)}
                  className={`w-7 h-7 rounded-lg text-xs font-mono-num font-bold ${
                    dealerStreak === s
                      ? 'bg-[var(--accent-gold)] text-[#0B1F17]'
                      : 'bg-[var(--bg-card-elevated)] text-[var(--text-secondary)]'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Context flags */}
      <div>
        <div className="text-[11px] text-[var(--text-muted)] mb-1.5">
          {lang === 'en' ? 'Situational Bonuses' : '特殊情境番'}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {flags.map((f) => {
            const active = Boolean(contextFlags[f.id]);
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onToggleFlag(f.id)}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition ${
                  active
                    ? 'bg-[var(--accent-gold)] border-[var(--accent-gold)] text-[#0B1F17]'
                    : 'bg-[var(--bg-card-elevated)] border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {lang === 'en' ? f.en : f.zh}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
