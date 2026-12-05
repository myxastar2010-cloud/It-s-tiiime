import * as THREE from 'three';
import {
  ApplyForce,
  BatchedRenderer,
  ColorRange,
  ConstantColor,
  ConstantValue,
  ConeEmitter,
  IntervalValue,
  OrbitOverLife,
  ParticleSystem,
  PointEmitter,
  RenderMode,
  SizeOverLife,
  PiecewiseBezier,
  Bezier,
  SphereEmitter,
  Vector3 as QuarksVector3,
  Vector4 as QuarksVector4,
} from 'three.quarks';
import { SCENE_THEMES } from './palettes';
import type { ThemePreset } from '../../shared/types';

function createGlowSpriteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.85)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Manages GPU-batched particle systems via `three.quarks`:
 *  1) Ambient twinkling star & upper-tree sparks
 *  2) Localized burst when a friend joins the lobby
 *  3) Orbital energy trails during the Act 2/3 reveal vortex
 */
export class QuarksVfx {
  readonly batchRenderer: BatchedRenderer;

  private ambientSystem: ParticleSystem;
  private joinBurstSystem: ParticleSystem;
  private vortexTrailSystem: ParticleSystem;

  private spriteTexture: THREE.CanvasTexture;
  private spriteMaterial: THREE.MeshBasicMaterial;
  private trailMaterial: THREE.MeshBasicMaterial;

  private baseAmbientEmission: number;
  private isMobile: boolean;

  constructor(scene: THREE.Scene, isMobile: boolean) {
    this.isMobile = isMobile;
    this.baseAmbientEmission = isMobile ? 6 : 12;

    this.batchRenderer = new BatchedRenderer();
    scene.add(this.batchRenderer);

    this.spriteTexture = createGlowSpriteTexture();
    this.spriteMaterial = new THREE.MeshBasicMaterial({
      map: this.spriteTexture,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.trailMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const theme = SCENE_THEMES.midnight;

    // 1. Ambient star & tree crown glints
    this.ambientSystem = new ParticleSystem({
      duration: 5,
      looping: true,
      startLife: new IntervalValue(0.8, 1.8),
      startSpeed: new IntervalValue(0.15, 0.55),
      startSize: new IntervalValue(0.12, 0.24),
      startColor: new ColorRange(
        new QuarksVector4(...theme.sparkPrimary),
        new QuarksVector4(1, 1, 1, 1),
      ),
      emissionOverTime: new ConstantValue(this.baseAmbientEmission),
      shape: new SphereEmitter({ radius: 1.5, thickness: 0.9 }),
      material: this.spriteMaterial,
      renderMode: RenderMode.BillBoard,
      behaviors: [
        new SizeOverLife(
          new PiecewiseBezier([[new Bezier(0.2, 1.0, 0.8, 0.0), 0]]),
        ),
      ],
    });
    this.ambientSystem.emitter.position.set(0, 0.85, 0);
    scene.add(this.ambientSystem.emitter);
    this.batchRenderer.addSystem(this.ambientSystem);

    // 2. Join-room localized golden spark burst (triggered imperatively)
    this.joinBurstSystem = new ParticleSystem({
      duration: 1.2,
      looping: false,
      startLife: new IntervalValue(0.45, 0.9),
      startSpeed: new IntervalValue(0.9, 2.4),
      startSize: new IntervalValue(0.14, 0.28),
      startColor: new ConstantColor(new QuarksVector4(...theme.sparkPrimary)),
      emissionOverTime: new ConstantValue(0),
      shape: new PointEmitter(),
      material: this.spriteMaterial,
      renderMode: RenderMode.BillBoard,
      behaviors: [
        new SizeOverLife(
          new PiecewiseBezier([[new Bezier(1.0, 0.9, 0.4, 0.0), 0]]),
        ),
        new ApplyForce(new QuarksVector3(0, -1.6, 0), new ConstantValue(1)),
      ],
    });
    this.joinBurstSystem.pause();
    scene.add(this.joinBurstSystem.emitter);
    this.batchRenderer.addSystem(this.joinBurstSystem);

    // 3. Reveal vortex ribbon trails (Trail + OrbitOverLife + ApplyForce)
    this.vortexTrailSystem = new ParticleSystem({
      duration: 3.5,
      looping: true,
      startLife: new IntervalValue(0.9, 1.5),
      startSpeed: new IntervalValue(1.4, 3.1),
      startSize: new IntervalValue(0.08, 0.16),
      startLength: new ConstantValue(isMobile ? 8 : 14),
      startColor: new ColorRange(
        new QuarksVector4(...theme.sparkPrimary),
        new QuarksVector4(...theme.sparkSecondary),
      ),
      emissionOverTime: new ConstantValue(0),
      shape: new ConeEmitter({ radius: 1.1, angle: 1.1, thickness: 0.8 }),
      material: this.trailMaterial,
      renderMode: RenderMode.Trail,
      rendererEmitterSettings: {
        startLength: new ConstantValue(isMobile ? 8 : 14),
      },
      behaviors: [
        new OrbitOverLife(new ConstantValue(3.8), new QuarksVector3(0, 1, 0)),
        new ApplyForce(new QuarksVector3(0, 0.85, 0), new ConstantValue(1)),
        new SizeOverLife(
          new PiecewiseBezier([[new Bezier(0.6, 1.0, 0.7, 0.0), 0]]),
        ),
      ],
    });
    this.vortexTrailSystem.emitter.position.set(0, -0.5, 0);
    scene.add(this.vortexTrailSystem.emitter);
    this.batchRenderer.addSystem(this.vortexTrailSystem);
  }

  setTheme(preset: ThemePreset): void {
    const t = SCENE_THEMES[preset];
    this.ambientSystem.startColor = new ColorRange(
      new QuarksVector4(...t.sparkPrimary),
      new QuarksVector4(1, 1, 1, 1),
    );
    this.joinBurstSystem.startColor = new ConstantColor(new QuarksVector4(...t.sparkPrimary));
    this.vortexTrailSystem.startColor = new ColorRange(
      new QuarksVector4(...t.sparkPrimary),
      new QuarksVector4(...t.sparkSecondary),
    );
  }

  setIntensity(intensity: number): void {
    const clamped = Math.max(0, Math.min(2, intensity));
    this.ambientSystem.emissionOverTime = new ConstantValue(this.baseAmbientEmission * clamped);
  }

  setVortexActive(active: boolean, intensity = 1.0): void {
    const rate = active ? (this.isMobile ? 28 : 54) * Math.max(0.2, intensity) : 0;
    this.vortexTrailSystem.emissionOverTime = new ConstantValue(rate);
  }

  triggerJoinBurst(worldPos: THREE.Vector3): void {
    this.joinBurstSystem.emitter.position.copy(worldPos);
    this.joinBurstSystem.emissionOverTime = new ConstantValue(this.isMobile ? 28 : 48);
    this.joinBurstSystem.restart();
    setTimeout(() => {
      this.joinBurstSystem.emissionOverTime = new ConstantValue(0);
    }, 180);
  }

  update(dt: number): void {
    this.batchRenderer.update(Math.min(dt, 0.05));
  }

  dispose(): void {
    this.spriteTexture.dispose();
    this.spriteMaterial.dispose();
    this.trailMaterial.dispose();
  }
}
