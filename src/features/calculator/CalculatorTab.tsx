import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Grid2x2,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Minus,
  Plus,
  Search,
  Sparkles,
  Zap,
} from 'lucide-react';
import type {
  ContextFlagId,
  HandInput,
  Meld,
  RuleConfig,
  ScoreBreakdown,
  Session,
  TileId,
  VisionUncertainTile,
  Wind,
} from '../../engine/types';
import { isFlower, sortTiles } from '../../engine/tiles';
import { getEffectivePatternMap } from '../../engine/presets';
import { scoreFromChecklist, scoreHand } from '../../engine/scorer';
import { compressImageFile } from '../../vision/imagePrep';
import { recognizeTilesWithGemini } from '../../vision/geminiVision';
import type { RoomController } from '../../sync/roomController';
import { useAppSettings } from '../../lib/settings';
import { useI18n } from '../../i18n/useI18n';
import { HandEditorBar } from '../../components/HandEditorBar';
import { TileKeyboard, type PickTargetMode } from '../../components/TileKeyboard';
import { ContextPills } from '../../components/ContextPills';
import { ScoreBreakdownCard } from '../../components/ScoreBreakdownCard';

export interface CalculatorTableContext {
  session: Session;
  roundWind: Wind;
  dealerIndex: 0 | 1 | 2 | 3;
  dealerStreak: number;
  seatWinds: Record<string, Wind>;
}

export interface RecordedCalculatorPayload {
  winMethod: 'zimo' | 'discard';
  baseFan: number;
  patternsSummary: string[];
  handSnapshot?: HandInput;
  defaultWinnerId?: string;
}

interface CalculatorTabProps {
  activeRules: RuleConfig;
  tableContext: CalculatorTableContext | null;
  roomController: RoomController;
  initialSubMode?: 'photo' | 'builder' | 'quick';
  onOpenSettings: () => void;
  onRecordToTable: (payload: RecordedCalculatorPayload) => void;
}

interface DemoHandPreset {
  id: string;
  mode: 'hk' | 'tw';
  labelZh: string;
  labelEn: string;
  concealed: TileId[];
  exposedMelds: Meld[];
  flowers: TileId[];
  winningTile: TileId;
  winMethod: 'zimo' | 'discard';
  uncertainTiles?: VisionUncertainTile[];
}

const DEMO_HANDS: DemoHandPreset[] = [
  {
    id: 'hk-mixed',
    mode: 'hk',
    labelZh: '混一色平胡 (6番)',
    labelEn: 'Half Flush All Chows',
    concealed: ['1m', '2m', '3m', '4m', '5m', '6m', '7m', '8m', '9m', '2m', '3m', '4m', '1z', '1z'],
    exposedMelds: [],
    flowers: ['f1'],
    winningTile: '4m',
    winMethod: 'zimo',
    uncertainTiles: [{ section: 'concealed', index: 6, reason: 'demo glare' }],
  },
  {
    id: 'hk-pure-pong',
    mode: 'hk',
    labelZh: '清一色對對胡',
    labelEn: 'Full Flush Triplets',
    concealed: ['1p', '1p', '1p', '3p', '3p', '3p', '5p', '5p', '5p', '9p', '9p'],
    exposedMelds: [{ type: 'pong', tiles: ['7p', '7p', '7p'] }],
    flowers: ['f1'],
    winningTile: '9p',
    winMethod: 'zimo',
  },
  {
    id: 'hk-13',
    mode: 'hk',
    labelZh: '十三么 (爆棚)',
    labelEn: 'Thirteen Orphans',
    concealed: ['1m', '9m', '1p', '9p', '1s', '9s', '1z', '2z', '3z', '4z', '5z', '6z', '7z', '7z'],
    exposedMelds: [],
    flowers: [],
    winningTile: '7z',
    winMethod: 'discard',
  },
  {
    id: 'tw-liku',
    mode: 'tw',
    labelZh: '嚦咕嚦咕混一色',
    labelEn: 'Liku Liku Half Flush',
    concealed: [
      '2p', '2p', '2p', '2p',
      '4p', '4p', '6p', '6p',
      '8p', '8p', '1z', '1z',
      '3z', '3z', '7p', '7p', '7p',
    ],
    exposedMelds: [],
    flowers: ['f1'],
    winningTile: '8p',
    winMethod: 'discard',
    uncertainTiles: [{ section: 'concealed', index: 12, reason: 'demo shadow' }],
  },
  {
    id: 'tw-dragon',
    mode: 'tw',
    labelZh: '小三元對對胡',
    labelEn: 'Little 3 Dragons Triplets',
    concealed: ['2s', '2s', '2s', '5s', '5s', '5s', '5z', '5z', '5z', '7z', '7z'],
    exposedMelds: [
      { type: 'pong', tiles: ['6z', '6z', '6z'] },
      { type: 'pong', tiles: ['8s', '8s', '8s'] },
    ],
    flowers: ['f1'],
    winningTile: '5s',
    winMethod: 'zimo',
  },
];

export const CalculatorTab: React.FC<CalculatorTabProps> = ({
  activeRules,
  tableContext,
  roomController,
  initialSubMode = 'photo',
  onOpenSettings,
  onRecordToTable,
}) => {
  const [settings] = useAppSettings();
  const { lang } = useI18n();
  const mode = activeRules.mode;

  const [subMode, setSubMode] = useState<'photo' | 'builder' | 'quick'>(initialSubMode);
  useEffect(() => {
    setSubMode(initialSubMode);
  }, [initialSubMode]);

  // Hand state
  const [concealedTiles, setConcealedTiles] = useState<TileId[]>([]);
  const [exposedMelds, setExposedMelds] = useState<Meld[]>([]);
  const [flowers, setFlowers] = useState<TileId[]>([]);
  const [winningTile, setWinningTile] = useState<TileId | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [pickTarget, setPickTarget] = useState<PickTargetMode>('concealed');

  // Context state (auto-pre-filled when tableContext changes)
  const [winMethod, setWinMethod] = useState<'zimo' | 'discard'>('zimo');
  const [roundWind, setRoundWind] = useState<Wind>('E');
  const [seatWind, setSeatWind] = useState<Wind>('E');
  const [isDealer, setIsDealer] = useState<boolean>(true);
  const [dealerStreak, setDealerStreak] = useState<number>(0);
  const [contextFlags, setContextFlags] = useState<Partial<Record<ContextFlagId, boolean>>>({});

  useEffect(() => {
    if (tableContext) {
      setRoundWind(tableContext.roundWind);
      const dealerPlayer = tableContext.session.players[tableContext.dealerIndex];
      const selfSeatName = roomController.getSnapshot().selfName;
      const matchingPlayer = tableContext.session.players.find((p) => p.name === selfSeatName);
      if (matchingPlayer) {
        setSeatWind(tableContext.seatWinds[matchingPlayer.id] ?? 'E');
        setIsDealer(matchingPlayer.id === dealerPlayer.id);
      } else {
        setSeatWind('E');
        setIsDealer(true);
      }
      setDealerStreak(tableContext.dealerStreak);
    }
  }, [tableContext, roomController]);

  // Photo Vision state
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [uncertainTiles, setUncertainTiles] = useState<VisionUncertainTile[]>([]);
  const [visionWarnings, setVisionWarnings] = useState<string[]>([]);
  const [visionLoading, setVisionLoading] = useState(false);
  const [visionError, setVisionError] = useState<string | null>(null);
  const [photoScanned, setPhotoScanned] = useState(false);

  // Quick mode state
  const [quickKind, setQuickKind] = useState<'checklist' | 'direct'>('checklist');
  const [checklistCounts, setChecklistCounts] = useState<Record<string, number>>({});
  const [checklistSearch, setChecklistSearch] = useState('');
  const [directFan, setDirectFan] = useState<number>(mode === 'hk' ? 3 : 10);

  useEffect(() => {
    setDirectFan(mode === 'hk' ? Math.max(3, activeRules.minFan) : 10);
    setChecklistCounts({});
  }, [mode, activeRules.minFan]);

  useEffect(() => {
    if (selectedIndex === null && pickTarget === 'replace') {
      setPickTarget('concealed');
    } else if (selectedIndex !== null && pickTarget !== 'replace') {
      setPickTarget('replace');
    }
  }, [selectedIndex, pickTarget]);

  const roomSnap = roomController.getSnapshot();
  const canUseRelay =
    roomSnap.role === 'guest' && roomSnap.status === 'connected' && roomSnap.allowVisionRelay;
  const hasVisionCapability = Boolean(settings.geminiApiKey.trim()) || canUseRelay;

  const handInput: HandInput = useMemo(
    () => ({
      mode,
      concealedTiles,
      exposedMelds,
      flowers,
      winningTile,
      winMethod,
      seatWind,
      roundWind,
      isDealer,
      dealerStreak,
      contextFlags,
    }),
    [
      mode,
      concealedTiles,
      exposedMelds,
      flowers,
      winningTile,
      winMethod,
      seatWind,
      roundWind,
      isDealer,
      dealerStreak,
      contextFlags,
    ]
  );

  const handBreakdown: ScoreBreakdown = useMemo(
    () => scoreHand(handInput, activeRules),
    [handInput, activeRules]
  );

  const checklistBreakdown: ScoreBreakdown = useMemo(
    () => scoreFromChecklist(checklistCounts, activeRules),
    [checklistCounts, activeRules]
  );

  const directBreakdown: ScoreBreakdown = useMemo(() => {
    const f = Math.max(0, directFan);
    const meetsMin = mode === 'hk' ? f >= activeRules.minFan : true;
    const isCapped = mode === 'hk' && activeRules.capFan !== null && f > activeRules.capFan;
    const eff = mode === 'hk' && activeRules.capFan !== null ? Math.min(f, activeRules.capFan) : f;
    return {
      isValidHand: true,
      totalFan: f,
      effectiveFan: eff,
      meetsMinimumFan: meetsMin,
      isCapped,
      matchedPatterns: [
        {
          patternId: 'direct_entry',
          nameZh: '手動直接輸入番數',
          nameEn: 'Direct Fan Entry',
          fan: f,
          count: 1,
          totalFan: f,
        },
      ],
      excludedPatterns: [],
    };
  }, [directFan, mode, activeRules]);

  const effectiveQuickBreakdown =
    quickKind === 'checklist' ? checklistBreakdown : directBreakdown;

  const dealerBonusPreview =
    mode === 'tw' && isDealer ? 2 * dealerStreak + 1 : 0;

  const handlePickTile = (tile: TileId) => {
    if (isFlower(tile)) {
      if (!flowers.includes(tile)) {
        setFlowers((prev) => sortTiles([...prev, tile]));
      }
      return;
    }

    if (pickTarget === 'replace' && selectedIndex !== null) {
      setConcealedTiles((prev) => {
        const next = [...prev];
        if (next[selectedIndex]) {
          const old = next[selectedIndex];
          next[selectedIndex] = tile;
          if (winningTile === old) setWinningTile(tile);
        }
        return next;
      });
      setUncertainTiles((prev) =>
        prev.filter((u) => !(u.section === 'concealed' && u.index === selectedIndex))
      );
      setSelectedIndex(null);
      return;
    }

    setConcealedTiles((prev) => [...prev, tile]);
  };

  const handleAddMeld = (meld: Meld) => {
    setExposedMelds((prev) => [...prev, meld]);
  };

  const handleLoadDemo = (demo: DemoHandPreset) => {
    setConcealedTiles([...demo.concealed]);
    setExposedMelds([...demo.exposedMelds]);
    setFlowers([...demo.flowers]);
    setWinningTile(demo.winningTile);
    setWinMethod(demo.winMethod);
    setUncertainTiles(demo.uncertainTiles ?? []);
    setVisionWarnings([]);
    setVisionError(null);
    setSelectedIndex(null);
    setPhotoScanned(true);
  };

  const handleImageSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setVisionLoading(true);
    setVisionError(null);
    setVisionWarnings([]);

    try {
      const compressed = await compressImageFile(file);
      setPhotoPreviewUrl(compressed.previewUrl);

      const res = settings.geminiApiKey.trim()
        ? await recognizeTilesWithGemini({
            apiKey: settings.geminiApiKey,
            model: settings.geminiModel,
            baseUrl: settings.geminiProxyUrl,
            imageBase64: compressed.base64,
            mimeType: compressed.mimeType,
            mode,
          })
        : await roomController.requestVisionRelay({
            imageBase64: compressed.base64,
            mimeType: compressed.mimeType,
            mode,
          });

      setConcealedTiles(res.concealed);
      setExposedMelds(res.exposedMelds);
      setFlowers(res.flowers);
      setWinningTile(res.winningTile);
      setUncertainTiles(res.uncertainTiles);
      setVisionWarnings(res.warnings);
      setPhotoScanned(true);
    } catch (err) {
      setVisionError(err instanceof Error ? err.message : '圖片識別失敗，請重試或手動砌牌');
    } finally {
      setVisionLoading(false);
    }
  };

  const filteredChecklistPatterns = useMemo(() => {
    const map = getEffectivePatternMap(activeRules);
    const q = checklistSearch.trim().toLowerCase();
    return [...map.values()].filter(({ def }) => {
      if (!q) return true;
      return (
        def.nameZh.toLowerCase().includes(q) ||
        def.nameEn.toLowerCase().includes(q) ||
        def.descriptionZh.toLowerCase().includes(q)
      );
    });
  }, [activeRules, checklistSearch]);

  const toggleChecklistItem = (id: string, repeatable?: boolean) => {
    setChecklistCounts((prev) => {
      const cur = prev[id] ?? 0;
      if (!repeatable) {
        return { ...prev, [id]: cur > 0 ? 0 : 1 };
      }
      return { ...prev, [id]: cur + 1 };
    });
  };

  const handleRecordCurrent = (bd: ScoreBreakdown, snapshot?: HandInput) => {
    if (!tableContext) return;
    onRecordToTable({
      winMethod,
      baseFan: bd.effectiveFan,
      patternsSummary: bd.matchedPatterns.map((m) => m.nameZh),
      handSnapshot: snapshot,
    });
  };

  const modeDemos = DEMO_HANDS.filter((d) => d.mode === mode);

  return (
    <div className="space-y-3 pb-6">
      {/* Sub-mode switcher */}
      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-muted)]">
        {[
          { id: 'photo' as const, icon: Camera, zh: '影相計番', en: 'Photo' },
          { id: 'builder' as const, icon: Grid2x2, zh: '視覺砌牌', en: 'Tiles' },
          { id: 'quick' as const, icon: Zap, zh: '快計模式', en: 'Quick' },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subMode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubMode(tab.id)}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition ${
                active
                  ? 'bg-[var(--accent-gold)] text-[#0B1F17] shadow'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{lang === 'en' ? tab.en : tab.zh}</span>
            </button>
          );
        })}
      </div>

      {/* PHOTO MODE */}
      {subMode === 'photo' && (
        <div className="space-y-3">
          {/* Capture card */}
          <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  {lang === 'en' ? 'Step 1 · Capture or Upload Hand Photo' : 'Step 1 · 拍攝或上載牌面相片'}
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  {lang === 'en'
                    ? 'Lay concealed tiles flat, separate melds/flowers, and place the winning tile on the right.'
                    : '小貼士：將手牌擺平放齊、副露同花牌分開放旁邊、胡牌張放最右邊，識別更準確。'}
                </p>
              </div>
              {canUseRelay && !settings.geminiApiKey.trim() && (
                <span className="shrink-0 px-2 py-0.5 rounded-full bg-[var(--accent-jade-soft)] text-[var(--accent-jade)] text-[10px] font-bold">
                  {lang === 'en' ? 'Host Relay On' : '使用房主 Key'}
                </span>
              )}
            </div>

            {!hasVisionCapability && (
              <div className="rounded-xl bg-[var(--accent-gold-soft)] border border-[var(--accent-gold)]/30 p-3 flex items-center justify-between gap-2">
                <div className="text-xs text-[var(--text-primary)]">
                  {lang === 'en'
                    ? 'Add your Gemini API Key in Settings (or join a host room with Vision Relay) to scan photos.'
                    : '未設定 Gemini API Key（或加入支援房主共用嘅房間）即可影相；亦可先載入範例試用。'}
                </div>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--accent-gold)] text-[#0B1F17] text-xs font-bold"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>{lang === 'en' ? 'Set Key' : '去設定'}</span>
                </button>
              </div>
            )}

            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleImageSelected}
              className="hidden"
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageSelected}
              className="hidden"
            />

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={visionLoading}
                onClick={() => cameraInputRef.current?.click()}
                className="py-3 px-3 rounded-xl bg-[var(--accent-jade)] text-[#07150F] font-extrabold text-xs flex items-center justify-center gap-1.5 shadow disabled:opacity-50"
              >
                {visionLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Camera className="w-4 h-4" />
                )}
                <span>{lang === 'en' ? 'Take Photo' : '影相識別'}</span>
              </button>
              <button
                type="button"
                disabled={visionLoading}
                onClick={() => galleryInputRef.current?.click()}
                className="py-3 px-3 rounded-xl bg-[var(--bg-card-elevated)] border border-[var(--border-muted)] text-[var(--text-primary)] font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <ImageIcon className="w-4 h-4" />
                <span>{lang === 'en' ? 'Choose Photo' : '相簿揀相'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] text-[var(--text-muted)]">
                {lang === 'en' ? 'Try Demo:' : '試用模擬識別：'}
              </span>
              {modeDemos.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => handleLoadDemo(d)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-felt-deep)] text-[11px] text-[var(--accent-gold)] font-semibold hover:brightness-110"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{lang === 'en' ? d.labelEn : d.labelZh}</span>
                </button>
              ))}
            </div>

            {visionError && (
              <div className="rounded-xl bg-[var(--accent-red-soft)] border border-[var(--accent-red)]/30 p-2.5 text-xs text-[var(--accent-red)]">
                {visionError}
              </div>
            )}

            {visionWarnings.length > 0 && (
              <div className="rounded-xl bg-amber-500/15 border border-amber-400/30 p-2.5 text-xs text-amber-200 space-y-0.5">
                {visionWarnings.map((w, i) => (
                  <div key={i}>• {w}</div>
                ))}
              </div>
            )}
          </div>

          {/* Step 2 & 3 appear once scanned/loaded or user already has tiles */}
          {(photoScanned || concealedTiles.length > 0 || exposedMelds.length > 0) && (
            <>
              <div className="text-xs font-bold text-[var(--accent-gold)] px-1">
                {lang === 'en'
                  ? 'Step 2 · Verify Tiles & Context (Tap any tile to adjust)'
                  : 'Step 2 · 1-Tap 核對牌面與情境'}
              </div>
              <HandEditorBar
                mode={mode}
                concealedTiles={concealedTiles}
                exposedMelds={exposedMelds}
                flowers={flowers}
                winningTile={winningTile}
                selectedIndex={selectedIndex}
                uncertainTiles={uncertainTiles}
                photoPreviewUrl={photoPreviewUrl}
                onSelectIndex={setSelectedIndex}
                onSetWinningTile={setWinningTile}
                onRemoveConcealedAt={(idx) => {
                  setConcealedTiles((prev) => prev.filter((_, i) => i !== idx));
                  setSelectedIndex(null);
                }}
                onRemoveMeldAt={(idx) =>
                  setExposedMelds((prev) => prev.filter((_, i) => i !== idx))
                }
                onRemoveFlowerAt={(idx) =>
                  setFlowers((prev) => prev.filter((_, i) => i !== idx))
                }
                onSortConcealed={() => {
                  setConcealedTiles((prev) => sortTiles(prev));
                  setSelectedIndex(null);
                }}
                onClearAll={() => {
                  setConcealedTiles([]);
                  setExposedMelds([]);
                  setFlowers([]);
                  setWinningTile(null);
                  setUncertainTiles([]);
                  setSelectedIndex(null);
                  setPhotoScanned(false);
                }}
                lang={lang}
              />
              <TileKeyboard
                concealedTiles={concealedTiles}
                exposedMelds={exposedMelds}
                flowers={flowers}
                pickTarget={pickTarget}
                onChangePickTarget={setPickTarget}
                onPickTile={handlePickTile}
                onAddMeld={handleAddMeld}
                hasSelectedConcealed={selectedIndex !== null}
                lang={lang}
              />
              <ContextPills
                mode={mode}
                winMethod={winMethod}
                roundWind={roundWind}
                seatWind={seatWind}
                isDealer={isDealer}
                dealerStreak={dealerStreak}
                contextFlags={contextFlags}
                tableSyncedHint={Boolean(tableContext)}
                onChangeWinMethod={setWinMethod}
                onChangeRoundWind={setRoundWind}
                onChangeSeatWind={setSeatWind}
                onChangeIsDealer={setIsDealer}
                onChangeDealerStreak={setDealerStreak}
                onToggleFlag={(flag) =>
                  setContextFlags((prev) => ({ ...prev, [flag]: !prev[flag] }))
                }
                lang={lang}
              />
              <div className="text-xs font-bold text-[var(--accent-gold)] px-1">
                {lang === 'en' ? 'Step 3 · Score Breakdown & Payout' : 'Step 3 · 番數明細與金額'}
              </div>
              <ScoreBreakdownCard
                breakdown={handBreakdown}
                rules={activeRules}
                winMethod={winMethod}
                dealerBonus={dealerBonusPreview}
                hasActiveSession={Boolean(tableContext)}
                onRecordToTable={() => handleRecordCurrent(handBreakdown, handInput)}
                lang={lang}
              />
            </>
          )}
        </div>
      )}

      {/* VISUAL BUILDER MODE */}
      {subMode === 'builder' && (
        <div className="space-y-3">
          {/* Quick Demo presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-[var(--text-muted)]">
              {lang === 'en' ? 'Demo Hands:' : '範例牌型：'}
            </span>
            {modeDemos.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => handleLoadDemo(d)}
                className="px-2.5 py-1 rounded-full bg-[var(--bg-card)] border border-[var(--border-muted)] text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--accent-gold)]"
              >
                {lang === 'en' ? d.labelEn : d.labelZh}
              </button>
            ))}
          </div>

          <HandEditorBar
            mode={mode}
            concealedTiles={concealedTiles}
            exposedMelds={exposedMelds}
            flowers={flowers}
            winningTile={winningTile}
            selectedIndex={selectedIndex}
            uncertainTiles={uncertainTiles}
            photoPreviewUrl={photoPreviewUrl}
            onSelectIndex={setSelectedIndex}
            onSetWinningTile={setWinningTile}
            onRemoveConcealedAt={(idx) => {
              setConcealedTiles((prev) => prev.filter((_, i) => i !== idx));
              setSelectedIndex(null);
            }}
            onRemoveMeldAt={(idx) =>
              setExposedMelds((prev) => prev.filter((_, i) => i !== idx))
            }
            onRemoveFlowerAt={(idx) =>
              setFlowers((prev) => prev.filter((_, i) => i !== idx))
            }
            onSortConcealed={() => {
              setConcealedTiles((prev) => sortTiles(prev));
              setSelectedIndex(null);
            }}
            onClearAll={() => {
              setConcealedTiles([]);
              setExposedMelds([]);
              setFlowers([]);
              setWinningTile(null);
              setUncertainTiles([]);
              setSelectedIndex(null);
            }}
            lang={lang}
          />

          <TileKeyboard
            concealedTiles={concealedTiles}
            exposedMelds={exposedMelds}
            flowers={flowers}
            pickTarget={pickTarget}
            onChangePickTarget={setPickTarget}
            onPickTile={handlePickTile}
            onAddMeld={handleAddMeld}
            hasSelectedConcealed={selectedIndex !== null}
            lang={lang}
          />

          <ContextPills
            mode={mode}
            winMethod={winMethod}
            roundWind={roundWind}
            seatWind={seatWind}
            isDealer={isDealer}
            dealerStreak={dealerStreak}
            contextFlags={contextFlags}
            tableSyncedHint={Boolean(tableContext)}
            onChangeWinMethod={setWinMethod}
            onChangeRoundWind={setRoundWind}
            onChangeSeatWind={setSeatWind}
            onChangeIsDealer={setIsDealer}
            onChangeDealerStreak={setDealerStreak}
            onToggleFlag={(flag) =>
              setContextFlags((prev) => ({ ...prev, [flag]: !prev[flag] }))
            }
            lang={lang}
          />

          <ScoreBreakdownCard
            breakdown={handBreakdown}
            rules={activeRules}
            winMethod={winMethod}
            dealerBonus={dealerBonusPreview}
            hasActiveSession={Boolean(tableContext)}
            onRecordToTable={() => handleRecordCurrent(handBreakdown, handInput)}
            lang={lang}
          />
        </div>
      )}

      {/* QUICK CHECKLIST / DIRECT FAN MODE */}
      {subMode === 'quick' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-1.5 bg-[var(--bg-card)] p-1 rounded-xl border border-[var(--border-muted)]">
            <button
              type="button"
              onClick={() => setQuickKind('checklist')}
              className={`py-2 rounded-lg text-xs font-bold ${
                quickKind === 'checklist'
                  ? 'bg-[var(--accent-jade)] text-[#07150F]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {lang === 'en' ? 'Pattern Checklist' : '番種勾選 Checklist'}
            </button>
            <button
              type="button"
              onClick={() => setQuickKind('direct')}
              className={`py-2 rounded-lg text-xs font-bold ${
                quickKind === 'direct'
                  ? 'bg-[var(--accent-jade)] text-[#07150F]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {lang === 'en' ? 'Direct Fan Entry' : '直接輸入總番數'}
            </button>
          </div>

          {quickKind === 'checklist' ? (
            <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-muted)] p-3 space-y-2.5">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={checklistSearch}
                    onChange={(e) => setChecklistSearch(e.target.value)}
                    placeholder={lang === 'en' ? 'Search pattern...' : '搜尋番種名稱…'}
                    className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[var(--bg-felt-deep)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-muted)] focus:outline-none focus:border-[var(--accent-gold)]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setChecklistCounts({})}
                  className="px-2.5 py-1.5 rounded-xl bg-[var(--bg-card-elevated)] text-xs text-[var(--text-secondary)]"
                >
                  {lang === 'en' ? 'Reset' : '重設'}
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5 max-h-72 overflow-y-auto pr-1">
                {filteredChecklistPatterns.map(({ def, fan }) => {
                  const count = checklistCounts[def.id] ?? 0;
                  const active = count > 0;
                  return (
                    <div
                      key={def.id}
                      className={`inline-flex items-center rounded-xl border text-xs transition ${
                        active
                          ? 'bg-[var(--accent-gold-soft)] border-[var(--accent-gold)] text-[var(--accent-gold)] font-bold'
                          : 'bg-[var(--bg-card-elevated)] border-transparent text-[var(--text-secondary)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleChecklistItem(def.id, def.repeatable)}
                        className="px-2.5 py-1.5 flex items-center gap-1"
                      >
                        {active && <Check className="w-3 h-3" />}
                        <span>{lang === 'en' ? def.nameEn : def.nameZh}</span>
                        <span className="font-mono-num opacity-80">({fan})</span>
                      </button>
                      {def.repeatable && active && (
                        <div className="flex items-center pr-1.5 gap-1">
                          <span className="font-mono-num text-[11px]">×{count}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setChecklistCounts((prev) => ({
                                ...prev,
                                [def.id]: Math.max(0, (prev[def.id] ?? 0) - 1),
                              }))
                            }
                            className="w-4 h-4 rounded bg-[var(--bg-felt-deep)] flex items-center justify-center"
                          >
                            <Minus className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-muted)] p-4 space-y-3">
              <div className="flex items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={() => setDirectFan((f) => Math.max(0, f - 1))}
                  className="w-12 h-12 rounded-2xl bg-[var(--bg-card-elevated)] flex items-center justify-center text-[var(--text-primary)] active:scale-95"
                >
                  <Minus className="w-5 h-5" />
                </button>
                <div className="text-center min-w-[96px]">
                  <div className="font-mono-num text-4xl font-black text-[var(--accent-gold)]">
                    {directFan}
                  </div>
                  <div className="text-xs text-[var(--text-muted)]">
                    {lang === 'en' ? 'Fan' : '番數'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDirectFan((f) => f + 1)}
                  className="w-12 h-12 rounded-2xl bg-[var(--bg-card-elevated)] flex items-center justify-center text-[var(--text-primary)] active:scale-95"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>
              <div className="flex flex-wrap justify-center gap-1.5">
                {(mode === 'hk'
                  ? [3, 4, 5, 6, 7, 8, 10]
                  : [3, 5, 10, 15, 20, 30, 40, 60, 80]
                ).map((presetFan) => (
                  <button
                    key={presetFan}
                    type="button"
                    onClick={() => setDirectFan(presetFan)}
                    className={`px-3 py-1 rounded-lg font-mono-num text-xs font-bold ${
                      directFan === presetFan
                        ? 'bg-[var(--accent-gold)] text-[#0B1F17]'
                        : 'bg-[var(--bg-felt-deep)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {presetFan}番
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Compact Win Method + Dealer check */}
          <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-muted)] p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="grid grid-cols-2 gap-1 bg-[var(--bg-felt-deep)] p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setWinMethod('zimo')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                  winMethod === 'zimo'
                    ? 'bg-[var(--accent-gold)] text-[#0B1F17]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {lang === 'en' ? 'Self-Draw' : '自摸'}
              </button>
              <button
                type="button"
                onClick={() => setWinMethod('discard')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                  winMethod === 'discard'
                    ? 'bg-[var(--accent-gold)] text-[#0B1F17]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {lang === 'en' ? 'Discard' : '出銃'}
              </button>
            </div>

            {mode === 'tw' && (
              <button
                type="button"
                onClick={() => setIsDealer(!isDealer)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                  isDealer
                    ? 'bg-[var(--accent-gold-soft)] border-[var(--accent-gold)] text-[var(--accent-gold)]'
                    : 'bg-[var(--bg-card-elevated)] border-transparent text-[var(--text-secondary)]'
                }`}
              >
                {isDealer ? `莊家 (+${2 * dealerStreak + 1}番)` : '閒家'}
              </button>
            )}
          </div>

          <ScoreBreakdownCard
            breakdown={effectiveQuickBreakdown}
            rules={activeRules}
            winMethod={winMethod}
            dealerBonus={dealerBonusPreview}
            hasActiveSession={Boolean(tableContext)}
            onRecordToTable={() => handleRecordCurrent(effectiveQuickBreakdown)}
            lang={lang}
          />
        </div>
      )}
    </div>
  );
};
