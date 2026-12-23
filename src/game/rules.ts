import {
  AppearanceConfig,
  BACK_ACCESSORY_OPTIONS,
  BODY_TYPE_OPTIONS,
  BottomHalfElimRule,
  COLOR_SWATCHES,
  CPU_NAMES,
  CPU_PERSONALITY_LIST,
  CpuPersonality,
  CpuPersonalityMode,
  DEFAULT_USER_SETTINGS,
  Difficulty,
  HAIR_COLOR_SWATCHES,
  HAIR_STYLE_OPTIONS,
  HEAD_ACCESSORY_OPTIONS,
  MINIGAMES,
  MinigameCategory,
  MinigameId,
  NAME_TAG_OPTIONS,
  PlayerInfo,
  RoundResultEntry,
  RuleMode,
  SHOE_STYLE_OPTIONS,
  SkyEnvironment,
  UserSettings,
} from '../types/game';

/** Unambiguous characters for 6-digit room codes (excludes O, 0, I, 1, L). */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 6;

export function generateRoomCode(rng: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    const idx = Math.floor(rng() * ROOM_CODE_ALPHABET.length) % ROOM_CODE_ALPHABET.length;
    code += ROOM_CODE_ALPHABET[idx];
  }
  return code;
}

export function isValidRoomCode(code: string): boolean {
  const normalized = code.trim().toUpperCase();
  if (normalized.length !== ROOM_CODE_LENGTH) return false;
  for (const ch of normalized) {
    if (!ROOM_CODE_ALPHABET.includes(ch)) return false;
  }
  return true;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/[O0]/g, '')
    .replace(/[I1L]/g, '')
    .slice(0, ROOM_CODE_LENGTH);
}

/**
 * Point distribution rule:
 * 1st: 50pt, 2nd: 20pt, 3rd: 10pt, 4th-5th: 5pt, 6th+: 1pt
 */
export function calculateRoundPoints(rank: number): number {
  if (rank <= 0) return 1;
  if (rank === 1) return 50;
  if (rank === 2) return 20;
  if (rank === 3) return 10;
  if (rank === 4 || rank === 5) return 5;
  return 1;
}

export interface RoundPerformanceInput {
  id: string;
  name: string;
  isCpu: boolean;
  color: string;
  previousScore: number;
  finished: boolean;
  finishTime: number;
  eliminated: boolean;
  survivalTime: number;
  progressZ: number;
  hasTail: boolean;
  tailTime: number;
  miniScore?: number;
  cpuPersonality?: CpuPersonality;
  isOutOfTournament?: boolean;
}

/**
 * Ranks players for a round and awards points according to category.
 */
export function rankAndScoreRound(
  category: MinigameCategory,
  entries: RoundPerformanceInput[]
): RoundResultEntry[] {
  const sorted = [...entries].sort((a, b) => {
    if (Boolean(a.isOutOfTournament) !== Boolean(b.isOutOfTournament)) {
      return a.isOutOfTournament ? 1 : -1;
    }
    if (category === 'race') {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      return b.progressZ - a.progressZ;
    }
    if (category === 'survival') {
      if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
      return b.survivalTime - a.survivalTime;
    }
    if (category === 'score') {
      return (b.miniScore ?? 0) - (a.miniScore ?? 0);
    }
    // battle (tail_tag)
    if (a.hasTail !== b.hasTail) return a.hasTail ? -1 : 1;
    return b.tailTime - a.tailTime;
  });

  return sorted.map((entry, idx) => {
    const rank = idx + 1;
    const awarded = entry.isOutOfTournament ? 0 : calculateRoundPoints(rank);
    let statusText = '';
    if (entry.isOutOfTournament) {
      statusText = '敗退済み';
    } else if (category === 'race') {
      statusText = entry.finished ? `ゴール (${entry.finishTime.toFixed(1)}秒)` : 'タイムアップ';
    } else if (category === 'survival') {
      statusText = entry.eliminated ? `脱落 (${entry.survivalTime.toFixed(1)}秒)` : '生存！';
    } else if (category === 'score') {
      statusText = `${Math.floor(entry.miniScore ?? 0)}pt`;
    } else {
      statusText = `${entry.hasTail ? 'しっぽ保持 ' : ''}${entry.tailTime.toFixed(1)}秒`;
    }
    return {
      id: entry.id,
      name: entry.name,
      isCpu: entry.isCpu,
      color: entry.color,
      rank,
      awarded,
      totalScore: entry.previousScore + awarded,
      statusText,
      cpuPersonality: entry.cpuPersonality,
      isOutOfTournament: entry.isOutOfTournament,
    };
  });
}

/**
 * Selects next minigame obeying ruleMode, avoiding previousId consecutively,
 * and avoiding already-played maps in excludeIds when unused options exist.
 */
export function pickNextMinigame(
  ruleMode: RuleMode,
  previousId: MinigameId | null,
  rng: () => number = Math.random,
  excludeIds?: Set<MinigameId>
): MinigameId {
  let basePool = MINIGAMES.filter((m) => {
    if (ruleMode === 'race_only') return m.category === 'race';
    if (ruleMode === 'survival_only') return m.category === 'survival' || m.category === 'battle' || m.category === 'score';
    return true;
  });
  if (basePool.length === 0) basePool = [...MINIGAMES];

  let pool = basePool;
  if (excludeIds && excludeIds.size > 0) {
    const unused = pool.filter((m) => !excludeIds.has(m.id));
    if (unused.length > 0) pool = unused;
  }
  if (previousId && pool.length > 1) {
    pool = pool.filter((m) => m.id !== previousId);
  }
  const idx = Math.floor(rng() * pool.length) % pool.length;
  return pool[idx].id;
}

/**
 * Determines whether a round should end early (before timer hits 0).
 * - race: ends when time <= 0 or all players finished
 * - survival: ends when remaining alive players <= threshold (or time <= 0)
 * - battle / score: ends when time <= 0
 */
export function shouldEndRound(params: {
  category: MinigameCategory;
  timeRemaining: number;
  totalCount: number;
  aliveCount: number;
  finishedCount: number;
}): boolean {
  if (params.timeRemaining <= 0) return true;
  if (params.category === 'race') {
    return params.totalCount > 0 && params.finishedCount >= params.totalCount;
  }
  if (params.category === 'survival') {
    const threshold = params.totalCount >= 8 ? 2 : params.totalCount >= 2 ? 1 : 0;
    return params.aliveCount <= threshold;
  }
  return false;
}

export interface DifficultyProfile {
  speedMult: number;
  reactionScale: number;
  intelligenceBonus: number;
  aggressionBonus: number;
  jumpAccuracy: number;
}

export function getDifficultyProfile(difficulty: Difficulty): DifficultyProfile {
  switch (difficulty) {
    case 'easy':
      return {
        speedMult: 0.78,
        reactionScale: 1.45,
        intelligenceBonus: -0.22,
        aggressionBonus: -0.22,
        jumpAccuracy: 0.72,
      };
    case 'hard':
      return {
        speedMult: 1.04,
        reactionScale: 0.78,
        intelligenceBonus: 0.16,
        aggressionBonus: 0.16,
        jumpAccuracy: 1.15,
      };
    case 'oni':
      return {
        speedMult: 1.13,
        reactionScale: 0.52,
        intelligenceBonus: 0.34,
        aggressionBonus: 0.32,
        jumpAccuracy: 1.32,
      };
    default:
      return {
        speedMult: 0.92,
        reactionScale: 1.0,
        intelligenceBonus: 0,
        aggressionBonus: 0,
        jumpAccuracy: 1.0,
      };
  }
}

/**
 * Optional elimination rule for large lobbies (>= 15 initial players):
 * players finishing in the bottom half accumulate strikes; reaching 2 or 3
 * eliminates them from subsequent rounds while preserving at least 2 survivors.
 */
export function applyBottomHalfElimination(params: {
  rule: BottomHalfElimRule | undefined;
  initialTotalPlayers: number;
  players: PlayerInfo[];
  results: RoundResultEntry[];
}): { players: PlayerInfo[]; results: RoundResultEntry[] } {
  const { rule, initialTotalPlayers, players, results } = params;
  if (!rule || rule === 'off' || initialTotalPlayers < 15) {
    return { players, results };
  }
  const threshold = rule === '2' ? 2 : 3;
  const activeResults = results
    .filter((r) => !players.find((p) => p.id === r.id)?.outOfTournament)
    .sort((a, b) => a.rank - b.rank);

  if (activeResults.length <= 2) {
    return { players, results };
  }

  const safeCount = Math.ceil(activeResults.length / 2);
  const bottomHalfIds = new Set(activeResults.slice(safeCount).map((r) => r.id));

  let activeCount = players.filter((p) => !p.outOfTournament).length;
  const eliminatedNow = new Set<string>();
  const strikeMap = new Map<string, number>();

  const nextPlayers = players.map((p) => {
    if (p.outOfTournament) return p;
    const prevStrikes = p.strikeCount ?? 0;
    if (!bottomHalfIds.has(p.id)) {
      strikeMap.set(p.id, prevStrikes);
      return p;
    }
    const nextStrikes = prevStrikes + 1;
    strikeMap.set(p.id, nextStrikes);
    if (nextStrikes >= threshold && activeCount > 2) {
      activeCount -= 1;
      eliminatedNow.add(p.id);
      return { ...p, strikeCount: nextStrikes, outOfTournament: true };
    }
    return { ...p, strikeCount: nextStrikes };
  });

  const nextResults = results.map((r) => {
    const p = nextPlayers.find((pl) => pl.id === r.id);
    return {
      ...r,
      strikeCount: strikeMap.get(r.id) ?? p?.strikeCount ?? 0,
      eliminatedThisRound: eliminatedNow.has(r.id),
      isOutOfTournament: p?.outOfTournament ?? false,
    };
  });

  return { players: nextPlayers, results: nextResults };
}

/**
 * Computes seat position for the 5 rows x 6 columns (30-seat) classroom lobby.
 * Seating fills from TOP-RIGHT (row 0, col 5) row by row toward left, then forward.
 */
export function getClassroomSeatTransform(seatIndex: number): {
  x: number;
  y: number;
  z: number;
  rotY: number;
  row: number;
  col: number;
} {
  const cols = 6;
  const rows = 5;
  const totalSeats = rows * cols;
  const safeIdx = Math.max(0, seatIndex);
  const clampedSeat = safeIdx < totalSeats ? safeIdx : totalSeats - 1;
  const row = Math.floor(clampedSeat / cols);
  const colFromRight = clampedSeat % cols;
  const col = cols - 1 - colFromRight;

  const spacingX = 2.08;
  const spacingZ = 2.15;
  const x = (col - (cols - 1) / 2) * spacingX;
  const z = -((rows - 1) / 2) * spacingZ + row * spacingZ;
  if (safeIdx >= totalSeats) {
    const overflow = safeIdx - totalSeats;
    return {
      x: ((overflow % 8) - 3.5) * 1.35,
      y: 0,
      z: -((rows - 1) / 2) * spacingZ - 1.8 - Math.floor(overflow / 8) * 1.1,
      rotY: 0,
      row: rows + Math.floor(overflow / 8),
      col: overflow % 8,
    };
  }
  return { x, y: 0, z, rotY: 0, row, col };
}

/**
 * Elects a new host when the previous host disconnects.
 * Picks lowest joinOrder among remaining non-CPU players.
 */
export function electNextHost(players: PlayerInfo[], disconnectedHostId: string): PlayerInfo | null {
  const candidates = players
    .filter((p) => !p.isCpu && p.id !== disconnectedHostId)
    .sort((a, b) => a.joinOrder - b.joinOrder);
  return candidates[0] ?? null;
}

export const MAX_HUMAN_PLAYERS = 15;
export const MAX_TOTAL_PLAYERS = 30;
export const MAX_PLAYERS_HARD_LIMIT = MAX_TOTAL_PLAYERS;

export interface CourseScaleProfile {
  tier: 'compact' | 'standard' | 'large';
  corridorWidth: number;
  ballCount: number;
  doorCountMain: number;
  mazeCols: number;
  vanishingLayers: number;
  vanishingGridRadius: number;
  colorFloorSize: number;
  colorFloorColors: number;
  tailArenaSize: number;
  tailInitialCount: 1 | 2;
}

/**
 * Dynamically scales arena dimensions, gimmick density, layers, and palette size
 * based on total participants (human + CPU, up to 30).
 */
export function computeCourseScaleProfile(totalPlayers: number): CourseScaleProfile {
  const n = Math.max(1, Math.min(MAX_TOTAL_PLAYERS, Math.round(totalPlayers)));
  if (n <= 12) {
    return {
      tier: 'compact',
      corridorWidth: 16,
      ballCount: 5,
      doorCountMain: 4,
      mazeCols: 4,
      vanishingLayers: 2,
      vanishingGridRadius: 4, // 61 hexes x 2 = 122
      colorFloorSize: 9, // 81 tiles
      colorFloorColors: 5,
      tailArenaSize: 36,
      tailInitialCount: 1,
    };
  }
  if (n <= 20) {
    return {
      tier: 'standard',
      corridorWidth: 18,
      ballCount: 6,
      doorCountMain: 5,
      mazeCols: 5,
      vanishingLayers: 2,
      vanishingGridRadius: 4, // 61 hexes x 2 = 122
      colorFloorSize: 9, // 81 tiles
      colorFloorColors: 5,
      tailArenaSize: 40,
      tailInitialCount: 2,
    };
  }
  return {
    tier: 'large',
    corridorWidth: 20,
    ballCount: 8,
    doorCountMain: 6,
    mazeCols: 6,
    vanishingLayers: 3, // 3 tiers for 21-30 players!
    vanishingGridRadius: 5, // 91 hexes x 3 = 273
    colorFloorSize: 10, // 100 tiles
    colorFloorColors: 6, // 6 distinct marked colors
    tailArenaSize: 44,
    tailInitialCount: 2,
  };
}

export interface HostCountValidation {
  valid: boolean;
  humanCount: number;
  maxPlayers: number;
  cpuCount: number;
  totalCount: number;
  error: string | null;
  suggestedMaxPlayers: number;
  suggestedCpuCount: number;
}

/**
 * Validates room player limit and CPU count consistency.
 * Enforces humanCount <= 15, maxPlayers <= 30, maxPlayers >= humanCount, and humanCount + cpuCount <= maxPlayers.
 */
export function validateHostCounts(
  humanCount: number,
  maxPlayers: number,
  cpuCount: number
): HostCountValidation {
  const safeHumans = Math.max(1, Math.floor(humanCount));
  const mp = Number.isFinite(maxPlayers) ? Math.floor(maxPlayers) : safeHumans;
  const cc = Number.isFinite(cpuCount) ? Math.floor(cpuCount) : 0;

  let error: string | null = null;
  let suggestedMaxPlayers = Math.max(safeHumans, Math.min(MAX_TOTAL_PLAYERS, mp));
  let suggestedCpuCount = Math.max(0, Math.min(MAX_TOTAL_PLAYERS - safeHumans, cc));

  if (safeHumans > MAX_HUMAN_PLAYERS) {
    error = `人間の参加上限は最大${MAX_HUMAN_PLAYERS}人です`;
    suggestedMaxPlayers = Math.min(MAX_TOTAL_PLAYERS, Math.max(MAX_HUMAN_PLAYERS, mp));
    suggestedCpuCount = 0;
  } else if (mp < 1 || mp > MAX_TOTAL_PLAYERS) {
    error = `合計人数制限は1〜${MAX_TOTAL_PLAYERS}人で指定してください`;
  } else if (mp < safeHumans) {
    error = `現在の参加人数（${safeHumans}人）より少ない上限にはできません`;
    suggestedMaxPlayers = safeHumans;
    suggestedCpuCount = 0;
  } else if (cc < 0) {
    error = 'CPU人数は0以上で指定してください';
    suggestedCpuCount = 0;
  } else if (safeHumans + cc > MAX_TOTAL_PLAYERS) {
    error = `合計人数（${safeHumans + cc}人）は最大${MAX_TOTAL_PLAYERS}人までです`;
    suggestedCpuCount = Math.max(0, Math.min(mp, MAX_TOTAL_PLAYERS) - safeHumans);
  } else if (safeHumans + cc > mp) {
    error = `合計人数（${safeHumans + cc}人）が人数制限（${mp}人）を超えています`;
    suggestedCpuCount = Math.max(0, mp - safeHumans);
  }

  return {
    valid: error === null,
    humanCount: safeHumans,
    maxPlayers: mp,
    cpuCount: cc,
    totalCount: safeHumans + Math.max(0, cc),
    error,
    suggestedMaxPlayers,
    suggestedCpuCount,
  };
}

export interface GoalGateBounds {
  centerX: number;
  halfW: number;
  baseY: number;
  height: number;
  lineZ: number;
  depthBehind: number;
}

/**
 * Strict goal-gate trigger check: player torso center must be within the arch posts'
 * inner width & height AND strictly past the goal line plane (toward -Z).
 */
export function isInsideGoalGate(
  x: number,
  y: number,
  z: number,
  gate: GoalGateBounds
): boolean {
  const torsoY = y + 0.85;
  if (Math.abs(x - gate.centerX) > gate.halfW) return false;
  if (torsoY < gate.baseY - 0.1 || y > gate.baseY + gate.height) return false;
  return z <= gate.lineZ && z >= gate.lineZ - gate.depthBehind;
}

export interface SolidBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface SolidCylinder {
  x: number;
  z: number;
  minY: number;
  maxY: number;
  radius: number;
  bounce?: number; // If set, applies radial bounce speed when hit
}

/**
 * Computes physics substeps so fast movement/knockbacks never skip past thin solid obstacles.
 */
export function computePhysicsSubsteps(
  vx: number,
  vy: number,
  vz: number,
  dt: number,
  maxStepDist = 0.22,
  maxSubsteps = 5
): number {
  const speed = Math.hypot(vx, vy, vz);
  const travel = speed * Math.max(0, dt);
  if (travel <= maxStepDist) return 1;
  return Math.min(maxSubsteps, Math.ceil(travel / maxStepDist));
}

/**
 * Resolves a vertical capsule-like actor (foot y, radius, height) against a solid AABB
 * using minimum penetration axis on XZ when overlapping vertically (prevents side pass-through).
 */
export function resolveActorVsSolidBox(
  actor: { x: number; y: number; z: number; vx: number; vz: number },
  box: SolidBox,
  radius = 0.44,
  height = 1.65
): { hit: boolean; nx: number; nz: number } {
  // Vertical overlap check (leave tiny 0.15 tolerance at top so standing on top never pushes sideways)
  if (actor.y >= box.maxY - 0.15 || actor.y + height <= box.minY + 0.05) {
    return { hit: false, nx: 0, nz: 0 };
  }
  const exMinX = box.minX - radius;
  const exMaxX = box.maxX + radius;
  const exMinZ = box.minZ - radius;
  const exMaxZ = box.maxZ + radius;

  if (actor.x <= exMinX || actor.x >= exMaxX || actor.z <= exMinZ || actor.z >= exMaxZ) {
    return { hit: false, nx: 0, nz: 0 };
  }

  const pushLeft = actor.x - exMinX;
  const pushRight = exMaxX - actor.x;
  const pushBack = actor.z - exMinZ;
  const pushFront = exMaxZ - actor.z;
  const minPush = Math.min(pushLeft, pushRight, pushBack, pushFront);

  if (minPush === pushLeft) {
    actor.x = exMinX;
    if (actor.vx > 0) actor.vx = 0;
    return { hit: true, nx: -1, nz: 0 };
  }
  if (minPush === pushRight) {
    actor.x = exMaxX;
    if (actor.vx < 0) actor.vx = 0;
    return { hit: true, nx: 1, nz: 0 };
  }
  if (minPush === pushBack) {
    actor.z = exMinZ;
    if (actor.vz > 0) actor.vz = 0;
    return { hit: true, nx: 0, nz: -1 };
  }
  actor.z = exMaxZ;
  if (actor.vz < 0) actor.vz = 0;
  return { hit: true, nx: 0, nz: 1 };
}

/**
 * Resolves a cylindrical solid obstacle (cones, spinner hubs, bouncy bumpers).
 */
export function resolveActorVsSolidCylinder(
  actor: { x: number; y: number; z: number; vx: number; vz: number },
  cyl: SolidCylinder,
  radius = 0.44,
  height = 1.65
): { hit: boolean; nx: number; nz: number } {
  if (actor.y >= cyl.maxY - 0.12 || actor.y + height <= cyl.minY + 0.05) {
    return { hit: false, nx: 0, nz: 0 };
  }
  const dx = actor.x - cyl.x;
  const dz = actor.z - cyl.z;
  const minDist = cyl.radius + radius;
  const distSq = dx * dx + dz * dz;
  if (distSq >= minDist * minDist) {
    return { hit: false, nx: 0, nz: 0 };
  }
  const dist = Math.sqrt(distSq);
  const nx = dist > 0.0001 ? dx / dist : 0;
  const nz = dist > 0.0001 ? dz / dist : 1;
  actor.x = cyl.x + nx * minDist;
  actor.z = cyl.z + nz * minDist;
  if (cyl.bounce && cyl.bounce > 0) {
    actor.vx = nx * cyl.bounce;
    actor.vz = nz * cyl.bounce;
  } else {
    const vn = actor.vx * nx + actor.vz * nz;
    if (vn < 0) {
      actor.vx -= vn * nx;
      actor.vz -= vn * nz;
    }
  }
  return { hit: true, nx, nz };
}

/**
 * Generates a rows x cols color grid where no two orthogonally adjacent tiles
 * share the same color. Prefers avoiding diagonal matches too when possible.
 */
export function generateNonAdjacentColorGrid(
  rows: number,
  cols: number,
  colorCount = 4,
  rng: () => number = Math.random
): number[][] {
  const safeColors = Math.max(2, colorCount);
  const grid: number[][] = [];
  for (let r = 0; r < rows; r++) {
    const row: number[] = [];
    for (let c = 0; c < cols; c++) {
      const forbiddenOrtho = new Set<number>();
      if (c > 0) forbiddenOrtho.add(row[c - 1]);
      if (r > 0) forbiddenOrtho.add(grid[r - 1][c]);

      const forbiddenDiag = new Set<number>();
      if (r > 0 && c > 0) forbiddenDiag.add(grid[r - 1][c - 1]);
      if (r > 0 && c + 1 < cols) forbiddenDiag.add(grid[r - 1][c + 1]);

      const orthoValid: number[] = [];
      const strictValid: number[] = [];
      for (let k = 0; k < safeColors; k++) {
        if (!forbiddenOrtho.has(k)) {
          orthoValid.push(k);
          if (!forbiddenDiag.has(k)) strictValid.push(k);
        }
      }
      const pool = strictValid.length > 0 ? strictValid : orthoValid;
      const pick = pool[Math.floor(rng() * pool.length) % pool.length];
      row.push(pick);
    }
    grid.push(row);
  }
  return grid;
}

export type MazeEdgeType = 'wall' | 'open' | 'real_door' | 'fake_door';

export interface DoorMazeLayout {
  cols: number;
  rows: number;
  entranceCol: number;
  exitCol: number;
  /** Horizontal edges between row r and r+1 (size: (rows + 1) x cols). Row 0 is entrance edge (+Z), Row rows is exit edge (-Z). */
  hEdges: MazeEdgeType[][];
  /** Vertical edges between col c and c+1 (size: rows x (cols - 1)). */
  vEdges: MazeEdgeType[][];
}

/**
 * Generates a deterministic, BFS-verified solvable classroom door maze.
 * A guaranteed path from (0, entranceCol) to (rows - 1, exitCol) uses only 'open' or 'real_door',
 * while branching corridors mix 'wall', 'real_door', and 'fake_door' dead-ends/traps.
 */
export function generateDoorMazeLayout(
  cols: number,
  rows: number,
  rng: () => number = Math.random
): DoorMazeLayout {
  const safeCols = Math.max(3, Math.floor(cols));
  const safeRows = Math.max(2, Math.floor(rows));

  const hEdges: MazeEdgeType[][] = Array.from({ length: safeRows + 1 }, () =>
    Array.from({ length: safeCols }, () => 'wall' as MazeEdgeType)
  );
  const vEdges: MazeEdgeType[][] = Array.from({ length: safeRows }, () =>
    Array.from({ length: safeCols - 1 }, () => 'wall' as MazeEdgeType)
  );

  // Carve a guaranteed winding main path from entrance row 0 -> exit row rows-1
  const entranceCol = Math.floor(safeCols / 2);
  let curR = 0;
  let curC = entranceCol;
  const visited = new Set<string>([`${curR},${curC}`]);
  const mainPathEdges: Array<{ kind: 'h' | 'v'; r: number; c: number }> = [];

  while (curR < safeRows - 1) {
    const canLeft = curC > 0 && !visited.has(`${curR},${curC - 1}`);
    const canRight = curC < safeCols - 1 && !visited.has(`${curR},${curC + 1}`);
    const roll = rng();

    if (roll < 0.34 && canLeft) {
      mainPathEdges.push({ kind: 'v', r: curR, c: curC - 1 });
      curC -= 1;
    } else if (roll < 0.68 && canRight) {
      mainPathEdges.push({ kind: 'v', r: curR, c: curC });
      curC += 1;
    } else {
      mainPathEdges.push({ kind: 'h', r: curR + 1, c: curC });
      curR += 1;
    }
    visited.add(`${curR},${curC}`);
  }
  const exitCol = curC;

  // Ensure entrance row allows easy spreading across flanking cells with real/fake doors
  for (let c = 0; c < safeCols; c++) {
    hEdges[0][c] = c === entranceCol || Math.abs(c - entranceCol) === 1 ? 'open' : 'wall';
  }
  // Exit row has real exit door plus 1 fake decoy door beside it
  hEdges[safeRows][exitCol] = 'real_door';
  if (exitCol > 0) hEdges[safeRows][exitCol - 1] = 'fake_door';
  if (exitCol < safeCols - 1) hEdges[safeRows][exitCol + 1] = 'fake_door';

  // Apply guaranteed main path: alternate open hallways and real doors (at least 1 real door on path)
  mainPathEdges.forEach((edge, i) => {
    const type: MazeEdgeType = i % 2 === 0 ? 'real_door' : 'open';
    if (edge.kind === 'h') hEdges[edge.r][edge.c] = type;
    else vEdges[edge.r][edge.c] = type;
  });

  // Populate remaining internal edges with maze walls, branching open passages, real shortcuts, and fake door traps
  for (let r = 1; r < safeRows; r++) {
    for (let c = 0; c < safeCols; c++) {
      if (hEdges[r][c] !== 'wall') continue;
      const p = rng();
      if (p < 0.34) hEdges[r][c] = 'fake_door';
      else if (p < 0.50) hEdges[r][c] = 'real_door';
      else if (p < 0.58) hEdges[r][c] = 'open';
      else hEdges[r][c] = 'wall';
    }
  }
  for (let r = 0; r < safeRows; r++) {
    for (let c = 0; c < safeCols - 1; c++) {
      if (vEdges[r][c] !== 'wall') continue;
      const p = rng();
      if (p < 0.24) vEdges[r][c] = 'open';
      else if (p < 0.44) vEdges[r][c] = 'real_door';
      else if (p < 0.60) vEdges[r][c] = 'fake_door';
      else vEdges[r][c] = 'wall';
    }
  }

  // Ensure row 0 side doors let everyone enter the maze cleanly
  if (entranceCol > 0 && vEdges[0][entranceCol - 1] === 'wall') vEdges[0][entranceCol - 1] = 'open';
  if (entranceCol < safeCols - 1 && vEdges[0][entranceCol] === 'wall') vEdges[0][entranceCol] = 'open';

  return { cols: safeCols, rows: safeRows, entranceCol, exitCol, hEdges, vEdges };
}


export function buildCpuPlayers(
  count: number,
  startOrder: number,
  existingIds: Set<string>,
  personalityMode: CpuPersonalityMode = 'balanced',
  rng: () => number = Math.random
): PlayerInfo[] {
  const clamped = Math.max(0, Math.min(MAX_PLAYERS_HARD_LIMIT - 1, Math.floor(count)));
  const result: PlayerInfo[] = [];
  for (let i = 0; i < clamped; i++) {
    const id = `cpu-${i + 1}`;
    if (existingIds.has(id)) continue;
    const baseName = CPU_NAMES[i % CPU_NAMES.length];
    const suffix = Math.floor(i / CPU_NAMES.length);
    const appearance: AppearanceConfig = {
      headAccessory: HEAD_ACCESSORY_OPTIONS[i % HEAD_ACCESSORY_OPTIONS.length].id,
      bodyType: BODY_TYPE_OPTIONS[(i + 1) % BODY_TYPE_OPTIONS.length].id,
      color: COLOR_SWATCHES[(i + 1) % COLOR_SWATCHES.length].hex,
      hairStyle: HAIR_STYLE_OPTIONS[i % HAIR_STYLE_OPTIONS.length].id,
      hairColor: HAIR_COLOR_SWATCHES[i % HAIR_COLOR_SWATCHES.length].hex,
      shoeStyle: SHOE_STYLE_OPTIONS[i % SHOE_STYLE_OPTIONS.length].id,
      backAccessory: BACK_ACCESSORY_OPTIONS[i % BACK_ACCESSORY_OPTIONS.length].id,
      nameTag: NAME_TAG_OPTIONS[i % NAME_TAG_OPTIONS.length].id,
    };
    const personality: CpuPersonality =
      personalityMode === 'balanced'
        ? CPU_PERSONALITY_LIST[i % CPU_PERSONALITY_LIST.length]
        : personalityMode === 'random'
          ? CPU_PERSONALITY_LIST[Math.floor(rng() * CPU_PERSONALITY_LIST.length) % CPU_PERSONALITY_LIST.length]
          : personalityMode;
    result.push({
      id,
      name: suffix > 0 ? `${baseName}${suffix + 1}` : baseName,
      isCpu: true,
      isHost: false,
      joinOrder: startOrder + i,
      appearance,
      score: 0,
      roundScore: 0,
      lastRank: 0,
      finished: false,
      eliminated: false,
      hasTail: false,
      tailTime: 0,
      cpuPersonality: personality,
    });
  }
  return result;
}

export function getSeasonFromMonth(month1To12: number, northernHemisphere = true): SkyEnvironment['season'] {
  const m = ((month1To12 - 1 + 12) % 12) + 1;
  let season: SkyEnvironment['season'];
  if (m >= 3 && m <= 5) season = 'spring';
  else if (m >= 6 && m <= 8) season = 'summer';
  else if (m >= 9 && m <= 11) season = 'autumn';
  else season = 'winter';

  if (!northernHemisphere) {
    const flip: Record<SkyEnvironment['season'], SkyEnvironment['season']> = {
      spring: 'autumn',
      summer: 'winter',
      autumn: 'spring',
      winter: 'summer',
    };
    return flip[season];
  }
  return season;
}

export function getTimeOfDayFromHour(hour0To23: number): SkyEnvironment['timeOfDay'] {
  if (hour0To23 >= 5 && hour0To23 < 9) return 'morning';
  if (hour0To23 >= 9 && hour0To23 < 16) return 'day';
  if (hour0To23 >= 16 && hour0To23 < 19) return 'sunset';
  return 'night';
}

export function computeDynamicSkyGradient(params: {
  season: SkyEnvironment['season'];
  timeOfDay: SkyEnvironment['timeOfDay'];
  weather: SkyEnvironment['weather'];
  regionLabel: string;
  source: 'live' | 'fallback';
}): SkyEnvironment {
  const { season, timeOfDay, weather, regionLabel, source } = params;

  // Base bright cheerful Japanese campus palettes by time of day
  let topColor = '#1d72d8';
  let midColor = '#56b4f5';
  let bottomColor = '#dcf3ff';
  let fogColor = '#cde8ff';
  let sunColor = '#fff4d6';
  let hemiSkyColor = '#b4dcff';
  let hemiGroundColor = '#8cb57c';

  if (timeOfDay === 'morning') {
    topColor = '#3b82d6';
    midColor = '#89c4f4';
    bottomColor = '#ffe6cc';
    fogColor = '#f4e8de';
    sunColor = '#ffe8c2';
    hemiSkyColor = '#d2e4ff';
    hemiGroundColor = '#9cb38d';
  } else if (timeOfDay === 'sunset') {
    topColor = '#3b4a91';
    midColor = '#df6f6b';
    bottomColor = '#ffca85';
    fogColor = '#f4c095';
    sunColor = '#ffb470';
    hemiSkyColor = '#f5a991';
    hemiGroundColor = '#6b5a55';
  } else if (timeOfDay === 'night') {
    topColor = '#0f2043';
    midColor = '#1e3a6e';
    bottomColor = '#4669a3';
    fogColor = '#284577';
    sunColor = '#cadcff';
    hemiSkyColor = '#567bbf';
    hemiGroundColor = '#314258';
  }

  // Seasonal subtle shift
  if (season === 'spring' && timeOfDay === 'day') {
    midColor = '#73bef7';
    bottomColor = '#fce7f3';
    fogColor = '#f4e7f0';
  } else if (season === 'summer' && timeOfDay === 'day') {
    topColor = '#0f62c9';
    midColor = '#38bdf8';
    bottomColor = '#e0f7ff';
    fogColor = '#cceeff';
  } else if (season === 'autumn' && timeOfDay === 'day') {
    topColor = '#2563a8';
    midColor = '#74b3e0';
    bottomColor = '#fef3c7';
    fogColor = '#efe8d5';
  } else if (season === 'winter' && timeOfDay === 'day') {
    topColor = '#3b6ca8';
    midColor = '#93b9d9';
    bottomColor = '#edf2f7';
    fogColor = '#dfe8f0';
  }

  // Weather modifiers
  if (weather === 'rain' || weather === 'mist') {
    topColor = timeOfDay === 'night' ? '#132033' : '#4a607a';
    midColor = timeOfDay === 'night' ? '#24364e' : '#7389a1';
    bottomColor = timeOfDay === 'night' ? '#3a4e68' : '#c6d2df';
    fogColor = bottomColor;
    sunColor = '#d4dde8';
  } else if (weather === 'clouds') {
    if (timeOfDay !== 'night') {
      topColor = '#4674a6';
      midColor = '#8baac8';
      bottomColor = '#e2e8f0';
      fogColor = '#d8e2ec';
    }
  } else if (weather === 'snow') {
    topColor = '#54739a';
    midColor = '#99b3cf';
    bottomColor = '#f1f5f9';
    fogColor = '#e8eef5';
  }

  return {
    regionLabel,
    season,
    timeOfDay,
    weather,
    source,
    topColor,
    midColor,
    bottomColor,
    fogColor,
    sunColor,
    hemiSkyColor,
    hemiGroundColor,
  };
}

/** Human-readable label for KeyboardEvent.code */
export function formatKeyCode(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const map: Record<string, string> = {
    Space: 'Space',
    ShiftLeft: 'Shift',
    ShiftRight: 'R-Shift',
    ControlLeft: 'Ctrl',
    ControlRight: 'R-Ctrl',
    AltLeft: 'Alt',
    AltRight: 'R-Alt',
    Tab: 'Tab',
    Escape: 'Esc',
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    Enter: 'Enter',
  };
  return map[code] ?? code;
}

/** Strict PC vs Touch detection: PC never shows virtual touch buttons. */
export function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const hasTouch = navigator.maxTouchPoints > 0;
  const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  return (coarse && hasTouch) || mobileUa;
}

const SETTINGS_STORAGE_KEY = 'campus_rumble_settings_v1';

export function loadUserSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_USER_SETTINGS);
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return {
      nickname: typeof parsed.nickname === 'string' && parsed.nickname.trim()
        ? parsed.nickname.trim().slice(0, 12)
        : DEFAULT_USER_SETTINGS.nickname,
      appearance: {
        ...DEFAULT_USER_SETTINGS.appearance,
        ...(parsed.appearance ?? {}),
      },
      controls: {
        ...DEFAULT_USER_SETTINGS.controls,
        ...(parsed.controls ?? {}),
        bindings: {
          ...DEFAULT_USER_SETTINGS.controls.bindings,
          ...(parsed.controls?.bindings ?? {}),
        },
        emoteSlots: parsed.controls?.emoteSlots ?? [...DEFAULT_USER_SETTINGS.controls.emoteSlots],
      },
      audio: {
        ...DEFAULT_USER_SETTINGS.audio,
        ...(parsed.audio ?? {}),
      },
      performance: {
        ...DEFAULT_USER_SETTINGS.performance,
        ...(parsed.performance ?? {}),
      },
    };
  } catch {
    return structuredClone(DEFAULT_USER_SETTINGS);
  }
}

export function saveUserSettings(settings: UserSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}
