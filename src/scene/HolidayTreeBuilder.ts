import * as THREE from 'three';
import { SCENE_THEMES, type SceneThemeConfig } from './palettes';
import type { ThemePreset } from '../../shared/types';

export interface TreeUpdateParams {
  dt: number;
  elapsed: number;
  growthProgress: number; // 0..1
  rotationSpeed: number;
  starBurstIntensity: number; // 0..1.5
  vortexAmount: number; // 0 (solid tree) .. 1 (full spiral explode)
  convergeAmount: number; // 0 (exploded) .. 1 (gathered halo)
  snowDensity: number; // 0..2
}

export interface BackdropSceneAdapter {
  readonly root: THREE.Group;
  setTheme(preset: ThemePreset): void;
  setLobbyPlayerCount(count: number): void;
  triggerJoinPulse(playerIndex: number): THREE.Vector3 | null;
  getRotationDeg(): number;
  update(params: TreeUpdateParams): void;
  dispose(): void;
}

interface TierRecord {
  group: THREE.Group;
  threshold: number;
}

interface GarlandRecord {
  mesh: THREE.Mesh;
  threshold: number;
}

interface OrnamentRecord {
  mesh: THREE.Mesh;
  baseScale: number;
  threshold: number;
}

interface FairyLightRecord {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  phase: number;
  speed: number;
  threshold: number;
}

interface LobbyBulbRecord {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  basePos: THREE.Vector3;
  pulseTimer: number;
}

interface VortexParticleData {
  home: THREE.Vector3;
  color: THREE.Color;
  angleOffset: number;
  radiusOut: number;
  heightBias: number;
  spinRate: number;
}

const TREE_BOTTOM_Y = -2.05;
const TREE_HEIGHT = 4.5;
const TREE_MAX_RADIUS = 1.82;

function coneRadiusAt(t: number): number {
  // t = 0 at base, 1 at top
  return Math.max(0.06, TREE_MAX_RADIUS * Math.pow(1 - t, 0.88));
}

function createFivePointStarGeometry(outerR: number, innerR: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 5 + Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function createSoftCircleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.85)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export class HolidayTreeAssembly implements BackdropSceneAdapter {
  readonly root = new THREE.Group();
  readonly treeGroup = new THREE.Group();
  readonly snowGroup = new THREE.Group();

  private solidGroup = new THREE.Group();
  private tiers: TierRecord[] = [];
  private garlandSegments: GarlandRecord[] = [];
  private baubles: OrnamentRecord[] = [];
  private fairyLights: FairyLightRecord[] = [];
  private lobbyBulbs: LobbyBulbRecord[] = [];
  private giftsGroup = new THREE.Group();
  private starGroup = new THREE.Group();
  private starRays: THREE.Mesh[] = [];
  private innerCone!: THREE.Mesh;
  private groundGroup = new THREE.Group();

  private snowPoints!: THREE.Points;
  private snowPositions!: Float32Array;
  private snowVelocities!: Float32Array;
  private snowCount = 460;

  private vortexPoints!: THREE.Points;
  private vortexData: VortexParticleData[] = [];
  private vortexPositions!: Float32Array;
  private vortexColors!: Float32Array;
  private vortexMaterial!: THREE.PointsMaterial;

  private foliageMaterials: THREE.MeshStandardMaterial[] = [];
  private snowTipMaterials: THREE.MeshStandardMaterial[] = [];
  private garlandMaterial!: THREE.MeshStandardMaterial;
  private starMaterial!: THREE.MeshStandardMaterial;
  private rayMaterial!: THREE.MeshBasicMaterial;
  private redBaubleMat!: THREE.MeshStandardMaterial;
  private goldBaubleMat!: THREE.MeshStandardMaterial;
  private silverBaubleMat!: THREE.MeshStandardMaterial;
  private particleTex: THREE.CanvasTexture;

  private activeLobbyCount = 0;
  private currentTheme: SceneThemeConfig = SCENE_THEMES.midnight;
  private disposables: Array<{ dispose: () => void }> = [];

  constructor() {
    this.particleTex = createSoftCircleTexture();
    this.disposables.push(this.particleTex);

    this.root.add(this.treeGroup);
    this.root.add(this.snowGroup);
    this.treeGroup.add(this.solidGroup);

    this.initMaterials();
    this.buildSnowGround();
    this.buildInnerCone();
    this.buildFoliageTiers();
    this.buildGarland();
    this.buildBaublesAndFairyLights();
    this.buildLobbyBulbs();
    this.buildGifts();
    this.buildStarTopper();
    this.buildSnowfall();
    this.buildVortexCloud();
  }

  private initMaterials(): void {
    const t = this.currentTheme;
    this.foliageMaterials = [
      new THREE.MeshStandardMaterial({
        color: t.pineDark,
        emissive: new THREE.Color(t.pineDark),
        emissiveIntensity: 0.35,
        roughness: 0.75,
        metalness: 0.05,
      }),
      new THREE.MeshStandardMaterial({
        color: t.pineMid,
        emissive: new THREE.Color(t.pineMid),
        emissiveIntensity: 0.32,
        roughness: 0.70,
        metalness: 0.06,
      }),
      new THREE.MeshStandardMaterial({
        color: t.pineBright,
        emissive: new THREE.Color(t.pineMid),
        emissiveIntensity: 0.42,
        roughness: 0.62,
      }),
    ];
    this.snowTipMaterials = [
      new THREE.MeshStandardMaterial({
        color: t.snowTip,
        emissive: new THREE.Color(t.snowTip),
        emissiveIntensity: 0.24,
        roughness: 0.55,
      }),
    ];
    this.garlandMaterial = new THREE.MeshStandardMaterial({
      color: t.garlandGold,
      emissive: new THREE.Color(t.garlandGold),
      emissiveIntensity: 0.95,
      roughness: 0.28,
      metalness: 0.7,
    });
    this.starMaterial = new THREE.MeshStandardMaterial({
      color: t.starGold,
      emissive: new THREE.Color(t.starGold),
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.6,
    });
    this.rayMaterial = new THREE.MeshBasicMaterial({
      color: t.starGold,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.redBaubleMat = new THREE.MeshStandardMaterial({
      color: t.baubleRed,
      emissive: new THREE.Color(t.baubleRed),
      emissiveIntensity: 0.55,
      roughness: 0.22,
      metalness: 0.45,
    });
    this.goldBaubleMat = new THREE.MeshStandardMaterial({
      color: t.baubleGold,
      emissive: new THREE.Color(t.baubleGold),
      emissiveIntensity: 0.65,
      roughness: 0.2,
      metalness: 0.75,
    });
    this.silverBaubleMat = new THREE.MeshStandardMaterial({
      color: t.baubleSilver,
      emissive: new THREE.Color(t.baubleSilver),
      emissiveIntensity: 0.45,
      roughness: 0.22,
      metalness: 0.72,
    });

    this.disposables.push(
      ...this.foliageMaterials,
      ...this.snowTipMaterials,
      this.garlandMaterial,
      this.starMaterial,
      this.rayMaterial,
      this.redBaubleMat,
      this.goldBaubleMat,
      this.silverBaubleMat,
    );
  }

  private buildSnowGround(): void {
    const discGeo = new THREE.CylinderGeometry(2.55, 2.75, 0.14, 36);
    const discMat = new THREE.MeshStandardMaterial({
      color: '#D8E8FA',
      emissive: '#3C5B85',
      emissiveIntensity: 0.25,
      roughness: 0.88,
    });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.y = TREE_BOTTOM_Y - 0.14;
    this.groundGroup.add(disc);

    // Subtle snow rim dots for ASCII shimmer
    const rimGeo = new THREE.RingGeometry(1.75, 2.55, 48);
    const rimMat = new THREE.MeshBasicMaterial({
      color: '#EEF6FF',
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = TREE_BOTTOM_Y - 0.06;
    this.groundGroup.add(rim);

    this.solidGroup.add(this.groundGroup);
    this.disposables.push(discGeo, discMat, rimGeo, rimMat);
  }

  private buildInnerCone(): void {
    const geo = new THREE.ConeGeometry(TREE_MAX_RADIUS * 0.64, TREE_HEIGHT * 0.94, 24);
    const mat = new THREE.MeshStandardMaterial({
      color: '#04120B',
      roughness: 0.95,
      metalness: 0.0,
    });
    this.innerCone = new THREE.Mesh(geo, mat);
    this.innerCone.position.y = TREE_BOTTOM_Y + TREE_HEIGHT * 0.47;
    this.solidGroup.add(this.innerCone);
    this.disposables.push(geo, mat);
  }

  private buildFoliageTiers(): void {
    const tierCount = 10;
    const branchGeo = new THREE.ConeGeometry(0.32, 0.82, 7);
    const tipGeo = new THREE.SphereGeometry(0.11, 6, 5);
    this.disposables.push(branchGeo, tipGeo);

    for (let i = 0; i < tierCount; i++) {
      const t = i / (tierCount - 1);
      const y = TREE_BOTTOM_Y + 0.28 + t * (TREE_HEIGHT - 0.38);
      const tierRadius = coneRadiusAt(t);
      const tierGroup = new THREE.Group();
      tierGroup.position.y = y;

      // Central tier cone core
      const coreGeo = new THREE.ConeGeometry(tierRadius * 0.96, 0.72 - t * 0.24, 14);
      const coreMat = this.foliageMaterials[i % 2];
      const core = new THREE.Mesh(coreGeo, coreMat);
      tierGroup.add(core);
      this.disposables.push(coreGeo);

      // Ring of protruding boughs + frosted snow tips
      const boughCount = Math.max(6, Math.round(14 - t * 7));
      for (let b = 0; b < boughCount; b++) {
        const angle = (b / boughCount) * Math.PI * 2 + i * 0.43;
        const bough = new THREE.Mesh(
          branchGeo,
          this.foliageMaterials[(b + i) % this.foliageMaterials.length],
        );
        const reach = tierRadius * (0.72 + (b % 2) * 0.14);
        bough.position.set(Math.cos(angle) * reach * 0.52, -0.08, Math.sin(angle) * reach * 0.52);
        bough.rotation.order = 'YXZ';
        bough.rotation.y = -angle + Math.PI / 2;
        bough.rotation.x = Math.PI * 0.42;
        const scale = (1.12 - t * 0.58) * (0.85 + (b % 3) * 0.1);
        bough.scale.set(scale, scale * 1.05, scale);
        tierGroup.add(bough);

        // Snow frost highlight at branch tip
        const tip = new THREE.Mesh(tipGeo, this.snowTipMaterials[0]);
        tip.position.set(Math.cos(angle) * reach * 0.94, -0.15, Math.sin(angle) * reach * 0.94);
        tip.scale.setScalar(0.85 - t * 0.32);
        tierGroup.add(tip);
      }

      this.solidGroup.add(tierGroup);
      this.tiers.push({
        group: tierGroup,
        threshold: 0.05 + t * 0.62,
      });
    }
  }

  private buildGarland(): void {
    const turns = 3.2;
    const segments = 54;
    const totalPoints = segments + 1;
    const points: THREE.Vector3[] = [];

    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      const y = TREE_BOTTOM_Y + 0.34 + u * (TREE_HEIGHT - 0.55);
      const r = coneRadiusAt(u) * 1.02;
      const angle = u * Math.PI * 2 * turns;
      // Natural swag catenary droop between virtual anchor points
      const swagPhase = (u * turns * 6) % 1;
      const swag = Math.sin(swagPhase * Math.PI) * 0.13 * (1 - u * 0.45);
      points.push(new THREE.Vector3(Math.cos(angle) * r, y - swag, Math.sin(angle) * r));
    }

    for (let i = 0; i < totalPoints - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const segCurve = new THREE.LineCurve3(p0, p1);
      const tubeGeo = new THREE.TubeGeometry(segCurve, 2, 0.042, 6, false);
      const mesh = new THREE.Mesh(tubeGeo, this.garlandMaterial);
      this.solidGroup.add(mesh);
      this.disposables.push(tubeGeo);
      this.garlandSegments.push({
        mesh,
        threshold: 0.24 + (i / segments) * 0.52,
      });
    }
  }

  private buildBaublesAndFairyLights(): void {
    const baubleGeo = new THREE.SphereGeometry(0.115, 12, 10);
    const fairyGeo = new THREE.SphereGeometry(0.055, 8, 8);
    this.disposables.push(baubleGeo, fairyGeo);

    const baubleCount = 36;
    for (let i = 0; i < baubleCount; i++) {
      const u = 0.08 + (i / baubleCount) * 0.82;
      const y = TREE_BOTTOM_Y + 0.3 + u * (TREE_HEIGHT - 0.48);
      const r = coneRadiusAt(u) * 0.96;
      const angle = i * 2.39996; // Golden angle distribution

      const mat =
        i % 3 === 0
          ? this.redBaubleMat
          : i % 3 === 1
            ? this.goldBaubleMat
            : this.silverBaubleMat;
      const mesh = new THREE.Mesh(baubleGeo, mat);
      mesh.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
      const baseScale = 0.85 + (i % 4) * 0.12 - u * 0.24;
      this.solidGroup.add(mesh);
      this.baubles.push({
        mesh,
        baseScale,
        threshold: 0.34 + u * 0.45,
      });
    }

    const fairyCount = 44;
    for (let i = 0; i < fairyCount; i++) {
      const u = 0.05 + (i / fairyCount) * 0.88;
      const y = TREE_BOTTOM_Y + 0.26 + u * (TREE_HEIGHT - 0.4);
      const r = coneRadiusAt(u) * 1.04;
      const angle = i * 2.39996 + 1.1;

      const lightColor =
        i % 4 === 0 ? '#FFE89E' : i % 4 === 1 ? '#FF6B78' : i % 4 === 2 ? '#8CE99A' : '#FFFFFF';
      const mat = new THREE.MeshStandardMaterial({
        color: lightColor,
        emissive: new THREE.Color(lightColor),
        emissiveIntensity: 1.2,
        roughness: 0.2,
      });
      this.disposables.push(mat);

      const mesh = new THREE.Mesh(fairyGeo, mat);
      mesh.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
      this.solidGroup.add(mesh);
      this.fairyLights.push({
        mesh,
        material: mat,
        phase: i * 0.77,
        speed: 2.0 + (i % 5) * 0.55,
        threshold: 0.38 + u * 0.45,
      });
    }
  }

  private buildLobbyBulbs(): void {
    const bulbGeo = new THREE.SphereGeometry(0.085, 10, 8);
    this.disposables.push(bulbGeo);

    for (let i = 0; i < 60; i++) {
      const u = 0.06 + (i / 60) * 0.86;
      const y = TREE_BOTTOM_Y + 0.34 + u * (TREE_HEIGHT - 0.5);
      const r = coneRadiusAt(u) * 1.07;
      const angle = i * 2.39996 + 0.45;

      const mat = new THREE.MeshStandardMaterial({
        color: '#FFD166',
        emissive: new THREE.Color('#FFD166'),
        emissiveIntensity: 0.0,
        roughness: 0.2,
        metalness: 0.3,
      });
      this.disposables.push(mat);

      const mesh = new THREE.Mesh(bulbGeo, mat);
      const basePos = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
      mesh.position.copy(basePos);
      mesh.visible = false;
      this.solidGroup.add(mesh);

      this.lobbyBulbs.push({
        mesh,
        material: mat,
        basePos,
        pulseTimer: 0,
      });
    }
  }

  private buildGifts(): void {
    const specs = [
      { pos: [-1.12, TREE_BOTTOM_Y + 0.17, 0.92], size: [0.46, 0.36, 0.46], box: '#D93848', ribbon: '#F5C869', rot: 0.35 },
      { pos: [1.15, TREE_BOTTOM_Y + 0.14, 0.78], size: [0.42, 0.30, 0.38], box: '#2B6CB0', ribbon: '#E2EEFF', rot: -0.45 },
      { pos: [0.22, TREE_BOTTOM_Y + 0.19, 1.32], size: [0.40, 0.40, 0.40], box: '#1F8A50', ribbon: '#F24B59', rot: 0.15 },
      { pos: [-0.88, TREE_BOTTOM_Y + 0.15, -1.02], size: [0.44, 0.32, 0.42], box: '#D99B26', ribbon: '#E64855', rot: 0.7 },
      { pos: [0.85, TREE_BOTTOM_Y + 0.16, -0.96], size: [0.42, 0.34, 0.40], box: '#B83254', ribbon: '#FFF0D4', rot: -0.2 },
    ];

    for (const s of specs) {
      const g = new THREE.Group();
      const [w, h, d] = s.size;

      const boxGeo = new THREE.BoxGeometry(w, h, d);
      const boxMat = new THREE.MeshStandardMaterial({
        color: s.box,
        emissive: new THREE.Color(s.box),
        emissiveIntensity: 0.25,
        roughness: 0.45,
      });
      const box = new THREE.Mesh(boxGeo, boxMat);
      g.add(box);

      const ribMat = new THREE.MeshStandardMaterial({
        color: s.ribbon,
        emissive: new THREE.Color(s.ribbon),
        emissiveIntensity: 0.45,
        roughness: 0.28,
        metalness: 0.4,
      });
      const rib1Geo = new THREE.BoxGeometry(w + 0.025, h + 0.025, w * 0.18);
      const rib2Geo = new THREE.BoxGeometry(w * 0.18, h + 0.025, d + 0.025);
      const bowGeo = new THREE.TorusGeometry(w * 0.16, 0.028, 6, 12);

      const rib1 = new THREE.Mesh(rib1Geo, ribMat);
      const rib2 = new THREE.Mesh(rib2Geo, ribMat);
      const bow1 = new THREE.Mesh(bowGeo, ribMat);
      const bow2 = new THREE.Mesh(bowGeo, ribMat);
      bow1.position.set(-w * 0.11, h * 0.56, 0);
      bow1.rotation.set(0.3, 0.4, 0.45);
      bow2.position.set(w * 0.11, h * 0.56, 0);
      bow2.rotation.set(0.3, -0.4, -0.45);

      g.add(rib1, rib2, bow1, bow2);
      g.position.set(s.pos[0], s.pos[1], s.pos[2]);
      g.rotation.y = s.rot;

      this.giftsGroup.add(g);
      this.disposables.push(boxGeo, boxMat, ribMat, rib1Geo, rib2Geo, bowGeo);
    }

    this.solidGroup.add(this.giftsGroup);
  }

  private buildStarTopper(): void {
    this.starGroup.position.set(0, TREE_BOTTOM_Y + TREE_HEIGHT + 0.34, 0);
    const starGeo = createFivePointStarGeometry(0.48, 0.21, 0.12);
    const starMesh = new THREE.Mesh(starGeo, this.starMaterial);
    this.starGroup.add(starMesh);
    this.disposables.push(starGeo);

    // 10 radial ASCII burst rays
    const rayGeo = new THREE.PlaneGeometry(0.055, 1.5);
    this.disposables.push(rayGeo);
    for (let i = 0; i < 10; i++) {
      const ray = new THREE.Mesh(rayGeo, this.rayMaterial);
      const angle = (i * Math.PI) / 5;
      ray.rotation.z = angle;
      const dist = i % 2 === 0 ? 0.55 : 0.38;
      ray.position.set(-Math.sin(angle) * dist, Math.cos(angle) * dist, -0.02);
      this.starRays.push(ray);
      this.starGroup.add(ray);
    }

    this.solidGroup.add(this.starGroup);
  }

  private buildSnowfall(): void {
    this.snowPositions = new Float32Array(this.snowCount * 3);
    this.snowVelocities = new Float32Array(this.snowCount * 3);

    for (let i = 0; i < this.snowCount; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 14;
      this.snowPositions[i * 3 + 1] = (Math.random() - 0.5) * 9;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 10 - 1;

      this.snowVelocities[i * 3] = (Math.random() - 0.5) * 0.22;
      this.snowVelocities[i * 3 + 1] = -(0.35 + Math.random() * 0.65);
      this.snowVelocities[i * 3 + 2] = Math.random() * Math.PI * 2; // sway phase
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    const mat = new THREE.PointsMaterial({
      color: '#EAF3FF',
      size: 0.14,
      map: this.particleTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.snowPoints = new THREE.Points(geo, mat);
    this.snowGroup.add(this.snowPoints);
    this.disposables.push(geo, mat);
  }

  private buildVortexCloud(): void {
    const count = 3200;
    this.vortexPositions = new Float32Array(count * 3);
    this.vortexColors = new Float32Array(count * 3);

    const cPineDark = new THREE.Color(this.currentTheme.pineDark);
    const cPineBright = new THREE.Color(this.currentTheme.pineBright);
    const cSnow = new THREE.Color(this.currentTheme.snowTip);
    const cGold = new THREE.Color(this.currentTheme.garlandGold);
    const cRed = new THREE.Color(this.currentTheme.baubleRed);

    for (let i = 0; i < count; i++) {
      let pos: THREE.Vector3;
      let col: THREE.Color;

      if (i < 2200) {
        // Tree foliage & snow shell
        const u = Math.pow(Math.random(), 0.72);
        const y = TREE_BOTTOM_Y + 0.15 + u * (TREE_HEIGHT - 0.15);
        const r = coneRadiusAt(u) * (0.45 + Math.random() * 0.62);
        const a = Math.random() * Math.PI * 2;
        pos = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
        col = Math.random() < 0.18 ? cSnow : Math.random() < 0.55 ? cPineBright : cPineDark;
      } else if (i < 2650) {
        // Golden spiral garland
        const u = Math.random();
        const y = TREE_BOTTOM_Y + 0.34 + u * (TREE_HEIGHT - 0.55);
        const r = coneRadiusAt(u) * 1.03;
        const a = u * Math.PI * 2 * 3.2;
        pos = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
        col = cGold;
      } else if (i < 2950) {
        // Crimson & gold baubles + gifts
        const u = Math.random() * 0.88;
        const y = TREE_BOTTOM_Y + 0.2 + u * (TREE_HEIGHT - 0.4);
        const r = coneRadiusAt(u) * 0.98;
        const a = Math.random() * Math.PI * 2;
        pos = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
        col = Math.random() < 0.65 ? cRed : cGold;
      } else {
        // Star topper sparks
        const a = Math.random() * Math.PI * 2;
        const rad = Math.random() * 0.45;
        pos = new THREE.Vector3(
          Math.cos(a) * rad,
          TREE_BOTTOM_Y + TREE_HEIGHT + 0.3 + Math.sin(a) * rad,
          (Math.random() - 0.5) * 0.18,
        );
        col = cGold;
      }

      this.vortexData.push({
        home: pos,
        color: col.clone(),
        angleOffset: Math.atan2(pos.z, pos.x),
        radiusOut: 2.2 + Math.random() * 4.6,
        heightBias: (Math.random() - 0.42) * 4.8,
        spinRate: 2.2 + Math.random() * 2.8,
      });

      this.vortexPositions[i * 3] = pos.x;
      this.vortexPositions[i * 3 + 1] = pos.y;
      this.vortexPositions[i * 3 + 2] = pos.z;

      this.vortexColors[i * 3] = col.r;
      this.vortexColors[i * 3 + 1] = col.g;
      this.vortexColors[i * 3 + 2] = col.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.vortexPositions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.vortexColors, 3));

    this.vortexMaterial = new THREE.PointsMaterial({
      size: 0.16,
      vertexColors: true,
      map: this.particleTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.vortexPoints = new THREE.Points(geo, this.vortexMaterial);
    this.vortexPoints.visible = false;
    this.treeGroup.add(this.vortexPoints);
    this.disposables.push(geo, this.vortexMaterial);
  }

  setTheme(preset: ThemePreset): void {
    const t = SCENE_THEMES[preset];
    this.currentTheme = t;

    this.foliageMaterials[0].color.set(t.pineDark);
    this.foliageMaterials[1].color.set(t.pineMid);
    this.foliageMaterials[2].color.set(t.pineBright);
    this.foliageMaterials[2].emissive.set(t.pineMid);
    this.snowTipMaterials[0].color.set(t.snowTip);
    this.snowTipMaterials[0].emissive.set(t.snowTip);
    this.garlandMaterial.color.set(t.garlandGold);
    this.garlandMaterial.emissive.set(t.garlandGold);
    this.starMaterial.color.set(t.starGold);
    this.starMaterial.emissive.set(t.starGold);
    this.rayMaterial.color.set(t.starGold);
    this.redBaubleMat.color.set(t.baubleRed);
    this.redBaubleMat.emissive.set(t.baubleRed);
    this.goldBaubleMat.color.set(t.baubleGold);
    this.goldBaubleMat.emissive.set(t.baubleGold);
    this.silverBaubleMat.color.set(t.baubleSilver);
    this.silverBaubleMat.emissive.set(t.baubleSilver);
  }

  setLobbyPlayerCount(count: number): void {
    this.activeLobbyCount = Math.max(0, Math.min(60, count));
    for (let i = 0; i < this.lobbyBulbs.length; i++) {
      const bulb = this.lobbyBulbs[i];
      bulb.mesh.visible = i < this.activeLobbyCount;
    }
  }

  /**
   * Triggers a golden pulse on the newly added player bulb and returns its world position
   * so QuarksVfx can emit a localized spark burst.
   */
  triggerJoinPulse(playerIndex: number): THREE.Vector3 | null {
    const idx = Math.max(0, Math.min(59, playerIndex));
    const bulb = this.lobbyBulbs[idx];
    if (!bulb) return null;
    bulb.mesh.visible = true;
    bulb.pulseTimer = 1.0;
    const worldPos = new THREE.Vector3();
    bulb.mesh.getWorldPosition(worldPos);
    return worldPos;
  }

  getStarWorldPosition(): THREE.Vector3 {
    const pos = new THREE.Vector3();
    this.starGroup.getWorldPosition(pos);
    return pos;
  }

  getRotationDeg(): number {
    const deg = ((this.treeGroup.rotation.y * 180) / Math.PI) % 360;
    return deg < 0 ? deg + 360 : deg;
  }

  update(params: TreeUpdateParams): void {
    const {
      dt,
      elapsed,
      growthProgress,
      rotationSpeed,
      starBurstIntensity,
      vortexAmount,
      convergeAmount,
      snowDensity,
    } = params;

    // 1. Tree continuous Y-rotation
    this.treeGroup.rotation.y += dt * rotationSpeed;

    // 2. Solid vs Vortex visibility crossfade
    const solidVisible = vortexAmount < 0.25;
    this.solidGroup.visible = solidVisible;
    const solidShrink = Math.max(0, 1 - vortexAmount * 3.8);
    this.solidGroup.scale.setScalar(solidShrink);

    // 3. Growth tier-by-tier animation
    const gp = THREE.MathUtils.clamp(growthProgress, 0, 1);
    const groundScale = THREE.MathUtils.smoothstep(gp, 0, 0.14);
    this.groundGroup.scale.setScalar(groundScale);
    this.innerCone.scale.set(
      THREE.MathUtils.smoothstep(gp, 0.04, 0.65),
      THREE.MathUtils.smoothstep(gp, 0.04, 0.72),
      THREE.MathUtils.smoothstep(gp, 0.04, 0.65),
    );

    for (const tier of this.tiers) {
      const local = THREE.MathUtils.smoothstep(gp, tier.threshold, tier.threshold + 0.18);
      tier.group.visible = local > 0.01;
      tier.group.scale.setScalar(local);
    }

    for (const seg of this.garlandSegments) {
      const local = THREE.MathUtils.smoothstep(gp, seg.threshold, seg.threshold + 0.10);
      seg.mesh.visible = local > 0.01;
      seg.mesh.scale.setScalar(local);
    }

    for (const b of this.baubles) {
      const local = THREE.MathUtils.smoothstep(gp, b.threshold, b.threshold + 0.12);
      b.mesh.visible = local > 0.01;
      b.mesh.scale.setScalar(b.baseScale * local);
    }

    for (const fl of this.fairyLights) {
      const local = THREE.MathUtils.smoothstep(gp, fl.threshold, fl.threshold + 0.12);
      fl.mesh.visible = local > 0.01;
      fl.mesh.scale.setScalar(local);
      const twinkle = 0.55 + 0.45 * Math.sin(elapsed * fl.speed + fl.phase);
      fl.material.emissiveIntensity = 0.65 + twinkle * 1.45;
    }

    // Lobby live bulbs
    for (let i = 0; i < this.lobbyBulbs.length; i++) {
      const bulb = this.lobbyBulbs[i];
      if (!bulb.mesh.visible || gp < 0.75) {
        bulb.mesh.scale.setScalar(0.001);
        continue;
      }
      if (bulb.pulseTimer > 0) {
        bulb.pulseTimer = Math.max(0, bulb.pulseTimer - dt * 1.15);
      }
      const breathe = 0.8 + 0.25 * Math.sin(elapsed * 2.8 + i * 0.6);
      const flare = 1 + Math.sin(bulb.pulseTimer * Math.PI) * 1.45;
      bulb.mesh.scale.setScalar(flare);
      bulb.material.emissiveIntensity = 1.1 * breathe + bulb.pulseTimer * 2.4;
    }

    // Gifts pop in cleanly near completion
    const giftsLocal = THREE.MathUtils.smoothstep(gp, 0.72, 0.90);
    this.giftsGroup.visible = giftsLocal > 0.01;
    this.giftsGroup.scale.setScalar(giftsLocal);

    // Star topper + radial burst rays
    const starLocal = THREE.MathUtils.smoothstep(gp, 0.82, 0.96);
    this.starGroup.visible = starLocal > 0.01;
    const starPulse = 1 + starBurstIntensity * 0.42 + Math.sin(elapsed * 2.6) * 0.05;
    this.starGroup.scale.setScalar(starLocal * starPulse);
    this.starGroup.rotation.y = elapsed * 0.55;
    this.starMaterial.emissiveIntensity = 1.35 + starBurstIntensity * 2.2;
    this.rayMaterial.opacity = Math.min(1, 0.22 + starBurstIntensity * 0.78);
    for (let i = 0; i < this.starRays.length; i++) {
      const ray = this.starRays[i];
      const baseLen = i % 2 === 0 ? 1.0 : 0.65;
      ray.scale.set(1 + starBurstIntensity * 0.4, baseLen * (0.45 + starBurstIntensity * 1.15), 1);
    }

    // 4. Snowfall motion
    const activeSnow = Math.max(0, Math.min(this.snowCount, Math.round(this.snowCount * snowDensity)));
    this.snowPoints.geometry.setDrawRange(0, activeSnow);
    for (let i = 0; i < activeSnow; i++) {
      const idx = i * 3;
      this.snowPositions[idx] +=
        (this.snowVelocities[idx] + Math.sin(elapsed * 0.9 + this.snowVelocities[idx + 2]) * 0.18) * dt;
      this.snowPositions[idx + 1] += this.snowVelocities[idx + 1] * dt;

      if (this.snowPositions[idx + 1] < -4.2) {
        this.snowPositions[idx + 1] = 4.5;
        this.snowPositions[idx] = (Math.random() - 0.5) * 14;
      }
    }
    (this.snowPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    // 5. Vortex explosion / convergence particle cloud
    if (vortexAmount > 0.01 || convergeAmount > 0.01) {
      this.vortexPoints.visible = true;
      this.vortexMaterial.opacity = Math.min(1, vortexAmount * 1.8);
      this.vortexMaterial.size = 0.16 + vortexAmount * 0.06;

      for (let i = 0; i < this.vortexData.length; i++) {
        const d = this.vortexData[i];
        // Spiral vortex expansion
        const swirlAngle = d.angleOffset + vortexAmount * d.spinRate * 2.8;
        const r = THREE.MathUtils.lerp(
          Math.hypot(d.home.x, d.home.z),
          d.radiusOut * (1 - convergeAmount * 0.38),
          vortexAmount,
        );
        const yVortex = THREE.MathUtils.lerp(d.home.y, d.heightBias * (1 - convergeAmount * 0.55), vortexAmount);

        // Converge into glowing circular halo framing the center reveal card
        const haloAngle = d.angleOffset + elapsed * 0.55;
        const haloR = 2.65 + (i % 13) * 0.14;
        const haloX = Math.cos(haloAngle) * haloR;
        const haloY = Math.sin(haloAngle) * haloR * 0.78;
        const haloZ = ((i % 7) - 3) * 0.25;

        const vx = Math.cos(swirlAngle) * r;
        const vz = Math.sin(swirlAngle) * r;

        this.vortexPositions[i * 3] = THREE.MathUtils.lerp(vx, haloX, convergeAmount);
        this.vortexPositions[i * 3 + 1] = THREE.MathUtils.lerp(yVortex, haloY, convergeAmount);
        this.vortexPositions[i * 3 + 2] = THREE.MathUtils.lerp(vz, haloZ, convergeAmount);
      }
      (this.vortexPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    } else {
      this.vortexPoints.visible = false;
    }
  }

  dispose(): void {
    for (const item of this.disposables) {
      item.dispose();
    }
  }
}
