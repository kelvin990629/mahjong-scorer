import React, { useMemo, useState } from 'react';
import { Calculator, Search } from 'lucide-react';
import type { PatternCategory, RuleConfig, RulesetMode } from '../../engine/types';
import { getPatternsForMode, isPatternEnabled, resolvePatternFan } from '../../engine/presets';
import { generateHkPayoutTable, generateTwPayoutTable } from '../../engine/payout';
import { roundLaaAmount } from '../../engine/replay';
import { useI18n } from '../../i18n/useI18n';
import { MahjongTile } from '../../components/MahjongTile';

interface ReferenceTabProps {
  activeMode: RulesetMode;
  hkRules: RuleConfig;
  twRules: RuleConfig;
}

const CATEGORIES: Array<{ id: 'all' | PatternCategory; zh: string; en: string }> = [
  { id: 'all', zh: '全部', en: 'All' },
  { id: 'basic', zh: '基本', en: 'Basic' },
  { id: 'flower', zh: '花牌', en: 'Flowers' },
  { id: 'chow', zh: '順子', en: 'Chows' },
  { id: 'pong', zh: '刻子', en: 'Triplets' },
  { id: 'suit', zh: '花色', en: 'Suits' },
  { id: 'honor', zh: '字牌', en: 'Honors' },
  { id: 'special', zh: '特殊', en: 'Special' },
  { id: 'context', zh: '情境', en: 'Context' },
];

export const ReferenceTab: React.FC<ReferenceTabProps> = ({
  activeMode,
  hkRules,
  twRules,
}) => {
  const { lang } = useI18n();
  const [subTab, setSubTab] = useState<'patterns' | 'payout'>('patterns');
  const [viewMode, setViewMode] = useState<RulesetMode>(activeMode);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'all' | PatternCategory>('all');

  // Interactive Payout Simulator overrides
  const [hkUnit, setHkUnit] = useState(hkRules.hkUnitPerPoint);
  const [hkCurve, setHkCurve] = useState<'half_spicy' | 'full_spicy'>(hkRules.scoringCurve);
  const [hkGun, setHkGun] = useState<'full_gun' | 'half_gun'>(hkRules.gunMode);
  const [hkCap, setHkCap] = useState<number | null>(hkRules.capFan);

  const [twBase, setTwBase] = useState(twRules.twBaseAmount);
  const [twPerFan, setTwPerFan] = useState(twRules.twPerFanAmount);
  const [twRounding, setTwRounding] = useState(twRules.laaRounding);
  const [simHand1, setSimHand1] = useState(30);
  const [simHand2, setSimHand2] = useState(30);
  const [simHand3, setSimHand3] = useState(40);

  const currentRules = viewMode === 'hk' ? hkRules : twRules;

  const filteredPatterns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return getPatternsForMode(viewMode).filter((p) => {
      if (category !== 'all' && p.category !== category) return false;
      if (!q) return true;
      return (
        p.nameZh.toLowerCase().includes(q) ||
        p.nameEn.toLowerCase().includes(q) ||
        p.descriptionZh.toLowerCase().includes(q)
      );
    });
  }, [viewMode, category, search]);

  const hkPreviewRules: RuleConfig = useMemo(
    () => ({
      ...hkRules,
      hkUnitPerPoint: hkUnit,
      scoringCurve: hkCurve,
      gunMode: hkGun,
      capFan: hkCap,
    }),
    [hkRules, hkUnit, hkCurve, hkGun, hkCap]
  );

  const twPreviewRules: RuleConfig = useMemo(
    () => ({
      ...twRules,
      twBaseAmount: twBase,
      twPerFanAmount: twPerFan,
      laaRounding: twRounding,
    }),
    [twRules, twBase, twPerFan, twRounding]
  );

  const hkRows = useMemo(() => generateHkPayoutTable(hkPreviewRules, 13), [hkPreviewRules]);
  const twRows = useMemo(() => generateTwPayoutTable(twPreviewRules), [twPreviewRules]);

  // Laa simulator values
  const laa1 = simHand1;
  const laa2 = roundLaaAmount(laa1 * 1.5, twRounding) + simHand2;
  const laa3 = roundLaaAmount(laa2 * 1.5, twRounding) + simHand3;
  const kickFrom2 = roundLaaAmount(laa2 / 2, twRounding);

  return (
    <div className="space-y-3 pb-8">
      {/* Sub-tabs */}
      <div className="grid grid-cols-2 gap-1.5 bg-[var(--bg-card)] p-1 rounded-2xl border border-[var(--border-muted)]">
        <button
          type="button"
          onClick={() => setSubTab('patterns')}
          className={`py-2 rounded-xl text-xs font-bold ${
            subTab === 'patterns'
              ? 'bg-[var(--accent-gold)] text-[#0B1F17] shadow'
              : 'text-[var(--text-secondary)]'
          }`}
        >
          {lang === 'en' ? 'Pattern Guide (SVG)' : '圖解番種表'}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('payout')}
          className={`py-2 rounded-xl text-xs font-bold ${
            subTab === 'payout'
              ? 'bg-[var(--accent-gold)] text-[#0B1F17] shadow'
              : 'text-[var(--text-secondary)]'
          }`}
        >
          {lang === 'en' ? 'Payout & Laa Table' : '計錢表 & 拉踢半試算'}
        </button>
      </div>

      {/* Mode toggle */}
      <div className="grid grid-cols-2 gap-1.5 bg-[var(--bg-felt-deep)] p-1 rounded-xl border border-[var(--border-muted)]">
        <button
          type="button"
          onClick={() => setViewMode('hk')}
          className={`py-1.5 rounded-lg text-xs font-bold ${
            viewMode === 'hk'
              ? 'bg-[var(--accent-jade)] text-[#07150F]'
              : 'text-[var(--text-secondary)]'
          }`}
        >
          {lang === 'en' ? 'HK 13-Tile' : '港麻（舊章 13張）'}
        </button>
        <button
          type="button"
          onClick={() => setViewMode('tw')}
          className={`py-1.5 rounded-lg text-xs font-bold ${
            viewMode === 'tw'
              ? 'bg-[var(--accent-jade)] text-[#07150F]'
              : 'text-[var(--text-secondary)]'
          }`}
        >
          {lang === 'en' ? 'HK-TW 16-Tile' : '台麻（港式 16張）'}
        </button>
      </div>

      {subTab === 'patterns' ? (
        <div className="space-y-3">
          {/* Search & Category filter */}
          <div className="space-y-2">
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  lang === 'en' ? 'Search pattern name or rule...' : '搜尋番種名稱或條件（如 嚦咕、清一色）…'
                }
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-muted)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>
            <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-semibold ${
                    category === c.id
                      ? 'bg-[var(--accent-gold)] text-[#0B1F17]'
                      : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border border-[var(--border-muted)]'
                  }`}
                >
                  {lang === 'en' ? c.en : c.zh}
                </button>
              ))}
            </div>
          </div>

          <div className="text-[11px] text-[var(--text-muted)] px-1">
            {lang === 'en'
              ? `Showing ${filteredPatterns.length} patterns reflecting active preset "${currentRules.presetNameEn}"`
              : `顯示 ${filteredPatterns.length} 項番種（番數已即時套用當前規則「${currentRules.presetNameZh}」）`}
          </div>

          <div className="space-y-2.5">
            {filteredPatterns.map((p) => {
              const enabled = isPatternEnabled(p, currentRules);
              const effFan = resolvePatternFan(p, currentRules);
              const override = currentRules.patternOverrides[p.id];
              const isCustom =
                override?.fan !== undefined ||
                (override?.enabled !== undefined && override.enabled !== p.defaultEnabled);

              return (
                <div
                  key={p.id}
                  className={`rounded-2xl bg-[var(--bg-card)] border p-3.5 space-y-2 ${
                    enabled
                      ? 'border-[var(--border-muted)]'
                      : 'border-dashed border-[var(--border-muted)] opacity-55'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-black text-[var(--text-primary)]">
                          {lang === 'en'
                            ? p.nameEn
                            : lang === 'bilingual'
                            ? `${p.nameZh} (${p.nameEn})`
                            : p.nameZh}
                        </span>
                        {isCustom && (
                          <span className="px-1.5 py-0.5 rounded bg-[var(--accent-gold-soft)] text-[var(--accent-gold)] text-[10px] font-bold">
                            自訂
                          </span>
                        )}
                        {!enabled && (
                          <span className="px-1.5 py-0.5 rounded bg-[var(--bg-felt-deep)] text-[var(--text-muted)] text-[10px] font-bold">
                            目前停用
                          </span>
                        )}
                      </div>
                    </div>

                    <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-[var(--accent-gold-soft)] text-[var(--accent-gold)] font-mono-num text-xs font-black">
                      {p.defaultFan === 'limit' && override?.fan === undefined
                        ? `爆棚 ${effFan}番`
                        : `${effFan} 番`}
                    </span>
                  </div>

                  {/* SVG Tile Example Strip */}
                  {p.exampleTiles.length > 0 && (
                    <div className="flex flex-wrap gap-1 py-1">
                      {p.exampleTiles.map((t, idx) => (
                        <MahjongTile key={`${p.id}-${t}-${idx}`} tile={t} size="xs" />
                      ))}
                    </div>
                  )}

                  <p className="text-xs text-[var(--text-secondary)]">
                    {lang === 'en' ? p.descriptionEn : p.descriptionZh}
                  </p>

                  {p.exclusionNoteZh && (
                    <div className="text-[11px] text-[var(--text-muted)]">
                      ⚠️ {lang === 'en' ? p.exclusionNoteEn : `不計：${p.exclusionNoteZh}`}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : viewMode === 'hk' ? (
        <div className="space-y-3">
          {/* HK Controls */}
          <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-muted)] p-3.5 space-y-3">
            <div>
              <div className="text-[11px] text-[var(--text-muted)] mb-1">注碼大小</div>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { unit: 0.25, label: '二五雞' },
                  { unit: 0.5, label: '五一' },
                  { unit: 1, label: '一二蚊' },
                  { unit: 2, label: '二四蚊' },
                ].map((s) => (
                  <button
                    key={s.unit}
                    type="button"
                    onClick={() => setHkUnit(s.unit)}
                    className={`py-1.5 rounded-lg text-xs font-bold ${
                      hkUnit === s.unit
                        ? 'bg-[var(--accent-gold)] text-[#0B1F17]'
                        : 'bg-[var(--bg-felt-deep)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="grid grid-cols-2 gap-1 bg-[var(--bg-felt-deep)] p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setHkCurve('half_spicy')}
                  className={`py-1 rounded-lg text-xs font-bold ${
                    hkCurve === 'half_spicy'
                      ? 'bg-[var(--accent-jade)] text-[#07150F]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  半辣上
                </button>
                <button
                  type="button"
                  onClick={() => setHkCurve('full_spicy')}
                  className={`py-1 rounded-lg text-xs font-bold ${
                    hkCurve === 'full_spicy'
                      ? 'bg-[var(--accent-jade)] text-[#07150F]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  全辣上
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1 bg-[var(--bg-felt-deep)] p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setHkGun('full_gun')}
                  className={`py-1 rounded-lg text-xs font-bold ${
                    hkGun === 'full_gun'
                      ? 'bg-[var(--accent-jade)] text-[#07150F]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  全銃
                </button>
                <button
                  type="button"
                  onClick={() => setHkGun('half_gun')}
                  className={`py-1 rounded-lg text-xs font-bold ${
                    hkGun === 'half_gun'
                      ? 'bg-[var(--accent-jade)] text-[#07150F]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  半銃
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-xs text-[var(--text-muted)]">封頂：</span>
              {[8, 10, 13, null].map((c) => (
                <button
                  key={String(c)}
                  type="button"
                  onClick={() => setHkCap(c)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                    hkCap === c
                      ? 'bg-[var(--accent-gold)] text-[#0B1F17]'
                      : 'bg-[var(--bg-felt-deep)] text-[var(--text-secondary)]'
                  }`}
                >
                  {c === null ? '無封頂' : `${c}番`}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-muted)] overflow-hidden">
            <table className="w-full text-xs text-right">
              <thead className="bg-[var(--bg-felt-deep)] text-[var(--text-muted)]">
                <tr>
                  <th className="py-2.5 px-3 text-left">番數</th>
                  <th className="py-2.5 px-2">底分</th>
                  <th className="py-2.5 px-2">出銃</th>
                  {hkGun === 'half_gun' && <th className="py-2.5 px-2">他家</th>}
                  <th className="py-2.5 px-2">自摸/人</th>
                  <th className="py-2.5 px-3">自摸共收</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-muted)] font-mono-num">
                {hkRows.map((row) => (
                  <tr
                    key={row.fan}
                    className={
                      hkCap === row.fan ? 'bg-[var(--accent-gold-soft)] text-[var(--accent-gold)] font-bold' : ''
                    }
                  >
                    <td className="py-2 px-3 text-left font-bold">
                      {row.fan} 番{hkCap === row.fan ? ' (封頂)' : ''}
                    </td>
                    <td className="py-2 px-2">{row.basePoints}</td>
                    <td className="py-2 px-2 font-bold">${row.discarderPays}</td>
                    {hkGun === 'half_gun' && <td className="py-2 px-2">${row.otherPlayerPays}</td>}
                    <td className="py-2 px-2">${row.zimoEachPays}</td>
                    <td className="py-2 px-3 text-[var(--accent-jade)] font-bold">
                      ${row.zimoTotal}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* TW Base + Fan controls */}
          <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-muted)] p-3.5 space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">底注 ($)</label>
                <input
                  type="number"
                  min={0}
                  value={twBase}
                  onChange={(e) => setTwBase(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-felt-deep)] border border-[var(--border-muted)] font-mono-num text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">每番 ($)</label>
                <input
                  type="number"
                  min={0}
                  value={twPerFan}
                  onChange={(e) => setTwPerFan(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-felt-deep)] border border-[var(--border-muted)] font-mono-num text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">進位</label>
                <select
                  value={twRounding}
                  onChange={(e) => setTwRounding(e.target.value as 'ceil' | 'round' | 'ceil5')}
                  className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-felt-deep)] border border-[var(--border-muted)] text-xs"
                >
                  <option value="ceil">進一 (Ceil)</option>
                  <option value="round">四捨五入</option>
                  <option value="ceil5">進五 ($5)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-muted)] overflow-hidden">
            <table className="w-full text-xs text-right">
              <thead className="bg-[var(--bg-felt-deep)] text-[var(--text-muted)]">
                <tr>
                  <th className="py-2.5 px-3 text-left">總番數</th>
                  <th className="py-2.5 px-3">每家實付（底＋番）</th>
                  <th className="py-2.5 px-3">自摸三家共收</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-muted)] font-mono-num">
                {twRows.map((row) => (
                  <tr key={row.fan}>
                    <td className="py-2 px-3 text-left font-bold">{row.fan} 番</td>
                    <td className="py-2 px-3 font-bold">${row.amount}</td>
                    <td className="py-2 px-3 text-[var(--accent-jade)] font-bold">
                      ${row.zimoTotal}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Interactive 拉/踢半 Simulator */}
          <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 space-y-3">
            <div className="flex items-center gap-1.5 text-sm font-black text-[var(--accent-gold)]">
              <Calculator className="w-4 h-4" />
              <span>港式台牌「拉／踢半」即時試算器</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] text-[var(--text-muted)] mb-1">第 1 鋪 ($)</label>
                <input
                  type="number"
                  min={0}
                  value={simHand1}
                  onChange={(e) => setSimHand1(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-felt-deep)] border border-[var(--border-muted)] font-mono-num text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[var(--text-muted)] mb-1">第 2 鋪 ($)</label>
                <input
                  type="number"
                  min={0}
                  value={simHand2}
                  onChange={(e) => setSimHand2(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-felt-deep)] border border-[var(--border-muted)] font-mono-num text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[var(--text-muted)] mb-1">第 3 鋪 ($)</label>
                <input
                  type="number"
                  min={0}
                  value={simHand3}
                  onChange={(e) => setSimHand3(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-felt-deep)] border border-[var(--border-muted)] font-mono-num text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs font-mono-num">
              <div className="rounded-xl bg-[var(--bg-felt-deep)] p-2.5">
                <div className="text-[10px] text-[var(--text-muted)]">連輸 1 鋪 (拉1)</div>
                <div className="font-black text-base text-[var(--text-primary)]">${laa1}</div>
              </div>
              <div className="rounded-xl bg-[var(--bg-felt-deep)] p-2.5">
                <div className="text-[10px] text-[var(--text-muted)]">連輸 2 鋪 (拉1×1.5 + 第2鋪)</div>
                <div className="font-black text-base text-[var(--accent-gold)]">${laa2}</div>
              </div>
              <div className="rounded-xl bg-[var(--bg-felt-deep)] p-2.5">
                <div className="text-[10px] text-[var(--text-muted)]">連輸 3 鋪 (拉2×1.5 + 第3鋪)</div>
                <div className="font-black text-base text-[var(--accent-red)]">${laa3}</div>
              </div>
              <div className="rounded-xl bg-[var(--bg-felt-deep)] p-2.5">
                <div className="text-[10px] text-[var(--text-muted)]">拉2 後反贏 (踢半 ÷2)</div>
                <div className="font-black text-base text-[var(--accent-jade)]">${kickFrom2}</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
