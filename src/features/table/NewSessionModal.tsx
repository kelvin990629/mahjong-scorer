import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type {
  PlayerProfile,
  RuleConfig,
  RulePreset,
  RulesetMode,
  Session,
} from '../../engine/types';

interface NewSessionModalProps {
  presets: RulePreset[];
  profiles: PlayerProfile[];
  defaultMode: RulesetMode;
  defaultHkPresetId: string;
  defaultTwPresetId: string;
  onClose: () => void;
  onCreateSession: (session: Session) => void;
  lang: 'zh' | 'bilingual' | 'en';
}

export const NewSessionModal: React.FC<NewSessionModalProps> = ({
  presets,
  profiles,
  defaultMode,
  defaultHkPresetId,
  defaultTwPresetId,
  onClose,
  onCreateSession,
  lang,
}) => {
  const [mode, setMode] = useState<RulesetMode>(defaultMode);
  const modePresets = useMemo(
    () => presets.filter((p) => p.mode === mode),
    [presets, mode]
  );

  const [presetId, setPresetId] = useState<string>(
    defaultMode === 'hk' ? defaultHkPresetId : defaultTwPresetId
  );

  const selectedPreset = useMemo(
    () => modePresets.find((p) => p.id === presetId) ?? modePresets[0],
    [modePresets, presetId]
  );

  const [laaMode, setLaaMode] = useState<'classic' | 'simple'>(
    selectedPreset?.config.laaMode ?? 'classic'
  );
  const [twBase, setTwBase] = useState<number>(
    selectedPreset?.config.twBaseAmount ?? 10
  );
  const [twPerFan, setTwPerFan] = useState<number>(
    selectedPreset?.config.twPerFanAmount ?? 2
  );
  const [hkUnit, setHkUnit] = useState<number>(
    selectedPreset?.config.hkUnitPerPoint ?? 0.5
  );

  const [title, setTitle] = useState(
    () => `${new Date().toLocaleDateString('zh-HK', { month: 'numeric', day: 'numeric' })} 麻雀局`
  );
  const [names, setNames] = useState<[string, string, string, string]>([
    '東家',
    '南家',
    '西家',
    '北家',
  ]);
  const [activeSlot, setActiveSlot] = useState<0 | 1 | 2 | 3>(0);

  const handleModeSwitch = (nextMode: RulesetMode) => {
    setMode(nextMode);
    const list = presets.filter((p) => p.mode === nextMode);
    const nextPreset =
      list.find(
        (p) => p.id === (nextMode === 'hk' ? defaultHkPresetId : defaultTwPresetId)
      ) ?? list[0];
    if (nextPreset) {
      setPresetId(nextPreset.id);
      setLaaMode(nextPreset.config.laaMode);
      setTwBase(nextPreset.config.twBaseAmount);
      setTwPerFan(nextPreset.config.twPerFanAmount);
      setHkUnit(nextPreset.config.hkUnitPerPoint);
    }
  };

  const handlePresetChange = (id: string) => {
    setPresetId(id);
    const p = modePresets.find((x) => x.id === id);
    if (p) {
      setLaaMode(p.config.laaMode);
      setTwBase(p.config.twBaseAmount);
      setTwPerFan(p.config.twPerFanAmount);
      setHkUnit(p.config.hkUnitPerPoint);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPreset) return;
    const now = Date.now();
    const stakeLabel =
      hkUnit === 0.25 ? '25g' : hkUnit === 0.5 ? '51' : hkUnit === 1 ? '12' : hkUnit === 2 ? '24' : 'custom';

    const initialRules: RuleConfig = {
      ...selectedPreset.config,
      hkStakePreset: stakeLabel,
      hkUnitPerPoint: hkUnit,
      twBaseAmount: twBase,
      twPerFanAmount: twPerFan,
      laaMode: mode === 'tw' ? laaMode : 'simple',
    };

    const players: Session['players'] = [
      { id: 'p0', name: names[0].trim() || '東家', seatIndex: 0 },
      { id: 'p1', name: names[1].trim() || '南家', seatIndex: 1 },
      { id: 'p2', name: names[2].trim() || '西家', seatIndex: 2 },
      { id: 'p3', name: names[3].trim() || '北家', seatIndex: 3 },
    ];

    onCreateSession({
      id: `sess_${now}_${Math.random().toString(36).slice(2, 7)}`,
      title: title.trim() || '雀局',
      mode,
      status: 'active',
      players,
      initialRules,
      createdAt: now,
      updatedAt: now,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center px-0 sm:px-4 pb-0 sm:pb-4 safe-modal-backdrop">
      <div className="w-full max-w-md overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--bg-card)] border border-[var(--border-subtle)] px-5 pt-5 safe-modal-sheet space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-black text-[var(--accent-gold)]">
            {lang === 'en' ? 'Start New Mahjong Table' : '開新麻雀牌局'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-[var(--bg-card-elevated)] text-[var(--text-secondary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Mode */}
          <div className="grid grid-cols-2 gap-1.5 bg-[var(--bg-felt-deep)] p-1 rounded-xl">
            <button
              type="button"
              onClick={() => handleModeSwitch('hk')}
              className={`py-2 rounded-lg text-xs font-bold ${
                mode === 'hk' ? 'bg-[var(--accent-gold)] text-[#0B1F17]' : 'text-[var(--text-secondary)]'
              }`}
            >
              {lang === 'en' ? 'HK 13-Tile' : '港麻（舊章 13張）'}
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('tw')}
              className={`py-2 rounded-lg text-xs font-bold ${
                mode === 'tw' ? 'bg-[var(--accent-gold)] text-[#0B1F17]' : 'text-[var(--text-secondary)]'
              }`}
            >
              {lang === 'en' ? 'HK-TW 16-Tile' : '台麻（港式 16張）'}
            </button>
          </div>

          {/* Title */}
          <div>
            <label className="block text-xs text-[var(--text-muted)] mb-1">
              {lang === 'en' ? 'Session Name' : '牌局名稱'}
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg-felt-deep)] border border-[var(--border-muted)] text-sm text-[var(--text-primary)]"
            />
          </div>

          {/* Preset */}
          <div>
            <label className="block text-xs text-[var(--text-muted)] mb-1">
              {lang === 'en' ? 'Rule Preset' : '使用規則預設'}
            </label>
            <select
              value={selectedPreset?.id ?? ''}
              onChange={(e) => handlePresetChange(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg-felt-deep)] border border-[var(--border-muted)] text-sm text-[var(--text-primary)]"
            >
              {modePresets.map((p) => (
                <option key={p.id} value={p.id}>
                  {lang === 'en' ? p.nameEn : p.nameZh}
                </option>
              ))}
            </select>
          </div>

          {/* Quick stakes */}
          {mode === 'hk' ? (
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                {lang === 'en' ? 'HK Stakes' : '注碼設定'}
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { unit: 0.25, label: '二五雞' },
                  { unit: 0.5, label: '五一' },
                  { unit: 1, label: '一二蚊' },
                  { unit: 2, label: '二四蚊' },
                ].map((st) => (
                  <button
                    key={st.unit}
                    type="button"
                    onClick={() => setHkUnit(st.unit)}
                    className={`py-2 rounded-xl text-xs font-bold ${
                      hkUnit === st.unit
                        ? 'bg-[var(--accent-jade)] text-[#07150F]'
                        : 'bg-[var(--bg-card-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs text-[var(--text-muted)] mb-1">
                    {lang === 'en' ? 'Base ($)' : '底注 ($)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={twBase}
                    onChange={(e) => setTwBase(Number(e.target.value) || 0)}
                    className="w-full px-3 py-1.5 rounded-xl bg-[var(--bg-felt-deep)] border border-[var(--border-muted)] font-mono-num text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--text-muted)] mb-1">
                    {lang === 'en' ? 'Per Fan ($)' : '每番 ($)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={twPerFan}
                    onChange={(e) => setTwPerFan(Number(e.target.value) || 0)}
                    className="w-full px-3 py-1.5 rounded-xl bg-[var(--bg-felt-deep)] border border-[var(--border-muted)] font-mono-num text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5 bg-[var(--bg-felt-deep)] p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setLaaMode('classic')}
                  className={`py-1.5 rounded-lg text-xs font-bold ${
                    laaMode === 'classic'
                      ? 'bg-[var(--accent-jade)] text-[#07150F]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {lang === 'en' ? 'Classic 拉/踢半' : '正宗拉／踢半'}
                </button>
                <button
                  type="button"
                  onClick={() => setLaaMode('simple')}
                  className={`py-1.5 rounded-lg text-xs font-bold ${
                    laaMode === 'simple'
                      ? 'bg-[var(--accent-jade)] text-[#07150F]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {lang === 'en' ? 'Simple Instant Settle' : '簡易即時找數'}
                </button>
              </div>
            </div>
          )}

          {/* 4 Players */}
          <div className="space-y-2">
            <label className="block text-xs text-[var(--text-muted)]">
              {lang === 'en' ? '4 Players (initial dealer = Seat 1)' : '四位牌腳（逆時針順位，第 1 位先做莊）'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['東', '南', '西', '北'] as const).map((seatChar, idx) => (
                <div key={seatChar} className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-[var(--accent-gold)]">
                    {idx + 1}.
                  </span>
                  <input
                    type="text"
                    value={names[idx]}
                    onFocus={() => setActiveSlot(idx as 0 | 1 | 2 | 3)}
                    onChange={(e) => {
                      const next = [...names] as [string, string, string, string];
                      next[idx] = e.target.value;
                      setNames(next);
                    }}
                    className="w-full pl-7 pr-2.5 py-2 rounded-xl bg-[var(--bg-felt-deep)] border border-[var(--border-muted)] text-xs text-[var(--text-primary)]"
                  />
                </div>
              ))}
            </div>
            {profiles.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {profiles.slice(0, 8).map((pf) => (
                  <button
                    key={pf.id}
                    type="button"
                    onClick={() => {
                      const next = [...names] as [string, string, string, string];
                      next[activeSlot] = pf.name;
                      setNames(next);
                      setActiveSlot(((activeSlot + 1) % 4) as 0 | 1 | 2 | 3);
                    }}
                    className="px-2 py-0.5 rounded-full bg-[var(--bg-card-elevated)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--accent-gold)]"
                  >
                    + {pf.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-[var(--accent-gold)] text-[#0B1F17] font-extrabold text-sm shadow"
          >
            {lang === 'en' ? 'Start Table' : '開枱起局！'}
          </button>
        </form>
      </div>
    </div>
  );
};
