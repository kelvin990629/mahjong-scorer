import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, LogOut, Radio, ShieldAlert, Users, X } from 'lucide-react';
import type { RoundEvent, Session } from '../../engine/types';
import type { RoomController, RoomControllerSnapshot } from '../../sync/roomController';

interface RoomModalProps {
  roomController: RoomController;
  roomSnap: RoomControllerSnapshot;
  activeSession: Session | null;
  events: RoundEvent[];
  initialJoinCode?: string;
  defaultPlayerName: string;
  onClose: () => void;
  lang: 'zh' | 'bilingual' | 'en';
}

export const RoomModal: React.FC<RoomModalProps> = ({
  roomController,
  roomSnap,
  activeSession,
  events,
  initialJoinCode = '',
  defaultPlayerName,
  onClose,
  lang,
}) => {
  const [joinCode, setJoinCode] = useState(initialJoinCode.toUpperCase());
  const [myName, setMyName] = useState(
    defaultPlayerName || activeSession?.players[0]?.name || '牌腳'
  );
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const shareUrl =
    roomSnap.roomCode && typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}#/join/${roomSnap.roomCode}`
      : '';

  useEffect(() => {
    if (!shareUrl) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(shareUrl, {
      width: 220,
      margin: 2,
      color: { dark: '#0B1F17', light: '#FCF7EA' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [shareUrl]);

  const handleCreateRoom = async () => {
    if (!activeSession) return;
    setBusy(true);
    setError(null);
    try {
      await roomController.createHostRoom(
        activeSession,
        events,
        myName.trim() || activeSession.players[0].name,
        { allowVisionRelay: true }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '開房失敗');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (joinCode.trim().length < 4) return;
    setBusy(true);
    setError(null);
    try {
      await roomController.joinGuestRoom(joinCode.trim().toUpperCase(), myName.trim() || '牌腳');
    } catch (err) {
      setError(err instanceof Error ? err.message : '加入房間失敗');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    await navigator.clipboard?.writeText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center px-0 sm:px-4 pb-0 sm:pb-4 safe-modal-backdrop">
      <div className="w-full max-w-md overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--bg-card)] border border-[var(--border-subtle)] px-5 pt-5 safe-modal-sheet space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-[var(--accent-jade)]" />
            <h3 className="text-base font-black text-[var(--accent-gold)]">
              {lang === 'en' ? '4-Player P2P Co-Edit Room' : '4 人即時共編房間 (P2P)'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-[var(--bg-card-elevated)] text-[var(--text-secondary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {roomSnap.role === 'none' ? (
          <div className="space-y-4">
            {/* Your display name */}
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                {lang === 'en' ? 'Your Name' : '你嘅稱呼（顯示於操作提示）'}
              </label>
              <input
                type="text"
                value={myName}
                onChange={(e) => setMyName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-felt-deep)] border border-[var(--border-muted)] text-sm"
              />
              {activeSession && (
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {activeSession.players.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setMyName(p.name)}
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        myName === p.name
                          ? 'bg-[var(--accent-gold)] text-[#0B1F17]'
                          : 'bg-[var(--bg-card-elevated)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {activeSession && (
              <div className="rounded-2xl bg-[var(--bg-felt-deep)] p-3.5 space-y-2 border border-[var(--border-muted)]">
                <div className="text-xs font-bold text-[var(--text-primary)]">
                  {lang === 'en'
                    ? 'Host This Active Table'
                    : `將「${activeSession.title}」設為共編房間`}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {lang === 'en'
                    ? 'Generates a 6-char room code & QR code so 3 friends can view, edit, and use your Vision API key.'
                    : '產生 6 位房號同 QR Code，另外 3 位牌腳免裝 App 免 Key 掃碼即刻一齊記數同影相計番！'}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCreateRoom}
                  className="w-full py-2.5 rounded-xl bg-[var(--accent-jade)] text-[#07150F] font-extrabold text-xs disabled:opacity-50"
                >
                  {lang === 'en' ? 'Create P2P Room & QR' : '建立房間並產生 QR Code'}
                </button>
              </div>
            )}

            <form
              onSubmit={handleJoinRoom}
              className="rounded-2xl bg-[var(--bg-felt-deep)] p-3.5 space-y-2.5 border border-[var(--border-muted)]"
            >
              <div className="text-xs font-bold text-[var(--text-primary)]">
                {lang === 'en' ? 'Join a Friend’s Room' : '輸入房號加入牌腳房間'}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="例：A8K2P9"
                  className="flex-1 px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-muted)] font-mono-num text-sm font-bold uppercase tracking-widest text-center text-[var(--accent-gold)]"
                />
                <button
                  type="submit"
                  disabled={busy || joinCode.trim().length < 4}
                  className="px-4 py-2 rounded-xl bg-[var(--accent-gold)] text-[#0B1F17] font-extrabold text-xs disabled:opacity-40"
                >
                  {lang === 'en' ? 'Join' : '加入'}
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Connected / Room info */}
            <div className="rounded-2xl bg-[var(--bg-felt-deep)] p-4 flex flex-col items-center text-center space-y-2.5">
              <div className="text-xs text-[var(--text-muted)]">
                {roomSnap.role === 'host'
                  ? lang === 'en'
                    ? 'You are Room Host'
                    : '你係房主（房主保持頁面開啟最穩陣）'
                  : lang === 'en'
                  ? 'Connected as Co-Editor'
                  : '已連線共編中'}
              </div>
              <div className="font-mono-num text-3xl font-black tracking-[0.2em] text-[var(--accent-gold)]">
                {roomSnap.roomCode}
              </div>

              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt={`Room QR ${roomSnap.roomCode}`}
                  className="w-44 h-44 rounded-2xl border-4 border-[var(--tile-ivory)] shadow-lg"
                />
              )}

              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-card-elevated)] text-xs font-bold text-[var(--text-primary)]"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-[var(--accent-jade)]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink ? '已複製房間連結！' : '複製邀請連結'}</span>
              </button>
            </div>

            {/* Host Vision Relay toggle */}
            {roomSnap.role === 'host' && (
              <label className="flex items-center justify-between gap-3 rounded-xl bg-[var(--bg-card-elevated)] p-3 cursor-pointer">
                <div>
                  <div className="text-xs font-bold text-[var(--text-primary)]">
                    {lang === 'en' ? 'Share Vision API Key (Relay)' : '允許牌腳共用我嘅 Gemini Key 影相'}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {lang === 'en'
                      ? 'Guests compress photos and send them over encrypted WebRTC to your device for scanning.'
                      : '牌腳免入 Key，影相經加密 P2P 由你嘅手機代為識別再回傳。'}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={roomSnap.allowVisionRelay}
                  onChange={(e) => void roomController.setAllowVisionRelay(e.target.checked)}
                  className="w-4 h-4 accent-[var(--accent-jade)]"
                />
              </label>
            )}

            {/* Guest waiting_host takeover */}
            {roomSnap.role === 'guest' && roomSnap.status === 'waiting_host' && (
              <div className="rounded-xl bg-amber-500/15 border border-amber-400/40 p-3 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                  <ShieldAlert className="w-4 h-4" />
                  <span>{lang === 'en' ? 'Host disconnected' : '房主暫時離線或手機已鎖屏'}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void roomController.takeoverAsNewHost()}
                  className="w-full py-2 rounded-xl bg-amber-400 text-[#0B1F17] text-xs font-extrabold"
                >
                  {lang === 'en' ? 'Take Over as New Host' : '接管成新房主（開新房號接力續玩）'}
                </button>
              </div>
            )}

            {/* Peers list */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-secondary)]">
                <Users className="w-3.5 h-3.5" />
                <span>
                  {lang === 'en'
                    ? `Connected Peers (${roomSnap.peers.length})`
                    : `在線成員（${roomSnap.peers.length}）`}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {roomSnap.peers.map((p) => (
                  <span
                    key={p.peerId}
                    className="px-2.5 py-1 rounded-full bg-[var(--bg-felt-deep)] text-xs text-[var(--text-primary)] border border-[var(--border-muted)]"
                  >
                    {p.name} {p.isHost ? '👑' : ''}
                  </span>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => void roomController.leave()}
              className="w-full py-2.5 rounded-xl bg-[var(--accent-red-soft)] text-[var(--accent-red)] font-bold text-xs flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{lang === 'en' ? 'Leave Room' : '離開房間'}</span>
            </button>
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-[var(--accent-red-soft)] p-2.5 text-xs text-[var(--accent-red)]">
            {error}
          </div>
        )}
      </div>
    </div>
  );
};
