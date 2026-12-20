export type AchievementCategory = 'overall' | 'minigame' | 'action';

export type AchievementId =
  | 'top_of_class'
  | 'perfect_attendance'
  | 'comeback_homerun'
  | 'point_hunter'
  | 'regular_face'
  | 'campus_star'
  | 'giant_ball_master'
  | 'slope_sprinter'
  | 'no_hit_corridor'
  | 'corridor_wind'
  | 'door_sniper'
  | 'door_rammer'
  | 'double_dutch_dancer'
  | 'clutch_landing'
  | 'floor_craftsman'
  | 'light_step'
  | 'color_sense'
  | 'chalkboard_check'
  | 'tail_thief'
  | 'escape_artist'
  | 'dive_royalty'
  | 'hold_master'
  | 'fashion_leader'
  | 'emote_lover'
  | 'chatterbox'
  | 'class_president'
  | 'solo_training'
  | 'with_the_chime'
  | 'big_rumble'
  | 'indomitable_spirit';

export interface AchievementDef {
  id: AchievementId;
  num: number;
  category: AchievementCategory;
  title: string;
  description: string;
  /** Target counter for progress bar (1 for single-event achievements) */
  target: number;
  unit?: string;
}

export interface AchievementEntryState {
  unlocked: boolean;
  unlockedAt?: number;
  progress: number;
}

export interface AchievementStoreState {
  version: 1;
  entries: Record<AchievementId, AchievementEntryState>;
  counters: {
    matchesCompleted: number;
    grabsPerformed: number;
    chatsSent: number;
    chimeQuickStarts: number;
  };
}

export const ACHIEVEMENT_STORAGE_KEY = 'campus_rumble_achievements_v1';

export const ACHIEVEMENT_CATALOG: AchievementDef[] = [
  // 成績・ポイント・総合系（6種）
  {
    id: 'top_of_class',
    num: 1,
    category: 'overall',
    title: '優等生（トップ・オブ・クラス）',
    description: '1試合終了時の総合ポイントランキングで1位になる',
    target: 1,
  },
  {
    id: 'perfect_attendance',
    num: 2,
    category: 'overall',
    title: '皆勤賞',
    description: '設定された全ラウンドを途中で抜けずに最後まで参加し切る',
    target: 1,
  },
  {
    id: 'comeback_homerun',
    num: 3,
    category: 'overall',
    title: '逆転満塁ホームラン',
    description: '1ラウンド目終了時点で6位以下から、最終ランキングで3位以内に入る',
    target: 1,
  },
  {
    id: 'point_hunter',
    num: 4,
    category: 'overall',
    title: 'ポイント・ハンター',
    description: '1試合の累計獲得ポイントが100pt以上になる',
    target: 100,
    unit: 'pt',
  },
  {
    id: 'regular_face',
    num: 5,
    category: 'overall',
    title: '常連組（おなじみの顔）',
    description: '試合を完了した回数が累計10回に到達する',
    target: 10,
    unit: '回',
  },
  {
    id: 'campus_star',
    num: 6,
    category: 'overall',
    title: '学園のスター',
    description: '試合を完了した回数が累計50回に到達する',
    target: 50,
    unit: '回',
  },

  // ミニゲーム別・特化系（14種）
  {
    id: 'giant_ball_master',
    num: 7,
    category: 'minigame',
    title: '大玉マスター',
    description: 'おっかけ大玉坂で、大玉にヒットされず0回のままゴールする',
    target: 1,
  },
  {
    id: 'slope_sprinter',
    num: 8,
    category: 'minigame',
    title: '坂道スプリンター',
    description: 'おっかけ大玉坂で1位でゴールする',
    target: 1,
  },
  {
    id: 'no_hit_corridor',
    num: 9,
    category: 'minigame',
    title: '無風地帯（ノーヒット回廊）',
    description: 'ぐるぐる扇風機・回転バー回廊で、風や回転バーに当たらず0回でゴールする',
    target: 1,
  },
  {
    id: 'corridor_wind',
    num: 10,
    category: 'minigame',
    title: '回廊の風',
    description: 'ぐるぐる扇風機・回転バー回廊で1位でゴールする',
    target: 1,
  },
  {
    id: 'door_sniper',
    num: 11,
    category: 'minigame',
    title: '一発看破（ドア・スナイパー）',
    description: '本物ドア・フェイクドアダッシュで、偽ドアに衝突せず0回でゴールする',
    target: 1,
  },
  {
    id: 'door_rammer',
    num: 12,
    category: 'minigame',
    title: '体当たり突破',
    description: '本物ドア・フェイクドアダッシュで、偽ドアに3回以上ぶつかってゴールする',
    target: 3,
    unit: '回',
  },
  {
    id: 'double_dutch_dancer',
    num: 13,
    category: 'minigame',
    title: 'ダブルダッチ・ダンサー',
    description: '大縄・回転バー跳びで、当たらず30秒連続生存（または20回連続回避）',
    target: 30,
    unit: '秒',
  },
  {
    id: 'clutch_landing',
    num: 14,
    category: 'minigame',
    title: 'ギリギリ着地',
    description: '大縄・回転バー跳びで、通過0.3秒以内のジャンプ回避を3回成功させる',
    target: 3,
    unit: '回',
  },
  {
    id: 'floor_craftsman',
    num: 15,
    category: 'minigame',
    title: '床職人（ラスト・ステップ）',
    description: '消える床で、ラウンド終了まで落下せずに生き残る',
    target: 1,
  },
  {
    id: 'light_step',
    num: 16,
    category: 'minigame',
    title: '軽やかステップ',
    description: '消える床で、同じパネルに2秒以上留まらず20秒生き残る',
    target: 20,
    unit: '秒',
  },
  {
    id: 'color_sense',
    num: 17,
    category: 'minigame',
    title: '色彩感覚バツグン',
    description: 'カラーフロアで、表示後1.5秒以内に正解へ移動するのを5回連続成功する',
    target: 5,
    unit: '回',
  },
  {
    id: 'chalkboard_check',
    num: 18,
    category: 'minigame',
    title: '黒板チェック完璧',
    description: 'カラーフロアで、床が消える残り1.0秒以内にセーフカラーへ駆け込んで生存する',
    target: 1,
  },
  {
    id: 'tail_thief',
    num: 19,
    category: 'minigame',
    title: 'しっぽ泥棒',
    description: 'しっぽ争奪で、1ラウンド中にしっぽを3回奪う',
    target: 3,
    unit: '回',
  },
  {
    id: 'escape_artist',
    num: 20,
    category: 'minigame',
    title: '逃げ切り名人',
    description: 'しっぽ争奪で、残り30秒以上からしっぽを獲得し終了まで保持する',
    target: 1,
  },

  // アクション・操作・学園ネタ系（10種）
  {
    id: 'dive_royalty',
    num: 21,
    category: 'action',
    title: 'ダイブ・クイーン／キング',
    description: '1試合中にダイブ（Shift）を20回実行する',
    target: 20,
    unit: '回',
  },
  {
    id: 'hold_master',
    num: 22,
    category: 'action',
    title: 'つかみ上手（ホールドマスター）',
    description: '掴み（Ctrl）で縁ぶら下がりや他プレイヤー掴みを累計15回行う',
    target: 15,
    unit: '回',
  },
  {
    id: 'fashion_leader',
    num: 23,
    category: 'action',
    title: 'おしゃれ番長（衣替え）',
    description: '見た目（頭アクセ・制服・色）を変更した状態で試合を1回完了する',
    target: 1,
  },
  {
    id: 'emote_lover',
    num: 24,
    category: 'action',
    title: 'エモート好き',
    description: '1試合中にエモート（1〜4）を合計10回再生する',
    target: 10,
    unit: '回',
  },
  {
    id: 'chatterbox',
    num: 25,
    category: 'action',
    title: 'おしゃべりさん',
    description: 'ロビーまたは試合中にチャットを累計5回送信する',
    target: 5,
    unit: '回',
  },
  {
    id: 'class_president',
    num: 26,
    category: 'action',
    title: '学級委員長（ホストデビュー）',
    description: '自分がホストのルームで試合を1回最後まで完了する',
    target: 1,
  },
  {
    id: 'solo_training',
    num: 27,
    category: 'action',
    title: 'ひとり特訓',
    description: '「一人で遊ぶ」モードで、1試合の総合ランキング1位を取る',
    target: 1,
  },
  {
    id: 'with_the_chime',
    num: 28,
    category: 'action',
    title: 'チャイムとともに',
    description: '試合開始後1.0秒以内に移動またはジャンプ入力するのを累計5回達成する',
    target: 5,
    unit: '回',
  },
  {
    id: 'big_rumble',
    num: 29,
    category: 'action',
    title: '大混戦',
    description: 'プレイヤーとCPU合わせて20人以上のルームで試合を1回完了する',
    target: 1,
  },
  {
    id: 'indomitable_spirit',
    num: 30,
    category: 'action',
    title: '不屈の精神',
    description: '1ラウンドで3回以上落下・被弾した後、5位以内（または20pt以上）を獲得する',
    target: 1,
  },
];

export const ACHIEVEMENT_MAP: Record<AchievementId, AchievementDef> = Object.fromEntries(
  ACHIEVEMENT_CATALOG.map((def) => [def.id, def])
) as Record<AchievementId, AchievementDef>;

export function createEmptyAchievementState(): AchievementStoreState {
  const entries = {} as Record<AchievementId, AchievementEntryState>;
  for (const def of ACHIEVEMENT_CATALOG) {
    entries[def.id] = { unlocked: false, progress: 0 };
  }
  return {
    version: 1,
    entries,
    counters: {
      matchesCompleted: 0,
      grabsPerformed: 0,
      chatsSent: 0,
      chimeQuickStarts: 0,
    },
  };
}

export function loadAchievementState(): AchievementStoreState {
  const base = createEmptyAchievementState();
  try {
    const raw = localStorage.getItem(ACHIEVEMENT_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<AchievementStoreState>;
    if (parsed.entries) {
      for (const def of ACHIEVEMENT_CATALOG) {
        const saved = parsed.entries[def.id];
        if (saved) {
          base.entries[def.id] = {
            unlocked: Boolean(saved.unlocked),
            unlockedAt: typeof saved.unlockedAt === 'number' ? saved.unlockedAt : undefined,
            progress: typeof saved.progress === 'number' ? Math.max(0, saved.progress) : 0,
          };
        }
      }
    }
    if (parsed.counters) {
      base.counters = {
        matchesCompleted: Math.max(0, Number(parsed.counters.matchesCompleted) || 0),
        grabsPerformed: Math.max(0, Number(parsed.counters.grabsPerformed) || 0),
        chatsSent: Math.max(0, Number(parsed.counters.chatsSent) || 0),
        chimeQuickStarts: Math.max(0, Number(parsed.counters.chimeQuickStarts) || 0),
      };
    }
    return base;
  } catch {
    return base;
  }
}

export function saveAchievementState(state: AchievementStoreState): void {
  try {
    localStorage.setItem(ACHIEVEMENT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

/**
 * Unlocks an achievement directly (idempotent). Returns newlyUnlocked if it flipped false -> true.
 */
export function unlockAchievement(
  state: AchievementStoreState,
  id: AchievementId,
  now = Date.now()
): { state: AchievementStoreState; newlyUnlocked: AchievementDef | null } {
  const def = ACHIEVEMENT_MAP[id];
  const prev = state.entries[id];
  if (!def || !prev || prev.unlocked) {
    return { state, newlyUnlocked: null };
  }
  const next: AchievementStoreState = {
    ...state,
    entries: {
      ...state.entries,
      [id]: {
        unlocked: true,
        unlockedAt: now,
        progress: Math.max(prev.progress, def.target),
      },
    },
  };
  return { state: next, newlyUnlocked: def };
}

/**
 * Updates progress monotonically (keeps best achieved value) and unlocks if target is reached.
 */
export function setAchievementProgress(
  state: AchievementStoreState,
  id: AchievementId,
  value: number,
  now = Date.now()
): { state: AchievementStoreState; newlyUnlocked: AchievementDef | null } {
  const def = ACHIEVEMENT_MAP[id];
  const prev = state.entries[id];
  if (!def || !prev) return { state, newlyUnlocked: null };
  const clamped = Math.max(0, Math.min(def.target, Math.floor(value)));
  const nextProgress = Math.max(prev.progress, clamped);
  const shouldUnlock = !prev.unlocked && value >= def.target;

  if (nextProgress === prev.progress && !shouldUnlock) {
    return { state, newlyUnlocked: null };
  }

  const next: AchievementStoreState = {
    ...state,
    entries: {
      ...state.entries,
      [id]: {
        unlocked: prev.unlocked || shouldUnlock,
        unlockedAt: prev.unlocked ? prev.unlockedAt : shouldUnlock ? now : undefined,
        progress: nextProgress,
      },
    },
  };
  return { state: next, newlyUnlocked: shouldUnlock ? def : null };
}

export function getAchievementSummary(state: AchievementStoreState): {
  unlockedCount: number;
  totalCount: number;
} {
  let unlockedCount = 0;
  for (const def of ACHIEVEMENT_CATALOG) {
    if (state.entries[def.id]?.unlocked) unlockedCount++;
  }
  return { unlockedCount, totalCount: ACHIEVEMENT_CATALOG.length };
}
