export type Suit = 'm' | 'p' | 's' | 'z' | 'f';

export type TileId =
  | '1m' | '2m' | '3m' | '4m' | '5m' | '6m' | '7m' | '8m' | '9m'
  | '1p' | '2p' | '3p' | '4p' | '5p' | '6p' | '7p' | '8p' | '9p'
  | '1s' | '2s' | '3s' | '4s' | '5s' | '6s' | '7s' | '8s' | '9s'
  | '1z' | '2z' | '3z' | '4z' | '5z' | '6z' | '7z'
  | 'f1' | 'f2' | 'f3' | 'f4' | 'f5' | 'f6' | 'f7' | 'f8';

export type RulesetMode = 'hk' | 'tw';
export type RuleVariant = 'hk' | 'hk-tw' | 'tw-classic';
export type Wind = 'E' | 'S' | 'W' | 'N';
export type MeldType = 'chow' | 'pong' | 'kong_exposed' | 'kong_concealed';

export interface Meld {
  type: MeldType;
  tiles: TileId[];
}

export type ContextFlagId =
  | 'kongWin'
  | 'flowerWin'
  | 'robbingKong'
  | 'lastTile'
  | 'lastDiscard'
  | 'heavenly'
  | 'earthly'
  | 'human'
  | 'ting'
  | 'ippatsu'
  | 'withinTenTiles'
  | 'doubleKongWin'
  | 'sevenRobOne'
  | 'eightFlowers';

export interface HandInput {
  mode: RulesetMode;
  concealedTiles: TileId[];
  exposedMelds: Meld[];
  flowers: TileId[];
  winningTile: TileId | null;
  winMethod: 'zimo' | 'discard';
  seatWind: Wind;
  roundWind: Wind;
  isDealer: boolean;
  dealerStreak: number;
  contextFlags: Partial<Record<ContextFlagId, boolean>>;
}

export interface ParsedMeld {
  kind: 'chow' | 'pong' | 'kong';
  tiles: TileId[];
  isConcealed: boolean;
  isDeclaredKong?: boolean;
}

export type WaitKind = 'pair' | 'closed' | 'edge' | 'open' | 'dual_pong' | 'special' | 'unknown';

export interface WaitAnalysis {
  waitKind: WaitKind;
  waitTiles: TileId[];
  isTrueSingleWait: boolean;
  isFakeSingleWait: boolean;
}

export type HandShapeType =
  | 'standard'
  | 'thirteen_orphans'
  | 'liku_liku'
  | 'sixteen_unrelated'
  | 'flower_win';

export interface HandDecomposition {
  shape: HandShapeType;
  melds: ParsedMeld[];
  pair: TileId[];
  pairs?: TileId[][];
  waitAnalysis: WaitAnalysis;
  /** Which concealed meld/pair contains the winning tile */
  winningTileGroup?: 'pair' | 'meld' | 'special';
  winningMeldIndex?: number;
}

export type PatternCategory =
  | 'basic'
  | 'flower'
  | 'chow'
  | 'pong'
  | 'suit'
  | 'honor'
  | 'special'
  | 'context';

export interface PatternDetectContext {
  input: HandInput;
  decomp: HandDecomposition;
  rules: RuleConfig;
  allRegularTiles: TileId[];
  allMelds: ParsedMeld[];
  isFullyConcealed: boolean; // no exposed melds (concealed kongs allowed)
}

export interface PatternDef {
  id: string;
  mode: RulesetMode;
  category: PatternCategory;
  nameZh: string;
  nameEn: string;
  defaultFan: number | 'limit';
  defaultEnabled: boolean;
  excludes: string[];
  isContextOnly?: boolean;
  repeatable?: boolean;
  exampleTiles: TileId[];
  descriptionZh: string;
  descriptionEn: string;
  exclusionNoteZh?: string;
  exclusionNoteEn?: string;
  detect: (ctx: PatternDetectContext) => number;
}

export interface PatternOverride {
  enabled?: boolean;
  fan?: number | 'limit';
}

export type HkStakePresetId = '25g' | '51' | '12' | '24' | 'custom';
export type LaaMode = 'classic' | 'simple';
export type LaaRounding = 'ceil' | 'round' | 'ceil5';

export interface RuleConfig {
  presetId: string;
  presetNameZh: string;
  presetNameEn: string;
  mode: RulesetMode;
  ruleVariant: RuleVariant;
  seatWindRotation: 'rotate' | 'fixed';
  drawRotatesDealer: boolean;
  // HK settings
  minFan: number;
  capFan: number | null;
  limitHandFan: number;
  scoringCurve: 'half_spicy' | 'full_spicy';
  gunMode: 'full_gun' | 'half_gun';
  hkStakePreset: HkStakePresetId;
  hkUnitPerPoint: number;
  // TW settings
  twBaseAmount: number;
  twPerFanAmount: number;
  laaMode: LaaMode;
  laaRounding: LaaRounding;
  autoCutThreshold: number | null;
  drawBreaksLaa: boolean;
  baoEntersLaa: boolean;
  // Per-pattern customizations
  patternOverrides: Record<string, PatternOverride>;
}

export interface RulePreset {
  id: string;
  nameZh: string;
  nameEn: string;
  mode: RulesetMode;
  isBuiltIn: boolean;
  config: RuleConfig;
  updatedAt: number;
}

export interface MatchedPattern {
  patternId: string;
  nameZh: string;
  nameEn: string;
  fan: number; // per-instance fan
  count: number;
  totalFan: number;
  isCustom?: boolean;
  isLimit?: boolean;
}

export interface ExcludedPattern {
  patternId: string;
  nameZh: string;
  nameEn: string;
  excludedById: string;
  excludedByNameZh: string;
  excludedByNameEn: string;
}

export interface ScoreBreakdown {
  isValidHand: boolean;
  validationError?: string;
  totalFan: number;
  effectiveFan: number;
  meetsMinimumFan: boolean;
  isCapped: boolean;
  matchedPatterns: MatchedPattern[];
  excludedPatterns: ExcludedPattern[];
  bestDecomposition?: HandDecomposition;
}

export interface PayoutResult {
  effectiveFan: number;
  basePoints: number;
  discarderPays: number;
  otherPlayerPays: number;
  zimoEachPays: number;
  zimoTotal: number;
  baoPays: number;
}

export interface SessionPlayer {
  id: string;
  name: string;
  seatIndex: 0 | 1 | 2 | 3;
}

export interface Session {
  id: string;
  title: string;
  mode: RulesetMode;
  status: 'active' | 'ended';
  players: [SessionPlayer, SessionPlayer, SessionPlayer, SessionPlayer];
  initialRules: RuleConfig;
  createdAt: number;
  updatedAt: number;
  roomCode?: string;
}

export interface RoundWinnerEntry {
  winnerId: string;
  /** Base hand fan (EXCLUDING dealer streak bonus 2n+1 in TW) */
  baseFan: number;
  patternsSummary: string[];
  handSnapshot?: HandInput;
}

export interface RoundEventBase {
  id: string;
  sessionId: string;
  seq: number;
  timestamp: number;
  actorName: string;
  clientMutationId?: string;
  deleted?: boolean;
}

export interface HandWinEvent extends RoundEventBase {
  type: 'HAND_WIN';
  winMethod: 'zimo' | 'discard';
  winners: RoundWinnerEntry[];
  loserId?: string;
  baoPlayerId?: string;
  note?: string;
}

export interface DrawRoundEvent extends RoundEventBase {
  type: 'DRAW';
  note?: string;
}

export interface InstantTransferEvent extends RoundEventBase {
  type: 'INSTANT_TRANSFER';
  fromIds: string[];
  toId: string;
  amountPerPayer: number;
  reason: string;
}

export interface CutLaaEvent extends RoundEventBase {
  type: 'CUT_LAA';
  /** 'all' or specific loserId */
  loserId: string | 'all';
  winnerId?: string;
}

export interface AdjustStateEvent extends RoundEventBase {
  type: 'ADJUST_STATE';
  roundWind: Wind;
  dealerIndex: 0 | 1 | 2 | 3;
  dealerStreak: number;
  note?: string;
}

export interface UpdateSessionRulesEvent extends RoundEventBase {
  type: 'UPDATE_SESSION_RULES';
  rules: RuleConfig;
}

export type RoundEvent =
  | HandWinEvent
  | DrawRoundEvent
  | InstantTransferEvent
  | CutLaaEvent
  | AdjustStateEvent
  | UpdateSessionRulesEvent;

export interface LaaChain {
  loserId: string;
  winnerId: string;
  amount: number;
  count: number;
}

export interface WindState {
  roundWind: Wind;
  dealerIndex: 0 | 1 | 2 | 3;
  dealerStreak: number;
  handNumber: number;
  completedRoundSets: number;
  seatWinds: Record<string, Wind>;
}

export interface RoundSnapshot {
  eventId: string;
  seq: number;
  type: RoundEvent['type'];
  roundWindBefore: Wind;
  dealerIndexBefore: 0 | 1 | 2 | 3;
  dealerStreakBefore: number;
  balanceDeltas: Record<string, number>;
  summaryZh: string;
  summaryEn: string;
  laaSummaryZh?: string;
}

export interface ReplayResult {
  balances: Record<string, number>;
  pendingLaa: LaaChain[];
  netWithLaaBalances: Record<string, number>;
  windState: WindState;
  activeRules: RuleConfig;
  roundSnapshots: Record<string, RoundSnapshot>;
}

export interface SettlementTransfer {
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  amount: number;
}

export interface VisionUncertainTile {
  section: 'concealed' | 'exposedMelds' | 'flowers';
  index: number;
  meldIndex?: number;
  reason: string;
}

export interface VisionRecognitionResult {
  concealed: TileId[];
  exposedMelds: Meld[];
  flowers: TileId[];
  winningTile: TileId | null;
  uncertainTiles: VisionUncertainTile[];
  warnings: string[];
}

export interface PlayerProfile {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

export interface BackupPayload {
  version: 1;
  exportedAt: number;
  sessions: Session[];
  roundEvents: RoundEvent[];
  rulePresets: RulePreset[];
  playerProfiles: PlayerProfile[];
}

export interface PlayerLifetimeStat {
  playerName: string;
  gamesPlayed: number;
  totalHandsWon: number;
  zimoCount: number;
  discardWinCount: number;
  discardLossCount: number;
  netTotal: number;
  highestFan: number;
  favoritePatternZh: string | null;
}
