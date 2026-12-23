import * as THREE from 'three';

function finalizeColorTex(tex: THREE.CanvasTexture, anisotropy = 4): THREE.CanvasTexture {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createTrackTexture(anisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#d95b43';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle rubber grain
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(80,20,10,0.08)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }

  // Crisp white track lane stripes
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  const lanes = 4;
  for (let i = 0; i <= lanes; i++) {
    const x = (i / lanes) * 512;
    ctx.fillRect(x - 4, 0, 8, 512);
  }

  return finalizeColorTex(new THREE.CanvasTexture(canvas), anisotropy);
}

export function createWoodFloorTexture(anisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#d7ad73';
  ctx.fillRect(0, 0, 512, 512);

  const plankH = 64;
  for (let y = 0; y < 512; y += plankH) {
    const shade = (y / plankH) % 2 === 0 ? '#d8b077' : '#caa067';
    ctx.fillStyle = shade;
    ctx.fillRect(0, y, 512, plankH - 2);
    ctx.fillStyle = '#9c7341';
    ctx.fillRect(0, y + plankH - 2, 512, 2);
    // wood grain lines
    ctx.strokeStyle = 'rgba(130, 88, 42, 0.16)';
    ctx.lineWidth = 2;
    for (let g = 0; g < 6; g++) {
      ctx.beginPath();
      ctx.moveTo(0, y + 8 + g * 8);
      ctx.bezierCurveTo(180, y + 4 + g * 8, 340, y + 12 + g * 8, 512, y + 8 + g * 8);
      ctx.stroke();
    }
    const splitX = ((y * 7) % 360) + 70;
    ctx.fillStyle = '#9c7341';
    ctx.fillRect(splitX, y, 2, plankH);
  }

  return finalizeColorTex(new THREE.CanvasTexture(canvas), anisotropy);
}

export function createNotebookTileTexture(anisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#fffdf7';
  ctx.fillRect(0, 0, 256, 256);

  // Horizontal blue ruled lines
  ctx.strokeStyle = '#93c5fd';
  ctx.lineWidth = 3;
  for (let y = 36; y < 240; y += 26) {
    ctx.beginPath();
    ctx.moveTo(16, y);
    ctx.lineTo(240, y);
    ctx.stroke();
  }
  // Red margin line
  ctx.strokeStyle = '#f87171';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(42, 14);
  ctx.lineTo(42, 242);
  ctx.stroke();

  // Outer border
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 248);

  const tex = finalizeColorTex(new THREE.CanvasTexture(canvas), anisotropy);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createCheckerTexture(colorA: string, colorB: string, anisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const size = 64;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? colorA : colorB;
      ctx.fillRect(x * size, y * size, size, size);
    }
  }
  return finalizeColorTex(new THREE.CanvasTexture(canvas), anisotropy);
}

export function createDoorTexture(anisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Warm classroom wooden sliding door
  ctx.fillStyle = '#c89b6e';
  ctx.fillRect(0, 0, 256, 512);
  ctx.strokeStyle = '#7c5333';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, 238, 494);

  // Upper frosted glass pane
  ctx.fillStyle = '#cce7f7';
  ctx.fillRect(36, 44, 184, 200);
  ctx.strokeStyle = '#7c5333';
  ctx.lineWidth = 10;
  ctx.strokeRect(36, 44, 184, 200);

  // Diagonal reflection
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.moveTo(50, 230);
  ctx.lineTo(145, 56);
  ctx.lineTo(175, 56);
  ctx.lineTo(80, 230);
  ctx.closePath();
  ctx.fill();

  // Lower recessed panel
  ctx.fillStyle = '#b48658';
  ctx.fillRect(40, 286, 176, 170);
  ctx.strokeStyle = '#7c5333';
  ctx.lineWidth = 8;
  ctx.strokeRect(40, 286, 176, 170);

  // Door handle
  ctx.fillStyle = '#eab308';
  ctx.fillRect(190, 255, 22, 48);

  const tex = finalizeColorTex(new THREE.CanvasTexture(canvas), anisotropy);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createColorTileTexture(
  hex: string,
  mark: string,
  anisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle recessed border for tile readability
  ctx.strokeStyle = 'rgba(255,255,255,0.42)';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 242, 242);

  // High-contrast geometric symbol for color-vision accessibility
  ctx.fillStyle = 'rgba(255,255,255,0.52)';
  ctx.font = 'bold 124px "M PLUS Rounded 1c", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(mark, 128, 134);

  const tex = finalizeColorTex(new THREE.CanvasTexture(canvas), anisotropy);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createChalkboardTexture(
  titleText: string,
  subText: string,
  bgHex = '#235347',
  accentSwatch?: string,
  accentMark?: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Chalk dust haze
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.fillRect(Math.random() * 1024, Math.random() * 384, 18, 6);
  }

  // Border frame
  ctx.strokeStyle = '#a47551';
  ctx.lineWidth = 22;
  ctx.strokeRect(11, 11, canvas.width - 22, canvas.height - 22);

  if (accentSwatch) {
    ctx.fillStyle = accentSwatch;
    ctx.fillRect(72, 72, 180, 240);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.strokeRect(72, 72, 180, 240);
    if (accentMark) {
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.font = 'bold 112px "M PLUS Rounded 1c", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(accentMark, 162, 198);
    }
  }

  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = accentSwatch ? 'left' : 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 92px "M PLUS Rounded 1c", sans-serif';
  ctx.fillText(titleText, accentSwatch ? 310 : 512, 155);

  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 46px "M PLUS Rounded 1c", sans-serif';
  ctx.fillText(subText, accentSwatch ? 310 : 512, 265);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createGoalBannerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const size = 32;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 16; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#1e293b';
      ctx.fillRect(x * size, y * size, size, size);
    }
  }
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(156, 20, 200, 88);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.strokeRect(156, 20, 200, 88);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 58px "Fredoka", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOAL', 256, 65);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.5)');
  grad.addColorStop(0.6, 'rgba(15, 23, 42, 0.22)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createMemoryTileTexture(
  hex: string,
  mark: string,
  label: string,
  anisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 242, 242);

  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.font = 'bold 108px "M PLUS Rounded 1c", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(mark, 128, 108);

  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = 'bold 34px "M PLUS Rounded 1c", sans-serif';
  ctx.fillText(label, 128, 200);

  const tex = finalizeColorTex(new THREE.CanvasTexture(canvas), anisotropy);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

