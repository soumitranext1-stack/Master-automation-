import * as THREE from 'three';
import { createGirlFaceTexture } from './textures';

export interface GhostGirlRig {
  group: THREE.Group;
  hairBackLocks: THREE.Mesh[];
  dupattaTail: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  headGroup: THREE.Group;
  setCreepy: (creepy: boolean) => void;
  setHoverHeight: (yOffset: number, time: number) => void;
  dispose: () => void;
}

export interface ProtagonistRig {
  group: THREE.Group;
  noteMesh: THREE.Mesh;
  dispose: () => void;
}

/**
 * Builds the detailed stylized "Anjaan Ladki" (ghost girl) in a flowing
 * crimson traditional kurta/dupatta with gold border, bangles, jhumkas,
 * layered jet-black hair, bare feet floating above the floor, and dual
 * serene/horror face textures.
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
  disposables.push(sereneFaceTex, creepyFaceTex);

  const skinMat = trackM(
    new THREE.MeshStandardMaterial({ color: 0xe2c3b7, roughness: 0.62, metalness: 0.04 })
  );
  const dressMat = trackM(
    new THREE.MeshStandardMaterial({ color: 0x7b1424, roughness: 0.72, metalness: 0.08, side: THREE.DoubleSide })
  );
  const dupattaMat = trackM(
    new THREE.MeshStandardMaterial({
      color: 0xa61c30,
      roughness: 0.58,
      metalness: 0.06,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    })
  );
  const goldMat = trackM(
    new THREE.MeshStandardMaterial({ color: 0xd9ad52, roughness: 0.22, metalness: 0.9 })
  );
  const hairMat = trackM(
    new THREE.MeshStandardMaterial({ color: 0x0d0b11, roughness: 0.72, metalness: 0.06 })
  );
  const shadowBlobMat = trackM(
    new THREE.MeshBasicMaterial({
      color: 0x020306,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    })
  );

  // Subtle floor shadow offset to visually sell that her feet float above the floor
  const floorShadow = new THREE.Mesh(trackG(new THREE.CircleGeometry(0.28, 28)), shadowBlobMat);
  floorShadow.rotation.x = -Math.PI / 2;
  floorShadow.position.y = 0.012;
  group.add(floorShadow);

  const body = new THREE.Group();
  group.add(body);

  // Bare delicate ankles and sculpted rounded feet clearly visible beneath hem (hovering above floor!)
  for (const fx of [-0.072, 0.072]) {
    const ankle = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.03, 0.024, 0.18, 14)), skinMat);
    ankle.position.set(fx, 0.11, 0);
    body.add(ankle);

    // Delicate gold anklet (payal)
    const anklet = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.028, 0.0045, 8, 18)), goldMat);
    anklet.rotation.x = Math.PI / 2;
    anklet.position.set(fx, 0.068, 0);
    body.add(anklet);

    const foot = new THREE.Mesh(trackG(new THREE.CapsuleGeometry(0.024, 0.095, 6, 12)), skinMat);
    foot.rotation.x = Math.PI / 2;
    foot.scale.set(1.15, 1.0, 0.72);
    foot.position.set(fx, 0.02, 0.044);
    body.add(foot);
  }

  // Flowing flared long kurta/skirt via LatheGeometry
  const skirtPoints = [
    new THREE.Vector2(0.27, 0.14),
    new THREE.Vector2(0.24, 0.34),
    new THREE.Vector2(0.19, 0.62),
    new THREE.Vector2(0.14, 0.88),
    new THREE.Vector2(0.125, 0.98),
  ];
  const skirt = new THREE.Mesh(trackG(new THREE.LatheGeometry(skirtPoints, 32)), dressMat);
  body.add(skirt);

  // Decorative gold zari border at skirt hem
  const hemBorder = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.268, 0.011, 8, 36)), goldMat);
  hemBorder.rotation.x = Math.PI / 2;
  hemBorder.position.y = 0.15;
  body.add(hemBorder);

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

  // Gold neckline collar trim
  const collarTrim = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.072, 0.008, 8, 24)), goldMat);
  collarTrim.rotation.x = Math.PI / 2;
  collarTrim.position.y = 1.34;
  body.add(collarTrim);

  // Draped diagonal dupatta shawl tucked smoothly across chest & shoulder
  const dupattaFront = new THREE.Mesh(trackG(new THREE.CapsuleGeometry(0.048, 0.25, 6, 12)), dupattaMat);
  dupattaFront.position.set(0.01, 1.17, 0.12);
  dupattaFront.scale.set(1.0, 1.0, 0.45);
  dupattaFront.rotation.z = -0.82;
  body.add(dupattaFront);

  const dupattaTail = new THREE.Mesh(trackG(new THREE.PlaneGeometry(0.22, 0.72, 1, 6)), dupattaMat);
  dupattaTail.position.set(-0.18, 0.95, -0.07);
  dupattaTail.rotation.y = 0.35;
  dupattaTail.rotation.z = 0.1;
  body.add(dupattaTail);

  // Graceful sculpted arms with rounded shoulders & golden bangles
  const buildArm = (side: -1 | 1): THREE.Group => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.165, 1.275, 0);

    const shoulder = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.048, 14, 14)), dressMat);
    armPivot.add(shoulder);

    const sleeve = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.043, 0.036, 0.23, 14)), dressMat);
    sleeve.position.y = -0.115;
    armPivot.add(sleeve);

    const forearm = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.03, 0.023, 0.26, 14)), skinMat);
    forearm.position.y = -0.34;
    armPivot.add(forearm);

    for (let b = 0; b < 3; b++) {
      const bangle = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.027, 0.004, 6, 16)), goldMat);
      bangle.rotation.x = Math.PI / 2;
      bangle.position.y = -0.41 - b * 0.013;
      armPivot.add(bangle);
    }

    const hand = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.028, 12, 12)), skinMat);
    hand.scale.set(0.85, 1.3, 0.6);
    hand.position.y = -0.49;
    armPivot.add(hand);

    armPivot.rotation.z = side * 0.09;
    return armPivot;
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  body.add(leftArm, rightArm);

  // Neck + Sculpted Head
  const neck = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.042, 0.048, 0.11, 16)), skinMat);
  neck.position.y = 1.4;
  body.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.54, 0);
  body.add(headGroup);

  const skull = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.115, 28, 28)), skinMat);
  skull.scale.set(0.88, 1.06, 0.94);
  headGroup.add(skull);

  // Dedicated front face plate slightly curved over the skull for sharp eyes/bindi/smile
  const faceMat = trackM(
    new THREE.MeshStandardMaterial({
      map: sereneFaceTex,
      roughness: 0.66,
      metalness: 0.01,
      transparent: true,
    })
  );
  const facePlane = new THREE.Mesh(
    trackG(new THREE.SphereGeometry(0.1165, 26, 26, Math.PI * 0.22, Math.PI * 0.56, Math.PI * 0.22, Math.PI * 0.56)),
    faceMat
  );
  facePlane.rotation.y = 0;
  facePlane.scale.set(0.89, 1.06, 0.95);
  headGroup.add(facePlane);

  // Delicate sculpted nose contour
  const nose = new THREE.Mesh(trackG(new THREE.ConeGeometry(0.013, 0.036, 10)), skinMat);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, -0.008, 0.112);
  headGroup.add(nose);

  // Gold Jhumka earrings
  for (const ex of [-0.104, 0.104]) {
    const jhumka = new THREE.Mesh(trackG(new THREE.ConeGeometry(0.014, 0.032, 10)), goldMat);
    jhumka.position.set(ex, -0.032, -0.012);
    headGroup.add(jhumka);
  }

  // Smooth rounded hair crown tilted backward above forehead so bindi & eyes remain clear
  const hairCrown = new THREE.Mesh(
    trackG(new THREE.SphereGeometry(0.125, 26, 20, 0, Math.PI * 2, 0, Math.PI * 0.56)),
    hairMat
  );
  hairCrown.scale.set(0.95, 1.06, 1.01);
  hairCrown.position.set(0, 0.016, -0.01);
  hairCrown.rotation.x = -0.44;
  headGroup.add(hairCrown);

  // Full soft back hair volume blending seamlessly behind skull into long locks
  const hairBackCap = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.122, 22, 18)), hairMat);
  hairBackCap.scale.set(0.92, 1.02, 0.88);
  hairBackCap.position.set(0, -0.01, -0.032);
  headGroup.add(hairBackCap);

  // Rounded flowing side hair strands tucked seamlessly inside the crown (never flat-topped cylinders)
  for (const sx of [-1, 1]) {
    const strand = new THREE.Mesh(trackG(new THREE.CapsuleGeometry(0.026, 0.28, 8, 12)), hairMat);
    strand.position.set(sx * 0.095, -0.1, 0.018);
    strand.rotation.z = sx * 0.08;
    strand.rotation.x = 0.05;
    strand.scale.set(0.85, 1.0, 1.25);
    headGroup.add(strand);

    const innerStrand = new THREE.Mesh(trackG(new THREE.CapsuleGeometry(0.021, 0.22, 8, 12)), hairMat);
    innerStrand.position.set(sx * 0.072, 0.01, 0.056);
    innerStrand.rotation.z = sx * 0.48;
    innerStrand.scale.set(1.0, 0.65, 0.72);
    headGroup.add(innerStrand);
  }

  // 7 cascading rounded back hair locks that sway eerily as she floats
  const hairBackLocks: THREE.Mesh[] = [];
  for (let i = -3; i <= 3; i++) {
    const lockLen = 0.56 - Math.abs(i) * 0.045;
    const lock = new THREE.Mesh(trackG(new THREE.CapsuleGeometry(0.028, lockLen, 6, 10)), hairMat);
    lock.position.set(i * 0.032, -0.25, -0.088 + Math.abs(i) * 0.008);
    lock.rotation.x = 0.06;
    headGroup.add(lock);
    hairBackLocks.push(lock);
  }

  let isCreepyNow = false;

  return {
    group,
    hairBackLocks,
    dupattaTail,
    leftArm,
    rightArm,
    headGroup,
    setCreepy(creepy: boolean) {
      if (creepy === isCreepyNow) return;
      isCreepyNow = creepy;
      faceMat.map = creepy ? creepyFaceTex : sereneFaceTex;
      faceMat.needsUpdate = true;
      skinMat.color.setHex(creepy ? 0xd4c3c4 : 0xe2c3b7);
    },
    setHoverHeight(yOffset: number, time: number) {
      body.position.y = yOffset + Math.sin(time * 2.2) * 0.016;
      dupattaTail.rotation.z = 0.1 + Math.sin(time * 1.9) * 0.08;
      hairBackLocks.forEach((lock, idx) => {
        lock.rotation.z = Math.sin(time * 1.7 + idx * 0.55) * 0.055;
      });
      headGroup.rotation.z = isCreepyNow ? 0.11 + Math.sin(time * 1.3) * 0.035 : Math.sin(time * 1.1) * 0.02;
      floorShadow.scale.setScalar(Math.max(0.7, 1.0 - yOffset * 0.8));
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

  const jacketMat = trackM(new THREE.MeshStandardMaterial({ color: 0x1e2b40, roughness: 0.78 }));
  const teeMat = trackM(new THREE.MeshStandardMaterial({ color: 0x526072, roughness: 0.85 }));
  const pantsMat = trackM(new THREE.MeshStandardMaterial({ color: 0x131b29, roughness: 0.86 }));
  const skinMat = trackM(new THREE.MeshStandardMaterial({ color: 0xc29379, roughness: 0.68 }));
  const hairMat = trackM(new THREE.MeshStandardMaterial({ color: 0x100e14, roughness: 0.76 }));
  const shoeMat = trackM(new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.62 }));

  // Smooth seated thighs, knees, calves & rounded shoes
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

  // Rounded jacket torso + collar
  const torso = new THREE.Mesh(trackG(new THREE.CapsuleGeometry(0.145, 0.28, 10, 18)), jacketMat);
  torso.scale.set(1.22, 1.0, 0.76);
  torso.position.set(0, 0.8, 0.02);
  group.add(torso);
  const innerTee = new THREE.Mesh(trackG(new THREE.PlaneGeometry(0.12, 0.34)), teeMat);
  innerTee.position.set(0, 0.82, 0.132);
  group.add(innerTee);

  // Head + Hair
  const neck = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.05, 0.056, 0.09, 14)), skinMat);
  neck.position.set(0, 1.06, 0.03);
  group.add(neck);
  const head = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.115, 22, 22)), skinMat);
  head.scale.set(0.92, 1.04, 0.96);
  head.position.set(0, 1.19, 0.04);
  group.add(head);
  const hair = new THREE.Mesh(
    trackG(new THREE.SphereGeometry(0.122, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.56)),
    hairMat
  );
  hair.position.set(0, 1.205, 0.028);
  hair.rotation.x = -0.35;
  group.add(hair);

  // Connected rounded upper arm + forearm + hands resting forward
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.056, 12, 12)), jacketMat);
    shoulder.position.set(side * 0.19, 0.96, 0.02);
    group.add(shoulder);
    const upperArm = new THREE.Mesh(trackG(new THREE.CapsuleGeometry(0.045, 0.18, 6, 12)), jacketMat);
    upperArm.position.set(side * 0.195, 0.84, 0.06);
    upperArm.rotation.x = 0.25;
    group.add(upperArm);
    const forearm = new THREE.Mesh(trackG(new THREE.CapsuleGeometry(0.036, 0.2, 6, 12)), jacketMat);
    forearm.position.set(side * 0.165, 0.77, 0.21);
    forearm.rotation.x = Math.PI * 0.44;
    forearm.rotation.z = side * 0.22;
    group.add(forearm);
    const hand = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.034, 12, 12)), skinMat);
    hand.position.set(side * 0.125, 0.79, 0.34);
    group.add(hand);
  }

  // Folded warning paper note held up gently between both hands
  const noteMat = trackM(
    new THREE.MeshStandardMaterial({
      map: noteTexture,
      roughness: 0.88,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );
  const noteMesh = new THREE.Mesh(trackG(new THREE.PlaneGeometry(0.24, 0.3)), noteMat);
  noteMesh.position.set(0, 0.86, 0.38);
  noteMesh.rotation.x = -0.35;
  group.add(noteMesh);

  // Commuter backpack placed cleanly beside him on the bench
  const packMat = trackM(new THREE.MeshStandardMaterial({ color: 0x262932, roughness: 0.85 }));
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
