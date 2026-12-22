export type ScreenState =
  | 'press_any_key'
  | 'menu'
  | 'join'
  | 'lobby'
  | 'playing'
  | 'round_result'
  | 'final_ranking';

export type HeadAccessory =
  | 'kouhaku_cap'
  | 'hachimaki'
  | 'school_cap'
  | 'glasses'
  | 'hairpin'
  | 'none';

export type BodyType = 'blazer' | 'sailor' | 'gakuran' | 'gym';

export type MinigameId =
  | 'giant_ball'
  | 'spinner_corridor'
  | 'door_dash'
  | 'jump_rope'
  | 'vanishing_floor'
  | 'color_floor'
  | 'tail_tag';

export type MinigameCategory = 'race' | 'survival' | 'battle';

export type Difficulty = 'easy' | 'normal' | 'hard';
export type RuleMode = 'standard' | 'race_only' | 'survival_only';
export type FallBehavior = 'checkpoint' | 'start';
export type GoalBehavior = 'spectate' | 'free_roam';

export type EmoteId = 'wave' | 'cheer' | 'laugh' | 'cry' | 'shock' | 'salute';

export type CpuPersonality =
  | 'honor'
  | 'rascal'
  | 'clumsy'
  | 'athlete'
  | 'follower'
  | 'trickster';

export type CpuPersonalityMode = 'balanced' | 'random' | CpuPersonality;

export interface CpuStrategyHint {
  speedBonus: number;
  intelligenceDelta: number;
  aggressionDelta: number;
  jumpBiasDelta: number;
  tactic: 'safe' | 'rush' | 'flank' | 'follow';
}

export const CPU_PERSONALITY_META: Record<
  CpuPersonality,
  {
    label: string;
    color: string;
    speedMult: number;
    hazardDetectDist: number;
    intelligence: number; // 0..1 (route quality, fake door memory, safe color reaction)
    aggression: number; // 0..1 (grabbing, tail chase intensity)
    jumpBias: number; // 0..1 (willingness to jump/dive)
  }
> = {
  honor: {
    label: '優等生',
    color: '#0284c7',
    speedMult: 0.99,
    hazardDetectDist: 6.0,
    intelligence: 0.94,
    aggression: 0.18,
    jumpBias: 0.35,
  },
  rascal: {
    label: 'やんちゃ',
    color: '#ef4444',
    speedMult: 1.045,
    hazardDetectDist: 4.1,
    intelligence: 0.48,
    aggression: 0.92,
    jumpBias: 0.55,
  },
  clumsy: {
    label: 'おっちょこちょい',
    color: '#ec4899',
    speedMult: 0.965,
    hazardDetectDist: 4.2,
    intelligence: 0.38,
    aggression: 0.25,
    jumpBias: 0.42,
  },
  athlete: {
    label: '体育会系',
    color: '#10b981',
    speedMult: 1.02,
    hazardDetectDist: 5.2,
    intelligence: 0.72,
    aggression: 0.55,
    jumpBias: 0.88,
  },
  follower: {
    label: '追従型',
    color: '#d97706',
    speedMult: 0.995,
    hazardDetectDist: 5.0,
    intelligence: 0.68,
    aggression: 0.35,
    jumpBias: 0.4,
  },
  trickster: {
    label: 'いたずら好き',
    color: '#9333ea',
    speedMult: 1.01,
    hazardDetectDist: 4.7,
    intelligence: 0.66,
    aggression: 0.82,
    jumpBias: 0.52,
  },
};

export const CPU_PERSONALITY_LIST: CpuPersonality[] = [
  'honor',
  'rascal',
  'clumsy',
  'athlete',
  'follower',
  'trickster',
];

export interface AppearanceConfig {
  headAccessory: HeadAccessory;
  bodyType: BodyType;
  color: string;
}

export interface KeyBindings {
  forward: string;
  backward: string;
  left: string;
  right: string;
  jump: string;
  dive: string;
  grab: string;
  toggleNames: string;
  emote1: string;
  emote2: string;
  emote3: string;
  emote4: string;
  menu: string;
}

export interface ControlSettings {
  bindings: KeyBindings;
  mouseSensitivity: number; // 0.3 - 2.5
  invertY: boolean;
  emoteSlots: [EmoteId, EmoteId, EmoteId, EmoteId];
}

export interface AudioSettings {
  bgmVolume: number; // 0..1
  seVolume: number; // 0..1
  bgmMuted: boolean;
  seMuted: boolean;
  masterMuted: boolean;
}

export type ShadowQuality = 'high' | 'simple' | 'off';

export interface PerformanceSettings {
  shadowQuality: ShadowQuality;
  renderScale: number; // 0.65 | 0.85 | 1.0
  reduceParticles: boolean;
}

export interface UserSettings {
  nickname: string;
  appearance: AppearanceConfig;
  controls: ControlSettings;
  audio: AudioSettings;
  performance: PerformanceSettings;
}

export interface HostSettings {
  maxPlayers: number; // 1..30 (total human + CPU <= 30, humans <= 15)
  ruleMode: RuleMode;
  totalRounds: number; // 1..7
  cpuCount: number; // 0..29 (human + cpu <= maxPlayers)
  cpuDifficulty: Difficulty;
  cpuPersonalityMode?: CpuPersonalityMode;
  allowFreeChat: boolean;
  fallBehavior: FallBehavior;
  goalBehavior: GoalBehavior;
  syncRateHz: number; // 10..20
}

export interface PlayerInfo {
  id: string;
  name: string;
  isCpu: boolean;
  isHost: boolean;
  joinOrder: number;
  appearance: AppearanceConfig;
  score: number;
  roundScore: number;
  lastRank: number;
  finished: boolean;
  eliminated: boolean;
  hasTail: boolean;
  tailTime: number;
  cpuPersonality?: CpuPersonality;
}

export interface PlayerPoseState {
  id: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  diving: boolean;
  grabbing: boolean;
  finished: boolean;
  eliminated: boolean;
  finishTime: number;
  hasTail: boolean;
  tailTime: number;
  emote?: EmoteId | null;
  emoteTimer?: number;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderColor: string;
  text: string;
  isEmote?: boolean;
  isSystem?: boolean;
  timestamp: number;
}

export interface MinigameDef {
  id: MinigameId;
  name: string;
  shortDesc: string;
  category: MinigameCategory;
  durationSec: number;
  accentColor: string;
  goalHint: string;
}

export interface SkyEnvironment {
  regionLabel: string;
  season: 'spring' | 'summer' | 'autumn' | 'winter';
  timeOfDay: 'morning' | 'day' | 'sunset' | 'night';
  weather: 'clear' | 'clouds' | 'rain' | 'snow' | 'mist';
  source: 'live' | 'fallback';
  topColor: string;
  midColor: string;
  bottomColor: string;
  fogColor: string;
  sunColor: string;
  hemiSkyColor: string;
  hemiGroundColor: string;
}

export interface HudSnapshot {
  timeRemaining: number;
  aliveCount: number;
  finishedCount: number;
  totalCount: number;
  myRank: number;
  myFinished: boolean;
  myEliminated: boolean;
  myHasTail: boolean;
  myTailTime: number;
  safeColorLabel?: string;
  safeColorHex?: string;
  safeColorMark?: string;
  safeColorCountdown?: number;
  roundNumber: number;
  totalRounds: number;
  minigameId: MinigameId;
  minigameName: string;
  showNames: boolean;
  isGrabbing: boolean;
  isSpectating: boolean;
  spectateTargetName?: string;
  bannerText?: string | null;
  countdownLabel?: '3' | '2' | '1' | 'GO!' | null;
  roundPlayers: Array<{
    id: string;
    name: string;
    color: string;
    finished: boolean;
    eliminated: boolean;
    hasTail: boolean;
    tailTime: number;
    score: number;
    isCpu: boolean;
    x: number;
    y: number;
    z: number;
  }>;
  namePlates: Array<{
    id: string;
    name: string;
    color: string;
    sx: number;
    sy: number;
    visible: boolean;
    isSelf: boolean;
    hasTail: boolean;
    emoteText: string | null;
  }>;
}

export interface RoundResultEntry {
  id: string;
  name: string;
  isCpu: boolean;
  color: string;
  rank: number;
  awarded: number;
  totalScore: number;
  statusText: string;
  cpuPersonality?: CpuPersonality;
}

export const HEAD_ACCESSORY_OPTIONS: Array<{ id: HeadAccessory; label: string }> = [
  { id: 'kouhaku_cap', label: '紅白帽' },
  { id: 'hachimaki', label: '鉢巻き' },
  { id: 'school_cap', label: '学生帽' },
  { id: 'glasses', label: 'メガネ' },
  { id: 'hairpin', label: 'ヘアピン' },
  { id: 'none', label: 'なし' },
];

export const BODY_TYPE_OPTIONS: Array<{ id: BodyType; label: string; sub: string }> = [
  { id: 'blazer', label: 'ブレザー', sub: '王道スクールスタイル' },
  { id: 'sailor', label: 'セーラー服', sub: 'リボンカラー連動' },
  { id: 'gakuran', label: '学ラン', sub: '金ボタンと詰襟' },
  { id: 'gym', label: '体操服', sub: 'ライン＆鉢巻き連動' },
];

export const COLOR_SWATCHES: Array<{ hex: string; label: string }> = [
  { hex: '#ef4444', label: '赤組レッド' },
  { hex: '#3b82f6', label: '青組ブルー' },
  { hex: '#f59e0b', label: '黄組ゴールド' },
  { hex: '#10b981', label: '緑組グリーン' },
  { hex: '#ec4899', label: 'サクラピンク' },
  { hex: '#8b5cf6', label: 'ラベンダー' },
  { hex: '#06b6d4', label: 'スカイシアン' },
  { hex: '#f97316', label: 'サンセット' },
];

export const EMOTE_CATALOG: Array<{ id: EmoteId; label: string; bubble: string }> = [
  { id: 'wave', label: '手を振る', bubble: 'やっほー！' },
  { id: 'cheer', label: '応援', bubble: 'ファイト！' },
  { id: 'laugh', label: 'わーい', bubble: 'やったー！' },
  { id: 'cry', label: 'ぴえん', bubble: 'あちゃー…' },
  { id: 'shock', label: 'びっくり', bubble: 'ええっ！？' },
  { id: 'salute', label: '敬礼', bubble: '了解っ！' },
];

export const PRESET_CHATS: string[] = [
  'よろしく！',
  'がんばろう！',
  'ナイス！',
  'おしい〜！',
  'もう一回！',
  'ありがとう！',
];

export const MINIGAMES: MinigameDef[] = [
  {
    id: 'giant_ball',
    name: 'おっかけ大玉坂',
    shortDesc: '転がる紅白大玉と加速レーンを抜けて頂上へ！',
    category: 'race',
    durationSec: 55,
    accentColor: '#ef4444',
    goalHint: '大玉坂・跳び箱・回転バー・ドアを抜けてゴール門を通過しよう',
  },
  {
    id: 'spinner_corridor',
    name: 'ぐるぐる扇風機・回転バー回廊',
    shortDesc: '強風扇風機・平均台・押し出し壁・登り坂を突破！',
    category: 'race',
    durationSec: 60,
    accentColor: '#0ea5e9',
    goalHint: '風と押し出し壁をかいくぐりゴール門を通過しよう',
  },
  {
    id: 'door_dash',
    name: '本物ドア・フェイクドアダッシュ',
    shortDesc: 'ドア迷路・ツイン回廊・最後の大玉坂の複合レース！',
    category: 'race',
    durationSec: 55,
    accentColor: '#f59e0b',
    goalHint: '本物ドアを見つけて迷路を抜けゴール門を通過しよう',
  },
  {
    id: 'jump_rope',
    name: '大縄・回転バー跳び',
    shortDesc: '迫る回転バーをジャンプとダイブで回避！',
    category: 'survival',
    durationSec: 45,
    accentColor: '#10b981',
    goalHint: '最後までステージに残ろう',
  },
  {
    id: 'vanishing_floor',
    name: '消える床',
    shortDesc: '人数連動の2〜3層六角形タイルで生き残れ！',
    category: 'survival',
    durationSec: 50,
    accentColor: '#ec4899',
    goalHint: '立ち止まらず六角形タイルへ飛び移ろう',
  },
  {
    id: 'color_floor',
    name: 'カラーフロア',
    shortDesc: '記号付き多色フロアで黒板のセーフカラーに乗ろう！',
    category: 'survival',
    durationSec: 50,
    accentColor: '#6366f1',
    goalHint: '黒板の色とマークを確認して素早く移動しよう',
  },
  {
    id: 'tail_tag',
    name: 'しっぽ争奪',
    shortDesc: '立体高台と障害物を駆使して1〜2本のしっぽを奪い合え！',
    category: 'battle',
    durationSec: 45,
    accentColor: '#f97316',
    goalHint: '終了時にしっぽ保持＆保持時間が長いほど高得点',
  },
];

export const COLOR_FLOOR_PALETTE = [
  { key: 'red', label: '赤', mark: '●', hex: '#ef4444' },
  { key: 'blue', label: '青', mark: '■', hex: '#3b82f6' },
  { key: 'yellow', label: '黄', mark: '▲', hex: '#eab308' },
  { key: 'green', label: '緑', mark: '◆', hex: '#22c55e' },
  { key: 'purple', label: '紫', mark: '★', hex: '#9333ea' },
  { key: 'orange', label: '橙', mark: '＋', hex: '#f97316' },
] as const;

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  forward: 'KeyW',
  backward: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  jump: 'Space',
  dive: 'ShiftLeft',
  grab: 'ControlLeft',
  toggleNames: 'Tab',
  emote1: 'Digit1',
  emote2: 'Digit2',
  emote3: 'Digit3',
  emote4: 'Digit4',
  menu: 'Escape',
};

export const DEFAULT_HOST_SETTINGS: HostSettings = {
  maxPlayers: 12,
  ruleMode: 'standard',
  totalRounds: 3,
  cpuCount: 7,
  cpuDifficulty: 'normal',
  cpuPersonalityMode: 'balanced',
  allowFreeChat: true,
  fallBehavior: 'checkpoint',
  goalBehavior: 'spectate',
  syncRateHz: 15,
};

export const DEFAULT_USER_SETTINGS: UserSettings = {
  nickname: 'プレイヤー',
  appearance: {
    headAccessory: 'kouhaku_cap',
    bodyType: 'blazer',
    color: '#ef4444',
  },
  controls: {
    bindings: { ...DEFAULT_KEY_BINDINGS },
    mouseSensitivity: 1.0,
    invertY: false,
    emoteSlots: ['wave', 'cheer', 'laugh', 'shock'],
  },
  audio: {
    bgmVolume: 0.42,
    seVolume: 0.65,
    bgmMuted: false,
    seMuted: false,
    masterMuted: false,
  },
  performance: {
    shadowQuality: 'high',
    renderScale: 1.0,
    reduceParticles: false,
  },
};

export const CPU_NAMES = [
  'アオイ',
  'ハルト',
  'メイ',
  'ユウト',
  'ヒナ',
  'ソウタ',
  'リン',
  'レン',
  'サクラ',
  'カイ',
  'ユイ',
  'タクミ',
  'コハル',
  'リク',
  'ツムギ',
  'ヤマト',
  'モモ',
  'ミナト',
  'アカリ',
];

export type NetMessage =
  | { type: 'hello'; player: Omit<PlayerInfo, 'joinOrder' | 'isHost' | 'score' | 'roundScore' | 'lastRank' | 'finished' | 'eliminated' | 'hasTail' | 'tailTime'> }
  | { type: 'room_state'; players: PlayerInfo[]; hostSettings: HostSettings; hostId: string; countdownSec: number | null }
  | { type: 'host_settings'; settings: HostSettings }
  | { type: 'countdown'; sec: number; minigameId: MinigameId; roundNumber: number }
  | { type: 'round_start'; minigameId: MinigameId; roundNumber: number; seed: number; totalRounds: number }
  | { type: 'pose'; pose: PlayerPoseState }
  | { type: 'pose_batch'; poses: PlayerPoseState[]; timeRemaining: number; safeColorIdx?: number }
  | { type: 'chat'; message: ChatMessage }
  | { type: 'emote'; playerId: string; emoteId: EmoteId }
  | { type: 'round_end'; results: RoundResultEntry[]; isFinal: boolean; players: PlayerInfo[] }
  | { type: 'return_lobby' }
  | { type: 'host_migrate'; newHostId: string }
  | { type: 'tail_steal'; thiefId: string; victimId: string }
  | { type: 'door_break'; doorIdx: number }
  | { type: 'kick_notice'; reason: string };
