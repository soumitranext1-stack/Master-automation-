import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChaabiShot } from '../types/chaabi';
import { buildGhostGirl, buildProtagonist, GhostGirlRig, ProtagonistRig } from './characters';
import {
  createNightForestStripTexture,
  createSeatFabricTexture,
  createSpeakerGrilleTexture,
  createTrainDisplayTexture,
  createTrainFloorTexture,
  createTrainWallTexture,
  createWarningNoteBackTexture,
  createWarningNoteTexture,
} from './textures';

export interface CameraKeyframe {
  fromPos: [number, number, number];
  toPos: [number, number, number];
  fromLook: [number, number, number];
  toLook: [number, number, number];
  fov?: number;
}

/**
 * All camera positions stay strictly inside the open train aisle (x in [-0.75, 0.75],
 * y in [0.18, 2.05], z in [-5.8, 5.2]) to prevent wall or seat clipping.
 * turn_around uses a dedicated steady-position 180-degree yaw rotation instead of lookAt lerp.
 */
const SHOT_CAMERAS: Record<Exclude<ChaabiShot, 'turn_around'>, CameraKeyframe> = {
  train_hook: {
    fromPos: [0.0, 1.48, 3.8],
    toPos: [0.0, 1.44, 1.85],
    fromLook: [0.0, 1.32, -6.2],
    toLook: [0.0, 1.28, -6.2],
    fov: 54,
  },
  coach_wide: {
    fromPos: [0.58, 1.56, 2.8],
    toPos: [-0.35, 1.5, 1.4],
    fromLook: [-0.4, 1.2, -4.8],
    toLook: [0.3, 1.25, -5.8],
    fov: 56,
  },
  lights_off: {
    fromPos: [0.0, 1.48, 1.8],
    toPos: [0.0, 1.46, 0.9],
    fromLook: [0.0, 1.35, -6.2],
    toLook: [0.0, 1.35, -6.2],
    fov: 54,
  },
  lights_back: {
    fromPos: [0.22, 1.42, 0.85],
    toPos: [0.42, 1.16, 0.25],
    fromLook: [0.95, 0.75, -0.55],
    toLook: [1.02, 0.56, -0.55],
    fov: 48,
  },
  note_closeup: {
    fromPos: [0.45, 0.92, -0.52],
    toPos: [0.68, 0.68, -0.54],
    fromLook: [1.02, 0.52, -0.54],
    toLook: [1.04, 0.49, -0.54],
    fov: 42,
  },
  note_read: {
    fromPos: [-0.2, 1.04, -0.14],
    toPos: [-0.3, 0.98, -0.34],
    fromLook: [-0.74, 0.86, -0.53],
    toLook: [-0.74, 0.86, -0.53],
    fov: 40,
  },
  train_brake: {
    fromPos: [0.0, 1.46, 2.2],
    toPos: [0.0, 1.42, 0.4],
    fromLook: [0.0, 1.38, -6.4],
    toLook: [0.0, 1.38, -6.4],
    fov: 58,
  },
  speaker_intercom: {
    fromPos: [0.28, 1.88, -3.1],
    toPos: [0.35, 2.02, -4.4],
    fromLook: [0.75, 2.18, -6.15],
    toLook: [0.75, 2.2, -6.18],
    fov: 44,
  },
  door_slide_shot: {
    fromPos: [0.0, 1.44, -2.5],
    toPos: [0.0, 1.44, -3.6],
    fromLook: [0.0, 1.25, -6.45],
    toLook: [0.0, 1.25, -6.45],
    fov: 50,
  },
  girl_enter: {
    fromPos: [0.0, 1.42, -2.1],
    toPos: [0.0, 1.38, -2.75],
    fromLook: [0.0, 1.28, -5.6],
    toLook: [0.0, 1.3, -5.4],
    fov: 48,
  },
  girl_walk: {
    fromPos: [0.06, 1.38, -1.6],
    toPos: [-0.04, 1.36, -2.0],
    fromLook: [0.0, 1.24, -4.6],
    toLook: [0.0, 1.28, -3.9],
    fov: 46,
  },
  girl_eyes_check: {
    fromPos: [0.0, 1.28, -1.45],
    toPos: [0.0, 0.92, -1.85],
    fromLook: [0.0, 1.38, -3.6],
    toLook: [0.0, 0.35, -3.6],
    fov: 48,
  },
  girl_feet: {
    fromPos: [0.18, 0.42, -2.15],
    toPos: [0.08, 0.28, -2.55],
    fromLook: [0.0, 0.14, -3.55],
    toLook: [0.0, 0.12, -3.55],
    fov: 42,
  },
  window_reflection: {
    fromPos: [0.15, 1.42, -1.2],
    toPos: [0.42, 1.46, -1.8],
    fromLook: [1.5, 1.48, -2.3],
    toLook: [1.5, 1.5, -2.5],
    fov: 48,
  },
  door_banging: {
    fromPos: [0.0, 1.42, -2.8],
    toPos: [0.0, 1.42, -3.6],
    fromLook: [0.0, 1.28, -6.45],
    toLook: [0.0, 1.28, -6.45],
    fov: 52,
  },
  door_banging_close: {
    fromPos: [0.08, 1.38, -4.1],
    toPos: [0.05, 1.36, -4.65],
    fromLook: [0.0, 1.28, -6.45],
    toLook: [0.0, 1.28, -6.45],
    fov: 44,
  },
  girl_closeup: {
    fromPos: [0.0, 1.63, 0.78],
    toPos: [0.0, 1.64, 1.06],
    fromLook: [0.0, 1.56, 1.95],
    toLook: [0.0, 1.57, 1.95],
    fov: 38,
  },
  climax_closeup: {
    fromPos: [0.0, 1.63, 1.04],
    toPos: [0.0, 1.63, 1.28],
    fromLook: [0.0, 1.57, 1.95],
    toLook: [0.0, 1.57, 1.95],
    fov: 36,
  },
};

export function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

const _fromPos = new THREE.Vector3();
const _toPos = new THREE.Vector3();
const _fromLook = new THREE.Vector3();
const _toLook = new THREE.Vector3();
const _camLook = new THREE.Vector3();

function smoothstep(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

/**
 * Shared 3D Indian Night Local Train scene for both live browser preview
 * and headless Playwright MP4 rendering.
 */
export class Chaabi3DScene {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly isSoftwareGl: boolean;

  private hemiLight!: THREE.HemisphereLight;
  private coachLights: THREE.PointLight[] = [];
  private tubelightMats: THREE.MeshStandardMaterial[] = [];
  private redEmergencyLight!: THREE.PointLight;
  private girlFaceLight!: THREE.PointLight;
  private forestTex!: THREE.CanvasTexture;
  private noteFrontTex!: THREE.CanvasTexture;
  private noteBackTex!: THREE.CanvasTexture;
  private displayMat!: THREE.MeshStandardMaterial;
  private displayNormalTex!: THREE.CanvasTexture;
  private displayAlertTex!: THREE.CanvasTexture;
  private slidingDoor!: THREE.Group;
  private grabHandles: THREE.Group[] = [];
  private seatNote!: THREE.Mesh;
  private ghostGirl!: GhostGirlRig;
  private protagonist!: ProtagonistRig;
  private dustPoints!: THREE.Points;
  private pmremRT: THREE.WebGLRenderTarget;
  private disposables: Array<{ dispose: () => void }> = [];
  private forestScrollOffset = 0;
  private displayAlertActive = false;
  private noteBackActive = false;

  constructor(canvas: HTMLCanvasElement, width: number, height: number, forceSoftware = false) {
    this.isSoftwareGl = forceSoftware || detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x03050a);
    this.scene.fog = new THREE.FogExp2(0x03050a, 0.115);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmremRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.pmremRT.texture;
    this.scene.environmentIntensity = 0.26;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(54, width / height, 0.08, 40);
    this.camera.rotation.order = 'YXZ';

    const aniso = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    const wallTex = createTrainWallTexture(aniso);
    const floorTex = createTrainFloorTexture(aniso);
    const seatTex = createSeatFabricTexture(aniso);
    const noteTex = createWarningNoteTexture();
    const noteBackTex = createWarningNoteBackTexture();
    const speakerTex = createSpeakerGrilleTexture();
    this.noteFrontTex = noteTex;
    this.noteBackTex = noteBackTex;
    this.forestTex = createNightForestStripTexture();
    this.displayNormalTex = createTrainDisplayTexture('LAST LOCAL  01:33', '#fbbf24');
    this.displayAlertTex = createTrainDisplayTexture('NO STATION', '#ff3344');
    this.disposables.push(
      wallTex,
      floorTex,
      seatTex,
      noteTex,
      noteBackTex,
      speakerTex,
      this.forestTex,
      this.displayNormalTex,
      this.displayAlertTex
    );

    this.buildLighting();
    this.buildTrainCoach(wallTex, floorTex, seatTex, noteTex, speakerTex);
    this.buildCharacters(noteTex);
    this.buildDustMotes();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.disposables.push(m);
    return m;
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.disposables.push(g);
    return g;
  }

  private buildLighting() {
    this.hemiLight = new THREE.HemisphereLight(0x36527f, 0x07090f, 0.24);
    this.scene.add(this.hemiLight);

    // Cold sickly night fluorescent ceiling lights spaced along the carriage
    for (const lz of [-3.4, 0.2, 3.6]) {
      const pl = new THREE.PointLight(0xb7d4e6, 3.0, 9.5, 1.85);
      pl.position.set(0, 2.38, lz);
      this.scene.add(pl);
      this.coachLights.push(pl);
    }

    // Emergency crimson backlight for twist & climax (casts dramatic red rim behind ghost girl)
    this.redEmergencyLight = new THREE.PointLight(0xff1428, 0, 12, 1.4);
    this.redEmergencyLight.position.set(0, 2.05, 2.55);
    this.scene.add(this.redEmergencyLight);

    // Eerie pale uplight right beneath ghost girl's chin during close-ups
    this.girlFaceLight = new THREE.PointLight(0xcfe4f8, 0, 2.8, 1.7);
    this.girlFaceLight.position.set(0, 1.38, 1.42);
    this.scene.add(this.girlFaceLight);
  }

  private buildTrainCoach(
    wallTex: THREE.CanvasTexture,
    floorTex: THREE.CanvasTexture,
    seatTex: THREE.CanvasTexture,
    noteTex: THREE.CanvasTexture,
    speakerTex: THREE.CanvasTexture
  ) {
    const coach = new THREE.Group();
    const wallMat = this.trackMat(new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.72, metalness: 0.14 }));
    const floorMat = this.trackMat(new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.5, metalness: 0.12 }));
    const ceilMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.8 }));
    const steelMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x9aa6b5, roughness: 0.24, metalness: 0.88 }));
    const darkMetalMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x1b212c, roughness: 0.42, metalness: 0.78 }));
    const seatMat = this.trackMat(new THREE.MeshStandardMaterial({ map: seatTex, roughness: 0.82, metalness: 0.04 }));
    const forestMat = this.trackMat(new THREE.MeshBasicMaterial({ map: this.forestTex }));
    const glassMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x101c2e,
        roughness: 0.08,
        metalness: 0.65,
        transparent: true,
        opacity: 0.34,
      })
    );

    const coachW = 3.1;
    const coachH = 2.65;
    const coachLen = 13.0;

    // Floor & ceiling
    const floor = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(coachW, coachLen)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -0.2);
    coach.add(floor);

    const ceiling = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(coachW, coachLen)), ceilMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, coachH, -0.2);
    coach.add(ceiling);

    // Side structural walls + window strips with passing night forest outside
    for (const side of [-1, 1]) {
      const wx = side * (coachW / 2);

      // Lower wainscot wall below window
      const lower = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(coachLen, 1.0)), wallMat);
      lower.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
      lower.position.set(wx, 0.5, -0.2);
      coach.add(lower);

      // Upper header above window
      const upper = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(coachLen, 0.72)), wallMat);
      upper.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
      upper.position.set(wx, 2.29, -0.2);
      coach.add(upper);

      // Exterior scrolling night forest panel behind glass
      const forest = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(coachLen + 2, 1.05)), forestMat);
      forest.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
      forest.position.set(wx + side * 0.16, 1.48, -0.2);
      coach.add(forest);

      // Slightly reflective window glass pane
      const glass = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(coachLen, 0.94)), glassMat);
      glass.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
      glass.position.set(wx + side * 0.02, 1.48, -0.2);
      coach.add(glass);

      // Vertical window pillars dividing carriage bays
      for (let pz = -5.6; pz <= 5.4; pz += 2.2) {
        const pillar = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.08, 1.0, 0.18)), darkMetalMat);
        pillar.position.set(wx - side * 0.02, 1.48, pz);
        coach.add(pillar);
      }

      // Classic horizontal safety bars across windows
      for (const by of [1.26, 1.48, 1.7]) {
        const bar = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.009, 0.009, coachLen, 6)), steelMat);
        bar.rotation.x = Math.PI / 2;
        bar.position.set(wx - side * 0.02, by, -0.2);
        coach.add(bar);
      }

      // Overhead luggage rack
      const rack = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.46, 0.025, coachLen - 1.2)), steelMat);
      rack.position.set(wx - side * 0.25, 2.04, -0.2);
      coach.add(rack);
    }

    // Back bulkhead wall behind player (z = +5.8)
    const backBulkhead = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(coachW, coachH, 0.12)), wallMat);
    backBulkhead.position.set(0, coachH / 2, 5.8);
    coach.add(backBulkhead);

    // Front bulkhead wall framing sliding vestibule door (z = -6.5)
    const frontLeft = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.95, coachH, 0.14)), wallMat);
    frontLeft.position.set(-1.075, coachH / 2, -6.5);
    coach.add(frontLeft);
    const frontRight = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.95, coachH, 0.14)), wallMat);
    frontRight.position.set(1.075, coachH / 2, -6.5);
    coach.add(frontRight);
    const frontTop = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.22, 0.56, 0.14)), wallMat);
    frontTop.position.set(0, 2.37, -6.5);
    coach.add(frontTop);

    // Glowing dark vestibule behind the sliding door
    const vestibuleBack = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.5, coachH, 0.12)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: 0x090c14, roughness: 0.9 }))
    );
    vestibuleBack.position.set(0, coachH / 2, -7.8);
    coach.add(vestibuleBack);
    const vestLight = new THREE.PointLight(0x88a8dc, 1.8, 4.0, 1.6);
    vestLight.position.set(0, 2.2, -7.2);
    coach.add(vestLight);

    // Sliding Metal Vestibule Door
    this.slidingDoor = new THREE.Group();
    const doorSlab = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.18, 2.12, 0.06)), darkMetalMat);
    doorSlab.position.set(0, 1.06, 0);
    this.slidingDoor.add(doorSlab);
    const doorWin = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(0.58, 0.72)),
      this.trackMat(new THREE.MeshBasicMaterial({ color: 0x162238 }))
    );
    doorWin.position.set(0, 1.48, 0.033);
    this.slidingDoor.add(doorWin);
    const doorBar = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.06, 0.44, 0.04)), steelMat);
    doorBar.position.set(0.42, 1.05, 0.04);
    this.slidingDoor.add(doorBar);
    this.slidingDoor.position.set(0, 0, -6.48);
    coach.add(this.slidingDoor);

    // LED Destination Sign above vestibule door
    this.displayMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.displayNormalTex,
        emissiveMap: this.displayNormalTex,
        emissive: 0xffffff,
        emissiveIntensity: 1.5,
      })
    );
    const displayPanel = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(1.08, 0.27)), this.displayMat);
    displayPanel.position.set(0, 2.34, -6.41);
    coach.add(displayPanel);

    // Wall-mounted intercom speaker grille (upper right of front bulkhead)
    const speaker = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.32, 0.32, 0.05)),
      this.trackMat(new THREE.MeshStandardMaterial({ map: speakerTex, roughness: 0.4, metalness: 0.65 }))
    );
    speaker.position.set(0.84, 2.18, -6.42);
    coach.add(speaker);

    // Classic Local Train Benches on both left & right sides
    for (const side of [-1, 1]) {
      for (const bz of [-3.6, -0.55, 2.6]) {
        const seatGroup = new THREE.Group();
        const base = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.56, 0.42, 2.05)), darkMetalMat);
        base.position.y = 0.21;
        seatGroup.add(base);
        const cushion = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.58, 0.08, 2.08)), seatMat);
        cushion.position.y = 0.45;
        seatGroup.add(cushion);
        const backrest = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.08, 0.54, 2.08)), seatMat);
        backrest.position.set(side * 0.25, 0.74, 0);
        seatGroup.add(backrest);
        seatGroup.position.set(side * 1.24, 0, bz);
        coach.add(seatGroup);
      }

      // Overhead grab rails + hanging commuter handles
      const rail = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.015, 0.015, coachLen - 1.4, 8)), steelMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(side * 0.64, 2.26, -0.2);
      coach.add(rail);

      for (let hz = -4.2; hz <= 4.0; hz += 1.35) {
        const hGroup = new THREE.Group();
        const strap = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.025, 0.22, 0.012)), darkMetalMat);
        strap.position.y = -0.11;
        hGroup.add(strap);
        const ring = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.06, 0.012, 8, 16)), steelMat);
        ring.position.y = -0.26;
        hGroup.add(ring);
        hGroup.position.set(side * 0.64, 2.26, hz);
        coach.add(hGroup);
        this.grabHandles.push(hGroup);
      }
    }

    // Flanking vertical stainless steel stanchion poles (keeps center aisle, sign & ghost girl clear)
    for (const side of [-1, 1]) {
      for (const pz of [-2.1, 1.15]) {
        const pole = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.02, 0.02, coachH, 10)), steelMat);
        pole.position.set(side * 0.78, coachH / 2, pz);
        coach.add(pole);
      }
    }

    // Overhead fluorescent tubelight fixtures
    for (const lz of [-3.4, 0.2, 3.6]) {
      const mat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xe6f2ff,
          emissive: 0xcce2ff,
          emissiveIntensity: 2.1,
          roughness: 0.22,
        })
      );
      const bulb = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.14, 0.04, 1.35)), mat);
      bulb.position.set(0, coachH - 0.04, lz);
      coach.add(bulb);
      this.tubelightMats.push(mat);
    }

    // Folded warning paper note lying on opposite right bench (z = -0.55)
    const noteMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: noteTex,
        roughness: 0.88,
        side: THREE.DoubleSide,
      })
    );
    this.seatNote = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(0.28, 0.36)), noteMat);
    this.seatNote.rotation.x = -Math.PI / 2;
    this.seatNote.rotation.z = 0.24;
    this.seatNote.position.set(1.04, 0.495, -0.54);
    coach.add(this.seatNote);

    this.scene.add(coach);
  }

  private buildCharacters(noteTex: THREE.CanvasTexture) {
    // Detailed seated protagonist on left bench facing aisle
    this.protagonist = buildProtagonist(noteTex);
    this.protagonist.group.position.set(-1.14, 0, -0.55);
    this.protagonist.group.rotation.y = Math.PI / 2;
    this.scene.add(this.protagonist.group);

    // Detailed floating ghost girl ("Anjaan Ladki")
    this.ghostGirl = buildGhostGirl();
    this.ghostGirl.group.position.set(0, 0, -6.9);
    this.ghostGirl.group.visible = false;
    this.scene.add(this.ghostGirl.group);
  }

  private buildDustMotes() {
    const count = 80;
    const pos = new Float32Array(count * 3);
    let s = 412;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rand() - 0.5) * 2.5;
      pos[i * 3 + 1] = 0.2 + rand() * 2.2;
      pos[i * 3 + 2] = -6.0 + rand() * 10.5;
    }
    const geo = this.trackGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = this.trackMat(
      new THREE.PointsMaterial({
        color: 0xaec6f0,
        size: 0.022,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      })
    );
    this.dustPoints = new THREE.Points(geo, mat);
    this.scene.add(this.dustPoints);
  }

  public setSize(width: number, height: number) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  public renderFrame(shot: ChaabiShot, localProgress: number, globalTime: number) {
    const p = smoothstep(localProgress);

    // 1. CAMERA — Strictly smooth & stable. Zero default sine shake.
    if (shot === 'turn_around') {
      // Dedicated steady-position 180-degree yaw rotation (never lerps lookAt through camera)
      this.camera.position.set(0.0, 1.48, 0.35);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(0.015, p * Math.PI, 0);
      if (Math.abs(this.camera.fov - 52) > 0.05) {
        this.camera.fov = 52;
        this.camera.updateProjectionMatrix();
      }
    } else {
      const kf = SHOT_CAMERAS[shot];
      _fromPos.set(kf.fromPos[0], kf.fromPos[1], kf.fromPos[2]);
      _toPos.set(kf.toPos[0], kf.toPos[1], kf.toPos[2]);
      _fromLook.set(kf.fromLook[0], kf.fromLook[1], kf.fromLook[2]);
      _toLook.set(kf.toLook[0], kf.toLook[1], kf.toLook[2]);

      this.camera.position.lerpVectors(_fromPos, _toPos, p);
      _camLook.lerpVectors(_fromLook, _toLook, p);

      // Impact-only shake synced strictly to door-hit pulse (max amplitude 0.012)
      if (shot === 'door_banging' || shot === 'door_banging_close') {
        const pulse = Math.pow(Math.max(0, Math.sin(globalTime * 14.5)), 6);
        const amp = 0.012 * pulse;
        this.camera.position.x += Math.sin(globalTime * 57) * amp;
        this.camera.position.y += Math.cos(globalTime * 63) * amp * 0.7;
      }

      // Smooth jumpscare lunge synced to climax scream cue (stays well in front of girl at z = 1.95)
      if (shot === 'climax_closeup' && localProgress >= 0.69) {
        const lunge = smoothstep(Math.min(1, (localProgress - 0.69) / 0.14));
        this.camera.position.z += lunge * 0.16;
      }

      // On the late twist note flip (line 19), reframe onto the held note back side
      if (shot === 'note_closeup' && globalTime > 48) {
        this.camera.position.set(
          THREE.MathUtils.lerp(-0.2, -0.32, p),
          THREE.MathUtils.lerp(1.04, 0.98, p),
          THREE.MathUtils.lerp(-0.14, -0.32, p)
        );
        _camLook.set(-0.74, 0.86, -0.53);
      }

      const targetFov = kf.fov ?? 52;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = targetFov;
        this.camera.updateProjectionMatrix();
      }
      this.camera.lookAt(_camLook);
    }

    // 2. Train motion & passing dark forest outside windows
    const isMoving =
      shot === 'train_hook' ||
      shot === 'coach_wide' ||
      shot === 'lights_off' ||
      shot === 'lights_back' ||
      shot === 'note_closeup' ||
      shot === 'note_read';
    const scrollSpeed = isMoving ? 0.018 : shot === 'train_brake' ? (1 - p) * 0.016 : 0;
    this.forestScrollOffset = (this.forestScrollOffset + scrollSpeed) % 1;
    this.forestTex.offset.x = this.forestScrollOffset;

    // Gentle commuter grab handle sway
    const swayAmp = isMoving ? 0.08 : shot === 'train_brake' ? 0.18 * (1 - p * 0.5) : 0.015;
    this.grabHandles.forEach((h, i) => {
      h.rotation.z = Math.sin(globalTime * 2.4 + i * 0.6) * swayAmp;
    });

    // 3. Lighting mood states: normal -> blackout -> return -> emergency red
    const isBlackout = shot === 'lights_off' && p > 0.25 && p < 0.88;
    const isRedAlert =
      shot === 'door_banging' ||
      shot === 'door_banging_close' ||
      shot === 'turn_around' ||
      shot === 'girl_closeup' ||
      shot === 'climax_closeup';

    const whiteIntensity = isBlackout ? 0.04 : isRedAlert ? 0.18 : 3.0;
    const redIntensity = isRedAlert ? 5.2 + Math.sin(globalTime * 5.2) * 0.9 : 0.0;
    const tubeEmissive = isBlackout ? 0.015 : isRedAlert ? 0.16 : 1.7;

    this.scene.environmentIntensity = isBlackout ? 0.05 : isRedAlert ? 0.13 : 0.26;
    this.hemiLight.intensity = isBlackout ? 0.04 : isRedAlert ? 0.12 : 0.24;
    this.coachLights.forEach((l) => {
      l.intensity = whiteIntensity;
    });
    this.tubelightMats.forEach((m) => {
      m.emissive.setHex(isRedAlert ? 0xff1e2d : 0xb7d4e6);
      m.emissiveIntensity = isRedAlert ? 1.35 : tubeEmissive;
    });
    this.redEmergencyLight.intensity = redIntensity;
    this.girlFaceLight.intensity =
      shot === 'girl_closeup'
        ? 0.95
        : shot === 'climax_closeup'
          ? 1.35 + (localProgress >= 0.69 ? 0.5 : 0)
          : 0.0;

    // Switch overhead LED sign to NO STATION once train stops
    const wantAlert =
      shot === 'speaker_intercom' ||
      shot === 'door_slide_shot' ||
      shot === 'girl_enter' ||
      shot === 'girl_walk' ||
      shot === 'girl_eyes_check' ||
      shot === 'girl_feet' ||
      shot === 'window_reflection' ||
      isRedAlert;
    if (wantAlert !== this.displayAlertActive) {
      this.displayAlertActive = wantAlert;
      const tex = wantAlert ? this.displayAlertTex : this.displayNormalTex;
      this.displayMat.map = tex;
      this.displayMat.emissiveMap = tex;
      this.displayMat.needsUpdate = true;
    }

    // 4. Sliding vestibule door animation
    if (shot === 'door_slide_shot') {
      this.slidingDoor.position.x = p * 0.92;
    } else if (
      shot === 'girl_enter' ||
      shot === 'girl_walk' ||
      shot === 'girl_eyes_check' ||
      shot === 'girl_feet'
    ) {
      this.slidingDoor.position.x = 0.92;
    } else {
      this.slidingDoor.position.x = 0;
    }

    // Keep protagonist seated holding the note once picked up; swap to flipped back side on late twist
    const isFlippedNote = shot === 'note_closeup' && globalTime > 48;
    const holdingNote = shot === 'note_read' || shot === 'train_brake' || isFlippedNote || wantAlert;
    this.seatNote.visible = !holdingNote;
    this.protagonist.noteMesh.visible = holdingNote;
    if (isFlippedNote !== this.noteBackActive) {
      this.noteBackActive = isFlippedNote;
      const nMat = this.protagonist.noteMesh.material as THREE.MeshStandardMaterial;
      nMat.map = isFlippedNote ? this.noteBackTex : this.noteFrontTex;
      nMat.needsUpdate = true;
    }

    // 5. Ghost Girl ("Anjaan Ladki") placement, hover, flying hair wind, and horror face twist
    const showGirl =
      shot === 'girl_enter' ||
      shot === 'girl_walk' ||
      shot === 'girl_eyes_check' ||
      shot === 'girl_feet' ||
      shot === 'turn_around' ||
      shot === 'girl_closeup' ||
      shot === 'climax_closeup';

    this.ghostGirl.group.visible = showGirl;
    if (showGirl) {
      if (shot === 'girl_enter') {
        this.ghostGirl.group.position.set(0, 0, -6.2 + p * 0.9);
        this.ghostGirl.group.rotation.y = 0;
        this.ghostGirl.setCreepy(false);
        this.ghostGirl.setHoverHeight(0.06, globalTime, 0.2);
      } else if (shot === 'girl_walk') {
        this.ghostGirl.group.position.set(0, 0, -5.3 + p * 1.4);
        this.ghostGirl.group.rotation.y = 0;
        this.ghostGirl.setCreepy(false);
        this.ghostGirl.setHoverHeight(0.08, globalTime, 0.35);
      } else if (shot === 'girl_eyes_check' || shot === 'girl_feet') {
        this.ghostGirl.group.position.set(0, 0, -3.55);
        this.ghostGirl.group.rotation.y = 0;
        this.ghostGirl.setCreepy(shot === 'girl_eyes_check' && p > 0.65);
        this.ghostGirl.setHoverHeight(0.11, globalTime, shot === 'girl_eyes_check' && p > 0.65 ? 0.9 : 0.3);
      } else {
        // Behind protagonist (facing -Z toward the turned-around camera!)
        this.ghostGirl.group.position.set(0, 0, 1.95);
        this.ghostGirl.group.rotation.y = Math.PI;
        const creepyNow = shot === 'girl_closeup' || shot === 'climax_closeup' || p > 0.72;
        this.ghostGirl.setCreepy(creepyNow);
        const windBoost =
          shot === 'climax_closeup' ? (localProgress >= 0.69 ? 1.8 : 1.15) : shot === 'girl_closeup' ? 0.85 : 0.4;
        this.ghostGirl.setHoverHeight(0.11, globalTime, windBoost);
      }
    }

    this.dustPoints.position.y = Math.sin(globalTime * 0.4) * 0.06;
    this.renderer.render(this.scene, this.camera);
  }

  public dispose() {
    this.ghostGirl.dispose();
    this.protagonist.dispose();
    this.disposables.forEach((d) => d.dispose());
    this.pmremRT.dispose();
    this.renderer.dispose();
  }
}
