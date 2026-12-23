import * as THREE from 'three';
import { COLOR_FLOOR_PALETTE, MinigameId } from '../types/game';
import {
  createChalkboardTexture,
  createCheckerTexture,
  createColorTileTexture,
  createDoorTexture,
  createGoalBannerTexture,
  createTrackTexture,
  createWoodFloorTexture,
} from './textures';
import {
  computeCourseScaleProfile,
  generateDoorMazeLayout,
  generateNonAdjacentColorGrid,
  getClassroomSeatTransform,
  GoalGateBounds,
  MazeEdgeType,
  SolidBox,
  SolidCylinder,
} from './rules';
import { buildExtraMinigameCourse, EXTRA_MINIGAME_IDS } from './extraCourses';

export interface PlatformBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
  slopeStartX?: number;
  slopeEndX?: number;
  slopeStartZ?: number;
  slopeEndZ?: number;
  slopeStartY?: number;
  slopeEndY?: number;
  isGoal?: boolean;
  isVanishing?: boolean;
  isColorTile?: boolean;
  colorIdx?: number;
  vanishState?: 'solid' | 'shaking' | 'fallen';
  vanishTimer?: number;
  mesh?: THREE.Mesh;
  baseY?: number;
  isHex?: boolean;
  hexX?: number;
  hexZ?: number;
  hexRadius?: number;
  isSeesaw?: boolean;
  seesawPivotX?: number;
  seesawHalfW?: number;
  seesawTilt?: number;
  seesawGroup?: THREE.Group;
  isSlippery?: boolean;
  isWobbly?: boolean;
  isBalloon?: boolean;
  isMemoryTile?: boolean;
  memoryItemIdx?: number;
}

export interface ChairSlot {
  x: number;
  y: number;
  z: number;
  mesh: THREE.Group;
  occupiedBy: string | null;
  active: boolean;
}

export interface ScoreHoop {
  x: number;
  y: number;
  z: number;
  points: number;
  radius: number;
  cooldown: number;
  mesh: THREE.Mesh;
}

export interface TamaireBall {
  x: number;
  y: number;
  z: number;
  active: boolean;
  respawnTimer: number;
  mesh: THREE.Mesh;
}

export interface MovingHazard {
  kind: 'giant_ball' | 'spinner' | 'jump_bar' | 'fan_zone' | 'door' | 'pusher' | 'hula_ring' | 'dodge_ball';
  mesh: THREE.Object3D;
  x: number;
  y: number;
  z: number;
  radius?: number;
  halfW?: number;
  halfH?: number;
  halfD?: number;
  angle?: number;
  angularSpeed?: number;
  speed?: number;
  minZ?: number;
  maxZ?: number;
  vx?: number;
  vz?: number;
  baseX?: number;
  phase?: number;
  isRealDoor?: boolean;
  broken?: boolean;
  doorIdx?: number;
  axis?: 'x' | 'z';
  windDirX?: number;
  windStrength?: number;
  slopeStartZ?: number;
  slopeEndZ?: number;
  slopeStartY?: number;
  slopeEndY?: number;
  slopeHalfW?: number;
  baseY?: number;
}

export interface PreviewWaypoint {
  pos: [number, number, number];
  lookAt: [number, number, number];
}

export interface BoostPad {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
  dirX: number;
  dirZ: number;
  speed: number;
}

export interface BuiltCourse {
  group: THREE.Group;
  platforms: PlatformBox[];
  hazards: MovingHazard[];
  solidBoxes: SolidBox[];
  solidCylinders: SolidCylinder[];
  boostPads: BoostPad[];
  spawnPoints: THREE.Vector3[];
  checkpoints: Array<{ z: number; x: number; y: number }>;
  finishZ: number;
  goalGate?: GoalGateBounds;
  previewWaypoints?: PreviewWaypoint[];
  fallLimitY: number;
  boundsX: number;
  boundsZMin: number;
  boundsZMax: number;
  chalkboardMesh?: THREE.Mesh;
  chalkboardTextures?: THREE.CanvasTexture[];
  colorCount?: number;
  chairs?: ChairSlot[];
  hoops?: ScoreHoop[];
  tamaireBalls?: TamaireBall[];
  basketPos?: THREE.Vector3;
  captureZoneRadius?: number;
  captureZoneMesh?: THREE.Mesh;
  isSlipperyCourse?: boolean;
  disposables: Array<{ dispose: () => void }>;
  groundHeightAt: (x: number, z: number, playerY: number) => { y: number; platform: PlatformBox | null };
}

function addFestiveBunting(group: THREE.Group, z: number, width: number, y: number): void {
  const colors = [0xef4444, 0xfacc15, 0x3b82f6, 0x22c55e, 0xec4899];
  const cord = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, width + 1, 6),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  cord.rotation.z = Math.PI / 2;
  cord.position.set(0, y, z);
  group.add(cord);

  const count = Math.floor(width / 1.1);
  const flagGeo = new THREE.ConeGeometry(0.32, 0.65, 3);
  for (let i = 0; i < count; i++) {
    const f = new THREE.Mesh(
      flagGeo,
      new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.6 })
    );
    f.rotation.x = Math.PI;
    f.position.set(-width / 2 + 0.55 + i * 1.1, y - 0.34, z);
    group.add(f);
  }
}

function addGoalArch(group: THREE.Group, z: number, y: number, width: number): void {
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.4 });
  const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 7, 12), poleMat);
  postL.position.set(-width / 2 + 0.6, y + 3.5, z);
  postL.castShadow = true;
  const postR = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 7, 12), poleMat);
  postR.position.set(width / 2 - 0.6, y + 3.5, z);
  postR.castShadow = true;
  const bannerTex = createGoalBannerTexture();
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.8, 1.9, 0.38),
    new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.5 })
  );
  banner.position.set(0, y + 6.4, z);
  banner.castShadow = true;
  group.add(postL, postR, banner);
}

function addGoalLineTape(group: THREE.Group, z: number, y: number, width: number): void {
  const segCount = Math.max(8, Math.floor(width / 0.9));
  const segW = width / segCount;
  const geo = new THREE.BoxGeometry(segW, 0.04, 0.52);
  const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  for (let i = 0; i < segCount; i++) {
    const seg = new THREE.Mesh(geo, i % 2 === 0 ? redMat : whiteMat);
    seg.position.set(-width / 2 + segW / 2 + i * segW, y + 0.025, z);
    seg.receiveShadow = true;
    group.add(seg);
  }
}

function addCheckpointStripe(group: THREE.Group, z: number, y: number, width: number): void {
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.04, 0.65),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.45, emissive: 0x0284c7, emissiveIntensity: 0.25 })
  );
  stripe.position.set(0, y + 0.025, z);
  group.add(stripe);
}

function addVaultBox(
  group: THREE.Group,
  platforms: PlatformBox[],
  solidBoxes: SolidBox[],
  x: number,
  baseY: number,
  z: number,
  w: number,
  h: number,
  d: number
): void {
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(w, h - 0.22, d),
    new THREE.MeshStandardMaterial({ color: 0xd99b52, roughness: 0.65 })
  );
  body.position.set(x, baseY + (h - 0.22) / 2, z);
  body.castShadow = true;
  body.receiveShadow = true;

  const cushion = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.14, 0.24, d + 0.14),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.72 })
  );
  cushion.position.set(x, baseY + h - 0.12, z);
  cushion.castShadow = true;
  cushion.receiveShadow = true;
  group.add(body, cushion);

  platforms.push({
    minX: x - w / 2,
    maxX: x + w / 2,
    minZ: z - d / 2,
    maxZ: z + d / 2,
    y: baseY + h,
  });
  solidBoxes.push({
    minX: x - w / 2,
    maxX: x + w / 2,
    minY: baseY,
    maxY: baseY + h,
    minZ: z - d / 2,
    maxZ: z + d / 2,
  });
}

function addBouncyBumper(
  group: THREE.Group,
  solidCylinders: SolidCylinder[],
  x: number,
  baseY: number,
  z: number,
  radius = 1.15,
  height = 2.0,
  bounce = 13.5
): void {
  const bumper = new THREE.Group();
  bumper.position.set(x, baseY, z);

  const core = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius * 1.06, height, 18),
    new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.35 })
  );
  core.position.y = height / 2;
  core.castShadow = true;
  core.receiveShadow = true;

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.96, 0.2, 10, 20),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.32 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = height * 0.52;

  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.85, radius, 0.25, 16),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 })
  );
  cap.position.y = height + 0.1;

  bumper.add(core, ring, cap);
  group.add(bumper);

  solidCylinders.push({
    x,
    z,
    minY: baseY,
    maxY: baseY + height + 0.2,
    radius,
    bounce,
  });
}

function addBoostPad(
  group: THREE.Group,
  boostPads: BoostPad[],
  x: number,
  baseY: number,
  z: number,
  width: number,
  length: number,
  slopeAngle = 0,
  speed = 14.5
): void {
  const padGroup = new THREE.Group();
  padGroup.position.set(x, baseY + 0.04, z);
  padGroup.rotation.x = slopeAngle;

  const base = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.06, length),
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.38,
      roughness: 0.35,
    })
  );
  base.receiveShadow = true;
  padGroup.add(base);

  const arrowMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const arrowCount = Math.max(2, Math.floor(length / 2.2));
  for (let i = 0; i < arrowCount; i++) {
    const az = length / 2 - 1.1 - i * (length / arrowCount);
    const barL = new THREE.Mesh(new THREE.BoxGeometry(width * 0.36, 0.08, 0.26), arrowMat);
    barL.position.set(-width * 0.14, 0.03, az);
    barL.rotation.y = Math.PI / 5;
    const barR = new THREE.Mesh(new THREE.BoxGeometry(width * 0.36, 0.08, 0.26), arrowMat);
    barR.position.set(width * 0.14, 0.03, az);
    barR.rotation.y = -Math.PI / 5;
    padGroup.add(barL, barR);
  }
  group.add(padGroup);

  boostPads.push({
    minX: x - width / 2,
    maxX: x + width / 2,
    minZ: z - length / 2,
    maxZ: z + length / 2,
    y: baseY,
    dirX: 0,
    dirZ: -1,
    speed,
  });
}

function addPusherWall(
  group: THREE.Group,
  hazards: MovingHazard[],
  baseX: number,
  baseY: number,
  z: number,
  width: number,
  height: number,
  depth: number,
  amp: number,
  speed: number,
  phase: number
): void {
  const wallGroup = new THREE.Group();
  wallGroup.position.set(baseX, baseY + height / 2, z);

  const block = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.38, metalness: 0.12 })
  );
  block.castShadow = true;
  block.receiveShadow = true;
  wallGroup.add(block);

  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.12, 0.45, depth + 0.12),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.45 })
  );
  trim.position.y = height / 2 - 0.25;
  wallGroup.add(trim);

  const rail = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, amp * 2 + width + 0.6, 8),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.6 })
  );
  rail.rotation.z = Math.PI / 2;
  rail.position.set(baseX, baseY + height + 0.28, z);
  group.add(rail, wallGroup);

  hazards.push({
    kind: 'pusher',
    mesh: wallGroup,
    x: baseX,
    y: baseY + height / 2,
    z,
    baseX,
    baseY: baseY + height / 2,
    halfW: width / 2,
    halfH: height / 2,
    halfD: depth / 2,
    radius: amp,
    speed,
    phase,
  });
}

function addSpinnerBar(
  group: THREE.Group,
  hazards: MovingHazard[],
  solidCylinders: SolidCylinder[],
  z: number,
  baseY: number,
  barLength: number,
  colorHex: number,
  angle: number,
  angularSpeed: number
): void {
  const spinner = new THREE.Group();
  spinner.position.set(0, baseY + 0.9, z);
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.9, 2.1, 12),
    new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.4, metalness: 0.3 })
  );
  const bar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.36, barLength, 12),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.42 })
  );
  bar.rotation.z = Math.PI / 2;
  bar.castShadow = true;
  spinner.add(hub, bar);
  group.add(spinner);
  hazards.push({
    kind: 'spinner',
    mesh: spinner,
    x: 0,
    y: baseY + 0.9,
    z,
    halfW: barLength / 2,
    halfH: 0.55,
    angle,
    angularSpeed,
  });
  solidCylinders.push({
    x: 0,
    z,
    minY: baseY,
    maxY: baseY + 2.1,
    radius: 0.92,
  });
}

function addWallFan(
  group: THREE.Group,
  hazards: MovingHazard[],
  z: number,
  baseY: number,
  halfWidth: number,
  dir: number,
  windStrength: number
): void {
  const fanGroup = new THREE.Group();
  fanGroup.position.set(-dir * (halfWidth + 0.2), baseY + 2.1, z);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(2.1, 0.28, 10, 20),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.35, metalness: 0.4 })
  );
  ring.rotation.y = Math.PI / 2;
  const blades = new THREE.Group();
  for (let b = 0; b < 4; b++) {
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 1.8, 0.65),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 })
    );
    blade.rotation.x = (b * Math.PI) / 2;
    blade.position.y = Math.cos((b * Math.PI) / 2) * 0.9;
    blade.position.z = Math.sin((b * Math.PI) / 2) * 0.9;
    blades.add(blade);
  }
  fanGroup.add(ring, blades);
  group.add(fanGroup);
  hazards.push({
    kind: 'fan_zone',
    mesh: blades,
    x: 0,
    y: baseY + 1.5,
    z,
    halfW: halfWidth,
    halfD: 4.5,
    windDirX: dir,
    windStrength,
    angle: 0,
    angularSpeed: 9,
  });
}

function addDoorRow(params: {
  group: THREE.Group;
  hazards: MovingHazard[];
  solidBoxes: SolidBox[];
  doorTex: THREE.CanvasTexture;
  wallMat: THREE.Material;
  jambMat: THREE.Material;
  z: number;
  baseY: number;
  corridorWidth: number;
  doorCount: number;
  rng: () => number;
  nextDoorIdx: () => number;
}): void {
  const { group, hazards, solidBoxes, doorTex, wallMat, jambMat, z, baseY, corridorWidth, doorCount, rng, nextDoorIdx } = params;
  const halfCorridor = corridorWidth / 2;
  const doorW = Math.min(2.6, (corridorWidth - 1.4) / doorCount - 0.8);
  const gap = (corridorWidth - doorCount * doorW) / (doorCount + 1);
  const realSet = new Set<number>();
  realSet.add(Math.floor(rng() * doorCount));
  if (doorCount >= 4) realSet.add((Math.floor(rng() * (doorCount - 1)) + 1 + [...realSet][0]) % doorCount);

  let cursorX = -halfCorridor;
  for (let d = 0; d < doorCount; d++) {
    const doorCenterX = -halfCorridor + gap + doorW / 2 + d * (doorW + gap);
    const segLeft = cursorX;
    const segRight = doorCenterX - doorW / 2 - 0.12;
    const segW = segRight - segLeft;
    if (segW > 0.1) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(segW, 5.2, 0.9), wallMat);
      wall.position.set(segLeft + segW / 2, baseY + 2.6, z);
      wall.castShadow = true;
      group.add(wall);
      solidBoxes.push({
        minX: segLeft,
        maxX: segRight,
        minY: baseY,
        maxY: baseY + 5.2,
        minZ: z - 0.45,
        maxZ: z + 0.45,
      });
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.24, 1.4, 0.9), wallMat);
    header.position.set(doorCenterX, baseY + 4.5, z);
    group.add(header);
    solidBoxes.push({
      minX: doorCenterX - doorW / 2 - 0.12,
      maxX: doorCenterX + doorW / 2 + 0.12,
      minY: baseY + 3.8,
      maxY: baseY + 5.2,
      minZ: z - 0.45,
      maxZ: z + 0.45,
    });
    [-doorW / 2 - 0.06, doorW / 2 + 0.06].forEach((jx) => {
      const j = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.82, 1.06), jambMat);
      j.position.set(doorCenterX + jx, baseY + 1.9, z);
      group.add(j);
    });

    const doorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(doorW, 3.7, 0.25),
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: doorTex, roughness: 0.55 })
    );
    doorMesh.position.set(doorCenterX, baseY + 1.85, z);
    doorMesh.castShadow = true;
    group.add(doorMesh);

    hazards.push({
      kind: 'door',
      mesh: doorMesh,
      x: doorCenterX,
      y: baseY + 1.85,
      z,
      halfW: doorW / 2,
      halfH: 1.85,
      halfD: 0.45,
      isRealDoor: realSet.has(d),
      broken: false,
      doorIdx: nextDoorIdx(),
    });

    cursorX = doorCenterX + doorW / 2 + 0.12;
  }
  const endW = halfCorridor - cursorX;
  if (endW > 0.1) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(endW, 5.2, 0.9), wallMat);
    wall.position.set(cursorX + endW / 2, baseY + 2.6, z);
    wall.castShadow = true;
    group.add(wall);
    solidBoxes.push({
      minX: cursorX,
      maxX: halfCorridor,
      minY: baseY,
      maxY: baseY + 5.2,
      minZ: z - 0.45,
      maxZ: z + 0.45,
    });
  }
}

function addMazeEdgeSegment(params: {
  group: THREE.Group;
  hazards: MovingHazard[];
  solidBoxes: SolidBox[];
  doorTex: THREE.CanvasTexture;
  wallMat: THREE.Material;
  railCapMat: THREE.Material;
  jambMat: THREE.Material;
  edgeType: MazeEdgeType;
  axis: 'x' | 'z';
  cx: number;
  cz: number;
  span: number;
  baseY: number;
  wallHeight: number;
  wallThick: number;
  nextDoorIdx: () => number;
}): void {
  const {
    group,
    hazards,
    solidBoxes,
    doorTex,
    wallMat,
    railCapMat,
    jambMat,
    edgeType,
    axis,
    cx,
    cz,
    span,
    baseY,
    wallHeight,
    wallThick,
    nextDoorIdx,
  } = params;
  if (edgeType === 'open') return;

  const halfThick = wallThick / 2;

  const placeWallBox = (offset: number, segSpan: number, yLow: number, yHigh: number) => {
    const h = yHigh - yLow;
    if (segSpan <= 0.08 || h <= 0.05) return;
    const w = axis === 'x' ? segSpan : wallThick;
    const d = axis === 'x' ? wallThick : segSpan;
    const px = axis === 'x' ? cx + offset : cx;
    const pz = axis === 'x' ? cz : cz + offset;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    mesh.position.set(px, yLow + h / 2, pz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    // Top wooden trim rail makes maze walls crisp & easy to read from elevated chase cam
    if (yHigh >= baseY + wallHeight - 0.1) {
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(axis === 'x' ? segSpan + 0.06 : wallThick + 0.14, 0.22, axis === 'x' ? wallThick + 0.14 : segSpan + 0.06),
        railCapMat
      );
      cap.position.set(px, yHigh + 0.06, pz);
      group.add(cap);
    }

    solidBoxes.push({
      minX: px - w / 2,
      maxX: px + w / 2,
      minY: yLow,
      maxY: yHigh,
      minZ: pz - d / 2,
      maxZ: pz + d / 2,
    });
  };

  if (edgeType === 'wall') {
    placeWallBox(0, span + wallThick * 0.2, baseY, baseY + wallHeight);
    return;
  }

  // Door edge ('real_door' or 'fake_door') with flanking solid walls & top header
  const doorW = Math.min(2.65, span - 1.35);
  const sideSpan = (span - doorW) / 2;
  const doorH = Math.min(2.6, wallHeight - 0.48);

  placeWallBox(-(doorW / 2 + sideSpan / 2), sideSpan, baseY, baseY + wallHeight);
  placeWallBox(doorW / 2 + sideSpan / 2, sideSpan, baseY, baseY + wallHeight);
  placeWallBox(0, doorW + 0.18, baseY + doorH, baseY + wallHeight);

  // Door jamb frames
  [-doorW / 2 - 0.08, doorW / 2 + 0.08].forEach((jo) => {
    const j = new THREE.Mesh(
      new THREE.BoxGeometry(
        axis === 'x' ? 0.18 : wallThick + 0.16,
        doorH + 0.08,
        axis === 'x' ? wallThick + 0.16 : 0.18
      ),
      jambMat
    );
    j.position.set(axis === 'x' ? cx + jo : cx, baseY + doorH / 2, axis === 'x' ? cz : cz + jo);
    group.add(j);
  });

  const doorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(
      axis === 'x' ? doorW : 0.24,
      doorH,
      axis === 'x' ? 0.24 : doorW
    ),
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: doorTex, roughness: 0.55 })
  );
  doorMesh.position.set(cx, baseY + doorH / 2, cz);
  doorMesh.castShadow = true;
  group.add(doorMesh);

  hazards.push({
    kind: 'door',
    mesh: doorMesh,
    x: cx,
    y: baseY + doorH / 2,
    z: cz,
    halfW: doorW / 2,
    halfH: doorH / 2,
    halfD: halfThick,
    axis,
    isRealDoor: edgeType === 'real_door',
    broken: false,
    doorIdx: nextDoorIdx(),
  });
}

function addSchoolBackdrop(group: THREE.Group, zPos: number): void {
  // Stylized Japanese school building landmark in distance
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xfaf3e6, roughness: 0.82 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.55 });
  const winMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.15, metalness: 0.5 });

  const building = new THREE.Group();
  building.position.set(0, -1, zPos);

  const main = new THREE.Mesh(new THREE.BoxGeometry(44, 14, 10), wallMat);
  main.position.y = 7;
  building.add(main);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(45.5, 1.4, 11.2), roofMat);
  roof.position.y = 14.4;
  building.add(roof);

  // Clock tower centerpiece
  const tower = new THREE.Mesh(new THREE.BoxGeometry(7, 5.5, 7), wallMat);
  tower.position.set(0, 17, 1.5);
  building.add(tower);

  const clock = new THREE.Mesh(
    new THREE.CylinderGeometry(1.7, 1.7, 0.4, 20),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 })
  );
  clock.rotation.x = Math.PI / 2;
  clock.position.set(0, 17.2, 5.1);
  building.add(clock);

  const handH = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.0, 0.1), new THREE.MeshBasicMaterial({ color: 0x1e293b }));
  handH.position.set(0, 17.55, 5.36);
  const handM = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.35, 0.1), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  handM.position.set(0.45, 17.2, 5.38);
  handM.rotation.z = -1.1;
  building.add(handH, handM);

  // Windows
  for (let row = 0; row < 3; row++) {
    for (let col = -5; col <= 5; col++) {
      if (col === 0 && row === 0) continue;
      const win = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.2, 0.25), winMat);
      win.position.set(col * 3.6, 3.6 + row * 3.8, 5.05);
      building.add(win);
    }
  }
  group.add(building);
}

function addCampusTrees(group: THREE.Group, sideX: number, zPositions: number[]): void {
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5333, roughness: 0.9 });
  const leafPalette = [0x4ade80, 0x22c55e, 0xf9a8d4];
  zPositions.forEach((z, i) => {
    const tree = new THREE.Group();
    const s = 0.85 + (i % 3) * 0.16;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * s, 0.45 * s, 2.8 * s, 8), trunkMat);
    trunk.position.y = 1.4 * s;
    const foliage = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1.9 * s, 1),
      new THREE.MeshStandardMaterial({ color: leafPalette[i % leafPalette.length], roughness: 0.78 })
    );
    foliage.position.y = 3.8 * s;
    tree.add(trunk, foliage);
    tree.position.set(sideX, -2.5, z);
    group.add(tree);
  });
}

function makeStandardGroundHelper(platforms: PlatformBox[]) {
  return (x: number, z: number, playerY: number) => {
    let bestY = -999;
    let bestPlat: PlatformBox | null = null;
    for (const p of platforms) {
      if (p.vanishState === 'fallen') continue;
      if (p.isHex && p.hexX !== undefined && p.hexZ !== undefined && p.hexRadius !== undefined) {
        // Pointy-top regular hexagon check (with slight foot margin so edge landings feel fair)
        const dx = Math.abs(x - p.hexX);
        const dz = Math.abs(z - p.hexZ);
        const r = p.hexRadius + 0.24;
        const apothem = r * 0.8660254; // sqrt(3)/2
        if (dx > apothem || dz > r || dx * 0.5 + dz * 0.8660254 > apothem) continue;
      } else {
        if (x < p.minX - 0.32 || x > p.maxX + 0.32) continue;
        if (z < p.minZ - 0.32 || z > p.maxZ + 0.32) continue;
      }
      let py = p.y;
      if (
        p.slopeStartZ !== undefined &&
        p.slopeEndZ !== undefined &&
        p.slopeStartY !== undefined &&
        p.slopeEndY !== undefined
      ) {
        const t = THREE.MathUtils.clamp(
          (z - p.slopeStartZ) / (p.slopeEndZ - p.slopeStartZ),
          0,
          1
        );
        py = THREE.MathUtils.lerp(p.slopeStartY, p.slopeEndY, t);
      } else if (
        p.slopeStartX !== undefined &&
        p.slopeEndX !== undefined &&
        p.slopeStartY !== undefined &&
        p.slopeEndY !== undefined
      ) {
        const t = THREE.MathUtils.clamp(
          (x - p.slopeStartX) / (p.slopeEndX - p.slopeStartX),
          0,
          1
        );
        py = THREE.MathUtils.lerp(p.slopeStartY, p.slopeEndY, t);
      }
      if (py <= playerY + 1.05 && py > bestY) {
        bestY = py;
        bestPlat = p;
      }
    }
    return { y: bestY, platform: bestPlat };
  };
}

/**
 * 3D Title Courtyard scene (live flyover stage).
 */
export function buildTitleCourtyard(anisotropy: number): THREE.Group {
  const group = new THREE.Group();
  const trackTex = createTrackTexture(anisotropy);
  trackTex.repeat.set(3, 6);

  // Expansive campus lawn
  const lawn = new THREE.Mesh(
    new THREE.PlaneGeometry(180, 180),
    new THREE.MeshStandardMaterial({ color: 0x6ec368, roughness: 0.92 })
  );
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.y = -0.05;
  lawn.receiveShadow = true;
  group.add(lawn);

  // Red sports festival running track
  const track = new THREE.Mesh(
    new THREE.BoxGeometry(16, 0.2, 52),
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: trackTex, roughness: 0.8 })
  );
  track.position.set(0, 0, 0);
  track.receiveShadow = true;
  group.add(track);

  // Giant red & white festival balls
  const redBall = new THREE.Mesh(
    new THREE.SphereGeometry(2.1, 20, 16),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 })
  );
  redBall.position.set(-4.5, 2.2, -4);
  redBall.castShadow = true;
  const whiteBall = new THREE.Mesh(
    new THREE.SphereGeometry(2.1, 20, 16),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 })
  );
  whiteBall.position.set(4.5, 2.2, -8);
  whiteBall.castShadow = true;
  group.add(redBall, whiteBall);

  addGoalArch(group, -16, 0, 16);
  addFestiveBunting(group, -6, 18, 6.2);
  addFestiveBunting(group, 6, 18, 6.2);
  addSchoolBackdrop(group, -34);
  addCampusTrees(group, -16, [-22, -12, -2, 8, 18]);
  addCampusTrees(group, 16, [-22, -12, -2, 8, 18]);
  return group;
}

/**
 * 4x5 Japanese classroom lobby (20 desks & chairs).
 * Camera is fixed at +Z looking directly at the front of the chairs.
 * Seating starts at top-right (row 0, col 5) for 5x6 (30 seats).
 */
export function buildClassroomLobby(anisotropy: number): THREE.Group {
  const group = new THREE.Group();
  const woodTex = createWoodFloorTexture(anisotropy);
  woodTex.repeat.set(7, 6);

  // Wooden floor (expanded for 5x6 = 30 desks)
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(24, 0.3, 21),
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: woodTex, roughness: 0.65 })
  );
  floor.position.y = -0.15;
  floor.receiveShadow = true;
  group.add(floor);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf6f1e4, roughness: 0.88 });
  const wainscotMat = new THREE.MeshStandardMaterial({ color: 0xc8a97e, roughness: 0.72 });

  // Back wall behind the 5x6 desks
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(24, 9.2, 0.4), wallMat);
  backWall.position.set(0, 4.4, -7.2);
  backWall.receiveShadow = true;
  group.add(backWall);

  const backTrim = new THREE.Mesh(new THREE.BoxGeometry(24, 1.8, 0.46), wainscotMat);
  backTrim.position.set(0, 0.9, -7.16);
  group.add(backTrim);

  // Large classroom chalkboard on the back wall
  const boardTex = createChalkboardTexture('Campus Rumble', '体育祭ロビー · 30席 (5×6)', '#225243');
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(10.8, 3.2, 0.18),
    new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.85 })
  );
  board.position.set(0, 3.9, -6.92);
  group.add(board);

  // School clock above chalkboard
  const clock = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.55, 0.14, 20),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 })
  );
  clock.rotation.x = Math.PI / 2;
  clock.position.set(0, 6.25, -6.9);
  group.add(clock);

  // Left wall with sunny classroom windows
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 9.2, 21), wallMat);
  leftWall.position.set(-10.8, 4.4, 0);
  group.add(leftWall);
  const winGlowMat = new THREE.MeshStandardMaterial({
    color: 0xdcf2ff,
    emissive: 0xbae6fd,
    emissiveIntensity: 0.55,
    roughness: 0.15,
  });
  for (let i = 0; i < 4; i++) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.6, 3.4), winGlowMat);
    w.position.set(-10.52, 3.8, -4.6 + i * 4.1);
    group.add(w);
  }

  // Right wall with wainscot
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 9.2, 21), wallMat);
  rightWall.position.set(10.8, 4.4, 0);
  group.add(rightWall);
  const rightTrim = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.8, 21), wainscotMat);
  rightTrim.position.set(10.76, 0.9, 0);
  group.add(rightTrim);

  addFestiveBunting(group, -6.1, 19, 6.1);

  // 5x6 Desks and Chairs (30 seats)
  const deskTopGeo = new THREE.BoxGeometry(1.38, 0.09, 0.88);
  const deskBoxGeo = new THREE.BoxGeometry(1.24, 0.2, 0.74);
  const legGeo = new THREE.CylinderGeometry(0.032, 0.032, 1.05, 6);
  const seatGeo = new THREE.BoxGeometry(0.84, 0.08, 0.78);
  const backrestGeo = new THREE.BoxGeometry(0.84, 0.5, 0.08);
  const chairLegGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.6, 6);

  const deskWoodMat = new THREE.MeshStandardMaterial({ color: 0xdfb982, roughness: 0.58 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.35, metalness: 0.65 });
  const chairWoodMat = new THREE.MeshStandardMaterial({ color: 0xd4a46a, roughness: 0.62 });

  for (let i = 0; i < 30; i++) {
    const seat = getClassroomSeatTransform(i);
    const deskSet = new THREE.Group();
    deskSet.position.set(seat.x, 0, seat.z);

    const deskZ = 0.68;
    const top = new THREE.Mesh(deskTopGeo, deskWoodMat);
    top.position.set(0, 0.88, deskZ);
    top.castShadow = true;
    top.receiveShadow = true;
    const box = new THREE.Mesh(deskBoxGeo, steelMat);
    box.position.set(0, 0.74, deskZ);
    deskSet.add(top, box);

    [[-0.58, deskZ - 0.32], [0.58, deskZ - 0.32], [-0.58, deskZ + 0.32], [0.58, deskZ + 0.32]].forEach(
      ([lx, lz]) => {
        const l = new THREE.Mesh(legGeo, steelMat);
        l.position.set(lx, 0.42, lz);
        l.scale.y = 0.82;
        deskSet.add(l);
      }
    );

    const chairSeat = new THREE.Mesh(seatGeo, chairWoodMat);
    chairSeat.position.set(0, 0.58, 0);
    chairSeat.castShadow = true;
    const back = new THREE.Mesh(backrestGeo, chairWoodMat);
    back.position.set(0, 1.0, -0.36);
    deskSet.add(chairSeat, back);
    [[-0.35, -0.32], [0.35, -0.32], [-0.35, 0.32], [0.35, 0.32]].forEach(([cx, cz]) => {
      const cl = new THREE.Mesh(chairLegGeo, steelMat);
      cl.position.set(cx, 0.3, cz);
      deskSet.add(cl);
    });

    group.add(deskSet);
  }

  return group;
}

/**
 * Celebratory 3D victory podium scene with gold/silver/bronze tiers.
 */
export function buildPodiumScene(anisotropy: number): THREE.Group {
  const group = new THREE.Group();

  const floorTex = createCheckerTexture('#f8fafc', '#e2e8f0', anisotropy);
  floorTex.repeat.set(8, 8);
  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(16, 16, 0.25, 48),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.48 })
  );
  floor.position.y = -0.12;
  floor.receiveShadow = true;
  group.add(floor);

  // Red carpet runner
  const carpet = new THREE.Mesh(
    new THREE.BoxGeometry(11.5, 0.06, 6.2),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.72 })
  );
  carpet.position.set(0, 0.03, 0.6);
  carpet.receiveShadow = true;
  group.add(carpet);

  const whiteTrimMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
  const makeTier = (x: number, h: number, color: number, rankNum: string) => {
    const tier = new THREE.Group();
    tier.position.set(x, 0, 0);
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(2.85, h, 2.35),
      new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.25 })
    );
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.16, 2.55), whiteTrimMat);
    cap.position.y = h;
    cap.receiveShadow = true;

    const badgeTex = createChalkboardTexture(rankNum, 'RANK', '#0f172a');
    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, Math.min(0.9, h * 0.6), 0.06),
      new THREE.MeshStandardMaterial({ map: badgeTex, roughness: 0.4 })
    );
    badge.position.set(0, h * 0.55, 1.19);
    tier.add(body, cap, badge);
    group.add(tier);
  };

  // Top heights match engine.ts enterPodiumScene: 2.28 / 1.53 / 1.03
  makeTier(0, 2.2, 0xfacc15, '1位');
  makeTier(-3.15, 1.45, 0xcbd5e1, '2位');
  makeTier(3.15, 0.95, 0xd97706, '3位');

  // Festive backdrop arch & bunting
  const boardTex = createChalkboardTexture('おめでとう！', '体育祭 総合ランキング 表彰式', '#1e3a5f');
  const backdrop = new THREE.Mesh(
    new THREE.BoxGeometry(12.2, 3.8, 0.28),
    new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.6 })
  );
  backdrop.position.set(0, 4.9, -4.4);
  backdrop.castShadow = true;
  group.add(backdrop);

  const pillarMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  [-6.2, 6.2].forEach((px) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 7.2, 12), pillarMat);
    p.position.set(px, 3.6, -4.4);
    p.castShadow = true;
    group.add(p);
  });

  addFestiveBunting(group, -2.5, 14, 6.4);
  return group;
}

export function buildMinigameCourse(
  id: MinigameId,
  seed: number,
  anisotropy: number,
  totalPlayers = 12
): BuiltCourse {
  if (EXTRA_MINIGAME_IDS.has(id)) {
    return buildExtraMinigameCourse(id, seed, anisotropy, totalPlayers);
  }
  const scale = computeCourseScaleProfile(totalPlayers);
  const group = new THREE.Group();
  const platforms: PlatformBox[] = [];
  const hazards: MovingHazard[] = [];
  const spawnPoints: THREE.Vector3[] = [];
  const solidBoxes: SolidBox[] = [];
  const solidCylinders: SolidCylinder[] = [];
  const boostPads: BoostPad[] = [];
  const checkpoints: Array<{ z: number; x: number; y: number }> = [];
  const disposables: Array<{ dispose: () => void }> = [];

  // Deterministic simple RNG from seed
  let s = (seed || 1337) >>> 0;
  const rng = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };

  let finishZ = -121;
  let goalGate: GoalGateBounds | undefined;
  let previewWaypoints: PreviewWaypoint[] | undefined;
  let fallLimitY = -10;
  let boundsX = 14;
  let boundsZMin = -135;
  let boundsZMax = 16;
  let chalkboardMesh: THREE.Mesh | undefined;
  let chalkboardTextures: THREE.CanvasTexture[] | undefined;
  let colorCount: number | undefined;

  const trackTex = createTrackTexture(anisotropy);
  const woodTex = createWoodFloorTexture(anisotropy);
  disposables.push(trackTex, woodTex);

  const railMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4, metalness: 0.25 });

  const fillGridSpawns = (cols: number, rows: number, zStart: number, y: number, spacingX = 2.0, spacingZ = 2.0) => {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        spawnPoints.push(
          new THREE.Vector3((c - (cols - 1) / 2) * spacingX, y, zStart + r * spacingZ)
        );
      }
    }
  };

  if (id === 'giant_ball') {
    // 1. おっかけ大玉坂 (Scaled by participant count: corridorWidth & ballCount)
    const cw = scale.corridorWidth; // 16 / 18 / 20
    const hw = cw / 2;
    trackTex.repeat.set(2, 10);
    const startPlat = new THREE.Mesh(
      new THREE.BoxGeometry(cw + 2, 1.2, 14),
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: trackTex, roughness: 0.8 })
    );
    startPlat.position.set(0, -0.6, 3);
    startPlat.receiveShadow = true;
    group.add(startPlat);
    platforms.push({ minX: -(hw + 1), maxX: hw + 1, minZ: -4, maxZ: 10, y: 0 });

    // Zone 1: Compact giant-ball slope (z = -4 .. -42, y = 0 -> 7.5)
    const rampLen = 38;
    const rampRise = 7.5;
    const slopeAngle = Math.atan2(rampRise, rampLen);
    const rampMesh = new THREE.Mesh(
      new THREE.BoxGeometry(cw, 1.4, Math.hypot(rampLen, rampRise)),
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: trackTex, roughness: 0.78 })
    );
    rampMesh.position.set(0, rampRise / 2 - 0.7, -4 - rampLen / 2);
    rampMesh.rotation.x = slopeAngle;
    rampMesh.receiveShadow = true;
    group.add(rampMesh);
    platforms.push({
      minX: -hw,
      maxX: hw,
      minZ: -42,
      maxZ: -4,
      y: 0,
      slopeStartZ: -4,
      slopeEndZ: -42,
      slopeStartY: 0,
      slopeEndY: rampRise,
    });

    // Side guardrails along slope
    [-(hw + 0.3), hw + 0.3].forEach((rx) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.4, Math.hypot(rampLen, rampRise)), railMat);
      rail.position.set(rx, rampRise / 2 + 0.5, -4 - rampLen / 2);
      rail.rotation.x = slopeAngle;
      group.add(rail);
    });

    // Risk/reward side speed boost pads along Zone 1
    addBoostPad(group, boostPads, -(hw - 2.2), rampRise * (11 / rampLen), -15, 2.4, 5.5, slopeAngle, 14.5);
    addBoostPad(group, boostPads, hw - 2.2, rampRise * (24 / rampLen), -28, 2.4, 5.5, slopeAngle, 14.5);

    // Rolling giant sports-festival balls (scaled by participant count: 5 / 6 / 8)
    const ballGeo = new THREE.SphereGeometry(2.0, 18, 14);
    const ballCount = scale.ballCount;
    const ballHalfW = hw - 2.4;
    for (let i = 0; i < ballCount; i++) {
      const isRed = i % 2 === 0;
      const bMesh = new THREE.Mesh(
        ballGeo,
        new THREE.MeshStandardMaterial({ color: isRed ? 0xef4444 : 0xf8fafc, roughness: 0.42 })
      );
      bMesh.castShadow = true;
      const laneX = -ballHalfW + ((i * 3.7) % (ballHalfW * 2));
      const startZ = -40 + i * (37 / Math.max(1, ballCount));
      bMesh.position.set(laneX, 2.0, startZ);
      group.add(bMesh);
      hazards.push({
        kind: 'giant_ball',
        mesh: bMesh,
        x: laneX,
        y: 2.0,
        z: startZ,
        radius: 2.0,
        speed: 10.2 + (i % 3) * 2.0,
        minZ: -41,
        maxZ: -2,
        slopeStartZ: -4,
        slopeEndZ: -42,
        slopeStartY: 0,
        slopeEndY: rampRise,
        slopeHalfW: ballHalfW,
      });
    }

    // Solid hurdle cones along Zone 1
    const coneGeo = new THREE.ConeGeometry(0.65, 1.5, 10);
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 });
    for (let i = 0; i < 4; i++) {
      const z = -12 - i * 7.8;
      const cx = i % 2 === 0 ? -hw * 0.42 : hw * 0.42;
      const t = (-4 - z) / rampLen;
      const cy = t * rampRise;
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(cx, cy + 0.75, z);
      cone.castShadow = true;
      group.add(cone);
      solidCylinders.push({
        x: cx,
        z,
        minY: cy,
        maxY: cy + 1.5,
        radius: 0.58,
      });
    }

    // Upper deck: CP1 (-44) + Zone 2 + Zone 3
    const upperDeck = new THREE.Mesh(
      new THREE.BoxGeometry(cw, 1.4, 50),
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: woodTex, roughness: 0.65 })
    );
    upperDeck.position.set(0, rampRise - 0.7, -67);
    upperDeck.receiveShadow = true;
    group.add(upperDeck);
    platforms.push({ minX: -hw, maxX: hw, minZ: -92, maxZ: -42, y: rampRise });

    [-(hw + 0.3), hw + 0.3].forEach((rx) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.4, 50), railMat);
      rail.position.set(rx, rampRise + 0.5, -67);
      group.add(rail);
    });

    addCheckpointStripe(group, -44, rampRise, cw - 0.8);
    addVaultBox(group, platforms, solidBoxes, -hw * 0.51, rampRise, -51, 4.4, 1.25, 2.6);
    addVaultBox(group, platforms, solidBoxes, hw * 0.51, rampRise, -51, 4.4, 1.25, 2.6);
    addBouncyBumper(group, solidCylinders, 0, rampRise, -51, 1.05, 1.9, 13.0);
    addSpinnerBar(group, hazards, solidCylinders, -58, rampRise, cw - 2.4, 0xfacc15, 0.3, 1.95);
    addVaultBox(group, platforms, solidBoxes, 0, rampRise, -63.5, 4.8, 1.3, 2.6);
    addSpinnerBar(group, hazards, solidCylinders, -69, rampRise, cw - 2.4, 0xef4444, 1.4, -2.15);

    addCheckpointStripe(group, -72, rampRise, cw - 0.8);

    // Zone 3: 2 rows of classroom sliding doors (scaled door count!)
    const doorTex = createDoorTexture(anisotropy);
    disposables.push(doorTex);
    const doorWallMat = new THREE.MeshStandardMaterial({ color: 0xf4eee0, roughness: 0.85 });
    const doorJambMat = new THREE.MeshStandardMaterial({ color: 0x7c5333, roughness: 0.7 });
    let nextDoor = 0;
    [-78, -88].forEach((dz) => {
      addDoorRow({
        group,
        hazards,
        solidBoxes,
        doorTex,
        wallMat: doorWallMat,
        jambMat: doorJambMat,
        z: dz,
        baseY: rampRise,
        corridorWidth: cw,
        doorCount: scale.doorCountMain,
        rng,
        nextDoorIdx: () => nextDoor++,
      });
    });

    // Summit finish deck (strict goalGate at z = -98, spacious apron behind for post-goal auto-jog!)
    const goalPlat = new THREE.Mesh(
      new THREE.BoxGeometry(cw + 2, 1.4, 18),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.65 })
    );
    goalPlat.position.set(0, rampRise - 0.7, -101);
    goalPlat.receiveShadow = true;
    group.add(goalPlat);
    platforms.push({ minX: -(hw + 1), maxX: hw + 1, minZ: -110, maxZ: -92, y: rampRise });

    const lawn = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshStandardMaterial({ color: 0x6ec368, roughness: 0.92 })
    );
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.set(0, -2.55, -50);
    lawn.receiveShadow = true;
    group.add(lawn);

    addGoalArch(group, -98, rampRise, cw);
    addGoalLineTape(group, -98, rampRise, cw - 1.2);
    addFestiveBunting(group, -16, cw + 2, 7.6);
    addFestiveBunting(group, -35, cw + 2, 11.2);
    addFestiveBunting(group, -58, cw + 2, rampRise + 6.2);
    addFestiveBunting(group, -83, cw + 2, rampRise + 6.2);
    addSchoolBackdrop(group, -126);
    addCampusTrees(group, -(hw + 9), [-10, -28, -48, -68, -88, -104]);
    addCampusTrees(group, hw + 9, [-10, -28, -48, -68, -88, -104]);
    fillGridSpawns(6, 5, 0.5, 0.1, Math.min(2.8, (cw - 2) / 5.5), 1.8);
    checkpoints.push(
      { z: 2, x: 0, y: 0.2 },
      { z: -44, x: 0, y: rampRise + 0.25 },
      { z: -72, x: 0, y: rampRise + 0.25 }
    );
    finishZ = -98;
    goalGate = { centerX: 0, halfW: hw - 1.2, baseY: rampRise, height: 6.2, lineZ: -98, depthBehind: 9.5 };
    previewWaypoints = [
      { pos: [hw + 3, rampRise + 8.5, -109], lookAt: [0, rampRise + 2, -92] },
      { pos: [-(hw + 3), rampRise + 9.2, -74], lookAt: [0, rampRise + 1.5, -86] },
      { pos: [hw + 4, rampRise + 8.0, -48], lookAt: [0, rampRise + 1.2, -62] },
      { pos: [-(hw + 4), 9.0, -14], lookAt: [0, 4.0, -34] },
    ];
    boundsX = hw + 1.5;
    boundsZMin = -110;
    boundsZMax = 10;
  } else if (id === 'spinner_corridor') {
    // 2. ぐるぐる扇風機・回転バー回廊 (Scaled by participant count)
    const cw = scale.corridorWidth; // 16 / 18 / 20
    const hw = cw / 2;
    woodTex.repeat.set(3, 9);
    const startAndZone1 = new THREE.Mesh(
      new THREE.BoxGeometry(cw, 1.2, 50),
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: woodTex, roughness: 0.6 })
    );
    startAndZone1.position.set(0, -0.6, -15);
    startAndZone1.receiveShadow = true;
    group.add(startAndZone1);
    platforms.push({ minX: -hw, maxX: hw, minZ: -40, maxZ: 10, y: 0 });

    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 });
    for (let z = 6; z >= -38; z -= 11) {
      [-(hw + 0.6), hw + 0.6].forEach((px) => {
        const p = new THREE.Mesh(new THREE.BoxGeometry(1.2, 7.5, 1.2), pillarMat);
        p.position.set(px, 3.7, z);
        p.castShadow = true;
        group.add(p);
      });
    }

    addBoostPad(group, boostPads, 0, 0, -21, 3.2, 6.0, 0, 14.5);
    [-11, -31].forEach((sz, i) => {
      addSpinnerBar(group, hazards, solidCylinders, sz, 0, cw - 2.5, i % 2 === 0 ? 0xfacc15 : 0xef4444, i * 1.2, (i % 2 === 0 ? 1 : -1) * (1.9 + i * 0.25));
    });
    [-19, -36].forEach((fz, i) => {
      addWallFan(group, hazards, fz, 0, hw, i % 2 === 0 ? 1 : -1, 10.2);
    });

    const cp1Deck = new THREE.Mesh(
      new THREE.BoxGeometry(cw, 1.2, 6),
      new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.6 })
    );
    cp1Deck.position.set(0, -0.6, -43);
    cp1Deck.receiveShadow = true;
    group.add(cp1Deck);
    platforms.push({ minX: -hw, maxX: hw, minZ: -46, maxZ: -40, y: 0 });
    addCheckpointStripe(group, -42, 0, cw - 0.8);

    const beamMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.52 });
    const beamOffset = hw * 0.52;
    [-beamOffset, beamOffset].forEach((bx) => {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.2, 24), beamMat);
      beam.position.set(bx, -0.6, -58);
      beam.receiveShadow = true;
      group.add(beam);
      platforms.push({ minX: bx - 1.45, maxX: bx + 1.45, minZ: -70, maxZ: -46, y: 0 });
    });
    const connector = new THREE.Mesh(
      new THREE.BoxGeometry(beamOffset * 2 + 2.9, 1.2, 4.0),
      new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.55 })
    );
    connector.position.set(0, -0.6, -58);
    connector.receiveShadow = true;
    group.add(connector);
    platforms.push({ minX: -(beamOffset + 1.45), maxX: beamOffset + 1.45, minZ: -60, maxZ: -56, y: 0 });

    const lowerStrip = new THREE.Mesh(
      new THREE.BoxGeometry(cw - 4, 0.8, 24),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.82 })
    );
    lowerStrip.position.set(0, -1.6, -58);
    lowerStrip.receiveShadow = true;
    group.add(lowerStrip);
    platforms.push({ minX: -(hw - 2), maxX: hw - 2, minZ: -70, maxZ: -46, y: -1.2 });

    addPusherWall(group, hazards, 0, 0, -53, 4.2, 2.8, 1.5, hw * 0.56, 1.95, 0);
    addPusherWall(group, hazards, 0, 0, -64, 4.2, 2.8, 1.5, hw * 0.56, 2.25, Math.PI * 0.85);

    const cp2Deck = new THREE.Mesh(
      new THREE.BoxGeometry(cw, 1.2, 6),
      new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.6 })
    );
    cp2Deck.position.set(0, -0.6, -73);
    cp2Deck.receiveShadow = true;
    group.add(cp2Deck);
    platforms.push({ minX: -hw, maxX: hw, minZ: -76, maxZ: -70, y: 0 });
    addCheckpointStripe(group, -72, 0, cw - 0.8);

    const climbLen = 17;
    const climbRise = 4.5;
    const climbAngle = Math.atan2(climbRise, climbLen);
    const climbMesh = new THREE.Mesh(
      new THREE.BoxGeometry(cw, 1.2, Math.hypot(climbLen, climbRise)),
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: trackTex, roughness: 0.78 })
    );
    climbMesh.position.set(0, climbRise / 2 - 0.6, -76 - climbLen / 2);
    climbMesh.rotation.x = climbAngle;
    climbMesh.receiveShadow = true;
    group.add(climbMesh);
    platforms.push({
      minX: -hw,
      maxX: hw,
      minZ: -93,
      maxZ: -76,
      y: 0,
      slopeStartZ: -76,
      slopeEndZ: -93,
      slopeStartY: 0,
      slopeEndY: climbRise,
    });
    addWallFan(group, hazards, -84, climbRise * 0.45, hw, 1, 10.8);
    addBouncyBumper(group, solidCylinders, -hw * 0.44, climbRise * 0.35, -82, 1.0, 1.85, 13.0);
    addBouncyBumper(group, solidCylinders, hw * 0.44, climbRise * 0.65, -87, 1.0, 1.85, 13.0);

    // Goal deck with spacious post-goal apron (z = -93..-111, y = 4.5)
    const goalDeck = new THREE.Mesh(
      new THREE.BoxGeometry(cw, 1.2, 18),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.62 })
    );
    goalDeck.position.set(0, climbRise - 0.6, -102);
    goalDeck.receiveShadow = true;
    group.add(goalDeck);
    platforms.push({ minX: -hw, maxX: hw, minZ: -111, maxZ: -93, y: climbRise });

    addGoalArch(group, -100, climbRise, cw);
    addGoalLineTape(group, -100, climbRise, cw - 1.2);
    addFestiveBunting(group, -18, cw, 6.2);
    addFestiveBunting(group, -43, cw, 6.2);
    addFestiveBunting(group, -73, cw, 6.2);
    addSchoolBackdrop(group, -128);
    fillGridSpawns(6, 5, 0.5, 0.1, Math.min(2.8, (cw - 2) / 5.5), 1.8);
    checkpoints.push(
      { z: 2, x: 0, y: 0.2 },
      { z: -43, x: 0, y: 0.2 },
      { z: -73, x: 0, y: 0.2 }
    );
    finishZ = -100;
    goalGate = { centerX: 0, halfW: hw - 1.2, baseY: climbRise, height: 6.2, lineZ: -100, depthBehind: 9.5 };
    previewWaypoints = [
      { pos: [hw + 3, climbRise + 8.0, -111], lookAt: [0, climbRise + 1.8, -92] },
      { pos: [-(hw + 4), 9.0, -58], lookAt: [0, 0.8, -58] },
      { pos: [hw + 4, 8.2, -30], lookAt: [0, 1.2, -20] },
    ];
    boundsX = hw + 1.0;
    boundsZMin = -111;
    boundsZMax = 10;
  } else if (id === 'door_dash') {
    // 3. 本物ドア・フェイクドアダッシュ (3D教室ドア迷路: 5x4迷路 -> CP1 -> ツイン迷路＆バンパー -> CP2 -> ミニ大玉坂+最終ドア -> ゴール門)
    const doorTex = createDoorTexture(anisotropy);
    disposables.push(doorTex);
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xf6f0e2, roughness: 0.82 });
    const railCapMat = new THREE.MeshStandardMaterial({ color: 0xb47b44, roughness: 0.6 });
    const jambMat = new THREE.MeshStandardMaterial({ color: 0x7c5333, roughness: 0.68 });
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: woodTex, roughness: 0.65 });
    woodTex.repeat.set(4, 9);

    let nextDoor = 0;

    // Start apron (z = -2 .. 10, width 28m)
    const startFloor = new THREE.Mesh(new THREE.BoxGeometry(28, 1.2, 12), floorMat);
    startFloor.position.set(0, -0.6, 4);
    startFloor.receiveShadow = true;
    group.add(startFloor);
    platforms.push({ minX: -14, maxX: 14, minZ: -2, maxZ: 10, y: 0 });

    // Zone 1: Scaled Classroom Door Maze (4/5/6 cols x 4 rows)
    const m1Cols = scale.mazeCols;
    const m1Rows = 4;
    const m1CellW = 5.4;
    const m1CellD = 8.5;
    const m1W = m1Cols * m1CellW;
    const m1D = m1Rows * m1CellD; // 34
    const m1ZStart = -2;
    const m1WallH = 3.1;
    const m1WallT = 0.68;

    const m1Floor = new THREE.Mesh(
      new THREE.BoxGeometry(m1W + 1, 1.2, m1D + 1),
      new THREE.MeshStandardMaterial({ color: 0xfef9e7, map: woodTex, roughness: 0.68 })
    );
    m1Floor.position.set(0, -0.6, m1ZStart - m1D / 2);
    m1Floor.receiveShadow = true;
    group.add(m1Floor);
    platforms.push({
      minX: -m1W / 2 - 0.5,
      maxX: m1W / 2 + 0.5,
      minZ: m1ZStart - m1D - 0.5,
      maxZ: m1ZStart + 0.5,
      y: 0,
    });

    // Solid outer side walls of Zone 1 maze
    [-m1W / 2, m1W / 2].forEach((sx) => {
      const side = new THREE.Mesh(new THREE.BoxGeometry(m1WallT, m1WallH, m1D + m1WallT), wallMat);
      side.position.set(sx, m1WallH / 2, m1ZStart - m1D / 2);
      side.castShadow = true;
      side.receiveShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(m1WallT + 0.16, 0.22, m1D + m1WallT + 0.16), railCapMat);
      cap.position.set(sx, m1WallH + 0.06, m1ZStart - m1D / 2);
      group.add(side, cap);
      solidBoxes.push({
        minX: sx - m1WallT / 2,
        maxX: sx + m1WallT / 2,
        minY: 0,
        maxY: m1WallH,
        minZ: m1ZStart - m1D - m1WallT / 2,
        maxZ: m1ZStart + m1WallT / 2,
      });
    });

    const maze1 = generateDoorMazeLayout(m1Cols, m1Rows, rng);
    // Horizontal edges (span X, block Z)
    for (let r = 0; r <= m1Rows; r++) {
      const ez = m1ZStart - r * m1CellD;
      for (let c = 0; c < m1Cols; c++) {
        const ex = -m1W / 2 + (c + 0.5) * m1CellW;
        addMazeEdgeSegment({
          group,
          hazards,
          solidBoxes,
          doorTex,
          wallMat,
          railCapMat,
          jambMat,
          edgeType: maze1.hEdges[r][c],
          axis: 'x',
          cx: ex,
          cz: ez,
          span: m1CellW,
          baseY: 0,
          wallHeight: m1WallH,
          wallThick: m1WallT,
          nextDoorIdx: () => nextDoor++,
        });
      }
    }
    // Vertical edges (span Z, block X)
    for (let r = 0; r < m1Rows; r++) {
      const ez = m1ZStart - (r + 0.5) * m1CellD;
      for (let c = 0; c < m1Cols - 1; c++) {
        const ex = -m1W / 2 + (c + 1) * m1CellW;
        addMazeEdgeSegment({
          group,
          hazards,
          solidBoxes,
          doorTex,
          wallMat,
          railCapMat,
          jambMat,
          edgeType: maze1.vEdges[r][c],
          axis: 'z',
          cx: ex,
          cz: ez,
          span: m1CellD,
          baseY: 0,
          wallHeight: m1WallH,
          wallThick: m1WallT,
          nextDoorIdx: () => nextDoor++,
        });
      }
    }
    // Subtle checkerboard entrance marker leading into the maze
    const entryX = -m1W / 2 + (maze1.entranceCol + 0.5) * m1CellW;
    addBoostPad(group, boostPads, entryX, 0, -0.3, 2.8, 3.0, 0, 12.8);

    // Subtle glowing floor hint on Zone 1 exit doorway
    const exit1X = -m1W / 2 + (maze1.exitCol + 0.5) * m1CellW;
    const exitPad = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.05, 1.8),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.45 })
    );
    exitPad.position.set(exit1X, 0.03, m1ZStart - m1D - 1.2);
    group.add(exitPad);

    // CP1 deck (z = -36 .. -43)
    const cp1 = new THREE.Mesh(
      new THREE.BoxGeometry(28, 1.2, 7),
      new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.62 })
    );
    cp1.position.set(0, -0.6, -39.5);
    cp1.receiveShadow = true;
    group.add(cp1);
    platforms.push({ minX: -14, maxX: 14, minZ: -43, maxZ: -36, y: 0 });
    addCheckpointStripe(group, -39.5, 0, 26);

    // Zone 2: Scaled Second Door Maze + Bouncy Bumpers & Boost shortcut
    const m2Cols = scale.mazeCols;
    const m2Rows = 2;
    const m2CellW = 5.4;
    const m2CellD = 9.5;
    const m2W = m2Cols * m2CellW;
    const m2D = m2Rows * m2CellD;
    const m2ZStart = -43;
    const m2Floor = new THREE.Mesh(
      new THREE.BoxGeometry(m2W + 1, 1.2, m2D + 1),
      new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.62 })
    );
    m2Floor.position.set(0, -0.6, m2ZStart - m2D / 2);
    m2Floor.receiveShadow = true;
    group.add(m2Floor);
    platforms.push({
      minX: -m2W / 2 - 0.5,
      maxX: m2W / 2 + 0.5,
      minZ: m2ZStart - m2D - 0.5,
      maxZ: m2ZStart + 0.5,
      y: 0,
    });

    [-m2W / 2, m2W / 2].forEach((sx) => {
      const side = new THREE.Mesh(new THREE.BoxGeometry(m1WallT, m1WallH, m2D + m1WallT), wallMat);
      side.position.set(sx, m1WallH / 2, m2ZStart - m2D / 2);
      side.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(m1WallT + 0.16, 0.22, m2D + m1WallT + 0.16), railCapMat);
      cap.position.set(sx, m1WallH + 0.06, m2ZStart - m2D / 2);
      group.add(side, cap);
      solidBoxes.push({
        minX: sx - m1WallT / 2,
        maxX: sx + m1WallT / 2,
        minY: 0,
        maxY: m1WallH,
        minZ: m2ZStart - m2D - m1WallT / 2,
        maxZ: m2ZStart + m1WallT / 2,
      });
    });

    const maze2 = generateDoorMazeLayout(m2Cols, m2Rows, rng);
    for (let r = 0; r <= m2Rows; r++) {
      const ez = m2ZStart - r * m2CellD;
      for (let c = 0; c < m2Cols; c++) {
        const ex = -m2W / 2 + (c + 0.5) * m2CellW;
        addMazeEdgeSegment({
          group,
          hazards,
          solidBoxes,
          doorTex,
          wallMat,
          railCapMat,
          jambMat,
          edgeType: maze2.hEdges[r][c],
          axis: 'x',
          cx: ex,
          cz: ez,
          span: m2CellW,
          baseY: 0,
          wallHeight: m1WallH,
          wallThick: m1WallT,
          nextDoorIdx: () => nextDoor++,
        });
      }
    }
    for (let r = 0; r < m2Rows; r++) {
      const ez = m2ZStart - (r + 0.5) * m2CellD;
      for (let c = 0; c < m2Cols - 1; c++) {
        const ex = -m2W / 2 + (c + 1) * m2CellW;
        addMazeEdgeSegment({
          group,
          hazards,
          solidBoxes,
          doorTex,
          wallMat,
          railCapMat,
          jambMat,
          edgeType: maze2.vEdges[r][c],
          axis: 'z',
          cx: ex,
          cz: ez,
          span: m2CellD,
          baseY: 0,
          wallHeight: m1WallH,
          wallThick: m1WallT,
          nextDoorIdx: () => nextDoor++,
        });
      }
    }
    // Fun bumpers tucked into flanking rooms of Zone 2
    addBouncyBumper(group, solidCylinders, -8.1, 0, -52.5, 0.92, 1.75, 12.2);
    addBouncyBumper(group, solidCylinders, 8.1, 0, -52.5, 0.92, 1.75, 12.2);

    // CP2 deck (z = -62 .. -68)
    const cp2 = new THREE.Mesh(
      new THREE.BoxGeometry(26, 1.2, 6),
      new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.62 })
    );
    cp2.position.set(0, -0.6, -65);
    cp2.receiveShadow = true;
    group.add(cp2);
    platforms.push({ minX: -13, maxX: 13, minZ: -68, maxZ: -62, y: 0 });
    addCheckpointStripe(group, -65, 0, 24);

    // Zone 3: Mini giant-ball climbing slope (z = -68 .. -84, y = 0 -> 4.2) + boost pad
    const miniLen = 16;
    const miniRise = 4.2;
    const miniAngle = Math.atan2(miniRise, miniLen);
    const miniSlope = new THREE.Mesh(
      new THREE.BoxGeometry(18, 1.2, Math.hypot(miniLen, miniRise)),
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: trackTex, roughness: 0.78 })
    );
    miniSlope.position.set(0, miniRise / 2 - 0.6, -68 - miniLen / 2);
    miniSlope.rotation.x = miniAngle;
    miniSlope.receiveShadow = true;
    group.add(miniSlope);
    platforms.push({
      minX: -9,
      maxX: 9,
      minZ: -84,
      maxZ: -68,
      y: 0,
      slopeStartZ: -68,
      slopeEndZ: -84,
      slopeStartY: 0,
      slopeEndY: miniRise,
    });
    addBoostPad(group, boostPads, 0, miniRise * 0.48, -75.8, 3.0, 4.8, miniAngle, 15.0);

    const miniBallGeo = new THREE.SphereGeometry(1.75, 16, 12);
    for (let i = 0; i < 2; i++) {
      const bMesh = new THREE.Mesh(
        miniBallGeo,
        new THREE.MeshStandardMaterial({ color: i === 0 ? 0xef4444 : 0xf8fafc, roughness: 0.42 })
      );
      bMesh.castShadow = true;
      const laneX = i === 0 ? -4.4 : 4.4;
      const startZ = -82 + i * 7.2;
      bMesh.position.set(laneX, miniRise * 0.5 + 1.75, startZ);
      group.add(bMesh);
      hazards.push({
        kind: 'giant_ball',
        mesh: bMesh,
        x: laneX,
        y: miniRise * 0.5 + 1.75,
        z: startZ,
        radius: 1.75,
        speed: 9.0 + i * 1.5,
        minZ: -83,
        maxZ: -66,
        slopeStartZ: -68,
        slopeEndZ: -84,
        slopeStartY: 0,
        slopeEndY: miniRise,
        slopeHalfW: 6.2,
      });
    }

    // Goal deck with final door row (z = -84 .. -103, y = 4.2)
    const goalDeck = new THREE.Mesh(
      new THREE.BoxGeometry(20, 1.2, 19),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.65 })
    );
    goalDeck.position.set(0, miniRise - 0.6, -93.5);
    goalDeck.receiveShadow = true;
    group.add(goalDeck);
    platforms.push({ minX: -10, maxX: 10, minZ: -103, maxZ: -84, y: miniRise });

    addDoorRow({
      group,
      hazards,
      solidBoxes,
      doorTex,
      wallMat,
      jambMat,
      z: -88,
      baseY: miniRise,
      corridorWidth: 20,
      doorCount: Math.max(3, Math.min(5, scale.doorCountMain - 1)),
      rng,
      nextDoorIdx: () => nextDoor++,
    });

    addGoalArch(group, -95, miniRise, 18);
    addGoalLineTape(group, -95, miniRise, 16.8);
    addFestiveBunting(group, -19, m1W + 1, 6.4);
    addFestiveBunting(group, -52, m2W + 1, 6.4);
    addFestiveBunting(group, -88, 20, miniRise + 6.4);
    addSchoolBackdrop(group, -120);
    addCampusTrees(group, -(m1W / 2 + 7), [-10, -28, -48, -68, -88]);
    addCampusTrees(group, m1W / 2 + 7, [-10, -28, -48, -68, -88]);
    fillGridSpawns(6, 5, 1.5, 0.1, 2.8, 1.7);
    checkpoints.push(
      { z: 3.5, x: 0, y: 0.2 },
      { z: -39.5, x: exit1X, y: 0.2 },
      { z: -65, x: 0, y: 0.2 }
    );
    finishZ = -95;
    goalGate = { centerX: 0, halfW: 7.8, baseY: miniRise, height: 6.2, lineZ: -95, depthBehind: 8.5 };
    previewWaypoints = [
      { pos: [14, miniRise + 9.5, -106], lookAt: [0, miniRise + 1.5, -86] },
      { pos: [-16, 15.0, -52], lookAt: [0, 0.8, -50] },
      { pos: [17, 17.5, -14], lookAt: [0, 0.8, -22] },
    ];
    boundsX = Math.max(11.5, m1W / 2 + 0.1);
    boundsZMin = -104;
    boundsZMax = 10;
  } else if (id === 'jump_rope') {
    // 4. 大縄・回転バー跳び (Survival)
    const arenaTex = createCheckerTexture('#f59e0b', '#fef3c7', anisotropy);
    disposables.push(arenaTex);
    arenaTex.repeat.set(3, 3);

    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(11.5, 11.8, 1.4, 32),
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: arenaTex, roughness: 0.68 })
    );
    disc.position.set(0, -0.7, 0);
    disc.receiveShadow = true;
    group.add(disc);
    platforms.push({ minX: -11.3, maxX: 11.3, minZ: -11.3, maxZ: 11.3, y: 0 });

    const centerHub = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.6, 3.2, 16),
      new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.35, metalness: 0.35 })
    );
    centerHub.position.set(0, 1.6, 0);
    centerHub.castShadow = true;
    group.add(centerHub);
    solidCylinders.push({
      x: 0,
      z: 0,
      minY: 0,
      maxY: 3.2,
      radius: 1.52,
    });

    // Lower jump bar (must jump!)
    const lowSpinner = new THREE.Group();
    lowSpinner.position.set(0, 0.62, 0);
    const lowBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 22.4, 12),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 })
    );
    lowBar.rotation.z = Math.PI / 2;
    lowBar.castShadow = true;
    lowSpinner.add(lowBar);
    group.add(lowSpinner);
    hazards.push({
      kind: 'jump_bar',
      mesh: lowSpinner,
      x: 0,
      y: 0.62,
      z: 0,
      halfW: 11.2,
      halfH: 0.42,
      angle: 0,
      angularSpeed: 1.55,
    });

    addSchoolBackdrop(group, -32);
    addCampusTrees(group, -19, [-12, 0, 12]);
    addCampusTrees(group, 19, [-12, 0, 12]);

    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const rad = i % 2 === 0 ? 6.8 : 8.6;
      spawnPoints.push(new THREE.Vector3(Math.cos(a) * rad, 0.15, Math.sin(a) * rad));
    }
    previewWaypoints = [
      { pos: [17, 10, 16], lookAt: [0, 1.2, 0] },
      { pos: [-17, 9, -15], lookAt: [0, 1.2, 0] },
    ];
    boundsX = 16;
    boundsZMin = -16;
    boundsZMax = 16;
    fallLimitY = -7;
  } else if (id === 'vanishing_floor') {
    // 5. 消える床 (Dynamic 2 tiers for <=20 players, 3 tiers for 21-30 players!)
    const allTierPalettes = [
      [0xfde047, 0xfacc15, 0xfbbf24], // Top gold
      [0x38bdf8, 0x0ea5e9, 0x22d3ee], // Mid sky blue
      [0xf9a8d4, 0xf472b6, 0xec4899], // Bottom pink (large mode 3rd tier)
    ];
    const layerCount = scale.vanishingLayers; // 2 or 3
    const tierGap = 6.2;
    const tiers = Array.from({ length: layerCount }, (_, ti) => ({
      y: (layerCount - 1 - ti) * tierGap,
      palette: allTierPalettes[ti % allTierPalettes.length],
    }));
    const hexRadius = 1.68;
    const spacingR = 1.82;
    const gridRadius = scale.vanishingGridRadius; // 4 (122 hexes) or 5 (273 hexes)
    const hexGeo = new THREE.CylinderGeometry(hexRadius, hexRadius * 0.94, 0.42, 6);
    disposables.push(hexGeo);

    const tierSpawns: THREE.Vector3[] = [];
    tiers.forEach((tier, ti) => {
      for (let q = -gridRadius; q <= gridRadius; q++) {
        const rMin = Math.max(-gridRadius, -q - gridRadius);
        const rMax = Math.min(gridRadius, -q + gridRadius);
        for (let r = rMin; r <= rMax; r++) {
          const x = spacingR * Math.sqrt(3) * (q + r / 2);
          const z = spacingR * 1.5 * r;
          const colorHex = tier.palette[Math.abs(q * 3 + r * 5) % tier.palette.length];
          const mat = new THREE.MeshStandardMaterial({
            color: colorHex,
            roughness: 0.42,
            metalness: 0.06,
          });
          const tile = new THREE.Mesh(hexGeo, mat);
          tile.position.set(x, tier.y - 0.21, z);
          tile.receiveShadow = true;
          tile.castShadow = true;
          group.add(tile);
          platforms.push({
            minX: x - hexRadius,
            maxX: x + hexRadius,
            minZ: z - hexRadius,
            maxZ: z + hexRadius,
            y: tier.y,
            baseY: tier.y - 0.21,
            isVanishing: true,
            isHex: true,
            hexX: x,
            hexZ: z,
            hexRadius,
            vanishState: 'solid',
            vanishTimer: 0,
            mesh: tile,
          });
          if (ti === 0) {
            tierSpawns.push(new THREE.Vector3(x, tier.y + 0.15, z));
          }
        }
      }
    });

    tierSpawns.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
    for (let i = 0; i < Math.min(30, tierSpawns.length); i++) {
      spawnPoints.push(tierSpawns[i]);
    }

    const topY = tiers[0].y;
    const arenaExtent = gridRadius * spacingR * 1.85;
    addSchoolBackdrop(group, -arenaExtent - 24);
    previewWaypoints = [
      { pos: [arenaExtent + 6, topY + 11, arenaExtent + 5], lookAt: [0, topY * 0.5, 0] },
      { pos: [-(arenaExtent + 5), topY + 8, -(arenaExtent + 4)], lookAt: [0, topY * 0.5, 0] },
    ];
    fallLimitY = -8;
    boundsX = arenaExtent + 4;
    boundsZMin = -(arenaExtent + 4);
    boundsZMax = arenaExtent + 4;
  } else if (id === 'color_floor') {
    // 6. カラーフロア (9x9 5 colors or 10x10 6 colors, distinct geometric marks, zero adjacent duplicates)
    const cols = scale.colorFloorSize; // 9 or 10
    const rows = scale.colorFloorSize;
    colorCount = scale.colorFloorColors; // 5 or 6
    const activePalette = COLOR_FLOOR_PALETTE.slice(0, colorCount);
    const tileSize = 3.6;
    const gap = 0.2;
    const colorGrid = generateNonAdjacentColorGrid(rows, cols, activePalette.length, rng);

    // Cache one textured material per active color (zero duplicate textures/GPU allocations)
    const tileMats = activePalette.map((swatch) => {
      const tex = createColorTileTexture(swatch.hex, swatch.mark, anisotropy);
      const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 0.48 });
      disposables.push(tex, mat);
      return mat;
    });
    const tileGeo = new THREE.BoxGeometry(tileSize, 0.55, tileSize);
    disposables.push(tileGeo);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = (c - (cols - 1) / 2) * (tileSize + gap);
        const z = (r - (rows - 1) / 2) * (tileSize + gap);
        const colorIdx = colorGrid[r][c];
        const tile = new THREE.Mesh(tileGeo, tileMats[colorIdx]);
        tile.position.set(x, -0.27, z);
        tile.receiveShadow = true;
        group.add(tile);
        platforms.push({
          minX: x - tileSize / 2,
          maxX: x + tileSize / 2,
          minZ: z - tileSize / 2,
          maxZ: z + tileSize / 2,
          y: 0,
          baseY: -0.27,
          isColorTile: true,
          colorIdx,
          vanishState: 'solid',
          mesh: tile,
        });
        spawnPoints.push(new THREE.Vector3(x, 0.15, z));
      }
    }
    spawnPoints.sort((a, b) => Math.hypot(a.x, a.z - 2) - Math.hypot(b.x, b.z - 2));

    const boardZ = -((rows * (tileSize + gap)) / 2) - 4.0;
    chalkboardTextures = activePalette.map((c) =>
      createChalkboardTexture(`セーフ: ${c.label}`, `${c.mark} ${c.label}色のパネルに乗ろう！`, '#1e4d40', c.hex, c.mark)
    );
    chalkboardTextures.forEach((t) => disposables.push(t));
    chalkboardMesh = new THREE.Mesh(
      new THREE.BoxGeometry(22, 7.2, 0.55),
      new THREE.MeshStandardMaterial({ map: chalkboardTextures[0], roughness: 0.8 })
    );
    chalkboardMesh.position.set(0, 7.2, boardZ);
    group.add(chalkboardMesh);

    [-9.0, 9.0].forEach((lx) => {
      const leg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, 9.8, 8),
        new THREE.MeshStandardMaterial({ color: 0x7c5333, roughness: 0.7 })
      );
      leg.position.set(lx, 2.0, boardZ);
      group.add(leg);
    });

    const halfBoard = (cols * (tileSize + gap)) / 2;
    addSchoolBackdrop(group, boardZ - 24);
    previewWaypoints = [
      { pos: [halfBoard + 6, 16, halfBoard + 6], lookAt: [0, 2.2, -3] },
      { pos: [-(halfBoard + 6), 15, halfBoard + 2], lookAt: [0, 2.2, -3] },
    ];
    fallLimitY = -8;
    boundsX = halfBoard + 3;
    boundsZMin = -(halfBoard + 3);
    boundsZMax = halfBoard + 3;
  } else {
    // 7. しっぽ争奪 (Overhauled large 3D courtyard: central raised podium + 4 ramps + 4 corner elevated platforms + spinners + divider walls + bumpers + pushers!)
    const arenaSize = scale.tailArenaSize; // 36 / 40 / 44
    const ha = arenaSize / 2;
    const courtTex = createCheckerTexture('#e2f5dc', '#cbe8c2', anisotropy);
    disposables.push(courtTex);
    courtTex.repeat.set(6, 6);

    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(arenaSize, 1.2, arenaSize),
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: courtTex, roughness: 0.85 })
    );
    floor.position.set(0, -0.6, 0);
    floor.receiveShadow = true;
    group.add(floor);
    platforms.push({ minX: -ha, maxX: ha, minZ: -ha, maxZ: ha, y: 0 });

    // Perimeter fences with solid outer walls
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    [
      [0, -ha, arenaSize, 0.7],
      [0, ha, arenaSize, 0.7],
      [-ha, 0, 0.7, arenaSize],
      [ha, 0, 0.7, arenaSize],
    ].forEach(([fx, fz, fw, fd]) => {
      const fence = new THREE.Mesh(new THREE.BoxGeometry(fw, 2.2, fd), fenceMat);
      fence.position.set(fx, 1.1, fz);
      fence.castShadow = true;
      fence.receiveShadow = true;
      group.add(fence);
    });

    // Central climbable raised podium (y = 2.6, 7.6 x 7.6) with 4 sloped ramps!
    const podW = 7.6;
    const podH = 2.6;
    const podiumMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.62 });
    const podiumSideMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.58 });
    const podiumMesh = new THREE.Mesh(new THREE.BoxGeometry(podW, podH, podW), podiumSideMat);
    podiumMesh.position.set(0, podH / 2, 0);
    podiumMesh.castShadow = true;
    podiumMesh.receiveShadow = true;
    const podiumTop = new THREE.Mesh(new THREE.BoxGeometry(podW + 0.16, 0.24, podW + 0.16), podiumMat);
    podiumTop.position.set(0, podH - 0.1, 0);
    podiumTop.receiveShadow = true;
    group.add(podiumMesh, podiumTop);
    platforms.push({ minX: -podW / 2, maxX: podW / 2, minZ: -podW / 2, maxZ: podW / 2, y: podH });
    solidBoxes.push({ minX: -podW / 2, maxX: podW / 2, minY: 0, maxY: podH, minZ: -podW / 2, maxZ: podW / 2 });

    // 4 walkable sloped ramps leading up to the central podium
    const rampL = 5.0;
    const rampW = 3.2;
    const rampAng = Math.atan2(podH, rampL);
    const rampGeo = new THREE.BoxGeometry(rampW, 0.55, Math.hypot(rampL, podH));
    const rampGeoX = new THREE.BoxGeometry(Math.hypot(rampL, podH), 0.55, rampW);
    const rampMat = new THREE.MeshStandardMaterial({ color: 0x60a5fa, roughness: 0.55 });
    // South (+Z -> center)
    const rS = new THREE.Mesh(rampGeo, rampMat);
    rS.position.set(0, podH / 2 - 0.22, podW / 2 + rampL / 2);
    rS.rotation.x = rampAng;
    rS.receiveShadow = true;
    group.add(rS);
    platforms.push({
      minX: -rampW / 2,
      maxX: rampW / 2,
      minZ: podW / 2,
      maxZ: podW / 2 + rampL,
      y: 0,
      slopeStartZ: podW / 2 + rampL,
      slopeEndZ: podW / 2,
      slopeStartY: 0,
      slopeEndY: podH,
    });
    // North (-Z -> center)
    const rN = new THREE.Mesh(rampGeo, rampMat);
    rN.position.set(0, podH / 2 - 0.22, -(podW / 2 + rampL / 2));
    rN.rotation.x = -rampAng;
    rN.receiveShadow = true;
    group.add(rN);
    platforms.push({
      minX: -rampW / 2,
      maxX: rampW / 2,
      minZ: -(podW / 2 + rampL),
      maxZ: -podW / 2,
      y: 0,
      slopeStartZ: -(podW / 2 + rampL),
      slopeEndZ: -podW / 2,
      slopeStartY: 0,
      slopeEndY: podH,
    });
    // East (+X -> center)
    const rE = new THREE.Mesh(rampGeoX, rampMat);
    rE.position.set(podW / 2 + rampL / 2, podH / 2 - 0.22, 0);
    rE.rotation.z = -rampAng;
    rE.receiveShadow = true;
    group.add(rE);
    platforms.push({
      minX: podW / 2,
      maxX: podW / 2 + rampL,
      minZ: -rampW / 2,
      maxZ: rampW / 2,
      y: 0,
      slopeStartX: podW / 2 + rampL,
      slopeEndX: podW / 2,
      slopeStartY: 0,
      slopeEndY: podH,
    });
    // West (-X -> center)
    const rW = new THREE.Mesh(rampGeoX, rampMat);
    rW.position.set(-(podW / 2 + rampL / 2), podH / 2 - 0.22, 0);
    rW.rotation.z = rampAng;
    rW.receiveShadow = true;
    group.add(rW);
    platforms.push({
      minX: -(podW / 2 + rampL),
      maxX: -podW / 2,
      minZ: -rampW / 2,
      maxZ: rampW / 2,
      y: 0,
      slopeStartX: -(podW / 2 + rampL),
      slopeEndX: -podW / 2,
      slopeStartY: 0,
      slopeEndY: podH,
    });

    // 4 Corner Elevated Platforms (y = 1.9) tucked outward so mid-lanes stay wide open
    const cornerOff = ha - 4.8;
    const cornerPlatMat = new THREE.MeshStandardMaterial({ color: 0xfb923c, roughness: 0.58 });
    [
      [-cornerOff, -cornerOff, 1, 1],
      [cornerOff, -cornerOff, -1, 1],
      [-cornerOff, cornerOff, 1, -1],
      [cornerOff, cornerOff, -1, -1],
    ].forEach(([cx, cz, sx, sz]) => {
      const pw = 5.6;
      const ph = 1.9;
      const plat = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pw), cornerPlatMat);
      plat.position.set(cx, ph / 2, cz);
      plat.castShadow = true;
      plat.receiveShadow = true;
      group.add(plat);
      platforms.push({ minX: cx - pw / 2, maxX: cx + pw / 2, minZ: cz - pw / 2, maxZ: cz + pw / 2, y: ph });
      solidBoxes.push({ minX: cx - pw / 2, maxX: cx + pw / 2, minY: 0, maxY: ph, minZ: cz - pw / 2, maxZ: cz + pw / 2 });
      // Dual stepping vault boxes flanking the inner faces (y = 1.0)
      addVaultBox(group, platforms, solidBoxes, cx + sx * 4.4, 0, cz, 2.6, 1.0, 2.6);
      addVaultBox(group, platforms, solidBoxes, cx, 0, cz + sz * 4.4, 2.6, 1.0, 2.6);
    });

    // 2 Solid tactical divider walls (衝立) on East/West outer lanes, leaving ~5m open clearance past ramp exits
    const dividerMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.72 });
    const dividerCapMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.5 });
    const outerLaneOff = ha - 3.6;
    [
      { x: -outerLaneOff, z: 0, w: 0.85, d: 6.2 },
      { x: outerLaneOff, z: 0, w: 0.85, d: 6.2 },
    ].forEach(({ x, z, w, d }) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 2.2, d), dividerMat);
      wall.position.set(x, 1.1, z);
      wall.castShadow = true;
      wall.receiveShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.24, d + 0.14), dividerCapMat);
      cap.position.set(x, 2.22, z);
      group.add(wall, cap);
      solidBoxes.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: 0,
        maxY: 2.3,
        minZ: z - d / 2,
        maxZ: z + d / 2,
      });
    });

    // 4 Bouncy Bumpers cleanly centered in each diagonal quadrant (>3m clearance from ramps, podium & vault boxes)
    const bCoord = 7.2 + (ha - 18) * 0.4;
    [
      [-bCoord, -bCoord],
      [bCoord, -bCoord],
      [-bCoord, bCoord],
      [bCoord, bCoord],
    ].forEach(([bx, bz]) => {
      addBouncyBumper(group, solidCylinders, bx, 0, bz, 1.1, 1.9, 13.5);
    });

    // Rotating sweeper bar atop the central podium
    addSpinnerBar(group, hazards, solidCylinders, 0, podH, 6.8, 0xfacc15, 0.4, 1.45);
    // 2 Sliding pusher walls on North/South outer lanes (~5m clear of ramp exits & clear of corner vault steps)
    addPusherWall(group, hazards, 0, 0, -outerLaneOff, 3.4, 2.3, 1.2, 3.6, 1.55, 0);
    addPusherWall(group, hazards, 0, 0, outerLaneOff, 3.4, 2.3, 1.2, 3.6, 1.65, Math.PI);

    addFestiveBunting(group, -14, arenaSize - 2, 7.2);
    addFestiveBunting(group, 14, arenaSize - 2, 7.2);
    addSchoolBackdrop(group, -ha - 20);
    addCampusTrees(group, -(ha + 6), [-12, 0, 12]);
    addCampusTrees(group, ha + 6, [-12, 0, 12]);

    // Filter spawn candidates against solid obstacles so nobody spawns inside a wall, podium, or bumper
    const isClearSpawn = (px: number, pz: number) => {
      const pad = 0.85;
      for (const b of solidBoxes) {
        if (b.maxY > 0.2 && px > b.minX - pad && px < b.maxX + pad && pz > b.minZ - pad && pz < b.maxZ + pad) {
          return false;
        }
      }
      for (const c of solidCylinders) {
        if (Math.hypot(px - c.x, pz - c.z) < c.radius + pad + 0.3) return false;
      }
      return Math.abs(px) < ha - 1.8 && Math.abs(pz) < ha - 1.8;
    };
    const rings = [10.6 + (ha - 18) * 0.2, 12.2 + (ha - 18) * 0.45, ha - 2.6];
    for (const rad of rings) {
      const count = 18;
      for (let i = 0; i < count && spawnPoints.length < 30; i++) {
        const a = (i / count) * Math.PI * 2 + (rad * 0.13);
        const px = Math.cos(a) * rad;
        const pz = Math.sin(a) * rad;
        if (isClearSpawn(px, pz)) {
          spawnPoints.push(new THREE.Vector3(px, 0.15, pz));
        }
      }
    }
    while (spawnPoints.length < 30) {
      const a = (spawnPoints.length / 30) * Math.PI * 2;
      spawnPoints.push(new THREE.Vector3(Math.cos(a) * 10.2, 0.15, Math.sin(a) * 10.2));
    }
    previewWaypoints = [
      { pos: [ha + 6, 14, ha + 6], lookAt: [0, 2.0, 0] },
      { pos: [-(ha + 6), 13, -(ha + 4)], lookAt: [0, 2.0, 0] },
    ];
    boundsX = ha - 0.8;
    boundsZMin = -(ha - 0.8);
    boundsZMax = ha - 0.8;
    fallLimitY = -7;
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
    colorCount,
    disposables,
    groundHeightAt: makeStandardGroundHelper(platforms),
  };
}
