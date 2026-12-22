import * as THREE from 'three';
import { MEMORY_CATCH_ITEMS, MinigameId } from '../types/game';
import {
  createChalkboardTexture,
  createCheckerTexture,
  createGoalBannerTexture,
  createMemoryTileTexture,
  createTrackTexture,
  createWoodFloorTexture,
} from './textures';
import {
  computeCourseScaleProfile,
  GoalGateBounds,
  SolidBox,
  SolidCylinder,
} from './rules';
import {
  BoostPad,
  BuiltCourse,
  ChairSlot,
  MovingHazard,
  PlatformBox,
  PreviewWaypoint,
  ScoreHoop,
  TamaireBall,
} from './courses';

export const EXTRA_MINIGAME_IDS = new Set<MinigameId>([
  'seesaw_court',
  'blackboard_sprint',
  'slippery_hallway',
  'hula_relay',
  'dodgeball_cannon',
  'wobbly_desks',
  'musical_chairs',
  'area_tug',
  'hoop_jump',
  'tamaire_dash',
  'memory_catch',
  'balloon_pop',
  'summit_flag',
]);

function makeGroundHelper(platforms: PlatformBox[]) {
  return (x: number, z: number, playerY: number): { y: number; platform: PlatformBox | null } => {
    let bestY = -999;
    let best: PlatformBox | null = null;
    for (const p of platforms) {
      if (p.vanishState === 'fallen') continue;
      if (p.isHex && p.hexX !== undefined && p.hexZ !== undefined && p.hexRadius !== undefined) {
        if (Math.hypot(x - p.hexX, z - p.hexZ) > p.hexRadius + 0.16) continue;
      } else if (x < p.minX - 0.16 || x > p.maxX + 0.16 || z < p.minZ - 0.16 || z > p.maxZ + 0.16) {
        continue;
      }
      let surfY = p.y;
      if (p.isSeesaw && p.seesawPivotX !== undefined && p.seesawTilt !== undefined) {
        surfY = p.y - (x - p.seesawPivotX) * Math.sin(p.seesawTilt);
      } else if (
        p.slopeStartZ !== undefined &&
        p.slopeEndZ !== undefined &&
        p.slopeStartY !== undefined &&
        p.slopeEndY !== undefined
      ) {
        const t = THREE.MathUtils.clamp((z - p.slopeStartZ) / (p.slopeEndZ - p.slopeStartZ), 0, 1);
        surfY = THREE.MathUtils.lerp(p.slopeStartY, p.slopeEndY, t);
      }
      if (surfY <= playerY + 1.05 && surfY > bestY) {
        bestY = surfY;
        best = p;
      }
    }
    return { y: bestY, platform: best };
  };
}

function addBunting(group: THREE.Group, z: number, width: number, y: number): void {
  const colors = [0xef4444, 0xfacc15, 0x3b82f6, 0x22c55e, 0xec4899];
  const cord = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, width + 1, 6),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  cord.rotation.z = Math.PI / 2;
  cord.position.set(0, y, z);
  group.add(cord);
  const count = Math.max(6, Math.floor(width / 1.25));
  const geo = new THREE.ConeGeometry(0.32, 0.7, 3);
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const flag = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: colors[i % colors.length] }));
    flag.position.set(-width / 2 + t * width, y - 0.34, z);
    flag.rotation.z = Math.PI;
    group.add(flag);
  }
}

function addSchoolWallBackdrop(group: THREE.Group, z: number): void {
  const bldg = new THREE.Mesh(
    new THREE.BoxGeometry(44, 14, 7),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.78 })
  );
  bldg.position.set(0, 6.2, z);
  group.add(bldg);
  const winMat = new THREE.MeshBasicMaterial({ color: 0xbae6fd });
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 9; c++) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.0), winMat);
      win.position.set(-16 + c * 4.0, 3.0 + r * 3.8, z + 3.55);
      group.add(win);
    }
  }
}

function addGoalArch(
  group: THREE.Group,
  platforms: PlatformBox[],
  x: number,
  y: number,
  z: number,
  width: number,
  disposables: Array<{ dispose: () => void }>
): GoalGateBounds {
  const archW = Math.min(width, 13.5);
  const postMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });
  [-archW / 2, archW / 2].forEach((px) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 6.5, 12), postMat);
    post.position.set(x + px, y + 3.25, z);
    post.castShadow = true;
    group.add(post);
  });
  const tex = createGoalBannerTexture();
  disposables.push(tex);
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(archW + 0.8, 1.8, 0.36),
    new THREE.MeshBasicMaterial({ map: tex })
  );
  banner.position.set(x, y + 6.2, z);
  group.add(banner);
  platforms.push({ minX: -width / 2, maxX: width / 2, minZ: z - 10, maxZ: z + 4, y, isGoal: true });
  return { centerX: x, halfW: archW / 2, baseY: y, height: 6.2, lineZ: z, depthBehind: 10 };
}

function addSideRail(group: THREE.Group, x: number, y: number, z: number, len: number): void {
  const rail = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 1.4, len),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 })
  );
  rail.position.set(x, y + 0.7, z);
  rail.receiveShadow = true;
  group.add(rail);
}

function addSpinner(
  group: THREE.Group,
  hazards: MovingHazard[],
  solidCylinders: SolidCylinder[],
  x: number,
  y: number,
  z: number,
  barLen: number,
  color: number,
  speed: number
): void {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.7, 0.8, 1.8, 12),
    new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.45 })
  );
  hub.position.y = 0.9;
  const bar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, barLen, 10),
    new THREE.MeshStandardMaterial({ color, roughness: 0.42 })
  );
  bar.rotation.z = Math.PI / 2;
  bar.position.y = 0.9;
  pivot.add(hub, bar);
  group.add(pivot);
  solidCylinders.push({ x, z, minY: y, maxY: y + 1.8, radius: 0.75 });
  hazards.push({
    kind: 'spinner',
    mesh: pivot,
    x,
    y: y + 0.9,
    z,
    halfW: barLen / 2,
    halfH: 0.65,
    angle: Math.random() * Math.PI * 2,
    angularSpeed: speed,
  });
}

function addBoxVault(
  group: THREE.Group,
  platforms: PlatformBox[],
  solidBoxes: SolidBox[],
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  color = 0xd9a066
): void {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: 0.6 })
  );
  mesh.position.set(x, y + h / 2, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const cap = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.08, 0.2, d + 0.08),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.78 })
  );
  cap.position.set(x, y + h - 0.08, z);
  group.add(mesh, cap);
  platforms.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, y: y + h });
  solidBoxes.push({ minX: x - w / 2, maxX: x + w / 2, minY: y, maxY: y + h, minZ: z - d / 2, maxZ: z + d / 2 });
}

function addSpawnLine(spawnPoints: THREE.Vector3[], width: number, y: number, zStart: number): void {
  const cols = 6;
  for (let i = 0; i < 30; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const x = ((c + 0.5) / cols - 0.5) * Math.max(8, width - 3.2);
    spawnPoints.push(new THREE.Vector3(x, y, zStart + r * 1.45));
  }
}

export function buildExtraMinigameCourse(
  id: MinigameId,
  seed: number,
  anisotropy: number,
  totalPlayers = 12
): BuiltCourse {
  const scale = computeCourseScaleProfile(totalPlayers);
  const group = new THREE.Group();
  const platforms: PlatformBox[] = [];
  const hazards: MovingHazard[] = [];
  const solidBoxes: SolidBox[] = [];
  const solidCylinders: SolidCylinder[] = [];
  const boostPads: BoostPad[] = [];
  const spawnPoints: THREE.Vector3[] = [];
  const checkpoints: Array<{ z: number; x: number; y: number }> = [];
  const disposables: Array<{ dispose: () => void }> = [];

  let s = (seed || 2025) >>> 0;
  const rng = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };

  let finishZ = -90;
  let goalGate: GoalGateBounds | undefined;
  let previewWaypoints: PreviewWaypoint[] | undefined;
  let fallLimitY = -9;
  let boundsX = 14;
  let boundsZMin = -110;
  let boundsZMax = 16;
  let chalkboardMesh: THREE.Mesh | undefined;
  let chalkboardTextures: THREE.CanvasTexture[] | undefined;
  let chairs: ChairSlot[] | undefined;
  let hoops: ScoreHoop[] | undefined;
  let tamaireBalls: TamaireBall[] | undefined;
  let basketPos: THREE.Vector3 | undefined;
  let captureZoneRadius: number | undefined;
  let captureZoneMesh: THREE.Mesh | undefined;
  let isSlipperyCourse = false;

  const cw = scale.corridorWidth; // 16 / 18 / 20
  const hw = cw / 2;

  if (id === 'seesaw_court') {
    const startMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.72 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(cw, 1.2, 18), startMat);
    deck.position.set(0, -0.6, 5);
    deck.receiveShadow = true;
    group.add(deck);
    platforms.push({ minX: -hw, maxX: hw, minZ: -4, maxZ: 14, y: 0 });
    addSpawnLine(spawnPoints, cw, 0.25, 3);

    // 4 Giant Tilting Wooden Seesaws
    const seesawWood = new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.56 });
    const pivotMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 });
    const seesawZ = [-14, -34, -54, -74];
    seesawZ.forEach((sz, idx) => {
      const plankW = Math.min(18, cw + 1.0);
      const plankD = 12;
      const sg = new THREE.Group();
      sg.position.set(0, 0.2, sz);
      const plank = new THREE.Mesh(new THREE.BoxGeometry(plankW, 0.65, plankD), seesawWood);
      plank.castShadow = true;
      plank.receiveShadow = true;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.7, plankD), pivotMat);
      const railL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.7, plankD), new THREE.MeshStandardMaterial({ color: 0xfef08a }));
      railL.position.x = -plankW / 2 + 0.25;
      const railR = railL.clone();
      railR.position.x = plankW / 2 - 0.25;
      sg.add(plank, stripe, railL, railR);
      const fulcrum = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.1, 3.0, 12), pivotMat);
      fulcrum.rotation.x = Math.PI / 2;
      fulcrum.position.set(0, -1.3, sz);
      group.add(sg, fulcrum);
      platforms.push({
        minX: -plankW / 2,
        maxX: plankW / 2,
        minZ: sz - plankD / 2,
        maxZ: sz + plankD / 2,
        y: 0.52,
        isSeesaw: true,
        seesawPivotX: 0,
        seesawHalfW: plankW / 2,
        seesawTilt: idx % 2 === 0 ? 0.08 : -0.08,
        seesawGroup: sg,
      });

      // Safe bridge deck between seesaws
      if (idx < seesawZ.length - 1) {
        const bz = sz - 10;
        const b = new THREE.Mesh(new THREE.BoxGeometry(cw - 2, 1.0, 6.2), startMat);
        b.position.set(0, -0.5, bz);
        b.receiveShadow = true;
        group.add(b);
        platforms.push({ minX: -(hw - 1), maxX: hw - 1, minZ: bz - 3.1, maxZ: bz + 3.1, y: 0 });
        checkpoints.push({ x: 0, y: 0.2, z: bz });
      }
    });

    const endFloor = new THREE.Mesh(new THREE.BoxGeometry(cw, 1.2, 20), startMat);
    endFloor.position.set(0, -0.6, -90);
    endFloor.receiveShadow = true;
    group.add(endFloor);
    goalGate = addGoalArch(group, platforms, 0, 0, -88, cw, disposables);
    finishZ = -88;
    boundsX = hw + 2;
    boundsZMin = -99;
    boundsZMax = 15;
    fallLimitY = -7.5;
    addBunting(group, -24, cw + 4, 6.5);
    addBunting(group, -64, cw + 4, 6.5);
    addSchoolWallBackdrop(group, -110);
    previewWaypoints = [
      { pos: [14, 10, -24], lookAt: [0, 0.8, -50] },
      { pos: [-12, 8, -76], lookAt: [0, 1.5, -88] },
    ];
  } else if (id === 'blackboard_sprint') {
    const floorTex = createWoodFloorTexture(anisotropy);
    disposables.push(floorTex);
    floorTex.repeat.set(6, 22);
    const len = 114;
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(cw, 1.2, len),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.65 })
    );
    floor.position.set(0, -0.6, -45);
    floor.receiveShadow = true;
    group.add(floor);
    platforms.push({ minX: -hw, maxX: hw, minZ: -102, maxZ: 12, y: 0 });
    addSideRail(group, -hw, 0, -45, len);
    addSideRail(group, hw, 0, -45, len);
    addSpawnLine(spawnPoints, cw, 0.2, 2);

    // Sliding giant green chalkboards!
    const boardTex = createChalkboardTexture('通り抜け注意!', '隙間をダッシュ!', '#1f4d3f');
    disposables.push(boardTex);
    [-16, -38, -60].forEach((bz, i) => {
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(7.2, 3.6, 0.8),
        new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.8 })
      );
      board.position.set(0, 1.8, bz);
      board.castShadow = true;
      group.add(board);
      hazards.push({
        kind: 'pusher',
        mesh: board,
        x: 0,
        y: 1.8,
        z: bz,
        baseX: 0,
        halfW: 3.6,
        halfH: 1.8,
        halfD: 0.45,
        speed: 1.7 + i * 0.25,
        phase: i * 1.9,
      });
      checkpoints.push({ x: 0, y: 0.2, z: bz - 8 });
    });

    // Vault boxes + rotating mop bars + rolling volleyballs
    addBoxVault(group, platforms, solidBoxes, -3.5, 0, -27, 4.2, 1.25, 2.2);
    addBoxVault(group, platforms, solidBoxes, 3.5, 0, -27, 4.2, 1.25, 2.2);
    addSpinner(group, hazards, solidCylinders, 0, 0, -49, cw - 3.5, 0x38bdf8, 1.95);
    addSpinner(group, hazards, solidCylinders, 0, 0, -73, cw - 3.5, 0xfacc15, -2.1);

    for (let i = 0; i < 4; i++) {
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(1.45, 16, 14),
        new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0xf8fafc : 0x3b82f6, roughness: 0.35 })
      );
      const bx = -hw + 2.8 + ((i + 0.5) / 4) * (cw - 5.6);
      const bz = -20 - i * 18;
      ball.position.set(bx, 1.45, bz);
      ball.castShadow = true;
      group.add(ball);
      hazards.push({
        kind: 'giant_ball',
        mesh: ball,
        x: bx,
        y: 1.45,
        z: bz,
        radius: 1.45,
        speed: 10.5 + (i % 2) * 2.2,
        minZ: -86,
        maxZ: -10,
      });
    }

    goalGate = addGoalArch(group, platforms, 0, 0, -90, cw, disposables);
    finishZ = -90;
    boundsX = hw;
    boundsZMin = -101;
    boundsZMax = 11;
    addSchoolWallBackdrop(group, -112);
    previewWaypoints = [
      { pos: [10, 9, -15], lookAt: [0, 1.5, -55] },
      { pos: [-8, 8, -78], lookAt: [0, 1.8, -90] },
    ];
  } else if (id === 'slippery_hallway') {
    isSlipperyCourse = true;
    const waxTex = createCheckerTexture('#bae6fd', '#e0f2fe', anisotropy);
    disposables.push(waxTex);
    waxTex.repeat.set(4, 18);
    const len = 114;
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(cw, 1.2, len),
      new THREE.MeshStandardMaterial({ map: waxTex, roughness: 0.08, metalness: 0.18 })
    );
    floor.position.set(0, -0.6, -45);
    floor.receiveShadow = true;
    group.add(floor);
    platforms.push({ minX: -hw, maxX: hw, minZ: -102, maxZ: 12, y: 0, isSlippery: true });
    addSideRail(group, -hw, 0, -45, len);
    addSideRail(group, hw, 0, -45, len);
    addSpawnLine(spawnPoints, cw, 0.2, 2);

    // Slippery pinball pillars + boost strips + slalom dividers
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.25 });
    for (let i = 0; i < 6; i++) {
      const pz = -16 - i * 11;
      const offset = (i % 2 === 0 ? -1 : 1) * (hw * 0.42);
      [offset, -offset * 0.4].forEach((px, j) => {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 2.2, 16), pillarMat);
        cyl.position.set(px, 1.1, pz);
        cyl.castShadow = true;
        group.add(cyl);
        solidCylinders.push({ x: px, z: pz, minY: 0, maxY: 2.2, radius: 1.15, bounce: 13.5 });
        if (j === 0) checkpoints.push({ x: 0, y: 0.2, z: pz - 4 });
      });
      if (i % 2 === 1) {
        const pad = new THREE.Mesh(
          new THREE.PlaneGeometry(3.6, 4.8),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
        );
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(0, 0.04, pz - 4.5);
        group.add(pad);
        boostPads.push({ minX: -1.8, maxX: 1.8, minZ: pz - 6.9, maxZ: pz - 2.1, y: 0, dirX: 0, dirZ: -1, speed: 16 });
      }
    }

    goalGate = addGoalArch(group, platforms, 0, 0, -90, cw, disposables);
    finishZ = -90;
    boundsX = hw;
    boundsZMin = -101;
    boundsZMax = 11;
    addBunting(group, -45, cw + 2, 6.2);
    addSchoolWallBackdrop(group, -112);
    previewWaypoints = [
      { pos: [11, 8, -10], lookAt: [0, 1.0, -52] },
      { pos: [-10, 7, -76], lookAt: [0, 1.2, -90] },
    ];
  } else if (id === 'hula_relay') {
    const trackTex = createTrackTexture(anisotropy);
    disposables.push(trackTex);
    trackTex.repeat.set(1, 10);
    const len = 112;
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(cw, 1.2, len),
      new THREE.MeshStandardMaterial({ map: trackTex, roughness: 0.8 })
    );
    floor.position.set(0, -0.6, -44);
    floor.receiveShadow = true;
    group.add(floor);
    platforms.push({ minX: -hw, maxX: hw, minZ: -100, maxZ: 12, y: 0 });
    addSideRail(group, -hw, 0, -44, len);
    addSideRail(group, hw, 0, -44, len);
    addSpawnLine(spawnPoints, cw, 0.2, 2);

    // Spinning hula hoop gates + hurdle boxes
    const hoopColors = [0xf43f5e, 0xfacc15, 0x3b82f6, 0x22c55e];
    [-18, -36, -54, -72].forEach((hz, idx) => {
      const hoopGroup = new THREE.Group();
      hoopGroup.position.set(0, 2.4, hz);
      const torus = new THREE.Mesh(
        new THREE.TorusGeometry(2.6, 0.26, 12, 28),
        new THREE.MeshStandardMaterial({ color: hoopColors[idx % hoopColors.length], roughness: 0.3 })
      );
      hoopGroup.add(torus);
      group.add(hoopGroup);
      hazards.push({
        kind: 'hula_ring',
        mesh: hoopGroup,
        x: 0,
        y: 2.4,
        z: hz,
        radius: 2.6,
        angle: idx * 0.8,
        angularSpeed: 1.55 + idx * 0.2,
      });
      addBoxVault(group, platforms, solidBoxes, idx % 2 === 0 ? -4.5 : 4.5, 0, hz + 8, 3.8, 0.95, 1.6, 0xfb923c);
      checkpoints.push({ x: 0, y: 0.2, z: hz - 6 });
    });
    goalGate = addGoalArch(group, platforms, 0, 0, -88, cw, disposables);
    finishZ = -88;
    boundsX = hw;
    boundsZMin = -99;
    boundsZMax = 11;
    addBunting(group, -44, cw + 2, 6.8);
    addSchoolWallBackdrop(group, -110);
    previewWaypoints = [
      { pos: [12, 9, -20], lookAt: [0, 2.2, -56] },
      { pos: [-10, 7, -78], lookAt: [0, 2.0, -88] },
    ];
  } else if (id === 'dodgeball_cannon') {
    const size = scale.tier === 'large' ? 30 : 26;
    const h = size / 2;
    const floorTex = createWoodFloorTexture(anisotropy);
    disposables.push(floorTex);
    floorTex.repeat.set(5, 5);
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(size, 1.4, size),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.65 })
    );
    floor.position.set(0, -0.7, 0);
    floor.receiveShadow = true;
    group.add(floor);
    platforms.push({ minX: -h, maxX: h, minZ: -h, maxZ: h, y: 0 });

    // 4 Red/Blue pitching cannons firing bouncy dodgeballs across the gym!
    const cannonMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.5 });
    const ballMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.28 });
    const dirs: Array<[number, number, number, number]> = [
      [-h + 1, 0, 1, 0],
      [h - 1, 0, -1, 0],
      [0, -h + 1, 0, 1],
      [0, h - 1, 0, -1],
    ];
    dirs.forEach(([cx, cz, dx, dz], idx) => {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.2, 2.8, 14), cannonMat);
      barrel.position.set(cx, 1.35, cz);
      barrel.rotation.z = dx !== 0 ? Math.PI / 2 : 0;
      barrel.rotation.x = dz !== 0 ? Math.PI / 2 : 0;
      group.add(barrel);

      for (let b = 0; b < 2; b++) {
        const sphere = new THREE.Mesh(new THREE.SphereGeometry(1.15, 14, 12), ballMat);
        sphere.position.set(cx, 1.25, cz);
        sphere.castShadow = true;
        group.add(sphere);
        hazards.push({
          kind: 'dodge_ball',
          mesh: sphere,
          x: cx + dx * b * 12,
          y: 1.25,
          z: cz + dz * b * 12,
          radius: 1.15,
          vx: dx * (10.5 + idx * 0.9),
          vz: dz * (10.5 + idx * 0.9),
          baseX: cx,
          minZ: -h,
          maxZ: h,
          phase: b * 1.4 + idx * 0.6,
        });
      }
    });

    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2;
      spawnPoints.push(new THREE.Vector3(Math.cos(a) * 6.5, 0.2, Math.sin(a) * 6.5));
    }
    boundsX = h + 1;
    boundsZMin = -(h + 1);
    boundsZMax = h + 1;
    fallLimitY = -7;
    addSchoolWallBackdrop(group, -h - 16);
    previewWaypoints = [
      { pos: [h + 6, 13, h + 6], lookAt: [0, 1.2, 0] },
      { pos: [-(h + 6), 12, h + 4], lookAt: [0, 1.2, 0] },
    ];
  } else if (id === 'wobbly_desks') {
    const grid = scale.tier === 'large' ? 7 : 6;
    const spacing = 4.05;
    const deskTopMat = new THREE.MeshStandardMaterial({ color: 0xdfb982, roughness: 0.55 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.4, metalness: 0.55 });
    const offset = ((grid - 1) * spacing) / 2;
    for (let r = 0; r < grid; r++) {
      for (let c = 0; c < grid; c++) {
        const dx = c * spacing - offset;
        const dz = r * spacing - offset;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.45, 3.4), deskTopMat.clone());
        mesh.position.set(dx, 0, dz);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.2, 0.32), legMat);
        leg.position.set(0, -1.2, 0);
        mesh.add(leg);
        group.add(mesh);
        platforms.push({
          minX: dx - 1.7,
          maxX: dx + 1.7,
          minZ: dz - 1.7,
          maxZ: dz + 1.7,
          y: 0.22,
          baseY: 0,
          isVanishing: true,
          isWobbly: true,
          vanishState: 'solid',
          vanishTimer: 0,
          mesh,
        });
        if (spawnPoints.length < 30 && (r + c) % 1 === 0) {
          spawnPoints.push(new THREE.Vector3(dx, 0.4, dz));
        }
      }
    }
    boundsX = offset + 6;
    boundsZMin = -(offset + 6);
    boundsZMax = offset + 6;
    fallLimitY = -7;
    addSchoolWallBackdrop(group, -(offset + 20));
    previewWaypoints = [
      { pos: [offset + 8, 13, offset + 8], lookAt: [0, 0.2, 0] },
      { pos: [-(offset + 8), 11, offset + 6], lookAt: [0, 0.2, 0] },
    ];
  } else if (id === 'musical_chairs') {
    const rad = 16;
    const courtTex = createCheckerTexture('#ede9fe', '#ddd6fe', anisotropy);
    disposables.push(courtTex);
    courtTex.repeat.set(5, 5);
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(rad, rad + 0.5, 1.4, 32),
      new THREE.MeshStandardMaterial({ map: courtTex, roughness: 0.72 })
    );
    floor.position.set(0, -0.7, 0);
    floor.receiveShadow = true;
    group.add(floor);
    platforms.push({ minX: -rad, maxX: rad, minZ: -rad, maxZ: rad, y: 0 });

    const chairCount = Math.max(4, Math.min(20, Math.max(4, Math.floor(totalPlayers * 0.72))));
    chairs = [];
    const wood = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.6 });
    for (let i = 0; i < chairCount; i++) {
      const a = (i / chairCount) * Math.PI * 2;
      const rChair = chairCount > 10 ? 5.2 : 3.8;
      const cx = Math.cos(a) * rChair;
      const cz = Math.sin(a) * rChair;
      const cg = new THREE.Group();
      cg.position.set(cx, 0, cz);
      cg.rotation.y = -a + Math.PI / 2;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.16, 1.1), wood);
      seat.position.y = 0.62;
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 0.14), wood);
      back.position.set(0, 1.05, -0.48);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.55, 0.9), steel);
      base.position.y = 0.28;
      cg.add(seat, back, base);
      group.add(cg);
      chairs.push({ x: cx, y: 0, z: cz, mesh: cg, occupiedBy: null, active: true });
    }
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2;
      spawnPoints.push(new THREE.Vector3(Math.cos(a) * 11.2, 0.2, Math.sin(a) * 11.2));
    }
    boundsX = rad;
    boundsZMin = -rad;
    boundsZMax = rad;
    fallLimitY = -7;
    addBunting(group, -12, 26, 7.2);
    addSchoolWallBackdrop(group, -rad - 16);
    previewWaypoints = [
      { pos: [18, 12, 18], lookAt: [0, 0.8, 0] },
      { pos: [-16, 10, 14], lookAt: [0, 0.8, 0] },
    ];
  } else if (id === 'area_tug') {
    const size = 28;
    const h = size / 2;
    const floorTex = createCheckerTexture('#cffafe', '#a5f3fc', anisotropy);
    disposables.push(floorTex);
    floorTex.repeat.set(6, 6);
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(h, h + 0.5, 1.4, 32),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.72 })
    );
    floor.position.set(0, -0.7, 0);
    floor.receiveShadow = true;
    group.add(floor);
    platforms.push({ minX: -h, maxX: h, minZ: -h, maxZ: h, y: 0 });

    captureZoneRadius = 5.8;
    captureZoneMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(captureZoneRadius, captureZoneRadius, 0.14, 32),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.35, roughness: 0.4 })
    );
    captureZoneMesh.position.set(0, 0.04, 0);
    group.add(captureZoneMesh);

    addSpinner(group, hazards, solidCylinders, 0, 0, 0, 10.5, 0x06b6d4, 1.1);
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2;
      spawnPoints.push(new THREE.Vector3(Math.cos(a) * 10.5, 0.2, Math.sin(a) * 10.5));
    }
    boundsX = h + 1;
    boundsZMin = -(h + 1);
    boundsZMax = h + 1;
    fallLimitY = -7;
    addSchoolWallBackdrop(group, -h - 16);
    previewWaypoints = [
      { pos: [16, 12, 16], lookAt: [0, 0.5, 0] },
      { pos: [-14, 10, 12], lookAt: [0, 0.5, 0] },
    ];
  } else if (id === 'hoop_jump') {
    const size = 32;
    const h = size / 2;
    const courtTex = createCheckerTexture('#fef9c3', '#fde68a', anisotropy);
    disposables.push(courtTex);
    courtTex.repeat.set(6, 6);
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(size, 1.4, size),
      new THREE.MeshStandardMaterial({ map: courtTex, roughness: 0.78 })
    );
    floor.position.set(0, -0.7, 0);
    floor.receiveShadow = true;
    group.add(floor);
    platforms.push({ minX: -h, maxX: h, minZ: -h, maxZ: h, y: 0 });

    hoops = [];
    for (let i = 0; i < 8; i++) {
      const isGold = i < 2;
      const hx = (rng() - 0.5) * 20;
      const hz = (rng() - 0.5) * 20;
      const hy = isGold ? 2.6 : 1.75;
      const mesh = new THREE.Mesh(
        new THREE.TorusGeometry(1.55, 0.22, 10, 22),
        new THREE.MeshStandardMaterial({
          color: isGold ? 0xfacc15 : 0x06b6d4,
          emissive: isGold ? 0xeab308 : 0x0891b2,
          emissiveIntensity: 0.45,
        })
      );
      mesh.position.set(hx, hy, hz);
      group.add(mesh);
      hoops.push({ x: hx, y: hy, z: hz, points: isGold ? 3 : 1, radius: 1.8, cooldown: 0, mesh });
    }
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2;
      spawnPoints.push(new THREE.Vector3(Math.cos(a) * 12, 0.2, Math.sin(a) * 12));
    }
    boundsX = h - 0.6;
    boundsZMin = -(h - 0.6);
    boundsZMax = h - 0.6;
    fallLimitY = -7;
    addBunting(group, -12, 28, 7.2);
    addSchoolWallBackdrop(group, -h - 18);
    previewWaypoints = [
      { pos: [18, 12, 18], lookAt: [0, 2.0, 0] },
      { pos: [-16, 10, 14], lookAt: [0, 2.0, 0] },
    ];
  } else if (id === 'tamaire_dash') {
    const size = 32;
    const h = size / 2;
    const courtTex = createCheckerTexture('#fee2e2', '#fecaca', anisotropy);
    disposables.push(courtTex);
    courtTex.repeat.set(6, 6);
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(size, 1.4, size),
      new THREE.MeshStandardMaterial({ map: courtTex, roughness: 0.8 })
    );
    floor.position.set(0, -0.7, 0);
    floor.receiveShadow = true;
    group.add(floor);
    platforms.push({ minX: -h, maxX: h, minZ: -h, maxZ: h, y: 0 });

    // Central red festival basket (カゴ)
    basketPos = new THREE.Vector3(0, 0, 0);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.28, 4.2, 10),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 })
    );
    pole.position.set(0, 2.1, 0);
    const basket = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 1.35, 1.6, 16, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xef4444, side: THREE.DoubleSide, roughness: 0.5 })
    );
    basket.position.set(0, 3.8, 0);
    const basketZone = new THREE.Mesh(
      new THREE.RingGeometry(2.0, 2.75, 24),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
    );
    basketZone.rotation.x = -Math.PI / 2;
    basketZone.position.y = 0.05;
    group.add(pole, basket, basketZone);
    solidCylinders.push({ x: 0, z: 0, minY: 0, maxY: 2.2, radius: 0.45 });

    tamaireBalls = [];
    const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + (rng() - 0.5) * 0.25;
      const rad = 6 + (i % 3) * 3.1;
      const bx = Math.cos(a) * rad;
      const bz = Math.sin(a) * rad;
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), i % 2 === 0 ? redMat : whiteMat);
      mesh.position.set(bx, 0.48, bz);
      mesh.castShadow = true;
      group.add(mesh);
      tamaireBalls.push({ x: bx, y: 0.48, z: bz, active: true, respawnTimer: 0, mesh });
    }
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2;
      spawnPoints.push(new THREE.Vector3(Math.cos(a) * 12.2, 0.2, Math.sin(a) * 12.2));
    }
    boundsX = h - 0.6;
    boundsZMin = -(h - 0.6);
    boundsZMax = h - 0.6;
    fallLimitY = -7;
    addSchoolWallBackdrop(group, -h - 18);
    previewWaypoints = [
      { pos: [18, 12, 18], lookAt: [0, 2.0, 0] },
      { pos: [-16, 11, 12], lookAt: [0, 2.0, 0] },
    ];
  } else if (id === 'memory_catch') {
    const grid = 6;
    const tileSize = 4.2;
    const gap = 0.26;
    const off = ((grid - 1) * (tileSize + gap)) / 2;
    const texCache = MEMORY_CATCH_ITEMS.map((item) => {
      const t = createMemoryTileTexture(item.hex, item.mark, item.label, anisotropy);
      disposables.push(t);
      return t;
    });
    for (let r = 0; r < grid; r++) {
      for (let c = 0; c < grid; c++) {
        const idx = (r * 2 + c + Math.floor(rng() * MEMORY_CATCH_ITEMS.length)) % MEMORY_CATCH_ITEMS.length;
        const tx = c * (tileSize + gap) - off;
        const tz = r * (tileSize + gap) - off;
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(tileSize, 0.7, tileSize),
          new THREE.MeshStandardMaterial({ map: texCache[idx], roughness: 0.45 })
        );
        mesh.position.set(tx, -0.35, tz);
        mesh.receiveShadow = true;
        group.add(mesh);
        platforms.push({
          minX: tx - tileSize / 2,
          maxX: tx + tileSize / 2,
          minZ: tz - tileSize / 2,
          maxZ: tz + tileSize / 2,
          y: 0,
          isMemoryTile: true,
          memoryItemIdx: idx,
          vanishState: 'solid',
          mesh,
        });
        if (spawnPoints.length < 30) {
          spawnPoints.push(new THREE.Vector3(tx, 0.2, tz));
        }
      }
    }
    chalkboardTextures = MEMORY_CATCH_ITEMS.map((item) => {
      const t = createChalkboardTexture(`${item.mark} ${item.label}`, '同じイラストへ走れ！', '#1e463a', item.hex, item.mark);
      disposables.push(t);
      return t;
    });
    const boardZ = -(off + 7);
    chalkboardMesh = new THREE.Mesh(
      new THREE.BoxGeometry(16, 6.2, 0.55),
      new THREE.MeshBasicMaterial({ map: chalkboardTextures[0] })
    );
    chalkboardMesh.position.set(0, 6.2, boardZ);
    group.add(chalkboardMesh);
    boundsX = off + 4;
    boundsZMin = -(off + 4);
    boundsZMax = off + 4;
    fallLimitY = -8;
    addSchoolWallBackdrop(group, boardZ - 18);
    previewWaypoints = [
      { pos: [off + 6, 15, off + 6], lookAt: [0, 2.0, -4] },
      { pos: [-(off + 6), 14, off + 2], lookAt: [0, 2.0, -4] },
    ];
  } else if (id === 'balloon_pop') {
    const grid = 6;
    const spacing = 3.85;
    const off = ((grid - 1) * spacing) / 2;
    const colors = [0x38bdf8, 0xf472b6, 0xa78bfa, 0x34d399];
    for (let r = 0; r < grid; r++) {
      for (let c = 0; c < grid; c++) {
        const bx = c * spacing - off;
        const bz = r * spacing - off;
        const mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(1.68, 1.48, 0.85, 16),
          new THREE.MeshStandardMaterial({ color: colors[(r + c) % colors.length], roughness: 0.25 })
        );
        mesh.position.set(bx, -0.4, bz);
        mesh.receiveShadow = true;
        group.add(mesh);
        platforms.push({
          minX: bx - 1.65,
          maxX: bx + 1.65,
          minZ: bz - 1.65,
          maxZ: bz + 1.65,
          y: 0.05,
          baseY: -0.4,
          isHex: true,
          hexX: bx,
          hexZ: bz,
          hexRadius: 1.68,
          isVanishing: true,
          isBalloon: true,
          vanishState: 'solid',
          vanishTimer: 0,
          mesh,
        });
        if (spawnPoints.length < 30) {
          spawnPoints.push(new THREE.Vector3(bx, 0.25, bz));
        }
      }
    }
    addSpinner(group, hazards, solidCylinders, 0, 0, 0, 14, 0xfacc15, 1.25);
    boundsX = off + 4;
    boundsZMin = -(off + 4);
    boundsZMax = off + 4;
    fallLimitY = -7;
    addSchoolWallBackdrop(group, -(off + 18));
    previewWaypoints = [
      { pos: [off + 8, 13, off + 8], lookAt: [0, 0.2, 0] },
      { pos: [-(off + 8), 11, off + 5], lookAt: [0, 0.2, 0] },
    ];
  } else {
    // 20. 頂上フラッグ争奪 (summit_flag) — grand finale uphill climb!
    const trackTex = createTrackTexture(anisotropy);
    disposables.push(trackTex);
    trackTex.repeat.set(1, 14);
    const rise = 12;
    const slopeStartZ = 6;
    const slopeEndZ = -90;
    const slopeLen = Math.hypot(slopeStartZ - slopeEndZ, rise);
    const slopeAng = Math.atan2(rise, slopeStartZ - slopeEndZ);

    const startFlat = new THREE.Mesh(
      new THREE.BoxGeometry(cw, 1.4, 14),
      new THREE.MeshStandardMaterial({ map: trackTex, roughness: 0.8 })
    );
    startFlat.position.set(0, -0.7, 12);
    group.add(startFlat);
    platforms.push({ minX: -hw, maxX: hw, minZ: 5, maxZ: 19, y: 0 });
    addSpawnLine(spawnPoints, cw, 0.2, 8);

    const ramp = new THREE.Mesh(
      new THREE.BoxGeometry(cw, 1.6, slopeLen),
      new THREE.MeshStandardMaterial({ map: trackTex, roughness: 0.8 })
    );
    ramp.position.set(0, rise / 2 - 0.8, (slopeStartZ + slopeEndZ) / 2);
    ramp.rotation.x = slopeAng;
    ramp.receiveShadow = true;
    group.add(ramp);
    platforms.push({
      minX: -hw,
      maxX: hw,
      minZ: slopeEndZ,
      maxZ: slopeStartZ,
      y: 0,
      slopeStartZ,
      slopeEndZ,
      slopeStartY: 0,
      slopeEndY: rise,
    });

    const summitDeck = new THREE.Mesh(
      new THREE.BoxGeometry(cw, 1.6, 20),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.6 })
    );
    summitDeck.position.set(0, rise - 0.8, -100);
    group.add(summitDeck);

    // Golden Championship Flag at Summit!
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, 8, 10),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.7, roughness: 0.25 })
    );
    pole.position.set(0, rise + 4, -97);
    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 1.6, 0.14),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 })
    );
    flag.position.set(1.6, rise + 7.1, -97);
    group.add(pole, flag);

    // Spinning bars & giant rolling balls coming down the steep climb
    for (let i = 0; i < 6; i++) {
      const bx = -hw + 2.5 + ((i + 0.5) / 6) * (cw - 5);
      const bz = -16 - i * 12;
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(1.65, 16, 14),
        new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0xfacc15 : 0xef4444, roughness: 0.35 })
      );
      ball.castShadow = true;
      group.add(ball);
      hazards.push({
        kind: 'giant_ball',
        mesh: ball,
        x: bx,
        y: 2,
        z: bz,
        radius: 1.65,
        speed: 12.5 + (i % 3) * 2.0,
        minZ: slopeEndZ + 2,
        maxZ: slopeStartZ,
        slopeStartZ,
        slopeEndZ,
        slopeStartY: 0,
        slopeEndY: rise,
        slopeHalfW: hw - 1.5,
      });
    }
    addSpinner(group, hazards, solidCylinders, 0, rise * 0.45, -36, cw - 3.0, 0x38bdf8, 1.85);
    addSpinner(group, hazards, solidCylinders, 0, rise * 0.78, -68, cw - 3.0, 0xef4444, -2.05);

    goalGate = addGoalArch(group, platforms, 0, rise, -96, cw, disposables);
    finishZ = -96;
    boundsX = hw;
    boundsZMin = -108;
    boundsZMax = 18;
    fallLimitY = -7;
    addBunting(group, -28, cw + 4, 9.5);
    addBunting(group, -68, cw + 4, 15.0);
    addSchoolWallBackdrop(group, -118);
    previewWaypoints = [
      { pos: [14, 14, -18], lookAt: [0, 7, -64] },
      { pos: [-10, rise + 8, -82], lookAt: [0, rise + 3, -96] },
    ];
  }

  return {
    group,
    platforms,
    hazards,
    solidBoxes,
    solidCylinders,
    boostPads,
    spawnPoints,
    checkpoints,
    finishZ,
    goalGate,
    previewWaypoints,
    fallLimitY,
    boundsX,
    boundsZMin,
    boundsZMax,
    chalkboardMesh,
    chalkboardTextures,
    chairs,
    hoops,
    tamaireBalls,
    basketPos,
    captureZoneRadius,
    captureZoneMesh,
    isSlipperyCourse,
    disposables,
    groundHeightAt: makeGroundHelper(platforms),
  };
}
