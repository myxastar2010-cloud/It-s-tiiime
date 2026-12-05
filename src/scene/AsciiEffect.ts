import { BlendFunction, Effect } from 'postprocessing';
import { CanvasTexture, Color, LinearFilter, NearestFilter, Uniform, Vector2, Vector3 } from 'three';

const ASCII_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D uAtlas;
uniform float uCharCount;
uniform float uCellSize;
uniform vec2 uResolution;
uniform float uDitherStrength;
uniform float uThemeMode;
uniform float uChromaticPulse;
uniform vec3 uBgVoid;

float bayer4x4(vec2 p) {
  int x = int(mod(p.x, 4.0));
  int y = int(mod(p.y, 4.0));
  int idx = x + y * 4;
  float v = 0.0;
  if (idx == 0) v = 0.0;
  else if (idx == 1) v = 8.0;
  else if (idx == 2) v = 2.0;
  else if (idx == 3) v = 10.0;
  else if (idx == 4) v = 12.0;
  else if (idx == 5) v = 4.0;
  else if (idx == 6) v = 14.0;
  else if (idx == 7) v = 6.0;
  else if (idx == 8) v = 3.0;
  else if (idx == 9) v = 11.0;
  else if (idx == 10) v = 1.0;
  else if (idx == 11) v = 9.0;
  else if (idx == 12) v = 15.0;
  else if (idx == 13) v = 7.0;
  else if (idx == 14) v = 13.0;
  else v = 5.0;
  return (v + 0.5) / 16.0 - 0.5;
}

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

vec3 sampleColorCell(vec2 cellOriginUv, vec2 cellStepUv) {
  vec2 c0 = clamp(cellOriginUv + cellStepUv * vec2(0.50, 0.50), vec2(0.0), vec2(1.0));
  vec2 c1 = clamp(cellOriginUv + cellStepUv * vec2(0.24, 0.24), vec2(0.0), vec2(1.0));
  vec2 c2 = clamp(cellOriginUv + cellStepUv * vec2(0.76, 0.24), vec2(0.0), vec2(1.0));
  vec2 c3 = clamp(cellOriginUv + cellStepUv * vec2(0.24, 0.76), vec2(0.0), vec2(1.0));
  vec2 c4 = clamp(cellOriginUv + cellStepUv * vec2(0.76, 0.76), vec2(0.0), vec2(1.0));

  vec3 s0 = texture2D(inputBuffer, c0).rgb;
  vec3 s1 = texture2D(inputBuffer, c1).rgb;
  vec3 s2 = texture2D(inputBuffer, c2).rgb;
  vec3 s3 = texture2D(inputBuffer, c3).rgb;
  vec3 s4 = texture2D(inputBuffer, c4).rgb;

  vec3 avg = (s0 * 2.0 + s1 + s2 + s3 + s4) / 6.0;
  vec3 peak = max(s0, max(max(s1, s2), max(s3, s4)));
  return mix(avg, peak, 0.42);
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec2 res = max(uResolution, vec2(1.0));
  float cellPx = max(uCellSize, 4.0);
  vec2 pixelCoord = uv * res;
  vec2 cellCoord = floor(pixelCoord / cellPx);
  vec2 cellOriginUv = (cellCoord * cellPx) / res;
  vec2 cellStepUv = vec2(cellPx) / res;
  vec2 localUv = fract(pixelCoord / cellPx);

  vec3 col = sampleColorCell(cellOriginUv, cellStepUv);

  // Subtle horizontal chromatic split on climax vortex explosion
  if (uChromaticPulse > 0.001) {
    vec2 shift = vec2(uChromaticPulse * 0.006, 0.0);
    vec3 colR = sampleColorCell(cellOriginUv + shift, cellStepUv);
    vec3 colB = sampleColorCell(cellOriginUv - shift, cellStepUv);
    col = vec3(colR.r, col.g, colB.b);
  }

  float lum = clamp(luma(col), 0.0, 1.0);
  float dithered = clamp(lum + bayer4x4(cellCoord) * uDitherStrength, 0.0, 1.0);

  // Boost dark-mid visibility slightly while keeping background cleanly black
  float shaped = pow(dithered, 0.86);
  float charIndex = floor(shaped * (uCharCount - 0.001));

  // Suppress noise floor so void stays deep and crisp
  if (lum < 0.018) {
    charIndex = 0.0;
  }

  // Flip Y inside atlas cell because canvas draws top-down
  vec2 atlasUv = vec2(
    (charIndex + clamp(localUv.x, 0.04, 0.96)) / uCharCount,
    1.0 - clamp(localUv.y, 0.04, 0.96)
  );
  float glyphMask = texture2D(uAtlas, atlasUv).r;

  // Apply theme tinting in shader space as well
  vec3 tinted = col;
  if (uThemeMode > 0.5 && uThemeMode < 1.5) {
    // Monochrome Frost
    tinted = mix(vec3(0.08, 0.19, 0.34), vec3(0.86, 0.95, 1.0), clamp(lum * 1.25, 0.0, 1.0));
  } else if (uThemeMode >= 1.5) {
    // Amber Terminal
    tinted = mix(vec3(0.28, 0.12, 0.02), vec3(1.0, 0.83, 0.48), clamp(lum * 1.28, 0.0, 1.0));
  }

  // Normalize color saturation slightly so bright ASCII glyphs pop cleanly
  vec3 vivid = tinted * (1.18 + 0.38 * shaped);
  vec3 cellBg = vivid * 0.10;
  vec3 bgVoid = uBgVoid;
  if (uThemeMode > 0.5 && uThemeMode < 1.5) {
    bgVoid = mix(uBgVoid, vec3(0.019, 0.031, 0.055), 0.75);
  } else if (uThemeMode >= 1.5) {
    bgVoid = mix(uBgVoid, vec3(0.031, 0.023, 0.012), 0.75);
  }

  // Subtle dark cell border for crisp terminal matrix feel
  float cellFrame = smoothstep(0.0, 0.09, localUv.x) * smoothstep(1.0, 0.91, localUv.x) *
                    smoothstep(0.0, 0.09, localUv.y) * smoothstep(1.0, 0.91, localUv.y);

  vec3 finalRgb = mix(bgVoid + cellBg * cellFrame, vivid, glyphMask);
  outputColor = vec4(finalRgb, inputColor.a);
}
`;

export interface AsciiEffectOptions {
  charset?: string;
  cellSize?: number;
  ditherStrength?: number;
  themeMode?: number;
}

export class AsciiEffect extends Effect {
  private atlasCanvas: HTMLCanvasElement;
  private atlasTexture: CanvasTexture;
  private currentCharset: string;

  constructor(options: AsciiEffectOptions = {}) {
    const charset = options.charset ?? ' .:-=+*#%@';
    const canvas = document.createElement('canvas');
    const texture = new CanvasTexture(canvas);
    texture.minFilter = LinearFilter;
    texture.magFilter = NearestFilter;
    texture.generateMipmaps = false;

    super('AsciiEffect', ASCII_FRAGMENT_SHADER, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, Uniform<unknown>>([
        ['uAtlas', new Uniform(texture)],
        ['uCharCount', new Uniform(charset.length)],
        ['uCellSize', new Uniform(options.cellSize ?? 8)],
        ['uResolution', new Uniform(new Vector2(1280, 720))],
        ['uDitherStrength', new Uniform(options.ditherStrength ?? 0.22)],
        ['uThemeMode', new Uniform(options.themeMode ?? 0)],
        ['uChromaticPulse', new Uniform(0)],
        ['uBgVoid', new Uniform(new Vector3(0.019, 0.024, 0.039))],
      ]),
    });

    this.atlasCanvas = canvas;
    this.atlasTexture = texture;
    this.currentCharset = charset;
    this.renderGlyphAtlas(charset);

    // Re-render glyph atlas once JetBrains Mono finishes loading
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        this.renderGlyphAtlas(this.currentCharset);
      });
    }
  }

  private renderGlyphAtlas(charset: string): void {
    const tile = 64;
    const count = Math.max(charset.length, 1);
    this.atlasCanvas.width = tile * count;
    this.atlasCanvas.height = tile;

    const ctx = this.atlasCanvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, this.atlasCanvas.width, this.atlasCanvas.height);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${Math.round(tile * 0.78)}px "SF Pro Rounded", ui-rounded, "Nunito", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < count; i++) {
      const ch = charset[i] ?? ' ';
      if (ch !== ' ') {
        ctx.fillText(ch, i * tile + tile * 0.5, tile * 0.53);
      }
    }

    this.atlasTexture.needsUpdate = true;
    const countUniform = this.uniforms.get('uCharCount');
    if (countUniform) countUniform.value = count;
  }

  setCharset(charset: string): void {
    if (charset === this.currentCharset || charset.length < 2) return;
    this.currentCharset = charset;
    this.renderGlyphAtlas(charset);
  }

  setCellSize(size: number): void {
    const u = this.uniforms.get('uCellSize');
    if (u) u.value = size;
  }

  setDitherStrength(strength: number): void {
    const u = this.uniforms.get('uDitherStrength');
    if (u) u.value = strength;
  }

  setThemeMode(mode: number): void {
    const u = this.uniforms.get('uThemeMode');
    if (u) u.value = mode;
  }

  setChromaticPulse(value: number): void {
    const u = this.uniforms.get('uChromaticPulse');
    if (u) u.value = value;
  }

  setBgVoid(hex: string): void {
    const u = this.uniforms.get('uBgVoid') as Uniform<Vector3> | undefined;
    if (u) {
      const c = new Color(hex);
      u.value.set(c.r, c.g, c.b);
    }
  }

  override setSize(width: number, height: number): void {
    super.setSize(width, height);
    const u = this.uniforms.get('uResolution') as Uniform<Vector2> | undefined;
    if (u) {
      u.value.set(Math.max(width, 1), Math.max(height, 1));
    }
  }

  override dispose(): void {
    this.atlasTexture.dispose();
    super.dispose();
  }
}
