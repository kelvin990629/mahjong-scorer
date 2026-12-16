import React, { useState } from 'react';
import { ArrowRight, Check, Copy, Flag, X } from 'lucide-react';
import type { ReplayResult, Session } from '../../engine/types';
import { computeSettlement, formatWhatsAppSettlement } from '../../engine/replay';

interface SettlementModalProps {
  session: Session;
  replay: ReplayResult;
  canEndSession: boolean;
  onEndSession: () => Promise<void> | void;
  onClose: () => void;
  lang: 'zh' | 'bilingual' | 'en';
}

export const SettlementModal: React.FC<SettlementModalProps> = ({
  session,
  replay,
  canEndSession,
  onEndSession,
  onClose,
  lang,
}) => {
  const [copied, setCopied] = useState(false);
  const { finalBalances, transfers } = computeSettlement(
    replay.balances,
    replay.pendingLaa,
    session.players
  );

  const summaryText = formatWhatsAppSettlement(session, replay, lang);

  const handleCopy = async () => {
    await navigator.clipboard?.writeText(summaryText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center px-0 sm:px-4 pb-0 sm:pb-4 safe-modal-backdrop">
      <div className="w-full max-w-md overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--bg-card)] border border-[var(--border-subtle)] px-5 pt-5 safe-modal-sheet space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-black text-[var(--accent-gold)]">
            {lang === 'en' ? 'Final Settlement' : '牌局結算與最少轉賬'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-[var(--bg-card-elevated)] text-[var(--text-secondary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Net balances */}
        <div className="rounded-2xl bg-[var(--bg-felt-deep)] p-3 space-y-2">
          <div className="text-xs font-bold text-[var(--text-muted)]">
            {replay.pendingLaa.length > 0
              ? lang === 'en'
                ? 'Net Totals (pending Laa auto-folded)'
                : '最終淨額（已自動結算所有未清拉帳）'
              : lang === 'en'
              ? 'Final Net Balances'
              : '四家最終淨額'}
          </div>
          {session.players.map((p) => {
            const val = finalBalances[p.id] ?? 0;
            return (
              <div key={p.id} className="flex items-center justify-between text-sm">
                <span className="font-bold text-[var(--text-primary)]">{p.name}</span>
                <span
                  className={`font-mono-num font-black ${
                    val > 0
                      ? 'text-[var(--accent-jade)]'
                      : val < 0
                      ? 'text-[var(--accent-red)]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {val > 0 ? `+$${val}` : val < 0 ? `-$${Math.abs(val)}` : '$0'}
                </span>
              </div>
            );
          })}
        </div>

        {/* Minimal transfers */}
        <div className="rounded-2xl bg-[var(--bg-card-elevated)] p-3 space-y-2">
          <div className="text-xs font-bold text-[var(--accent-gold)]">
            {lang === 'en' ? 'Recommended Transfers' : '最少轉賬指引'}
          </div>
          {transfers.length === 0 ? (
            <div className="text-xs text-[var(--text-muted)]">
              {lang === 'en' ? 'Everyone is even ($0).' : '全部牌腳剛好打和！'}
            </div>
          ) : (
            <div className="space-y-1.5">
              {transfers.map((tr, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between bg-[var(--bg-felt-deep)] px-3 py-2 rounded-xl text-xs font-bold"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-[var(--accent-red)]">{tr.fromName}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                    <span className="text-[var(--accent-jade)]">{tr.toName}</span>
                  </div>
                  <span className="font-mono-num text-sm text-[var(--accent-gold)]">
                    ${tr.amount}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="w-full py-3 rounded-xl bg-[var(--accent-jade)] text-[#07150F] font-extrabold text-sm flex items-center justify-center gap-2 shadow"
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          <span>
            {copied
              ? lang === 'en'
                ? 'Copied WhatsApp Summary!'
                : '已複製戰報到剪貼簿！'
              : lang === 'en'
              ? 'Copy WhatsApp Summary'
              : '複製 WhatsApp 戰報'}
          </span>
        </button>

        {canEndSession && session.status === 'active' && (
          <button
            type="button"
            onClick={async () => {
              await onEndSession();
              onClose();
            }}
            className="w-full py-2.5 rounded-xl bg-[var(--accent-red-soft)] text-[var(--accent-red)] font-bold text-xs flex items-center justify-center gap-1.5"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>{lang === 'en' ? 'End & Archive Session' : '結束並封存此牌局'}</span>
          </button>
        )}
      </div>
    </div>
  );
};
