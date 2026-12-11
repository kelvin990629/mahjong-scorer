import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Moon,
  Plus,
  Search,
  Sliders,
  Sun,
  Trash2,
  Trophy,
  Upload,
} from 'lucide-react';
import type {
  PlayerProfile,
  RoundEvent,
  RuleConfig,
  RulePreset,
  RulesetMode,
  Session,
} from '../../engine/types';
import { getPatternsForMode, isPatternEnabled, resolvePatternFan } from '../../engine/presets';
import { computePlayerLifetimeStats } from '../../db/stats';
import {
  parseBackupJson,
  parsePresetJson,
  serializeBackup,
  serializePreset,
} from '../../db/backup';
import { db } from '../../db/database';
import { testGeminiConnection, type GeminiVisionModel } from '../../vision/geminiVision';
import { useAppSettings, type AppLanguage, type P2PRelayStrategy } from '../../lib/settings';
import { useI18n } from '../../i18n/useI18n';

interface SettingsTabProps {
  presets: RulePreset[];
  sessions: Session[];
  allEvents: RoundEvent[];
  profiles: PlayerProfile[];
  onOpenSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => Promise<void>;
}

function downloadJson(filename: string, text: string) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  presets,
  sessions,
  allEvents,
  profiles,
  onOpenSession,
  onDeleteSession,
}) => {
  const [settings, updateSettings] = useAppSettings();
  const { lang } = useI18n();

  // House Rules Editor state
  const [ruleModeTab, setRuleModeTab] = useState<RulesetMode>(settings.activeMode);
  const [patternFilter, setPatternFilter] = useState('');
  const [showPatternEditor, setShowPatternEditor] = useState(false);

  // Gemini test state
  const [showKey, setShowKey] = useState(false);
  const [testingKey, setTestingKey] = useState(false);
  const [keyTestMsg, setKeyTestMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Backup / Import refs & status
  const backupInputRef = useRef<HTMLInputElement>(null);
  const presetInputRef = useRef<HTMLInputElement>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [statusToast, setStatusToast] = useState<string | null>(null);

  const modePresets = useMemo(
    () => presets.filter((p) => p.mode === ruleModeTab),
    [presets, ruleModeTab]
  );

  const activePresetId =
    ruleModeTab === 'hk' ? settings.activeHkPresetId : settings.activeTwPresetId;

  const selectedPreset = useMemo(
    () => modePresets.find((p) => p.id === activePresetId) ?? modePresets[0],
    [modePresets, activePresetId]
  );

  const eventsBySession = useMemo(() => {
    const map: Record<string, RoundEvent[]> = {};
    for (const ev of allEvents) {
      if (!map[ev.sessionId]) map[ev.sessionId] = [];
      map[ev.sessionId].push(ev);
    }
    return map;
  }, [allEvents]);

  const lifetimeStats = useMemo(
    () => computePlayerLifetimeStats(sessions, eventsBySession),
    [sessions, eventsBySession]
  );

  const notify = (msg: string) => {
    setStatusToast(msg);
    setTimeout(() => setStatusToast(null), 2800);
  };

  const setActivePresetForMode = (id: string) => {
    if (ruleModeTab === 'hk') updateSettings({ activeHkPresetId: id });
    else updateSettings({ activeTwPresetId: id });
  };

  const handleDuplicateToCustom = async () => {
    if (!selectedPreset) return;
    const now = Date.now();
    const newId = `custom_${ruleModeTab}_${now}`;
    const copy: RulePreset = {
      id: newId,
      nameZh: `${selectedPreset.nameZh}（自訂）`,
      nameEn: `${selectedPreset.nameEn} (Custom)`,
      mode: ruleModeTab,
      isBuiltIn: false,
      config: {
        ...selectedPreset.config,
        presetId: newId,
        presetNameZh: `${selectedPreset.nameZh}（自訂）`,
        presetNameEn: `${selectedPreset.nameEn} (Custom)`,
        patternOverrides: { ...selectedPreset.config.patternOverrides },
      },
      updatedAt: now,
    };
    await db.rulePresets.put(copy);
    setActivePresetForMode(newId);
    setShowPatternEditor(true);
    notify('已複製並建立自訂規則，可以直接修改下方細項！');
  };

  const patchCustomPreset = async (patch: Partial<RuleConfig>) => {
    if (!selectedPreset || selectedPreset.isBuiltIn) return;
    const updated: RulePreset = {
      ...selectedPreset,
      updatedAt: Date.now(),
      config: { ...selectedPreset.config, ...patch },
    };
    await db.rulePresets.put(updated);
  };

  const patchPatternOverride = async (
    patternId: string,
    overridePatch: { enabled?: boolean; fan?: number }
  ) => {
    if (!selectedPreset || selectedPreset.isBuiltIn) return;
    const prev = selectedPreset.config.patternOverrides[patternId] ?? {};
    const nextOverrides = {
      ...selectedPreset.config.patternOverrides,
      [patternId]: { ...prev, ...overridePatch },
    };
    await patchCustomPreset({ patternOverrides: nextOverrides });
  };

  const handleDeleteCustomPreset = async () => {
    if (!selectedPreset || selectedPreset.isBuiltIn) return;
    await db.rulePresets.delete(selectedPreset.id);
    const fallback = modePresets.find((p) => p.isBuiltIn);
    if (fallback) setActivePresetForMode(fallback.id);
    notify('已刪除自訂規則');
  };

  const handleTestKey = async () => {
    setTestingKey(true);
    setKeyTestMsg(null);
    const res = await testGeminiConnection({
      apiKey: settings.geminiApiKey,
      model: settings.geminiModel,
      baseUrl: settings.geminiProxyUrl,
    });
    setTestingKey(false);
    setKeyTestMsg({
      ok: res.ok,
      text: res.ok ? '連線成功！可以影相計番。' : res.error ?? '連線失敗',
    });
  };

  const handleExportFullBackup = () => {
    const json = serializeBackup({
      sessions,
      roundEvents: allEvents,
      rulePresets: presets,
      playerProfiles: profiles,
    });
    downloadJson(
      `mahjong-scorer-backup-${new Date().toISOString().slice(0, 10)}.json`,
      json
    );
    notify('已匯出完整備份（不含 API Key）');
  };

  const handleImportFullBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const payload = parseBackupJson(text);
      await db.transaction(
        'rw',
        db.sessions,
        db.roundEvents,
        db.rulePresets,
        db.playerProfiles,
        async () => {
          if (importMode === 'replace') {
            await db.sessions.clear();
            await db.roundEvents.clear();
            await db.playerProfiles.clear();
            // Keep built-ins, clear custom presets
            await db.rulePresets.filter((p) => !p.isBuiltIn).delete();
          }
          if (payload.sessions.length) await db.sessions.bulkPut(payload.sessions);
          if (payload.roundEvents.length) await db.roundEvents.bulkPut(payload.roundEvents);
          if (payload.rulePresets.length) {
            await db.rulePresets.bulkPut(
              payload.rulePresets.filter((p) => !p.isBuiltIn)
            );
          }
          if (payload.playerProfiles.length) {
            await db.playerProfiles.bulkPut(payload.playerProfiles);
          }
        }
      );
      notify(`匯入成功（${payload.sessions.length} 場牌局）`);
    } catch (err) {
      notify(err instanceof Error ? err.message : '匯入失敗');
    }
  };

  const handleImportPreset = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const preset = parsePresetJson(await file.text());
      await db.rulePresets.put(preset);
      setRuleModeTab(preset.mode);
      if (preset.mode === 'hk') updateSettings({ activeHkPresetId: preset.id });
      else updateSettings({ activeTwPresetId: preset.id });
      notify(`已匯入規則「${preset.nameZh}」`);
    } catch (err) {
      notify(err instanceof Error ? err.message : '規則匯入失敗');
    }
  };

  const modePatterns = useMemo(() => {
    const q = patternFilter.trim().toLowerCase();
    return getPatternsForMode(ruleModeTab).filter(
      (p) =>
        !q ||
        p.nameZh.toLowerCase().includes(q) ||
        p.nameEn.toLowerCase().includes(q)
    );
  }, [ruleModeTab, patternFilter]);

  return (
    <div className="space-y-4 pb-8">
      {statusToast && (
        <div className="rounded-xl bg-[var(--accent-jade-soft)] border border-[var(--accent-jade)]/40 px-3 py-2 text-xs font-bold text-[var(--accent-jade)] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusToast}</span>
        </div>
      )}

      {/* 1. House Rules Preset Manager */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[var(--accent-gold)]" />
            <h2 className="text-sm font-black text-[var(--accent-gold)]">
              {lang === 'en' ? 'House Rules & Presets' : '家規 Preset 與番數自訂'}
            </h2>
          </div>
          <div className="flex items-center gap-1">
            <input
              ref={presetInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportPreset}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => presetInputRef.current?.click()}
              className="px-2 py-1 rounded-lg bg-[var(--bg-card-elevated)] text-[11px] font-bold text-[var(--text-secondary)] flex items-center gap-1"
            >
              <Upload className="w-3 h-3" />
              <span>匯入規則</span>
            </button>
            {selectedPreset && (
              <button
                type="button"
                onClick={() =>
                  downloadJson(
                    `preset-${selectedPreset.id}.json`,
                    serializePreset(selectedPreset)
                  )
                }
                className="px-2 py-1 rounded-lg bg-[var(--bg-card-elevated)] text-[11px] font-bold text-[var(--text-secondary)] flex items-center gap-1"
              >
                <Download className="w-3 h-3" />
                <span>分享</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1 bg-[var(--bg-felt-deep)] p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setRuleModeTab('hk')}
            className={`py-1.5 rounded-lg text-xs font-bold ${
              ruleModeTab === 'hk'
                ? 'bg-[var(--accent-jade)] text-[#07150F]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            港麻 13張規則
          </button>
          <button
            type="button"
            onClick={() => setRuleModeTab('tw')}
            className={`py-1.5 rounded-lg text-xs font-bold ${
              ruleModeTab === 'tw'
                ? 'bg-[var(--accent-jade)] text-[#07150F]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            台麻 16張規則
          </button>
        </div>

        <select
          value={selectedPreset?.id ?? ''}
          onChange={(e) => setActivePresetForMode(e.target.value)}
          className="w-full px-3 py-2 rounded-xl bg-[var(--bg-felt-deep)] border border-[var(--border-muted)] text-xs font-bold text-[var(--text-primary)]"
        >
          {modePresets.map((p) => (
            <option key={p.id} value={p.id}>
              {p.isBuiltIn ? '🔒 [內置] ' : '✏️ [自訂] '}
              {lang === 'en' ? p.nameEn : p.nameZh}
            </option>
          ))}
        </select>

        {selectedPreset && (
          <div className="space-y-3">
            {selectedPreset.isBuiltIn ? (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-felt-deep)] p-3">
                <span className="text-xs text-[var(--text-secondary)]">
                  內置標準預設不可直接修改，按右邊即可複製一份自訂改番！
                </span>
                <button
                  type="button"
                  onClick={handleDuplicateToCustom}
                  className="shrink-0 px-3 py-1.5 rounded-xl bg-[var(--accent-gold)] text-[#0B1F17] text-xs font-extrabold flex items-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>複製自訂</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3 rounded-xl bg-[var(--bg-felt-deep)] p-3 border border-[var(--accent-gold)]/30">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={selectedPreset.nameZh}
                    onChange={async (e) => {
                      const nextName = e.target.value;
                      await db.rulePresets.put({
                        ...selectedPreset,
                        nameZh: nextName,
                        config: { ...selectedPreset.config, presetNameZh: nextName },
                      });
                    }}
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-muted)] text-xs font-bold"
                  />
                  <button
                    type="button"
                    onClick={handleDeleteCustomPreset}
                    className="p-2 rounded-lg bg-[var(--accent-red-soft)] text-[var(--accent-red)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Common house rule knobs */}
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-[10px] text-[var(--text-muted)] block mb-1">
                      門風與正花輪轉
                    </span>
                    <select
                      value={selectedPreset.config.seatWindRotation}
                      onChange={(e) =>
                        void patchCustomPreset({
                          seatWindRotation: e.target.value as 'rotate' | 'fixed',
                        })
                      }
                      className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-muted)]"
                    >
                      <option value="rotate">跟莊家輪轉（預設）</option>
                      <option value="fixed">固定初開坐位</option>
                    </select>
                  </div>
                  <div>
                    <span className="text-[10px] text-[var(--text-muted)] block mb-1">
                      流局莊家
                    </span>
                    <select
                      value={selectedPreset.config.drawRotatesDealer ? 'rotate' : 'keep'}
                      onChange={(e) =>
                        void patchCustomPreset({
                          drawRotatesDealer: e.target.value === 'rotate',
                        })
                      }
                      className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-muted)]"
                    >
                      <option value="keep">流局連莊</option>
                      <option value="rotate">流局過莊</option>
                    </select>
                  </div>
                </div>

                {ruleModeTab === 'hk' ? (
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-[10px] text-[var(--text-muted)] block mb-1">起胡番數</span>
                      <select
                        value={selectedPreset.config.minFan}
                        onChange={(e) =>
                          void patchCustomPreset({ minFan: Number(e.target.value) })
                        }
                        className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-muted)]"
                      >
                        <option value={0}>0番起（雞胡可食）</option>
                        <option value={1}>1番起</option>
                        <option value={3}>3番起（標準）</option>
                      </select>
                    </div>
                    <div>
                      <span className="text-[10px] text-[var(--text-muted)] block mb-1">封頂上限</span>
                      <select
                        value={selectedPreset.config.capFan ?? 'none'}
                        onChange={(e) => {
                          const v = e.target.value === 'none' ? null : Number(e.target.value);
                          void patchCustomPreset({ capFan: v, limitHandFan: v ?? 13 });
                        }}
                        className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-muted)]"
                      >
                        <option value={8}>8番封頂</option>
                        <option value={10}>10番封頂</option>
                        <option value={13}>13番封頂</option>
                        <option value="none">無封頂</option>
                      </select>
                    </div>
                    <div>
                      <span className="text-[10px] text-[var(--text-muted)] block mb-1">辣數階梯</span>
                      <select
                        value={selectedPreset.config.scoringCurve}
                        onChange={(e) =>
                          void patchCustomPreset({
                            scoringCurve: e.target.value as 'half_spicy' | 'full_spicy',
                          })
                        }
                        className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-muted)]"
                      >
                        <option value="half_spicy">半辣上</option>
                        <option value="full_spicy">全辣上（辣辣上）</option>
                      </select>
                    </div>
                    <div>
                      <span className="text-[10px] text-[var(--text-muted)] block mb-1">出銃制</span>
                      <select
                        value={selectedPreset.config.gunMode}
                        onChange={(e) =>
                          void patchCustomPreset({
                            gunMode: e.target.value as 'full_gun' | 'half_gun',
                          })
                        }
                        className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-muted)]"
                      >
                        <option value="full_gun">全銃制</option>
                        <option value="half_gun">半銃制</option>
                      </select>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-[10px] text-[var(--text-muted)] block mb-1">拉莊模式</span>
                      <select
                        value={selectedPreset.config.laaMode}
                        onChange={(e) =>
                          void patchCustomPreset({ laaMode: e.target.value as 'classic' | 'simple' })
                        }
                        className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-muted)]"
                      >
                        <option value="classic">正宗拉／踢半</option>
                        <option value="simple">簡易即時找數</option>
                      </select>
                    </div>
                    <div>
                      <span className="text-[10px] text-[var(--text-muted)] block mb-1">斬纜提示鋪數</span>
                      <select
                        value={selectedPreset.config.autoCutThreshold ?? 'none'}
                        onChange={(e) =>
                          void patchCustomPreset({
                            autoCutThreshold:
                              e.target.value === 'none' ? null : Number(e.target.value),
                          })
                        }
                        className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-muted)]"
                      >
                        <option value={3}>滿 3 鋪提醒</option>
                        <option value={5}>滿 5 鋪提醒</option>
                        <option value="none">不限／不提醒</option>
                      </select>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setShowPatternEditor(!showPatternEditor)}
                  className="w-full py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-muted)] text-xs font-bold text-[var(--accent-gold)]"
                >
                  {showPatternEditor ? '收起個別番種微調' : '展開個別番種開關與改番數'}
                </button>

                {showPatternEditor && (
                  <div className="space-y-2 pt-1">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={patternFilter}
                        onChange={(e) => setPatternFilter(e.target.value)}
                        placeholder="篩選番種…"
                        className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-[var(--bg-card)] text-xs border border-[var(--border-muted)]"
                      />
                    </div>
                    <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
                      {modePatterns.map((p) => {
                        const enabled = isPatternEnabled(p, selectedPreset.config);
                        const fan = resolvePatternFan(p, selectedPreset.config);
                        return (
                          <div
                            key={p.id}
                            className="flex items-center justify-between gap-2 bg-[var(--bg-card)] px-2.5 py-1.5 rounded-lg text-xs"
                          >
                            <label className="flex items-center gap-2 cursor-pointer truncate">
                              <input
                                type="checkbox"
                                checked={enabled}
                                onChange={(e) =>
                                  void patchPatternOverride(p.id, { enabled: e.target.checked })
                                }
                              />
                              <span className="truncate">{p.nameZh}</span>
                            </label>
                            <div className="flex items-center gap-1 shrink-0">
                              <input
                                type="number"
                                min={0}
                                value={fan}
                                onChange={(e) =>
                                  void patchPatternOverride(p.id, {
                                    fan: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="w-14 px-1.5 py-0.5 rounded bg-[var(--bg-felt-deep)] border border-[var(--border-muted)] text-right font-mono-num text-xs font-bold text-[var(--accent-gold)]"
                              />
                              <span className="text-[10px] text-[var(--text-muted)]">番</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 2. Gemini Vision & P2P Config */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-muted)] p-4 space-y-3">
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-[var(--accent-jade)]" />
          <h2 className="text-sm font-black text-[var(--text-primary)]">
            {lang === 'en' ? 'Gemini Vision & P2P Settings' : 'Gemini 影相識別與 P2P 設定'}
          </h2>
        </div>

        <div className="space-y-2">
          <label className="block text-xs text-[var(--text-muted)]">
            Gemini API Key（只存於本機瀏覽器，絕不上傳或匯出）
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <input
                type={showKey ? 'text' : 'password'}
                value={settings.geminiApiKey}
                onChange={(e) => updateSettings({ geminiApiKey: e.target.value })}
                placeholder="AIza..."
                className="w-full pr-9 pl-3 py-2 rounded-xl bg-[var(--bg-felt-deep)] border border-[var(--border-muted)] font-mono-num text-xs"
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <button
              type="button"
              disabled={testingKey}
              onClick={handleTestKey}
              className="px-3 py-2 rounded-xl bg-[var(--accent-jade)] text-[#07150F] text-xs font-extrabold disabled:opacity-50"
            >
              {testingKey ? '測試中…' : '測試連線'}
            </button>
          </div>
          {keyTestMsg && (
            <div
              className={`text-xs font-semibold ${
                keyTestMsg.ok ? 'text-[var(--accent-jade)]' : 'text-[var(--accent-red)]'
              }`}
            >
              {keyTestMsg.text}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">識別模型</label>
            <select
              value={settings.geminiModel}
              onChange={(e) =>
                updateSettings({ geminiModel: e.target.value as GeminiVisionModel })
              }
              className="w-full px-2.5 py-2 rounded-xl bg-[var(--bg-felt-deep)] border border-[var(--border-muted)]"
            >
              <option value="gemini-4-hydrogen">gemini-4-hydrogen（推薦預設）</option>
              <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite（更快更慳）</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">P2P 連線節點</label>
            <select
              value={settings.p2pRelay}
              onChange={(e) =>
                updateSettings({ p2pRelay: e.target.value as P2PRelayStrategy })
              }
              className="w-full px-2.5 py-2 rounded-xl bg-[var(--bg-felt-deep)] border border-[var(--border-muted)]"
            >
              <option value="nostr">Nostr Relays（預設）</option>
              <option value="mqtt">MQTT Broker（備援）</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">
              自訂 Proxy Base URL（選填）
            </label>
            <input
              type="url"
              value={settings.geminiProxyUrl}
              onChange={(e) => updateSettings({ geminiProxyUrl: e.target.value })}
              placeholder="https://your-worker.example.com"
              className="w-full px-3 py-1.5 rounded-xl bg-[var(--bg-felt-deep)] border border-[var(--border-muted)]"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">
              預設稱呼（P2P 房間用）
            </label>
            <input
              type="text"
              value={settings.defaultActorName}
              onChange={(e) => updateSettings({ defaultActorName: e.target.value })}
              placeholder="例：阿明"
              className="w-full px-3 py-1.5 rounded-xl bg-[var(--bg-felt-deep)] border border-[var(--border-muted)]"
            />
          </div>
        </div>
      </section>

      {/* 3. Past Sessions & Lifetime Stats */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-muted)] p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Trophy className="w-4 h-4 text-[var(--accent-gold)]" />
          <h2 className="text-sm font-black text-[var(--text-primary)]">
            {lang === 'en' ? 'Lifetime Stats & Past Tables' : '牌腳生涯戰績與歷史牌局'}
          </h2>
        </div>

        {lifetimeStats.length > 0 ? (
          <div className="grid grid-cols-2 gap-2">
            {lifetimeStats.slice(0, 6).map((st) => (
              <div
                key={st.playerName}
                className="rounded-xl bg-[var(--bg-felt-deep)] p-2.5 border border-[var(--border-muted)] text-xs space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-[var(--text-primary)] truncate">
                    {st.playerName}
                  </span>
                  <span
                    className={`font-mono-num font-black ${
                      st.netTotal >= 0 ? 'text-[var(--accent-jade)]' : 'text-[var(--accent-red)]'
                    }`}
                  >
                    {st.netTotal >= 0 ? `+$${st.netTotal}` : `-$${Math.abs(st.netTotal)}`}
                  </span>
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">
                  {st.gamesPlayed} 場 · 食糊 {st.totalHandsWon}（自摸 {st.zimoCount}）· 出銃 {st.discardLossCount}
                </div>
                {st.highestFan > 0 && (
                  <div className="text-[10px] text-[var(--accent-gold)]">
                    最高 {st.highestFan} 番
                    {st.favoritePatternZh ? ` · 拿手：${st.favoritePatternZh}` : ''}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[var(--text-muted)]">暫未有牌局統計紀錄。</p>
        )}

        {sessions.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-[var(--border-muted)]">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-secondary)]">
              <History className="w-3.5 h-3.5" />
              <span>已儲存牌局（{sessions.length}）</span>
            </div>
            <div className="space-y-1.5 max-h-52 overflow-y-auto">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-felt-deep)] px-3 py-2 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => onOpenSession(s.id)}
                    className="flex-1 text-left"
                  >
                    <div className="font-bold text-[var(--text-primary)]">
                      {s.title}{' '}
                      <span className="text-[10px] text-[var(--accent-gold)]">
                        ({s.mode === 'hk' ? '港麻' : '台麻'})
                      </span>
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      {new Date(s.createdAt).toLocaleDateString('zh-HK')} ·{' '}
                      {s.players.map((p) => p.name).join(' / ')}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteSession(s.id)}
                    className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--accent-red)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 4. Appearance, Language & Full Backup */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-muted)] p-4 space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <div className="text-xs text-[var(--text-muted)] mb-1">顯示語言</div>
            <div className="grid grid-cols-3 gap-1 bg-[var(--bg-felt-deep)] p-1 rounded-xl text-[11px]">
              {(
                [
                  { id: 'zh', label: '繁中' },
                  { id: 'bilingual', label: '雙語' },
                  { id: 'en', label: 'EN' },
                ] as Array<{ id: AppLanguage; label: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => updateSettings({ language: item.id })}
                  className={`py-1.5 rounded-lg font-bold ${
                    settings.language === item.id
                      ? 'bg-[var(--accent-gold)] text-[#0B1F17]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs text-[var(--text-muted)] mb-1">畫面主題</div>
            <div className="grid grid-cols-2 gap-1 bg-[var(--bg-felt-deep)] p-1 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => updateSettings({ theme: 'dark' })}
                className={`py-1.5 rounded-lg font-bold flex items-center justify-center gap-1 ${
                  settings.theme === 'dark'
                    ? 'bg-[var(--accent-jade)] text-[#07150F]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>翠綠夜枱</span>
              </button>
              <button
                type="button"
                onClick={() => updateSettings({ theme: 'light' })}
                className={`py-1.5 rounded-lg font-bold flex items-center justify-center gap-1 ${
                  settings.theme === 'light'
                    ? 'bg-[var(--accent-gold)] text-[#0B1F17]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>淺色</span>
              </button>
            </div>
          </div>
        </div>

        <div className="pt-2 border-t border-[var(--border-muted)] space-y-2">
          <div className="text-xs font-bold text-[var(--text-primary)]">
            完整資料庫備份（JSON 匯出／匯入，絕不包含 API Key）
          </div>
          <input
            ref={backupInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportFullBackup}
            className="hidden"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportFullBackup}
              className="flex-1 py-2 px-3 rounded-xl bg-[var(--bg-card-elevated)] border border-[var(--border-muted)] text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-[var(--accent-gold)]" />
              <span>匯出全部備份</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setImportMode('merge');
                backupInputRef.current?.click();
              }}
              className="py-2 px-3 rounded-xl bg-[var(--bg-card-elevated)] border border-[var(--border-muted)] text-xs font-bold flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--accent-jade)]" />
              <span>合併匯入</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setImportMode('replace');
                backupInputRef.current?.click();
              }}
              className="py-2 px-3 rounded-xl bg-[var(--accent-red-soft)] text-[var(--accent-red)] text-xs font-bold flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>覆蓋匯入</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
