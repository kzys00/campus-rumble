import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  COLOR_FLOOR_PALETTE,
  ControlSettings,
  CPU_PERSONALITY_META,
  CpuPersonality,
  CpuStrategyHint,
  Difficulty,
  EMOTE_CATALOG,
  EmoteId,
  HostSettings,
  HudSnapshot,
  MEMORY_CATCH_ITEMS,
  MINIGAMES,
  MinigameId,
  PerformanceSettings,
  PlayerInfo,
  PlayerPoseState,
  RoundResultEntry,
  SkyEnvironment,
} from '../types/game';
import { animateStudentRig, buildStudentCharacter, getAppearanceKey, StudentRig } from './character';
import {
  buildClassroomLobby,
  buildMinigameCourse,
  buildPodiumScene,
  buildTitleCourtyard,
  BuiltCourse,
  PlatformBox,
} from './courses';
import { createContactShadowTexture } from './textures';
import {
  computeCourseScaleProfile,
  computePhysicsSubsteps,
  getClassroomSeatTransform,
  getDifficultyProfile,
  isInsideGoalGate,
  rankAndScoreRound,
  resolveActorVsSolidBox,
  resolveActorVsSolidCylinder,
  shouldEndRound,
} from './rules';
import { SoundEngine } from './audio';

export type EngineMode = 'title' | 'lobby' | 'playing' | 'podium';

export interface TouchInputState {
  moveX: number;
  moveZ: number;
  jumpQueued: boolean;
  diveQueued: boolean;
  grabbing: boolean;
}

interface ActorRuntime {
  info: PlayerInfo;
  rig: StudentRig;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotY: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  diving: boolean;
  diveTimer: number;
  grabbing: boolean;
  stunTimer: number;
  finished: boolean;
  finishTime: number;
  eliminated: boolean;
  survivalTime: number;
  hasTail: boolean;
  tailTime: number;
  tailCooldown: number;
  walkPhase: number;
  squashY: number;
  emote: EmoteId | null;
  emoteTimer: number;
  checkpointX: number;
  checkpointY: number;
  checkpointZ: number;
  aiTargetX: number;
  aiTargetZ: number;
  aiKnownBadDoors: Set<number>;
  aiRepathTimer: number;
  aiJumpCooldown: number;
  aiWallBounceDir: number;
  postGoalTargetX?: number;
  postGoalTargetZ?: number;
  postGoalArrived?: boolean;
  miniScore: number;
  carryingBall: boolean;
  seatedChairIdx: number | null;
}

interface ParticleSlot {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
}

export interface LocalRoundStats {
  minigameId: MinigameId;
  finished: boolean;
  eliminated: boolean;
  giantBallHits: number;
  spinnerOrFanHits: number;
  fakeDoorHits: number;
  jumpRopeMaxCleanTime: number;
  jumpRopeBarClears: number;
  jumpRopeCloseJumps: number;
  vanishingLightStepBest: number;
  colorFloorFastStreakBest: number;
  colorFloorCloseSave: boolean;
  tailSteals: number;
  tailEscapeWin: boolean;
  fallsAndBigKnockbacks: number;
}

export type AchievementLiveEvent =
  | { type: 'dive' }
  | { type: 'grab_action' }
  | { type: 'chime_quick_start' }
  | { type: 'tail_steal_round'; count: number }
  | { type: 'double_dutch_sec'; seconds: number }
  | { type: 'clutch_jump'; count: number }
  | { type: 'light_step_sec'; seconds: number }
  | { type: 'color_fast_streak'; count: number }
  | { type: 'color_close_save' };

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onRoundComplete: (results: RoundResultEntry[], stats?: LocalRoundStats) => void;
  onAchievementEvent?: (evt: AchievementLiveEvent) => void;
  onSendPose?: (pose: PlayerPoseState) => void;
  onSendPoseBatch?: (poses: PlayerPoseState[], timeRemaining: number, safeColorIdx?: number) => void;
  onDoorBreak?: (doorIdx: number) => void;
  onTailSteal?: (thiefId: string, victimId: string) => void;
}

const _projVec = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export class CampusRumbleEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private hemiLight: THREE.HemisphereLight;
  private dirLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private isSoftwareGl: boolean;
  private shadowTexture: THREE.CanvasTexture;
  private anisotropy: number;

  private mode: EngineMode = 'title';
  private paused = false;
  private skyEnv: SkyEnvironment;
  private perf: PerformanceSettings;
  private controls: ControlSettings;
  private hostSettings: HostSettings;
  private sound: SoundEngine;
  private callbacks: EngineCallbacks;

  private titleGroup: THREE.Group | null = null;
  private lobbyGroup: THREE.Group | null = null;
  private podiumGroup: THREE.Group | null = null;
  private course: BuiltCourse | null = null;
  private currentMinigameId: MinigameId = 'giant_ball';
  private roundNumber = 1;
  private totalRounds = 3;
  private timeRemaining = 60;
  private elapsedMatch = 0;
  private elapsedVisual = 0;
  private roundEndedFlag = false;
  private previewPhase: 'preview' | 'countdown' | 'go' | 'active' = 'active';
  private previewTimer = 0;
  private previewDuration = 2.2;
  private countdownTimer = 0;
  private countdownLastInt = 0;
  private countdownLabel: '3' | '2' | '1' | 'GO!' | null = null;
  private goBannerTimer = 0;
  private finishedOrderCounter = 0;
  private allFinishedTimer: number | null = null;
  private bannerText: string | null = null;
  private cpuStrategies: Partial<Record<CpuPersonality, CpuStrategyHint>> = {};

  // Color floor state
  private safeColorIdx = 0;
  private colorPhase: 'announce' | 'drop' | 'reset' = 'announce';
  private colorPhaseTimer = 5.0;

  // Extra minigames & podium state (§13)
  private musicActive = true;
  private musicTimer = 6.0;
  private chairsLeft = 0;
  private memoryItemIdx = 0;
  private memoryPhase: 'announce' | 'drop' = 'announce';
  private memoryPhaseTimer = 4.6;
  private confettiTimer = 0;

  // Per-round local player achievement tracking
  private roundStats: LocalRoundStats = {
    minigameId: 'giant_ball',
    finished: false,
    eliminated: false,
    giantBallHits: 0,
    spinnerOrFanHits: 0,
    fakeDoorHits: 0,
    jumpRopeMaxCleanTime: 0,
    jumpRopeBarClears: 0,
    jumpRopeCloseJumps: 0,
    vanishingLightStepBest: 0,
    colorFloorFastStreakBest: 0,
    colorFloorCloseSave: false,
    tailSteals: 0,
    tailEscapeWin: false,
    fallsAndBigKnockbacks: 0,
  };
  private chimeInputRecorded = false;
  private fanHitCooldown = 0;
  private grabActionCooldown = 0;
  private prevGrabbing = false;
  private jumpRopeCleanTimer = 0;
  private jumpRopeBarCooldown = 0;
  private lastJumpTime = -10;
  private lastPanelKey = '';
  private panelStayTime = 0;
  private vanishingCleanTimer = 0;
  private colorAnnounceElapsed = 0;
  private colorScoredThisWave = false;
  private colorWasSafeWhenDropped = false;
  private colorFastStreak = 0;
  private colorEnteredWithinLastSec = false;
  private tailHeldSinceAtLeast30 = false;
  private boostFxCooldown = 0;
  private bumperFxCooldown = 0;

  private actors = new Map<string, ActorRuntime>();
  private localPlayerId = 'local';
  private isAuthority = true; // true in solo or when P2P host

  // Camera state
  private camYaw = 0;
  private camPitch = 0.38;
  private camDist = 11.5;
  private camTrauma = 0;
  private mouseDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private showNames = true;
  private spectateIdx = 0;

  // Input state
  private keys = new Set<string>();
  private jumpHeld = false;
  private touch: TouchInputState = {
    moveX: 0,
    moveZ: 0,
    jumpQueued: false,
    diveQueued: false,
    grabbing: false,
  };

  // Pooled particles (InstancedMesh zero-GC ring buffer)
  private particleMesh: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;
  private readonly maxParticles = 140;

  // Loop & timers
  private frameId = 0;
  private lastTime = 0;
  private hudEmitAccum = 0;
  private netEmitAccum = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    opts: {
      skyEnv: SkyEnvironment;
      perf: PerformanceSettings;
      controls: ControlSettings;
      hostSettings: HostSettings;
      sound: SoundEngine;
      callbacks: EngineCallbacks;
    }
  ) {
    this.container = container;
    this.skyEnv = opts.skyEnv;
    this.perf = opts.perf;
    this.controls = opts.controls;
    this.hostSettings = opts.hostSettings;
    this.sound = opts.sound;
    this.callbacks = opts.callbacks;

    // Detect software WebGL (headless SwiftShader, llvmpipe, WARP)
    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.perf.shadowQuality !== 'off';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.anisotropy = this.isSoftwareGl ? 1 : Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    this.updateSize();
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight), 0.1, 220);

    // Studio environment reflection for crisp PBR materials on uniforms & metal trims
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Three-point warm/cool lighting rig
    this.hemiLight = new THREE.HemisphereLight(0xb4dcff, 0x8cb57c, 0.92);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xfff4d6, 1.55);
    this.dirLight.position.set(18, 34, 22);
    this.dirLight.castShadow = !this.isSoftwareGl && this.perf.shadowQuality !== 'off';
    this.dirLight.shadow.mapSize.width = this.perf.shadowQuality === 'high' ? 1024 : 512;
    this.dirLight.shadow.mapSize.height = this.perf.shadowQuality === 'high' ? 1024 : 512;
    this.dirLight.shadow.camera.near = 2;
    this.dirLight.shadow.camera.far = 120;
    this.dirLight.shadow.camera.left = -28;
    this.dirLight.shadow.camera.right = 28;
    this.dirLight.shadow.camera.top = 34;
    this.dirLight.shadow.camera.bottom = -34;
    this.dirLight.shadow.bias = -0.0005;
    this.dirLight.shadow.normalBias = 0.02;
    this.scene.add(this.dirLight);

    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.45);
    this.rimLight.position.set(-16, 18, -26);
    this.scene.add(this.rimLight);

    this.shadowTexture = createContactShadowTexture();

    // Pooled InstancedMesh particles
    const pGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, this.maxParticles);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < this.maxParticles; i++) {
      this.particles.push({
        active: false,
        life: 0,
        maxLife: 0.5,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        scale: 0,
      });
      _dummy.position.set(0, -100, 0);
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.scene.add(this.particleMesh);

    this.applySkyEnvironment(this.skyEnv);
    this.enterTitleScene();
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTime = performance.now();
    this.startLoop();
  }

  public applySkyEnvironment(env: SkyEnvironment): void {
    this.skyEnv = env;
    this.scene.background = new THREE.Color(env.midColor);
    this.scene.fog = new THREE.Fog(env.fogColor, 34, 128);
    this.hemiLight.color.set(env.hemiSkyColor);
    this.hemiLight.groundColor.set(env.hemiGroundColor);
    this.dirLight.color.set(env.sunColor);
  }

  public updateSettings(opts: {
    controls: ControlSettings;
    perf: PerformanceSettings;
    hostSettings: HostSettings;
  }): void {
    this.controls = opts.controls;
    this.perf = opts.perf;
    this.hostSettings = opts.hostSettings;
    const useShadows = !this.isSoftwareGl && this.perf.shadowQuality !== 'off';
    this.renderer.shadowMap.enabled = useShadows;
    this.dirLight.castShadow = useShadows;
    const sz = this.perf.shadowQuality === 'high' ? 1024 : 512;
    if (this.dirLight.shadow.mapSize.width !== sz) {
      this.dirLight.shadow.mapSize.set(sz, sz);
      this.dirLight.shadow.map?.dispose();
      this.dirLight.shadow.map = null;
    }
    this.updateSize();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.keys.clear();
      this.jumpHeld = false;
      this.mouseDragging = false;
    }
  }

  public setTouchInput(next: Partial<TouchInputState>): void {
    Object.assign(this.touch, next);
  }

  public triggerEmote(playerId: string, emoteId: EmoteId): void {
    const actor = this.actors.get(playerId);
    if (!actor) return;
    actor.emote = emoteId;
    actor.emoteTimer = 2.6;
    if (playerId === this.localPlayerId) {
      this.sound.playEmote();
    }
  }

  public toggleNamePlates(): void {
    this.showNames = !this.showNames;
  }

  public cycleSpectate(): void {
    this.spectateIdx++;
  }

  public applyCpuStrategies(hints: Partial<Record<CpuPersonality, CpuStrategyHint>>): void {
    this.cpuStrategies = { ...this.cpuStrategies, ...hints };
  }

  private clearModeGroups(): void {
    if (this.titleGroup) {
      this.scene.remove(this.titleGroup);
      this.titleGroup = null;
    }
    if (this.lobbyGroup) {
      this.scene.remove(this.lobbyGroup);
      this.lobbyGroup = null;
    }
    if (this.podiumGroup) {
      this.scene.remove(this.podiumGroup);
      this.podiumGroup = null;
    }
    if (this.course) {
      this.scene.remove(this.course.group);
      this.course.disposables.forEach((d) => d.dispose());
      this.course = null;
    }
  }

  private clearActors(): void {
    this.actors.forEach((a) => this.scene.remove(a.rig.root));
    this.actors.clear();
  }

  public enterTitleScene(): void {
    this.mode = 'title';
    this.paused = false;
    this.clearModeGroups();
    this.clearActors();
    this.titleGroup = buildTitleCourtyard(this.anisotropy);
    this.scene.add(this.titleGroup);
    this.camera.position.set(14, 7.5, 22);
    this.camera.lookAt(0, 3, -10);
  }

  public enterLobbyScene(players: PlayerInfo[], localPlayerId: string, isAuthority: boolean): void {
    this.mode = 'lobby';
    this.paused = false;
    this.roundEndedFlag = false;
    this.bannerText = null;
    this.allFinishedTimer = null;
    this.localPlayerId = localPlayerId;
    this.isAuthority = isAuthority;
    this.clearModeGroups();
    this.clearActors();
    this.lobbyGroup = buildClassroomLobby(this.anisotropy);
    this.scene.add(this.lobbyGroup);

    // Warm indoor classroom tint
    this.scene.background = new THREE.Color(0xefe6d5);
    this.scene.fog = new THREE.Fog(0xefe6d5, 22, 60);

    this.syncLobbyPlayers(players);

    // Fixed camera pulled back cleanly to frame all 5x6 (30) classroom seats + chalkboard
    this.camera.position.set(0, 6.9, 13.8);
    this.camera.lookAt(0, 1.35, -1.2);
  }

  public enterPodiumScene(ranked: RoundResultEntry[]): void {
    this.mode = 'podium';
    this.paused = false;
    this.roundEndedFlag = true;
    this.bannerText = null;
    this.countdownLabel = null;
    this.confettiTimer = 0;
    this.clearModeGroups();
    this.clearActors();
    this.applySkyEnvironment(this.skyEnv);

    this.podiumGroup = buildPodiumScene(this.anisotropy);
    this.scene.add(this.podiumGroup);

    const spots: Array<{ x: number; y: number; z: number; emote: EmoteId }> = [
      { x: 0, y: 2.28, z: 0, emote: 'cheer' },
      { x: -3.15, y: 1.53, z: 0, emote: 'wave' },
      { x: 3.15, y: 1.03, z: 0, emote: 'salute' },
    ];

    const sorted = [...ranked].sort((a, b) => b.totalScore - a.totalScore);
    sorted.slice(0, 10).forEach((entry, idx) => {
      const appearance = entry.appearance ?? {
        headAccessory: 'none' as const,
        bodyType: 'blazer' as const,
        color: entry.color,
      };
      const rig = buildStudentCharacter(appearance, this.shadowTexture);
      this.scene.add(rig.root);
      const spot =
        idx < 3
          ? spots[idx]
          : {
              x: ((idx - 3) - 3) * 2.1,
              y: 0.06,
              z: 3.4 + ((idx - 3) % 2) * 1.4,
              emote: 'cheer' as EmoteId,
            };
      const info: PlayerInfo = {
        id: entry.id,
        name: entry.name,
        isCpu: entry.isCpu,
        isHost: false,
        joinOrder: idx,
        appearance,
        score: entry.totalScore,
        roundScore: entry.awarded,
        lastRank: idx + 1,
        finished: false,
        eliminated: false,
        hasTail: false,
        tailTime: 0,
      };
      const actor = this.createActorRuntime(info, rig, spot.x, spot.y, spot.z);
      actor.rotY = 0; // Face toward the celebratory camera
      actor.emote = spot.emote;
      actor.emoteTimer = 999;
      rig.root.position.set(spot.x, spot.y, spot.z);
      rig.root.rotation.set(0, 0, 0);
      this.actors.set(entry.id, actor);
    });

    this.camera.position.set(0, 4.6, 11.4);
    this.camera.lookAt(0, 2.1, 0);
    this.spawnBurst(0, 5.2, 0, 0xfacc15, 28);
    this.spawnBurst(-3.0, 4.2, 0, 0x38bdf8, 18);
    this.spawnBurst(3.0, 4.2, 0, 0xf472b6, 18);
  }

  public syncLobbyPlayers(players: PlayerInfo[]): void {
    if (this.mode !== 'lobby') return;
    const sorted = [...players].sort((a, b) => a.joinOrder - b.joinOrder);
    const keepIds = new Set(sorted.map((p) => p.id));

    // Remove departed players
    this.actors.forEach((a, id) => {
      if (!keepIds.has(id)) {
        this.scene.remove(a.rig.root);
        this.actors.delete(id);
      }
    });

    // Place each player into 5x6 seat from top-right
    sorted.forEach((info, idx) => {
      const seat = getClassroomSeatTransform(idx);
      const key = getAppearanceKey(info.appearance);
      let actor = this.actors.get(info.id);
      if (actor && actor.rig.appearanceKey !== key) {
        this.scene.remove(actor.rig.root);
        actor = undefined;
      }
      if (!actor) {
        const rig = buildStudentCharacter(info.appearance, this.shadowTexture);
        this.scene.add(rig.root);
        actor = this.createActorRuntime(info, rig, seat.x, seat.y, seat.z);
        this.actors.set(info.id, actor);
      }
      actor.info = info;
      actor.x = seat.x;
      actor.y = seat.y;
      actor.z = seat.z;
      actor.vx = 0;
      actor.vy = 0;
      actor.vz = 0;
      actor.rotY = seat.rotY;
      actor.eliminated = false;
      actor.finished = false;
      actor.diving = false;
      actor.grabbing = false;
      actor.stunTimer = 0;
      actor.hasTail = false;
      actor.rig.root.visible = true;
      actor.rig.shadowDisc.visible = true;
      actor.rig.root.scale.set(1, 1, 1);
      actor.rig.root.position.set(seat.x, seat.y, seat.z);
      actor.rig.root.rotation.set(0, seat.rotY, 0);
    });
  }

  public startRound(opts: {
    minigameId: MinigameId;
    roundNumber: number;
    totalRounds: number;
    seed: number;
    players: PlayerInfo[];
    localPlayerId: string;
    isAuthority: boolean;
  }): void {
    this.mode = 'playing';
    this.paused = false;
    this.roundEndedFlag = false;
    this.currentMinigameId = opts.minigameId;
    this.roundNumber = opts.roundNumber;
    this.totalRounds = opts.totalRounds;
    this.localPlayerId = opts.localPlayerId;
    this.isAuthority = opts.isAuthority;

    const def = MINIGAMES.find((m) => m.id === opts.minigameId) ?? MINIGAMES[0];
    this.timeRemaining = def.durationSec;
    this.elapsedMatch = 0;
    this.allFinishedTimer = null;

    this.safeColorIdx = 0;
    this.colorPhase = 'announce';
    this.colorPhaseTimer = 5.0;
    this.musicActive = true;
    this.musicTimer = 6.0;
    this.memoryItemIdx = Math.floor(Math.random() * MEMORY_CATCH_ITEMS.length);
    this.memoryPhase = 'announce';
    this.memoryPhaseTimer = 4.6;

    this.clearModeGroups();
    this.clearActors();
    this.applySkyEnvironment(this.skyEnv);

    this.course = buildMinigameCourse(opts.minigameId, opts.seed, this.anisotropy, opts.players.length);
    this.scene.add(this.course.group);
    this.chairsLeft = this.course.chairs?.filter((c) => c.active).length ?? 0;
    if (opts.minigameId === 'memory_catch') {
      this.updateMemoryCatchBoard();
    }
    this.cpuStrategies = {};
    this.finishedOrderCounter = 0;

    this.keys.clear();
    this.jumpHeld = false;
    this.touch.jumpQueued = false;
    this.touch.diveQueued = false;
    this.camYaw = 0;
    this.camPitch = 0.36;
    this.camDist =
      opts.minigameId === 'color_floor' || opts.minigameId === 'memory_catch'
        ? 18.0
        : opts.minigameId === 'jump_rope' || opts.minigameId === 'area_tug' || opts.minigameId === 'tamaire_dash'
          ? 14
          : opts.minigameId === 'door_dash'
            ? 12.2
            : 11.2;

    const sorted = [...opts.players].sort((a, b) => a.joinOrder - b.joinOrder);
    const tailCount = computeCourseScaleProfile(opts.players.length).tailInitialCount;
    let activeSpawnIdx = 0;

    sorted.forEach((info) => {
      const sp = this.course!.spawnPoints[activeSpawnIdx % this.course!.spawnPoints.length];
      activeSpawnIdx += 1;
      const rig = buildStudentCharacter(info.appearance, this.shadowTexture);
      this.scene.add(rig.root);
      const actor = this.createActorRuntime(info, rig, sp.x, sp.y, sp.z);
      // Spawn facing toward course direction (-Z)
      actor.rotY = Math.PI;
      actor.checkpointX = sp.x;
      actor.checkpointY = sp.y;
      actor.checkpointZ = sp.z;
      if (info.outOfTournament) {
        actor.eliminated = true;
        rig.root.visible = false;
      } else if (opts.minigameId === 'tail_tag' && activeSpawnIdx <= tailCount) {
        actor.hasTail = true;
      }
      rig.root.position.set(actor.x, actor.y, actor.z);
      rig.root.rotation.y = actor.rotY;
      this.actors.set(info.id, actor);
    });

    // Mandatory pre-round sequence: optional preview flyover -> 3-2-1 countdown -> GO! -> active
    const hasPreview = Boolean(this.course.previewWaypoints && this.course.previewWaypoints.length > 0);
    if (hasPreview) {
      this.previewPhase = 'preview';
      this.previewDuration = def.category === 'race' ? 2.4 : 1.9;
      this.previewTimer = this.previewDuration;
      this.countdownTimer = 0;
      this.countdownLastInt = 0;
      this.countdownLabel = null;
      this.goBannerTimer = 0;
      this.bannerText = 'コース紹介';
      const firstWp = this.course.previewWaypoints![0];
      this.camera.position.set(...firstWp.pos);
      this.camera.lookAt(...firstWp.lookAt);
    } else {
      this.previewPhase = 'countdown';
      this.previewTimer = 0;
      this.countdownTimer = 3.0;
      this.countdownLastInt = 3;
      this.countdownLabel = '3';
      this.goBannerTimer = 0;
      this.bannerText = null;
      const me = this.actors.get(this.localPlayerId);
      if (me) {
        this.camera.position.set(me.x, me.y + 6.5, me.z + this.camDist);
        this.camera.lookAt(me.x, me.y + 1.4, me.z - 6);
      }
      this.sound.playCountdownTick(false);
    }
    const me = this.actors.get(this.localPlayerId);

    this.roundStats = {
      minigameId: opts.minigameId,
      finished: false,
      eliminated: false,
      giantBallHits: 0,
      spinnerOrFanHits: 0,
      fakeDoorHits: 0,
      jumpRopeMaxCleanTime: 0,
      jumpRopeBarClears: 0,
      jumpRopeCloseJumps: 0,
      vanishingLightStepBest: 0,
      colorFloorFastStreakBest: 0,
      colorFloorCloseSave: false,
      tailSteals: 0,
      tailEscapeWin: false,
      fallsAndBigKnockbacks: 0,
    };
    this.chimeInputRecorded = false;
    this.fanHitCooldown = 0;
    this.grabActionCooldown = 0;
    this.prevGrabbing = false;
    this.jumpRopeCleanTimer = 0;
    this.jumpRopeBarCooldown = 0;
    this.lastJumpTime = -10;
    this.lastPanelKey = '';
    this.panelStayTime = 0;
    this.vanishingCleanTimer = 0;
    this.colorAnnounceElapsed = 0;
    this.colorScoredThisWave = false;
    this.colorWasSafeWhenDropped = false;
    this.colorFastStreak = 0;
    this.colorEnteredWithinLastSec = false;
    this.tailHeldSinceAtLeast30 = Boolean(me?.hasTail);

    this.sound.setBgm(def.category === 'race' ? 'race' : 'survival');
    this.emitHud();
  }

  public removePlayer(playerId: string): void {
    const actor = this.actors.get(playerId);
    if (actor) {
      this.scene.remove(actor.rig.root);
      this.actors.delete(playerId);
    }
  }

  public applyRemotePoses(poses: PlayerPoseState[], timeRemaining?: number, safeColorIdx?: number): void {
    if (typeof timeRemaining === 'number') {
      this.timeRemaining = timeRemaining;
    }
    if (typeof safeColorIdx === 'number' && this.currentMinigameId === 'color_floor' && safeColorIdx !== this.safeColorIdx) {
      this.safeColorIdx = safeColorIdx;
      this.updateColorFloorBoard();
    }
    for (const p of poses) {
      if (p.id === this.localPlayerId && !this.isAuthority) continue;
      const actor = this.actors.get(p.id);
      if (!actor) continue;
      if (p.id === this.localPlayerId) continue;
      actor.x = THREE.MathUtils.lerp(actor.x, p.x, 0.55);
      actor.y = THREE.MathUtils.lerp(actor.y, p.y, 0.55);
      actor.z = THREE.MathUtils.lerp(actor.z, p.z, 0.55);
      actor.rotY = p.rotY;
      actor.vx = p.vx;
      actor.vy = p.vy;
      actor.vz = p.vz;
      actor.grounded = p.grounded;
      actor.diving = p.diving;
      actor.grabbing = p.grabbing;
      actor.finished = p.finished;
      actor.eliminated = p.eliminated;
      actor.finishTime = p.finishTime;
      actor.hasTail = p.hasTail;
      actor.tailTime = p.tailTime;
      if (p.emote) {
        actor.emote = p.emote;
        actor.emoteTimer = p.emoteTimer ?? 2;
      }
    }
  }

  public applyRemoteDoorBreak(doorIdx: number): void {
    if (!this.course) return;
    const h = this.course.hazards.find((hz) => hz.kind === 'door' && hz.doorIdx === doorIdx);
    if (h && !h.broken) {
      h.broken = true;
      h.mesh.visible = false;
      this.spawnBurst(h.x, h.y, h.z, 0xd4a46a, 10);
    }
  }

  public applyRemoteTailSteal(thiefId: string, victimId: string): void {
    const thief = this.actors.get(thiefId);
    const victim = this.actors.get(victimId);
    if (victim && thief && victim.hasTail && !thief.hasTail) {
      victim.hasTail = false;
      thief.hasTail = true;
      victim.tailCooldown = 1.6;
      this.spawnBurst(thief.x, thief.y + 1.2, thief.z, 0xf97316, 12);
      if (thiefId === this.localPlayerId || victimId === this.localPlayerId) {
        this.sound.playTailSteal();
      }
    }
  }

  public setAuthority(isAuth: boolean): void {
    this.isAuthority = isAuth;
  }

  private createActorRuntime(
    info: PlayerInfo,
    rig: StudentRig,
    x: number,
    y: number,
    z: number
  ): ActorRuntime {
    return {
      info,
      rig,
      x,
      y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      rotY: 0,
      grounded: true,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      diving: false,
      diveTimer: 0,
      grabbing: false,
      stunTimer: 0,
      finished: false,
      finishTime: 0,
      eliminated: false,
      survivalTime: 0,
      hasTail: false,
      tailTime: 0,
      tailCooldown: 0,
      walkPhase: Math.random() * Math.PI * 2,
      squashY: 1,
      emote: null,
      emoteTimer: 0,
      checkpointX: x,
      checkpointY: y,
      checkpointZ: z,
      aiTargetX: x,
      aiTargetZ: z - 12,
      aiKnownBadDoors: new Set(),
      aiRepathTimer: Math.random() * 0.5,
      aiJumpCooldown: 0,
      aiWallBounceDir: Math.random() < 0.5 ? -1 : 1,
      miniScore: 0,
      carryingBall: false,
      seatedChairIdx: null,
    };
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    document.addEventListener('visibilitychange', this.handleWindowBlur);
  }

  private handleResize = (): void => {
    this.updateSize();
  };

  private updateSize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const dprBase = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dprBase * (this.perf?.renderScale ?? 1));
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    if (this.camera) {
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (this.paused) return;

    const code = e.code;
    const b = this.controls.bindings;

    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Tab'
    ) {
      if (this.mode === 'playing') e.preventDefault();
    }

    if (code === b.toggleNames && this.mode === 'playing' && !e.repeat) {
      this.toggleNamePlates();
      return;
    }

    const isPreGo = this.previewPhase === 'preview' || this.previewPhase === 'countdown';
    if (code === b.jump && !this.keys.has(code) && !isPreGo) {
      const me = this.actors.get(this.localPlayerId);
      if (me) me.jumpBufferTimer = 0.13;
      this.jumpHeld = true;
    }

    if (code === b.dive && !this.keys.has(code) && this.mode === 'playing' && !isPreGo) {
      const me = this.actors.get(this.localPlayerId);
      // Dive (Shift) can only trigger while airborne!
      if (me && !me.grounded && !me.diving && me.stunTimer <= 0) this.performDive(me);
    }

    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    const code = e.code;
    this.keys.delete(code);
    if (code === this.controls.bindings.jump) {
      this.jumpHeld = false;
      const me = this.actors.get(this.localPlayerId);
      if (me && me.vy > 3.5) {
        me.vy *= 0.48; // variable jump cut
      }
    }
  };

  private handleWindowBlur = (): void => {
    this.keys.clear();
    this.jumpHeld = false;
    this.mouseDragging = false;
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.mode !== 'playing' || this.paused) return;
    this.mouseDragging = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.mouseDragging || this.mode !== 'playing' || this.paused) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    const sens = 0.0055 * this.controls.mouseSensitivity;
    this.camYaw -= dx * sens;
    const inv = this.controls.invertY ? -1 : 1;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * sens * inv, 0.14, 0.92);
  };

  private handlePointerUp = (): void => {
    this.mouseDragging = false;
  };

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      this.step(dt, now / 1000);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.scheduleAfterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    this.frameId = requestAnimationFrame(tick);
  }

  private scheduleAfterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private step(dt: number, elapsed: number): void {
    if (this.mode === 'title') {
      // Gentle scenic camera pan around the campus sports festival courtyard
      const angle = elapsed * 0.16;
      this.camera.position.set(Math.sin(angle) * 20, 7.2 + Math.sin(elapsed * 0.4) * 1.1, Math.cos(angle) * 18 + 6);
      this.camera.lookAt(0, 3.2, -12);
      return;
    }

    if (this.mode === 'lobby') {
      // Fixed classroom camera looking straight at chair fronts; idle student motion
      this.actors.forEach((a) => {
        if (a.emoteTimer > 0) {
          a.emoteTimer -= dt;
          if (a.emoteTimer <= 0) a.emote = null;
        }
        animateStudentRig(a.rig, dt, {
          speed: 0,
          grounded: true,
          diving: false,
          grabbing: false,
          seated: true,
          hasTail: false,
          emote: a.emote,
          elapsed,
          walkPhase: 0,
          squashY: 1,
        });
      });
      return;
    }

    if (this.mode === 'podium') {
      // Celebratory 3D victory podium: gentle orbit, cheering students, golden confetti
      const angle = Math.sin(elapsed * 0.42) * 0.28;
      this.camera.position.set(Math.sin(angle) * 11.4, 4.4 + Math.sin(elapsed * 0.7) * 0.28, Math.cos(angle) * 11.4);
      this.camera.lookAt(0, 2.0, 0);

      let rankIdx = 0;
      this.actors.forEach((a) => {
        const hop = rankIdx === 0 ? Math.abs(Math.sin(elapsed * 4.4)) * 0.42 : rankIdx < 3 ? Math.abs(Math.sin(elapsed * 3.6 + rankIdx)) * 0.22 : 0;
        a.rig.root.position.set(a.x, a.y + hop, a.z);
        animateStudentRig(a.rig, dt, {
          speed: 0,
          grounded: hop < 0.05,
          diving: false,
          grabbing: false,
          seated: false,
          hasTail: false,
          emote: a.emote ?? 'cheer',
          elapsed: elapsed + rankIdx * 0.5,
          walkPhase: 0,
          squashY: 1,
        });
        rankIdx += 1;
      });

      this.confettiTimer -= dt;
      if (this.confettiTimer <= 0) {
        this.confettiTimer = 0.42;
        const colors = [0xfacc15, 0x38bdf8, 0xf472b6, 0x4ade80, 0xf97316, 0xffffff];
        const col = colors[Math.floor(Math.random() * colors.length)];
        this.spawnBurst((Math.random() - 0.5) * 9.5, 6.2 + Math.random() * 1.4, (Math.random() - 0.5) * 2.5, col, 6);
      }
      this.stepParticles(dt);
      return;
    }

    if (this.paused || !this.course) return;

    this.elapsedVisual += dt;
    const def = MINIGAMES.find((m) => m.id === this.currentMinigameId) ?? MINIGAMES[0];

    // Pre-round sequence: preview flyover -> mandatory 3-2-1 countdown -> GO! -> active
    if (this.previewPhase === 'preview') {
      this.previewTimer -= dt;
      this.stepHazards(dt);
      this.actors.forEach((a) => {
        animateStudentRig(a.rig, dt, {
          speed: 0,
          grounded: true,
          diving: false,
          grabbing: false,
          seated: false,
          hasTail: a.hasTail,
          emote: a.emote,
          elapsed,
          walkPhase: 0,
          squashY: 1,
        });
      });
      this.updatePreviewCamera();

      if (this.previewTimer <= 0) {
        this.previewPhase = 'countdown';
        this.countdownTimer = 3.0;
        this.countdownLastInt = 3;
        this.countdownLabel = '3';
        this.bannerText = null;
        this.keys.clear();
        this.touch.jumpQueued = false;
        this.touch.diveQueued = false;
        const me = this.actors.get(this.localPlayerId);
        if (me) {
          this.camera.position.set(me.x, me.y + 6.5, me.z + this.camDist);
          this.camera.lookAt(me.x, me.y + 1.4, me.z - 6);
        }
        this.sound.playCountdownTick(false);
        this.emitHud();
      }

      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.08) {
        this.hudEmitAccum = 0;
        this.emitHud();
      }
      return;
    }

    if (this.previewPhase === 'countdown') {
      this.countdownTimer -= dt;
      this.stepHazards(dt);
      this.actors.forEach((a) => {
        animateStudentRig(a.rig, dt, {
          speed: 0,
          grounded: true,
          diving: false,
          grabbing: false,
          seated: false,
          hasTail: a.hasTail,
          emote: a.emote,
          elapsed,
          walkPhase: 0,
          squashY: 1,
        });
      });
      this.updateGameplayCamera(dt);

      const remainInt = Math.ceil(this.countdownTimer);
      if (remainInt >= 1 && remainInt <= 3 && remainInt !== this.countdownLastInt) {
        this.countdownLastInt = remainInt;
        this.countdownLabel = String(remainInt) as '3' | '2' | '1';
        this.sound.playCountdownTick(false);
        this.emitHud();
      }

      if (this.countdownTimer <= 0) {
        this.previewPhase = 'go';
        this.goBannerTimer = 0.85;
        this.countdownLabel = 'GO!';
        this.bannerText = null;
        this.elapsedMatch = 0;
        this.chimeInputRecorded = false;
        this.keys.clear();
        this.touch.jumpQueued = false;
        this.touch.diveQueued = false;
        this.sound.playSchoolChime();
        this.emitHud();
      }

      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.08) {
        this.hudEmitAccum = 0;
        this.emitHud();
      }
      return;
    }

    if (this.previewPhase === 'go') {
      this.goBannerTimer -= dt;
      if (this.goBannerTimer <= 0) {
        this.previewPhase = 'active';
        this.countdownLabel = null;
        if (this.allFinishedTimer === null) this.bannerText = null;
      }
    }

    if (!this.roundEndedFlag) {
      this.elapsedMatch += dt;
      if (this.isAuthority) {
        this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      }
    }

    this.stepHazards(dt);
    this.stepColorFloor(dt);
    this.stepVanishingFloor(dt);
    this.stepExtraMinigameMechanics(dt);

    // Update actors
    this.actors.forEach((actor) => {
      if (actor.emoteTimer > 0) {
        actor.emoteTimer -= dt;
        if (actor.emoteTimer <= 0) actor.emote = null;
      }
      if (actor.tailCooldown > 0) actor.tailCooldown -= dt;
      if (actor.hasTail && !this.roundEndedFlag) {
        actor.tailTime += dt;
      }

      const isLocal = actor.info.id === this.localPlayerId;
      if (isLocal || (this.isAuthority && actor.info.isCpu)) {
        this.stepActorPhysics(actor, dt, def.category, isLocal);
      }

      // Apply transform & animation
      actor.rig.root.position.set(actor.x, actor.y, actor.z);
      actor.rig.root.rotation.y = actor.rotY;
      actor.rig.root.visible = !actor.eliminated;
      const horizSpeed = Math.hypot(actor.vx, actor.vz);
      actor.walkPhase += horizSpeed * dt * 2.1;
      actor.squashY = THREE.MathUtils.damp(actor.squashY, 1, 9, dt);
      animateStudentRig(actor.rig, dt, {
        speed: horizSpeed,
        grounded: actor.grounded,
        diving: actor.diving,
        grabbing: actor.grabbing,
        seated: false,
        hasTail: actor.hasTail,
        emote: actor.emote,
        elapsed,
        walkPhase: actor.walkPhase,
        squashY: actor.squashY,
      });

      // Keep contact shadow anchored on ground underneath player
      if (this.course) {
        const g = this.course.groundHeightAt(actor.x, actor.z, actor.y);
        if (g.y > -500) {
          const dist = Math.max(0, actor.y - g.y);
          actor.rig.shadowDisc.position.y = g.y - actor.y + 0.025;
          const sc = THREE.MathUtils.clamp(1 - dist * 0.12, 0.35, 1);
          actor.rig.shadowDisc.scale.setScalar(sc);
        } else {
          actor.rig.shadowDisc.visible = false;
        }
      }
    });

    // Player-to-player grab/push & tail steal
    this.stepActorInteractions();
    this.stepParticles(dt);
    this.updateGameplayCamera(dt);

    // Check round completion (authority only)
    if (this.isAuthority && !this.roundEndedFlag) {
      let aliveCount = 0;
      let finishedCount = 0;
      this.actors.forEach((a) => {
        if (!a.eliminated) aliveCount++;
        if (a.finished) finishedCount++;
      });
      const allRaceFinished =
        def.category === 'race' && this.actors.size > 0 && finishedCount >= this.actors.size;

      let triggerEnd = false;
      if (allRaceFinished) {
        // Brief celebratory countdown when everyone finishes, even if plenty of time remains
        if (this.allFinishedTimer === null) {
          this.allFinishedTimer = Math.min(3.0, Math.max(0.5, this.timeRemaining));
        } else {
          this.allFinishedTimer -= dt;
        }
        this.bannerText = `全員ゴール！ あと${Math.max(1, Math.ceil(this.allFinishedTimer))}秒`;
        if (this.allFinishedTimer <= 0 || this.timeRemaining <= 0) {
          triggerEnd = true;
        }
      } else {
        triggerEnd = shouldEndRound({
          category: def.category,
          timeRemaining: this.timeRemaining,
          totalCount: this.actors.size,
          aliveCount,
          finishedCount,
        });
      }

      if (triggerEnd) {
        this.roundEndedFlag = true;
        this.bannerText = null;
        this.allFinishedTimer = null;
        const results = rankAndScoreRound(
          def.category,
          [...this.actors.values()].map((a) => ({
            id: a.info.id,
            name: a.info.name,
            isCpu: a.info.isCpu,
            color: a.info.appearance.color,
            previousScore: a.info.score,
            finished: a.finished,
            finishTime: a.finishTime,
            eliminated: a.eliminated,
            survivalTime: a.survivalTime,
            progressZ: -a.z, // progress moves toward -Z
            hasTail: a.hasTail,
            tailTime: a.tailTime,
            miniScore: a.miniScore,
            isOutOfTournament: a.info.outOfTournament,
            cpuPersonality: a.info.cpuPersonality,
            appearance: a.info.appearance,
          }))
        );
        this.sound.playSchoolChime();
        const meEnd = this.actors.get(this.localPlayerId);
        const finalStats: LocalRoundStats = {
          ...this.roundStats,
          finished: Boolean(meEnd?.finished),
          eliminated: Boolean(meEnd?.eliminated),
          tailEscapeWin:
            this.currentMinigameId === 'tail_tag' &&
            Boolean(meEnd?.hasTail) &&
            this.tailHeldSinceAtLeast30,
        };
        this.callbacks.onRoundComplete(results, finalStats);
      }
    }

    // Network sync throttling
    this.netEmitAccum += dt;
    const netInterval = 1 / Math.max(8, Math.min(20, this.hostSettings.syncRateHz || 15));
    if (this.netEmitAccum >= netInterval) {
      this.netEmitAccum = 0;
      if (this.isAuthority && this.callbacks.onSendPoseBatch) {
        const poses = [...this.actors.values()].map((a) => this.serializePose(a));
        this.callbacks.onSendPoseBatch(poses, this.timeRemaining, this.safeColorIdx);
      } else if (!this.isAuthority && this.callbacks.onSendPose) {
        const me = this.actors.get(this.localPlayerId);
        if (me) this.callbacks.onSendPose(this.serializePose(me));
      }
    }

    // Throttled HUD updates (<= 10Hz)
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.1) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private serializePose(a: ActorRuntime): PlayerPoseState {
    return {
      id: a.info.id,
      x: a.x,
      y: a.y,
      z: a.z,
      rotY: a.rotY,
      vx: a.vx,
      vy: a.vy,
      vz: a.vz,
      grounded: a.grounded,
      diving: a.diving,
      grabbing: a.grabbing,
      finished: a.finished,
      eliminated: a.eliminated,
      finishTime: a.finishTime,
      hasTail: a.hasTail,
      tailTime: a.tailTime,
      emote: a.emote,
      emoteTimer: a.emoteTimer,
    };
  }

  private stepHazards(dt: number): void {
    if (!this.course) return;
    for (const h of this.course.hazards) {
      if (h.kind === 'giant_ball') {
        h.z += (h.speed ?? 10) * dt;
        const sStartZ = h.slopeStartZ ?? -4;
        const sEndZ = h.slopeEndZ ?? -42;
        const sStartY = h.slopeStartY ?? 0;
        const sEndY = h.slopeEndY ?? 7.5;
        const halfW = h.slopeHalfW ?? 5.3;
        const t = THREE.MathUtils.clamp((h.z - sStartZ) / (sEndZ - sStartZ), 0, 1);
        h.y = THREE.MathUtils.lerp(sStartY, sEndY, t) + (h.radius ?? 2.0);
        h.mesh.position.set(h.x, h.y, h.z);
        h.mesh.rotation.x += (h.speed ?? 10) * dt * 0.5;
        if (h.z > (h.maxZ ?? -2)) {
          h.z = h.minZ ?? sEndZ + 1;
          h.x = -halfW + ((Math.abs(Math.sin(this.elapsedVisual * 13 + h.z)) * halfW * 2) % (halfW * 2));
        }
      } else if (h.kind === 'spinner' || h.kind === 'jump_bar') {
        h.angle = (h.angle ?? 0) + (h.angularSpeed ?? 1.5) * dt;
        if (h.kind === 'jump_bar') {
          const boost = 1 + Math.min(0.65, this.elapsedMatch * 0.015);
          h.angle += (h.angularSpeed ?? 1.2) * (boost - 1) * dt;
        }
        h.mesh.rotation.y = h.angle;
      } else if (h.kind === 'fan_zone') {
        h.mesh.rotation.x += (h.angularSpeed ?? 8) * dt;
      } else if (h.kind === 'pusher') {
        const amp = h.radius ?? 4.5;
        const spd = h.speed ?? 1.9;
        const prevX = h.x;
        h.x = (h.baseX ?? 0) + Math.sin(this.elapsedVisual * spd + (h.phase ?? 0)) * amp;
        h.vx = dt > 0.0001 ? (h.x - prevX) / dt : 0;
        h.mesh.position.x = h.x;
      } else if (h.kind === 'hula_ring') {
        h.angle = (h.angle ?? 0) + (h.angularSpeed ?? 1.55) * dt;
        h.mesh.rotation.z = h.angle;
      } else if (h.kind === 'dodge_ball') {
        const vx = h.vx ?? 0;
        const vz = h.vz ?? 0;
        h.x += vx * dt;
        h.z += vz * dt;
        const minB = h.minZ ?? -13;
        const maxB = h.maxZ ?? 13;
        if (vx > 0 && h.x > maxB) h.x = minB;
        else if (vx < 0 && h.x < minB) h.x = maxB;
        if (vz > 0 && h.z > maxB) h.z = minB;
        else if (vz < 0 && h.z < minB) h.z = maxB;
        h.y = 1.25 + Math.abs(Math.sin(this.elapsedVisual * 5.2 + (h.phase ?? 0))) * 0.45;
        h.mesh.position.set(h.x, h.y, h.z);
        h.mesh.rotation.x += dt * 4;
      }
    }
  }

  private updateMemoryCatchBoard(): void {
    if (!this.course?.chalkboardMesh || !this.course.chalkboardTextures) return;
    const mat = this.course.chalkboardMesh.material as THREE.MeshStandardMaterial;
    mat.map = this.course.chalkboardTextures[this.memoryItemIdx];
    mat.needsUpdate = true;
  }

  private stepExtraMinigameMechanics(dt: number): void {
    if (!this.course) return;
    const id = this.currentMinigameId;

    if (id === 'seesaw_court') {
      const grouped = new Map<number, PlatformBox[]>();
      for (const p of this.course.platforms) {
        if (!p.isSeesaw) continue;
        const key = Math.round(p.minZ * 10);
        const list = grouped.get(key) ?? [];
        list.push(p);
        grouped.set(key, list);
      }
      grouped.forEach((list) => {
        const first = list[0];
        const pivotX = first.seesawPivotX ?? 0;
        let torque = 0;
        this.actors.forEach((a) => {
          if (a.eliminated) return;
          if (a.z >= first.minZ - 0.2 && a.z <= first.maxZ + 0.2 && Math.abs(a.x - pivotX) <= (first.seesawHalfW ?? 7) + 0.5 && Math.abs(a.y - first.y) < 2.2) {
            torque += (a.x - pivotX) * 0.14;
          }
        });
        const targetTilt = THREE.MathUtils.clamp(torque, -0.34, 0.34);
        const nextTilt = THREE.MathUtils.damp(first.seesawTilt ?? 0, targetTilt, 3.6, dt);
        for (const p of list) {
          p.seesawTilt = nextTilt;
          if (p.seesawGroup) p.seesawGroup.rotation.z = -nextTilt;
        }
      });
    } else if (id === 'musical_chairs' && this.course.chairs && !this.roundEndedFlag) {
      this.musicTimer -= dt;
      if (this.musicActive) {
        if (this.musicTimer <= 0) {
          this.musicActive = false;
          this.musicTimer = 4.5;
          this.bannerText = 'ストップ！イスに座れ！';
          this.sound.playCountdownTick(true);
        }
      } else {
        // Auto-seat players close to an open active chair
        for (const a of this.actors.values()) {
          if (a.eliminated || a.seatedChairIdx !== null) continue;
          for (let ci = 0; ci < this.course.chairs.length; ci++) {
            const c = this.course.chairs[ci];
            if (!c.active || c.occupiedBy !== null) continue;
            if (Math.hypot(a.x - c.x, a.z - c.z) < 1.85) {
              c.occupiedBy = a.info.id;
              a.seatedChairIdx = ci;
              a.x = c.x;
              a.z = c.z;
              a.vx = 0;
              a.vz = 0;
              this.spawnBurst(c.x, 1.0, c.z, 0xfacc15, 8);
              if (a.info.id === this.localPlayerId) this.sound.playGoal();
              break;
            }
          }
        }
        if (this.musicTimer <= 0) {
          // Eliminate anyone not seated & remove 2 chairs for next wave
          let unseated = 0;
          this.actors.forEach((a) => {
            if (!a.eliminated && a.seatedChairIdx === null) unseated += 1;
          });
          if (unseated > 0) {
            this.actors.forEach((a) => {
              if (!a.eliminated && a.seatedChairIdx === null) {
                a.eliminated = true;
                a.rig.root.visible = false;
              }
            });
          }
          const activeList = this.course.chairs.filter((c) => c.active);
          const toDrop = Math.min(2, Math.max(0, activeList.length - 1));
          for (let i = 0; i < toDrop; i++) {
            const drop = activeList[activeList.length - 1 - i];
            drop.active = false;
            drop.mesh.visible = false;
          }
          this.course.chairs.forEach((c) => {
            c.occupiedBy = null;
          });
          this.actors.forEach((a) => {
            a.seatedChairIdx = null;
          });
          this.chairsLeft = this.course.chairs.filter((c) => c.active).length;
          this.musicActive = true;
          this.musicTimer = 5.5;
          this.bannerText = null;
          this.sound.playCountdownTick(false);
        }
      }
    } else if (id === 'area_tug' && this.course.captureZoneRadius && !this.roundEndedFlag) {
      const r = this.course.captureZoneRadius;
      this.actors.forEach((a) => {
        if (a.eliminated) return;
        if (Math.hypot(a.x, a.z) <= r && a.y > -1.0) {
          a.miniScore += dt * 2.0;
        }
      });
    } else if (id === 'hoop_jump' && this.course.hoops && !this.roundEndedFlag) {
      const arenaBound = Math.max(6, this.course.boundsX - 3.5);
      for (const hoop of this.course.hoops) {
        if (hoop.cooldown > 0) {
          hoop.cooldown -= dt;
          continue;
        }
        hoop.mesh.rotation.y += dt * 1.4;
        for (const a of this.actors.values()) {
          if (a.eliminated) continue;
          if (Math.hypot(a.x - hoop.x, a.z - hoop.z) < hoop.radius && Math.abs(a.y + 0.9 - hoop.y) < 1.9) {
            a.miniScore += hoop.points;
            hoop.cooldown = 0.5;
            this.spawnBurst(hoop.x, hoop.y, hoop.z, hoop.points > 1 ? 0xfacc15 : 0x38bdf8, 12);
            if (a.info.id === this.localPlayerId) this.sound.playGoal();
            hoop.x = (Math.random() - 0.5) * arenaBound * 1.8;
            hoop.z = (Math.random() - 0.5) * arenaBound * 1.8;
            hoop.mesh.position.set(hoop.x, hoop.y, hoop.z);
            break;
          }
        }
      }
    } else if (id === 'tamaire_dash' && this.course.tamaireBalls && this.course.basketPos && !this.roundEndedFlag) {
      const bp = this.course.basketPos;
      for (const ball of this.course.tamaireBalls) {
        if (!ball.active) {
          ball.respawnTimer -= dt;
          if (ball.respawnTimer <= 0) {
            ball.active = true;
            ball.mesh.visible = true;
          }
          continue;
        }
        for (const a of this.actors.values()) {
          if (a.eliminated || a.carryingBall) continue;
          if (Math.hypot(a.x - ball.x, a.z - ball.z) < 1.45 && a.y < 1.8) {
            ball.active = false;
            ball.respawnTimer = 4.2;
            ball.mesh.visible = false;
            a.carryingBall = true;
            this.spawnBurst(ball.x, ball.y + 0.3, ball.z, 0xfef08a, 6);
            if (a.info.id === this.localPlayerId) this.sound.playEmote();
            break;
          }
        }
      }
      for (const a of this.actors.values()) {
        if (a.eliminated || !a.carryingBall) continue;
        if (Math.hypot(a.x - bp.x, a.z - bp.z) < 2.8) {
          a.carryingBall = false;
          a.miniScore += 1;
          this.spawnBurst(bp.x, bp.y + 2.4, bp.z, 0xfacc15, 14);
          if (a.info.id === this.localPlayerId) this.sound.playGoal();
        }
      }
    } else if (id === 'memory_catch' && !this.roundEndedFlag) {
      this.memoryPhaseTimer -= dt;
      if (this.memoryPhase === 'announce' && this.memoryPhaseTimer <= 0) {
        this.memoryPhase = 'drop';
        this.memoryPhaseTimer = 2.6;
        for (const p of this.course.platforms) {
          if (!p.isMemoryTile || !p.mesh) continue;
          if (p.memoryItemIdx !== this.memoryItemIdx) {
            p.vanishState = 'fallen';
            p.mesh.visible = false;
          }
        }
        this.sound.playBump();
      } else if (this.memoryPhase === 'drop' && this.memoryPhaseTimer <= 0) {
        this.memoryPhase = 'announce';
        this.memoryPhaseTimer = Math.max(3.2, 4.6 - this.elapsedMatch * 0.03);
        const step = 1 + Math.floor(Math.random() * (MEMORY_CATCH_ITEMS.length - 1));
        this.memoryItemIdx = (this.memoryItemIdx + step) % MEMORY_CATCH_ITEMS.length;
        for (const p of this.course.platforms) {
          if (!p.isMemoryTile || !p.mesh) continue;
          p.vanishState = 'solid';
          p.mesh.visible = true;
        }
        this.updateMemoryCatchBoard();
        this.sound.playCountdownTick(false);
      }
    }
  }

  private stepColorFloor(dt: number): void {
    if (!this.course || this.currentMinigameId !== 'color_floor') return;
    if (this.colorPhase === 'announce') {
      this.colorAnnounceElapsed += dt;
      const meColor = this.actors.get(this.localPlayerId);
      if (meColor && !meColor.eliminated) {
        const g = this.course.groundHeightAt(meColor.x, meColor.z, meColor.y);
        const onSafe = Boolean(g.platform?.isColorTile && g.platform.colorIdx === this.safeColorIdx);
        if (onSafe && !this.colorScoredThisWave) {
          this.colorScoredThisWave = true;
          if (this.colorAnnounceElapsed <= 1.5) {
            this.colorFastStreak += 1;
            this.roundStats.colorFloorFastStreakBest = Math.max(
              this.roundStats.colorFloorFastStreakBest,
              this.colorFastStreak
            );
            this.callbacks.onAchievementEvent?.({
              type: 'color_fast_streak',
              count: this.colorFastStreak,
            });
          } else {
            this.colorFastStreak = 0;
          }
          if (this.colorPhaseTimer <= 1.0) {
            this.colorEnteredWithinLastSec = true;
          }
        }
      }
    }
    this.colorPhaseTimer -= dt;
    if (this.colorPhase === 'announce' && this.colorPhaseTimer <= 0) {
      this.colorPhase = 'drop';
      this.colorPhaseTimer = 2.6;
      const meDrop = this.actors.get(this.localPlayerId);
      if (meDrop && !meDrop.eliminated) {
        const g = this.course.groundHeightAt(meDrop.x, meDrop.z, meDrop.y);
        this.colorWasSafeWhenDropped = Boolean(g.platform?.isColorTile && g.platform.colorIdx === this.safeColorIdx);
        if (!this.colorScoredThisWave) this.colorFastStreak = 0;
      }
      // Drop all non-safe tiles
      for (const p of this.course.platforms) {
        if (!p.isColorTile || !p.mesh) continue;
        if (p.colorIdx !== this.safeColorIdx) {
          p.vanishState = 'fallen';
          p.mesh.visible = false;
        }
      }
      this.sound.playBump();
    } else if (this.colorPhase === 'drop' && this.colorPhaseTimer <= 0) {
      const meSurvive = this.actors.get(this.localPlayerId);
      if (meSurvive && !meSurvive.eliminated && this.colorWasSafeWhenDropped && this.colorEnteredWithinLastSec) {
        this.roundStats.colorFloorCloseSave = true;
        this.callbacks.onAchievementEvent?.({ type: 'color_close_save' });
      }
      this.colorPhase = 'announce';
      this.colorPhaseTimer = Math.max(3.1, 4.8 - this.elapsedMatch * 0.03);
      this.colorAnnounceElapsed = 0;
      this.colorScoredThisWave = false;
      this.colorWasSafeWhenDropped = false;
      this.colorEnteredWithinLastSec = false;
      if (this.isAuthority) {
        const activeColors = this.course.colorCount ?? COLOR_FLOOR_PALETTE.length;
        const step = 1 + Math.floor(Math.random() * Math.max(1, activeColors - 1));
        this.safeColorIdx = (this.safeColorIdx + step) % activeColors;
      }
      for (const p of this.course.platforms) {
        if (!p.isColorTile || !p.mesh) continue;
        p.vanishState = 'solid';
        p.mesh.visible = true;
      }
      this.updateColorFloorBoard();
      this.sound.playCountdownTick(false);
    }
  }

  private updateColorFloorBoard(): void {
    if (!this.course?.chalkboardMesh || !this.course.chalkboardTextures) return;
    const mat = this.course.chalkboardMesh.material as THREE.MeshStandardMaterial;
    mat.map = this.course.chalkboardTextures[this.safeColorIdx];
    mat.needsUpdate = true;
  }

  private stepVanishingFloor(dt: number): void {
    if (
      !this.course ||
      (this.currentMinigameId !== 'vanishing_floor' &&
        this.currentMinigameId !== 'wobbly_desks' &&
        this.currentMinigameId !== 'balloon_pop')
    ) {
      return;
    }
    const vanishDelay = this.currentMinigameId === 'balloon_pop' ? 0.95 : 1.15;
    for (const p of this.course.platforms) {
      if (!p.isVanishing || !p.mesh) continue;
      if (p.vanishState === 'shaking') {
        p.vanishTimer = (p.vanishTimer ?? 0) + dt;
        const ratio = THREE.MathUtils.clamp(p.vanishTimer / vanishDelay, 0, 1);
        p.mesh.position.y = (p.baseY ?? p.y) + Math.sin(p.vanishTimer * 36) * (0.04 + ratio * 0.08);
        const m = p.mesh.material as THREE.MeshStandardMaterial;
        m.color.setHex(ratio > 0.65 ? 0xef4444 : 0xfb923c);
        if (p.vanishTimer >= vanishDelay) {
          p.vanishState = 'fallen';
          p.mesh.visible = false;
          const cx = p.hexX ?? (p.minX + p.maxX) / 2;
          const cz = p.hexZ ?? (p.minZ + p.maxZ) / 2;
          this.spawnBurst(cx, p.y, cz, 0xfef08a, 7);
        }
      }
    }
  }

  private performDive(actor: ActorRuntime): void {
    // Dive (Shift) can only trigger while airborne!
    if (actor.grounded || actor.diving || actor.stunTimer > 0) return;
    actor.diving = true;
    actor.diveTimer = 0.42;
    const fx = Math.sin(actor.rotY);
    const fz = Math.cos(actor.rotY);
    actor.vx = fx * 11.2;
    actor.vz = fz * 11.2;
    actor.vy = Math.max(actor.vy, 3.2);
    actor.squashY = 0.78;
    if (actor.info.id === this.localPlayerId) {
      this.sound.playDive();
      this.spawnBurst(actor.x, actor.y + 0.5, actor.z, 0xffffff, 6);
      this.callbacks.onAchievementEvent?.({ type: 'dive' });
    }
  }

  private stepActorPhysics(
    actor: ActorRuntime,
    dt: number,
    category: 'race' | 'survival' | 'battle' | 'score',
    isLocal: boolean
  ): void {
    if (actor.eliminated) return;
    if (!this.course) return;

    if (!actor.eliminated && !this.roundEndedFlag) {
      actor.survivalTime += dt;
    }

    if (actor.stunTimer > 0) actor.stunTimer -= dt;
    if (actor.diveTimer > 0) {
      actor.diveTimer -= dt;
      if (actor.diveTimer <= 0) actor.diving = false;
    }

    // Read input (either local player or CPU AI)
    let moveX = 0;
    let moveZ = 0;
    let wantsJump = false;
    let wantsDive = false;
    let wantsGrab = false;

    if (
      actor.finished &&
      category === 'race' &&
      !actor.postGoalArrived &&
      actor.postGoalTargetX !== undefined &&
      actor.postGoalTargetZ !== undefined
    ) {
      // Auto-jog finished players into the safe area behind the goal arch so they never block runners
      const gx = actor.postGoalTargetX - actor.x;
      const gz = actor.postGoalTargetZ - actor.z;
      const gd = Math.hypot(gx, gz);
      if (gd > 0.4) {
        moveX = (gx / gd) * 0.72;
        moveZ = (gz / gd) * 0.72;
      } else {
        actor.postGoalArrived = true;
        moveX = 0;
        moveZ = 0;
      }
    } else if (actor.finished && category === 'race' && actor.postGoalArrived && !(isLocal && this.hostSettings.goalBehavior === 'free_roam')) {
      moveX = 0;
      moveZ = 0;
    } else if (isLocal) {
      const b = this.controls.bindings;
      let inX = 0;
      let inZ = 0;
      if (this.keys.has(b.forward) || this.keys.has('ArrowUp')) inZ -= 1;
      if (this.keys.has(b.backward) || this.keys.has('ArrowDown')) inZ += 1;
      if (this.keys.has(b.left) || this.keys.has('ArrowLeft')) inX -= 1;
      if (this.keys.has(b.right) || this.keys.has('ArrowRight')) inX += 1;

      if (Math.abs(this.touch.moveX) > 0.08 || Math.abs(this.touch.moveZ) > 0.08) {
        inX = this.touch.moveX;
        inZ = this.touch.moveZ;
      }
      // Camera-relative horizontal movement
      const sinY = Math.sin(this.camYaw);
      const cosY = Math.cos(this.camYaw);
      moveX = inX * cosY + inZ * sinY;
      moveZ = -inX * sinY + inZ * cosY;
      if (this.touch.jumpQueued) {
        actor.jumpBufferTimer = 0.13;
        this.touch.jumpQueued = false;
      }
      if (this.touch.diveQueued) {
        wantsDive = true;
        this.touch.diveQueued = false;
      }
      wantsGrab = this.keys.has(b.grab) || this.keys.has('ControlRight') || this.touch.grabbing;
    } else {
      // Autonomous CPU AI
      const ai = this.computeCpuInput(actor, dt);
      moveX = ai.moveX;
      moveZ = ai.moveZ;
      wantsJump = ai.jump;
      wantsDive = ai.dive;
      wantsGrab = ai.grab;
    }

    actor.grabbing = wantsGrab;
    if (isLocal) {
      if (this.fanHitCooldown > 0) this.fanHitCooldown -= dt;
      if (this.grabActionCooldown > 0) this.grabActionCooldown -= dt;
      if (this.jumpRopeBarCooldown > 0) this.jumpRopeBarCooldown -= dt;
      if (this.boostFxCooldown > 0) this.boostFxCooldown -= dt;
      if (this.bumperFxCooldown > 0) this.bumperFxCooldown -= dt;

      // #28 Chime quick start: move or jump within 1.0s of active round start
      if (
        !this.chimeInputRecorded &&
        this.elapsedMatch <= 1.0 &&
        (Math.hypot(moveX, moveZ) > 0.15 || wantsJump || actor.jumpBufferTimer > 0)
      ) {
        this.chimeInputRecorded = true;
        this.callbacks.onAchievementEvent?.({ type: 'chime_quick_start' });
      }

      // #22 Grab master: rising edge near another player or platform edge
      if (wantsGrab && !this.prevGrabbing && this.grabActionCooldown <= 0) {
        let validGrabTarget = false;
        this.actors.forEach((other) => {
          if (other.info.id === actor.info.id || other.eliminated) return;
          if (Math.hypot(other.x - actor.x, other.z - actor.z) < 2.2) {
            validGrabTarget = true;
          }
        });
        if (!validGrabTarget && !actor.grounded && actor.y > -2) {
          validGrabTarget = true; // ledge hang attempt while airborne
        }
        if (validGrabTarget) {
          this.grabActionCooldown = 0.6;
          this.callbacks.onAchievementEvent?.({ type: 'grab_action' });
        }
      }
      this.prevGrabbing = wantsGrab;

      // #13 Double Dutch survival timer
      if (this.currentMinigameId === 'jump_rope' && !actor.eliminated && !this.roundEndedFlag) {
        this.jumpRopeCleanTimer += dt;
        if (this.jumpRopeCleanTimer > this.roundStats.jumpRopeMaxCleanTime) {
          this.roundStats.jumpRopeMaxCleanTime = this.jumpRopeCleanTimer;
          this.callbacks.onAchievementEvent?.({
            type: 'double_dutch_sec',
            seconds: Math.floor(this.jumpRopeCleanTimer),
          });
        }
      }

      // #20 Tail tag escape artist check
      if (this.currentMinigameId === 'tail_tag') {
        if (!actor.hasTail) this.tailHeldSinceAtLeast30 = false;
      }
    }

    if (wantsJump) actor.jumpBufferTimer = 0.12;
    if (wantsDive && !actor.grounded && !actor.diving && actor.stunTimer <= 0) this.performDive(actor);

    const len = Math.hypot(moveX, moveZ);
    if (len > 1) {
      moveX /= len;
      moveZ /= len;
    }

    const cpuPers = actor.info.isCpu ? actor.info.cpuPersonality : undefined;
    const strategyBonus = cpuPers ? (this.cpuStrategies[cpuPers]?.speedBonus ?? 0) : 0;
    const personalityMult = cpuPers
      ? CPU_PERSONALITY_META[cpuPers].speedMult + strategyBonus
      : 1.0;
    const baseSpeed = actor.info.isCpu
      ? this.getCpuSpeedMultiplier() * 7.6 * personalityMult
      : 8.2;
    const speedLimit = actor.grabbing ? baseSpeed * 0.72 : baseSpeed;

    if (actor.stunTimer <= 0 && !actor.diving) {
      const targetVx = moveX * speedLimit;
      const targetVz = moveZ * speedLimit;
      const isSlip =
        Boolean(this.course.isSlipperyCourse) &&
        actor.grounded;
      const accel = !actor.grounded ? 6.5 : isSlip ? 2.1 : 14;
      actor.vx = THREE.MathUtils.damp(actor.vx, targetVx, accel, dt);
      actor.vz = THREE.MathUtils.damp(actor.vz, targetVz, accel, dt);
      if (len > 0.12) {
        const targetRot = Math.atan2(moveX, moveZ);
        let diff = targetRot - actor.rotY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        actor.rotY += diff * Math.min(1, dt * 12);
      }
    }

    // Wind fan zones push players laterally (elevation-aware)
    for (const h of this.course.hazards) {
      if (h.kind === 'fan_zone') {
        if (
          Math.abs(actor.z - h.z) < (h.halfD ?? 4) &&
          Math.abs(actor.x - h.x) < (h.halfW ?? 8) &&
          Math.abs(actor.y - (h.y - 1.5)) < 4.5
        ) {
          actor.vx += (h.windDirX ?? 1) * (h.windStrength ?? 10) * dt * 1.4;
          if (isLocal && this.fanHitCooldown <= 0) {
            this.roundStats.spinnerOrFanHits += 1;
            this.fanHitCooldown = 1.2;
          }
        }
      }
    }

    // Speed boost mats (risk/reward flow pads!)
    for (const pad of this.course.boostPads) {
      if (
        actor.x >= pad.minX &&
        actor.x <= pad.maxX &&
        actor.z >= pad.minZ &&
        actor.z <= pad.maxZ &&
        Math.abs(actor.y - pad.y) < 1.3
      ) {
        actor.vz = Math.min(actor.vz, pad.dirZ * pad.speed);
        if (isLocal && this.boostFxCooldown <= 0) {
          this.boostFxCooldown = 0.25;
          this.spawnBurst(actor.x, actor.y + 0.2, actor.z, 0x4ade80, 4);
        }
      }
    }

    // Coyote time & jump buffering
    if (actor.grounded) actor.coyoteTimer = 0.1;
    else actor.coyoteTimer = Math.max(0, actor.coyoteTimer - dt);
    actor.jumpBufferTimer = Math.max(0, actor.jumpBufferTimer - dt);

    if (actor.jumpBufferTimer > 0 && actor.coyoteTimer > 0 && actor.stunTimer <= 0) {
      actor.vy = 10.6;
      if (len > 0.2) {
        actor.vx *= 1.12;
        actor.vz *= 1.12;
      }
      actor.grounded = false;
      actor.coyoteTimer = 0;
      actor.jumpBufferTimer = 0;
      actor.squashY = 1.2;
      if (isLocal) {
        this.lastJumpTime = this.elapsedMatch;
        this.sound.playJump();
        this.spawnBurst(actor.x, actor.y + 0.1, actor.z, 0xf8fafc, 4);
      }
    }

    // Sub-stepped physics integration + solid obstacle resolution (zero tunneling!)
    const substeps = computePhysicsSubsteps(actor.vx, actor.vy, actor.vz, dt, 0.22, 5);
    const sdt = dt / substeps;
    let landedThisFrame = false;

    for (let stepIdx = 0; stepIdx < substeps; stepIdx++) {
      const prevY = actor.y;
      actor.vy -= 26.0 * sdt;
      actor.x += actor.vx * sdt;
      actor.y += actor.vy * sdt;
      actor.z += actor.vz * sdt;

      // Boundary walls on race/tail-tag/score arenas
      if (category === 'race' || category === 'battle' || category === 'score') {
        actor.x = THREE.MathUtils.clamp(actor.x, -this.course.boundsX + 0.55, this.course.boundsX - 0.55);
        actor.z = THREE.MathUtils.clamp(actor.z, this.course.boundsZMin + 0.55, this.course.boundsZMax - 0.55);
      }

      // Solid static AABBs (vault boxes, door wall segments, door headers, maze walls)
      for (const box of this.course.solidBoxes) {
        const res = resolveActorVsSolidBox(actor, box, 0.44, 1.65);
        if (res.hit && !isLocal && this.currentMinigameId === 'door_dash') {
          if (Math.abs(res.nz) > 0.5) {
            actor.aiTargetX = actor.x + actor.aiWallBounceDir * 3.8;
            actor.aiRepathTimer = Math.min(actor.aiRepathTimer, 0.25);
          } else if (Math.abs(res.nx) > 0.5) {
            actor.aiWallBounceDir = res.nx > 0 ? 1 : -1;
            actor.aiTargetZ = actor.z - 4.5;
            actor.aiRepathTimer = Math.min(actor.aiRepathTimer, 0.25);
          }
        }
      }

      // Solid cylinders (cones, spinner hubs, jump_rope hub, bouncy bumpers)
      for (const cyl of this.course.solidCylinders) {
        const res = resolveActorVsSolidCylinder(actor, cyl, 0.44, 1.65);
        if (res.hit && cyl.bounce && cyl.bounce > 0) {
          actor.vy = Math.max(actor.vy, 4.4);
          actor.grounded = false;
          actor.stunTimer = Math.max(actor.stunTimer, 0.18);
          if (isLocal && this.bumperFxCooldown <= 0) {
            this.bumperFxCooldown = 0.2;
            this.sound.playBump();
            this.spawnBurst(actor.x, actor.y + 0.8, actor.z, 0xf472b6, 8);
            this.camTrauma = Math.min(1, this.camTrauma + 0.35);
          }
        }
      }

      // Dynamic hazards: doors (horizontal axis='x' & vertical maze axis='z'), pushers, giant balls, spinners, jump bars
      for (const h of this.course.hazards) {
        if (h.kind === 'door' && !h.broken) {
          const isZAxis = h.axis === 'z';
          const halfSpan = h.halfW ?? 1.3;
          const halfH = h.halfH ?? 1.85;
          if (actor.y < h.y + halfH && actor.y > h.y - halfH - 0.5) {
            if (!isZAxis) {
              if (Math.abs(actor.z - h.z) < 0.82) {
                const dx = Math.abs(actor.x - h.x);
                if (dx < halfSpan - 0.1) {
                  if (h.isRealDoor) {
                    h.broken = true;
                    h.mesh.visible = false;
                    this.spawnBurst(h.x, h.y, h.z, 0xd4a46a, 14);
                    if (isLocal) {
                      this.sound.playDoorBreak();
                      this.camTrauma = Math.min(1, this.camTrauma + 0.35);
                    }
                    this.callbacks.onDoorBreak?.(h.doorIdx ?? -1);
                  } else {
                    actor.z = actor.z >= h.z ? h.z + 0.88 : h.z - 0.88;
                    actor.vz = actor.z >= h.z ? 6.2 : -6.2;
                    actor.vy = Math.max(actor.vy, 2.6);
                    actor.stunTimer = 0.28;
                    if (!isLocal) {
                      actor.aiKnownBadDoors.add(h.doorIdx ?? -1);
                      actor.aiWallBounceDir *= -1;
                      actor.aiRepathTimer = 0;
                    }
                    this.spawnBurst(actor.x, actor.y + 1, h.z, 0xf87171, 8);
                    if (isLocal) {
                      this.roundStats.fakeDoorHits += 1;
                      this.roundStats.fallsAndBigKnockbacks += 1;
                      this.sound.playBump();
                      this.camTrauma = Math.min(1, this.camTrauma + 0.45);
                    }
                  }
                } else if (dx < halfSpan + 0.55) {
                  actor.z = actor.z >= h.z ? h.z + 0.82 : h.z - 0.82;
                  actor.vz = 0;
                }
              }
            } else {
              // Vertical maze door (spans Z, blocks X)
              if (Math.abs(actor.x - h.x) < 0.82) {
                const dz = Math.abs(actor.z - h.z);
                if (dz < halfSpan - 0.1) {
                  if (h.isRealDoor) {
                    h.broken = true;
                    h.mesh.visible = false;
                    this.spawnBurst(h.x, h.y, h.z, 0xd4a46a, 14);
                    if (isLocal) {
                      this.sound.playDoorBreak();
                      this.camTrauma = Math.min(1, this.camTrauma + 0.35);
                    }
                    this.callbacks.onDoorBreak?.(h.doorIdx ?? -1);
                  } else {
                    actor.x = actor.x >= h.x ? h.x + 0.88 : h.x - 0.88;
                    actor.vx = actor.x >= h.x ? 6.2 : -6.2;
                    actor.vy = Math.max(actor.vy, 2.6);
                    actor.stunTimer = 0.28;
                    if (!isLocal) {
                      actor.aiKnownBadDoors.add(h.doorIdx ?? -1);
                      actor.aiWallBounceDir *= -1;
                      actor.aiRepathTimer = 0;
                    }
                    this.spawnBurst(h.x, actor.y + 1, actor.z, 0xf87171, 8);
                    if (isLocal) {
                      this.roundStats.fakeDoorHits += 1;
                      this.roundStats.fallsAndBigKnockbacks += 1;
                      this.sound.playBump();
                      this.camTrauma = Math.min(1, this.camTrauma + 0.45);
                    }
                  }
                } else if (dz < halfSpan + 0.55) {
                  actor.x = actor.x >= h.x ? h.x + 0.82 : h.x - 0.82;
                  actor.vx = 0;
                }
              }
            }
          }
        } else if (h.kind === 'pusher') {
          const hw = h.halfW ?? 2.1;
          const hh = h.halfH ?? 1.4;
          const hd = h.halfD ?? 0.75;
          const res = resolveActorVsSolidBox(
            actor,
            {
              minX: h.x - hw,
              maxX: h.x + hw,
              minY: h.y - hh,
              maxY: h.y + hh,
              minZ: h.z - hd,
              maxZ: h.z + hd,
            },
            0.44,
            1.65
          );
          if (res.hit) {
            actor.vx = res.nx !== 0 ? res.nx * 9.5 + (h.vx ?? 0) * 0.5 : actor.vx;
            actor.vz = res.nz !== 0 ? res.nz * 6.5 : actor.vz;
            actor.vy = Math.max(actor.vy, 2.8);
            actor.stunTimer = Math.max(actor.stunTimer, 0.26);
            if (isLocal && this.bumperFxCooldown <= 0) {
              this.bumperFxCooldown = 0.35;
              this.roundStats.spinnerOrFanHits += 1;
              this.roundStats.fallsAndBigKnockbacks += 1;
              this.sound.playBump();
              this.camTrauma = Math.min(1, this.camTrauma + 0.42);
            }
          }
        } else if (h.kind === 'giant_ball') {
          const dx = actor.x - h.x;
          const dy = actor.y + 0.9 - h.y;
          const dz = actor.z - h.z;
          const minDist = (h.radius ?? 2) + 0.46;
          const dist = Math.hypot(dx, dy, dz);
          if (dist < minDist) {
            const nx = dist > 0.01 ? dx / dist : 0;
            const nz = dist > 0.01 ? dz / dist : 1;
            actor.x = h.x + nx * (minDist + 0.05);
            actor.z = h.z + nz * (minDist + 0.05);
            actor.vx = nx * 9.5;
            actor.vz = Math.max(4, nz * 10);
            actor.vy = 6.2;
            actor.grounded = false;
            actor.stunTimer = 0.38;
            if (isLocal) {
              this.roundStats.giantBallHits += 1;
              this.roundStats.fallsAndBigKnockbacks += 1;
              this.sound.playBump();
              this.camTrauma = Math.min(1, this.camTrauma + 0.55);
            }
          }
        } else if (h.kind === 'spinner' || h.kind === 'jump_bar') {
          const ang = h.angle ?? 0;
          const cosA = Math.cos(-ang);
          const sinA = Math.sin(-ang);
          const rx = actor.x - h.x;
          const rz = actor.z - h.z;
          const localX = rx * cosA - rz * sinA;
          const localZ = rx * sinA + rz * cosA;
          const dy = Math.abs(actor.y + 0.65 - h.y);
          if (Math.abs(localX) < (h.halfW ?? 7) && Math.abs(localZ) < 0.58 && dy < (h.halfH ?? 0.55) + 0.55) {
            if (actor.y > h.y + (h.halfH ?? 0.45)) {
              if (isLocal && h.kind === 'jump_bar' && this.jumpRopeBarCooldown <= 0) {
                this.jumpRopeBarCooldown = 0.55;
                this.roundStats.jumpRopeBarClears += 1;
                if (this.elapsedMatch - this.lastJumpTime <= 0.35) {
                  this.roundStats.jumpRopeCloseJumps += 1;
                  this.callbacks.onAchievementEvent?.({
                    type: 'clutch_jump',
                    count: this.roundStats.jumpRopeCloseJumps,
                  });
                }
              }
              continue;
            }
            const pushDir = (h.angularSpeed ?? 1) >= 0 ? -1 : 1;
            const worldPushX = -Math.sin(ang) * pushDir * 10.5;
            const worldPushZ = Math.cos(ang) * pushDir * 10.5;
            actor.vx = worldPushX;
            actor.vz = worldPushZ;
            actor.vy = 5.4;
            actor.grounded = false;
            actor.stunTimer = 0.32;
            if (isLocal) {
              this.roundStats.spinnerOrFanHits += 1;
              this.roundStats.fallsAndBigKnockbacks += 1;
              this.jumpRopeCleanTimer = 0;
              this.roundStats.jumpRopeBarClears = 0;
              this.sound.playBump();
              this.camTrauma = Math.min(1, this.camTrauma + 0.45);
            }
          }
        } else if (h.kind === 'dodge_ball') {
          const dx = actor.x - h.x;
          const dy = actor.y + 0.85 - h.y;
          const dz = actor.z - h.z;
          const minDist = (h.radius ?? 1.15) + 0.44;
          const dist = Math.hypot(dx, dy, dz);
          if (dist < minDist) {
            const nx = dist > 0.01 ? dx / dist : 1;
            const nz = dist > 0.01 ? dz / dist : 0;
            actor.vx = nx * 12.5 + (h.vx ?? 0) * 0.45;
            actor.vz = nz * 12.5 + (h.vz ?? 0) * 0.45;
            actor.vy = 5.8;
            actor.grounded = false;
            actor.stunTimer = 0.34;
            if (isLocal) {
              this.roundStats.fallsAndBigKnockbacks += 1;
              this.sound.playBump();
              this.camTrauma = Math.min(1, this.camTrauma + 0.5);
            }
          }
        } else if (h.kind === 'hula_ring') {
          const dz = Math.abs(actor.z - h.z);
          if (dz < 0.52) {
            const radial = Math.hypot(actor.x - h.x, actor.y + 0.9 - h.y);
            const r = h.radius ?? 2.6;
            if (Math.abs(radial - r) < 0.42 && Math.sin(h.angle ?? 0) > 0.35) {
              actor.vz = actor.z >= h.z ? 6.5 : -6.5;
              actor.vy = Math.max(actor.vy, 3.0);
              actor.stunTimer = 0.24;
              if (isLocal) {
                this.sound.playBump();
                this.camTrauma = Math.min(1, this.camTrauma + 0.32);
              }
            }
          }
        }
      }

      // Swept ground resolution (prevents falling through thin hex tiles or vault tops!)
      const ground = this.course.groundHeightAt(actor.x, actor.z, Math.max(prevY, actor.y));
      if (
        ground.platform &&
        actor.vy <= 0 &&
        prevY >= ground.y - 0.55 &&
        actor.y <= ground.y + 0.12 &&
        actor.y >= ground.y - 1.35
      ) {
        if (!actor.grounded && actor.vy < -5) {
          actor.squashY = 0.78;
        }
        actor.y = ground.y;
        actor.vy = 0;
        actor.grounded = true;
        landedThisFrame = true;

        if (ground.platform.isVanishing && ground.platform.vanishState === 'solid') {
          ground.platform.vanishState = 'shaking';
          ground.platform.vanishTimer = 0;
        }

        // #16 Light step: track continuous panel stay duration on vanishing floor
        if (isLocal && this.currentMinigameId === 'vanishing_floor' && ground.platform.isVanishing) {
          const panelKey =
            ground.platform.hexX !== undefined
              ? `h:${ground.platform.hexX.toFixed(1)},${(ground.platform.hexZ ?? 0).toFixed(1)}`
              : `${ground.platform.minX.toFixed(1)},${ground.platform.minZ.toFixed(1)}`;
          if (panelKey === this.lastPanelKey) {
            this.panelStayTime += sdt;
          } else {
            this.lastPanelKey = panelKey;
            this.panelStayTime = 0;
          }
          if (this.panelStayTime >= 2.0) {
            this.vanishingCleanTimer = 0;
          } else {
            this.vanishingCleanTimer += sdt;
            if (this.vanishingCleanTimer > this.roundStats.vanishingLightStepBest) {
              this.roundStats.vanishingLightStepBest = this.vanishingCleanTimer;
              this.callbacks.onAchievementEvent?.({
                type: 'light_step_sec',
                seconds: Math.floor(this.vanishingCleanTimer),
              });
            }
          }
        }
      }

      // Strict goal gate check (triggers even mid-jump/dive through the arch, never in front!)
      if (!actor.finished && category === 'race') {
        const passedGate = this.course.goalGate
          ? isInsideGoalGate(actor.x, actor.y, actor.z, this.course.goalGate)
          : false;
        if (passedGate && this.course.goalGate) {
          actor.finished = true;
          actor.finishTime = this.elapsedMatch;
          actor.emote = 'cheer';
          actor.emoteTimer = 3.0;
          // Assign a fanned-out safe zone coordinate behind the goal gate so runners are never blocked
          const slot = this.finishedOrderCounter++;
          const g = this.course.goalGate;
          const span = Math.max(2.0, g.halfW - 1.1);
          const col = slot % 7;
          const row = Math.floor(slot / 7);
          const t = ((col + 0.5) / 7) * 2 - 1;
          actor.postGoalTargetX = g.centerX + t * span;
          actor.postGoalTargetZ = Math.max(this.course.boundsZMin + 1.0, g.lineZ - 4.2 - (row % 3) * 1.9);
          actor.postGoalArrived = false;
          this.spawnBurst(actor.x, actor.y + 1.4, actor.z, 0xfacc15, 18);
          if (isLocal) this.sound.playGoal();
        }
      }
    }

    if (!landedThisFrame) {
      actor.grounded = false;
    }

    // Update race checkpoints
    for (const cp of this.course.checkpoints) {
      if (actor.z < cp.z && cp.z < actor.checkpointZ) {
        actor.checkpointX = cp.x;
        actor.checkpointY = cp.y;
        actor.checkpointZ = cp.z;
      }
    }

    // Check fall out
    if (actor.y < this.course.fallLimitY) {
      if (isLocal) {
        this.roundStats.fallsAndBigKnockbacks += 1;
        this.sound.playFall();
      }
      if (category === 'survival') {
        actor.eliminated = true;
        actor.vx = 0;
        actor.vy = 0;
        actor.vz = 0;
      } else {
        if (this.hostSettings.fallBehavior === 'start') {
          const sp = this.course.spawnPoints[0];
          actor.x = sp.x;
          actor.y = sp.y + 1.2;
          actor.z = sp.z;
        } else {
          actor.x = actor.checkpointX;
          actor.y = actor.checkpointY + 1.2;
          actor.z = actor.checkpointZ;
        }
        actor.vx = 0;
        actor.vy = 0;
        actor.vz = 0;
      }
    }
  }

  private getCpuSpeedMultiplier(): number {
    return getDifficultyProfile(this.hostSettings.cpuDifficulty).speedMult;
  }

  private computeCpuInput(actor: ActorRuntime, dt: number): {
    moveX: number;
    moveZ: number;
    jump: boolean;
    dive: boolean;
    grab: boolean;
  } {
    actor.aiRepathTimer -= dt;
    actor.aiJumpCooldown = Math.max(0, actor.aiJumpCooldown - dt);
    if (!this.course) return { moveX: 0, moveZ: 0, jump: false, dive: false, grab: false };

    let jump = false;
    let dive = false;
    let grab = false;

    const diffProfile = getDifficultyProfile(this.hostSettings.cpuDifficulty);
    const personality = actor.info.cpuPersonality ?? 'clumsy';
    const meta = CPU_PERSONALITY_META[personality];
    const hint = this.cpuStrategies[personality];
    const intelligence = THREE.MathUtils.clamp(
      meta.intelligence + diffProfile.intelligenceBonus + (hint?.intelligenceDelta ?? 0),
      0.1,
      1.0
    );
    const aggression = THREE.MathUtils.clamp(
      meta.aggression + diffProfile.aggressionBonus + (hint?.aggressionDelta ?? 0),
      0.05,
      1.0
    );
    const jumpBias = THREE.MathUtils.clamp(meta.jumpBias * diffProfile.jumpAccuracy + (hint?.jumpBiasDelta ?? 0), 0.1, 1.0);
    const detectDist = meta.hazardDetectDist + (intelligence - 0.5) * 1.1;

    if (
      this.currentMinigameId === 'giant_ball' ||
      this.currentMinigameId === 'spinner_corridor' ||
      this.currentMinigameId === 'door_dash' ||
      this.currentMinigameId === 'seesaw_court' ||
      this.currentMinigameId === 'blackboard_sprint' ||
      this.currentMinigameId === 'slippery_hallway' ||
      this.currentMinigameId === 'hula_relay' ||
      this.currentMinigameId === 'summit_flag'
    ) {
      if (actor.finished) return { moveX: 0, moveZ: 0, jump: false, dive: false, grab: false };
      if (actor.aiRepathTimer <= 0) {
        actor.aiRepathTimer =
          personality === 'rascal' || hint?.tactic === 'rush'
            ? 0.42 + Math.random() * 0.3
            : 0.65 + (1 - intelligence) * 0.45 + Math.random() * 0.25;

        // Follower trails behind the closest runner slightly ahead!
        const leader =
          personality === 'follower' || hint?.tactic === 'follow'
            ? [...this.actors.values()]
                .filter((o) => o.info.id !== actor.info.id && !o.eliminated && o.z < actor.z - 1.5 && o.z > actor.z - 16)
                .sort((a, b) => a.z - b.z)[0]
            : undefined;

        if (leader) {
          actor.aiTargetX = leader.x + (Math.random() - 0.5) * 1.4;
          actor.aiTargetZ = leader.z - 1.5;
        } else if (this.currentMinigameId === 'door_dash') {
          const allAhead = this.course.hazards
            .filter((h) => h.kind === 'door' && h.z < actor.z + 0.8 && !actor.aiKnownBadDoors.has(h.doorIdx ?? -1))
            .sort((a, b) => Math.hypot(a.x - actor.x, a.z - actor.z) - Math.hypot(b.x - actor.x, b.z - actor.z));

          // Smart (honor) CPUs prefer already-broken real doors; others pick from nearest options
          const brokenAhead = allAhead.filter((h) => h.broken);
          const candidates =
            intelligence > 0.72 && brokenAhead.length > 0
              ? brokenAhead
              : allAhead.slice(0, personality === 'rascal' ? 2 : 4);
          const target = candidates[Math.floor(Math.random() * Math.max(1, candidates.length))];
          if (target) {
            actor.aiTargetX = target.x + (target.axis === 'z' ? -actor.aiWallBounceDir * 1.8 : 0);
            actor.aiTargetZ = target.z - (target.axis === 'z' ? 0.4 : 3.2);
          } else {
            actor.aiTargetX = (Math.random() - 0.5) * (this.course.boundsX * 1.4);
            actor.aiTargetZ = this.course.finishZ;
          }
        } else {
          const spread = personality === 'trickster' || personality === 'clumsy' || hint?.tactic === 'flank'
            ? this.course.boundsX * 1.35
            : this.course.boundsX * 0.9;
          actor.aiTargetX = (Math.random() - 0.5) * spread;
          actor.aiTargetZ = this.course.finishZ;
        }
      }
      // Personality-driven jump / mid-air dive habits
      for (const h of this.course.hazards) {
        if ((h.kind === 'spinner' || h.kind === 'giant_ball') && Math.hypot(h.x - actor.x, h.z - actor.z) < detectDist && actor.aiJumpCooldown <= 0) {
          jump = Math.random() < 0.65 + intelligence * 0.35;
          actor.aiJumpCooldown = personality === 'honor' ? 0.68 : 0.92;
        }
      }
      if (actor.aiJumpCooldown <= 0 && Math.random() < jumpBias * 0.085) {
        jump = true;
        actor.aiJumpCooldown = 1.05;
      }
      if (!actor.grounded && !actor.diving && actor.vy < 1.2 && Math.random() < jumpBias * 0.068) {
        dive = true;
      }
      if (aggression > 0.65) {
        const rival = [...this.actors.values()].find(
          (o) => o.info.id !== actor.info.id && !o.eliminated && !o.finished && Math.hypot(o.x - actor.x, o.z - actor.z) < 2.1
        );
        if (rival && Math.random() < aggression * 0.32) grab = true;
      }
    } else if (this.currentMinigameId === 'jump_rope') {
      if (actor.aiRepathTimer <= 0) {
        actor.aiRepathTimer = personality === 'clumsy' ? 1.8 : 1.25;
        const a = Math.random() * Math.PI * 2;
        const rad = personality === 'honor' ? 6.0 : personality === 'trickster' ? 8.2 : 7.2;
        actor.aiTargetX = Math.cos(a) * rad;
        actor.aiTargetZ = Math.sin(a) * rad;
      }
      const low = this.course.hazards[0];
      if (low && low.kind === 'jump_bar') {
        const ang = low.angle ?? 0;
        const cosA = Math.cos(-ang);
        const sinA = Math.sin(-ang);
        const localZ = actor.x * sinA + actor.z * cosA;
        const jumpWindow = 1.85 + intelligence * 0.85;
        if (Math.abs(localZ) < jumpWindow && actor.aiJumpCooldown <= 0) {
          jump = true;
          actor.aiJumpCooldown = personality === 'athlete' ? 0.5 : 0.64;
        }
      }
    } else if (
      this.currentMinigameId === 'vanishing_floor' ||
      this.currentMinigameId === 'wobbly_desks' ||
      this.currentMinigameId === 'balloon_pop'
    ) {
      if (actor.aiRepathTimer <= 0) {
        actor.aiRepathTimer = 0.28 + (1 - intelligence) * 0.28;
        const safe = this.course.platforms.filter(
          (p) => p.isVanishing && p.vanishState === 'solid' && Math.abs(p.y - actor.y) < 1.5
        );
        if (safe.length > 0) {
          safe.sort((a, b) => {
            const da = Math.hypot((a.minX + a.maxX) / 2 - actor.x, (a.minZ + a.maxZ) / 2 - actor.z);
            const db = Math.hypot((b.minX + b.maxX) / 2 - actor.x, (b.minZ + b.maxZ) / 2 - actor.z);
            return da - db;
          });
          const pickRange = intelligence > 0.78 ? 2 : intelligence < 0.45 ? 5 : 3;
          const pick = safe[Math.floor(Math.random() * Math.min(pickRange, safe.length))];
          actor.aiTargetX = (pick.minX + pick.maxX) / 2;
          actor.aiTargetZ = (pick.minZ + pick.maxZ) / 2;
        }
      }
      const leapDist = personality === 'athlete' ? 2.5 : 3.5;
      if (Math.hypot(actor.aiTargetX - actor.x, actor.aiTargetZ - actor.z) > leapDist && actor.aiJumpCooldown <= 0) {
        jump = true;
        actor.aiJumpCooldown = personality === 'athlete' ? 0.6 : 0.82;
      }
    } else if (this.currentMinigameId === 'color_floor' || this.currentMinigameId === 'memory_catch') {
      if (actor.aiRepathTimer <= 0) {
        actor.aiRepathTimer = (0.22 + (1 - intelligence) * 0.36) * diffProfile.reactionScale;
        const safe =
          this.currentMinigameId === 'memory_catch'
            ? this.course.platforms.filter((p) => p.isMemoryTile && p.memoryItemIdx === this.memoryItemIdx)
            : this.course.platforms.filter((p) => p.isColorTile && p.colorIdx === this.safeColorIdx);
        if (safe.length > 0) {
          safe.sort((a, b) => {
            const da = Math.hypot((a.minX + a.maxX) / 2 - actor.x, (a.minZ + a.maxZ) / 2 - actor.z);
            const db = Math.hypot((b.minX + b.maxX) / 2 - actor.x, (b.minZ + b.maxZ) / 2 - actor.z);
            return da - db;
          });
          const pickIdx = intelligence < 0.48 && safe.length > 2 ? Math.floor(Math.random() * 2) : 0;
          const p = safe[pickIdx];
          actor.aiTargetX = (p.minX + p.maxX) / 2;
          actor.aiTargetZ = (p.minZ + p.maxZ) / 2;
        }
      }
      if (jumpBias > 0.62 && Math.hypot(actor.aiTargetX - actor.x, actor.aiTargetZ - actor.z) > 4.2 && actor.aiJumpCooldown <= 0) {
        jump = true;
        actor.aiJumpCooldown = 0.95;
      }
    } else if (this.currentMinigameId === 'dodgeball_cannon') {
      if (actor.aiRepathTimer <= 0) {
        actor.aiRepathTimer = 0.45 + (1 - intelligence) * 0.4;
        const ang = Math.random() * Math.PI * 2;
        actor.aiTargetX = Math.cos(ang) * 7.5;
        actor.aiTargetZ = Math.sin(ang) * 7.5;
      }
      for (const h of this.course.hazards) {
        if (h.kind === 'dodge_ball' && Math.hypot(h.x - actor.x, h.z - actor.z) < 4.5 + intelligence * 1.6 && actor.aiJumpCooldown <= 0) {
          jump = true;
          actor.aiJumpCooldown = 0.72;
        }
      }
    } else if (this.currentMinigameId === 'musical_chairs' && this.course.chairs) {
      if (this.musicActive) {
        const ang = this.elapsedVisual * 0.85 + (actor.info.joinOrder * 0.65);
        actor.aiTargetX = Math.cos(ang) * 8.5;
        actor.aiTargetZ = Math.sin(ang) * 8.5;
      } else if (actor.seatedChairIdx === null) {
        const open = this.course.chairs
          .filter((c) => c.active && c.occupiedBy === null)
          .sort((a, b) => Math.hypot(a.x - actor.x, a.z - actor.z) - Math.hypot(b.x - actor.x, b.z - actor.z));
        if (open.length > 0) {
          actor.aiTargetX = open[0].x;
          actor.aiTargetZ = open[0].z;
        }
      }
    } else if (this.currentMinigameId === 'area_tug') {
      actor.aiTargetX = Math.sin(this.elapsedVisual + actor.info.joinOrder) * 2.5;
      actor.aiTargetZ = Math.cos(this.elapsedVisual + actor.info.joinOrder) * 2.5;
      if (Math.hypot(actor.x, actor.z) < 6 && aggression > 0.55) grab = true;
    } else if (this.currentMinigameId === 'hoop_jump' && this.course.hoops) {
      const nearest = [...this.course.hoops].sort(
        (a, b) => Math.hypot(a.x - actor.x, a.z - actor.z) - Math.hypot(b.x - actor.x, b.z - actor.z)
      )[0];
      if (nearest) {
        actor.aiTargetX = nearest.x;
        actor.aiTargetZ = nearest.z;
        if (Math.hypot(nearest.x - actor.x, nearest.z - actor.z) < 3.2 && actor.aiJumpCooldown <= 0) {
          jump = true;
          actor.aiJumpCooldown = 0.7;
        }
      }
    } else if (this.currentMinigameId === 'tamaire_dash' && this.course.tamaireBalls && this.course.basketPos) {
      if (actor.carryingBall) {
        actor.aiTargetX = this.course.basketPos.x;
        actor.aiTargetZ = this.course.basketPos.z;
      } else {
        const balls = this.course.tamaireBalls
          .filter((b) => b.active)
          .sort((a, b) => Math.hypot(a.x - actor.x, a.z - actor.z) - Math.hypot(b.x - actor.x, b.z - actor.z));
        if (balls.length > 0) {
          actor.aiTargetX = balls[0].x;
          actor.aiTargetZ = balls[0].z;
        }
      }
    } else if (this.currentMinigameId === 'tail_tag') {
      const bound = Math.max(12, this.course.boundsX - 1.6);
      const others = [...this.actors.values()].filter((o) => o.info.id !== actor.info.id && !o.eliminated);
      if (actor.hasTail) {
        const pursuer = others.sort((a, b) => Math.hypot(a.x - actor.x, a.z - actor.z) - Math.hypot(b.x - actor.x, b.z - actor.z))[0];
        if (pursuer) {
          const fleeAngle =
            personality === 'trickster' || hint?.tactic === 'flank'
              ? 0.6
              : personality === 'clumsy'
                ? -0.45
                : intelligence > 0.78
                  ? 0.35
                  : 0;
          const fx = actor.x - pursuer.x;
          const fz = actor.z - pursuer.z;
          const rx = fx * Math.cos(fleeAngle) - fz * Math.sin(fleeAngle);
          const rz = fx * Math.sin(fleeAngle) + fz * Math.cos(fleeAngle);
          actor.aiTargetX = THREE.MathUtils.clamp(actor.x + rx * 2, -bound, bound);
          actor.aiTargetZ = THREE.MathUtils.clamp(actor.z + rz * 2, -bound, bound);
        }
        if (actor.aiJumpCooldown <= 0 && Math.random() < jumpBias * 0.06) {
          jump = true;
          actor.aiJumpCooldown = 1.15;
        }
      } else {
        const targets = others.filter((o) => o.hasTail);
        const prey = targets.sort((a, b) => Math.hypot(a.x - actor.x, a.z - actor.z) - Math.hypot(b.x - actor.x, b.z - actor.z))[0];
        if (prey) {
          // Higher-intelligence CPUs slightly lead the target
          const lead = intelligence * 0.28;
          actor.aiTargetX = THREE.MathUtils.clamp(prey.x + prey.vx * lead, -bound, bound);
          actor.aiTargetZ = THREE.MathUtils.clamp(prey.z + prey.vz * lead, -bound, bound);
          const d = Math.hypot(prey.x - actor.x, prey.z - actor.z);
          const grabDist = 2.0 + aggression * 0.7;
          if (d < grabDist) grab = true;
          if (d > 2.2 && d < (3.4 + aggression * 1.1) && actor.aiJumpCooldown <= 0) {
            if (!actor.grounded) dive = true;
            else jump = true;
            actor.aiJumpCooldown = 1.75 - aggression * 0.55;
          }
        }
      }
    }

    const dx = actor.aiTargetX - actor.x;
    const dz = actor.aiTargetZ - actor.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.35) return { moveX: 0, moveZ: 0, jump, dive, grab };
    return { moveX: dx / d, moveZ: dz / d, jump, dive, grab };
  }

  private stepActorInteractions(): void {
    const list = [...this.actors.values()].filter((a) => !a.eliminated);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        // Finished players become ghosts to still-running players so they never block the goal line
        if (a.finished || b.finished) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dy = Math.abs(b.y - a.y);
        const dist = Math.hypot(dx, dz);
        if (dist < 0.96 && dy < 1.3 && dist > 0.001) {
          const push = (0.96 - dist) * 0.5;
          const nx = dx / dist;
          const nz = dz / dist;
          a.x -= nx * push;
          a.z -= nz * push;
          b.x += nx * push;
          b.z += nz * push;
        }
        // Tail tag steal via Ctrl grab (or very close dive)
        if (this.currentMinigameId === 'tail_tag' && dist < 1.85 && dy < 1.5) {
          if (a.grabbing && !a.hasTail && b.hasTail && b.tailCooldown <= 0) {
            this.performTailSteal(a, b);
          } else if (b.grabbing && !b.hasTail && a.hasTail && a.tailCooldown <= 0) {
            this.performTailSteal(b, a);
          }
        }
      }
    }
  }

  private performTailSteal(thief: ActorRuntime, victim: ActorRuntime): void {
    victim.hasTail = false;
    thief.hasTail = true;
    victim.tailCooldown = 1.6;
    this.spawnBurst(thief.x, thief.y + 1.2, thief.z, 0xf97316, 14);
    if (thief.info.id === this.localPlayerId) {
      this.roundStats.tailSteals += 1;
      if (this.timeRemaining >= 30) {
        this.tailHeldSinceAtLeast30 = true;
      }
      this.callbacks.onAchievementEvent?.({
        type: 'tail_steal_round',
        count: this.roundStats.tailSteals,
      });
    }
    if (victim.info.id === this.localPlayerId) {
      this.tailHeldSinceAtLeast30 = false;
    }
    if (thief.info.id === this.localPlayerId || victim.info.id === this.localPlayerId) {
      this.sound.playTailSteal();
      this.camTrauma = Math.min(1, this.camTrauma + 0.35);
    }
    this.callbacks.onTailSteal?.(thief.info.id, victim.info.id);
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: number, count: number): void {
    const actualCount = this.perf.reduceParticles ? Math.ceil(count * 0.4) : count;
    _color.setHex(colorHex);
    for (let i = 0; i < actualCount; i++) {
      const slot = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.maxParticles;
      slot.active = true;
      slot.life = 0;
      slot.maxLife = 0.4 + Math.random() * 0.35;
      slot.x = x;
      slot.y = y;
      slot.z = z;
      slot.vx = (Math.random() - 0.5) * 7.5;
      slot.vy = 2.5 + Math.random() * 5.0;
      slot.vz = (Math.random() - 0.5) * 7.5;
      slot.scale = 0.7 + Math.random() * 0.7;
      this.particleMesh.setColorAt(this.particleCursor, _color);
    }
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
  }

  private stepParticles(dt: number): void {
    let dirty = false;
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -100, 0);
        _dummy.scale.setScalar(0);
      } else {
        p.vy -= 14 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const fade = 1 - p.life / p.maxLife;
        _dummy.position.set(p.x, p.y, p.z);
        _dummy.rotation.set(p.life * 6, p.life * 4, 0);
        _dummy.scale.setScalar(p.scale * fade);
      }
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (dirty) this.particleMesh.instanceMatrix.needsUpdate = true;
  }

  private updateGameplayCamera(dt: number): void {
    let target = this.actors.get(this.localPlayerId);
    if (!target || target.eliminated || (target.finished && this.hostSettings.goalBehavior === 'spectate')) {
      const alive = [...this.actors.values()].filter((a) => !a.eliminated);
      if (alive.length > 0) {
        target = alive[this.spectateIdx % alive.length];
      }
    }
    if (!target) return;

    const sinY = Math.sin(this.camYaw);
    const cosY = Math.cos(this.camYaw);
    const cosP = Math.cos(this.camPitch);
    const sinP = Math.sin(this.camPitch);

    const desiredX = target.x + sinY * cosP * this.camDist;
    const desiredY = target.y + 2.2 + sinP * this.camDist;
    const desiredZ = target.z + cosY * cosP * this.camDist;

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, desiredX, 8, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, desiredY, 8, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, desiredZ, 8, dt);

    // Trauma camera shake
    this.camTrauma = Math.max(0, this.camTrauma - dt * 2.2);
    const shake = this.camTrauma * this.camTrauma * 0.45;
    const sx = (Math.random() - 0.5) * shake;
    const sy = (Math.random() - 0.5) * shake;

    this.camera.lookAt(target.x + sx, target.y + 1.55 + sy, target.z - 1.2);
  }

  private updatePreviewCamera(): void {
    const wps = this.course?.previewWaypoints;
    if (!wps || wps.length === 0) return;
    const me = this.actors.get(this.localPlayerId);
    const endPos: [number, number, number] = me
      ? [me.x, me.y + 6.5, me.z + this.camDist]
      : [0, 6.5, 14];
    const endLook: [number, number, number] = me
      ? [me.x, me.y + 1.4, me.z - 6]
      : [0, 1.4, -6];

    const nodes = [
      ...wps,
      { pos: endPos, lookAt: endLook },
    ];
    const totalSegs = nodes.length - 1;
    const progress = THREE.MathUtils.clamp(
      1 - this.previewTimer / Math.max(0.01, this.previewDuration),
      0,
      1
    );
    const scaled = progress * totalSegs;
    const idx = Math.min(totalSegs - 1, Math.floor(scaled));
    const localT = scaled - idx;
    // Smooth cubic ease-in-out per segment
    const eased = localT < 0.5 ? 2 * localT * localT : 1 - Math.pow(-2 * localT + 2, 2) / 2;
    const a = nodes[idx];
    const b = nodes[idx + 1];

    const cx = THREE.MathUtils.lerp(a.pos[0], b.pos[0], eased);
    const cy = THREE.MathUtils.lerp(a.pos[1], b.pos[1], eased);
    const cz = THREE.MathUtils.lerp(a.pos[2], b.pos[2], eased);
    const lx = THREE.MathUtils.lerp(a.lookAt[0], b.lookAt[0], eased);
    const ly = THREE.MathUtils.lerp(a.lookAt[1], b.lookAt[1], eased);
    const lz = THREE.MathUtils.lerp(a.lookAt[2], b.lookAt[2], eased);
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(lx, ly, lz);
  }

  private emitHud(): void {
    const def = MINIGAMES.find((m) => m.id === this.currentMinigameId) ?? MINIGAMES[0];
    const all = [...this.actors.values()];
    const aliveCount = all.filter((a) => !a.eliminated).length;
    const finishedCount = all.filter((a) => a.finished).length;
    const me = this.actors.get(this.localPlayerId);

    const w = this.container.clientWidth || 1280;
    const h = this.container.clientHeight || 720;

    // Ensure camera matrix reflects latest follow position before projecting nameplates
    this.camera.updateMatrixWorld(true);

    const namePlates = all
      .filter((a) => !a.eliminated)
      .map((a) => {
        _projVec.set(a.x, a.y + 2.35, a.z).project(this.camera);
        const visible = _projVec.z >= -1 && _projVec.z <= 1;
        const emoteDef = a.emote ? EMOTE_CATALOG.find((e) => e.id === a.emote) : null;
        return {
          id: a.info.id,
          name: a.info.name,
          color: a.info.appearance.color,
          sx: (_projVec.x * 0.5 + 0.5) * w,
          sy: (-_projVec.y * 0.5 + 0.5) * h,
          visible,
          isSelf: a.info.id === this.localPlayerId,
          hasTail: a.hasTail,
          emoteText: emoteDef ? emoteDef.bubble : null,
        };
      });

    const isSpectating = !!me && (me.eliminated || (me.finished && this.hostSettings.goalBehavior === 'spectate'));
    const aliveList = all.filter((a) => !a.eliminated);
    const specTarget = isSpectating && aliveList.length > 0 ? aliveList[this.spectateIdx % aliveList.length] : undefined;

    const safeSwatch = COLOR_FLOOR_PALETTE[this.safeColorIdx];
    const memItem = MEMORY_CATCH_ITEMS[this.memoryItemIdx];

    this.callbacks.onHudUpdate({
      timeRemaining: this.timeRemaining,
      aliveCount,
      finishedCount,
      totalCount: all.length,
      myRank: 1,
      myFinished: me?.finished ?? false,
      myEliminated: me?.eliminated ?? false,
      myHasTail: me?.hasTail ?? false,
      myTailTime: me?.tailTime ?? 0,
      myMiniScore: me?.miniScore ?? 0,
      carryingBall: me?.carryingBall ?? false,
      musicActive: this.currentMinigameId === 'musical_chairs' ? this.musicActive : undefined,
      chairsLeft: this.currentMinigameId === 'musical_chairs' ? this.chairsLeft : undefined,
      promptLabel: this.currentMinigameId === 'memory_catch' ? memItem.label : undefined,
      promptMark: this.currentMinigameId === 'memory_catch' ? memItem.mark : undefined,
      safeColorLabel: this.currentMinigameId === 'color_floor' ? safeSwatch.label : undefined,
      safeColorHex: this.currentMinigameId === 'color_floor' ? safeSwatch.hex : undefined,
      safeColorMark: this.currentMinigameId === 'color_floor' ? safeSwatch.mark : undefined,
      safeColorCountdown: this.currentMinigameId === 'color_floor' ? Math.max(0, this.colorPhaseTimer) : undefined,
      roundNumber: this.roundNumber,
      totalRounds: this.totalRounds,
      minigameId: this.currentMinigameId,
      minigameName: def.name,
      showNames: this.showNames,
      isGrabbing: me?.grabbing ?? false,
      isSpectating,
      spectateTargetName: specTarget?.info.name,
      bannerText: this.bannerText,
      countdownLabel: this.countdownLabel,
      roundPlayers: all.map((a) => ({
        id: a.info.id,
        name: a.info.name,
        color: a.info.appearance.color,
        finished: a.finished,
        eliminated: a.eliminated,
        hasTail: a.hasTail,
        tailTime: a.tailTime,
        score: a.info.score,
        isCpu: a.info.isCpu,
        x: a.x,
        y: a.y,
        z: a.z,
      })),
      namePlates,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    document.removeEventListener('visibilitychange', this.handleWindowBlur);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.clearModeGroups();
    this.clearActors();
    this.shadowTexture.dispose();
    this.renderer.dispose();
  }
}
