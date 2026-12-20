import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RotateCw } from 'lucide-react';
import { AppearanceConfig, EmoteId } from '../types/game';
import { animateStudentRig, buildStudentCharacter, StudentRig } from '../game/character';
import { createContactShadowTexture } from '../game/textures';

interface CharacterPreviewProps {
  appearance: AppearanceConfig;
  nickname: string;
}

type PreviewPose = 'idle' | 'wave' | 'cheer' | 'salute';

const POSE_OPTIONS: Array<{ id: PreviewPose; label: string; emote: EmoteId | null }> = [
  { id: 'idle', label: '立ち', emote: null },
  { id: 'wave', label: '手振り', emote: 'wave' },
  { id: 'cheer', label: '応援', emote: 'cheer' },
  { id: 'salute', label: '敬礼', emote: 'salute' },
];

export function CharacterPreview({ appearance, nickname }: CharacterPreviewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [pose, setPose] = useState<PreviewPose>('idle');
  const [autoSpin, setAutoSpin] = useState(true);

  const poseRef = useRef<PreviewPose>(pose);
  const autoSpinRef = useRef<boolean>(autoSpin);
  const yawRef = useRef<number>(0.28);
  const draggingRef = useRef<boolean>(false);
  const lastXRef = useRef<number>(0);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const rigRef = useRef<StudentRig | null>(null);
  const shadowTexRef = useRef<THREE.CanvasTexture | null>(null);
  const ringMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const renderOnceRef = useRef<(() => void) | null>(null);

  poseRef.current = pose;
  autoSpinRef.current = autoSpin;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = Math.max(160, container.clientWidth || 260);
    const height = Math.max(180, container.clientHeight || 280);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'default',
    });

    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /swiftshader|llvmpipe|software/i.test(rendererStr);

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.dataset.testid = 'character-preview-canvas';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    // Soft studio IBL reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    camera.position.set(0, 1.62, 5.05);
    camera.lookAt(0, 0.94, 0);

    // Three-point warm/cool campus studio lighting (balanced so white uniforms keep shading)
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0xfde68a, 0.65);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.25);
    keyLight.position.set(3.2, 5.2, 4.0);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(512, 512);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 14;
      keyLight.shadow.camera.left = -2;
      keyLight.shadow.camera.right = 2;
      keyLight.shadow.camera.top = 3;
      keyLight.shadow.camera.bottom = -1;
      keyLight.shadow.bias = -0.0008;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.8);
    rimLight.position.set(-3.0, 2.8, -3.5);
    scene.add(rimLight);

    // Campus sports-festival podium base
    const podiumGroup = new THREE.Group();
    const baseGeo = new THREE.CylinderGeometry(1.12, 1.24, 0.18, 36);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.55,
      metalness: 0.05,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = -0.09;
    baseMesh.receiveShadow = true;
    podiumGroup.add(baseMesh);

    const innerGeo = new THREE.CylinderGeometry(0.96, 0.96, 0.02, 36);
    const innerMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.72,
      metalness: 0.02,
    });
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    innerMesh.position.y = 0.002;
    innerMesh.receiveShadow = true;
    podiumGroup.add(innerMesh);

    const ringGeo = new THREE.TorusGeometry(1.06, 0.036, 12, 48);
    const ringMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(appearance.color || '#ef4444'),
      roughness: 0.35,
      metalness: 0.12,
    });
    ringMatRef.current = ringMat;
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI / 2;
    ringMesh.position.y = 0.006;
    podiumGroup.add(ringMesh);
    scene.add(podiumGroup);

    // Shadow disc texture & initial rig
    const shadowTex = createContactShadowTexture();
    shadowTexRef.current = shadowTex;
    const initialRig = buildStudentCharacter(appearance, shadowTex);
    initialRig.root.rotation.y = yawRef.current;
    scene.add(initialRig.root);
    rigRef.current = initialRig;

    // Resize observer so layout changes never stretch the preview
    const handleResize = () => {
      const nw = Math.max(120, container.clientWidth);
      const nh = Math.max(140, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh, false);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    let rafId = 0;
    let alive = true;
    let lastTime = performance.now();
    let elapsed = 0;

    const renderFrame = (now: number) => {
      if (!alive) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      if (autoSpinRef.current && !draggingRef.current) {
        yawRef.current += dt * 0.52;
      }

      const rig = rigRef.current;
      if (rig) {
        rig.root.rotation.y = yawRef.current;
        const activeEmote = POSE_OPTIONS.find((p) => p.id === poseRef.current)?.emote ?? null;
        animateStudentRig(rig, dt, {
          speed: 0,
          grounded: true,
          diving: false,
          grabbing: false,
          seated: false,
          hasTail: false,
          emote: activeEmote,
          elapsed,
          walkPhase: 0,
          squashY: activeEmote === null ? 1 + Math.sin(elapsed * 2.8) * 0.018 : 1,
        });
      }

      renderer.render(scene, camera);
    };

    renderOnceRef.current = () => {
      if (!alive) return;
      renderer.render(scene, camera);
    };

    const tick = (now: number) => {
      if (!alive) return;
      renderFrame(now);
      if (isSoftwareGl) {
        // Yield gently on software WebGL so modal interactions stay crisp
        window.setTimeout(() => {
          if (alive) rafId = window.requestAnimationFrame(tick);
        }, 48);
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    renderFrame(performance.now());
    rafId = window.requestAnimationFrame(tick);

    return () => {
      alive = false;
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      renderOnceRef.current = null;
      if (rigRef.current) {
        scene.remove(rigRef.current.root);
        rigRef.current = null;
      }
      baseGeo.dispose();
      baseMat.dispose();
      innerGeo.dispose();
      innerMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      shadowTex.dispose();
      shadowTexRef.current = null;
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRef.current = null;
      ringMatRef.current = null;
    };
  }, []);

  // Rebuild student character rig immediately when appearance changes
  useEffect(() => {
    const scene = sceneRef.current;
    const shadowTex = shadowTexRef.current;
    if (!scene || !shadowTex) return;

    const nextKey = `${appearance.headAccessory}|${appearance.bodyType}|${appearance.color}`;
    if (rigRef.current?.appearanceKey === nextKey) return;

    if (rigRef.current) {
      // Do NOT dispose shared geometries/materials owned by character.ts
      scene.remove(rigRef.current.root);
    }
    const nextRig = buildStudentCharacter(appearance, shadowTex);
    nextRig.root.rotation.y = yawRef.current;
    scene.add(nextRig.root);
    rigRef.current = nextRig;

    if (ringMatRef.current) {
      ringMatRef.current.color.set(appearance.color || '#ef4444');
    }

    renderOnceRef.current?.();
  }, [appearance.headAccessory, appearance.bodyType, appearance.color]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    lastXRef.current = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const dx = e.clientX - lastXRef.current;
    lastXRef.current = e.clientX;
    yawRef.current += dx * 0.015;
    renderOnceRef.current?.();
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
  };

  return (
    <div className="flex flex-col rounded-2xl border-2 border-slate-200 bg-gradient-to-b from-sky-200 via-sky-100 to-amber-50 p-3 select-none">
      {/* Preview Viewport Header */}
      <div className="flex items-center justify-between gap-2 px-1 pb-2">
        <div className="min-w-0 truncate rounded-lg bg-white/90 px-2.5 py-1 text-xs font-extrabold text-slate-800 shadow-xs">
          {nickname.trim() || 'プレイヤー'}
        </div>
        <button
          type="button"
          onClick={() => setAutoSpin((v) => !v)}
          className={`flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition-colors ${
            autoSpin
              ? 'bg-sky-500 text-white'
              : 'bg-white/90 text-slate-600 hover:bg-white'
          }`}
          title="自動回転を切り替え"
        >
          <RotateCw className="h-3 w-3" />
          回転
        </button>
      </div>

      {/* Interactive 3D Stage */}
      <div
        ref={mountRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative h-60 w-full cursor-grab active:cursor-grabbing touch-none sm:h-72"
      />

      {/* Drag hint */}
      <div className="pb-2 text-center text-[11px] font-bold text-slate-500">
        左右にドラッグして360°確認
      </div>

      {/* Pose Preview Buttons */}
      <div className="grid grid-cols-4 gap-1.5">
        {POSE_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setPose(opt.id)}
            className={`rounded-lg py-1.5 text-[11px] font-extrabold transition-colors ${
              pose === opt.id
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-white/90 text-slate-700 hover:bg-white'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}
