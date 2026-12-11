import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen, Calculator, Radio, Settings, Users } from 'lucide-react';
import type { RoundEvent, RulePreset, Session } from './engine/types';
import { BUILT_IN_PRESETS, HK_CLASSIC_8_CONFIG, TW_HK_30_80_CONFIG } from './engine/presets';
import { replaySession } from './engine/replay';
import {
  appendRoundEvent,
  db,
  ensureBuiltInPresetsSeeded,
  saveSessionWithEvents,
  updateRoundEvent,
  upsertPlayerProfiles,
} from './db/database';
import { loadSettings, useAppSettings } from './lib/settings';
import { useI18n } from './i18n/useI18n';
import { recognizeTilesWithGemini } from './vision/geminiVision';
import { RoomController, type RoomControllerSnapshot } from './sync/roomController';
import { createTrysteroTransport } from './sync/trysteroTransport';
import type { DistributiveOmit } from './sync/transport';
import {
  CalculatorTab,
  type CalculatorTableContext,
  type RecordedCalculatorPayload,
} from './features/calculator/CalculatorTab';
import { TableTab } from './features/table/TableTab';
import { ReferenceTab } from './features/reference/ReferenceTab';
import { SettingsTab } from './features/settings/SettingsTab';

type MainTab = 'calculator' | 'table' | 'reference' | 'settings';

function parseJoinCodeFromHash(): string | null {
  if (typeof window === 'undefined') return null;
  const m = window.location.hash.match(/^#\/join\/([A-Za-z0-9]{4,8})$/i);
  return m ? m[1].toUpperCase() : null;
}

export default function App() {
  const [settings, updateSettings] = useAppSettings();
  const { t, lang } = useI18n();

  const [activeTab, setActiveTab] = useState<MainTab>('calculator');
  const [calcSubMode, setCalcSubMode] = useState<'photo' | 'builder' | 'quick'>('photo');
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [externalJoinCode, setExternalJoinCode] = useState<string | null>(() =>
    parseJoinCodeFromHash()
  );
  const [roundPrefill, setRoundPrefill] = useState<RecordedCalculatorPayload | null>(null);
  const [toastBanner, setToastBanner] = useState<string | null>(null);

  useEffect(() => {
    void ensureBuiltInPresetsSeeded();
  }, []);

  useEffect(() => {
    const onHash = () => {
      const code = parseJoinCodeFromHash();
      if (code) {
        setExternalJoinCode(code);
        setActiveTab('table');
      }
    };
    if (externalJoinCode) {
      setActiveTab('table');
    }
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [externalJoinCode]);

  const presets = useLiveQuery(
    () => db.rulePresets.toArray(),
    [],
    BUILT_IN_PRESETS as RulePreset[]
  );
  const sessions = useLiveQuery(
    () => db.sessions.orderBy('updatedAt').reverse().toArray(),
    [],
    [] as Session[]
  );
  const allEvents = useLiveQuery(
    () => db.roundEvents.toArray(),
    [],
    [] as RoundEvent[]
  );
  const profiles = useLiveQuery(
    () => db.playerProfiles.toArray(),
    [],
    []
  );

  // Auto-select latest active local session if none selected
  useEffect(() => {
    if (!activeSessionId && sessions.length > 0) {
      const active = sessions.find((s) => s.status === 'active');
      if (active) setActiveSessionId(active.id);
    }
  }, [activeSessionId, sessions]);

  // Singleton P2P RoomController
  const controllerRef = useRef<RoomController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new RoomController(
      () => createTrysteroTransport(loadSettings().p2pRelay),
      {
        onStatePersisted: async (sess, evs) => {
          await saveSessionWithEvents(sess, evs);
          setActiveSessionId(sess.id);
        },
        visionHandler: async (req) => {
          const cur = loadSettings();
          if (!cur.geminiApiKey.trim()) {
            return { reqId: req.reqId, ok: false, error: 'HOST_MISSING_API_KEY' };
          }
          try {
            const result = await recognizeTilesWithGemini({
              apiKey: cur.geminiApiKey,
              model: cur.geminiModel,
              baseUrl: cur.geminiProxyUrl,
              imageBase64: req.imageBase64,
              mimeType: req.mimeType,
              mode: req.mode,
            });
            return { reqId: req.reqId, ok: true, result };
          } catch (err) {
            return {
              reqId: req.reqId,
              ok: false,
              error: err instanceof Error ? err.message : String(err),
            };
          }
        },
      }
    );
  }
  const roomController = controllerRef.current;

  const [roomSnap, setRoomSnap] = useState<RoomControllerSnapshot>(() =>
    roomController.getSnapshot()
  );
  useEffect(() => {
    return roomController.subscribe((snap) => {
      setRoomSnap(snap);
      if (snap.lastToast) {
        setToastBanner(snap.lastToast.text);
      }
    });
  }, [roomController]);

  useEffect(() => {
    if (!toastBanner) return;
    const timer = setTimeout(() => setToastBanner(null), 3200);
    return () => clearTimeout(timer);
  }, [toastBanner]);

  const hkRules = useMemo(() => {
    const p =
      presets.find((x) => x.id === settings.activeHkPresetId) ??
      presets.find((x) => x.mode === 'hk');
    return p?.config ?? HK_CLASSIC_8_CONFIG;
  }, [presets, settings.activeHkPresetId]);

  const twRules = useMemo(() => {
    const p =
      presets.find((x) => x.id === settings.activeTwPresetId) ??
      presets.find((x) => x.mode === 'tw');
    return p?.config ?? TW_HK_30_80_CONFIG;
  }, [presets, settings.activeTwPresetId]);

  // Active session & events (prefer roomSnap when joined as Guest/Host, else Dexie)
  const activeSession = useMemo(() => {
    if (roomSnap.role !== 'none' && roomSnap.session) return roomSnap.session;
    return sessions.find((s) => s.id === activeSessionId) ?? null;
  }, [roomSnap.role, roomSnap.session, sessions, activeSessionId]);

  const activeSessionEvents = useMemo(() => {
    if (roomSnap.role !== 'none' && roomSnap.session) return roomSnap.events;
    if (!activeSession) return [];
    return allEvents
      .filter((e) => e.sessionId === activeSession.id)
      .sort((a, b) => a.seq - b.seq);
  }, [roomSnap.role, roomSnap.session, roomSnap.events, activeSession, allEvents]);

  const replay = useMemo(() => {
    if (!activeSession) return null;
    return replaySession(activeSession, activeSessionEvents);
  }, [activeSession, activeSessionEvents]);

  const activeCalculatorRules = useMemo(() => {
    if (activeSession && replay && activeTab === 'calculator') {
      return replay.activeRules;
    }
    return settings.activeMode === 'hk' ? hkRules : twRules;
  }, [activeSession, replay, activeTab, settings.activeMode, hkRules, twRules]);

  const tableContext: CalculatorTableContext | null = useMemo(() => {
    if (!activeSession || !replay || activeSession.status !== 'active') return null;
    return {
      session: activeSession,
      roundWind: replay.windState.roundWind,
      dealerIndex: replay.windState.dealerIndex,
      dealerStreak: replay.windState.dealerStreak,
      seatWinds: replay.windState.seatWinds,
    };
  }, [activeSession, replay]);

  const handleStartNewSession = useCallback(
    async (sess: Session) => {
      await saveSessionWithEvents(sess, []);
      await upsertPlayerProfiles(sess.players.map((p) => p.name));
      setActiveSessionId(sess.id);
      updateSettings({ activeMode: sess.mode });
    },
    [updateSettings]
  );

  const handleSubmitNewEvent = useCallback(
    async (draft: DistributiveOmit<RoundEvent, 'seq'>) => {
      if (!activeSession) return;
      if (roomSnap.role !== 'none') {
        await roomController.submitMutation({
          clientMutationId: `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          actorName: draft.actorName,
          op: { kind: 'ADD_EVENT', event: draft },
        });
      } else {
        const nextSeq =
          activeSessionEvents.reduce((m, e) => Math.max(m, e.seq), 0) + 1;
        await appendRoundEvent({ ...draft, seq: nextSeq } as RoundEvent);
      }
    },
    [activeSession, activeSessionEvents, roomSnap.role, roomController]
  );

  const handleSubmitEditEvent = useCallback(
    async (ev: RoundEvent) => {
      if (roomSnap.role !== 'none') {
        await roomController.submitMutation({
          clientMutationId: `e_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          actorName: ev.actorName,
          op: { kind: 'EDIT_EVENT', event: ev },
        });
      } else {
        await updateRoundEvent(ev);
      }
    },
    [roomSnap.role, roomController]
  );

  const handleToggleDeleteEvent = useCallback(
    async (eventId: string, deleted: boolean) => {
      if (roomSnap.role !== 'none') {
        await roomController.submitMutation({
          clientMutationId: `d_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          actorName: roomSnap.selfName || '我',
          op: { kind: 'SOFT_DELETE_EVENT', eventId, deleted },
        });
      } else {
        const target = activeSessionEvents.find((e) => e.id === eventId);
        if (target) {
          await updateRoundEvent({ ...target, deleted });
        }
      }
    },
    [activeSessionEvents, roomSnap.role, roomSnap.selfName, roomController]
  );

  const handleEndSession = useCallback(async () => {
    if (!activeSession) return;
    if (roomSnap.role === 'host') {
      await roomController.submitMutation({
        clientMutationId: `end_${Date.now()}`,
        actorName: roomSnap.selfName || '房主',
        op: { kind: 'END_SESSION' },
      });
    } else if (roomSnap.role === 'none') {
      await db.sessions.update(activeSession.id, {
        status: 'ended',
        updatedAt: Date.now(),
      });
    }
  }, [activeSession, roomSnap.role, roomSnap.selfName, roomController]);

  const handleDeleteSession = useCallback(
    async (id: string) => {
      await db.transaction('rw', db.sessions, db.roundEvents, async () => {
        await db.roundEvents.where('sessionId').equals(id).delete();
        await db.sessions.delete(id);
      });
      if (activeSessionId === id) setActiveSessionId(null);
    },
    [activeSessionId]
  );

  return (
    <div className="min-h-screen felt-surface flex flex-col max-w-2xl mx-auto relative">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 backdrop-blur-md bg-[var(--bg-felt)]/90 border-b border-[var(--border-muted)] px-3 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-[var(--bg-card)] p-0.5 rounded-xl border border-[var(--border-muted)] shrink-0">
          <button
            type="button"
            onClick={() => updateSettings({ activeMode: 'hk' })}
            className={`px-2 py-1 rounded-lg text-[11px] font-extrabold whitespace-nowrap transition ${
              settings.activeMode === 'hk'
                ? 'bg-[var(--accent-gold)] text-[#0B1F17]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            {lang === 'en' ? 'HK 13' : '港麻 13張'}
          </button>
          <button
            type="button"
            onClick={() => updateSettings({ activeMode: 'tw' })}
            className={`px-2 py-1 rounded-lg text-[11px] font-extrabold whitespace-nowrap transition ${
              settings.activeMode === 'tw'
                ? 'bg-[var(--accent-gold)] text-[#0B1F17]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            {lang === 'en' ? 'TW 16' : '台麻 16張'}
          </button>
        </div>

        <h1 className="text-sm font-black tracking-wide text-[var(--text-primary)] whitespace-nowrap truncate">
          {lang === 'bilingual' ? '麻雀計番 · MJ' : t('appTitle')}
        </h1>

        <button
          type="button"
          onClick={() => setActiveTab('table')}
          className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 border whitespace-nowrap ${
            roomSnap.role !== 'none'
              ? 'bg-[var(--accent-jade-soft)] border-[var(--accent-jade)]/40 text-[var(--accent-jade)]'
              : 'bg-[var(--bg-card)] border-[var(--border-muted)] text-[var(--text-muted)]'
          }`}
        >
          <Radio className="w-3 h-3" />
          <span>{roomSnap.roomCode ? roomSnap.roomCode : 'P2P'}</span>
        </button>
      </header>

      {/* P2P Live Activity Toast */}
      {toastBanner && (
        <div className="mx-3 mt-2 rounded-xl bg-[var(--accent-gold)] text-[#0B1F17] px-3 py-2 text-xs font-extrabold shadow-lg animate-bounce">
          🔔 {toastBanner}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 px-3 pt-3 pb-24">
        {activeTab === 'calculator' && (
          <CalculatorTab
            activeRules={activeCalculatorRules}
            tableContext={tableContext}
            roomController={roomController}
            initialSubMode={calcSubMode}
            onOpenSettings={() => setActiveTab('settings')}
            onRecordToTable={(payload) => {
              setRoundPrefill(payload);
              setActiveTab('table');
            }}
          />
        )}

        {activeTab === 'table' && (
          <TableTab
            activeSession={activeSession}
            events={activeSessionEvents}
            replay={replay}
            presets={presets}
            profiles={profiles}
            defaultMode={settings.activeMode}
            defaultHkPresetId={settings.activeHkPresetId}
            defaultTwPresetId={settings.activeTwPresetId}
            defaultActorName={settings.defaultActorName}
            roomController={roomController}
            roomSnap={roomSnap}
            externalJoinCode={externalJoinCode}
            onClearExternalJoinCode={() => {
              setExternalJoinCode(null);
              if (typeof window !== 'undefined' && window.location.hash.startsWith('#/join/')) {
                window.history.replaceState(null, '', window.location.pathname);
              }
            }}
            externalRoundPrefill={roundPrefill}
            onClearRoundPrefill={() => setRoundPrefill(null)}
            onStartNewSession={handleStartNewSession}
            onSubmitNewEvent={handleSubmitNewEvent}
            onSubmitEditEvent={handleSubmitEditEvent}
            onToggleDeleteEvent={handleToggleDeleteEvent}
            onEndSession={handleEndSession}
            onOpenPhotoCalculator={() => {
              if (activeSession) updateSettings({ activeMode: activeSession.mode });
              setCalcSubMode('photo');
              setActiveTab('calculator');
            }}
          />
        )}

        {activeTab === 'reference' && (
          <ReferenceTab
            activeMode={settings.activeMode}
            hkRules={hkRules}
            twRules={twRules}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsTab
            presets={presets}
            sessions={sessions}
            allEvents={allEvents}
            profiles={profiles}
            onOpenSession={(id) => {
              setActiveSessionId(id);
              setActiveTab('table');
            }}
            onDeleteSession={handleDeleteSession}
          />
        )}
      </main>

      {/* Bottom 4-Tab Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 max-w-2xl mx-auto backdrop-blur-lg bg-[var(--bg-felt-deep)]/95 border-t border-[var(--border-muted)] pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-4 h-16">
          {[
            {
              id: 'calculator' as const,
              icon: Calculator,
              label: lang === 'bilingual' ? '計番 Scorer' : t('tabCalculator'),
            },
            {
              id: 'table' as const,
              icon: Users,
              label: lang === 'bilingual' ? '牌桌 Table' : t('tabTable'),
            },
            {
              id: 'reference' as const,
              icon: BookOpen,
              label: lang === 'bilingual' ? '參考 Guide' : t('tabReference'),
            },
            {
              id: 'settings' as const,
              icon: Settings,
              label: lang === 'bilingual' ? '設定 Setup' : t('tabSettings'),
            },
          ].map((nav) => {
            const Icon = nav.icon;
            const active = activeTab === nav.id;
            return (
              <button
                key={nav.id}
                type="button"
                onClick={() => setActiveTab(nav.id)}
                className={`flex flex-col items-center justify-center gap-1 text-[10px] sm:text-[11px] font-bold whitespace-nowrap transition ${
                  active
                    ? 'text-[var(--accent-gold)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'scale-110' : ''}`} />
                <span>{nav.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
