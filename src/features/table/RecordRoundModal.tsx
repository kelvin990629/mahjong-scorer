import React, { useState } from 'react';
import { Camera, X } from 'lucide-react';
import type {
  HandInput,
  RoundEvent,
  RuleConfig,
  Session,
  Wind,
  WindState,
} from '../../engine/types';
import type { DistributiveOmit } from '../../sync/transport';

interface RecordRoundModalProps {
  session: Session;
  activeRules: RuleConfig;
  windState: WindState;
  actorName: string;
  initialMode?: 'discard' | 'zimo' | 'draw' | 'instant' | 'adjust';
  editingEvent?: RoundEvent | null;
  prefill?: {
    winMethod: 'zimo' | 'discard';
    baseFan: number;
    patternsSummary: string[];
    handSnapshot?: HandInput;
  } | null;
  onClose: () => void;
  onOpenCalculator: () => void;
  onSubmitNew: (event: DistributiveOmit<RoundEvent, 'seq'>) => Promise<void> | void;
  onSubmitEdit: (event: RoundEvent) => Promise<void> | void;
  lang: 'zh' | 'bilingual' | 'en';
}

export const RecordRoundModal: React.FC<RecordRoundModalProps> = ({
  session,
  activeRules,
  windState,
  actorName,
  initialMode = 'discard',
  editingEvent = null,
  prefill = null,
  onClose,
  onOpenCalculator,
  onSubmitNew,
  onSubmitEdit,
  lang,
}) => {
  const players = session.players;
  const dealerId = players[windState.dealerIndex].id;
  const dealerBonus = activeRules.mode === 'tw' ? 2 * windState.dealerStreak + 1 : 0;

  const deriveInitialTab = () => {
    if (editingEvent) {
      if (editingEvent.type === 'HAND_WIN') return editingEvent.winMethod;
      if (editingEvent.type === 'DRAW') return 'draw';
      if (editingEvent.type === 'INSTANT_TRANSFER') return 'instant';
      if (editingEvent.type === 'ADJUST_STATE') return 'adjust';
    }
    if (prefill) return prefill.winMethod;
    return initialMode;
  };

  const [tab, setTab] = useState<'discard' | 'zimo' | 'draw' | 'instant' | 'adjust'>(
    deriveInitialTab
  );

  // HAND_WIN state
  const [winnerIds, setWinnerIds] = useState<string[]>(() => {
    if (editingEvent?.type === 'HAND_WIN') {
      return editingEvent.winners.map((w) => w.winnerId);
    }
    return [players[0].id];
  });
  const [loserId, setLoserId] = useState<string>(() => {
    if (editingEvent?.type === 'HAND_WIN' && editingEvent.loserId) {
      return editingEvent.loserId;
    }
    return players[1].id;
  });
  const [baoPlayerId, setBaoPlayerId] = useState<string>(() =>
    editingEvent?.type === 'HAND_WIN' ? editingEvent.baoPlayerId ?? '' : ''
  );
  const [fanByWinner, setFanByWinner] = useState<Record<string, number>>(() => {
    if (editingEvent?.type === 'HAND_WIN') {
      return Object.fromEntries(editingEvent.winners.map((w) => [w.winnerId, w.baseFan]));
    }
    if (prefill) {
      return { [players[0].id]: prefill.baseFan };
    }
    const def = activeRules.mode === 'hk' ? Math.max(3, activeRules.minFan) : 10;
    return { [players[0].id]: def };
  });
  const [fanIncludesDealer, setFanIncludesDealer] = useState(false);

  // INSTANT_TRANSFER state
  const [instantReason, setInstantReason] = useState<string>(() =>
    editingEvent?.type === 'INSTANT_TRANSFER' ? editingEvent.reason : '暗槓'
  );
  const [instantToId, setInstantToId] = useState<string>(() =>
    editingEvent?.type === 'INSTANT_TRANSFER' ? editingEvent.toId : players[0].id
  );
  const [instantFromIds, setInstantFromIds] = useState<string[]>(() => {
    if (editingEvent?.type === 'INSTANT_TRANSFER') return editingEvent.fromIds;
    return players.slice(1).map((p) => p.id);
  });
  const [instantAmt, setInstantAmt] = useState<number>(() =>
    editingEvent?.type === 'INSTANT_TRANSFER' ? editingEvent.amountPerPayer : 10
  );

  // ADJUST_STATE state
  const [adjRoundWind, setAdjRoundWind] = useState<Wind>(() =>
    editingEvent?.type === 'ADJUST_STATE' ? editingEvent.roundWind : windState.roundWind
  );
  const [adjDealerIdx, setAdjDealerIdx] = useState<0 | 1 | 2 | 3>(() =>
    editingEvent?.type === 'ADJUST_STATE' ? editingEvent.dealerIndex : windState.dealerIndex
  );
  const [adjStreak, setAdjStreak] = useState<number>(() =>
    editingEvent?.type === 'ADJUST_STATE' ? editingEvent.dealerStreak : windState.dealerStreak
  );

  const [submitting, setSubmitting] = useState(false);

  const toggleWinner = (id: string) => {
    if (tab === 'zimo') {
      setWinnerIds([id]);
      setFanByWinner((prev) => ({
        ...prev,
        [id]: prev[id] ?? prefill?.baseFan ?? (activeRules.mode === 'hk' ? 3 : 10),
      }));
      return;
    }
    setWinnerIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      if (prev.length >= 3) return prev;
      const next = [...prev, id];
      if (loserId === id) {
        const alt = players.find((p) => !next.includes(p.id));
        if (alt) setLoserId(alt.id);
      }
      return next;
    });
    setFanByWinner((prev) => ({
      ...prev,
      [id]: prev[id] ?? prefill?.baseFan ?? (activeRules.mode === 'hk' ? 3 : 10),
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const now = Date.now();
    const baseId = editingEvent?.id ?? `ev_${now}_${Math.random().toString(36).slice(2, 7)}`;

    try {
      let draft: DistributiveOmit<RoundEvent, 'seq'>;

      if (tab === 'discard' || tab === 'zimo') {
        const winners = winnerIds.map((wid) => {
          const entered = fanByWinner[wid] ?? (activeRules.mode === 'hk' ? 3 : 10);
          const dealerInvolved =
            wid === dealerId ||
            (tab === 'discard' && loserId === dealerId) ||
            tab === 'zimo';
          const baseFan =
            activeRules.mode === 'tw' && fanIncludesDealer && dealerInvolved && !editingEvent
              ? Math.max(0, entered - dealerBonus)
              : entered;
          return {
            winnerId: wid,
            baseFan,
            patternsSummary:
              prefill?.patternsSummary ??
              (editingEvent?.type === 'HAND_WIN'
                ? editingEvent.winners.find((x) => x.winnerId === wid)?.patternsSummary ?? []
                : []),
            handSnapshot: prefill?.handSnapshot,
          };
        });

        draft = {
          id: baseId,
          sessionId: session.id,
          timestamp: editingEvent?.timestamp ?? now,
          actorName,
          type: 'HAND_WIN',
          winMethod: tab,
          winners,
          loserId: tab === 'discard' ? loserId : undefined,
          baoPlayerId: tab === 'zimo' && baoPlayerId ? baoPlayerId : undefined,
        };
      } else if (tab === 'draw') {
        draft = {
          id: baseId,
          sessionId: session.id,
          timestamp: editingEvent?.timestamp ?? now,
          actorName,
          type: 'DRAW',
        };
      } else if (tab === 'instant') {
        draft = {
          id: baseId,
          sessionId: session.id,
          timestamp: editingEvent?.timestamp ?? now,
          actorName,
          type: 'INSTANT_TRANSFER',
          fromIds: instantFromIds,
          toId: instantToId,
          amountPerPayer: instantAmt,
          reason: instantReason.trim() || '即獎',
        };
      } else {
        draft = {
          id: baseId,
          sessionId: session.id,
          timestamp: editingEvent?.timestamp ?? now,
          actorName,
          type: 'ADJUST_STATE',
          roundWind: adjRoundWind,
          dealerIndex: adjDealerIdx,
          dealerStreak: adjStreak,
        };
      }

      if (editingEvent) {
        await onSubmitEdit({ ...draft, seq: editingEvent.seq } as RoundEvent);
      } else {
        await onSubmitNew(draft);
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center px-0 sm:px-4 pb-0 sm:pb-4 safe-modal-backdrop">
      <div className="w-full max-w-md overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--bg-card)] border border-[var(--border-subtle)] px-5 pt-5 safe-modal-sheet space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-black text-[var(--accent-gold)]">
            {editingEvent
              ? lang === 'en'
                ? `Edit Entry #${editingEvent.seq}`
                : `編輯第 ${editingEvent.seq} 筆紀錄`
              : lang === 'en'
              ? 'Record Table Outcome'
              : '記錄本鋪戰果'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-[var(--bg-card-elevated)] text-[var(--text-secondary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Outcome Tabs (locked if editing incompatible type) */}
        {!editingEvent && (
          <div className="grid grid-cols-5 gap-1 bg-[var(--bg-felt-deep)] p-1 rounded-xl">
            {[
              { id: 'discard' as const, zh: '出銃', en: 'Ron' },
              { id: 'zimo' as const, zh: '自摸', en: 'Zimo' },
              { id: 'draw' as const, zh: '流局', en: 'Draw' },
              { id: 'instant' as const, zh: '即獎', en: 'Bonus' },
              { id: 'adjust' as const, zh: '調莊', en: 'Wind' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  if (item.id === 'zimo' && winnerIds.length > 1) {
                    setWinnerIds([winnerIds[0]]);
                  }
                }}
                className={`py-1.5 rounded-lg text-xs font-bold ${
                  tab === item.id
                    ? 'bg-[var(--accent-gold)] text-[#0B1F17]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {lang === 'en' ? item.en : item.zh}
              </button>
            ))}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          {(tab === 'discard' || tab === 'zimo') && (
            <>
              {!editingEvent && !prefill && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenCalculator();
                  }}
                  className="w-full py-2 px-3 rounded-xl bg-[var(--accent-jade-soft)] border border-[var(--accent-jade)]/30 text-[var(--accent-jade)] text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'en'
                      ? 'Need to count fan? Jump to Photo / Tile Scorer'
                      : '唔識計幾番？跳去影相／砌牌自動計番'}
                  </span>
                </button>
              )}

              {/* Winner(s) */}
              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1.5">
                  {tab === 'discard'
                    ? lang === 'en'
                      ? 'Winner(s) — tap multiple for Double/Triple Ron'
                      : '贏家（可多選作一炮雙響／三響）'
                    : lang === 'en'
                    ? 'Winner'
                    : '自摸贏家'}
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {players.map((p) => {
                    const selected = winnerIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => toggleWinner(p.id)}
                        className={`py-2 px-3 rounded-xl text-xs font-bold border text-left flex items-center justify-between ${
                          selected
                            ? 'bg-[var(--accent-gold-soft)] border-[var(--accent-gold)] text-[var(--accent-gold)]'
                            : 'bg-[var(--bg-felt-deep)] border-transparent text-[var(--text-secondary)]'
                        }`}
                      >
                        <span>{p.name}</span>
                        {p.id === dealerId && (
                          <span className="text-[10px] px-1 rounded bg-[var(--accent-gold)] text-[#0B1F17]">
                            莊
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Loser (Discard) OR Bao (Zimo) */}
              {tab === 'discard' ? (
                <div>
                  <label className="block text-xs text-[var(--text-muted)] mb-1.5">
                    {lang === 'en' ? 'Discarder (Loser)' : '出銃家'}
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {players
                      .filter((p) => !winnerIds.includes(p.id))
                      .map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setLoserId(p.id)}
                          className={`py-2 px-3 rounded-xl text-xs font-bold border text-left ${
                            loserId === p.id
                              ? 'bg-[var(--accent-red-soft)] border-[var(--accent-red)] text-[var(--accent-red)]'
                              : 'bg-[var(--bg-felt-deep)] border-transparent text-[var(--text-secondary)]'
                          }`}
                        >
                          {p.name}
                        </button>
                      ))}
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs text-[var(--text-muted)] mb-1.5">
                    {lang === 'en' ? 'Bao Self-Draw (Optional)' : '包自摸（可選）'}
                  </label>
                  <select
                    value={baoPlayerId}
                    onChange={(e) => setBaoPlayerId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg-felt-deep)] border border-[var(--border-muted)] text-xs text-[var(--text-primary)]"
                  >
                    <option value="">
                      {lang === 'en' ? 'Normal (all 3 pay)' : '正常自摸（三家分付）'}
                    </option>
                    {players
                      .filter((p) => !winnerIds.includes(p.id))
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} {lang === 'en' ? 'pays all 3 shares' : '包牌（獨付三家份額）'}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              {/* Fan per winner */}
              <div className="space-y-2">
                {winnerIds.map((wid) => {
                  const p = players.find((x) => x.id === wid)!;
                  const val = fanByWinner[wid] ?? 0;
                  return (
                    <div
                      key={wid}
                      className="rounded-xl bg-[var(--bg-felt-deep)] p-3 flex items-center justify-between gap-2"
                    >
                      <span className="text-xs font-bold text-[var(--text-primary)]">
                        {p.name} {lang === 'en' ? 'Fan' : '番數'}
                      </span>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={0}
                          value={val}
                          onChange={(e) =>
                            setFanByWinner((prev) => ({
                              ...prev,
                              [wid]: Math.max(0, Number(e.target.value) || 0),
                            }))
                          }
                          className="w-20 px-2.5 py-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-muted)] font-mono-num text-sm font-bold text-center text-[var(--accent-gold)]"
                        />
                        <span className="text-xs text-[var(--text-muted)]">番</span>
                      </div>
                    </div>
                  );
                })}
                {activeRules.mode === 'tw' && !editingEvent && (
                  <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={fanIncludesDealer}
                      onChange={(e) => setFanIncludesDealer(e.target.checked)}
                      className="rounded"
                    />
                    <span>
                      {lang === 'en'
                        ? `Entered fan already includes dealer streak (+${dealerBonus})`
                        : `上述番數已包含莊家連莊番（+${dealerBonus}番，儲存時會自動扣回底番防重複計）`}
                    </span>
                  </label>
                )}
              </div>
            </>
          )}

          {tab === 'draw' && (
            <div className="rounded-xl bg-[var(--bg-felt-deep)] p-4 text-xs text-[var(--text-secondary)] space-y-1">
              <p className="font-bold text-[var(--text-primary)]">
                {lang === 'en' ? 'Draw Hand (流局)' : '確認記錄本鋪流局？'}
              </p>
              <p>
                •{' '}
                {activeRules.drawRotatesDealer
                  ? '流局將會過莊至下一家'
                  : '流局保留原莊家繼續做莊'}
              </p>
              {activeRules.mode === 'tw' && activeRules.laaMode === 'classic' && (
                <p>
                  •{' '}
                  {activeRules.drawBreaksLaa
                    ? '規則已設為「流局斷拉」：現有拉帳將即時結算'
                    : '現有未清拉帳將保留至下鋪繼續'}
                </p>
              )}
            </div>
          )}

          {tab === 'instant' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">
                  {lang === 'en' ? 'Reason' : '項目名稱'}
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {['暗槓', '明槓', '一台花', '圍骰', '詐胡'].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setInstantReason(r)}
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        instantReason === r
                          ? 'bg-[var(--accent-gold)] text-[#0B1F17]'
                          : 'bg-[var(--bg-felt-deep)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={instantReason}
                  onChange={(e) => setInstantReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-felt-deep)] border border-[var(--border-muted)] text-xs"
                />
              </div>

              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">
                  {lang === 'en' ? 'Receiver' : '收錢牌腳'}
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {players.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setInstantToId(p.id);
                        setInstantFromIds(players.filter((x) => x.id !== p.id).map((x) => x.id));
                      }}
                      className={`py-1.5 px-2 rounded-xl text-xs font-bold ${
                        instantToId === p.id
                          ? 'bg-[var(--accent-jade)] text-[#07150F]'
                          : 'bg-[var(--bg-felt-deep)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">
                  {lang === 'en' ? 'Payer(s)' : '付款牌腳'}
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {players
                    .filter((p) => p.id !== instantToId)
                    .map((p) => {
                      const active = instantFromIds.includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() =>
                            setInstantFromIds((prev) =>
                              prev.includes(p.id)
                                ? prev.length > 1
                                  ? prev.filter((x) => x !== p.id)
                                  : prev
                                : [...prev, p.id]
                            )
                          }
                          className={`py-1.5 px-2 rounded-xl text-xs font-bold ${
                            active
                              ? 'bg-[var(--accent-red-soft)] border border-[var(--accent-red)] text-[var(--accent-red)]'
                              : 'bg-[var(--bg-felt-deep)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {p.name}
                        </button>
                      );
                    })}
                </div>
              </div>

              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">
                  {lang === 'en' ? 'Amount per Payer ($)' : '每人金額 ($)'}
                </label>
                <input
                  type="number"
                  min={1}
                  value={instantAmt}
                  onChange={(e) => setInstantAmt(Math.max(1, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-felt-deep)] border border-[var(--border-muted)] font-mono-num text-sm font-bold"
                />
              </div>
            </div>
          )}

          {tab === 'adjust' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">
                  {lang === 'en' ? 'Round Wind' : '圈風'}
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['E', 'S', 'W', 'N'] as const).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setAdjRoundWind(w)}
                      className={`py-2 rounded-xl text-xs font-bold ${
                        adjRoundWind === w
                          ? 'bg-[var(--accent-jade)] text-[#07150F]'
                          : 'bg-[var(--bg-felt-deep)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {w === 'E' ? '東圈' : w === 'S' ? '南圈' : w === 'W' ? '西圈' : '北圈'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">
                  {lang === 'en' ? 'Current Dealer' : '目前莊家'}
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {players.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setAdjDealerIdx(idx as 0 | 1 | 2 | 3)}
                      className={`py-2 rounded-xl text-xs font-bold ${
                        adjDealerIdx === idx
                          ? 'bg-[var(--accent-gold)] text-[#0B1F17]'
                          : 'bg-[var(--bg-felt-deep)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">
                  {lang === 'en' ? 'Dealer Streak' : '連莊次數'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={adjStreak}
                  onChange={(e) => setAdjStreak(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-felt-deep)] border border-[var(--border-muted)] font-mono-num text-sm"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-[var(--accent-gold)] text-[#0B1F17] font-extrabold text-sm shadow disabled:opacity-50"
          >
            {editingEvent
              ? lang === 'en'
                ? 'Save & Recalculate All Rounds'
                : '儲存修改並即時重算'
              : lang === 'en'
              ? 'Save Round'
              : '確認記數'}
          </button>
        </form>
      </div>
    </div>
  );
};
