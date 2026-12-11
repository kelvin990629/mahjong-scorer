import type {
  LaaChain,
  LaaRounding,
  ReplayResult,
  RoundEvent,
  RoundSnapshot,
  RuleConfig,
  Session,
  SessionPlayer,
  SettlementTransfer,
  Wind,
} from './types';
import { calculateHkPayout, calculateTwPayout } from './payout';

const WINDS: readonly Wind[] = ['E', 'S', 'W', 'N'];

export function getPlayerSeatWind(
  playerIndex: number,
  dealerIndex: number,
  rotation: 'rotate' | 'fixed'
): Wind {
  if (rotation === 'fixed') {
    return WINDS[((playerIndex % 4) + 4) % 4];
  }
  return WINDS[((playerIndex - dealerIndex) % 4 + 4) % 4];
}

export function roundLaaAmount(value: number, mode: LaaRounding): number {
  switch (mode) {
    case 'ceil':
      return Math.ceil(value);
    case 'round':
      return Math.round(value);
    case 'ceil5':
      return Math.ceil(value / 5) * 5;
  }
}

function windNameZh(w: Wind): string {
  switch (w) {
    case 'E':
      return '東';
    case 'S':
      return '南';
    case 'W':
      return '西';
    case 'N':
      return '北';
  }
}

export function replaySession(
  session: Session,
  events: RoundEvent[]
): ReplayResult {
  const balances: Record<string, number> = {};
  for (const p of session.players) {
    balances[p.id] = 0;
  }
  const playerMap = new Map<string, SessionPlayer>(
    session.players.map((p) => [p.id, p])
  );

  const pendingLaa = new Map<string, LaaChain>();
  let roundWind: Wind = 'E';
  let dealerIndex: 0 | 1 | 2 | 3 = 0;
  let dealerStreak = 0;
  let handNumber = 1;
  let completedRoundSets = 0;
  let activeRules: RuleConfig = session.initialRules;
  const roundSnapshots: Record<string, RoundSnapshot> = {};

  const activeEvents = [...events]
    .filter((e) => !e.deleted)
    .sort((a, b) => a.seq - b.seq);

  const settleLaaEntry = (key: string, ratio = 1) => {
    const chain = pendingLaa.get(key);
    if (!chain) return;
    const amt =
      ratio === 1 ? chain.amount : roundLaaAmount(chain.amount * ratio, activeRules.laaRounding);
    balances[chain.loserId] = (balances[chain.loserId] ?? 0) - amt;
    balances[chain.winnerId] = (balances[chain.winnerId] ?? 0) + amt;
    pendingLaa.delete(key);
  };

  const advanceDealerAndWind = () => {
    const nextDealer = ((dealerIndex + 1) % 4) as 0 | 1 | 2 | 3;
    if (nextDealer === 0) {
      const nextWindIdx = (WINDS.indexOf(roundWind) + 1) % 4;
      if (nextWindIdx === 0) {
        completedRoundSets += 1;
      }
      roundWind = WINDS[nextWindIdx];
    }
    dealerIndex = nextDealer;
    dealerStreak = 0;
  };

  for (const ev of activeEvents) {
    const roundWindBefore = roundWind;
    const dealerIndexBefore = dealerIndex;
    const dealerStreakBefore = dealerStreak;
    const beforeBalances = { ...balances };

    let summaryZh = '';
    let summaryEn = '';
    let laaSummaryZh: string | undefined;

    if (ev.type === 'HAND_WIN') {
      const dealerPlayer = session.players[dealerIndex];
      const dealerId = dealerPlayer.id;
      const dealerBonus = activeRules.mode === 'tw' ? 2 * dealerStreak + 1 : 0;

      interface Obligation {
        loserId: string;
        winnerId: string;
        amount: number;
        isBao: boolean;
      }
      const obligations: Obligation[] = [];

      if (activeRules.mode === 'hk') {
        for (const w of ev.winners) {
          const payout = calculateHkPayout(w.baseFan, ev.winMethod, activeRules, {
            winnerCount: ev.winners.length,
            hasBao: Boolean(ev.baoPlayerId),
          });

          if (ev.winMethod === 'zimo') {
            if (ev.baoPlayerId) {
              obligations.push({
                loserId: ev.baoPlayerId,
                winnerId: w.winnerId,
                amount: payout.zimoTotal,
                isBao: true,
              });
            } else {
              for (const p of session.players) {
                if (p.id !== w.winnerId) {
                  obligations.push({
                    loserId: p.id,
                    winnerId: w.winnerId,
                    amount: payout.zimoEachPays,
                    isBao: false,
                  });
                }
              }
            }
          } else {
            const loserId = ev.loserId!;
            if (activeRules.gunMode === 'full_gun' || ev.baoPlayerId) {
              obligations.push({
                loserId,
                winnerId: w.winnerId,
                amount: payout.discarderPays,
                isBao: Boolean(ev.baoPlayerId),
              });
            } else {
              // Half-gun: discarder pays 2*P*unit, other NON-WINNERS pay 1*P*unit
              obligations.push({
                loserId,
                winnerId: w.winnerId,
                amount: payout.discarderPays,
                isBao: false,
              });
              const winnerIds = new Set(ev.winners.map((x) => x.winnerId));
              for (const p of session.players) {
                if (p.id !== loserId && !winnerIds.has(p.id)) {
                  obligations.push({
                    loserId: p.id,
                    winnerId: w.winnerId,
                    amount: payout.otherPlayerPays,
                    isBao: false,
                  });
                }
              }
            }
          }
        }
      } else {
        // TW mode
        for (const w of ev.winners) {
          if (ev.winMethod === 'zimo') {
            if (ev.baoPlayerId) {
              let baoSum = 0;
              for (const p of session.players) {
                if (p.id === w.winnerId) continue;
                const bonus = w.winnerId === dealerId || p.id === dealerId ? dealerBonus : 0;
                baoSum += calculateTwPayout(w.baseFan, activeRules, bonus);
              }
              obligations.push({
                loserId: ev.baoPlayerId,
                winnerId: w.winnerId,
                amount: baoSum,
                isBao: true,
              });
            } else {
              for (const p of session.players) {
                if (p.id === w.winnerId) continue;
                const bonus = w.winnerId === dealerId || p.id === dealerId ? dealerBonus : 0;
                obligations.push({
                  loserId: p.id,
                  winnerId: w.winnerId,
                  amount: calculateTwPayout(w.baseFan, activeRules, bonus),
                  isBao: false,
                });
              }
            }
          } else {
            const loserId = ev.loserId!;
            const bonus = w.winnerId === dealerId || loserId === dealerId ? dealerBonus : 0;
            obligations.push({
              loserId,
              winnerId: w.winnerId,
              amount: calculateTwPayout(w.baseFan, activeRules, bonus),
              isBao: false,
            });
          }
        }
      }

      if (activeRules.mode === 'tw' && activeRules.laaMode === 'classic') {
        const direct = obligations.filter((o) => o.isBao && !activeRules.baoEntersLaa);
        const laaOnes = obligations.filter((o) => !(o.isBao && !activeRules.baoEntersLaa));

        for (const o of direct) {
          balances[o.loserId] -= o.amount;
          balances[o.winnerId] += o.amount;
        }

        const forwardKeys = new Set(laaOnes.map((o) => `${o.loserId}->${o.winnerId}`));
        const reverseKeys = new Set(laaOnes.map((o) => `${o.winnerId}->${o.loserId}`));
        const laaNotes: string[] = [];

        // Step A: Break unrelated chains (斷拉)
        for (const key of [...pendingLaa.keys()]) {
          if (!forwardKeys.has(key) && !reverseKeys.has(key)) {
            const ch = pendingLaa.get(key)!;
            laaNotes.push(
              `斷拉 ${playerMap.get(ch.loserId)?.name ?? ch.loserId}→${playerMap.get(ch.winnerId)?.name ?? ch.winnerId} $${ch.amount}`
            );
            settleLaaEntry(key, 1);
          }
        }

        // Step B: Kick half (踢半) on reversed chains
        for (const o of laaOnes) {
          const revKey = `${o.winnerId}->${o.loserId}`;
          if (pendingLaa.has(revKey)) {
            const old = pendingLaa.get(revKey)!;
            const kickAmt = roundLaaAmount(old.amount / 2, activeRules.laaRounding);
            laaNotes.push(
              `踢半 ${playerMap.get(old.loserId)?.name ?? old.loserId}→${playerMap.get(old.winnerId)?.name ?? old.winnerId} $${kickAmt}`
            );
            settleLaaEntry(revKey, 0.5);
          }
        }

        // Step C: Escalate or initiate 拉
        for (const o of laaOnes) {
          const key = `${o.loserId}->${o.winnerId}`;
          const prev = pendingLaa.get(key);
          if (prev) {
            const nextAmount = roundLaaAmount(prev.amount * 1.5, activeRules.laaRounding) + o.amount;
            const nextCount = prev.count + 1;
            pendingLaa.set(key, {
              loserId: o.loserId,
              winnerId: o.winnerId,
              amount: nextAmount,
              count: nextCount,
            });
            laaNotes.push(
              `拉${nextCount} ${playerMap.get(o.loserId)?.name ?? o.loserId}→${playerMap.get(o.winnerId)?.name ?? o.winnerId} $${nextAmount}`
            );
          } else {
            pendingLaa.set(key, {
              loserId: o.loserId,
              winnerId: o.winnerId,
              amount: o.amount,
              count: 1,
            });
          }
        }

        if (laaNotes.length > 0) {
          laaSummaryZh = laaNotes.join(' · ');
        }
      } else {
        for (const o of obligations) {
          balances[o.loserId] -= o.amount;
          balances[o.winnerId] += o.amount;
        }
      }

      const winnerNames = ev.winners
        .map((w) => {
          const name = playerMap.get(w.winnerId)?.name ?? w.winnerId;
          return `${name}(${w.baseFan}番)`;
        })
        .join('、');

      if (ev.winMethod === 'zimo') {
        const baoText = ev.baoPlayerId
          ? ` [${playerMap.get(ev.baoPlayerId)?.name ?? ''}包]`
          : '';
        summaryZh = `${winnerNames} 自摸${baoText}`;
        summaryEn = `${winnerNames} Self-Draw${ev.baoPlayerId ? ' (Bao)' : ''}`;
      } else {
        const loserName = playerMap.get(ev.loserId ?? '')?.name ?? '';
        const multiLabel =
          ev.winners.length === 2
            ? '一炮雙響'
            : ev.winners.length >= 3
            ? '一炮三響'
            : '食胡';
        summaryZh = `${loserName} 出銃 → ${winnerNames} (${multiLabel})`;
        summaryEn = `${loserName} Discard → ${winnerNames}`;
      }

      const dealerWon = ev.winners.some((w) => w.winnerId === dealerId);
      if (dealerWon) {
        dealerStreak += 1;
      } else {
        advanceDealerAndWind();
      }
      handNumber += 1;
    } else if (ev.type === 'DRAW') {
      if (activeRules.drawBreaksLaa && pendingLaa.size > 0) {
        for (const key of [...pendingLaa.keys()]) {
          settleLaaEntry(key, 1);
        }
        laaSummaryZh = '流局斷拉全清';
      }
      if (activeRules.drawRotatesDealer) {
        advanceDealerAndWind();
      }
      handNumber += 1;
      summaryZh = '流局（和局）';
      summaryEn = 'Draw Hand';
    } else if (ev.type === 'INSTANT_TRANSFER') {
      for (const fid of ev.fromIds) {
        balances[fid] = (balances[fid] ?? 0) - ev.amountPerPayer;
        balances[ev.toId] = (balances[ev.toId] ?? 0) + ev.amountPerPayer;
      }
      const toName = playerMap.get(ev.toId)?.name ?? ev.toId;
      const fromNames = ev.fromIds.map((id) => playerMap.get(id)?.name ?? id).join('、');
      summaryZh = `即獎「${ev.reason}」：${fromNames} → ${toName} ($${ev.amountPerPayer}/家)`;
      summaryEn = `Instant "${ev.reason}": ${fromNames} → ${toName} ($${ev.amountPerPayer})`;
    } else if (ev.type === 'CUT_LAA') {
      const settledNotes: string[] = [];
      for (const key of [...pendingLaa.keys()]) {
        const ch = pendingLaa.get(key)!;
        const matches =
          ev.loserId === 'all' ||
          (ch.loserId === ev.loserId && (!ev.winnerId || ch.winnerId === ev.winnerId));
        if (matches) {
          settledNotes.push(
            `${playerMap.get(ch.loserId)?.name ?? ch.loserId}→${playerMap.get(ch.winnerId)?.name ?? ch.winnerId} $${ch.amount}`
          );
          settleLaaEntry(key, 1);
        }
      }
      summaryZh = `斬纜找數：${settledNotes.join('、') || '無未清拉帳'}`;
      summaryEn = `Cut Laa: ${settledNotes.join(', ') || 'None'}`;
    } else if (ev.type === 'ADJUST_STATE') {
      roundWind = ev.roundWind;
      dealerIndex = ev.dealerIndex;
      dealerStreak = ev.dealerStreak;
      const dName = session.players[dealerIndex].name;
      summaryZh = `調整牌局：${windNameZh(roundWind)}圈 · 莊家 ${dName}${dealerStreak > 0 ? ` 連${dealerStreak}` : ''}`;
      summaryEn = `Adjust State: ${roundWind} Wind · Dealer ${dName}`;
    } else if (ev.type === 'UPDATE_SESSION_RULES') {
      activeRules = ev.rules;
      summaryZh = '更新本局規則設定';
      summaryEn = 'Updated Session Rules';
    }

    const balanceDeltas: Record<string, number> = {};
    for (const p of session.players) {
      balanceDeltas[p.id] = (balances[p.id] ?? 0) - (beforeBalances[p.id] ?? 0);
    }

    roundSnapshots[ev.id] = {
      eventId: ev.id,
      seq: ev.seq,
      type: ev.type,
      roundWindBefore,
      dealerIndexBefore,
      dealerStreakBefore,
      balanceDeltas,
      summaryZh,
      summaryEn,
      laaSummaryZh,
    };
  }

  const netWithLaaBalances: Record<string, number> = { ...balances };
  for (const chain of pendingLaa.values()) {
    netWithLaaBalances[chain.loserId] = (netWithLaaBalances[chain.loserId] ?? 0) - chain.amount;
    netWithLaaBalances[chain.winnerId] = (netWithLaaBalances[chain.winnerId] ?? 0) + chain.amount;
  }

  const seatWinds: Record<string, Wind> = {};
  session.players.forEach((p, idx) => {
    seatWinds[p.id] = getPlayerSeatWind(idx, dealerIndex, activeRules.seatWindRotation);
  });

  return {
    balances,
    pendingLaa: [...pendingLaa.values()],
    netWithLaaBalances,
    windState: {
      roundWind,
      dealerIndex,
      dealerStreak,
      handNumber,
      completedRoundSets,
      seatWinds,
    },
    activeRules,
    roundSnapshots,
  };
}

export function computeSettlement(
  balances: Record<string, number>,
  pendingLaa: LaaChain[],
  players: readonly SessionPlayer[]
): { finalBalances: Record<string, number>; transfers: SettlementTransfer[] } {
  const finalBalances: Record<string, number> = {};
  for (const p of players) {
    finalBalances[p.id] = balances[p.id] ?? 0;
  }
  for (const ch of pendingLaa) {
    finalBalances[ch.loserId] = (finalBalances[ch.loserId] ?? 0) - ch.amount;
    finalBalances[ch.winnerId] = (finalBalances[ch.winnerId] ?? 0) + ch.amount;
  }

  const nameMap = new Map(players.map((p) => [p.id, p.name]));
  const debtors = players
    .map((p) => ({ id: p.id, amt: -(finalBalances[p.id] ?? 0) }))
    .filter((x) => x.amt > 0.001)
    .sort((a, b) => b.amt - a.amt);
  const creditors = players
    .map((p) => ({ id: p.id, amt: finalBalances[p.id] ?? 0 }))
    .filter((x) => x.amt > 0.001)
    .sort((a, b) => b.amt - a.amt);

  const transfers: SettlementTransfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.round(Math.min(debtors[i].amt, creditors[j].amt) * 100) / 100;
    if (pay > 0) {
      transfers.push({
        fromId: debtors[i].id,
        fromName: nameMap.get(debtors[i].id) ?? debtors[i].id,
        toId: creditors[j].id,
        toName: nameMap.get(creditors[j].id) ?? creditors[j].id,
        amount: pay,
      });
    }
    debtors[i].amt -= pay;
    creditors[j].amt -= pay;
    if (debtors[i].amt <= 0.001) i++;
    if (creditors[j].amt <= 0.001) j++;
  }

  return { finalBalances, transfers };
}

export function formatWhatsAppSettlement(
  session: Session,
  replay: ReplayResult,
  lang: 'zh' | 'bilingual' | 'en'
): string {
  const { finalBalances, transfers } = computeSettlement(
    replay.balances,
    replay.pendingLaa,
    session.players
  );
  const dateStr = new Date(session.createdAt).toLocaleDateString('zh-HK');
  const modeStr =
    lang === 'en'
      ? session.mode === 'hk'
        ? 'HK Old Style'
        : 'HK-TW 16-Tile'
      : session.mode === 'hk'
      ? '港麻 13張'
      : '港式台麻 16張';

  const lines: string[] = [];
  if (lang === 'en') {
    lines.push(`🀄 ${session.title} (${modeStr}) — ${dateStr}`);
    lines.push(`Hands played: ${Math.max(0, replay.windState.handNumber - 1)}`);
    lines.push('');
    lines.push('📊 Net Balances:');
  } else {
    lines.push(`🀄 ${session.title}（${modeStr}）· ${dateStr}`);
    lines.push(`總鋪數：${Math.max(0, replay.windState.handNumber - 1)} 鋪`);
    lines.push('');
    lines.push('📊 結算淨額：');
  }

  const sortedPlayers = [...session.players].sort(
    (a, b) => (finalBalances[b.id] ?? 0) - (finalBalances[a.id] ?? 0)
  );
  for (const p of sortedPlayers) {
    const val = finalBalances[p.id] ?? 0;
    const sign = val > 0 ? '+' : val < 0 ? '-' : '';
    lines.push(`• ${p.name}：${sign}$${Math.abs(val)}`);
  }

  lines.push('');
  lines.push(lang === 'en' ? '💸 Minimal Transfers:' : '💸 最少轉賬找數：');
  if (transfers.length === 0) {
    lines.push(lang === 'en' ? '• All square ($0)' : '• 啱啱打和，無須轉賬');
  } else {
    for (const tr of transfers) {
      lines.push(
        lang === 'en'
          ? `• ${tr.fromName} → ${tr.toName}: $${tr.amount}`
          : `• ${tr.fromName} 俾 ${tr.toName} $${tr.amount}`
      );
    }
  }

  return lines.join('\n');
}
