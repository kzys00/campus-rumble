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

export type HairStyle =
  | 'short'
  | 'bob'
  | 'twintails'
  | 'ponytail'
  | 'two_block'
  | 'mash'
  | 'curly'
  | 'long'
  | 'buzz';

export type ShoeStyle = 'uwabaki' | 'sneaker';
export type BackAccessory = 'none' | 'backpack' | 'randoseru' | 'school_bag';
export type NameTagStyle = 'none' | 'nameplate' | 'armband';
export type BottomHalfElimRule = 'off' | '2' | '3';

export type BodyType =
  | 'blazer'
  | 'blazer_open'
  | 'sailor'
  | 'gakuran'
  | 'gym'
  | 'jersey'
  | 'vest'
  | 'festival_tee'
  | 'happi';

export type MinigameId =
  | 'giant_ball'
  | 'spinner_corridor'
  | 'door_dash'
  | 'jump_rope'
  | 'vanishing_floor'
  | 'color_floor'
  | 'tail_tag'
  | 'seesaw_court'
  | 'blackboard_sprint'
  | 'slippery_hallway'
  | 'hula_relay'
  | 'dodgeball_cannon'
  | 'wobbly_desks'
  | 'musical_chairs'
  | 'area_tug'
  | 'hoop_jump'
  | 'tamaire_dash'
  | 'memory_catch'
  | 'balloon_pop'
  | 'summit_flag';

export type MinigameCategory = 'race' | 'survival' | 'battle' | 'score';

export type Difficulty = 'easy' | 'normal' | 'hard' | 'oni';
export type RuleMode = 'standard' | 'race_only' | 'survival_only';
export type FallBehavior = 'checkpoint' | 'start';
export type GoalBehavior = 'spectate' | 'free_roam';

export const DIFFICULTY_META: Record<Difficulty, { label: string; desc: string }> = {
  easy: { label: 'やさしい', desc: '反応がゆったりで初心者向け' },
  normal: { label: 'ふつう', desc: 'ほどよい手ごたえの標準設定' },
  hard: { label: 'むずかしい', desc: 'ギミック回避と妨害が鋭い' },
  oni: { label: 'おに', desc: '超反応・高精度の最難関CPU' },
};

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
  hairStyle?: HairStyle;
  hairColor?: string;
  uniformColor?: string;
  shoeStyle?: ShoeStyle;
  backAccessory?: BackAccessory;
  nameTag?: NameTagStyle;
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
  totalRounds: number; // 1..20
  cpuCount: number; // 0..29 (human + cpu <= maxPlayers)
  cpuDifficulty: Difficulty;
  cpuPersonalityMode?: CpuPersonalityMode;
  bottomHalfElimRule?: BottomHalfElimRule;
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
  strikeCount?: number;
  outOfTournament?: boolean;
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
  myMiniScore?: number;
  carryingBall?: boolean;
  musicActive?: boolean;
  chairsLeft?: number;
  promptLabel?: string;
  promptMark?: string;
  promptHex?: string;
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
  appearance?: AppearanceConfig;
  strikeCount?: number;
  eliminatedThisRound?: boolean;
  isOutOfTournament?: boolean;
}

export const HEAD_ACCESSORY_OPTIONS: Array<{ id: HeadAccessory; label: string }> = [
  { id: 'kouhaku_cap', label: '紅白帽' },
  { id: 'hachimaki', label: '鉢巻き' },
  { id: 'school_cap', label: '学生帽' },
  { id: 'glasses', label: 'メガネ' },
  { id: 'hairpin', label: 'ヘアピン' },
  { id: 'none', label: 'なし' },
];

export const HAIR_STYLE_OPTIONS: Array<{ id: HairStyle; label: string }> = [
  { id: 'short', label: 'ショート' },
  { id: 'bob', label: 'ボブ' },
  { id: 'twintails', label: 'ツインテール' },
  { id: 'ponytail', label: 'ポニーテール' },
  { id: 'two_block', label: 'ツーブロック' },
  { id: 'mash', label: 'マッシュ' },
  { id: 'curly', label: 'くせ毛' },
  { id: 'long', label: 'ロング' },
  { id: 'buzz', label: 'スポーツ刈り' },
];

export const HAIR_COLOR_SWATCHES: Array<{ hex: string; label: string }> = [
  { hex: '#3b2c26', label: 'ダークブラウン' },
  { hex: '#1e1b18', label: '黒髪' },
  { hex: '#7c4a2d', label: 'チェスナット' },
  { hex: '#d4a359', label: 'ハニーブロンド' },
  { hex: '#c04851', label: 'ルビーレッド' },
  { hex: '#3b5998', label: 'インディゴ' },
  { hex: '#94a3b8', label: 'シルバー' },
  { hex: '#db7093', label: 'チェリーピンク' },
];

export const UNIFORM_COLOR_SWATCHES: Array<{ hex: string; label: string }> = [
  { hex: '', label: 'おまかせ' },
  { hex: '#1e3a5f', label: 'ネイビー' },
  { hex: '#1f2937', label: 'チャコール' },
  { hex: '#4b5563', label: 'グレー' },
  { hex: '#6d4c41', label: 'キャメル茶' },
  { hex: '#f8fafc', label: 'オフホワイト' },
  { hex: '#991b1b', label: 'エンジ' },
  { hex: '#14532d', label: 'フォレスト' },
];

export const SHOE_STYLE_OPTIONS: Array<{ id: ShoeStyle; label: string }> = [
  { id: 'uwabaki', label: '上履き' },
  { id: 'sneaker', label: 'スニーカー' },
];

export const BACK_ACCESSORY_OPTIONS: Array<{ id: BackAccessory; label: string }> = [
  { id: 'none', label: 'なし' },
  { id: 'backpack', label: 'リュック' },
  { id: 'randoseru', label: 'ランドセル' },
  { id: 'school_bag', label: 'スクールバッグ' },
];

export const NAME_TAG_OPTIONS: Array<{ id: NameTagStyle; label: string }> = [
  { id: 'none', label: 'なし' },
  { id: 'nameplate', label: '名札' },
  { id: 'armband', label: '腕章' },
];

export const BODY_TYPE_OPTIONS: Array<{ id: BodyType; label: string; sub: string }> = [
  { id: 'blazer', label: 'ブレザー(閉)', sub: 'きっちり王道スタイル' },
  { id: 'blazer_open', label: 'ブレザー(開)', sub: 'ラフな着崩しスタイル' },
  { id: 'sailor', label: 'セーラー服', sub: 'リボンカラー連動' },
  { id: 'gakuran', label: '学ラン', sub: '金ボタンと詰襟' },
  { id: 'gym', label: '体操服', sub: '半袖ライン＆鉢巻き連動' },
  { id: 'jersey', label: '長袖ジャージ', sub: 'スポーティな袖ライン' },
  { id: 'vest', label: 'ベスト重ね着', sub: 'シャツ＋ニットベスト' },
  { id: 'festival_tee', label: '文化祭Tシャツ', sub: 'おそろいクラスT風' },
  { id: 'happi', label: '応援団ハッピ', sub: '祭りの法被＆帯アクセント' },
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
  {
    id: 'seesaw_court',
    name: 'シーソー渡りコート',
    shortDesc: '体重で傾く巨大シーソー橋を渡り切れ！',
    category: 'race',
    durationSec: 55,
    accentColor: '#0284c7',
    goalHint: '傾きを見極めてバランスよくゴール門を目指そう',
  },
  {
    id: 'blackboard_sprint',
    name: '黒板消しダッシュ',
    shortDesc: '横移動する黒板消しトラップをかいくぐれ！',
    category: 'race',
    durationSec: 55,
    accentColor: '#16a34a',
    goalHint: '押し出しバーの隙間を抜けてゴールしよう',
  },
  {
    id: 'slippery_hallway',
    name: 'つるつる廊下スライダー',
    shortDesc: 'ワックス掛けした廊下で加速＆カーブを制覇！',
    category: 'race',
    durationSec: 50,
    accentColor: '#06b6d4',
    goalHint: '滑る床の慣性を読んでゴールへ駆け抜けよう',
  },
  {
    id: 'hula_relay',
    name: 'フラフープ障害物リレー',
    shortDesc: '回転リングとハードルを飛び越えて走れ！',
    category: 'race',
    durationSec: 55,
    accentColor: '#ec4899',
    goalHint: 'タイミングよくジャンプ＆ダイブで突破しよう',
  },
  {
    id: 'dodgeball_cannon',
    name: 'ドッジボール回避アリーナ',
    shortDesc: '四方から飛ぶ巨大ボールを避けて生き残れ！',
    category: 'survival',
    durationSec: 45,
    accentColor: '#dc2626',
    goalHint: 'ボールの弾道を見て最後までコートに残ろう',
  },
  {
    id: 'wobbly_desks',
    name: 'ぐらぐら机タワー',
    shortDesc: '乗ると落ちる机の上を渡り歩いてサバイバル！',
    category: 'survival',
    durationSec: 50,
    accentColor: '#b45309',
    goalHint: '落ちない机を探して動き続けよう',
  },
  {
    id: 'musical_chairs',
    name: 'イス取りロワイヤル',
    shortDesc: '音楽が止まったら光るイスへ飛び込め！',
    category: 'survival',
    durationSec: 55,
    accentColor: '#eab308',
    goalHint: '音楽停止の合図で空いているイスに着席しよう',
  },
  {
    id: 'area_tug',
    name: '陣取りサークル合戦',
    shortDesc: '中央の陣地を守ってポイントを重ねろ！',
    category: 'score',
    durationSec: 45,
    accentColor: '#7c3aed',
    goalHint: '光る円内に滞在するとポイントがどんどん加算',
  },
  {
    id: 'hoop_jump',
    name: 'ジャンプフープ得点戦',
    shortDesc: '宙に浮かぶリングをくぐってスコア稼ぎ！',
    category: 'score',
    durationSec: 45,
    accentColor: '#2563eb',
    goalHint: '金リングは3点！たくさんくぐって高得点を目指そう',
  },
  {
    id: 'tamaire_dash',
    name: '玉入れダッシュ',
    shortDesc: '紅白玉を拾って中央のカゴへ運び込め！',
    category: 'score',
    durationSec: 50,
    accentColor: '#f43f5e',
    goalHint: '床の玉に触れて拾い、中央のカゴへダッシュ',
  },
  {
    id: 'memory_catch',
    name: 'パネルおぼえゲーム',
    shortDesc: '黒板のお題と同じ絵柄タイルへ駆け込め！',
    category: 'survival',
    durationSec: 50,
    accentColor: '#0d9488',
    goalHint: 'お題以外のパネルは消えて落下！素早く移動しよう',
  },
  {
    id: 'balloon_pop',
    name: 'バルーンフロア崩し',
    shortDesc: '乗ると割れる風船床で最後の一人になれ！',
    category: 'survival',
    durationSec: 45,
    accentColor: '#e879f9',
    goalHint: '割れかけた風船から素早く飛び移ろう',
  },
  {
    id: 'summit_flag',
    name: '山頂フラッグ争奪レース',
    shortDesc: 'らせん状の登り坂を駆け上がり頂上の旗を掴め！',
    category: 'race',
    durationSec: 60,
    accentColor: '#f59e0b',
    goalHint: '回転バーを避けて最上段のゴール門を目指そう',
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

export const MEMORY_CATCH_ITEMS = [
  { key: 'apple', label: 'りんご', mark: '🍎', hex: '#ef4444' },
  { key: 'note', label: 'おんぷ', mark: '♪', hex: '#3b82f6' },
  { key: 'star', label: 'スター', mark: '★', hex: '#eab308' },
  { key: 'clover', label: 'クローバー', mark: '♣', hex: '#22c55e' },
  { key: 'heart', label: 'ハート', mark: '♥', hex: '#ec4899' },
  { key: 'book', label: 'ノート', mark: '■', hex: '#8b5cf6' },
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
  bottomHalfElimRule: 'off',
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
    hairStyle: 'short',
    hairColor: '#3b2c26',
    uniformColor: '',
    shoeStyle: 'uwabaki',
    backAccessory: 'none',
    nameTag: 'none',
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
