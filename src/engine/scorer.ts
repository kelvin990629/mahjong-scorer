import type {
  ExcludedPattern,
  HandDecomposition,
  HandInput,
  MatchedPattern,
  PatternDef,
  PatternDetectContext,
  RuleConfig,
  ScoreBreakdown,
  TileId,
} from './types';
import { decomposeHand, validateHandTileCounts } from './decomposer';
import { getEffectivePatternMap, getPatternsForMode, isPatternEnabled } from './presets';

function applyExclusions(
  rawHits: Map<string, { def: PatternDef; fan: number; count: number; isCustom: boolean; isLimit: boolean }>
): {
  matchedPatterns: MatchedPattern[];
  excludedPatterns: ExcludedPattern[];
  totalFan: number;
} {
  const excludedBy = new Map<string, PatternDef>();

  // If A is matched and A.excludes contains B, mark B as excluded by A.
  // Process stronger patterns first (descending fan) so higher patterns take precedence cleanly.
  const ordered = [...rawHits.values()].sort(
    (a, b) => b.fan * b.count - a.fan * a.count
  );

  for (const entry of ordered) {
    if (excludedBy.has(entry.def.id)) continue;
    for (const targetId of entry.def.excludes) {
      if (rawHits.has(targetId) && !excludedBy.has(targetId)) {
        excludedBy.set(targetId, entry.def);
      }
    }
  }

  const matchedPatterns: MatchedPattern[] = [];
  const excludedPatterns: ExcludedPattern[] = [];
  let totalFan = 0;

  for (const entry of ordered) {
    const blocker = excludedBy.get(entry.def.id);
    if (blocker) {
      excludedPatterns.push({
        patternId: entry.def.id,
        nameZh: entry.def.nameZh,
        nameEn: entry.def.nameEn,
        excludedById: blocker.id,
        excludedByNameZh: blocker.nameZh,
        excludedByNameEn: blocker.nameEn,
      });
    } else {
      const itemTotal = entry.fan * entry.count;
      totalFan += itemTotal;
      matchedPatterns.push({
        patternId: entry.def.id,
        nameZh: entry.def.nameZh,
        nameEn: entry.def.nameEn,
        fan: entry.fan,
        count: entry.count,
        totalFan: itemTotal,
        isCustom: entry.isCustom,
        isLimit: entry.isLimit,
      });
    }
  }

  return { matchedPatterns, excludedPatterns, totalFan };
}

function finalizeBreakdown(
  totalFan: number,
  matchedPatterns: MatchedPattern[],
  excludedPatterns: ExcludedPattern[],
  rules: RuleConfig,
  bestDecomposition?: HandDecomposition
): ScoreBreakdown {
  if (rules.mode === 'hk' && totalFan === 0 && matchedPatterns.length === 0) {
    matchedPatterns.push({
      patternId: 'hk_chicken',
      nameZh: '雞胡',
      nameEn: 'Chicken Hand',
      fan: 0,
      count: 1,
      totalFan: 0,
    });
  }

  const meetsMinimumFan = rules.mode === 'hk' ? totalFan >= rules.minFan : true;
  const isCapped = rules.mode === 'hk' && rules.capFan !== null && totalFan > rules.capFan;
  const effectiveFan =
    rules.mode === 'hk' && rules.capFan !== null
      ? Math.min(totalFan, rules.capFan)
      : totalFan;

  return {
    isValidHand: true,
    totalFan,
    effectiveFan,
    meetsMinimumFan,
    isCapped,
    matchedPatterns,
    excludedPatterns,
    bestDecomposition,
  };
}

export function scoreHand(input: HandInput, rules: RuleConfig): ScoreBreakdown {
  const normalizedInput: HandInput = { ...input, mode: rules.mode };
  const validation = validateHandTileCounts(normalizedInput);
  if (!validation.valid) {
    return {
      isValidHand: false,
      validationError: validation.error,
      totalFan: 0,
      effectiveFan: 0,
      meetsMinimumFan: false,
      isCapped: false,
      matchedPatterns: [],
      excludedPatterns: [],
    };
  }

  const allModePatterns = getPatternsForMode(rules.mode);
  const likuDef = allModePatterns.find((p) => p.id === 'tw_liku_liku');
  const thirteenDef = allModePatterns.find(
    (p) => p.id === (rules.mode === 'hk' ? 'hk_thirteen_orphans' : 'tw_thirteen_orphans')
  );
  const sixteenDef = allModePatterns.find((p) => p.id === 'tw_sixteen_unrelated');

  const decomps = decomposeHand(normalizedInput, {
    liku: likuDef ? isPatternEnabled(likuDef, rules) : false,
    thirteenOrphans: thirteenDef ? isPatternEnabled(thirteenDef, rules) : true,
    sixteenUnrelated: sixteenDef ? isPatternEnabled(sixteenDef, rules) : false,
  });

  if (decomps.length === 0) {
    return {
      isValidHand: false,
      validationError: '未能組成合法胡牌牌型（需 N 組面子＋1 對眼或特殊例牌）',
      totalFan: 0,
      effectiveFan: 0,
      meetsMinimumFan: false,
      isCapped: false,
      matchedPatterns: [],
      excludedPatterns: [],
    };
  }

  const effectiveMap = getEffectivePatternMap(rules);
  const allRegularTiles: TileId[] = [
    ...normalizedInput.concealedTiles,
    ...normalizedInput.exposedMelds.flatMap((m) => m.tiles),
  ];
  const isFullyConcealed = normalizedInput.exposedMelds.every(
    (m) => m.type === 'kong_concealed'
  );

  let bestScore: ScoreBreakdown | null = null;

  for (const decomp of decomps) {
    const ctx: PatternDetectContext = {
      input: normalizedInput,
      decomp,
      rules,
      allRegularTiles,
      allMelds: decomp.melds,
      isFullyConcealed,
    };

    const rawHits = new Map<
      string,
      { def: PatternDef; fan: number; count: number; isCustom: boolean; isLimit: boolean }
    >();

    for (const [id, entry] of effectiveMap) {
      const count = entry.def.detect(ctx);
      if (count > 0) {
        rawHits.set(id, {
          def: entry.def,
          fan: entry.fan,
          count: entry.def.repeatable ? count : 1,
          isCustom: entry.isCustom,
          isLimit: entry.isLimit,
        });
      }
    }

    const { matchedPatterns, excludedPatterns, totalFan } = applyExclusions(rawHits);
    const candidate = finalizeBreakdown(
      totalFan,
      matchedPatterns,
      excludedPatterns,
      rules,
      decomp
    );

    if (!bestScore || candidate.totalFan > bestScore.totalFan) {
      bestScore = candidate;
    }
  }

  return bestScore!;
}

export function scoreFromChecklist(
  selectedCounts: Record<string, number>,
  rules: RuleConfig
): ScoreBreakdown {
  const effectiveMap = getEffectivePatternMap(rules);
  const rawHits = new Map<
    string,
    { def: PatternDef; fan: number; count: number; isCustom: boolean; isLimit: boolean }
  >();

  for (const [id, rawCount] of Object.entries(selectedCounts)) {
    const count = Math.max(0, Math.floor(rawCount));
    if (count <= 0) continue;
    const entry = effectiveMap.get(id);
    if (!entry) continue;
    rawHits.set(id, {
      def: entry.def,
      fan: entry.fan,
      count: entry.def.repeatable ? count : 1,
      isCustom: entry.isCustom,
      isLimit: entry.isLimit,
    });
  }

  const { matchedPatterns, excludedPatterns, totalFan } = applyExclusions(rawHits);
  return finalizeBreakdown(totalFan, matchedPatterns, excludedPatterns, rules);
}
