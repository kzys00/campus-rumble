import * as THREE from 'three';
import { AppearanceConfig, EmoteId } from '../types/game';

/** Parametric head/hair/accessory sizing constants preventing clipping and Z-fighting. */
export const HEAD_RADIUS = 0.42;
export const HAIR_OUTER_RADIUS = HEAD_RADIUS + 0.022; // 0.442
export const HAT_CLEARANCE_RADIUS = HAIR_OUTER_RADIUS + 0.03; // 0.472
export const BAND_OFFSET_RADIUS = HEAD_RADIUS + 0.038; // 0.458 (outside hair bangs/back)
export const GLASSES_OFFSET_Z = HEAD_RADIUS + 0.045; // 0.465 (clear of eyes & cheeks)

export interface StudentRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  tailMesh: THREE.Group;
  shadowDisc: THREE.Mesh;
  appearanceKey: string;
}

const SHARED = {
  headGeo: new THREE.SphereGeometry(HEAD_RADIUS, 22, 18),
  // Rounded capsule torso for softer, cuter, better-shaded silhouette
  torsoGeo: new THREE.CylinderGeometry(0.35, 0.41, 0.72, 18),
  torsoCapTopGeo: new THREE.SphereGeometry(0.35, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
  torsoCapBotGeo: new THREE.SphereGeometry(0.41, 18, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
  skirtBaseGeo: new THREE.CylinderGeometry(0.36, 0.49, 0.32, 18),
  pleatFinGeo: new THREE.BoxGeometry(0.055, 0.29, 0.09),
  armGeo: new THREE.CapsuleGeometry(0.115, 0.31, 8, 12),
  handGeo: new THREE.SphereGeometry(0.105, 12, 10),
  cuffGeo: new THREE.TorusGeometry(0.112, 0.018, 6, 12),
  legGeo: new THREE.CapsuleGeometry(0.125, 0.29, 8, 12),
  shoeBaseGeo: new THREE.BoxGeometry(0.24, 0.11, 0.32),
  shoeToeGeo: new THREE.SphereGeometry(0.12, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
  shoeSoleGeo: new THREE.BoxGeometry(0.255, 0.035, 0.34),
  eyeGeo: new THREE.SphereGeometry(0.05, 10, 10),
  eyeShineGeo: new THREE.SphereGeometry(0.018, 6, 6),
  blushGeo: new THREE.CircleGeometry(0.068, 12),
  hairShellGeo: new THREE.SphereGeometry(HAIR_OUTER_RADIUS, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
  hairTuckedGeo: new THREE.SphereGeometry(HEAD_RADIUS + 0.014, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
  hairBangGeo: new THREE.SphereGeometry(0.145, 10, 8),
  hairSideGeo: new THREE.CapsuleGeometry(0.095, 0.22, 6, 10),
  ahogeGeo: new THREE.TorusGeometry(0.11, 0.032, 8, 12, Math.PI * 1.15),
  capDomeGeo: new THREE.SphereGeometry(HAT_CLEARANCE_RADIUS, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
  capBrimGeo: new THREE.CylinderGeometry(0.32, 0.34, 0.042, 16, 1, false, -Math.PI * 0.5, Math.PI),
  shadowGeo: new THREE.CircleGeometry(0.58, 22),
  ribbonKnotGeo: new THREE.BoxGeometry(0.09, 0.09, 0.07),
  ribbonWingGeo: new THREE.BoxGeometry(0.14, 0.085, 0.05),
  ribbonTailGeo: new THREE.BoxGeometry(0.06, 0.16, 0.035),
  tieKnotGeo: new THREE.BoxGeometry(0.1, 0.08, 0.06),
  tieBladeGeo: new THREE.BoxGeometry(0.095, 0.28, 0.045),
  hachimakiRingGeo: new THREE.TorusGeometry(BAND_OFFSET_RADIUS, 0.042, 8, 28),
  glassesRimGeo: new THREE.TorusGeometry(0.105, 0.018, 8, 18),
  tailBandGeo: new THREE.BoxGeometry(0.16, 0.56, 0.05),
};

const skinMat = new THREE.MeshStandardMaterial({ color: 0xffdfc4, roughness: 0.65, metalness: 0.0 });
const hairMat = new THREE.MeshStandardMaterial({ color: 0x3b2c26, roughness: 0.72, metalness: 0.04 });
const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.2, metalness: 0.1 });
const eyeShineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
const blushMat = new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.52 });
const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72, metalness: 0.0 });
const navyMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.7, metalness: 0.05 });
const slatePantsMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.74, metalness: 0.02 });
const blackUniformMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.64, metalness: 0.08 });
const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.28, metalness: 0.82 });
const glassFrameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.55 });
const redCapMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.62, metalness: 0.02 });
const soleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85, metalness: 0.0 });
const tailMat = new THREE.MeshStandardMaterial({
  color: 0xf97316,
  emissive: 0xea580c,
  emissiveIntensity: 0.45,
  roughness: 0.4,
});

function hasFullCap(accessory: AppearanceConfig['headAccessory']): boolean {
  return accessory === 'kouhaku_cap' || accessory === 'school_cap';
}

export function getAppearanceKey(a: AppearanceConfig): string {
  return [
    a.headAccessory,
    a.bodyType,
    a.color,
    a.hairStyle ?? 'short',
    a.hairColor ?? '#3b2c26',
    a.uniformColor ?? '',
    a.shoeStyle ?? 'uwabaki',
    a.backAccessory ?? 'none',
    a.nameTag ?? 'none',
  ].join('|');
}

export function buildStudentCharacter(
  appearance: AppearanceConfig,
  shadowTexture: THREE.Texture
): StudentRig {
  const accentColor = new THREE.Color(appearance.color || '#ef4444');
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.48,
    metalness: 0.08,
  });

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const hairStyle = appearance.hairStyle ?? 'short';
  const customHairMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(appearance.hairColor || '#3b2c26'),
    roughness: 0.72,
    metalness: 0.04,
  });
  const customUniformMat = appearance.uniformColor
    ? new THREE.MeshStandardMaterial({
        color: new THREE.Color(appearance.uniformColor),
        roughness: 0.68,
        metalness: 0.04,
      })
    : null;

  // Determine uniform material palette across all 9 campus outfits
  let torsoMat = customUniformMat ?? navyMat;
  let lowerMat = slatePantsMat;
  let sleeveMat = customUniformMat ?? navyMat;

  if (appearance.bodyType === 'blazer' || appearance.bodyType === 'blazer_open') {
    torsoMat = customUniformMat ?? navyMat;
    lowerMat = slatePantsMat;
    sleeveMat = torsoMat;
  } else if (appearance.bodyType === 'sailor') {
    torsoMat = customUniformMat ?? whiteMat;
    lowerMat = navyMat;
    sleeveMat = torsoMat;
  } else if (appearance.bodyType === 'gakuran') {
    torsoMat = customUniformMat ?? blackUniformMat;
    lowerMat = torsoMat;
    sleeveMat = torsoMat;
  } else if (appearance.bodyType === 'gym') {
    torsoMat = customUniformMat ?? whiteMat;
    lowerMat = accentMat;
    sleeveMat = torsoMat;
  } else if (appearance.bodyType === 'jersey') {
    torsoMat = customUniformMat ?? accentMat;
    lowerMat = slatePantsMat;
    sleeveMat = torsoMat;
  } else if (appearance.bodyType === 'vest') {
    torsoMat = customUniformMat ?? new THREE.MeshStandardMaterial({ color: 0xd6c3a5, roughness: 0.82 });
    lowerMat = slatePantsMat;
    sleeveMat = whiteMat;
  } else if (appearance.bodyType === 'festival_tee') {
    torsoMat = customUniformMat ?? accentMat;
    lowerMat = slatePantsMat;
    sleeveMat = torsoMat;
  } else {
    // happi coat
    torsoMat = customUniformMat ?? accentMat;
    lowerMat = blackUniformMat;
    sleeveMat = torsoMat;
  }

  // Rounded dimensional torso (cylinder + hemisphere shoulder/hip caps)
  const torso = new THREE.Mesh(SHARED.torsoGeo, torsoMat);
  torso.position.y = 0.94;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  const torsoTop = new THREE.Mesh(SHARED.torsoCapTopGeo, torsoMat);
  torsoTop.position.y = 1.3;
  torsoTop.scale.set(1, 0.34, 1);
  bodyGroup.add(torsoTop);

  const torsoBot = new THREE.Mesh(SHARED.torsoCapBotGeo, torsoMat);
  torsoBot.position.y = 0.58;
  torsoBot.scale.set(1, 0.25, 1);
  bodyGroup.add(torsoBot);

  if (appearance.bodyType === 'blazer' || appearance.bodyType === 'blazer_open') {
    const shirtW = appearance.bodyType === 'blazer_open' ? 0.34 : 0.24;
    const shirtV = new THREE.Mesh(new THREE.BoxGeometry(shirtW, 0.56, 0.07), whiteMat);
    shirtV.position.set(0, appearance.bodyType === 'blazer_open' ? 1.03 : 1.12, 0.345);
    bodyGroup.add(shirtV);

    const lapelSpread = appearance.bodyType === 'blazer_open' ? 0.2 : 0.155;
    const lapelL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.42, 0.065), torsoMat);
    lapelL.position.set(-lapelSpread, 1.12, 0.34);
    lapelL.rotation.z = -0.2;
    lapelL.rotation.y = -0.24;
    const lapelR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.42, 0.065), torsoMat);
    lapelR.position.set(lapelSpread, 1.12, 0.34);
    lapelR.rotation.z = 0.2;
    lapelR.rotation.y = 0.24;
    bodyGroup.add(lapelL, lapelR);

    const tieKnot = new THREE.Mesh(SHARED.tieKnotGeo, accentMat);
    tieKnot.position.set(0, 1.24, 0.39);
    const tieBlade = new THREE.Mesh(SHARED.tieBladeGeo, accentMat);
    tieBlade.position.set(0, 1.07, 0.395);
    bodyGroup.add(tieKnot, tieBlade);

    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.03, 12), goldMat);
    badge.rotation.x = Math.PI / 2;
    badge.position.set(0.21, 1.11, 0.355);
    bodyGroup.add(badge);

    if (appearance.bodyType === 'blazer') {
      const btn1 = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), goldMat);
      btn1.position.set(0, 0.87, 0.405);
      const btn2 = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), goldMat);
      btn2.position.set(0, 0.72, 0.415);
      bodyGroup.add(btn1, btn2);
    }
  } else if (appearance.bodyType === 'sailor') {
    const collarRing = new THREE.Mesh(new THREE.CylinderGeometry(0.415, 0.43, 0.13, 20), navyMat);
    collarRing.position.set(0, 1.27, 0);
    const collarTrim = new THREE.Mesh(new THREE.TorusGeometry(0.422, 0.015, 6, 24), whiteMat);
    collarTrim.rotation.x = Math.PI / 2;
    collarTrim.position.set(0, 1.215, 0);
    const backFlap = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.24, 0.06), navyMat);
    backFlap.position.set(0, 1.18, -0.355);
    backFlap.rotation.x = -0.14;
    const backFlapLine = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.025, 0.07), whiteMat);
    backFlapLine.position.set(0, 1.09, -0.37);
    bodyGroup.add(collarRing, collarTrim, backFlap, backFlapLine);

    const bowGroup = new THREE.Group();
    bowGroup.position.set(0, 1.15, 0.405);
    const knot = new THREE.Mesh(SHARED.ribbonKnotGeo, accentMat);
    const wingL = new THREE.Mesh(SHARED.ribbonWingGeo, accentMat);
    wingL.position.set(-0.095, 0.01, -0.005);
    wingL.rotation.z = 0.22;
    const wingR = new THREE.Mesh(SHARED.ribbonWingGeo, accentMat);
    wingR.position.set(0.095, 0.01, -0.005);
    wingR.rotation.z = -0.22;
    const rTailL = new THREE.Mesh(SHARED.ribbonTailGeo, accentMat);
    rTailL.position.set(-0.05, -0.1, -0.01);
    rTailL.rotation.z = 0.2;
    const rTailR = new THREE.Mesh(SHARED.ribbonTailGeo, accentMat);
    rTailR.position.set(0.05, -0.1, -0.01);
    rTailR.rotation.z = -0.2;
    bowGroup.add(knot, wingL, wingR, rTailL, rTailR);
    bodyGroup.add(bowGroup);

    const skirt = new THREE.Mesh(SHARED.skirtBaseGeo, lowerMat);
    skirt.position.y = 0.62;
    skirt.castShadow = true;
    bodyGroup.add(skirt);
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const pleat = new THREE.Mesh(SHARED.pleatFinGeo, lowerMat);
      pleat.position.set(Math.sin(angle) * 0.415, 0.62, Math.cos(angle) * 0.415);
      pleat.rotation.y = angle;
      pleat.rotation.x = -0.24;
      bodyGroup.add(pleat);
    }
  } else if (appearance.bodyType === 'gakuran') {
    const standCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.32, 0.17, 18), torsoMat);
    standCollar.position.set(0, 1.32, 0);
    const collarPiping = new THREE.Mesh(new THREE.TorusGeometry(0.295, 0.02, 6, 20), accentMat);
    collarPiping.rotation.x = Math.PI / 2;
    collarPiping.position.set(0, 1.385, 0);
    const placket = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.62, 0.04), torsoMat);
    placket.position.set(0, 0.96, 0.382);
    bodyGroup.add(standCollar, collarPiping, placket);
    for (let i = 0; i < 4; i++) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), goldMat);
      btn.position.set(0, 1.21 - i * 0.16, 0.405 + (i >= 2 ? 0.012 : 0));
      bodyGroup.add(btn);
    }
  } else if (appearance.bodyType === 'jersey') {
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.33, 0.14, 18), torsoMat);
    stand.position.set(0, 1.31, 0);
    const zip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.68, 0.04), whiteMat);
    zip.position.set(0, 0.96, 0.386);
    const chestBand = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.09, 0.045), whiteMat);
    chestBand.position.set(0, 1.07, 0.36);
    bodyGroup.add(stand, zip, chestBand);
  } else if (appearance.bodyType === 'vest') {
    const shirtCollar = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.08), whiteMat);
    shirtCollar.position.set(0, 1.22, 0.345);
    const tie = new THREE.Mesh(SHARED.tieBladeGeo, accentMat);
    tie.position.set(0, 1.09, 0.39);
    const hem = new THREE.Mesh(new THREE.CylinderGeometry(0.415, 0.42, 0.08, 18), whiteMat);
    hem.position.set(0, 0.61, 0);
    bodyGroup.add(shirtCollar, tie, hem);
  } else if (appearance.bodyType === 'festival_tee') {
    const neck = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.032, 6, 18), whiteMat);
    neck.rotation.x = Math.PI / 2;
    neck.position.set(0, 1.32, 0);
    const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.03, 18), goldMat);
    emblem.rotation.x = Math.PI / 2;
    emblem.position.set(0, 1.02, 0.39);
    const emblemInner = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.035, 18), whiteMat);
    emblemInner.rotation.x = Math.PI / 2;
    emblemInner.position.set(0, 1.02, 0.392);
    bodyGroup.add(neck, emblem, emblemInner);
  } else if (appearance.bodyType === 'happi') {
    const obi = new THREE.Mesh(new THREE.CylinderGeometry(0.425, 0.43, 0.15, 18), whiteMat);
    obi.position.set(0, 0.72, 0);
    const collarL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.6, 0.055), blackUniformMat);
    collarL.position.set(-0.08, 1.02, 0.37);
    collarL.rotation.z = -0.14;
    const collarR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.6, 0.055), blackUniformMat);
    collarR.position.set(0.08, 1.02, 0.37);
    collarR.rotation.z = 0.14;
    const backCrest = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 18), whiteMat);
    backCrest.rotation.x = Math.PI / 2;
    backCrest.position.set(0, 1.02, -0.385);
    bodyGroup.add(obi, collarL, collarR, backCrest);
  } else {
    // Gym uniform
    const neckRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.034, 8, 22), accentMat);
    neckRing.rotation.x = Math.PI / 2;
    neckRing.position.set(0, 1.32, 0);
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.408, 0.11, 18), accentMat);
    stripe.position.set(0, 0.96, 0);
    const bibFront = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.25, 0.04), whiteMat);
    bibFront.position.set(0, 1.0, 0.382);
    const bibBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.05), accentMat);
    bibBar.position.set(0, 1.0, 0.392);
    const bibBack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.25, 0.04), whiteMat);
    bibBack.position.set(0, 1.0, -0.382);
    const waistBand = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.418, 0.08, 18), accentMat);
    waistBand.position.set(0, 0.61, 0);
    bodyGroup.add(neckRing, stripe, bibFront, bibBar, bibBack, waistBand);
  }

  // Nameplate / Armband detail
  if (appearance.nameTag === 'nameplate') {
    const tag = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.075, 0.03), whiteMat);
    tag.position.set(-0.2, 1.08, 0.385);
    const tagLine = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.025, 0.034), accentMat);
    tagLine.position.set(-0.2, 1.08, 0.388);
    bodyGroup.add(tag, tagLine);
  } else if (appearance.nameTag === 'armband') {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.13, 14), goldMat);
    band.position.set(-0.48, 1.07, 0);
    bodyGroup.add(band);
  }

  // Back accessories (backpack / randoseru / school bag)
  if (appearance.backAccessory === 'backpack') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.54, 0.24), accentMat);
    pack.position.set(0, 0.96, -0.44);
    pack.castShadow = true;
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.08), whiteMat);
    pocket.position.set(0, 0.84, -0.58);
    bodyGroup.add(pack, pocket);
  } else if (appearance.backAccessory === 'randoseru') {
    const rando = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.5, 0.26), accentMat);
    rando.position.set(0, 0.98, -0.45);
    rando.castShadow = true;
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.44, 0.05), goldMat);
    flap.position.set(0, 1.0, -0.59);
    bodyGroup.add(rando, flap);
  } else if (appearance.backAccessory === 'school_bag') {
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.36, 0.18), new THREE.MeshStandardMaterial({ color: 0x3b2c26, roughness: 0.6 }));
    bag.position.set(0.08, 0.88, -0.44);
    bag.rotation.z = -0.18;
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.028, 6, 18), new THREE.MeshStandardMaterial({ color: 0x3b2c26, roughness: 0.6 }));
    strap.position.set(0, 1.0, 0);
    strap.rotation.y = 0.6;
    strap.rotation.x = 0.4;
    bodyGroup.add(bag, strap);
  }

  // Head group: ALL hair, face, hats, and accessories live inside headGroup
  // so jump/dive/emote animations never cause misalignment.
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.69, 0);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(SHARED.headGeo, skinMat);
  head.castShadow = true;
  headGroup.add(head);

  // Expressive face (eyes with specular highlights + soft blush)
  const eyeL = new THREE.Mesh(SHARED.eyeGeo, eyeMat);
  eyeL.position.set(-0.145, 0.02, HEAD_RADIUS - 0.036);
  const eyeR = new THREE.Mesh(SHARED.eyeGeo, eyeMat);
  eyeR.position.set(0.145, 0.02, HEAD_RADIUS - 0.036);
  const shineL = new THREE.Mesh(SHARED.eyeShineGeo, eyeShineMat);
  shineL.position.set(-0.13, 0.04, HEAD_RADIUS + 0.008);
  const shineR = new THREE.Mesh(SHARED.eyeShineGeo, eyeShineMat);
  shineR.position.set(0.16, 0.04, HEAD_RADIUS + 0.008);
  headGroup.add(eyeL, eyeR, shineL, shineR);

  const blushL = new THREE.Mesh(SHARED.blushGeo, blushMat);
  blushL.position.set(-0.225, -0.085, HEAD_RADIUS - 0.064);
  blushL.rotation.y = -0.46;
  const blushR = new THREE.Mesh(SHARED.blushGeo, blushMat);
  blushR.position.set(0.225, -0.085, HEAD_RADIUS - 0.064);
  blushR.rotation.y = 0.46;
  headGroup.add(blushL, blushR);

  // 9 Hairstyles with automatic hat-fit / anti-clipping switching!
  const wearingCap = hasFullCap(appearance.headAccessory);
  const hMat = customHairMat;
  if (wearingCap) {
    // Tucked lower hair shell fitted cleanly INSIDE the hat clearance radius
    const hairTucked = new THREE.Mesh(SHARED.hairTuckedGeo, hMat);
    hairTucked.position.set(0, -0.025, -0.045);
    hairTucked.rotation.x = -0.34;
    hairTucked.scale.set(0.985, 0.88, 0.985);
    headGroup.add(hairTucked);

    if (hairStyle !== 'buzz') {
      const napeL = new THREE.Mesh(SHARED.hairSideGeo, hMat);
      napeL.position.set(-0.34, -0.11, -0.1);
      napeL.rotation.z = 0.14;
      napeL.scale.set(0.8, 0.68, 0.8);
      const napeR = new THREE.Mesh(SHARED.hairSideGeo, hMat);
      napeR.position.set(0.34, -0.11, -0.1);
      napeR.rotation.z = -0.14;
      napeR.scale.set(0.8, 0.68, 0.8);
      headGroup.add(napeL, napeR);
    }
    if (hairStyle === 'twintails') {
      [-0.42, 0.42].forEach((tx, idx) => {
        const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.36, 6, 10), hMat);
        tail.position.set(tx, -0.16, -0.18);
        tail.rotation.z = idx === 0 ? 0.3 : -0.3;
        headGroup.add(tail);
      });
    } else if (hairStyle === 'ponytail') {
      const pTail = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.38, 6, 10), hMat);
      pTail.position.set(0, -0.14, -0.44);
      pTail.rotation.x = 0.35;
      headGroup.add(pTail);
    } else if (hairStyle === 'long') {
      const backLong = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.52, 0.22), hMat);
      backLong.position.set(0, -0.26, -0.28);
      headGroup.add(backLong);
    }
  } else {
    // Full sculpted hairstyle when no full hat is equipped
    const capScale = hairStyle === 'buzz' ? 0.96 : 1.0;
    const hairBack = new THREE.Mesh(SHARED.hairShellGeo, hMat);
    hairBack.position.set(0, hairStyle === 'buzz' ? 0.01 : 0.025, -0.042);
    hairBack.rotation.x = -0.28;
    hairBack.scale.setScalar(capScale);
    headGroup.add(hairBack);

    if (hairStyle !== 'buzz') {
      const bangL = new THREE.Mesh(SHARED.hairBangGeo, hMat);
      bangL.position.set(-0.18, 0.25, 0.27);
      bangL.scale.set(hairStyle === 'mash' ? 1.4 : 1.25, hairStyle === 'mash' ? 0.85 : 0.72, 0.82);
      const bangC = new THREE.Mesh(SHARED.hairBangGeo, hMat);
      bangC.position.set(0.0, 0.27, 0.3);
      bangC.scale.set(hairStyle === 'mash' ? 1.38 : 1.18, hairStyle === 'mash' ? 0.82 : 0.68, 0.78);
      const bangR = new THREE.Mesh(SHARED.hairBangGeo, hMat);
      bangR.position.set(0.19, 0.25, 0.27);
      bangR.scale.set(hairStyle === 'mash' ? 1.4 : 1.2, hairStyle === 'mash' ? 0.85 : 0.72, 0.82);
      headGroup.add(bangL, bangC, bangR);

      if (hairStyle !== 'two_block') {
        const sideL = new THREE.Mesh(SHARED.hairSideGeo, hMat);
        sideL.position.set(-0.37, hairStyle === 'bob' ? -0.1 : -0.02, 0.02);
        sideL.scale.set(1, hairStyle === 'bob' ? 1.28 : 1, 1);
        sideL.rotation.z = 0.12;
        const sideR = new THREE.Mesh(SHARED.hairSideGeo, hMat);
        sideR.position.set(0.37, hairStyle === 'bob' ? -0.1 : -0.02, 0.02);
        sideR.scale.set(1, hairStyle === 'bob' ? 1.28 : 1, 1);
        sideR.rotation.z = -0.12;
        headGroup.add(sideL, sideR);
      }

      if (hairStyle === 'short' || hairStyle === 'mash') {
        const ahoge = new THREE.Mesh(SHARED.ahogeGeo, hMat);
        ahoge.position.set(0.02, HEAD_RADIUS + 0.08, 0.04);
        ahoge.rotation.y = 0.4;
        ahoge.rotation.z = -0.2;
        headGroup.add(ahoge);
      } else if (hairStyle === 'twintails') {
        [-0.45, 0.45].forEach((tx, idx) => {
          const tie = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.03, 6, 12), accentMat);
          tie.position.set(tx * 0.9, 0.12, -0.14);
          tie.rotation.y = Math.PI / 2;
          const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.44, 8, 10), hMat);
          tail.position.set(tx, -0.14, -0.18);
          tail.rotation.z = idx === 0 ? 0.25 : -0.25;
          headGroup.add(tie, tail);
        });
      } else if (hairStyle === 'ponytail') {
        const tie = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.032, 6, 12), accentMat);
        tie.position.set(0, 0.18, -0.4);
        const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.46, 8, 10), hMat);
        tail.position.set(0, -0.06, -0.5);
        tail.rotation.x = 0.32;
        headGroup.add(tie, tail);
      } else if (hairStyle === 'long') {
        const backLong = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.68, 0.26), hMat);
        backLong.position.set(0, -0.24, -0.26);
        headGroup.add(backLong);
      } else if (hairStyle === 'curly') {
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const puff = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), hMat);
          puff.position.set(Math.sin(a) * 0.34, 0.26 + (i % 2) * 0.08, Math.cos(a) * 0.28 - 0.04);
          headGroup.add(puff);
        }
      } else if (hairStyle === 'two_block') {
        const topVol = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 10), hMat);
        topVol.position.set(0, 0.28, 0.0);
        topVol.scale.set(1.06, 0.62, 1.06);
        headGroup.add(topVol);
      }
    }
  }

  // Head accessories positioned parametrically relative to HEAD_RADIUS / HAIR_OUTER_RADIUS
  if (appearance.headAccessory === 'kouhaku_cap') {
    const capColorMat = appearance.color.toLowerCase() === '#ef4444' ? redCapMat : accentMat;
    const cap = new THREE.Mesh(SHARED.capDomeGeo, capColorMat);
    cap.position.set(0, 0.06, -0.005);
    cap.castShadow = true;
    // Lower rim band prevents visual gap around the cap base
    const capRim = new THREE.Mesh(
      new THREE.TorusGeometry(HAT_CLEARANCE_RADIUS - 0.012, 0.026, 8, 28),
      whiteMat
    );
    capRim.rotation.x = Math.PI / 2;
    capRim.position.set(0, 0.1, -0.005);
    const brim = new THREE.Mesh(SHARED.capBrimGeo, whiteMat);
    brim.position.set(0, 0.1, 0.34);
    brim.rotation.x = 0.14;
    headGroup.add(cap, capRim, brim);
  } else if (appearance.headAccessory === 'hachimaki') {
    // Sits cleanly outside HAIR_OUTER_RADIUS so zero skin/hair Z-fighting occurs
    const band = new THREE.Mesh(SHARED.hachimakiRingGeo, accentMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.14;
    const knot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.11), accentMat);
    knot.position.set(0, 0.14, -(BAND_OFFSET_RADIUS + 0.02));
    const ribbonL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.032), accentMat);
    ribbonL.position.set(-0.08, 0.01, -(BAND_OFFSET_RADIUS + 0.06));
    ribbonL.rotation.z = 0.35;
    const ribbonR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.032), accentMat);
    ribbonR.position.set(0.08, 0.01, -(BAND_OFFSET_RADIUS + 0.06));
    ribbonR.rotation.z = -0.35;
    headGroup.add(band, knot, ribbonL, ribbonR);
  } else if (appearance.headAccessory === 'school_cap') {
    // Classic Japanese student cap sized outside HAT_CLEARANCE_RADIUS
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(HAT_CLEARANCE_RADIUS + 0.01, HAT_CLEARANCE_RADIUS - 0.02, 0.22, 24),
      blackUniformMat
    );
    crown.position.y = 0.27;
    crown.castShadow = true;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(HAT_CLEARANCE_RADIUS - 0.01, HAT_CLEARANCE_RADIUS - 0.01, 0.062, 24),
      accentMat
    );
    band.position.y = 0.19;
    const visor = new THREE.Mesh(SHARED.capBrimGeo, blackUniformMat);
    visor.position.set(0, 0.165, 0.36);
    visor.rotation.x = 0.2;
    const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.035, 12), goldMat);
    emblem.rotation.x = Math.PI / 2;
    emblem.position.set(0, 0.26, HAT_CLEARANCE_RADIUS);
    headGroup.add(crown, band, visor, emblem);
  } else if (appearance.headAccessory === 'glasses') {
    // Clear forward offset beyond eyes and blush planes
    const l = new THREE.Mesh(SHARED.glassesRimGeo, glassFrameMat);
    l.position.set(-0.145, 0.02, GLASSES_OFFSET_Z);
    const r = new THREE.Mesh(SHARED.glassesRimGeo, glassFrameMat);
    r.position.set(0.145, 0.02, GLASSES_OFFSET_Z);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.026, 0.028), glassFrameMat);
    bridge.position.set(0, 0.03, GLASSES_OFFSET_Z + 0.004);
    const templeL = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.024, 0.34), glassFrameMat);
    templeL.position.set(-0.265, 0.03, GLASSES_OFFSET_Z - 0.16);
    templeL.rotation.y = 0.32;
    const templeR = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.024, 0.34), glassFrameMat);
    templeR.position.set(0.265, 0.03, GLASSES_OFFSET_Z - 0.16);
    templeR.rotation.y = -0.32;
    headGroup.add(l, r, bridge, templeL, templeR);
  } else if (appearance.headAccessory === 'hairpin') {
    // Positioned cleanly outside bangs radius so pins never sink into hair
    const pin1 = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.05, 0.045), accentMat);
    pin1.position.set(0.255, 0.24, 0.325);
    pin1.rotation.z = -0.46;
    pin1.rotation.y = 0.62;
    const pin2 = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.05, 0.045), goldMat);
    pin2.position.set(0.268, 0.18, 0.335);
    pin2.rotation.z = -0.42;
    pin2.rotation.y = 0.62;
    headGroup.add(pin1, pin2);
  }

  // Arms with cuff rings
  const makeArm = (xOffset: number): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(xOffset, 1.18, 0);
    const armMesh = new THREE.Mesh(SHARED.armGeo, sleeveMat);
    armMesh.position.y = -0.22;
    armMesh.castShadow = true;
    const cuff = new THREE.Mesh(
      SHARED.cuffGeo,
      appearance.bodyType === 'gym' ? accentMat : whiteMat
    );
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.37;
    const hand = new THREE.Mesh(SHARED.handGeo, skinMat);
    hand.position.y = -0.46;
    arm.add(armMesh, cuff, hand);
    return arm;
  };
  const leftArm = makeArm(-0.48);
  const rightArm = makeArm(0.48);
  bodyGroup.add(leftArm, rightArm);

  const shoeIsSneaker = appearance.shoeStyle === 'sneaker';
  const makeLeg = (xOffset: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(xOffset, 0.56, 0);
    const legMesh = new THREE.Mesh(SHARED.legGeo, lowerMat);
    legMesh.position.y = -0.22;
    legMesh.castShadow = true;

    const sole = new THREE.Mesh(SHARED.shoeSoleGeo, soleMat);
    sole.position.set(0, -0.535, 0.055);
    const shoeBody = new THREE.Mesh(SHARED.shoeBaseGeo, shoeIsSneaker ? accentMat : whiteMat);
    shoeBody.position.set(0, -0.47, 0.045);
    shoeBody.castShadow = true;
    const shoeToe = new THREE.Mesh(SHARED.shoeToeGeo, shoeIsSneaker ? whiteMat : accentMat);
    shoeToe.position.set(0, -0.52, 0.145);
    shoeToe.scale.set(1.02, 0.85, 0.92);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.246, 0.036, 0.075), shoeIsSneaker ? whiteMat : accentMat);
    strap.position.set(0, -0.418, 0.085);

    leg.add(legMesh, sole, shoeBody, shoeToe, strap);
    return leg;
  };
  const leftLeg = makeLeg(-0.18);
  const rightLeg = makeLeg(0.18);
  bodyGroup.add(leftLeg, rightLeg);

  // Tail ribbon (for しっぽ争奪)
  const tailMesh = new THREE.Group();
  tailMesh.position.set(0, 0.85, -0.44);
  const tailSeg = new THREE.Mesh(SHARED.tailBandGeo, tailMat);
  tailSeg.position.set(0, -0.1, -0.14);
  tailSeg.rotation.x = 0.72;
  const tailPom = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), goldMat);
  tailPom.position.set(0, -0.32, -0.36);
  tailMesh.add(tailSeg, tailPom);
  tailMesh.visible = false;
  bodyGroup.add(tailMesh);

  // Ground contact shadow disc
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    depthWrite: false,
    opacity: 0.45,
  });
  const shadowDisc = new THREE.Mesh(SHARED.shadowGeo, shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  return {
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    tailMesh,
    shadowDisc,
    appearanceKey: getAppearanceKey(appearance),
  };
}

export function animateStudentRig(
  rig: StudentRig,
  dt: number,
  params: {
    speed: number;
    grounded: boolean;
    diving: boolean;
    grabbing: boolean;
    seated: boolean;
    hasTail: boolean;
    emote?: EmoteId | null;
    elapsed: number;
    walkPhase: number;
    squashY: number;
  }
): void {
  rig.tailMesh.visible = params.hasTail;
  if (params.hasTail) {
    rig.tailMesh.rotation.y = Math.sin(params.elapsed * 9) * 0.35;
  }

  // Smooth squash & stretch
  const sy = THREE.MathUtils.damp(rig.bodyGroup.scale.y, params.squashY, 12, dt);
  const sxz = 1 / Math.sqrt(Math.max(0.5, sy));
  rig.bodyGroup.scale.set(sxz, sy, sxz);

  if (params.seated) {
    rig.bodyGroup.position.y = 0.08;
    rig.bodyGroup.rotation.x = 0;
    rig.leftLeg.rotation.x = -Math.PI * 0.46;
    rig.rightLeg.rotation.x = -Math.PI * 0.46;
    const wave = params.emote === 'wave' || params.emote === 'cheer';
    rig.leftArm.rotation.x = wave ? -2.4 + Math.sin(params.elapsed * 12) * 0.35 : -0.65;
    rig.rightArm.rotation.x = params.emote === 'cheer' ? -2.4 + Math.cos(params.elapsed * 12) * 0.35 : -0.65;
    rig.leftArm.rotation.z = wave ? 0.3 : 0.1;
    rig.rightArm.rotation.z = -0.1;
    rig.headGroup.rotation.y = Math.sin(params.elapsed * 1.4 + rig.root.position.x) * 0.15;
    rig.shadowDisc.visible = false;
    return;
  }

  rig.shadowDisc.visible = true;
  rig.bodyGroup.position.y = 0;

  if (params.diving) {
    rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, 1.15, 14, dt);
    rig.leftArm.rotation.x = -2.2;
    rig.rightArm.rotation.x = -2.2;
    rig.leftLeg.rotation.x = 0.5;
    rig.rightLeg.rotation.x = 0.5;
    return;
  }

  rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, Math.min(0.22, params.speed * 0.025), 10, dt);

  if (params.grabbing) {
    rig.leftArm.rotation.x = -1.45;
    rig.rightArm.rotation.x = -1.45;
  } else if (params.emote === 'wave') {
    rig.rightArm.rotation.x = -2.5;
    rig.rightArm.rotation.z = -0.35 + Math.sin(params.elapsed * 14) * 0.4;
    rig.leftArm.rotation.x = 0;
  } else if (params.emote === 'cheer' || params.emote === 'laugh') {
    rig.leftArm.rotation.x = -2.6 + Math.sin(params.elapsed * 12) * 0.25;
    rig.rightArm.rotation.x = -2.6 - Math.sin(params.elapsed * 12) * 0.25;
    rig.bodyGroup.position.y = Math.abs(Math.sin(params.elapsed * 10)) * 0.14;
  } else if (params.emote === 'salute') {
    rig.rightArm.rotation.x = -2.1;
    rig.rightArm.rotation.z = 0.5;
    rig.leftArm.rotation.x = 0;
  } else if (!params.grounded) {
    rig.leftArm.rotation.x = -0.8;
    rig.rightArm.rotation.x = -0.8;
    rig.leftLeg.rotation.x = 0.4;
    rig.rightLeg.rotation.x = -0.35;
    return;
  } else {
    rig.leftArm.rotation.z = 0;
    rig.rightArm.rotation.z = 0;
    const swing = Math.min(1, params.speed / 6) * Math.sin(params.walkPhase);
    rig.leftArm.rotation.x = swing * 0.9;
    rig.rightArm.rotation.x = -swing * 0.9;
    rig.leftLeg.rotation.x = -swing * 0.95;
    rig.rightLeg.rotation.x = swing * 0.95;
  }

  rig.headGroup.rotation.y = Math.sin(params.elapsed * 1.1) * 0.04;
}
