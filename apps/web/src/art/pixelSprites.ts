import { Texture } from 'pixi.js';
import { ELEMENT_META, type ElementType, type MatchState, type PlayerUnit } from '@raio-tatico/shared-engine';

// Paletas cel-shaded inspiradas nos sprites DS de Super Onze
const SKIN_PALETTES = [
  { base: '#fbd6b3', shade: '#d4956a', hi: '#ffefd9' },
  { base: '#e5b27e', shade: '#b57644', hi: '#f7cfa5' },
  { base: '#b97b4c', shade: '#824c27', hi: '#d69868' },
];

const HAIR_PALETTES = [
  { base: '#d93829', shade: '#7f1612', hi: '#ff8a4c' }, // 0: Flame Red
  { base: '#634028', shade: '#361f12', hi: '#9c6b47' }, // 1: Chestnut (Endou)
  { base: '#ebd098', shade: '#a68653', hi: '#fff6d6' }, // 2: Platinum Blonde (Gouenji)
  { base: '#2c8a57', shade: '#164d30', hi: '#6ee7b7' }, // 3: Forest Green
  { base: '#2c3347', shade: '#141824', hi: '#5a6687' }, // 4: Dark Navy
  { base: '#0ea5e9', shade: '#035388', hi: '#7dd3fc' }, // 5: Sky Cyan
  { base: '#e86f2c', shade: '#9e3e12', hi: '#ffb36b' }, // 6: Sunset Orange
  { base: '#5e3c2c', shade: '#361f15', hi: '#8c614c' }, // 7: Dark Cocoa
  { base: '#9bb4e8', shade: '#566fa8', hi: '#e0edff' }, // 8: Ice Silver-Blue (Fubuki)
];

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function shadeHex(hex: string, factor: number): string {
  const [r, g, b] = hexToRgb(hex);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${((1 << 24) | (clamp(r * factor) << 16) | (clamp(g * factor) << 8) | clamp(b * factor)).toString(16).slice(1)}`;
}

function applyPixelOutline(ctx: CanvasRenderingContext2D, w: number, h: number, outlineHex = '#141221') {
  const img = ctx.getImageData(0, 0, w, h);
  const src = new Uint8ClampedArray(img.data);
  const [or, og, ob] = hexToRgb(outlineHex);
  const isOpaque = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    return (src[(y * w + x) * 4 + 3] ?? 0) > 120;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (isOpaque(x, y)) continue;
      if (isOpaque(x - 1, y) || isOpaque(x + 1, y) || isOpaque(x, y - 1) || isOpaque(x, y + 1)) {
        const idx = (y * w + x) * 4;
        img.data[idx] = or;
        img.data[idx + 1] = og;
        img.data[idx + 2] = ob;
        img.data[idx + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

// Cabelo anime volumoso em perfil 3/4 (olhando para a DIREITA) estilo Super Onze DS
function drawDsHair34(
  ctx: CanvasRenderingContext2D,
  hairId: string,
  pal: { base: string; shade: string; hi: string },
  hx: number,
  hy: number
) {
  const px = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };

  // Volume traseiro + topo da cabeça em 3/4
  px(hx - 2, hy - 1, 10, 4, pal.base);
  px(hx - 3, hy + 1, 4, 5, pal.shade);
  px(hx, hy - 1, 5, 1, pal.hi);

  if (hairId.includes('spiky') || hairId.includes('flame')) {
    // Picos estilo Gouenji / Kael inclinados para trás e para cima!
    px(hx - 3, hy - 4, 3, 4, pal.shade);
    px(hx, hy - 5, 3, 5, pal.base);
    px(hx + 3, hy - 5, 3, 5, pal.base);
    px(hx + 6, hy - 3, 3, 4, pal.base);
    px(hx + 1, hy - 4, 2, 2, pal.hi);
    px(hx + 4, hy - 4, 2, 2, pal.hi);
    // Franja espetada sobre a testa
    px(hx + 4, hy + 1, 3, 2, pal.base);
    px(hx + 7, hy + 1, 2, 2, pal.hi);
  } else if (hairId.includes('wave') || hairId.includes('long')) {
    // Estilo Fubuki / Yuri / Marina (mechas esvoaçantes para trás!)
    px(hx - 4, hy + 1, 4, 7, pal.shade);
    px(hx - 2, hy + 2, 4, 6, pal.base);
    px(hx + 1, hy - 3, 6, 3, pal.base);
    px(hx + 2, hy - 2, 4, 1, pal.hi);
    px(hx + 5, hy + 1, 3, 3, pal.base);
    px(hx + 7, hy + 2, 2, 2, pal.hi);
  } else if (hairId.includes('ponytail')) {
    // Rabo de cavalo esvoaçante atrás!
    px(hx - 5, hy + 1, 4, 3, pal.base);
    px(hx - 6, hy + 3, 4, 4, pal.shade);
    px(hx - 4, hy + 2, 2, 1, pal.hi);
    px(hx + 4, hy + 1, 4, 2, pal.base);
  } else if (hairId.includes('twin')) {
    px(hx - 5, hy + 2, 3, 6, pal.base);
    px(hx - 4, hy + 6, 2, 2, pal.shade);
    px(hx + 5, hy + 1, 3, 4, pal.base);
  } else if (hairId.includes('curly')) {
    px(hx - 3, hy - 3, 5, 4, pal.shade);
    px(hx + 1, hy - 4, 5, 4, pal.base);
    px(hx + 5, hy - 2, 4, 3, pal.base);
    px(hx + 2, hy - 3, 3, 1, pal.hi);
  } else if (hairId.includes('swept') || hairId.includes('side')) {
    px(hx - 3, hy - 3, 9, 3, pal.base);
    px(hx + 4, hy - 3, 4, 2, pal.hi);
    px(hx + 5, hy + 1, 3, 2, pal.shade);
  } else {
    px(hx - 1, hy - 3, 8, 3, pal.base);
    px(hx + 1, hy - 2, 4, 1, pal.hi);
  }
}

/**
 * Desenha sprite 24x28 em perfil 3/4 estilo Inazuma Eleven DS:
 * - Frame 0: postura atlética pronta (olhando na direção do ataque)
 * - Frame 1 & 2: corrida inclinada para frente com pernas chutando para trás (como na ref. DS!)
 * - Away é espelhado horizontalmente para encarar o time da Casa!
 */
function paintDsSpriteCanvas(
  unit: PlayerUnit,
  match: MatchState,
  frame: 0 | 1 | 2
): HTMLCanvasElement {
  const W = 24;
  const H = 28;
  const raw = document.createElement('canvas');
  raw.width = W;
  raw.height = H;
  const ctx = raw.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const team = match.teams[unit.side];
  const isGk = unit.role === 'GK';
  const primary = isGk ? (unit.side === 'home' ? '#0f766e' : '#d97706') : team.primaryColor;
  const primaryShade = shadeHex(primary, 0.68);
  const primaryHi = shadeHex(primary, 1.28);
  const secondary = team.secondaryColor;
  const shorts = unit.side === 'home' ? '#1e3a5f' : '#0f172a';
  const shortsShade = shadeHex(shorts, 0.72);
  const skin = SKIN_PALETTES[unit.visualProfile.paletteIndices.skin % SKIN_PALETTES.length]!;
  const hair = HAIR_PALETTES[unit.visualProfile.paletteIndices.hair % HAIR_PALETTES.length]!;

  const px = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };

  const isRunning = frame > 0;
  const leanX = isRunning ? 1 : 0;
  const bobY = frame === 1 ? -1 : 0;
  const hx = 8 + leanX;
  const hy = 6 + bobY;
  const ty = 13 + bobY;

  // Capa tática atrás para estrategistas/capitães de meio-campo (homenagem Kidou!)
  if (unit.isCaptain && unit.role === 'MF') {
    px(hx - 4, ty, 5, 9, '#1e40af');
    px(hx - 5, ty + 4, 4, 6, '#1d4ed8');
    px(hx - 3, ty + 1, 2, 6, '#60a5fa');
  }

  // Pernas (em corrida inclinada estilo DS: perna de trás esticada e da frente avançada!)
  if (frame === 0) {
    // Parado atlético 3/4
    px(8, 21, 3, 2, skin.shade);
    px(13, 21, 3, 2, skin.base);
    px(8, 23, 3, 2, '#f8fafc');
    px(13, 23, 3, 2, '#f8fafc');
    px(8, 23, 3, 1, primary);
    px(13, 23, 3, 1, primary);
    px(7, 25, 4, 2, '#1e293b');
    px(13, 25, 5, 2, '#1e293b');
    px(15, 25, 2, 1, secondary);
  } else if (frame === 1) {
    // Passada A (perna traseira chutando para trás, dianteira para frente!)
    px(5, 21, 4, 2, skin.shade);
    px(4, 22, 3, 2, '#f8fafc');
    px(3, 23, 3, 2, '#1e293b');
    px(14, 21, 3, 2, skin.base);
    px(15, 23, 3, 2, '#f8fafc');
    px(15, 25, 5, 2, '#1e293b');
    px(17, 25, 2, 1, secondary);
  } else {
    // Passada B (cruzada)
    px(10, 21, 3, 2, skin.shade);
    px(10, 23, 3, 2, '#f8fafc');
    px(10, 25, 4, 2, '#1e293b');
    px(14, 20, 3, 2, skin.base);
    px(15, 22, 3, 2, '#f8fafc');
    px(16, 24, 4, 2, '#1e293b');
  }

  // Calção
  px(8 + leanX, ty + 5, 8, 4, shorts);
  px(8 + leanX, ty + 8, 8, 1, shortsShade);

  // Braço traseiro (bombeando na corrida)
  const backArmX = isRunning ? 5 : 6;
  const backArmY = ty + (frame === 1 ? 1 : 2);
  px(backArmX, backArmY, 3, 3, primaryShade);
  px(backArmX - 1, backArmY + 2, 2, 2, isGk ? '#ffffff' : skin.shade);

  // Tronco / Camisa 3/4 com listra esportiva estilo Raimon!
  px(8 + leanX, ty, 8, 6, primary);
  px(8 + leanX, ty + 4, 8, 2, primaryShade);
  px(12 + leanX, ty + 1, 3, 4, primaryHi);
  // Gola e faixa no ombro
  px(9 + leanX, ty, 6, 1, secondary);
  px(8 + leanX, ty + 1, 2, 4, secondary);
  // Cachecol esvoaçante para atletas de Pico Branco (estilo Fubuki!)
  if (unit.schoolId === 'pico_branco' && (unit.isCaptain || unit.role === 'FW')) {
    px(8 + leanX, ty, 8, 2, '#e2e8f0');
    px(6 + leanX, ty + 1, 3, 4, '#cbd5e1');
  }

  // Braço dianteiro (com luva grande se for GK ou braçadeira de capitão)
  const frontArmX = isRunning ? 15 : 14;
  const frontArmY = ty + (frame === 2 ? 0 : 1);
  px(frontArmX, frontArmY, 3, 3, primary);
  if (unit.isCaptain) px(frontArmX, frontArmY + 1, 2, 1, '#fbbf24');
  px(frontArmX + 1, frontArmY + 2, isGk ? 3 : 2, isGk ? 3 : 2, isGk ? '#ffffff' : skin.base);
  if (isGk) px(frontArmX + 1, frontArmY + 2, 3, 1, secondary);

  // Cabeça grande e expressiva estilo DS (perfil 3/4 olhando para a direita)
  px(hx, hy, 9, 7, skin.base);
  px(hx, hy + 5, 9, 2, skin.shade);
  px(hx + 3, hy + 1, 4, 2, skin.hi);

  // Olhos anime em 3/4 (esclera branca + íris escura determinada olhando para a direita)
  px(hx + 3, hy + 3, 2, 2, '#ffffff');
  px(hx + 4, hy + 3, 1, 2, '#111827');
  px(hx + 7, hy + 3, 2, 2, '#ffffff');
  px(hx + 8, hy + 3, 1, 2, '#111827');
  // Sobrancelhas inclinadas determinadas
  px(hx + 3, hy + 2, 2, 1, hair.shade);
  px(hx + 7, hy + 2, 2, 1, hair.shade);

  // Cabelo anime 3/4
  drawDsHair34(ctx, unit.visualProfile.hairId, hair, hx, hy);

  // Acessórios clássicos (Faixa Endou, Bandana, Óculos, Visor)
  const acc = unit.visualProfile.accessoryId;
  if (acc?.includes('headband') || acc === 'bandana') {
    const bandColor = acc === 'bandana' ? '#ef4444' : '#f59e0b';
    px(hx, hy + 1, 9, 1, bandColor);
    // Pontas da faixa esvoaçando atrás!
    px(hx - 3, hy + 1, 3, 1, bandColor);
    px(hx - 4, hy + 2, 2, 1, shadeHex(bandColor, 0.75));
  } else if (acc === 'glasses') {
    px(hx + 3, hy + 3, 3, 2, '#38bdf8');
    px(hx + 7, hy + 3, 2, 2, '#38bdf8');
  } else if (acc === 'visor') {
    px(hx + 2, hy + 2, 7, 2, '#38bdf8');
    px(hx + 4, hy + 2, 3, 1, '#e0f2fe');
  }

  // Contorno 1px escuro estilo Pixel Art DS
  applyPixelOutline(ctx, W, H, '#141221');

  // Time Visitante (away) espelhado horizontalmente para encarar a esquerda!
  if (unit.side === 'away') {
    const flipped = document.createElement('canvas');
    flipped.width = W;
    flipped.height = H;
    const fctx = flipped.getContext('2d')!;
    fctx.imageSmoothingEnabled = false;
    fctx.translate(W, 0);
    fctx.scale(-1, 1);
    fctx.drawImage(raw, 0, 0);
    return flipped;
  }

  return raw;
}

const spriteTexCache = new Map<string, [Texture, Texture, Texture]>();

export function getUnitSpriteTextures(
  unit: PlayerUnit,
  match: MatchState
): [Texture, Texture, Texture] {
  const key = `ds34|${unit.id}|${unit.side}|${match.teams[unit.side].primaryColor}|${match.teams[unit.side].secondaryColor}`;
  const cached = spriteTexCache.get(key);
  if (cached) return cached;

  const frames = ([0, 1, 2] as const).map((f) => {
    const canvas = paintDsSpriteCanvas(unit, match, f);
    const tex = Texture.from(canvas);
    tex.source.scaleMode = 'nearest';
    return tex;
  }) as [Texture, Texture, Texture];

  spriteTexCache.set(key, frames);
  return frames;
}

let cachedBallTexture: Texture | null = null;

export function getPixelBallTexture(): Texture {
  if (cachedBallTexture) return cachedBallTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 10;
  canvas.height = 10;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const px = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  px(3, 1, 4, 8, '#ffffff');
  px(1, 3, 8, 4, '#ffffff');
  px(2, 2, 6, 6, '#f1f5f9');
  px(2, 6, 6, 2, '#cbd5e1');
  px(6, 3, 2, 4, '#cbd5e1');
  px(4, 4, 2, 2, '#1e293b');
  px(4, 1, 2, 1, '#1e293b');
  px(1, 4, 1, 2, '#1e293b');
  px(8, 4, 1, 2, '#1e293b');
  px(4, 8, 2, 1, '#1e293b');
  px(3, 2, 2, 1, '#ffffff');
  applyPixelOutline(ctx, 10, 10, '#0f172a');

  const tex = Texture.from(canvas);
  tex.source.scaleMode = 'nearest';
  cachedBallTexture = tex;
  return tex;
}

const auraTexCache = new Map<string, Texture[]>();

export function getElementAuraTextures(element: ElementType): Texture[] {
  const cached = auraTexCache.get(element);
  if (cached) return cached;

  const frames: Texture[] = [];
  for (let f = 0; f < 3; f++) {
    const canvas = document.createElement('canvas');
    canvas.width = 28;
    canvas.height = 32;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    const px = (x: number, y: number, w: number, h: number, c: string) => {
      ctx.fillStyle = c;
      ctx.fillRect(x, y, w, h);
    };

    if (element === 'fire') {
      const shift = f * 2;
      px(5, 16 - shift, 3, 10 + shift, '#ef4444');
      px(20, 14 + (f === 1 ? -2 : 0), 3, 12, '#ef4444');
      px(8, 8 - f, 4, 18, '#f97316');
      px(16, 10 - (2 - f), 4, 16, '#f97316');
      px(11, 5 - (f % 2), 6, 20, '#facc15');
      px(12, 10, 4, 12, '#fef9c3');
    } else if (element === 'wind') {
      px(4 + f, 20, 20 - f * 2, 2, '#06b6d4');
      px(6 - f, 14, 16 + f, 2, '#38bdf8');
      px(8 + f, 8, 12 - f, 2, '#bae6fd');
      px(3, 10 + f * 3, 3, 2, '#e0f2fe');
      px(22, 16 - f * 3, 3, 2, '#e0f2fe');
    } else if (element === 'wood') {
      const offs = [
        [4, 20 - f * 3],
        [20, 14 - f * 2],
        [10, 8 + f * 2],
        [17, 22 - f * 2],
      ];
      for (const [ox, oy] of offs) {
        px(ox!, oy!, 4, 2, '#10b981');
        px(ox! + 1, oy! - 1, 2, 1, '#6ee7b7');
      }
      px(6, 24, 16, 2, '#059669');
    } else {
      px(4, 22 - f * 2, 4, 4, '#d97706');
      px(5, 22 - f * 2, 2, 1, '#fde68a');
      px(20, 18 - ((f + 1) % 3) * 2, 4, 4, '#b45309');
      px(21, 18 - ((f + 1) % 3) * 2, 2, 1, '#fcd34d');
      px(7, 25, 14, 2, '#f59e0b');
    }

    const tex = Texture.from(canvas);
    tex.source.scaleMode = 'nearest';
    frames.push(tex);
  }

  auraTexCache.set(element, frames);
  return frames;
}
