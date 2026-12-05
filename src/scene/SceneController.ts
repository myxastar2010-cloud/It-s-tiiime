import * as THREE from 'three';
import {
  BloomEffect,
  EffectComposer,
  EffectPass,
  NoiseEffect,
  RenderPass,
  VignetteEffect,
  BlendFunction,
} from 'postprocessing';
import type { ThemePreset } from '../../shared/types';
import { AsciiEffect } from './AsciiEffect';
import { createBackdropScene } from './BackdropScenes';
import { BACKDROP_META, type BackdropId } from './backdrops';
import type { BackdropSceneAdapter } from './HolidayTreeBuilder';
import { QuarksVfx } from './QuarksVfx';
import {
  CHARSET_PRESETS,
  DEFAULT_LAB_CONFIG,
  SCENE_THEMES,
  type MotionLabConfig,
} from './palettes';

export type SceneMode =
  | 'GROW_IDLE'
  | 'LOBBY_ALIVE'
  | 'ACT1_COUNTDOWN'
  | 'ACT2_VORTEX'
  | 'ACT3_CONVERGE'
  | 'REVEAL_SETTLED';

export interface TelemetrySnapshot {
  rotationDeg: number;
  glyphCount: number;
  fps: number;
  mode: SceneMode;
  backdrop: BackdropId;
}

export class SceneController {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;

  private asciiEffect: AsciiEffect;
  private bloomEffect: BloomEffect;
  private activeBackdrop: BackdropSceneAdapter;
  private quarks: QuarksVfx;

  private config: MotionLabConfig = { ...DEFAULT_LAB_CONFIG };
  private mode: SceneMode = 'GROW_IDLE';
  private reducedMotion = false;
  private isMobile = false;
  private dpr = 1;

  private growthProgress = 0;
  private starBurst = 0;
  private vortexAmount = 0;
  private convergeAmount = 0;
  private growthCompleteFlashDone = false;
  private lobbyPlayerCount = 0;

  private pointerTarget = new THREE.Vector2(0, 0);
  private pointerSmooth = new THREE.Vector2(0, 0);
  private baseCamY = 0.85;

  private rafId = 0;
  private lastTime = performance.now();
  private elapsed = 0;
  private frameCounter = 0;
  private fpsAccum = 0;
  private currentFps = 60;
  private lastTelemetryEmit = 0;
  private onTelemetry?: (snap: TelemetrySnapshot) => void;
  private disposed = false;

  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    options?: {
      initialTheme?: ThemePreset;
      initialBackdrop?: BackdropId;
      reducedMotion?: boolean;
      onTelemetry?: (snap: TelemetrySnapshot) => void;
    },
  ) {
    this.container = container;
    this.reducedMotion = Boolean(options?.reducedMotion);
    this.onTelemetry = options?.onTelemetry;
    this.isMobile = window.innerWidth < 768;
    if (this.isMobile) {
      this.config.cellSize = 9;
    }
    if (options?.initialTheme) {
      this.config.theme = options.initialTheme;
    }
    if (options?.initialBackdrop) {
      this.config.backdrop = options.initialBackdrop;
    }

    this.dpr = Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.25 : 1.75);

    this.renderer = new THREE.WebGLRenderer({
      powerPreference: 'high-performance',
      antialias: false,
      alpha: false,
      stencil: false,
    });
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.container.appendChild(this.renderer.domElement);

    const meta = BACKDROP_META[this.config.backdrop];
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(meta.voidHex);

    this.activeBackdrop = createBackdropScene(this.config.backdrop);
    this.scene.add(this.activeBackdrop.root);

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 60);
    this.updateCameraFraming(width, height);

    const ambient = new THREE.AmbientLight('#8CA4CC', 0.9);
    const keyLight = new THREE.DirectionalLight('#FFE5B4', 1.85);
    keyLight.position.set(4, 6, 5);
    const rimLight = new THREE.DirectionalLight('#5EA8FF', 1.15);
    rimLight.position.set(-5, 3, -4);
    const starPoint = new THREE.PointLight('#FFD166', 2.4, 12);
    starPoint.position.set(0, 2.8, 0.4);
    this.scene.add(ambient, keyLight, rimLight, starPoint);

    this.quarks = new QuarksVfx(this.scene, this.isMobile);

    this.composer = new EffectComposer(this.renderer, {
      frameBufferType: THREE.HalfFloatType,
    });

    this.asciiEffect = new AsciiEffect({
      charset: CHARSET_PRESETS[this.config.charset],
      cellSize: this.config.cellSize * this.dpr,
      ditherStrength: this.config.ditherStrength,
      themeMode: SCENE_THEMES[this.config.theme].shaderMode,
    });
    this.asciiEffect.setBgVoid(meta.voidHex);

    this.bloomEffect = new BloomEffect({
      intensity: this.config.bloomIntensity + meta.bloomBonus,
      luminanceThreshold: 0.34,
      luminanceSmoothing: 0.32,
      mipmapBlur: true,
    });

    const vignette = new VignetteEffect({
      eskil: false,
      offset: 0.24,
      darkness: 0.62,
    });

    const noise = new NoiseEffect({
      blendFunction: BlendFunction.SOFT_LIGHT,
    });
    noise.blendMode.opacity.value = 0.12;

    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new EffectPass(this.camera, this.asciiEffect));
    this.composer.addPass(new EffectPass(this.camera, this.bloomEffect, vignette, noise));

    this.applyConfig(this.config);
    if (this.reducedMotion) {
      this.growthProgress = 1;
    }

    this.handleResize();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    window.addEventListener('pointermove', this.onPointerMove, { passive: true });
    window.addEventListener('deviceorientation', this.onDeviceOrientation, { passive: true });

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  private updateCameraFraming(width: number, height: number): void {
    const aspect = width / Math.max(height, 1);
    const meta = BACKDROP_META[this.config.backdrop];
    this.camera.aspect = aspect;

    if (aspect < 0.72) {
      this.activeBackdrop.root.position.y = meta.treeOffsetMobileY;
      this.baseCamY = 1.05;
      this.camera.position.set(0, this.baseCamY, meta.camDistMobile);
    } else if (aspect < 1.1) {
      this.activeBackdrop.root.position.y = meta.treeOffsetDesktopY;
      this.baseCamY = 0.95;
      this.camera.position.set(0, this.baseCamY, (meta.camDistDesktop + meta.camDistMobile) * 0.5);
    } else {
      this.activeBackdrop.root.position.y = meta.treeOffsetDesktopY;
      this.baseCamY = 0.85;
      this.camera.position.set(0, this.baseCamY, meta.camDistDesktop);
    }
    this.camera.lookAt(0, this.baseCamY, 0);
    this.camera.updateProjectionMatrix();
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.isMobile = width < 768;
    this.dpr = Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.25 : 1.75);

    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(width, height, false);
    this.composer.setSize(width, height);

    const bufSize = new THREE.Vector2();
    this.renderer.getDrawingBufferSize(bufSize);
    this.asciiEffect.setSize(bufSize.x, bufSize.y);
    this.asciiEffect.setCellSize(this.config.cellSize * this.dpr);

    this.updateCameraFraming(width, height);
  }

  private onPointerMove = (e: PointerEvent): void => {
    if (this.reducedMotion) return;
    const nx = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
    const ny = (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
    this.pointerTarget.set(nx, ny);
  };

  private onDeviceOrientation = (e: DeviceOrientationEvent): void => {
    if (this.reducedMotion || e.gamma == null || e.beta == null) return;
    const nx = THREE.MathUtils.clamp(e.gamma / 35, -1, 1);
    const ny = THREE.MathUtils.clamp((e.beta - 45) / 35, -1, 1);
    this.pointerTarget.set(nx, ny);
  };

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    if (reduced) {
      this.growthProgress = 1;
      this.vortexAmount = 0;
      this.quarks.setVortexActive(false);
    }
  }

  setBackdrop(id: BackdropId): void {
    if (id === this.config.backdrop) return;
    this.config.backdrop = id;
    this.scene.remove(this.activeBackdrop.root);
    this.activeBackdrop.dispose();

    this.activeBackdrop = createBackdropScene(id);
    this.activeBackdrop.setTheme(this.config.theme);
    this.activeBackdrop.setLobbyPlayerCount(this.lobbyPlayerCount);
    this.scene.add(this.activeBackdrop.root);

    const meta = BACKDROP_META[id];
    const voidColor =
      this.config.theme === 'midnight'
        ? meta.voidHex
        : SCENE_THEMES[this.config.theme].backgroundHex;
    this.scene.background = new THREE.Color(voidColor);
    this.asciiEffect.setBgVoid(voidColor);

    this.growthProgress = this.reducedMotion ? 1 : 0.08;
    this.growthCompleteFlashDone = false;
    this.handleResize();
  }

  applyConfig(next: Partial<MotionLabConfig>): void {
    if (next.backdrop && next.backdrop !== this.config.backdrop) {
      this.setBackdrop(next.backdrop);
    }
    this.config = { ...this.config, ...next };
    const themeCfg = SCENE_THEMES[this.config.theme];
    const meta = BACKDROP_META[this.config.backdrop];
    const voidHex = this.config.theme === 'midnight' ? meta.voidHex : themeCfg.backgroundHex;

    this.scene.background = new THREE.Color(voidHex);
    this.asciiEffect.setBgVoid(voidHex);
    this.activeBackdrop.setTheme(this.config.theme);
    this.quarks.setTheme(this.config.theme);
    this.quarks.setIntensity(this.config.quarksIntensity);

    this.asciiEffect.setCharset(CHARSET_PRESETS[this.config.charset]);
    this.asciiEffect.setCellSize(this.config.cellSize * this.dpr);
    this.asciiEffect.setDitherStrength(this.config.ditherStrength);
    this.asciiEffect.setThemeMode(themeCfg.shaderMode);

    this.bloomEffect.intensity = this.config.bloomIntensity + meta.bloomBonus;
  }

  getConfig(): MotionLabConfig {
    return { ...this.config };
  }

  replayGrowth(): void {
    this.mode = 'GROW_IDLE';
    this.growthProgress = this.reducedMotion ? 1 : 0.02;
    this.vortexAmount = 0;
    this.convergeAmount = 0;
    this.starBurst = this.reducedMotion ? 0.35 : 0;
    this.growthCompleteFlashDone = false;
    this.quarks.setVortexActive(false);
    this.asciiEffect.setChromaticPulse(0);
  }

  setLobbyPlayers(count: number, newlyJoinedIndex?: number): void {
    this.lobbyPlayerCount = count;
    if (this.mode === 'GROW_IDLE') {
      this.mode = 'LOBBY_ALIVE';
    }
    this.activeBackdrop.setLobbyPlayerCount(count);
    if (typeof newlyJoinedIndex === 'number' && !this.reducedMotion) {
      const pos = this.activeBackdrop.triggerJoinPulse(newlyJoinedIndex);
      if (pos) {
        this.quarks.triggerJoinBurst(pos);
      }
      this.starBurst = Math.max(this.starBurst, 0.75);
    }
  }

  setMode(mode: SceneMode): void {
    this.mode = mode;
    if (mode === 'GROW_IDLE' || mode === 'LOBBY_ALIVE') {
      this.vortexAmount = 0;
      this.convergeAmount = 0;
      this.quarks.setVortexActive(false);
      this.asciiEffect.setChromaticPulse(0);
    } else if (mode === 'ACT1_COUNTDOWN') {
      this.growthProgress = 1;
      this.vortexAmount = 0;
      this.convergeAmount = 0;
      this.starBurst = 1.35;
      this.quarks.setVortexActive(false);
    } else if (mode === 'ACT2_VORTEX') {
      this.growthProgress = 1;
      if (!this.reducedMotion) {
        this.quarks.setVortexActive(true, this.config.quarksIntensity);
      }
    } else if (mode === 'ACT3_CONVERGE') {
      this.quarks.setVortexActive(false);
    } else if (mode === 'REVEAL_SETTLED') {
      this.quarks.setVortexActive(false);
      this.asciiEffect.setChromaticPulse(0);
    }
  }

  private loop = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.elapsed += dt;

    this.frameCounter++;
    this.fpsAccum += rawDt;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.min(120, Math.round(this.frameCounter / this.fpsAccum));
      this.frameCounter = 0;
      this.fpsAccum = 0;
    }

    this.pointerSmooth.lerp(this.pointerTarget, 1 - Math.exp(-dt * 4.5));
    const camX = this.pointerSmooth.x * 0.48;
    const camY = this.baseCamY - this.pointerSmooth.y * 0.25;
    this.camera.position.x = camX;
    this.camera.position.y = camY;
    this.camera.lookAt(0, this.baseCamY, 0);

    let effectiveRotation = this.reducedMotion ? 0.06 : this.config.rotationSpeed;

    if (this.growthProgress < 1) {
      this.growthProgress = Math.min(1, this.growthProgress + dt * 0.30);
      if (this.growthProgress >= 1 && !this.growthCompleteFlashDone) {
        this.growthCompleteFlashDone = true;
        this.starBurst = 1.25;
      }
    }

    if (this.mode === 'ACT1_COUNTDOWN') {
      effectiveRotation *= 1.8;
      this.starBurst = 0.9 + 0.45 * Math.sin(this.elapsed * 9.0);
    } else if (this.mode === 'ACT2_VORTEX') {
      effectiveRotation *= this.reducedMotion ? 0.2 : 5.2;
      if (!this.reducedMotion) {
        this.vortexAmount = Math.min(1, this.vortexAmount + dt * 1.15);
        this.convergeAmount = Math.max(0, this.convergeAmount - dt * 2.0);
        this.asciiEffect.setChromaticPulse(Math.sin(this.vortexAmount * Math.PI) * 0.9);
      }
    } else if (this.mode === 'ACT3_CONVERGE') {
      effectiveRotation *= 0.85;
      if (!this.reducedMotion) {
        this.vortexAmount = 1;
        this.convergeAmount = Math.min(1, this.convergeAmount + dt * 1.1);
        this.asciiEffect.setChromaticPulse(Math.max(0, 0.45 * (1 - this.convergeAmount)));
      }
    } else if (this.mode === 'REVEAL_SETTLED') {
      effectiveRotation *= 0.55;
      if (!this.reducedMotion) {
        this.vortexAmount = 1;
        this.convergeAmount = 1;
      }
      this.asciiEffect.setChromaticPulse(0);
    } else {
      this.starBurst = Math.max(0.18, this.starBurst - dt * 0.65);
    }

    const meta = BACKDROP_META[this.config.backdrop];
    const climaxBloom =
      this.mode === 'ACT2_VORTEX'
        ? 0.42
        : this.mode === 'ACT1_COUNTDOWN'
          ? 0.25
          : Math.max(0, (this.starBurst - 0.4) * 0.25);
    this.bloomEffect.intensity = this.config.bloomIntensity + meta.bloomBonus + climaxBloom;

    this.activeBackdrop.update({
      dt,
      elapsed: this.elapsed,
      growthProgress: this.growthProgress,
      rotationSpeed: effectiveRotation,
      starBurstIntensity: this.starBurst,
      vortexAmount: this.vortexAmount,
      convergeAmount: this.convergeAmount,
      snowDensity: this.reducedMotion ? 0.35 : this.config.snowDensity,
    });

    this.quarks.update(dt);
    this.composer.render(dt);

    if (this.onTelemetry && now - this.lastTelemetryEmit > 180) {
      this.lastTelemetryEmit = now;
      const buf = new THREE.Vector2();
      this.renderer.getDrawingBufferSize(buf);
      const cellPx = Math.max(4, this.config.cellSize * this.dpr);
      const cols = Math.floor(buf.x / cellPx);
      const rows = Math.floor(buf.y / cellPx);
      this.onTelemetry({
        rotationDeg: this.activeBackdrop.getRotationDeg(),
        glyphCount: cols * rows,
        fps: this.currentFps,
        mode: this.mode,
        backdrop: this.config.backdrop,
      });
    }
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('deviceorientation', this.onDeviceOrientation);
    this.activeBackdrop.dispose();
    this.quarks.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
