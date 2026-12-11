import React, { useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Edit3,
  Flag,
  Plus,
  QrCode,
  RotateCcw,
  Scissors,
  ShieldAlert,
  Trash2,
  Zap,
} from 'lucide-react';
import type {
  PlayerProfile,
  ReplayResult,
  RoundEvent,
  RulePreset,
  RulesetMode,
  Session,
  Wind,
} from '../../engine/types';
import type { DistributiveOmit } from '../../sync/transport';
import type { RoomController, RoomControllerSnapshot } from '../../sync/roomController';
import { useI18n } from '../../i18n/useI18n';
import { NewSessionModal } from './NewSessionModal';
import { RecordRoundModal } from './RecordRoundModal';
import { RoomModal } from './RoomModal';
import { SettlementModal } from './SettlementModal';

interface TableTabProps {
  activeSession: Session | null;
  events: RoundEvent[];
  replay: ReplayResult | null;
  presets: RulePreset[];
  profiles: PlayerProfile[];
  defaultMode: RulesetMode;
  defaultHkPresetId: string;
  defaultTwPresetId: string;
  defaultActorName: string;
  roomController: RoomController;
  roomSnap: RoomControllerSnapshot;
  externalJoinCode: string | null;
  onClearExternalJoinCode: () => void;
  externalRoundPrefill: {
    winMethod: 'zimo' | 'discard';
    baseFan: number;
    patternsSummary: string[];
  } | null;
  onClearRoundPrefill: () => void;
  onStartNewSession: (session: Session) => Promise<void>;
  onSubmitNewEvent: (event: DistributiveOmit<RoundEvent, 'seq'>) => Promise<void>;
  onSubmitEditEvent: (event: RoundEvent) => Promise<void>;
  onToggleDeleteEvent: (eventId: string, deleted: boolean) => Promise<void>;
  onEndSession: () => Promise<void>;
  onOpenPhotoCalculator: () => void;
}

const WIND_ZH: Record<Wind, string> = { E: '東', S: '南', W: '西', N: '北' };
const FLOWER_PAIR_ZH: Record<Wind, string> = {
  E: '1春梅',
  S: '2夏蘭',
  W: '3秋菊',
  N: '4冬竹',
};

export const TableTab: React.FC<TableTabProps> = ({
  activeSession,
  events,
  replay,
  presets,
  profiles,
  defaultMode,
  defaultHkPresetId,
  defaultTwPresetId,
  defaultActorName,
  roomController,
  roomSnap,
  externalJoinCode,
  onClearExternalJoinCode,
  externalRoundPrefill,
  onClearRoundPrefill,
  onStartNewSession,
  onSubmitNewEvent,
  onSubmitEditEvent,
  onToggleDeleteEvent,
  onEndSession,
  onOpenPhotoCalculator,
}) => {
  const { lang } = useI18n();
  const [showNewSession, setShowNewSession] = useState(false);
  const [recordMode, setRecordMode] = useState<'discard' | 'zimo' | 'draw' | 'instant' | 'adjust' | null>(null);
  const [editingEvent, setEditingEvent] = useState<RoundEvent | null>(null);
  const [showRoomModal, setShowRoomModal] = useState(false);
  const [showSettlement, setShowSettlement] = useState(false);

  const actorName =
    roomSnap.selfName || defaultActorName || activeSession?.players[0]?.name || '我';

  const isRoomOpen = showRoomModal || Boolean(externalJoinCode);
  const isRecordOpen =
    recordMode !== null || editingEvent !== null || externalRoundPrefill !== null;

  const canMutateRounds =
    roomSnap.role === 'none' ||
    roomSnap.role === 'host' ||
    (roomSnap.role === 'guest' && roomSnap.status === 'connected');

  const canEndSession =
    roomSnap.role === 'none' || roomSnap.role === 'host';

  const handleCutLaa = async (loserId: string | 'all', winnerId?: string) => {
    if (!activeSession || !canMutateRounds) return;
    await onSubmitNewEvent({
      id: `cut_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      sessionId: activeSession.id,
      timestamp: Date.now(),
      actorName,
      type: 'CUT_LAA',
      loserId,
      winnerId,
    });
  };

  if (!activeSession || !replay) {
    return (
      <div className="space-y-4 pb-8">
        <div className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 text-center space-y-4 shadow-lg">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--accent-gold-soft)] flex items-center justify-center text-2xl">
            🀄
          </div>
          <div>
            <h2 className="text-lg font-black text-[var(--accent-gold)]">
              {lang === 'en' ? 'Ready to Start a Mahjong Table?' : '準備好開枱記分未？'}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-1.5 max-w-xs mx-auto">
              {lang === 'en'
                ? 'Tracks winds, streaks, 拉/踢半 chains, undo/edit replay, and 4-phone P2P co-editing.'
                : '自動追風圈連莊、計實港式台牌拉／踢半／斬纜，隨時 Undo／改舊鋪重算，更可出 QR Code 邀請 3 位牌腳一齊記分影相！'}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setShowNewSession(true)}
              className="py-3 px-4 rounded-xl bg-[var(--accent-gold)] text-[#0B1F17] font-extrabold text-sm flex items-center justify-center gap-1.5 shadow"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === 'en' ? 'Start New Table' : '開新牌局'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowRoomModal(true)}
              className="py-3 px-4 rounded-xl bg-[var(--bg-card-elevated)] border border-[var(--border-muted)] text-[var(--text-primary)] font-bold text-sm flex items-center justify-center gap-1.5"
            >
              <QrCode className="w-4 h-4 text-[var(--accent-jade)]" />
              <span>{lang === 'en' ? 'Join Friend’s Room' : '輸入房號加入牌局'}</span>
            </button>
          </div>
        </div>

        {showNewSession && (
          <NewSessionModal
            presets={presets}
            profiles={profiles}
            defaultMode={defaultMode}
            defaultHkPresetId={defaultHkPresetId}
            defaultTwPresetId={defaultTwPresetId}
            onClose={() => setShowNewSession(false)}
            onCreateSession={async (sess) => {
              await onStartNewSession(sess);
              setShowNewSession(false);
            }}
            lang={lang}
          />
        )}

        {isRoomOpen && (
          <RoomModal
            roomController={roomController}
            roomSnap={roomSnap}
            activeSession={null}
            events={[]}
            initialJoinCode={externalJoinCode ?? ''}
            defaultPlayerName={defaultActorName}
            onClose={() => {
              setShowRoomModal(false);
              onClearExternalJoinCode();
            }}
            lang={lang}
          />
        )}
      </div>
    );
  }

  const dealerPlayer = activeSession.players[replay.windState.dealerIndex];
  const playerMap = new Map(activeSession.players.map((p) => [p.id, p]));
  const activeEventsDesc = [...events].sort((a, b) => b.seq - a.seq);

  return (
    <div className="space-y-3 pb-8">
      {/* Guest Host-Disconnect Banner */}
      {roomSnap.role === 'guest' && roomSnap.status === 'waiting_host' && (
        <div className="rounded-2xl bg-amber-500/15 border border-amber-400/40 p-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{lang === 'en' ? 'Waiting for host to reconnect…' : '等待房主重連中…'}</span>
          </div>
          <button
            type="button"
            onClick={() => void roomController.takeoverAsNewHost()}
            className="shrink-0 px-2.5 py-1.5 rounded-lg bg-amber-400 text-[#0B1F17] text-[11px] font-extrabold"
          >
            {lang === 'en' ? 'Take Over' : '接管成房主'}
          </button>
        </div>
      )}

      {/* Top Wind & Session Header */}
      <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
              <span>{activeSession.title}</span>
              <span>·</span>
              <span>{activeSession.mode === 'hk' ? '港麻 13張' : '港式台麻 16張'}</span>
            </div>
            <div className="text-base font-black text-[var(--text-primary)] mt-0.5 flex items-center gap-2 flex-wrap">
              <span className="text-[var(--accent-gold)]">
                {WIND_ZH[replay.windState.roundWind]}圈 · 第 {replay.windState.handNumber} 局
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]">
                莊家：{dealerPlayer.name}
                {replay.windState.dealerStreak > 0 ? ` 連${replay.windState.dealerStreak}` : ''}
              </span>
              {replay.windState.completedRoundSets > 0 && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--accent-jade-soft)] text-[var(--accent-jade)]">
                  已完成 {replay.windState.completedRoundSets} 雀
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowRoomModal(true)}
            className={`shrink-0 px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border ${
              roomSnap.role !== 'none'
                ? 'bg-[var(--accent-jade-soft)] border-[var(--accent-jade)]/40 text-[var(--accent-jade)]'
                : 'bg-[var(--bg-card-elevated)] border-[var(--border-muted)] text-[var(--text-secondary)]'
            }`}
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>
              {roomSnap.roomCode
                ? `${roomSnap.roomCode} (${roomSnap.peers.length})`
                : lang === 'en'
                ? 'Co-Edit'
                : '多人連線'}
            </span>
          </button>
        </div>

        {/* 4-Player Grid */}
        <div className="grid grid-cols-2 gap-2">
          {activeSession.players.map((p, idx) => {
            const isDealer = idx === replay.windState.dealerIndex;
            const seatW = replay.windState.seatWinds[p.id] ?? 'E';
            const settled = replay.balances[p.id] ?? 0;
            const netWithLaa = replay.netWithLaaBalances[p.id] ?? settled;
            const hasLaaDiff = netWithLaa !== settled;

            return (
              <div
                key={p.id}
                className={`rounded-xl p-2.5 border transition ${
                  isDealer
                    ? 'bg-[var(--accent-gold-soft)]/70 border-[var(--accent-gold)]/50'
                    : 'bg-[var(--bg-felt-deep)] border-[var(--border-muted)]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 truncate">
                    <span className="w-5 h-5 rounded-md bg-[var(--bg-card)] text-[11px] font-black text-[var(--accent-gold)] flex items-center justify-center shrink-0">
                      {WIND_ZH[seatW]}
                    </span>
                    <span className="text-xs font-extrabold text-[var(--text-primary)] truncate">
                      {p.name}
                    </span>
                  </div>
                  {isDealer && (
                    <span className="px-1.5 py-0.5 rounded bg-[var(--accent-gold)] text-[#0B1F17] text-[10px] font-black shrink-0">
                      莊{replay.windState.dealerStreak > 0 ? `×${replay.windState.dealerStreak}` : ''}
                    </span>
                  )}
                </div>

                <div className="flex items-baseline justify-between mt-1.5">
                  <span className="text-[10px] text-[var(--text-muted)]">
                    正花 {FLOWER_PAIR_ZH[seatW]}
                  </span>
                  <div className="text-right">
                    <div
                      className={`font-mono-num text-base font-black leading-tight ${
                        settled > 0
                          ? 'text-[var(--accent-jade)]'
                          : settled < 0
                          ? 'text-[var(--accent-red)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {settled > 0 ? `+$${settled}` : settled < 0 ? `-$${Math.abs(settled)}` : '$0'}
                    </div>
                    {hasLaaDiff && (
                      <div className="text-[10px] font-mono-num text-[var(--text-muted)]">
                        連拉 {netWithLaa >= 0 ? `+$${netWithLaa}` : `-$${Math.abs(netWithLaa)}`}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Active 拉帳 Panel (HK-TW classic mode) */}
      {replay.pendingLaa.length > 0 && (
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--accent-gold)]/40 p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-[var(--accent-gold)]">
              🔥 進行中拉帳（{replay.pendingLaa.length} 條）
            </span>
            <button
              type="button"
              disabled={!canMutateRounds}
              onClick={() => handleCutLaa('all')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-card-elevated)] text-[11px] font-bold text-[var(--text-primary)] hover:text-[var(--accent-gold)] disabled:opacity-40"
            >
              <Scissors className="w-3 h-3" />
              <span>一鍵全清斬纜</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {replay.pendingLaa.map((ch) => {
              const lName = playerMap.get(ch.loserId)?.name ?? ch.loserId;
              const wName = playerMap.get(ch.winnerId)?.name ?? ch.winnerId;
              const canCutHighlight =
                replay.activeRules.autoCutThreshold !== null &&
                ch.count >= replay.activeRules.autoCutThreshold;

              return (
                <button
                  key={`${ch.loserId}->${ch.winnerId}`}
                  type="button"
                  disabled={!canMutateRounds}
                  onClick={() => handleCutLaa(ch.loserId, ch.winnerId)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition disabled:opacity-40 ${
                    canCutHighlight
                      ? 'bg-[var(--accent-gold)] border-[var(--accent-gold)] text-[#0B1F17] shadow animate-pulse'
                      : 'bg-[var(--bg-felt-deep)] border-[var(--border-muted)] text-[var(--text-primary)]'
                  }`}
                >
                  <span>
                    {lName} 欠 {wName}
                  </span>
                  <span className="font-mono-num">${ch.amount}</span>
                  <span className="px-1 rounded bg-black/20 text-[10px]">拉{ch.count}</span>
                  {canCutHighlight && <span className="text-[10px] underline">可斬纜</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Primary Action Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <button
          type="button"
          onClick={onOpenPhotoCalculator}
          className="py-2.5 px-3 rounded-xl bg-[var(--accent-jade)] text-[#07150F] font-extrabold text-xs flex items-center justify-center gap-1.5 shadow"
        >
          <Camera className="w-4 h-4" />
          <span>影相計番入帳</span>
        </button>
        <button
          type="button"
          disabled={!canMutateRounds}
          onClick={() => setRecordMode('discard')}
          className="py-2.5 px-3 rounded-xl bg-[var(--accent-gold)] text-[#0B1F17] font-extrabold text-xs flex items-center justify-center gap-1.5 shadow disabled:opacity-40"
        >
          <Plus className="w-4 h-4" />
          <span>記錄本鋪</span>
        </button>
        <button
          type="button"
          disabled={!canMutateRounds}
          onClick={() => setRecordMode('instant')}
          className="py-2.5 px-3 rounded-xl bg-[var(--bg-card)] border border-[var(--border-muted)] text-[var(--text-primary)] font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-40"
        >
          <Zap className="w-4 h-4 text-[var(--accent-gold)]" />
          <span>即獎／槓錢</span>
        </button>
        <button
          type="button"
          onClick={() => setShowSettlement(true)}
          className="py-2.5 px-3 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--accent-gold)] font-bold text-xs flex items-center justify-center gap-1.5"
        >
          <Flag className="w-4 h-4" />
          <span>結算找數</span>
        </button>
      </div>

      {/* Round Timeline */}
      <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-muted)] p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[var(--text-secondary)]">
            歷局紀錄（{events.filter((e) => !e.deleted).length} 筆）
          </span>
          {activeSession.status === 'ended' && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--accent-jade)]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              已結束封存
            </span>
          )}
        </div>

        {activeEventsDesc.length === 0 ? (
          <div className="py-6 text-center text-xs text-[var(--text-muted)]">
            暫時未有記數紀錄，按「記錄本鋪」或「影相計番入帳」開始第一局！
          </div>
        ) : (
          <div className="space-y-2">
            {activeEventsDesc.map((ev) => {
              const snap = replay.roundSnapshots[ev.id];
              const isDeleted = Boolean(ev.deleted);

              return (
                <div
                  key={ev.id}
                  className={`rounded-xl p-2.5 border text-xs transition ${
                    isDeleted
                      ? 'bg-[var(--bg-felt-deep)]/40 border-dashed border-[var(--border-muted)] opacity-55'
                      : 'bg-[var(--bg-felt-deep)] border-[var(--border-muted)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono-num text-[11px] font-bold text-[var(--accent-gold)]">
                          #{ev.seq}
                        </span>
                        {snap && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-card)] text-[var(--text-muted)]">
                            {WIND_ZH[snap.roundWindBefore]}圈
                          </span>
                        )}
                        {roomSnap.role !== 'none' && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--accent-jade-soft)] text-[var(--accent-jade)]">
                            {ev.actorName}
                          </span>
                        )}
                        <span className={`font-bold ${isDeleted ? 'line-through' : 'text-[var(--text-primary)]'}`}>
                          {snap
                            ? lang === 'en'
                              ? snap.summaryEn
                              : snap.summaryZh
                            : isDeleted
                            ? '已撤銷紀錄'
                            : ev.type}
                        </span>
                      </div>

                      {snap?.laaSummaryZh && (
                        <div className="text-[11px] text-[var(--accent-gold)]">
                          ↳ {snap.laaSummaryZh}
                        </div>
                      )}

                      {snap && (
                        <div className="flex flex-wrap gap-2 pt-0.5">
                          {activeSession.players.map((p) => {
                            const d = snap.balanceDeltas[p.id] ?? 0;
                            if (d === 0) return null;
                            return (
                              <span
                                key={p.id}
                                className={`font-mono-num text-[11px] font-bold ${
                                  d > 0 ? 'text-[var(--accent-jade)]' : 'text-[var(--accent-red)]'
                                }`}
                              >
                                {p.name} {d > 0 ? `+$${d}` : `-$${Math.abs(d)}`}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {!isDeleted &&
                        ev.type !== 'CUT_LAA' &&
                        ev.type !== 'UPDATE_SESSION_RULES' && (
                          <button
                            type="button"
                            disabled={!canMutateRounds}
                            onClick={() => setEditingEvent(ev)}
                            aria-label="編輯"
                            className="p-1.5 rounded-lg bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--accent-gold)] disabled:opacity-40"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      {ev.type !== 'UPDATE_SESSION_RULES' && (
                        <button
                          type="button"
                          disabled={!canMutateRounds}
                          onClick={() => void onToggleDeleteEvent(ev.id, !isDeleted)}
                          aria-label={isDeleted ? '恢復' : '撤銷'}
                          className="p-1.5 rounded-lg bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--accent-red)] disabled:opacity-40"
                        >
                          {isDeleted ? (
                            <RotateCcw className="w-3.5 h-3.5 text-[var(--accent-jade)]" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modals */}
      {showNewSession && (
        <NewSessionModal
          presets={presets}
          profiles={profiles}
          defaultMode={defaultMode}
          defaultHkPresetId={defaultHkPresetId}
          defaultTwPresetId={defaultTwPresetId}
          onClose={() => setShowNewSession(false)}
          onCreateSession={async (sess) => {
            await onStartNewSession(sess);
            setShowNewSession(false);
          }}
          lang={lang}
        />
      )}

      {isRecordOpen && (
        <RecordRoundModal
          session={activeSession}
          activeRules={replay.activeRules}
          windState={replay.windState}
          actorName={actorName}
          initialMode={recordMode ?? 'discard'}
          editingEvent={editingEvent}
          prefill={externalRoundPrefill}
          onClose={() => {
            setRecordMode(null);
            setEditingEvent(null);
            onClearRoundPrefill();
          }}
          onOpenCalculator={onOpenPhotoCalculator}
          onSubmitNew={onSubmitNewEvent}
          onSubmitEdit={onSubmitEditEvent}
          lang={lang}
        />
      )}

      {isRoomOpen && (
        <RoomModal
          roomController={roomController}
          roomSnap={roomSnap}
          activeSession={activeSession}
          events={events}
          initialJoinCode={externalJoinCode ?? ''}
          defaultPlayerName={actorName}
          onClose={() => {
            setShowRoomModal(false);
            onClearExternalJoinCode();
          }}
          lang={lang}
        />
      )}

      {showSettlement && (
        <SettlementModal
          session={activeSession}
          replay={replay}
          canEndSession={canEndSession}
          onEndSession={onEndSession}
          onClose={() => setShowSettlement(false)}
          lang={lang}
        />
      )}
    </div>
  );
};
