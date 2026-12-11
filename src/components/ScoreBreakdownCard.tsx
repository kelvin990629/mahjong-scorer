import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, ChevronUp, PlusCircle } from 'lucide-react';
import type { RuleConfig, ScoreBreakdown } from '../engine/types';
import { calculateHkPayout, calculateTwPayout } from '../engine/payout';

interface ScoreBreakdownCardProps {
  breakdown: ScoreBreakdown;
  rules: RuleConfig;
  winMethod: 'zimo' | 'discard';
  dealerBonus?: number; // For TW preview
  hasActiveSession?: boolean;
  onRecordToTable?: () => void;
  lang: 'zh' | 'bilingual' | 'en';
}

export const ScoreBreakdownCard: React.FC<ScoreBreakdownCardProps> = ({
  breakdown,
  rules,
  winMethod,
  dealerBonus = 0,
  hasActiveSession = false,
  onRecordToTable,
  lang,
}) => {
  const [showExcluded, setShowExcluded] = useState(false);

  if (!breakdown.isValidHand) {
    return (
      <div className="rounded-2xl bg-[var(--bg-card)] border border-amber-500/30 p-4 flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div>
          <div className="text-sm font-bold text-amber-300">
            {lang === 'en' ? 'Hand Not Ready / Invalid' : '未能組成有效胡牌'}
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            {breakdown.validationError}
          </p>
        </div>
      </div>
    );
  }

  const hkPayout =
    rules.mode === 'hk'
      ? calculateHkPayout(breakdown.effectiveFan, winMethod, rules)
      : null;

  const twBasePayout =
    rules.mode === 'tw'
      ? calculateTwPayout(breakdown.effectiveFan, rules, dealerBonus)
      : null;

  const totalPreviewFan =
    rules.mode === 'tw' ? breakdown.effectiveFan + dealerBonus : breakdown.effectiveFan;

  return (
    <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 space-y-3 shadow-lg">
      {/* Top total banner */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-xs text-[var(--text-muted)]">
            {rules.mode === 'hk'
              ? lang === 'en'
                ? 'HK Effective Fan'
                : '港麻實計番數'
              : lang === 'en'
              ? 'TW Total Fan'
              : '台麻總番數'}
          </div>
          <div className="flex items-baseline gap-2 mt-0.5">
            <span className="font-mono-num text-3xl font-black text-[var(--accent-gold)]">
              {totalPreviewFan}
            </span>
            <span className="text-sm font-bold text-[var(--text-secondary)]">
              {lang === 'en' ? 'Fan' : '番'}
            </span>
            {rules.mode === 'tw' && dealerBonus > 0 && (
              <span className="text-xs text-[var(--accent-gold)]">
                ({breakdown.effectiveFan} + 莊 {dealerBonus})
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col items-end gap-1">
          {!breakdown.meetsMinimumFan ? (
            <span className="px-2.5 py-1 rounded-full bg-[var(--accent-red-soft)] text-[var(--accent-red)] text-xs font-bold">
              {lang === 'en' ? `Below ${rules.minFan} Fan Min` : `未達 ${rules.minFan} 番起胡`}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--accent-jade-soft)] text-[var(--accent-jade)] text-xs font-bold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {lang === 'en' ? 'Valid Win' : '食胡成立'}
            </span>
          )}
          {breakdown.isCapped && (
            <span className="text-[11px] text-[var(--text-muted)]">
              {lang === 'en'
                ? `Raw ${breakdown.totalFan} capped at ${breakdown.effectiveFan}`
                : `原 ${breakdown.totalFan} 番 → ${breakdown.effectiveFan} 番封頂`}
            </span>
          )}
        </div>
      </div>

      {/* Matched patterns list */}
      <div className="divide-y divide-[var(--border-muted)] rounded-xl bg-[var(--bg-felt-deep)]/60 px-3">
        {breakdown.matchedPatterns.map((m) => (
          <div key={m.patternId} className="py-2 flex items-center justify-between gap-2 text-sm">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-[var(--text-primary)]">
                {lang === 'en'
                  ? m.nameEn
                  : lang === 'bilingual'
                  ? `${m.nameZh} (${m.nameEn})`
                  : m.nameZh}
              </span>
              {m.count > 1 && (
                <span className="px-1.5 py-0.5 rounded bg-[var(--bg-card-elevated)] text-[11px] font-mono-num text-[var(--text-secondary)]">
                  ×{m.count}
                </span>
              )}
              {m.isCustom && (
                <span className="px-1.5 py-0.5 rounded bg-[var(--accent-gold-soft)] text-[var(--accent-gold)] text-[10px] font-bold">
                  {lang === 'en' ? 'Custom' : '自訂'}
                </span>
              )}
              {m.isLimit && (
                <span className="px-1.5 py-0.5 rounded bg-[var(--accent-red-soft)] text-[var(--accent-red)] text-[10px] font-bold">
                  {lang === 'en' ? 'Limit' : '爆棚'}
                </span>
              )}
            </div>
            <span className="font-mono-num font-bold text-[var(--accent-gold)] shrink-0">
              +{m.totalFan} {lang === 'en' ? 'F' : '番'}
            </span>
          </div>
        ))}
      </div>

      {/* Excluded patterns */}
      {breakdown.excludedPatterns.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setShowExcluded(!showExcluded)}
            className="flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
          >
            {showExcluded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>
              {lang === 'en'
                ? `${breakdown.excludedPatterns.length} non-stacking patterns excluded`
                : `不重複計（${breakdown.excludedPatterns.length} 項已自動覆蓋）`}
            </span>
          </button>
          {showExcluded && (
            <ul className="mt-1.5 space-y-1 pl-2 text-xs text-[var(--text-muted)]">
              {breakdown.excludedPatterns.map((ex) => (
                <li key={ex.patternId}>
                  • {lang === 'en' ? ex.nameEn : ex.nameZh}（
                  {lang === 'en' ? `covered by ${ex.excludedByNameEn}` : `已被「${ex.excludedByNameZh}」覆蓋`}）
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Payout Preview */}
      <div className="rounded-xl bg-[var(--bg-card-elevated)] p-3 flex flex-wrap items-center justify-between gap-3">
        {hkPayout ? (
          winMethod === 'zimo' ? (
            <>
              <div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  {lang === 'en' ? 'Each Loser Pays (Zimo)' : '自摸三家每人付'}
                </div>
                <div className="font-mono-num text-lg font-bold text-[var(--text-primary)]">
                  ${hkPayout.zimoEachPays}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-[var(--text-muted)]">
                  {lang === 'en' ? 'Total Won' : '實收總額'}
                </div>
                <div className="font-mono-num text-lg font-bold text-[var(--accent-jade)]">
                  +${hkPayout.zimoTotal}
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  {rules.gunMode === 'full_gun'
                    ? lang === 'en'
                      ? 'Discarder Pays (Full Gun)'
                      : '出銃家獨付（全銃）'
                    : lang === 'en'
                    ? 'Discarder Pays (Half Gun)'
                    : '出銃者付（半銃）'}
                </div>
                <div className="font-mono-num text-lg font-bold text-[var(--text-primary)]">
                  ${hkPayout.discarderPays}
                </div>
              </div>
              {rules.gunMode === 'half_gun' && (
                <div className="text-right">
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {lang === 'en' ? 'Other Two Pay Each' : '其餘兩家各付'}
                  </div>
                  <div className="font-mono-num text-base font-bold text-[var(--text-secondary)]">
                    ${hkPayout.otherPlayerPays}
                  </div>
                </div>
              )}
            </>
          )
        ) : (
          <>
            <div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {lang === 'en'
                  ? `Per Loser ($${rules.twBaseAmount} + ${totalPreviewFan}×$${rules.twPerFanAmount})`
                  : `每家實付（$${rules.twBaseAmount}底 + ${totalPreviewFan}×$${rules.twPerFanAmount}）`}
              </div>
              <div className="font-mono-num text-lg font-bold text-[var(--text-primary)]">
                ${twBasePayout}
              </div>
            </div>
            {winMethod === 'zimo' && (
              <div className="text-right">
                <div className="text-[11px] text-[var(--text-muted)]">
                  {lang === 'en' ? 'Total 3 Shares' : '三家合計'}
                </div>
                <div className="font-mono-num text-lg font-bold text-[var(--accent-jade)]">
                  +${(twBasePayout ?? 0) * 3}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Record to Active Table button */}
      {hasActiveSession && onRecordToTable && (
        <button
          type="button"
          onClick={onRecordToTable}
          disabled={!breakdown.meetsMinimumFan}
          className="w-full py-3 rounded-xl bg-[var(--accent-gold)] text-[#0B1F17] font-extrabold text-sm flex items-center justify-center gap-2 shadow hover:brightness-105 active:scale-[0.99] disabled:opacity-40"
        >
          <PlusCircle className="w-4 h-4" />
          <span>{lang === 'en' ? 'Log Result to Active Table' : '記錄到當前牌桌'}</span>
        </button>
      )}
    </div>
  );
};
