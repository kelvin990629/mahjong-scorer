import type { PatternDef, RuleConfig, RulePreset, RulesetMode } from './types';
import { HK_PATTERNS } from './patterns/hkPatterns';
import { TW_PATTERNS } from './patterns/twPatterns';

const NOW = 1765411200000;

export const HK_CLASSIC_8_CONFIG: RuleConfig = {
  presetId: 'hk-classic-8',
  presetNameZh: '香港舊章（3番起・8番封頂）',
  presetNameEn: 'HK Old Style (3–8 Fan Cap)',
  mode: 'hk',
  ruleVariant: 'hk',
  seatWindRotation: 'rotate',
  drawRotatesDealer: false,
  minFan: 3,
  capFan: 8,
  limitHandFan: 8,
  scoringCurve: 'half_spicy',
  gunMode: 'full_gun',
  hkStakePreset: '51',
  hkUnitPerPoint: 0.5,
  twBaseAmount: 10,
  twPerFanAmount: 2,
  laaMode: 'simple',
  laaRounding: 'ceil',
  autoCutThreshold: null,
  drawBreaksLaa: false,
  baoEntersLaa: false,
  patternOverrides: {},
};

export const HK_CLASSIC_10_CONFIG: RuleConfig = {
  ...HK_CLASSIC_8_CONFIG,
  presetId: 'hk-classic-10',
  presetNameZh: '香港舊章（3番起・10番封頂）',
  presetNameEn: 'HK Old Style (3–10 Fan Cap)',
  capFan: 10,
  limitHandFan: 10,
  hkStakePreset: '12',
  hkUnitPerPoint: 1,
};

export const TW_HK_30_80_CONFIG: RuleConfig = {
  presetId: 'tw-hk-30-80',
  presetNameZh: '港式台灣牌（30/80 大番系）',
  presetNameEn: 'HK-Style TW (30/80 Standard)',
  mode: 'tw',
  ruleVariant: 'hk-tw',
  seatWindRotation: 'rotate',
  drawRotatesDealer: false,
  minFan: 0,
  capFan: null,
  limitHandFan: 100,
  scoringCurve: 'half_spicy',
  gunMode: 'full_gun',
  hkStakePreset: '51',
  hkUnitPerPoint: 0.5,
  twBaseAmount: 10,
  twPerFanAmount: 2,
  laaMode: 'classic',
  laaRounding: 'ceil',
  autoCutThreshold: 3,
  drawBreaksLaa: false,
  baoEntersLaa: false,
  patternOverrides: {},
};

export const TW_HK_20_60_CONFIG: RuleConfig = {
  ...TW_HK_30_80_CONFIG,
  presetId: 'tw-hk-20-60',
  presetNameZh: '港式台灣牌（20/60 溫和系）',
  presetNameEn: 'HK-Style TW (20/60 Mild)',
  patternOverrides: {
    tw_no_honors_flowers: { fan: 4 },
    tw_no_honors_flowers_chows: { fan: 8 },
    tw_concealed: { fan: 2 },
    tw_concealed_zimo: { fan: 4 },
    tw_one_flower_set: { fan: 8 },
    tw_eight_flowers: { fan: 30 },
    tw_seven_rob_one: { fan: 20 },
    tw_three_concealed: { fan: 8 },
    tw_four_concealed: { fan: 20 },
    tw_five_concealed: { fan: 60 },
    tw_big_three_sisters: { fan: 10 },
    tw_triple_pong: { fan: 10 },
    tw_pure_straight: { fan: 10 },
    tw_all_pongs: { fan: 20 },
    tw_mixed_suit: { fan: 20 },
    tw_mixed_terminals: { fan: 20 },
    tw_liku_liku: { fan: 30 },
    tw_pure_suit: { fan: 60 },
    tw_all_terminals: { fan: 60 },
    tw_small_three_dragons: { fan: 15 },
    tw_big_three_dragons: { fan: 30 },
    tw_small_four_winds: { fan: 30 },
    tw_big_four_winds: { fan: 60 },
    tw_all_honors: { fan: 80 },
    tw_thirteen_orphans: { fan: 80 },
    tw_heavenly: { fan: 80 },
    tw_earthly: { fan: 60 },
    tw_human: { fan: 50 },
  },
};

export const TW_CLASSIC_SMALL_CONFIG: RuleConfig = {
  ...TW_HK_30_80_CONFIG,
  presetId: 'tw-classic-small',
  presetNameZh: '正宗台灣 16 張（小台系）',
  presetNameEn: 'Classic Taiwan 16-Tile (Small Tai)',
  ruleVariant: 'tw-classic',
  twBaseAmount: 50,
  twPerFanAmount: 20,
  laaMode: 'simple',
  autoCutThreshold: null,
  patternOverrides: {
    tw_zimo: { fan: 1 },
    tw_no_honors: { enabled: false },
    tw_no_flowers: { enabled: false },
    tw_no_honors_flowers: { enabled: true, fan: 2 },
    tw_fake_single_wait: { enabled: false },
    tw_true_single_wait: { fan: 1 },
    tw_eye_258: { enabled: false },
    tw_bad_flower: { enabled: false },
    tw_seat_flower: { fan: 1 },
    tw_one_flower_set: { fan: 2 },
    tw_eight_flowers: { fan: 8 },
    tw_seven_rob_one: { fan: 8 },
    tw_concealed: { fan: 1 },
    tw_concealed_zimo: { fan: 3 },
    tw_red_dragon: { fan: 1 },
    tw_green_dragon: { fan: 1 },
    tw_white_dragon: { fan: 1 },
    tw_seat_wind: { fan: 1 },
    tw_round_wind: { fan: 1 },
    tw_double_wind: { fan: 2 },
    tw_all_chows: { fan: 2 },
    tw_no_honors_flowers_chows: { enabled: false },
    tw_pure_double_chow: { enabled: false },
    tw_two_pure_double_chows: { enabled: false },
    tw_mixed_triple_chow: { fan: 2 },
    tw_old_young: { enabled: false },
    tw_mixed_straight: { fan: 2 },
    tw_pure_straight: { fan: 2 },
    tw_lack_one_suit: { enabled: false },
    tw_five_gates: { enabled: false },
    tw_all_simples: { enabled: false },
    tw_four_in_one_1: { enabled: false },
    tw_four_in_one_2: { enabled: false },
    tw_four_in_one_4: { enabled: false },
    tw_two_concealed: { enabled: false },
    tw_three_concealed: { fan: 2 },
    tw_four_concealed: { fan: 5 },
    tw_five_concealed: { fan: 8 },
    tw_small_three_sisters: { enabled: false },
    tw_big_three_sisters: { enabled: false },
    tw_triple_pong: { fan: 4 },
    tw_mixed_all_terminals_chows: { enabled: false },
    tw_pure_all_terminals_chows: { enabled: false },
    tw_half_beggar: { enabled: false },
    tw_all_beggar: { fan: 2 },
    tw_all_pongs: { fan: 4 },
    tw_mixed_suit: { fan: 4 },
    tw_mixed_terminals: { fan: 4 },
    tw_liku_liku: { enabled: false, fan: 8 },
    tw_pure_suit: { fan: 8 },
    tw_all_terminals: { fan: 16 },
    tw_small_three_dragons: { fan: 4 },
    tw_big_three_dragons: { fan: 8 },
    tw_small_four_winds: { fan: 8 },
    tw_big_four_winds: { fan: 16 },
    tw_all_honors: { fan: 16 },
    tw_thirteen_orphans: { enabled: false, fan: 16 },
    tw_sixteen_unrelated: { enabled: false },
    tw_ting: { enabled: false },
    tw_ippatsu: { enabled: false },
    tw_flower_win_draw: { fan: 1 },
    tw_kong_win: { fan: 1 },
    tw_robbing_kong: { fan: 1 },
    tw_double_kong_win: { fan: 2 },
    tw_last_tile: { fan: 1 },
    tw_last_discard: { fan: 1 },
    tw_within_ten_tiles: { enabled: false },
    tw_heavenly: { fan: 16 },
    tw_earthly: { fan: 8 },
    tw_human: { fan: 8 },
  },
};

export const BUILT_IN_PRESETS: readonly RulePreset[] = [
  {
    id: HK_CLASSIC_8_CONFIG.presetId,
    nameZh: HK_CLASSIC_8_CONFIG.presetNameZh,
    nameEn: HK_CLASSIC_8_CONFIG.presetNameEn,
    mode: 'hk',
    isBuiltIn: true,
    config: HK_CLASSIC_8_CONFIG,
    updatedAt: NOW,
  },
  {
    id: HK_CLASSIC_10_CONFIG.presetId,
    nameZh: HK_CLASSIC_10_CONFIG.presetNameZh,
    nameEn: HK_CLASSIC_10_CONFIG.presetNameEn,
    mode: 'hk',
    isBuiltIn: true,
    config: HK_CLASSIC_10_CONFIG,
    updatedAt: NOW,
  },
  {
    id: TW_HK_30_80_CONFIG.presetId,
    nameZh: TW_HK_30_80_CONFIG.presetNameZh,
    nameEn: TW_HK_30_80_CONFIG.presetNameEn,
    mode: 'tw',
    isBuiltIn: true,
    config: TW_HK_30_80_CONFIG,
    updatedAt: NOW,
  },
  {
    id: TW_HK_20_60_CONFIG.presetId,
    nameZh: TW_HK_20_60_CONFIG.presetNameZh,
    nameEn: TW_HK_20_60_CONFIG.presetNameEn,
    mode: 'tw',
    isBuiltIn: true,
    config: TW_HK_20_60_CONFIG,
    updatedAt: NOW,
  },
  {
    id: TW_CLASSIC_SMALL_CONFIG.presetId,
    nameZh: TW_CLASSIC_SMALL_CONFIG.presetNameZh,
    nameEn: TW_CLASSIC_SMALL_CONFIG.presetNameEn,
    mode: 'tw',
    isBuiltIn: true,
    config: TW_CLASSIC_SMALL_CONFIG,
    updatedAt: NOW,
  },
];

export function getPresetById(id: string): RulePreset | undefined {
  return BUILT_IN_PRESETS.find((p) => p.id === id);
}

export function getPatternsForMode(mode: RulesetMode): readonly PatternDef[] {
  return mode === 'hk' ? HK_PATTERNS : TW_PATTERNS;
}

export function isPatternEnabled(pattern: PatternDef, rules: RuleConfig): boolean {
  const override = rules.patternOverrides[pattern.id];
  if (override?.enabled !== undefined) return override.enabled;
  return pattern.defaultEnabled;
}

export function resolvePatternFan(pattern: PatternDef, rules: RuleConfig): number {
  const override = rules.patternOverrides[pattern.id];
  const raw = override?.fan ?? pattern.defaultFan;
  if (raw === 'limit') {
    return rules.capFan ?? rules.limitHandFan ?? 13;
  }
  return raw;
}

export function getEffectivePatternMap(rules: RuleConfig): Map<string, { def: PatternDef; fan: number; isCustom: boolean; isLimit: boolean }> {
  const patterns = getPatternsForMode(rules.mode);
  const map = new Map<string, { def: PatternDef; fan: number; isCustom: boolean; isLimit: boolean }>();
  for (const def of patterns) {
    if (!isPatternEnabled(def, rules)) continue;
    const override = rules.patternOverrides[def.id];
    const rawFan = override?.fan ?? def.defaultFan;
    const fan = resolvePatternFan(def, rules);
    const isCustom =
      override?.fan !== undefined ||
      (override?.enabled !== undefined && override.enabled !== def.defaultEnabled);
    map.set(def.id, { def, fan, isCustom, isLimit: rawFan === 'limit' });
  }
  return map;
}
