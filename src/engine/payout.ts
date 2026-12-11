import type { PayoutResult, RuleConfig } from './types';

export function getHkBasePoints(
  fan: number,
  curve: 'half_spicy' | 'full_spicy'
): number {
  const f = Math.max(0, Math.floor(fan));
  if (f <= 4 || curve === 'full_spicy') {
    return Math.pow(2, f);
  }
  // Half-spicy (半辣上): doubles every 2 fan above 4; odd fan is 1.5x previous even fan
  const k = Math.floor(f / 2);
  const evenBase = Math.pow(2, k + 2);
  if (f % 2 === 0) return evenBase;
  return evenBase * 1.5;
}

export function calculateHkPayout(
  fan: number,
  winMethod: 'zimo' | 'discard',
  rules: RuleConfig,
  _options?: { winnerCount?: number; hasBao?: boolean }
): PayoutResult {
  const effectiveFan =
    rules.capFan !== null ? Math.min(Math.max(0, fan), rules.capFan) : Math.max(0, fan);
  const basePoints = getHkBasePoints(effectiveFan, rules.scoringCurve);
  const unit = rules.hkUnitPerPoint;

  const fullGunDiscarder = 4 * basePoints * unit;
  const zimoEachPays = 2 * basePoints * unit;
  const zimoTotal = 6 * basePoints * unit;

  if (winMethod === 'zimo') {
    return {
      effectiveFan,
      basePoints,
      discarderPays: 0,
      otherPlayerPays: 0,
      zimoEachPays,
      zimoTotal,
      baoPays: zimoTotal,
    };
  }

  if (rules.gunMode === 'full_gun') {
    return {
      effectiveFan,
      basePoints,
      discarderPays: fullGunDiscarder,
      otherPlayerPays: 0,
      zimoEachPays,
      zimoTotal,
      baoPays: zimoTotal,
    };
  }

  // Half-gun (半銃制): discarder pays 2 * basePoints * unit, non-winning others pay 1 * basePoints * unit
  const discarderPays = 2 * basePoints * unit;
  const otherPlayerPays = 1 * basePoints * unit;
  return {
    effectiveFan,
    basePoints,
    discarderPays,
    otherPlayerPays,
    zimoEachPays,
    zimoTotal,
    baoPays: zimoTotal,
  };
}

export function calculateTwPayout(
  baseFan: number,
  rules: RuleConfig,
  dealerBonus: number
): number {
  const totalFan = Math.max(0, baseFan) + Math.max(0, dealerBonus);
  return rules.twBaseAmount + totalFan * rules.twPerFanAmount;
}

export interface HkPayoutTableRow {
  fan: number;
  basePoints: number;
  discarderPays: number;
  otherPlayerPays: number;
  zimoEachPays: number;
  zimoTotal: number;
}

export function generateHkPayoutTable(
  rules: RuleConfig,
  maxFan = 13
): HkPayoutTableRow[] {
  const cap = rules.capFan ?? maxFan;
  const rows: HkPayoutTableRow[] = [];
  for (let fan = 0; fan <= Math.max(cap, maxFan); fan++) {
    const effective = rules.capFan !== null ? Math.min(fan, rules.capFan) : fan;
    const basePoints = getHkBasePoints(effective, rules.scoringCurve);
    const discard = calculateHkPayout(effective, 'discard', rules);
    const zimo = calculateHkPayout(effective, 'zimo', rules);
    rows.push({
      fan,
      basePoints,
      discarderPays: discard.discarderPays,
      otherPlayerPays: discard.otherPlayerPays,
      zimoEachPays: zimo.zimoEachPays,
      zimoTotal: zimo.zimoTotal,
    });
  }
  return rows;
}

export interface TwPayoutTableRow {
  fan: number;
  amount: number;
  zimoTotal: number;
}

export function generateTwPayoutTable(
  rules: RuleConfig,
  sampleFans: readonly number[] = [0, 3, 5, 8, 10, 15, 20, 30, 40, 60, 80, 100, 120]
): TwPayoutTableRow[] {
  return sampleFans.map((fan) => {
    const amount = calculateTwPayout(fan, rules, 0);
    return { fan, amount, zimoTotal: amount * 3 };
  });
}
