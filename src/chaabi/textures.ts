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
 * Back side of the warning paper note (revealed on the late twist flip).
 */
export function createWarningNoteBackTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 640);
  ctx.fillStyle = '#cfc3aa';
  ctx.fillRect(0, 0, 512, 640);

  // Grime & smeared blood vignette around edges
  const vig = ctx.createRadialGradient(256, 320, 110, 256, 320, 390);
  vig.addColorStop(0, 'rgba(60, 10, 14, 0)');
  vig.addColorStop(1, 'rgba(42, 6, 10, 0.58)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, 512, 640);

  // Faded notebook lines
  ctx.strokeStyle = 'rgba(60, 80, 110, 0.22)';
  ctx.lineWidth = 2;
  for (let y = 110; y < 580; y += 56) {
    ctx.beginPath();
    ctx.moveTo(36, y);
    ctx.lineTo(476, y);
    ctx.stroke();
  }

  // Heavy bloody fingerprint / smear
  const smear = ctx.createRadialGradient(130, 500, 10, 145, 515, 95);
  smear.addColorStop(0, 'rgba(135, 8, 16, 0.62)');
  smear.addColorStop(1, 'rgba(135, 8, 16, 0)');
  ctx.fillStyle = smear;
  ctx.fillRect(35, 405, 220, 220);

  const now = new Date();
  const dateStr = now.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).toUpperCase();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#5e0a10';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('AGLA MUSAFIR:', 256, 175);

  ctx.fillStyle = '#9f0d18';
  ctx.font = 'bold 58px Georgia, serif';
  ctx.fillText('TUM.', 256, 265);

  ctx.strokeStyle = 'rgba(130, 12, 20, 0.72)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(108, 326);
  ctx.lineTo(404, 318);
  ctx.stroke();

  ctx.fillStyle = '#6e0b12';
  ctx.font = 'bold 36px "Courier New", monospace';
  ctx.fillText(dateStr, 256, 392);

  ctx.fillStyle = '#8d0e18';
  ctx.font = 'italic bold 30px Georgia, serif';
  ctx.fillText('Peeche mat mudna…', 256, 480);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft radial gradient shadow blob so floating feet never cast a hard circle edge.
 */
export function createSoftShadowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 124);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  g.addColorStop(0.45, 'rgba(0, 0, 0, 0.36)');
  g.addColorStop(0.8, 'rgba(0, 0, 0, 0.08)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Deep crimson woven Indian kurta silk texture with vertical drape shadows & subtle gold motif.
 */
export function createKurtaFabricTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#650d1c';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle vertical pleated cloth shading
  for (let x = 0; x < 512; x += 32) {
    const fg = ctx.createLinearGradient(x, 0, x + 32, 0);
    fg.addColorStop(0, 'rgba(0,0,0,0.34)');
    fg.addColorStop(0.5, 'rgba(255,140,150,0.08)');
    fg.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctx.fillStyle = fg;
    ctx.fillRect(x, 0, 32, 512);
  }

  // Fine woven silk grain
  const rand = seededRand(515);
  for (let i = 0; i < 4500; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,210,190,0.035)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(rand() * 512, rand() * 512, 2, 1 + rand() * 3);
  }

  // Ornate gold zari border strip near bottom hem
  ctx.fillStyle = 'rgba(208, 162, 74, 0.72)';
  ctx.fillRect(0, 444, 512, 8);
  ctx.fillRect(0, 482, 512, 10);
  ctx.fillStyle = 'rgba(225, 182, 88, 0.65)';
  for (let x = 16; x < 512; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 456);
    ctx.lineTo(x + 8, 467);
    ctx.lineTo(x, 478);
    ctx.lineTo(x - 8, 467);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle dark grime stain creeping up from the very bottom edge
  const dirt = ctx.createLinearGradient(0, 430, 0, 512);
  dirt.addColorStop(0, 'rgba(10,0,4,0)');
  dirt.addColorStop(1, 'rgba(10,0,4,0.55)');
  ctx.fillStyle = dirt;
  ctx.fillRect(0, 430, 512, 82);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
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
 * High-resolution 512x512 face texture for the ghost girl.
 * Feathered transparent edges blend seamlessly over the sculpted head mesh.
 * - serene: beautiful pale Indian woman with sharp kajal & warm catchlights
 * - creepy: cadaverous ash skin, dark sunken veins, smeared kajal tears,
 *   milky-white blank eyes, and a wide gaping mouth with protruding jagged teeth.
 */
export function createGirlFaceTexture(creepy: boolean): THREE.CanvasTexture {
  const S = 512;
  const [c, ctx] = makeCanvas(S, S);
  ctx.clearRect(0, 0, S, S);

  // Soft feathered oval mask so no hard rectangular border ever shows on the chin
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(256, 256, 224, 232, 0, 0, Math.PI * 2);
  ctx.clip();

  // Skin base
  const skin = ctx.createRadialGradient(256, 232, 28, 256, 256, 255);
  if (creepy) {
    skin.addColorStop(0, '#cdc6c8');
    skin.addColorStop(0.58, '#9f9499');
    skin.addColorStop(1, '#5d4f57');
  } else {
    skin.addColorStop(0, '#f0d6c8');
    skin.addColorStop(0.65, '#cfa798');
    skin.addColorStop(1, '#9f796c');
  }
  ctx.fillStyle = skin;
  ctx.fillRect(0, 0, S, S);

  // Subtle cheekbone blush or ghostly hollow shadows
  for (const bx of [158, 354]) {
    const blush = ctx.createRadialGradient(bx, 306, 6, bx, 306, creepy ? 68 : 54);
    if (creepy) {
      blush.addColorStop(0, 'rgba(35, 22, 34, 0.62)');
      blush.addColorStop(1, 'rgba(35, 22, 34, 0)');
    } else {
      blush.addColorStop(0, 'rgba(218, 96, 114, 0.28)');
      blush.addColorStop(1, 'rgba(218, 96, 114, 0)');
    }
    ctx.fillStyle = blush;
    ctx.fillRect(bx - 75, 230, 150, 150);
  }

  // Dark creeping veins across forehead & cheeks in horror mode
  if (creepy) {
    const rand = seededRand(666);
    const drawVein = (x0: number, y0: number, ang: number, len: number, width: number, depth: number) => {
      if (depth <= 0 || len < 10) return;
      const x1 = x0 + Math.cos(ang) * len;
      const y1 = y0 + Math.sin(ang) * len;
      ctx.strokeStyle = `rgba(42, 16, 28, ${0.26 + depth * 0.14})`;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(
        (x0 + x1) / 2 + (rand() - 0.5) * 18,
        (y0 + y1) / 2 + (rand() - 0.5) * 18,
        x1,
        y1
      );
      ctx.stroke();
      drawVein(x1, y1, ang + (rand() - 0.5) * 0.7, len * 0.68, width * 0.7, depth - 1);
      if (rand() > 0.45) {
        drawVein(x1, y1, ang + (rand() > 0.5 ? 0.65 : -0.65), len * 0.55, width * 0.6, depth - 1);
      }
    };
    drawVein(155, 240, 2.2, 34, 2.4, 3);
    drawVein(357, 240, 0.94, 34, 2.4, 3);
    drawVein(188, 222, -1.9, 28, 1.8, 2);
    drawVein(324, 222, -1.2, 28, 1.8, 2);
    drawVein(116, 175, 0.6, 30, 1.7, 2);
    drawVein(396, 175, 2.5, 30, 1.7, 2);
  }

  // Sculpted forehead bindi (cracked dark blood red in horror mode)
  ctx.fillStyle = creepy ? '#5c0712' : '#9c1728';
  ctx.beginPath();
  ctx.arc(256, 166, creepy ? 8.5 : 7.5, 0, Math.PI * 2);
  ctx.fill();
  if (creepy) {
    ctx.strokeStyle = 'rgba(70, 4, 12, 0.6)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(256, 174);
    ctx.lineTo(254, 198);
    ctx.stroke();
  }

  // Eyebrows (delicate natural arch vs twisted furious horror brow)
  ctx.strokeStyle = creepy ? '#120d14' : '#1b1418';
  ctx.lineWidth = creepy ? 10 : 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (creepy) {
    ctx.moveTo(126, 178);
    ctx.quadraticCurveTo(176, 148, 224, 196);
    ctx.moveTo(386, 178);
    ctx.quadraticCurveTo(336, 148, 288, 196);
  } else {
    ctx.moveTo(136, 196);
    ctx.quadraticCurveTo(182, 168, 226, 188);
    ctx.moveTo(376, 196);
    ctx.quadraticCurveTo(330, 168, 286, 188);
  }
  ctx.stroke();

  // Sunken dark bruised eye sockets in horror mode
  for (const ex of [184, 328]) {
    if (creepy) {
      const sock = ctx.createRadialGradient(ex, 226, 14, ex, 226, 62);
      sock.addColorStop(0, 'rgba(6, 3, 10, 0.96)');
      sock.addColorStop(0.55, 'rgba(26, 10, 22, 0.72)');
      sock.addColorStop(1, 'rgba(26, 10, 22, 0)');
      ctx.fillStyle = sock;
      ctx.beginPath();
      ctx.ellipse(ex, 228, 60, 48, 0, 0, Math.PI * 2);
      ctx.fill();

      // Smeared black kajal tears streaking down both cheeks
      for (const ox of [-14, 0, 16]) {
        const tear = ctx.createLinearGradient(ex + ox, 240, ex + ox * 1.15, 345);
        tear.addColorStop(0, 'rgba(8, 5, 10, 0.72)');
        tear.addColorStop(1, 'rgba(8, 5, 10, 0)');
        ctx.strokeStyle = tear;
        ctx.lineWidth = ox === 0 ? 9 : 4.5;
        ctx.beginPath();
        ctx.moveTo(ex + ox, 244);
        ctx.quadraticCurveTo(ex + ox + (ox === 0 ? -4 : 3), 292, ex + ox * 1.15, ox === 0 ? 356 : 326);
        ctx.stroke();
      }
    }

    // Eye shape: gorgeous dark almond vs wide staring MILKY-WHITE blank eyes!
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(ex, 226, creepy ? 34 : 32, creepy ? 25 : 20, 0, 0, Math.PI * 2);
    ctx.clip();

    if (creepy) {
      const sclera = ctx.createRadialGradient(ex, 224, 5, ex, 226, 36);
      sclera.addColorStop(0, '#f4fbff');
      sclera.addColorStop(0.68, '#d4e2ea');
      sclera.addColorStop(1, '#7a5e69');
      ctx.fillStyle = sclera;
      ctx.fillRect(ex - 40, 196, 80, 62);

      // Tiny bloodshot capillaries along outer eye edges (center stays terrifyingly blank white!)
      ctx.strokeStyle = 'rgba(165, 18, 28, 0.62)';
      ctx.lineWidth = 1.6;
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(ex + dir * 32, 224);
        ctx.lineTo(ex + dir * 18, 219);
        ctx.moveTo(ex + dir * 31, 232);
        ctx.lineTo(ex + dir * 20, 234);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#f6f8fc';
      ctx.fillRect(ex - 36, 200, 72, 52);

      ctx.fillStyle = '#251715';
      ctx.beginPath();
      ctx.arc(ex, 226, 15.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#060408';
      ctx.beginPath();
      ctx.arc(ex, 226, 8.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex + 5.5, 220, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Thick kajal eyeliner rim
    ctx.strokeStyle = '#0a070c';
    ctx.lineWidth = creepy ? 8 : 6.5;
    ctx.beginPath();
    ctx.ellipse(ex, 226, creepy ? 35 : 33, creepy ? 26 : 21, 0, Math.PI * 1.04, Math.PI * 1.96);
    ctx.stroke();
    if (creepy) {
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.ellipse(ex, 226, 34, 25, 0, Math.PI * 0.1, Math.PI * 0.9);
      ctx.stroke();
    }
  }

  // Soft seamlessly faded nose bridge & nostrils (zero rectangular edge!)
  const noseBridge = ctx.createRadialGradient(256, 266, 4, 256, 266, 40);
  noseBridge.addColorStop(0, creepy ? 'rgba(225, 222, 232, 0.22)' : 'rgba(255, 238, 228, 0.26)');
  noseBridge.addColorStop(0.65, creepy ? 'rgba(60, 44, 52, 0.14)' : 'rgba(130, 86, 78, 0.12)');
  noseBridge.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = noseBridge;
  ctx.beginPath();
  ctx.ellipse(256, 266, 18, 42, 0, 0, Math.PI * 2);
  ctx.fill();

  const noseTip = ctx.createRadialGradient(256, 294, 4, 256, 294, 24);
  noseTip.addColorStop(0, creepy ? 'rgba(42, 28, 38, 0.42)' : 'rgba(120, 74, 68, 0.24)');
  noseTip.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = noseTip;
  ctx.fillRect(228, 270, 56, 48);

  // Subtle dark nostrils
  ctx.fillStyle = creepy ? '#140910' : 'rgba(68, 36, 34, 0.55)';
  ctx.beginPath();
  ctx.ellipse(244, 300, 7.5, creepy ? 6.2 : 4.2, 0.25, 0, Math.PI * 2);
  ctx.ellipse(268, 300, 7.5, creepy ? 6.2 : 4.2, -0.25, 0, Math.PI * 2);
  ctx.fill();

  // Mouth: soft serene smile vs unhinged gaping horror grin packed with sharp jagged teeth!
  if (creepy) {
    // Stretched dark cracked smile extending almost ear to ear
    ctx.fillStyle = '#090205';
    ctx.beginPath();
    ctx.moveTo(148, 342);
    ctx.quadraticCurveTo(256, 382, 364, 342);
    ctx.quadraticCurveTo(256, 466, 148, 342);
    ctx.closePath();
    ctx.fill();

    // Jagged blood-stained upper & lower teeth rows painted behind 3D fangs
    ctx.save();
    ctx.clip();
    const drawTeethRow = (isUpper: boolean) => {
      const count = 11;
      for (let i = 0; i < count; i++) {
        const u = i / (count - 1);
        const x = 160 + u * 192;
        const arch = Math.sin(u * Math.PI);
        const baseY = isUpper ? 344 + arch * 18 : 422 - arch * 6;
        const toothH = (isUpper ? 26 : 22) * (0.65 + 0.55 * arch) + (i === 2 || i === 8 ? 10 : 0);
        ctx.fillStyle = i % 3 === 0 ? '#d8ceb0' : '#ece7d5';
        ctx.strokeStyle = '#3d1512';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - 10, baseY);
        ctx.lineTo(x + (i % 2 === 0 ? 1 : -1), isUpper ? baseY + toothH : baseY - toothH);
        ctx.lineTo(x + 10, baseY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    };
    drawTeethRow(true);
    drawTeethRow(false);
    ctx.restore();

    // Cracked dark crimson lip rim + torn mouth-corner scars
    ctx.strokeStyle = '#5e0610';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(146, 342);
    ctx.quadraticCurveTo(256, 382, 366, 342);
    ctx.moveTo(146, 342);
    ctx.quadraticCurveTo(256, 468, 366, 342);
    ctx.stroke();

    // Blood streaks dripping from corners of mouth down chin
    ctx.strokeStyle = 'rgba(135, 8, 16, 0.85)';
    ctx.lineCap = 'round';
    for (const [bx, len, lw] of [[156, 62, 6], [170, 38, 3.5], [354, 70, 6.5], [336, 44, 3.5]] as const) {
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(bx, 352);
      ctx.quadraticCurveTo(bx + 3, 352 + len * 0.55, bx - 2, 352 + len);
      ctx.stroke();
    }
  } else {
    // Graceful soft Indian rose lips
    ctx.fillStyle = '#9c2d3e';
    ctx.beginPath();
    ctx.moveTo(214, 364);
    ctx.quadraticCurveTo(256, 392, 298, 364);
    ctx.quadraticCurveTo(256, 348, 214, 364);
    ctx.fill();
    ctx.strokeStyle = 'rgba(65, 14, 24, 0.5)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(216, 364);
    ctx.quadraticCurveTo(256, 372, 296, 364);
    ctx.stroke();
  }

  ctx.restore();

  // Smooth wide radial alpha feather so face melts invisibly into 3D skull
  ctx.globalCompositeOperation = 'destination-in';
  const mask = ctx.createRadialGradient(256, 256, 155, 256, 256, 232);
  mask.addColorStop(0, 'rgba(0,0,0,1)');
  mask.addColorStop(0.7, 'rgba(0,0,0,0.88)');
  mask.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, S, S);
  ctx.globalCompositeOperation = 'source-over';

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
