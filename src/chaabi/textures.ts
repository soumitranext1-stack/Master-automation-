import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 4,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Painted Indian local train interior wall texture (muted cream upper + weathered teal lower).
 */
export function createTrainWallTexture(anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#3d4752';
  ctx.fillRect(0, 0, 512, 270);
  ctx.fillStyle = '#20313d';
  ctx.fillRect(0, 270, 512, 242);

  // Horizontal metal trim stripe
  ctx.fillStyle = '#5c6673';
  ctx.fillRect(0, 264, 512, 12);

  // Vertical grime & rivet streaks
  const rand = seededRand(2026);
  for (let i = 0; i < 3600; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const a = 0.03 + rand() * 0.06;
    ctx.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${a * 0.35})` : `rgba(0,0,0,${a * 1.4})`;
    ctx.fillRect(x, y, 2, 2 + rand() * 5);
  }
  for (let x = 24; x < 512; x += 64) {
    ctx.fillStyle = 'rgba(15,20,28,0.45)';
    ctx.beginPath();
    ctx.arc(x, 270, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(c, 3, 1, anisotropy, true);
}

/**
 * Ribbed dark speckled train coach flooring with center walkway wear.
 */
export function createTrainFloorTexture(anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#181d25';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle ribbed rubber lines running along length
  for (let x = 0; x < 512; x += 16) {
    ctx.fillStyle = x % 32 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.22)';
    ctx.fillRect(x, 0, 6, 512);
  }

  const rand = seededRand(303);
  for (let i = 0; i < 3200; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(170,185,205,0.05)' : 'rgba(0,0,0,0.18)';
    ctx.fillRect(rand() * 512, rand() * 512, 2 + rand() * 3, 2 + rand() * 3);
  }
  return finalizeTexture(c, 2, 7, anisotropy, true);
}

/**
 * Padded blue-slate commuter bench fabric texture.
 */
export function createSeatFabricTexture(anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#1f3652';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(120,165,220,0.12)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 256; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(8,14,24,0.45)';
  ctx.lineWidth = 4;
  for (let x = 0; x < 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  return finalizeTexture(c, 2, 1, anisotropy, true);
}

/**
 * High-contrast handwritten red-ink warning note ("Khabardaar... seat se mat uthna").
 */
export function createWarningNoteTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 640);
  // Aged cream paper base
  ctx.fillStyle = '#dfd5be';
  ctx.fillRect(0, 0, 512, 640);

  // Crease shadows across folded paper
  const foldH = ctx.createLinearGradient(0, 300, 0, 340);
  foldH.addColorStop(0, 'rgba(60,40,20,0)');
  foldH.addColorStop(0.5, 'rgba(40,25,10,0.28)');
  foldH.addColorStop(1, 'rgba(60,40,20,0)');
  ctx.fillStyle = foldH;
  ctx.fillRect(0, 300, 512, 40);

  // Subtle horizontal notebook lines
  ctx.strokeStyle = 'rgba(70, 100, 140, 0.25)';
  ctx.lineWidth = 2;
  for (let y = 110; y < 580; y += 56) {
    ctx.beginPath();
    ctx.moveTo(36, y);
    ctx.lineTo(476, y);
    ctx.stroke();
  }

  // Smudge / blood-like red ink stain in corner
  const stain = ctx.createRadialGradient(420, 540, 8, 420, 540, 85);
  stain.addColorStop(0, 'rgba(130, 12, 18, 0.45)');
  stain.addColorStop(1, 'rgba(130, 12, 18, 0)');
  ctx.fillStyle = stain;
  ctx.fillRect(320, 440, 192, 200);

  // Handwritten red ink warning text
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#991118';
  ctx.font = 'bold 54px Georgia, serif';
  ctx.fillText('KHABARDAAR!', 256, 152);

  ctx.fillStyle = '#6e0d14';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('Agla station jab tak', 256, 250);
  ctx.fillText('na aaye…', 256, 306);
  ctx.fillText('kuch bhi ho jaye,', 256, 378);

  ctx.fillStyle = '#991118';
  ctx.font = 'bold 42px Georgia, serif';
  ctx.fillText('APNI SEAT SE', 256, 456);
  ctx.fillText('MAT UTHNA!', 256, 514);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Glowing LED train destination sign ("LAST LOCAL 01:33" / "NO STATION").
 */
export function createTrainDisplayTexture(text: string, colorHex = '#ff4b55'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#07090e';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#1f293d';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 120);

  ctx.font = '700 44px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = colorHex;
  ctx.shadowBlur = 18;
  ctx.fillStyle = colorHex;
  ctx.fillText(text, 256, 66);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Scrolling dark forest / night poles backdrop visible outside train windows.
 */
export function createNightForestStripTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#040712');
  grad.addColorStop(0.65, '#0b1426');
  grad.addColorStop(1, '#05080f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 256);

  // Distant moonlit tree silhouettes
  const rand = seededRand(88);
  ctx.fillStyle = '#03060c';
  for (let x = 0; x < 1024; x += 28) {
    const h = 75 + rand() * 115;
    ctx.beginPath();
    ctx.moveTo(x - 18, 256);
    ctx.lineTo(x, 256 - h);
    ctx.lineTo(x + 22, 256);
    ctx.closePath();
    ctx.fill();
  }

  // Faint passing electric poles & sparse orange lamps
  ctx.fillStyle = '#090d16';
  ctx.fillRect(220, 0, 14, 256);
  ctx.fillRect(740, 0, 14, 256);

  const lamp = ctx.createRadialGradient(227, 88, 2, 227, 88, 38);
  lamp.addColorStop(0, 'rgba(255, 204, 128, 0.85)');
  lamp.addColorStop(1, 'rgba(255, 204, 128, 0)');
  ctx.fillStyle = lamp;
  ctx.fillRect(180, 40, 95, 95);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(2, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Character face texture for the beautiful yet uncanny ghost girl.
 */
export function createGirlFaceTexture(creepy: boolean): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  // Soft pale warm porcelain skin
  const skin = ctx.createRadialGradient(128, 122, 20, 128, 128, 130);
  skin.addColorStop(0, creepy ? '#e2d7d6' : '#eed4c8');
  skin.addColorStop(1, creepy ? '#b69d9e' : '#c99f90');
  ctx.fillStyle = skin;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle rosy blush (fades pale in creepy mode)
  for (const bx of [86, 170]) {
    const blush = ctx.createRadialGradient(bx, 152, 2, bx, 152, 26);
    blush.addColorStop(0, creepy ? 'rgba(120,40,55,0.22)' : 'rgba(220,105,120,0.28)');
    blush.addColorStop(1, 'rgba(220,105,120,0)');
    ctx.fillStyle = blush;
    ctx.fillRect(bx - 28, 124, 56, 56);
  }

  // Arched dark eyebrows
  ctx.strokeStyle = '#191318';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(74, creepy ? 104 : 108);
  ctx.quadraticCurveTo(96, 94, 114, creepy ? 108 : 104);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(182, creepy ? 104 : 108);
  ctx.quadraticCurveTo(160, 94, 142, creepy ? 108 : 104);
  ctx.stroke();

  // Traditional tiny bindi on forehead
  ctx.fillStyle = '#9e1928';
  ctx.beginPath();
  ctx.arc(128, 92, 4.2, 0, Math.PI * 2);
  ctx.fill();

  // Eyes (beautiful kajal-lined dark eyes vs pitch-black hollow eyes with red pinpoint!)
  for (const ex of [96, 160]) {
    ctx.fillStyle = creepy ? '#070408' : '#f7f8fc';
    ctx.beginPath();
    ctx.ellipse(ex, 128, 18, creepy ? 13 : 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Kajal eyeliner wing
    ctx.strokeStyle = '#0e0a0e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(ex, 128, 19, creepy ? 13.5 : 10.5, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();

    if (creepy) {
      ctx.fillStyle = '#ff2a3c';
      ctx.beginPath();
      ctx.arc(ex, 128, 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#241715';
      ctx.beginPath();
      ctx.arc(ex, 128, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#050406';
      ctx.beginPath();
      ctx.arc(ex, 128, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex + 3, 125, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Subtle nose shading
  ctx.fillStyle = 'rgba(110,75,70,0.28)';
  ctx.beginPath();
  ctx.ellipse(128, 156, 7, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Lips: soft serene smile vs eerie wide cracked smile!
  if (creepy) {
    ctx.strokeStyle = '#24040a';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(78, 174);
    ctx.quadraticCurveTo(128, 224, 178, 174);
    ctx.stroke();
    ctx.strokeStyle = '#d62839';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(76, 174);
    ctx.quadraticCurveTo(128, 228, 180, 174);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#9e2a3b';
    ctx.beginPath();
    ctx.moveTo(106, 184);
    ctx.quadraticCurveTo(128, 196, 150, 184);
    ctx.quadraticCurveTo(128, 176, 106, 184);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Circular speaker grille texture for the train intercom announcement shot.
 */
export function createSpeakerGrilleTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#222a36';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#3b485c';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 236, 236);

  ctx.fillStyle = '#070a10';
  for (let y = 44; y <= 212; y += 18) {
    for (let x = 44; x <= 212; x += 18) {
      const dist = Math.hypot(x - 128, y - 128);
      if (dist < 84) {
        ctx.beginPath();
        ctx.arc(x, y, 5.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
