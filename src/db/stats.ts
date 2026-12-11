import type { PlayerLifetimeStat, RoundEvent, Session } from '../engine/types';
import { computeSettlement, replaySession } from '../engine/replay';

export function computePlayerLifetimeStats(
  sessions: Session[],
  eventsBySession: Record<string, RoundEvent[]>
): PlayerLifetimeStat[] {
  const agg = new Map<
    string,
    {
      gamesPlayed: number;
      totalHandsWon: number;
      zimoCount: number;
      discardWinCount: number;
      discardLossCount: number;
      netTotal: number;
      highestFan: number;
      patternCounts: Map<string, number>;
    }
  >();

  const ensure = (name: string) => {
    let rec = agg.get(name);
    if (!rec) {
      rec = {
        gamesPlayed: 0,
        totalHandsWon: 0,
        zimoCount: 0,
        discardWinCount: 0,
        discardLossCount: 0,
        netTotal: 0,
        highestFan: 0,
        patternCounts: new Map(),
      };
      agg.set(name, rec);
    }
    return rec;
  };

  for (const session of sessions) {
    const events = eventsBySession[session.id] ?? [];
    const replay = replaySession(session, events);
    const { finalBalances } = computeSettlement(
      replay.balances,
      replay.pendingLaa,
      session.players
    );

    const idToName = new Map(session.players.map((p) => [p.id, p.name]));

    for (const p of session.players) {
      const stat = ensure(p.name);
      stat.gamesPlayed += 1;
      stat.netTotal += finalBalances[p.id] ?? 0;
    }

    for (const ev of events) {
      if (ev.deleted || ev.type !== 'HAND_WIN') continue;

      if (ev.winMethod === 'discard' && ev.loserId) {
        const loserName = idToName.get(ev.loserId);
        if (loserName) ensure(loserName).discardLossCount += 1;
      }

      for (const w of ev.winners) {
        const winnerName = idToName.get(w.winnerId);
        if (!winnerName) continue;
        const stat = ensure(winnerName);
        stat.totalHandsWon += 1;
        if (ev.winMethod === 'zimo') stat.zimoCount += 1;
        else stat.discardWinCount += 1;
        if (w.baseFan > stat.highestFan) stat.highestFan = w.baseFan;
        for (const pat of w.patternsSummary) {
          stat.patternCounts.set(pat, (stat.patternCounts.get(pat) ?? 0) + 1);
        }
      }
    }
  }

  return [...agg.entries()]
    .map(([playerName, rec]) => {
      let favoritePatternZh: string | null = null;
      let maxPat = 0;
      for (const [pat, cnt] of rec.patternCounts) {
        if (cnt > maxPat) {
          maxPat = cnt;
          favoritePatternZh = pat;
        }
      }
      return {
        playerName,
        gamesPlayed: rec.gamesPlayed,
        totalHandsWon: rec.totalHandsWon,
        zimoCount: rec.zimoCount,
        discardWinCount: rec.discardWinCount,
        discardLossCount: rec.discardLossCount,
        netTotal: Math.round(rec.netTotal * 100) / 100,
        highestFan: rec.highestFan,
        favoritePatternZh,
      };
    })
    .sort((a, b) => b.netTotal - a.netTotal);
}
