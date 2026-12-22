import * as THREE from 'three';
import {
  createGirlFaceTexture,
  createKurtaFabricTexture,
  createSoftShadowTexture,
} from './textures';

export interface GhostGirlRig {
  group: THREE.Group;
  hairFlyingGroup: THREE.Group;
  hairLocks: Array<{ mesh: THREE.Mesh; baseRotZ: number; baseRotX: number; phase: number; liftFactor: number }>;
  dupattaTail: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  headGroup: THREE.Group;
  setCreepy: (creepy: boolean) => void;
  setHoverHeight: (yOffset: number, time: number, windBoost?: number) => void;
  dispose: () => void;
}

export interface ProtagonistRig {
  group: THREE.Group;
  noteMesh: THREE.Mesh;
  dispose: () => void;
}

/**
 * Helper to create a curved tapered 3D hair tendril along a CatmullRomCurve3
 * so hair flows organically in zero gravity instead of looking like stiff rods.
 */
function buildTaperedStrandGeometry(
  points: THREE.Vector3[],
  baseRadius: number,
  tubularSegments = 18,
  radialSegments = 7
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const p = curve.getPointAt(t);
    // Slight fullness near root, tapering cleanly to a wispy point at tip
    const r = baseRadius * Math.max(0.08, Math.pow(1 - t, 0.72));
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = Math.cos(v);
      positions.push(
        p.x + r * (cos * N.x + sin * B.x),
        p.y + r * (cos * N.y + sin * B.y),
        p.z + r * (cos * N.z + sin * B.z)
      );
      uvs.push(j / radialSegments, t);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + j + 1;
      const d = i * stride + j + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper to create a pleated wavy flared kurta skirt with natural cloth folds.
 */
function buildPleatedSkirtGeometry(): THREE.BufferGeometry {
  const radialSegs = 48;
  const heightSegs = 16;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let yIdx = 0; yIdx <= heightSegs; yIdx++) {
    const v = yIdx / heightSegs; // 0 = hem, 1 = waist
    const y = 0.14 + v * 0.84;
    const baseR = THREE.MathUtils.lerp(0.285, 0.125, Math.pow(v, 0.85));
    const waveAmp = (1 - v) * 0.022;
    for (let rIdx = 0; rIdx <= radialSegs; rIdx++) {
      const u = rIdx / radialSegs;
      const theta = u * Math.PI * 2;
      const pleat = Math.sin(theta * 9) * waveAmp + Math.cos(theta * 5 + v * 1.4) * waveAmp * 0.45;
      const r = baseR + pleat;
      positions.push(Math.cos(theta) * r, y, Math.sin(theta) * r);
      uvs.push(u * 2, 1 - v);
    }
  }

  const stride = radialSegs + 1;
  for (let yIdx = 0; yIdx < heightSegs; yIdx++) {
    for (let rIdx = 0; rIdx < radialSegs; rIdx++) {
      const a = yIdx * stride + rIdx;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the detailed "Anjaan Ladki" (ghost girl) in a pleated crimson silk
 * kurta with gold zari border, non-clipping flowing dupatta, bare floating feet
 * with soft shadow & payal, elongated fingers, flying zero-gravity hair,
 * milky-white blank glowing eyes, smeared kajal tears, and 3D protruding fangs.
 */
export function buildGhostGirl(): GhostGirlRig {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const trackG = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackM = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const sereneFaceTex = createGirlFaceTexture(false);
  const creepyFaceTex = createGirlFaceTexture(true);
  const kurtaTex = createKurtaFabricTexture();
  const shadowTex = createSoftShadowTexture();
  disposables.push(sereneFaceTex, creepyFaceTex, kurtaTex, shadowTex);

  const skinMat = trackM(
    new THREE.MeshStandardMaterial({ color: 0xe2c3b7, roughness: 0.68, metalness: 0.02 })
  );
  const dressMat = trackM(
    new THREE.MeshStandardMaterial({
      map: kurtaTex,
      roughness: 0.78,
      metalness: 0.05,
      side: THREE.DoubleSide,
    })
  );
  const dupattaMat = trackM(
    new THREE.MeshStandardMaterial({
      color: 0x911428,
      roughness: 0.64,
      metalness: 0.04,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
    })
  );
  const goldMat = trackM(
    new THREE.MeshStandardMaterial({ color: 0xd9ad52, roughness: 0.24, metalness: 0.9 })
  );
  const hairMat = trackM(
    new THREE.MeshStandardMaterial({ color: 0x09080c, roughness: 0.92, metalness: 0.03 })
  );
  const toothMat = trackM(
    new THREE.MeshStandardMaterial({ color: 0xebe4ce, roughness: 0.34, metalness: 0.06 })
  );
  const glowingEyeMat = trackM(
    new THREE.MeshStandardMaterial({
      color: 0xf4fbff,
      emissive: 0xd8f0ff,
      emissiveIntensity: 0.95,
      roughness: 0.14,
      metalness: 0.02,
      transparent: true,
      opacity: 0.92,
    })
  );
  const shadowBlobMat = trackM(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    })
  );

  // Soft radial floor shadow to visually sell hovering bare feet without hard circle edge
  const floorShadow = new THREE.Mesh(trackG(new THREE.PlaneGeometry(0.76, 0.76)), shadowBlobMat);
  floorShadow.rotation.x = -Math.PI / 2;
  floorShadow.position.y = 0.008;
  group.add(floorShadow);

  const body = new THREE.Group();
  group.add(body);

  // Bare ankles, payal anklets & sculpted rounded feet hovering clearly above the floor
  for (const fx of [-0.072, 0.072]) {
    const ankle = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.029, 0.023, 0.19, 14)), skinMat);
    ankle.position.set(fx, 0.115, 0);
    body.add(ankle);

    const anklet = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.027, 0.0045, 8, 18)), goldMat);
    anklet.rotation.x = Math.PI / 2;
    anklet.position.set(fx, 0.065, 0);
    body.add(anklet);

    const foot = new THREE.Mesh(trackG(new THREE.CapsuleGeometry(0.022, 0.095, 6, 12)), skinMat);
    foot.rotation.x = Math.PI / 2 + 0.16; // Slightly pointed downward like hanging lifelessly in mid-air
    foot.scale.set(1.12, 1.0, 0.72);
    foot.position.set(fx, 0.016, 0.044);
    body.add(foot);
  }

  // Pleated wavy crimson silk kurta skirt
  const skirt = new THREE.Mesh(trackG(buildPleatedSkirtGeometry()), dressMat);
  body.add(skirt);

  // Fitted upper torso / bodice
  const torsoPoints = [
    new THREE.Vector2(0.125, 0.97),
    new THREE.Vector2(0.145, 1.12),
    new THREE.Vector2(0.162, 1.24),
    new THREE.Vector2(0.124, 1.33),
    new THREE.Vector2(0.056, 1.365),
  ];
  const torso = new THREE.Mesh(trackG(new THREE.LatheGeometry(torsoPoints, 28)), dressMat);
  body.add(torso);

  // Subtle gold zari waist sash hiding torso/skirt join cleanly
  const waistSash = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.132, 0.011, 10, 32)), goldMat);
  waistSash.rotation.x = Math.PI / 2;
  waistSash.position.y = 0.975;
  body.add(waistSash);

  // Gold neckline collar trim
  const collarTrim = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.072, 0.006, 8, 24)), goldMat);
  collarTrim.rotation.x = Math.PI / 2;
  collarTrim.position.y = 1.34;
  body.add(collarTrim);

  // Delicate translucent silk dupatta ribbon draped cleanly outside left shoulder
  const drapeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.185, 0.96, -0.14),
    new THREE.Vector3(-0.17, 1.23, -0.095),
    new THREE.Vector3(-0.115, 1.355, 0.0),
    new THREE.Vector3(-0.04, 1.255, 0.168),
    new THREE.Vector3(0.08, 1.075, 0.164),
    new THREE.Vector3(0.162, 0.945, 0.02),
  ]);
  const ribbonFrames = drapeCurve.computeFrenetFrames(24, false);
  const rPos: number[] = [];
  const rIdx: number[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const p = drapeCurve.getPointAt(t);
    const halfW = 0.052 + Math.sin(t * Math.PI) * 0.026;
    const sideVec = ribbonFrames.normals[i];
    // Spread ribbon flat tangent to chest contour so it reads as delicate silk cloth
    rPos.push(p.x - sideVec.x * halfW * 0.85, p.y - sideVec.y * 0.015, p.z - 0.008);
    rPos.push(p.x + sideVec.x * halfW * 0.85, p.y + sideVec.y * 0.015, p.z + 0.012);
    if (i < 24) {
      const a = i * 2;
      rIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const drapeGeo = new THREE.BufferGeometry();
  drapeGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
  drapeGeo.setIndex(rIdx);
  drapeGeo.computeVertexNormals();
  const dupattaDrape = new THREE.Mesh(trackG(drapeGeo), dupattaMat);
  body.add(dupattaDrape);

  // Flowing curved dupatta tail behind left shoulder with softly tapered ends
  const tailGeo = new THREE.PlaneGeometry(0.22, 0.72, 4, 12);
  const tPos = tailGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < tPos.count; i++) {
    const ty = tPos.getY(i);
    const norm = (0.36 - ty) / 0.72; // 0 at shoulder, 1 at trailing tip
    const pinch = Math.sin(norm * Math.PI * 0.92 + 0.15);
    tPos.setZ(i, -Math.sin(norm * Math.PI * 1.15) * 0.12 - norm * 0.09);
    tPos.setX(i, tPos.getX(i) * (0.45 + pinch * 0.72));
  }
  tailGeo.computeVertexNormals();
  const dupattaTail = new THREE.Mesh(trackG(tailGeo), dupattaMat);
  dupattaTail.position.set(-0.21, 0.94, -0.22);
  dupattaTail.rotation.y = 0.28;
  dupattaTail.rotation.z = 0.14;
  body.add(dupattaTail);

  // Sculpted arms with bangles and eerie elongated fingers
  const fingersGroups: THREE.Group[] = [];
  const buildArm = (side: -1 | 1): THREE.Group => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.168, 1.275, 0);

    const shoulder = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.048, 14, 14)), dressMat);
    armPivot.add(shoulder);

    const sleeve = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.043, 0.036, 0.23, 14)), dressMat);
    sleeve.position.y = -0.115;
    armPivot.add(sleeve);

    const forearm = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.028, 0.021, 0.27, 14)), skinMat);
    forearm.position.y = -0.34;
    armPivot.add(forearm);

    for (let b = 0; b < 3; b++) {
      const bangle = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.025, 0.004, 6, 16)), goldMat);
      bangle.rotation.x = Math.PI / 2;
      bangle.position.y = -0.42 - b * 0.013;
      armPivot.add(bangle);
    }

    const palm = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.024, 10, 10)), skinMat);
    palm.scale.set(0.9, 1.15, 0.55);
    palm.position.y = -0.485;
    armPivot.add(palm);

    const fingers = new THREE.Group();
    fingers.position.y = -0.5;
    for (let f = -1.5; f <= 1.5; f += 1) {
      const len = f === -0.5 || f === 0.5 ? 0.044 : 0.036;
      const finger = new THREE.Mesh(trackG(new THREE.CapsuleGeometry(0.0042, len, 4, 6)), skinMat);
      finger.position.set(f * 0.011, -len * 0.5, 0.003);
      finger.rotation.z = f * 0.09;
      fingers.add(finger);
    }
    armPivot.add(fingers);
    fingersGroups.push(fingers);

    armPivot.rotation.z = side * 0.1;
    return armPivot;
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  body.add(leftArm, rightArm);

  // Graceful neck + slightly tilted haunted head
  const neck = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.039, 0.046, 0.12, 16)), skinMat);
  neck.position.y = 1.405;
  body.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.545, 0);
  body.add(headGroup);

  const skull = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.115, 32, 32)), skinMat);
  skull.scale.set(0.88, 1.06, 0.94);
  headGroup.add(skull);

  // Seamless 512x512 face wrap with feathered radial alpha border (zero chin seam, zero cone nose!)
  const faceMat = trackM(
    new THREE.MeshStandardMaterial({
      map: sereneFaceTex,
      roughness: 0.68,
      metalness: 0.02,
      transparent: true,
      depthWrite: false,
    })
  );
  const facePlane = new THREE.Mesh(
    trackG(new THREE.SphereGeometry(0.1165, 32, 32, Math.PI * 0.2, Math.PI * 0.6, Math.PI * 0.18, Math.PI * 0.64)),
    faceMat
  );
  facePlane.scale.set(0.89, 1.06, 0.95);
  headGroup.add(facePlane);

  // Subtle glowing milky-white 3D eye domes (visible ONLY in creepy mode so eyes pierce the dark!)
  const creepyEyesGroup = new THREE.Group();
  for (const ex of [-0.0273, 0.0273]) {
    const whiteEye = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.0115, 14, 14)), glowingEyeMat);
    whiteEye.scale.set(1.22, 0.92, 0.45);
    whiteEye.position.set(ex, 0.0147, 0.106);
    whiteEye.rotation.y = ex < 0 ? -0.22 : 0.22;
    creepyEyesGroup.add(whiteEye);
  }
  creepyEyesGroup.visible = false;
  headGroup.add(creepyEyesGroup);

  // 3D sharp protruding ivory fangs seated directly INSIDE the gaping dark mouth opening
  const creepyTeethGroup = new THREE.Group();
  const upperCount = 7;
  for (let i = 0; i < upperCount; i++) {
    const u = i / (upperCount - 1);
    const angle = (u - 0.5) * 0.86;
    const isFang = i === 1 || i === upperCount - 2;
    const len = isFang ? 0.015 : 0.0095;
    const tooth = new THREE.Mesh(
      trackG(new THREE.ConeGeometry(isFang ? 0.0036 : 0.003, len, 6)),
      toothMat
    );
    tooth.rotation.x = Math.PI + 0.26; // Base tucked inside dark mouth, sharp tip jutting outward & down
    tooth.position.set(
      Math.sin(angle) * 0.044,
      -0.056 + Math.pow(Math.abs(u - 0.5) * 2, 1.5) * 0.008,
      0.095 + Math.cos(angle) * 0.007
    );
    creepyTeethGroup.add(tooth);
  }
  const lowerCount = 5;
  for (let i = 0; i < lowerCount; i++) {
    const u = i / (lowerCount - 1);
    const angle = (u - 0.5) * 0.62;
    const len = 0.0085;
    const tooth = new THREE.Mesh(trackG(new THREE.ConeGeometry(0.0028, len, 6)), toothMat);
    tooth.rotation.x = 0.24; // Base tucked inside dark jaw, sharp tip jutting outward & up
    tooth.position.set(
      Math.sin(angle) * 0.036,
      -0.064 + Math.pow(Math.abs(u - 0.5) * 2, 1.5) * 0.005,
      0.093 + Math.cos(angle) * 0.006
    );
    creepyTeethGroup.add(tooth);
  }
  creepyTeethGroup.visible = false;
  headGroup.add(creepyTeethGroup);

  // Gold Jhumka earrings
  for (const ex of [-0.104, 0.104]) {
    const jhumka = new THREE.Mesh(trackG(new THREE.ConeGeometry(0.013, 0.03, 10)), goldMat);
    jhumka.position.set(ex, -0.036, -0.012);
    headGroup.add(jhumka);
  }

  // Matte scalp crown tilted back cleanly above bindi/eyebrows
  const hairCrown = new THREE.Mesh(
    trackG(new THREE.SphereGeometry(0.123, 28, 22, 0, Math.PI * 2, 0, Math.PI * 0.54)),
    hairMat
  );
  hairCrown.scale.set(0.95, 1.05, 1.0);
  hairCrown.position.set(0, 0.022, -0.014);
  hairCrown.rotation.x = -0.5;
  headGroup.add(hairCrown);

  // Full dark back skull volume blending roots of flying locks
  const hairBackCap = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.124, 24, 18)), hairMat);
  hairBackCap.scale.set(0.94, 1.04, 0.92);
  hairBackCap.position.set(0, -0.004, -0.035);
  headGroup.add(hairBackCap);

  // Flowing zero-gravity black hair system ("bal urta hua") kept strictly OUTSIDE cheeks/jaw
  const hairFlyingGroup = new THREE.Group();
  headGroup.add(hairFlyingGroup);
  const hairLocks: GhostGirlRig['hairLocks'] = [];

  for (const sx of [-1, 1]) {
    const bangCurve = [
      new THREE.Vector3(sx * 0.018, 0.118, 0.055),
      new THREE.Vector3(sx * 0.088, 0.072, 0.05),
      new THREE.Vector3(sx * 0.124, -0.025, 0.018),
      new THREE.Vector3(sx * 0.145, -0.17, -0.022),
      new THREE.Vector3(sx * 0.19, -0.32, -0.08),
    ];
    const bang = new THREE.Mesh(trackG(buildTaperedStrandGeometry(bangCurve, 0.024, 18, 7)), hairMat);
    hairFlyingGroup.add(bang);
    hairLocks.push({ mesh: bang, baseRotZ: 0, baseRotX: 0, phase: sx * 1.1, liftFactor: 0.95 });

    const wispy = [
      new THREE.Vector3(sx * 0.055, 0.102, 0.042),
      new THREE.Vector3(sx * 0.125, 0.015, 0.02),
      new THREE.Vector3(sx * 0.148, -0.12, -0.02),
      new THREE.Vector3(sx * 0.195, -0.26, -0.08),
    ];
    const wispyMesh = new THREE.Mesh(trackG(buildTaperedStrandGeometry(wispy, 0.012, 16, 6)), hairMat);
    hairFlyingGroup.add(wispyMesh);
    hairLocks.push({ mesh: wispyMesh, baseRotZ: 0, baseRotX: 0, phase: sx * 2.3, liftFactor: 1.1 });
  }

  // 16 graceful billowing S-curve hair locks fanning organically around shoulders & back
  for (let i = 0; i < 16; i++) {
    const u = i / 15;
    const angle = THREE.MathUtils.lerp(-Math.PI * 0.88, Math.PI * 0.88, u);
    const sx = Math.sin(angle);
    const sz = -Math.cos(angle);
    const rootX = sx * 0.108;
    const rootZ = sz * 0.09 - 0.028;
    const flare = 0.145 + (i % 3) * 0.045;
    const len = 0.42 + (i % 4) * 0.095;
    const swirl = Math.sin(i * 2.1) * 0.065;

    const pts = [
      new THREE.Vector3(rootX * 0.9, 0.02, rootZ * 0.88),
      new THREE.Vector3(rootX * 1.32, -0.1 + swirl * 0.4, rootZ * 1.2 - 0.04),
      new THREE.Vector3(sx * flare + swirl, -len * 0.56, sz * 0.19 - 0.095),
      new THREE.Vector3(sx * (flare + 0.095) - swirl * 0.8, -len, sz * 0.24 - 0.14),
    ];

    const strand = new THREE.Mesh(
      trackG(buildTaperedStrandGeometry(pts, 0.024 + (i % 2) * 0.008, 18, 7)),
      hairMat
    );
    hairFlyingGroup.add(strand);
    hairLocks.push({
      mesh: strand,
      baseRotZ: 0,
      baseRotX: 0,
      phase: i * 0.73,
      liftFactor: 0.7 + (i % 3) * 0.25,
    });
  }

  let isCreepyNow = false;

  return {
    group,
    hairFlyingGroup,
    hairLocks,
    dupattaTail,
    leftArm,
    rightArm,
    headGroup,
    setCreepy(creepy: boolean) {
      if (creepy === isCreepyNow) return;
      isCreepyNow = creepy;
      faceMat.map = creepy ? creepyFaceTex : sereneFaceTex;
      faceMat.needsUpdate = true;
      creepyEyesGroup.visible = creepy;
      creepyTeethGroup.visible = creepy;
      skinMat.color.setHex(creepy ? 0x7b6e76 : 0xd2a898);
      // Spread arms slightly wider like a spectral threat when creepy
      leftArm.rotation.z = creepy ? -0.22 : -0.1;
      rightArm.rotation.z = creepy ? 0.22 : 0.1;
      fingersGroups.forEach((fg) => {
        fg.scale.set(creepy ? 1.25 : 1.0, creepy ? 1.28 : 1.0, 1.0);
      });
    },
    setHoverHeight(yOffset: number, time: number, windBoost = 0) {
      body.position.y = yOffset + Math.sin(time * 2.2) * 0.018;
      const wind = (isCreepyNow ? 1.85 : 1.0) + windBoost;

      dupattaTail.rotation.z = 0.14 + Math.sin(time * 2.4) * 0.12 * wind;
      dupattaTail.rotation.x = Math.sin(time * 1.8) * 0.08 * wind;

      // Wild zero-gravity floating hair animation
      hairLocks.forEach((entry) => {
        const s = Math.sin(time * 2.1 * Math.min(1.5, wind) + entry.phase);
        const c = Math.cos(time * 1.55 + entry.phase * 1.3);
        entry.mesh.rotation.z = entry.baseRotZ + s * 0.095 * wind * entry.liftFactor;
        entry.mesh.rotation.x = entry.baseRotX + (isCreepyNow ? -0.12 * entry.liftFactor : 0) + c * 0.075 * wind;
      });

      // Uncanny crooked head tilt in horror mode
      headGroup.rotation.z = isCreepyNow
        ? 0.16 + Math.sin(time * 1.7) * 0.045
        : Math.sin(time * 1.1) * 0.02;
      headGroup.rotation.x = isCreepyNow ? -0.05 : 0;

      floorShadow.scale.setScalar(Math.max(0.7, 1.05 - yOffset * 0.85));
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}

/**
 * Builds the seated protagonist ("Main") passenger on the train bench
 * with rounded dark jacket, inner tee, backpack, smooth articulated seated legs,
 * and connected arms holding the warning paper note.
 */
export function buildProtagonist(noteTexture: THREE.Texture): ProtagonistRig {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const trackG = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackM = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const jacketMat = trackM(new THREE.MeshStandardMaterial({ color: 0x1a2538, roughness: 0.78 }));
  const teeMat = trackM(new THREE.MeshStandardMaterial({ color: 0x4b586a, roughness: 0.86 }));
  const pantsMat = trackM(new THREE.MeshStandardMaterial({ color: 0x111824, roughness: 0.88 }));
  const skinMat = trackM(new THREE.MeshStandardMaterial({ color: 0xc29379, roughness: 0.68 }));
  const hairMat = trackM(new THREE.MeshStandardMaterial({ color: 0x0f0d13, roughness: 0.8 }));
  const shoeMat = trackM(new THREE.MeshStandardMaterial({ color: 0x22252b, roughness: 0.62 }));

  for (const lx of [-0.105, 0.105]) {
    const thigh = new THREE.Mesh(trackG(new THREE.CapsuleGeometry(0.068, 0.29, 8, 12)), pantsMat);
    thigh.rotation.x = Math.PI / 2;
    thigh.position.set(lx, 0.525, 0.19);
    group.add(thigh);
    const calf = new THREE.Mesh(trackG(new THREE.CapsuleGeometry(0.056, 0.28, 8, 12)), pantsMat);
    calf.position.set(lx, 0.29, 0.34);
    group.add(calf);
    const shoe = new THREE.Mesh(trackG(new THREE.CapsuleGeometry(0.044, 0.11, 6, 12)), shoeMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.scale.set(1.15, 1.0, 0.82);
    shoe.position.set(lx, 0.042, 0.41);
    group.add(shoe);
  }

  const torso = new THREE.Mesh(trackG(new THREE.CapsuleGeometry(0.145, 0.28, 10, 18)), jacketMat);
  torso.scale.set(1.22, 1.0, 0.76);
  torso.position.set(0, 0.8, 0.02);
  torso.rotation.x = 0.08;
  group.add(torso);
  const innerTee = new THREE.Mesh(trackG(new THREE.PlaneGeometry(0.12, 0.34)), teeMat);
  innerTee.position.set(0, 0.82, 0.132);
  group.add(innerTee);

  const neck = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.05, 0.056, 0.09, 14)), skinMat);
  neck.position.set(0, 1.06, 0.04);
  group.add(neck);
  const head = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.115, 22, 22)), skinMat);
  head.scale.set(0.92, 1.04, 0.96);
  head.position.set(0, 1.19, 0.06);
  head.rotation.x = 0.12;
  group.add(head);
  const hair = new THREE.Mesh(
    trackG(new THREE.SphereGeometry(0.122, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.56)),
    hairMat
  );
  hair.position.set(0, 1.205, 0.048);
  hair.rotation.x = -0.25;
  group.add(hair);

  for (const side of [-1, 1]) {
    const shoulder = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.056, 12, 12)), jacketMat);
    shoulder.position.set(side * 0.19, 0.96, 0.03);
    group.add(shoulder);
    const upperArm = new THREE.Mesh(trackG(new THREE.CapsuleGeometry(0.045, 0.18, 6, 12)), jacketMat);
    upperArm.position.set(side * 0.195, 0.84, 0.07);
    upperArm.rotation.x = 0.28;
    group.add(upperArm);
    const forearm = new THREE.Mesh(trackG(new THREE.CapsuleGeometry(0.036, 0.2, 6, 12)), jacketMat);
    forearm.position.set(side * 0.165, 0.77, 0.22);
    forearm.rotation.x = Math.PI * 0.44;
    forearm.rotation.z = side * 0.22;
    group.add(forearm);
    const hand = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.034, 12, 12)), skinMat);
    hand.position.set(side * 0.125, 0.79, 0.35);
    group.add(hand);
  }

  const noteMat = trackM(
    new THREE.MeshStandardMaterial({
      map: noteTexture,
      roughness: 0.88,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );
  const noteMesh = new THREE.Mesh(trackG(new THREE.PlaneGeometry(0.24, 0.3)), noteMat);
  noteMesh.position.set(0, 0.86, 0.39);
  noteMesh.rotation.x = -0.35;
  group.add(noteMesh);

  const packMat = trackM(new THREE.MeshStandardMaterial({ color: 0x22252d, roughness: 0.85 }));
  const pack = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.24, 0.32, 0.16)), packMat);
  pack.position.set(-0.34, 0.63, 0.04);
  pack.rotation.y = 0.25;
  group.add(pack);

  return {
    group,
    noteMesh,
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
