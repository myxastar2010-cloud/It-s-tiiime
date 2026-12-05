import * as THREE from 'three';
import type { ThemePreset } from '../../shared/types';
import type { BackdropId } from './backdrops';
import {
  HolidayTreeAssembly,
  type BackdropSceneAdapter,
  type TreeUpdateParams,
} from './HolidayTreeBuilder';
import { SCENE_THEMES, type SceneThemeConfig } from './palettes';

function createCircleSprite(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.85)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

interface VortexPoint {
  home: THREE.Vector3;
  angleOffset: number;
  radiusOut: number;
  heightBias: number;
  spinRate: number;
}

interface LobbyLightNode {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  pulse: number;
}

/**
 * Shared foundation for non-tree 3D ASCII backdrops:
 * provides snowfall, 60 live lobby lights, and a 3,200-point colored vortex dissolve cloud.
 */
abstract class BaseBackdropScene implements BackdropSceneAdapter {
  readonly root = new THREE.Group();
  protected readonly stageGroup = new THREE.Group();
  protected readonly solidGroup = new THREE.Group();
  protected readonly snowGroup = new THREE.Group();

  protected theme: SceneThemeConfig = SCENE_THEMES.midnight;
  protected disposables: Array<{ dispose: () => void }> = [];
  protected particleTex: THREE.CanvasTexture;

  private snowPoints!: THREE.Points;
  private snowPositions!: Float32Array;
  private snowVelocities!: Float32Array;
  private snowCount = 420;

  private lobbyLights: LobbyLightNode[] = [];
  private activeLobbyCount = 0;

  private vortexPoints!: THREE.Points;
  private vortexData: VortexPoint[] = [];
  private vortexPositions!: Float32Array;
  private vortexColors!: Float32Array;
  private vortexMaterial!: THREE.PointsMaterial;

  constructor() {
    this.particleTex = createCircleSprite();
    this.disposables.push(this.particleTex);

    this.root.add(this.stageGroup);
    this.root.add(this.snowGroup);
    this.stageGroup.add(this.solidGroup);

    this.initSnowfall();
    this.initLobbyLights();
  }

  protected track<T extends { dispose: () => void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private initSnowfall(): void {
    this.snowPositions = new Float32Array(this.snowCount * 3);
    this.snowVelocities = new Float32Array(this.snowCount * 3);
    for (let i = 0; i < this.snowCount; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 14;
      this.snowPositions[i * 3 + 1] = (Math.random() - 0.5) * 9;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 10 - 1;
      this.snowVelocities[i * 3] = (Math.random() - 0.5) * 0.2;
      this.snowVelocities[i * 3 + 1] = -(0.28 + Math.random() * 0.55);
      this.snowVelocities[i * 3 + 2] = Math.random() * Math.PI * 2;
    }
    const geo = this.track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    const mat = this.track(
      new THREE.PointsMaterial({
        color: '#EAF3FF',
        size: 0.13,
        map: this.particleTex,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.snowPoints = new THREE.Points(geo, mat);
    this.snowGroup.add(this.snowPoints);
  }

  private initLobbyLights(): void {
    const geo = this.track(new THREE.SphereGeometry(0.075, 8, 8));
    for (let i = 0; i < 60; i++) {
      const mat = this.track(
        new THREE.MeshStandardMaterial({
          color: '#FFE08A',
          emissive: new THREE.Color('#FFE08A'),
          emissiveIntensity: 1.4,
          roughness: 0.25,
        }),
      );
      const mesh = new THREE.Mesh(geo, mat);
      const a = i * 2.39996;
      const r = 1.6 + (i % 7) * 0.22;
      const y = -0.6 + ((i % 12) / 11) * 2.6;
      mesh.position.set(Math.cos(a) * r, y, Math.sin(a) * r * 0.65);
      mesh.visible = false;
      this.solidGroup.add(mesh);
      this.lobbyLights.push({ mesh, mat, pulse: 0 });
    }
  }

  protected initVortexPalette(palette: THREE.Color[], sampleBox: [number, number, number]): void {
    const count = 3000;
    this.vortexPositions = new Float32Array(count * 3);
    this.vortexColors = new Float32Array(count * 3);

    const [sx, sy, sz] = sampleBox;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const rad = Math.pow(Math.random(), 0.65);
      const pos = new THREE.Vector3(
        Math.cos(a) * sx * rad,
        (Math.random() - 0.45) * sy,
        Math.sin(a) * sz * rad,
      );
      const col = palette[i % palette.length];
      this.vortexData.push({
        home: pos,
        angleOffset: Math.atan2(pos.z, pos.x),
        radiusOut: 2.3 + Math.random() * 4.5,
        heightBias: (Math.random() - 0.45) * 4.6,
        spinRate: 2.0 + Math.random() * 2.6,
      });
      this.vortexPositions[i * 3] = pos.x;
      this.vortexPositions[i * 3 + 1] = pos.y;
      this.vortexPositions[i * 3 + 2] = pos.z;
      this.vortexColors[i * 3] = col.r;
      this.vortexColors[i * 3 + 1] = col.g;
      this.vortexColors[i * 3 + 2] = col.b;
    }

    const geo = this.track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(this.vortexPositions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.vortexColors, 3));
    this.vortexMaterial = this.track(
      new THREE.PointsMaterial({
        size: 0.16,
        vertexColors: true,
        map: this.particleTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.vortexPoints = new THREE.Points(geo, this.vortexMaterial);
    this.vortexPoints.visible = false;
    this.stageGroup.add(this.vortexPoints);
  }

  setTheme(preset: ThemePreset): void {
    this.theme = SCENE_THEMES[preset];
  }

  setLobbyPlayerCount(count: number): void {
    this.activeLobbyCount = Math.max(0, Math.min(60, count));
    for (let i = 0; i < this.lobbyLights.length; i++) {
      this.lobbyLights[i].mesh.visible = i < this.activeLobbyCount;
    }
  }

  triggerJoinPulse(playerIndex: number): THREE.Vector3 | null {
    const idx = Math.max(0, Math.min(59, playerIndex));
    const node = this.lobbyLights[idx];
    if (!node) return null;
    node.mesh.visible = true;
    node.pulse = 1;
    const pos = new THREE.Vector3();
    node.mesh.getWorldPosition(pos);
    return pos;
  }

  getRotationDeg(): number {
    const deg = ((this.stageGroup.rotation.y * 180) / Math.PI) % 360;
    return deg < 0 ? deg + 360 : deg;
  }

  protected abstract updateScene(params: TreeUpdateParams): void;

  update(params: TreeUpdateParams): void {
    const { dt, elapsed, growthProgress, vortexAmount, convergeAmount, snowDensity } = params;

    const solidVisible = vortexAmount < 0.25;
    this.solidGroup.visible = solidVisible;
    const gp = THREE.MathUtils.smoothstep(growthProgress, 0, 0.85);
    const shrink = Math.max(0.001, 1 - vortexAmount * 3.8);
    this.solidGroup.scale.setScalar(gp * shrink);

    // Lobby bulbs pulse
    for (let i = 0; i < this.lobbyLights.length; i++) {
      const node = this.lobbyLights[i];
      if (!node.mesh.visible) continue;
      if (node.pulse > 0) node.pulse = Math.max(0, node.pulse - dt * 1.1);
      const breathe = 0.8 + 0.25 * Math.sin(elapsed * 2.5 + i);
      node.mesh.scale.setScalar(1 + Math.sin(node.pulse * Math.PI) * 1.3);
      node.mat.emissiveIntensity = 1.1 * breathe + node.pulse * 2.2;
    }

    // Snowfall
    const activeSnow = Math.max(0, Math.min(this.snowCount, Math.round(this.snowCount * snowDensity)));
    this.snowPoints.geometry.setDrawRange(0, activeSnow);
    for (let i = 0; i < activeSnow; i++) {
      const idx = i * 3;
      this.snowPositions[idx] +=
        (this.snowVelocities[idx] + Math.sin(elapsed * 0.9 + this.snowVelocities[idx + 2]) * 0.16) * dt;
      this.snowPositions[idx + 1] += this.snowVelocities[idx + 1] * dt;
      if (this.snowPositions[idx + 1] < -4.2) {
        this.snowPositions[idx + 1] = 4.5;
        this.snowPositions[idx] = (Math.random() - 0.5) * 14;
      }
    }
    (this.snowPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    // Vortex dissolve
    if (this.vortexPoints && (vortexAmount > 0.01 || convergeAmount > 0.01)) {
      this.vortexPoints.visible = true;
      this.vortexMaterial.opacity = Math.min(1, vortexAmount * 1.8);
      for (let i = 0; i < this.vortexData.length; i++) {
        const d = this.vortexData[i];
        const swirlAngle = d.angleOffset + vortexAmount * d.spinRate * 2.8;
        const r = THREE.MathUtils.lerp(
          Math.hypot(d.home.x, d.home.z),
          d.radiusOut * (1 - convergeAmount * 0.38),
          vortexAmount,
        );
        const yVortex = THREE.MathUtils.lerp(d.home.y, d.heightBias * (1 - convergeAmount * 0.55), vortexAmount);
        const haloAngle = d.angleOffset + elapsed * 0.55;
        const haloR = 2.65 + (i % 13) * 0.14;
        const haloX = Math.cos(haloAngle) * haloR;
        const haloY = Math.sin(haloAngle) * haloR * 0.78;
        const haloZ = ((i % 7) - 3) * 0.25;

        this.vortexPositions[i * 3] = THREE.MathUtils.lerp(Math.cos(swirlAngle) * r, haloX, convergeAmount);
        this.vortexPositions[i * 3 + 1] = THREE.MathUtils.lerp(yVortex, haloY, convergeAmount);
        this.vortexPositions[i * 3 + 2] = THREE.MathUtils.lerp(Math.sin(swirlAngle) * r, haloZ, convergeAmount);
      }
      (this.vortexPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    } else if (this.vortexPoints) {
      this.vortexPoints.visible = false;
    }

    this.updateScene(params);
  }

  dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}

/* ============================================================================
 * 1. Aurora Borealis & Alpine Peaks
 * ========================================================================== */
class AuroraPeaksScene extends BaseBackdropScene {
  private ribbons: Array<{ geo: THREE.PlaneGeometry; basePos: Float32Array; phase: number }> = [];

  constructor() {
    super();

    // Snow-capped mountain range
    const mountainMat = this.track(
      new THREE.MeshStandardMaterial({ color: '#1B2D47', emissive: '#0B172A', emissiveIntensity: 0.45, roughness: 0.85 }),
    );
    const capMat = this.track(
      new THREE.MeshStandardMaterial({ color: '#E8F3FF', emissive: '#6BA4E8', emissiveIntensity: 0.42, roughness: 0.6 }),
    );

    const peaks = [
      { x: -2.4, y: -1.3, z: -0.9, r: 1.55, h: 2.3 },
      { x: -1.1, y: -1.0, z: -0.4, r: 1.65, h: 2.95 },
      { x: 0.25, y: -0.85, z: 0.1, r: 1.85, h: 3.35 },
      { x: 1.55, y: -1.05, z: -0.5, r: 1.55, h: 2.75 },
      { x: 2.65, y: -1.35, z: -1.1, r: 1.4, h: 2.15 },
    ];

    for (const pk of peaks) {
      const coneGeo = this.track(new THREE.ConeGeometry(pk.r, pk.h, 6));
      const cone = new THREE.Mesh(coneGeo, mountainMat);
      cone.position.set(pk.x, pk.y, pk.z);
      this.solidGroup.add(cone);

      const capGeo = this.track(new THREE.ConeGeometry(pk.r * 0.44, pk.h * 0.42, 6));
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(pk.x, pk.y + pk.h * 0.30, pk.z);
      this.solidGroup.add(cap);
    }

    // 3 waving aurora curtains
    const ribbonSpecs = [
      { y: 1.45, z: -0.7, cLow: '#1CD67B', cHigh: '#46D6FF', phase: 0.0 },
      { y: 1.75, z: -1.4, cLow: '#2DE39D', cHigh: '#7EA8FF', phase: 2.1 },
      { y: 1.15, z: 0.15, cLow: '#38F296', cHigh: '#A9F5FF', phase: 4.0 },
    ];

    for (const sp of ribbonSpecs) {
      const geo = this.track(new THREE.PlaneGeometry(7.2, 1.85, 44, 10));
      const posAttr = geo.attributes.position as THREE.BufferAttribute;
      const colors = new Float32Array(posAttr.count * 3);
      const low = new THREE.Color(sp.cLow);
      const high = new THREE.Color(sp.cHigh);

      for (let i = 0; i < posAttr.count; i++) {
        const v = (posAttr.getY(i) + 0.925) / 1.85;
        const c = low.clone().lerp(high, v);
        // Fade intensity near top/bottom edges
        const edgeFade = Math.sin(v * Math.PI);
        colors[i * 3] = c.r * edgeFade * 1.25;
        colors[i * 3 + 1] = c.g * edgeFade * 1.25;
        colors[i * 3 + 2] = c.b * edgeFade * 1.25;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

      const mat = this.track(
        new THREE.MeshBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0.88,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, sp.y, sp.z);
      mesh.rotation.x = -0.18;
      this.solidGroup.add(mesh);

      this.ribbons.push({
        geo,
        basePos: new Float32Array(posAttr.array as Float32Array),
        phase: sp.phase,
      });
    }

    this.initVortexPalette(
      [new THREE.Color('#2EE68A'), new THREE.Color('#46D6FF'), new THREE.Color('#E8F3FF')],
      [2.8, 3.2, 1.5],
    );
  }

  protected updateScene(params: TreeUpdateParams): void {
    const { elapsed, rotationSpeed } = params;
    this.stageGroup.rotation.y = Math.sin(elapsed * 0.28 * Math.max(0.3, rotationSpeed)) * 0.24;

    for (const r of this.ribbons) {
      const attr = r.geo.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < attr.count; i++) {
        const bx = r.basePos[i * 3];
        const by = r.basePos[i * 3 + 1];
        const bz = r.basePos[i * 3 + 2];
        const wave = Math.sin(bx * 0.85 + elapsed * 1.35 + r.phase) * 0.55;
        const ripple = Math.cos(bx * 1.7 - elapsed * 0.9 + r.phase) * 0.22;
        arr[i * 3 + 1] = by + Math.sin(bx * 0.6 + elapsed * 0.8 + r.phase) * 0.22;
        arr[i * 3 + 2] = bz + wave + ripple;
      }
      attr.needsUpdate = true;
    }
  }
}

/* ============================================================================
 * 2. Crystal Snow Globe
 * ========================================================================== */
class WinterGlobeScene extends BaseBackdropScene {
  private interiorSnow!: THREE.Points;
  private interiorPos!: Float32Array;
  private interiorCount = 180;

  constructor() {
    super();

    // Walnut & brass pedestal
    const baseMat = this.track(
      new THREE.MeshStandardMaterial({ color: '#4A2B18', emissive: '#221006', emissiveIntensity: 0.4, roughness: 0.45 }),
    );
    const goldMat = this.track(
      new THREE.MeshStandardMaterial({ color: '#F5C869', emissive: '#F5C869', emissiveIntensity: 0.7, metalness: 0.7, roughness: 0.25 }),
    );

    const ped1 = new THREE.Mesh(this.track(new THREE.CylinderGeometry(1.55, 1.85, 0.75, 28)), baseMat);
    ped1.position.y = -1.65;
    const collar = new THREE.Mesh(this.track(new THREE.TorusGeometry(1.55, 0.08, 10, 36)), goldMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = -1.25;
    this.solidGroup.add(ped1, collar);

    // Snow floor inside globe
    const snowFloorMat = this.track(
      new THREE.MeshStandardMaterial({ color: '#EAF4FF', emissive: '#5882B8', emissiveIntensity: 0.38, roughness: 0.8 }),
    );
    const snowFloor = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(1.78, 1.48, 0.35, 32)),
      snowFloorMat,
    );
    snowFloor.position.y = -1.06;
    this.solidGroup.add(snowFloor);

    // Cozy miniature cabin with warm glowing window
    const wallMat = this.track(
      new THREE.MeshStandardMaterial({ color: '#7D4E2D', emissive: '#3D210E', emissiveIntensity: 0.45, roughness: 0.7 }),
    );
    const roofMat = this.track(
      new THREE.MeshStandardMaterial({ color: '#F2F7FF', emissive: '#89B4E8', emissiveIntensity: 0.35, roughness: 0.65 }),
    );
    const winMat = this.track(
      new THREE.MeshStandardMaterial({ color: '#FFE082', emissive: '#FFB74D', emissiveIntensity: 2.2 }),
    );

    const cabin = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.82, 0.56, 0.74)), wallMat);
    cabin.position.set(0.15, -0.62, 0.05);
    const roof = new THREE.Mesh(this.track(new THREE.ConeGeometry(0.72, 0.55, 4)), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(0.15, -0.09, 0.05);
    const win = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.24, 0.22, 0.78)), winMat);
    win.position.set(0.15, -0.60, 0.05);
    this.solidGroup.add(cabin, roof, win);

    // Miniature pines inside globe
    const pineMat = this.track(
      new THREE.MeshStandardMaterial({ color: '#249154', emissive: '#145C33', emissiveIntensity: 0.48, roughness: 0.7 }),
    );
    const treePositions = [
      [-0.78, -0.52, 0.35, 0.9],
      [-0.55, -0.45, -0.58, 1.1],
      [0.88, -0.55, -0.35, 0.85],
      [0.78, -0.60, 0.58, 0.72],
    ];
    for (const [tx, ty, tz, s] of treePositions) {
      const t1 = new THREE.Mesh(this.track(new THREE.ConeGeometry(0.32 * s, 0.85 * s, 7)), pineMat);
      t1.position.set(tx, ty, tz);
      const t2 = new THREE.Mesh(this.track(new THREE.ConeGeometry(0.24 * s, 0.65 * s, 7)), pineMat);
      t2.position.set(tx, ty + 0.36 * s, tz);
      this.solidGroup.add(t1, t2);
    }

    // Crystal globe wireframe rings & subtle glass shell
    const ringMat = this.track(
      new THREE.MeshBasicMaterial({
        color: '#CBE8FF',
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
      }),
    );
    const globeR = 2.02;
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(this.track(new THREE.TorusGeometry(globeR, 0.032, 8, 56)), ringMat);
      ring.position.y = 0.28;
      ring.rotation.y = (i * Math.PI) / 3;
      this.solidGroup.add(ring);
    }
    const equ = new THREE.Mesh(this.track(new THREE.TorusGeometry(globeR, 0.024, 8, 56)), ringMat);
    equ.position.y = 0.28;
    equ.rotation.x = Math.PI / 2;
    this.solidGroup.add(equ);

    // Swirling snow inside globe
    this.interiorPos = new Float32Array(this.interiorCount * 3);
    for (let i = 0; i < this.interiorCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 1.65;
      this.interiorPos[i * 3] = Math.cos(a) * r;
      this.interiorPos[i * 3 + 1] = -0.8 + Math.random() * 2.2;
      this.interiorPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const iGeo = this.track(new THREE.BufferGeometry());
    iGeo.setAttribute('position', new THREE.BufferAttribute(this.interiorPos, 3));
    const iMat = this.track(
      new THREE.PointsMaterial({
        color: '#FFFFFF',
        size: 0.12,
        map: this.particleTex,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.interiorSnow = new THREE.Points(iGeo, iMat);
    this.solidGroup.add(this.interiorSnow);

    this.initVortexPalette(
      [new THREE.Color('#CBE8FF'), new THREE.Color('#F5C869'), new THREE.Color('#34C769')],
      [2.0, 2.5, 2.0],
    );
  }

  protected updateScene(params: TreeUpdateParams): void {
    const { dt, elapsed, rotationSpeed } = params;
    this.stageGroup.rotation.y += dt * rotationSpeed * 0.72;

    for (let i = 0; i < this.interiorCount; i++) {
      const idx = i * 3;
      this.interiorPos[idx + 1] -= dt * 0.45;
      if (this.interiorPos[idx + 1] < -0.85) {
        this.interiorPos[idx + 1] = 1.65;
      }
      const x = this.interiorPos[idx];
      const z = this.interiorPos[idx + 2];
      const swirl = dt * 0.8;
      this.interiorPos[idx] = x * Math.cos(swirl) - z * Math.sin(swirl);
      this.interiorPos[idx + 2] = x * Math.sin(swirl) + z * Math.cos(swirl);
    }
    (this.interiorSnow.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    void elapsed;
  }
}

/* ============================================================================
 * 3. Warm Fireplace Hearth
 * ========================================================================== */
class FireplaceHearthScene extends BaseBackdropScene {
  private flames: Array<{ mesh: THREE.Mesh; baseX: number; baseY: number; phase: number; speed: number }> = [];
  private sparks!: THREE.Points;
  private sparkPos!: Float32Array;
  private sparkCount = 120;

  constructor() {
    super();

    const stoneMat = this.track(
      new THREE.MeshStandardMaterial({ color: '#332C28', emissive: '#1B130E', emissiveIntensity: 0.4, roughness: 0.9 }),
    );
    const mantleMat = this.track(
      new THREE.MeshStandardMaterial({ color: '#5A3A24', emissive: '#29170A', emissiveIntensity: 0.4, roughness: 0.6 }),
    );
    const logMat = this.track(
      new THREE.MeshStandardMaterial({ color: '#3B2313', emissive: '#6E260A', emissiveIntensity: 0.45, roughness: 0.85 }),
    );

    // Hearth frame: left/right pillars, mantle beam, hearth slab
    const slab = new THREE.Mesh(this.track(new THREE.BoxGeometry(4.4, 0.34, 1.5)), stoneMat);
    slab.position.set(0, -1.75, 0);
    const leftPillar = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.75, 2.9, 1.1)), stoneMat);
    leftPillar.position.set(-1.7, -0.25, -0.1);
    const rightPillar = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.75, 2.9, 1.1)), stoneMat);
    rightPillar.position.set(1.7, -0.25, -0.1);
    const header = new THREE.Mesh(this.track(new THREE.BoxGeometry(4.3, 0.65, 1.15)), stoneMat);
    header.position.set(0, 1.25, -0.1);
    const mantle = new THREE.Mesh(this.track(new THREE.BoxGeometry(4.65, 0.24, 1.35)), mantleMat);
    mantle.position.set(0, 1.66, 0);
    this.solidGroup.add(slab, leftPillar, rightPillar, header, mantle);

    // Candles on mantle
    const candleMat = this.track(
      new THREE.MeshStandardMaterial({ color: '#FFF0D6', emissive: '#FFB84D', emissiveIntensity: 0.55 }),
    );
    const flameDotMat = this.track(
      new THREE.MeshBasicMaterial({ color: '#FFE082' }),
    );
    for (const cx of [-1.55, -1.28, 1.32, 1.6]) {
      const h = cx < 0 ? 0.38 : 0.44;
      const cMesh = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.08, 0.08, h, 8)), candleMat);
      cMesh.position.set(cx, 1.78 + h * 0.5, 0.28);
      const fDot = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.06, 8, 8)), flameDotMat);
      fDot.position.set(cx, 1.78 + h + 0.09, 0.28);
      this.solidGroup.add(cMesh, fDot);
    }

    // Firewood logs
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.18, 0.19, 1.6, 10)), logMat);
      log.rotation.z = Math.PI / 2 + (i - 1) * 0.16;
      log.rotation.y = (i - 1) * 0.35;
      log.position.set((i - 1) * 0.14, -1.35 + (i === 1 ? 0.16 : 0), 0.1);
      this.solidGroup.add(log);
    }

    // Multi-layer flickering flames
    const flameColors = ['#FF4D26', '#FF8C2B', '#FFD166', '#FFF3B8'];
    for (let i = 0; i < 14; i++) {
      const ratio = i / 13;
      const col = flameColors[i % flameColors.length];
      const fMat = this.track(
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.88,
          blending: THREE.AdditiveBlending,
        }),
      );
      const fGeo = this.track(new THREE.ConeGeometry(0.22 + (1 - ratio) * 0.12, 1.05 + (i % 3) * 0.35, 7));
      const mesh = new THREE.Mesh(fGeo, fMat);
      const bx = (ratio - 0.5) * 1.45;
      const by = -0.78 + (i % 3) * 0.16;
      mesh.position.set(bx, by, (Math.random() - 0.5) * 0.3);
      this.solidGroup.add(mesh);
      this.flames.push({
        mesh,
        baseX: bx,
        baseY: by,
        phase: i * 1.15,
        speed: 4.5 + (i % 4) * 1.4,
      });
    }

    // Rising glowing ember sparks
    this.sparkPos = new Float32Array(this.sparkCount * 3);
    for (let i = 0; i < this.sparkCount; i++) {
      this.sparkPos[i * 3] = (Math.random() - 0.5) * 1.6;
      this.sparkPos[i * 3 + 1] = -1.2 + Math.random() * 2.1;
      this.sparkPos[i * 3 + 2] = (Math.random() - 0.5) * 0.6;
    }
    const sGeo = this.track(new THREE.BufferGeometry());
    sGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3));
    const sMat = this.track(
      new THREE.PointsMaterial({
        color: '#FFB84D',
        size: 0.13,
        map: this.particleTex,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.sparks = new THREE.Points(sGeo, sMat);
    this.solidGroup.add(this.sparks);

    this.initVortexPalette(
      [new THREE.Color('#FF5A2B'), new THREE.Color('#FFB84D'), new THREE.Color('#FFF0B8')],
      [2.0, 2.8, 1.2],
    );
  }

  protected updateScene(params: TreeUpdateParams): void {
    const { dt, elapsed, rotationSpeed } = params;
    this.stageGroup.rotation.y = Math.sin(elapsed * 0.32 * Math.max(0.3, rotationSpeed)) * 0.22;

    for (const f of this.flames) {
      const sway = Math.sin(elapsed * f.speed + f.phase) * 0.12;
      const stretch = 0.8 + 0.35 * Math.sin(elapsed * (f.speed * 1.3) + f.phase);
      f.mesh.position.x = f.baseX + sway;
      f.mesh.position.y = f.baseY + (stretch - 1) * 0.25;
      f.mesh.scale.set(0.85 + 0.15 * stretch, stretch, 0.85);
      f.mesh.rotation.z = -sway * 1.4;
    }

    for (let i = 0; i < this.sparkCount; i++) {
      const idx = i * 3;
      this.sparkPos[idx] += Math.sin(elapsed * 3.0 + i) * dt * 0.25;
      this.sparkPos[idx + 1] += dt * (0.65 + (i % 5) * 0.18);
      if (this.sparkPos[idx + 1] > 1.0) {
        this.sparkPos[idx + 1] = -1.25;
        this.sparkPos[idx] = (Math.random() - 0.5) * 1.4;
      }
    }
    (this.sparks.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}

/* ============================================================================
 * 4. Crystalline Frost Star Constellation
 * ========================================================================== */
class FrostConstellationScene extends BaseBackdropScene {
  private crystalGroup = new THREE.Group();
  private orbitRing = new THREE.Group();

  constructor() {
    super();
    this.solidGroup.add(this.crystalGroup);
    this.solidGroup.add(this.orbitRing);
    this.crystalGroup.position.y = 0.35;
    this.orbitRing.position.y = 0.35;

    const iceCoreMat = this.track(
      new THREE.MeshStandardMaterial({
        color: '#E6F6FF',
        emissive: '#7FD1FF',
        emissiveIntensity: 1.15,
        roughness: 0.15,
        metalness: 0.5,
      }),
    );
    const iceArmMat = this.track(
      new THREE.MeshStandardMaterial({
        color: '#88D4FF',
        emissive: '#2E78C7',
        emissiveIntensity: 0.72,
        roughness: 0.22,
        metalness: 0.45,
      }),
    );

    // Central octahedron crystal
    const core = new THREE.Mesh(this.track(new THREE.OctahedronGeometry(0.62, 0)), iceCoreMat);
    this.crystalGroup.add(core);

    // 6 major snowflake crystal arms + side dendrites
    const armGeo = this.track(new THREE.BoxGeometry(0.16, 2.3, 0.16));
    const branchGeo = this.track(new THREE.BoxGeometry(0.11, 0.85, 0.11));
    const tipGeo = this.track(new THREE.OctahedronGeometry(0.20, 0));

    for (let i = 0; i < 6; i++) {
      const armPivot = new THREE.Group();
      armPivot.rotation.z = (i * Math.PI) / 3;

      const arm = new THREE.Mesh(armGeo, iceArmMat);
      arm.position.y = 1.25;
      armPivot.add(arm);

      const tip = new THREE.Mesh(tipGeo, iceCoreMat);
      tip.position.y = 2.48;
      armPivot.add(tip);

      for (const side of [-1, 1]) {
        const b1 = new THREE.Mesh(branchGeo, iceCoreMat);
        b1.position.set(side * 0.32, 1.48, 0);
        b1.rotation.z = -side * 0.75;
        armPivot.add(b1);

        const b2 = new THREE.Mesh(branchGeo, iceArmMat);
        b2.scale.setScalar(0.68);
        b2.position.set(side * 0.25, 1.95, 0);
        b2.rotation.z = -side * 0.75;
        armPivot.add(b2);
      }

      this.crystalGroup.add(armPivot);
    }

    // Orbiting mini-crystals
    const miniGeo = this.track(new THREE.OctahedronGeometry(0.16, 0));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const m = new THREE.Mesh(miniGeo, i % 2 === 0 ? iceCoreMat : iceArmMat);
      m.position.set(Math.cos(a) * 2.9, Math.sin(a * 2) * 0.45, Math.sin(a) * 2.9);
      this.orbitRing.add(m);
    }

    this.initVortexPalette(
      [new THREE.Color('#E6F6FF'), new THREE.Color('#7FD1FF'), new THREE.Color('#4B9BFF')],
      [2.6, 2.8, 1.8],
    );
  }

  protected updateScene(params: TreeUpdateParams): void {
    const { dt, elapsed, rotationSpeed } = params;
    this.stageGroup.rotation.y += dt * rotationSpeed * 0.65;
    this.crystalGroup.rotation.z = Math.sin(elapsed * 0.35) * 0.18;
    this.crystalGroup.rotation.x = Math.cos(elapsed * 0.42) * 0.14;
    this.orbitRing.rotation.y -= dt * rotationSpeed * 0.95;
  }
}

export function createBackdropScene(id: BackdropId): BackdropSceneAdapter {
  switch (id) {
    case 'aurora-peaks':
      return new AuroraPeaksScene();
    case 'winter-globe':
      return new WinterGlobeScene();
    case 'fireplace-hearth':
      return new FireplaceHearthScene();
    case 'frost-constellation':
      return new FrostConstellationScene();
    case 'pine-tree':
    default:
      return new HolidayTreeAssembly();
  }
}
