import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBottomHalfElimination,
  buildCpuPlayers,
  calculateRoundPoints,
  computeCourseScaleProfile,
  computeDynamicSkyGradient,
  computePhysicsSubsteps,
  electNextHost,
  generateDoorMazeLayout,
  generateNonAdjacentColorGrid,
  generateRoomCode,
  getClassroomSeatTransform,
  getDifficultyProfile,
  getSeasonFromMonth,
  getTimeOfDayFromHour,
  isInsideGoalGate,
  isValidRoomCode,
  MAX_HUMAN_PLAYERS,
  MAX_TOTAL_PLAYERS,
  normalizeRoomCode,
  pickNextMinigame,
  rankAndScoreRound,
  resolveActorVsSolidBox,
  resolveActorVsSolidCylinder,
  shouldEndRound,
  validateHostCounts,
} from './rules';
import { MINIGAMES, type MinigameId, type PlayerInfo } from '../types/game';
import { BGM_TRACKS, midiToFreq, PLAYABLE_BGM_LIST } from './bgmData';
import {
  ACHIEVEMENT_CATALOG,
  createEmptyAchievementState,
  getAchievementSummary,
  setAchievementProgress,
  unlockAchievement,
} from './achievements';

test('room codes are 6 chars and exclude ambiguous O, 0, I, 1, L', () => {
  for (let i = 0; i < 50; i++) {
    const code = generateRoomCode();
    assert.equal(code.length, 6);
    assert.equal(isValidRoomCode(code), true);
    assert.doesNotMatch(code, /[O0I1L]/);
  }
  assert.equal(isValidRoomCode('AB01OL'), false);
  assert.equal(normalizeRoomCode('ab01i2ol3'), 'AB23');
});

test('point awards match 50 / 20 / 10 / 5 / 5 / 1 rule', () => {
  assert.equal(calculateRoundPoints(1), 50);
  assert.equal(calculateRoundPoints(2), 20);
  assert.equal(calculateRoundPoints(3), 10);
  assert.equal(calculateRoundPoints(4), 5);
  assert.equal(calculateRoundPoints(5), 5);
  assert.equal(calculateRoundPoints(6), 1);
  assert.equal(calculateRoundPoints(15), 1);
});

test('pickNextMinigame never repeats the previous map consecutively', () => {
  for (let i = 0; i < 40; i++) {
    const next = pickNextMinigame('standard', 'door_dash');
    assert.notEqual(next, 'door_dash');
  }
  const raceIds = MINIGAMES.filter((m) => m.category === 'race').map((m) => m.id);
  const raceNext = pickNextMinigame('race_only', 'giant_ball');
  assert.ok(raceIds.includes(raceNext));
});

test('classroom seating starts at top-right (row 0, col 5) for 5x6 (30-seat) layout', () => {
  const first = getClassroomSeatTransform(0);
  const second = getClassroomSeatTransform(1);
  const row2First = getClassroomSeatTransform(6);
  const last = getClassroomSeatTransform(29);
  assert.equal(first.row, 0);
  assert.equal(first.col, 5);
  assert.equal(second.row, 0);
  assert.equal(second.col, 4);
  assert.ok(first.x > second.x);
  assert.equal(row2First.row, 1);
  assert.equal(row2First.col, 5);
  assert.equal(last.row, 4);
  assert.equal(last.col, 0);
});

test('rankAndScoreRound sorts race, survival, and tail_tag correctly', () => {
  const race = rankAndScoreRound('race', [
    { id: 'a', name: 'A', isCpu: false, color: '#f00', previousScore: 10, finished: false, finishTime: 0, eliminated: false, survivalTime: 0, progressZ: 40, hasTail: false, tailTime: 0 },
    { id: 'b', name: 'B', isCpu: true, color: '#0f0', previousScore: 0, finished: true, finishTime: 22.4, eliminated: false, survivalTime: 0, progressZ: 80, hasTail: false, tailTime: 0 },
    { id: 'c', name: 'C', isCpu: true, color: '#00f', previousScore: 5, finished: true, finishTime: 18.2, eliminated: false, survivalTime: 0, progressZ: 80, hasTail: false, tailTime: 0 },
  ]);
  assert.equal(race[0].id, 'c');
  assert.equal(race[0].awarded, 50);
  assert.equal(race[0].totalScore, 55);
  assert.equal(race[1].id, 'b');
  assert.equal(race[1].awarded, 20);
  assert.equal(race[2].id, 'a');
  assert.equal(race[2].awarded, 10);

  const survival = rankAndScoreRound('survival', [
    { id: 'a', name: 'A', isCpu: false, color: '#f00', previousScore: 0, finished: false, finishTime: 0, eliminated: true, survivalTime: 12, progressZ: 0, hasTail: false, tailTime: 0 },
    { id: 'b', name: 'B', isCpu: true, color: '#0f0', previousScore: 0, finished: false, finishTime: 0, eliminated: false, survivalTime: 40, progressZ: 0, hasTail: false, tailTime: 0 },
  ]);
  assert.equal(survival[0].id, 'b');
  assert.equal(survival[0].awarded, 50);
});

test('shouldEndRound handles race timer and survival remaining threshold', () => {
  assert.equal(shouldEndRound({ category: 'race', timeRemaining: 10, totalCount: 6, aliveCount: 6, finishedCount: 2 }), false);
  assert.equal(shouldEndRound({ category: 'race', timeRemaining: 0, totalCount: 6, aliveCount: 6, finishedCount: 2 }), true);
  assert.equal(shouldEndRound({ category: 'survival', timeRemaining: 25, totalCount: 8, aliveCount: 2, finishedCount: 0 }), true);
  assert.equal(shouldEndRound({ category: 'survival', timeRemaining: 25, totalCount: 8, aliveCount: 5, finishedCount: 0 }), false);
});

test('electNextHost picks lowest joinOrder non-CPU survivor', () => {
  const mk = (id: string, joinOrder: number, isCpu: boolean): PlayerInfo => ({
    id,
    name: id,
    isCpu,
    isHost: joinOrder === 0,
    joinOrder,
    appearance: { headAccessory: 'none', bodyType: 'blazer', color: '#ef4444' },
    score: 0,
    roundScore: 0,
    lastRank: 0,
    finished: false,
    eliminated: false,
    hasTail: false,
    tailTime: 0,
  });
  const players = [mk('p0', 0, false), mk('cpu1', 1, true), mk('p2', 2, false), mk('p3', 3, false)];
  const next = electNextHost(players, 'p0');
  assert.equal(next?.id, 'p2');
});

test('dynamic sky gradient fallback responds to season, time, and weather', () => {
  assert.equal(getSeasonFromMonth(4, true), 'spring');
  assert.equal(getSeasonFromMonth(4, false), 'autumn');
  assert.equal(getTimeOfDayFromHour(17), 'sunset');
  const day = computeDynamicSkyGradient({ season: 'summer', timeOfDay: 'day', weather: 'clear', regionLabel: '東京周辺', source: 'fallback' });
  const night = computeDynamicSkyGradient({ season: 'winter', timeOfDay: 'night', weather: 'rain', regionLabel: '東京周辺', source: 'fallback' });
  assert.notEqual(day.topColor, night.topColor);
});

test('procedural BGM tracks have 4 distinct 16-step sections with valid chords and drums', () => {
  assert.equal(Math.round(midiToFreq(69)), 440);
  assert.equal(midiToFreq(0), 0);
  assert.equal(PLAYABLE_BGM_LIST.length, 4);

  for (const id of PLAYABLE_BGM_LIST) {
    const track = BGM_TRACKS[id];
    assert.ok(track.bpm >= 80 && track.bpm <= 180, `${id} bpm out of range`);
    assert.equal(track.sections.length, 4, `${id} should have 4 sections`);
    const uniqueLeadPatterns = new Set<string>();

    for (const sec of track.sections) {
      assert.equal(sec.lead.length, 16, `${id}/${sec.name} lead length`);
      assert.equal(sec.arp.length, 16, `${id}/${sec.name} arp length`);
      assert.equal(sec.bass.length, 16, `${id}/${sec.name} bass length`);
      assert.equal(sec.chords.length, 4, `${id}/${sec.name} chord count`);
      assert.equal(sec.kick.length, 16, `${id}/${sec.name} kick length`);
      assert.equal(sec.snare.length, 16, `${id}/${sec.name} snare length`);
      assert.equal(sec.hat.length, 16, `${id}/${sec.name} hat length`);
      uniqueLeadPatterns.add(sec.lead.join(','));
    }

    assert.equal(uniqueLeadPatterns.size, 4, `${id} should have 4 distinct melodies`);
  }
});

test('validateHostCounts enforces 15 human / 30 total caps and supports full 30-player lobbies', () => {
  assert.equal(MAX_HUMAN_PLAYERS, 15);
  assert.equal(MAX_TOTAL_PLAYERS, 30);

  const ok30 = validateHostCounts(1, 30, 29);
  assert.equal(ok30.valid, true);
  assert.equal(ok30.totalCount, 30);

  const tooManyHumans = validateHostCounts(16, 30, 0);
  assert.equal(tooManyHumans.valid, false);

  const tooHighTotal = validateHostCounts(10, 30, 21);
  assert.equal(tooHighTotal.valid, false);
  assert.equal(tooHighTotal.suggestedCpuCount, 20);

  const tooLowMax = validateHostCounts(4, 2, 0);
  assert.equal(tooLowMax.valid, false);
  assert.equal(tooLowMax.suggestedMaxPlayers, 4);

  const overflow = validateHostCounts(3, 10, 9);
  assert.equal(overflow.valid, false);
  assert.equal(overflow.suggestedCpuCount, 7);

  const cpus = buildCpuPlayers(29, 1, new Set(['host']));
  assert.equal(cpus.length, 29);
  assert.ok(getClassroomSeatTransform(21).z > getClassroomSeatTransform(0).z);
});

test('computeCourseScaleProfile scales layers, color count, and tail holders by participant tier', () => {
  const compact = computeCourseScaleProfile(10);
  assert.equal(compact.tier, 'compact');
  assert.equal(compact.vanishingLayers, 2);
  assert.equal(compact.colorFloorSize, 9);
  assert.equal(compact.colorFloorColors, 5);
  assert.equal(compact.tailInitialCount, 1);

  const standard = computeCourseScaleProfile(18);
  assert.equal(standard.tier, 'standard');
  assert.equal(standard.vanishingLayers, 2);
  assert.equal(standard.colorFloorSize, 9);
  assert.equal(standard.colorFloorColors, 5);
  assert.equal(standard.tailInitialCount, 2);

  const large = computeCourseScaleProfile(28);
  assert.equal(large.tier, 'large');
  assert.equal(large.vanishingLayers, 3);
  assert.equal(large.vanishingGridRadius, 5);
  assert.equal(large.colorFloorSize, 10);
  assert.equal(large.colorFloorColors, 6);
  assert.equal(large.tailInitialCount, 2);
  assert.ok(large.tailArenaSize > standard.tailArenaSize);
});

test('achievements catalog contains all 30 unique entries with monotonic unlock/progress', () => {
  assert.equal(ACHIEVEMENT_CATALOG.length, 30);
  const ids = new Set(ACHIEVEMENT_CATALOG.map((d) => d.id));
  assert.equal(ids.size, 30);

  let state = createEmptyAchievementState();
  assert.deepEqual(getAchievementSummary(state), { unlockedCount: 0, totalCount: 30 });

  const u1 = unlockAchievement(state, 'top_of_class', 1000);
  assert.ok(u1.newlyUnlocked);
  state = u1.state;
  const u2 = unlockAchievement(state, 'top_of_class', 2000);
  assert.equal(u2.newlyUnlocked, null);

  const p1 = setAchievementProgress(state, 'regular_face', 4, 3000);
  assert.equal(p1.newlyUnlocked, null);
  assert.equal(p1.state.entries.regular_face.progress, 4);
  // Monotonic: lower value does not regress progress
  const p2 = setAchievementProgress(p1.state, 'regular_face', 2, 3500);
  assert.equal(p2.state.entries.regular_face.progress, 4);
  // Reaching target unlocks
  const p3 = setAchievementProgress(p2.state, 'regular_face', 10, 4000);
  assert.equal(p3.newlyUnlocked?.id, 'regular_face');
  assert.equal(getAchievementSummary(p3.state).unlockedCount, 2);
});

test('isInsideGoalGate requires strict crossing inside gate width and height', () => {
  const gate = { centerX: 0, halfW: 6.5, baseY: 4, height: 6, lineZ: -98, depthBehind: 8 };
  assert.equal(isInsideGoalGate(0, 4, -97.9, gate), false); // just in front
  assert.equal(isInsideGoalGate(6.8, 4, -99, gate), false); // outside width
  assert.equal(isInsideGoalGate(0, 11, -99, gate), false); // above crossbar
  assert.equal(isInsideGoalGate(0, 4, -98.1, gate), true); // strictly inside
  assert.equal(isInsideGoalGate(-5, 4.5, -104, gate), true);
  assert.equal(isInsideGoalGate(0, 4, -107, gate), false); // behind exit volume
});

test('computePhysicsSubsteps scales with speed and caps at maxSubsteps', () => {
  assert.equal(computePhysicsSubsteps(0, 0, 0, 1 / 60), 1);
  assert.equal(computePhysicsSubsteps(8, 0, 0, 1 / 60), 1);
  assert.ok(computePhysicsSubsteps(20, 0, 0, 1 / 30) > 1);
  assert.equal(computePhysicsSubsteps(200, 0, 0, 0.1), 5);
});

test('resolveActorVsSolidBox prevents side entry and allows standing on top', () => {
  const box = { minX: -2, maxX: 2, minY: 0, maxY: 1.5, minZ: -1, maxZ: 1 };
  const sideActor = { x: 0, y: 0.2, z: 1.15, vx: 0, vz: -8 };
  const sideRes = resolveActorVsSolidBox(sideActor, box, 0.44, 1.65);
  assert.equal(sideRes.hit, true);
  assert.equal(sideRes.nz, 1);
  assert.ok(sideActor.z >= box.maxZ + 0.44 - 0.001);
  assert.equal(sideActor.vz, 0);

  const topActor = { x: 0, y: 1.5, z: 0, vx: 0, vz: -5 };
  const topRes = resolveActorVsSolidBox(topActor, box, 0.44, 1.65);
  assert.equal(topRes.hit, false);
});

test('resolveActorVsSolidCylinder blocks penetration and applies radial bounce', () => {
  const cyl = { x: 0, z: 0, minY: 0, maxY: 2, radius: 1.0, bounce: 12 };
  const actor = { x: 0, y: 0.2, z: 1.1, vx: 0, vz: -6 };
  const res = resolveActorVsSolidCylinder(actor, cyl, 0.44, 1.65);
  assert.equal(res.hit, true);
  assert.ok(Math.hypot(actor.x, actor.z) >= 1.44 - 0.001);
  assert.ok(actor.vz >= 11.9);
});

test('generateNonAdjacentColorGrid never places matching colors orthogonally adjacent', () => {
  let s = 42;
  const rng = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
  const grid = generateNonAdjacentColorGrid(8, 8, 4, rng);
  assert.equal(grid.length, 8);
  const counts = [0, 0, 0, 0];
  for (let r = 0; r < 8; r++) {
    assert.equal(grid[r].length, 8);
    for (let c = 0; c < 8; c++) {
      counts[grid[r][c]] += 1;
      if (r > 0) assert.notEqual(grid[r][c], grid[r - 1][c]);
      if (c > 0) assert.notEqual(grid[r][c], grid[r][c - 1]);
    }
  }
  // All 4 colors should be well represented on an 8x8 board
  for (const cnt of counts) assert.ok(cnt >= 8, `expected balanced colors, got ${counts.join(',')}`);
});

test('generateDoorMazeLayout is BFS-solvable using only open and real_door edges and assigns CPU personalities', () => {
  for (let seed = 1; seed <= 12; seed++) {
    let s = seed * 9973;
    const rng = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 0xffffffff;
    };
    const maze = generateDoorMazeLayout(5, 4, rng);
    const passable = (e: string) => e === 'open' || e === 'real_door';
    const queue: Array<[number, number]> = [[0, maze.entranceCol]];
    const seen = new Set<string>([`0,${maze.entranceCol}`]);
    let reachedExit = false;

    while (queue.length > 0) {
      const [r, c] = queue.shift()!;
      if (r === maze.rows - 1 && c === maze.exitCol && passable(maze.hEdges[maze.rows][maze.exitCol])) {
        reachedExit = true;
        break;
      }
      const moves: Array<[number, number, string]> = [];
      if (r + 1 < maze.rows) moves.push([r + 1, c, maze.hEdges[r + 1][c]]);
      if (r - 1 >= 0) moves.push([r - 1, c, maze.hEdges[r][c]]);
      if (c + 1 < maze.cols) moves.push([r, c + 1, maze.vEdges[r][c]]);
      if (c - 1 >= 0) moves.push([r, c - 1, maze.vEdges[r][c - 1]]);
      for (const [nr, nc, edge] of moves) {
        const key = `${nr},${nc}`;
        if (!seen.has(key) && passable(edge)) {
          seen.add(key);
          queue.push([nr, nc]);
        }
      }
    }
    assert.equal(reachedExit, true, `maze seed ${seed} should be solvable`);
  }

  const cpus = buildCpuPlayers(12, 1, new Set(['host']));
  const personalities = new Set(cpus.map((c) => c.cpuPersonality).filter(Boolean));
  assert.deepEqual(personalities, new Set(['honor', 'rascal', 'clumsy', 'athlete', 'follower', 'trickster']));

  const allRascals = buildCpuPlayers(5, 1, new Set(['host']), 'rascal');
  assert.equal(allRascals.every((c) => c.cpuPersonality === 'rascal'), true);

  let idx = 0;
  const detRng = () => [0, 0.2, 0.5, 0.8][idx++ % 4];
  const randomCpus = buildCpuPlayers(4, 1, new Set(['host']), 'random', detRng);
  assert.equal(randomCpus.length, 4);
  assert.equal(randomCpus.every((c) => !!c.cpuPersonality), true);
});

test('MINIGAMES has 20 unique entries and pickNextMinigame avoids repeats via excludeIds', () => {
  assert.equal(MINIGAMES.length, 20);
  assert.equal(new Set(MINIGAMES.map((m) => m.id)).size, 20);

  const used = new Set<MinigameId>();
  let prev: MinigameId | null = null;
  for (let i = 0; i < 20; i++) {
    const picked = pickNextMinigame('standard', prev, Math.random, used);
    assert.equal(used.has(picked), false, `duplicate minigame ${picked}`);
    used.add(picked);
    prev = picked;
  }
  assert.equal(used.size, 20);
});

test('score category ranking and oni difficulty profile behave as specified', () => {
  const scored = rankAndScoreRound('score', [
    { id: 'a', name: 'A', isCpu: false, color: '#f00', previousScore: 0, finished: false, finishTime: 0, eliminated: false, survivalTime: 40, progressZ: 0, hasTail: false, tailTime: 0, miniScore: 3 },
    { id: 'b', name: 'B', isCpu: true, color: '#0f0', previousScore: 10, finished: false, finishTime: 0, eliminated: false, survivalTime: 40, progressZ: 0, hasTail: false, tailTime: 0, miniScore: 12 },
  ]);
  assert.equal(scored[0].id, 'b');
  assert.equal(scored[0].awarded, 50);
  assert.equal(scored[0].totalScore, 60);
  assert.equal(scored[1].id, 'a');

  const easy = getDifficultyProfile('easy');
  const normal = getDifficultyProfile('normal');
  const hard = getDifficultyProfile('hard');
  const oni = getDifficultyProfile('oni');
  assert.ok(easy.speedMult < normal.speedMult);
  assert.ok(normal.speedMult < hard.speedMult);
  assert.ok(hard.speedMult < oni.speedMult);
  assert.ok(oni.reactionScale < easy.reactionScale);
});

test('applyBottomHalfElimination ignores <15 players, tracks strikes >=15, and preserves >=2 survivors', () => {
  const mkPlayer = (id: string, idx: number, strikes = 0): PlayerInfo => ({
    id,
    name: id,
    isCpu: true,
    isHost: false,
    joinOrder: idx,
    appearance: { headAccessory: 'none', bodyType: 'blazer', color: '#ef4444' },
    score: 0,
    roundScore: 0,
    lastRank: 0,
    finished: false,
    eliminated: false,
    hasTail: false,
    tailTime: 0,
    strikeCount: strikes,
  });

  const smallPlayers = Array.from({ length: 10 }, (_, i) => mkPlayer(`p${i}`, i));
  const smallResults = smallPlayers.map((p, i) => ({
    id: p.id, name: p.name, isCpu: true, color: '#ef4444', rank: i + 1, awarded: 1, totalScore: 1, statusText: 'ok',
  }));
  const ignored = applyBottomHalfElimination({ rule: '2', initialTotalPlayers: 10, players: smallPlayers, results: smallResults });
  assert.equal(ignored.players.every((p) => (p.strikeCount ?? 0) === 0), true);

  const bigPlayers = Array.from({ length: 16 }, (_, i) => mkPlayer(`p${i}`, i, i >= 8 ? 1 : 0));
  const bigResults = bigPlayers.map((p, i) => ({
    id: p.id, name: p.name, isCpu: true, color: '#ef4444', rank: i + 1, awarded: 1, totalScore: 1, statusText: 'ok',
  }));
  const applied = applyBottomHalfElimination({ rule: '2', initialTotalPlayers: 16, players: bigPlayers, results: bigResults });
  assert.equal(applied.players.slice(0, 8).every((p) => !p.outOfTournament), true);
  assert.equal(applied.players.slice(8).every((p) => p.outOfTournament === true), true);
  assert.equal(applied.results[15].eliminatedThisRound, true);

  // Preserves >= 2 active players even if 3 active remain on the cusp
  const threePlayers = [mkPlayer('a', 0, 0), mkPlayer('b', 1, 1), mkPlayer('c', 2, 1)];
  const threeResults = threePlayers.map((p, i) => ({
    id: p.id, name: p.name, isCpu: true, color: '#ef4444', rank: i + 1, awarded: 1, totalScore: 1, statusText: 'ok',
  }));
  const kept = applyBottomHalfElimination({ rule: '2', initialTotalPlayers: 16, players: threePlayers, results: threeResults });
  assert.ok(kept.players.filter((p) => !p.outOfTournament).length >= 2);
});
