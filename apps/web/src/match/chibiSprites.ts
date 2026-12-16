import type { MatchState, PlayerUnit } from '@raio-tatico/shared-engine';

export type ChibiHairStyle = 'spiky' | 'flat' | 'long' | 'pomp' | 'pony' | 'wavy';
export type ChibiPose = 'idle' | 'run' | 'kick' | 'tackle' | 'save' | 'hit' | 'win';

interface ChibiSpec {
  hair: string;
  skin: string;
  style: ChibiHairStyle;
  band: string | null;
  eye: string;
  gk: boolean;
  shirt: string;
  shorts: string;
  trim: string;
}

const SKINS = ['#f1c9a5', '#d9a273', '#b57a52', '#8a5a3c', '#5c3a28'];
const HAIRS = [
  '#2a1a12',
  '#7a4a22',
  '#e0b04a',
  '#1b1f3a',
  '#d9482a',
  '#9aa4c8',
  '#3fbfa8',
  '#e58ab0',
  '#4a8a3a',
  '#e87a2a',
  '#5a3a7a',
  '#c9a27a',
];
const EYES = ['#2a3a8a', '#5a2a1a', '#1f6a4a', '#7a2a6a', '#b0701a'];

const FAMOUS_OVERRIDES: Record<
  string,
  Partial<{ style: ChibiHairStyle; hair: string; skin: string; eye: string; band: string | null }>
> = {
  estrela_kael: { style: 'spiky', hair: '#e8642a', band: '#f4f6ff', skin: '#f1c9a5', eye: '#5a2a1a' },
  estrela_rico: { style: 'flat', hair: '#5a3a22', band: '#ff8a3c' },
  estrela_tina: { style: 'pony', hair: '#e58ab0' },
  estrela_mel: { style: 'long', hair: '#3fbfa8' },
  estrela_lia: { style: 'wavy', hair: '#4a8a3a' },
  estrela_bruno: { style: 'flat', hair: '#2a1a12', band: '#ffd24a' },
  cascata_marina: { style: 'wavy', hair: '#aab4e6', skin: '#f1c9a5' },
  cascata_sora: { style: 'pomp', hair: '#e0b04a' },
  cascata_caio: { style: 'spiky', hair: '#2a1a12', band: '#ffd24a' },
  cascata_leo: { style: 'flat', hair: '#1b1f3a', band: '#ffd24a' },
  pico_yuri: { style: 'wavy', hair: '#b8ccff', skin: '#f1c9a5', eye: '#b0701a' },
  pico_clara: { style: 'pony', hair: '#d0e2ff', skin: '#f1c9a5' },
  pico_otto: { style: 'flat', hair: '#7a8aa8', band: '#35c8f0' },
  trovao_dante: { style: 'spiky', hair: '#e0b04a', band: '#ffd24a', eye: '#7a2a6a' },
  trovao_max: { style: 'spiky', hair: '#d9482a', band: '#ffd24a' },
};

function mapHairStyle(hairId: string, idx: number): ChibiHairStyle {
  if (hairId.includes('spiky') || hairId.includes('flame')) return 'spiky';
  if (hairId.includes('ponytail') || hairId.includes('twin')) return 'pony';
  if (hairId.includes('wave')) return 'wavy';
  if (hairId.includes('long') || hairId.includes('bob')) return 'long';
  if (hairId.includes('swept') || hairId.includes('curly')) return 'pomp';
  const fallback: ChibiHairStyle[] = ['spiky', 'flat', 'long', 'pomp', 'pony', 'wavy'];
  return fallback[(idx * 5 + 1) % 6]!;
}

function shadeC(h: string, f: number): string {
  const n = parseInt(h.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return (
    '#' +
    [(n >> 16) & 255, (n >> 8) & 255, n & 255]
      .map((v) => c(v).toString(16).padStart(2, '0'))
      .join('')
  );
}

/**
 * Gerador oficial makeSprite (32x47 px corpo inteiro + 32x29 px retrato)
 * conforme referencia_opcao_c.html (contorno suave 0.38, sombreado à direita e abaixo).
 */
function makeSprite(o: ChibiSpec): { img: string; pimg: string; headImg: string } {
  const W = 32;
  const H = 47;
  const g: Array<Array<string | null>> = Array.from({ length: H }, () =>
    new Array<string | null>(W).fill(null)
  );
  const kind: string[][] = Array.from({ length: H }, () => new Array<string>(W).fill(''));

  const put = (x: number, y: number, c: string, k = '') => {
    if (x >= 0 && x < W && y >= 0 && y < H) {
      g[y]![x] = c;
      kind[y]![x] = k;
    }
  };
  const rect = (x: number, y: number, w: number, h: number, c: string, k = '') => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(x + i, y + j, c, k);
  };
  const seg = (x0: number, y0: number, x1: number, y1: number, w: number, c: string, k = '') => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2 || 1;
    for (let i = 0; i <= n; i++) {
      rect(
        Math.round(x0 + ((x1 - x0) * i) / n - (w - 1) / 2),
        Math.round(y0 + ((y1 - y0) * i) / n - (w - 1) / 2),
        w,
        w,
        c,
        k
      );
    }
  };
  const ell = (cx: number, cy: number, rx: number, ry: number, c: string, k = '', ymax?: number) => {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (ymax != null && y > ymax) continue;
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) put(x, y, c, k);
      }
    }
  };
  const spike = (cx: number, top: number, h: number, w: number, c: string) => {
    for (let i = 0; i < h; i++) {
      const half = Math.floor(((i + 1) * w) / h / 2);
      rect(cx - half, top + i, half * 2 + 1, 1, c, 'h');
    }
  };

  const gk = o.gk;
  const shirt = gk ? '#35b36f' : o.shirt;
  const shorts = gk ? '#1d6b43' : o.shorts;
  const trim = o.trim;
  const sock = gk ? '#35b36f' : '#f4f6ff';
  const shoe = '#2a2236';
  const hair = o.hair;
  const skin = o.skin;
  const st = o.style;
  const hs = shadeC(hair, 0.62);

  // Cabelo de trás
  if (st === 'long' || st === 'wavy') rect(5, 12, 22, 14, hair, 'h');
  if (st === 'pony') {
    seg(25, 12, 29, 21, 4, hair, 'h');
    seg(29, 22, 28, 25, 3, hair, 'h');
  }

  // Pernas em posição de espera
  seg(13, 37, 11, 39, 4, skin, 's');
  seg(19, 37, 21, 39, 4, skin, 's');
  seg(11, 40, 10, 42, 4, sock, '');
  seg(21, 40, 22, 42, 4, sock, '');
  rect(9, 40, 4, 1, gk ? '#1d6b43' : trim, '');
  rect(20, 40, 4, 1, gk ? '#1d6b43' : trim, '');
  rect(6, 43, 7, 3, shoe, '');
  rect(19, 43, 7, 3, shoe, '');
  rect(6, 45, 7, 1, '#d8dcec', '');
  rect(19, 45, 7, 1, '#d8dcec', '');

  // Shorts
  rect(11, 33, 10, 3, shorts, 'p');
  rect(10, 35, 5, 1, shorts, 'p');
  rect(17, 35, 5, 1, shorts, 'p');

  // Camisa
  rect(11, 24, 10, 9, shirt, 'j');
  rect(11, 32, 10, 1, trim, '');
  rect(17, 27, 2, 2, '#ffffff', '');

  // Braços
  seg(10, 26, 8, 28, 4, shirt, 'j');
  rect(7, 29, 4, 1, trim, '');
  seg(21, 26, 23, 28, 4, shirt, 'j');
  rect(22, 29, 4, 1, trim, '');
  seg(7, 31, 6, 33, 3, skin, 's');
  seg(24, 31, 25, 33, 3, skin, 's');
  if (gk) {
    rect(4, 33, 5, 4, '#ffd23c', '');
    rect(23, 33, 5, 4, '#ffd23c', '');
  } else {
    rect(5, 34, 3, 3, skin, 's');
    rect(24, 34, 3, 3, skin, 's');
  }

  // Pescoço e cabeça
  rect(14, 23, 4, 2, skin, 's');
  ell(16, 14, 9.6, 9.6, skin, 's');
  rect(5, 14, 2, 3, skin, 's');
  rect(26, 14, 2, 3, skin, 's');

  // Gola
  rect(13, 24, 2, 2, '#ffffff', '');
  rect(18, 24, 2, 2, '#ffffff', '');
  rect(15, 24, 3, 2, skin, 's');

  // Rosto
  rect(12, 16, 2, 3, o.eye, '');
  rect(19, 16, 2, 3, o.eye, '');
  put(12, 16, '#ffffff', '');
  put(19, 16, '#ffffff', '');
  rect(11, 14, 3, 1, hs, '');
  rect(19, 14, 3, 1, hs, '');
  put(16, 19, shadeC(skin, 0.82), '');
  rect(15, 21, 3, 1, '#a8483a', '');
  put(10, 19, '#f2a08c', '');
  put(22, 19, '#f2a08c', '');

  // Cabelo da frente
  for (let y = 2; y <= 12; y++) {
    for (let x = 0; x < W; x++) {
      if (((x - 16) / 10.4) ** 2 + ((y - 13) / 10.2) ** 2 <= 1) put(x, y, hair, 'h');
    }
  }
  const fr = (ds: number[], x0: number) => ds.forEach((d, i) => rect(x0 + i, 13, 1, d, hair, 'h'));
  if (st === 'spiky') {
    [
      [9, 3, 4],
      [13, 1, 6],
      [17, 0, 7],
      [21, 1, 6],
      [24, 3, 4],
    ].forEach((a) => spike(a[0]!, Math.max(1, a[1]!), a[2]!, 5, hair));
    fr([2, 3, 1, 2, 3, 1, 2, 1, 3, 2, 1, 3, 2, 1, 2, 3, 1], 8);
    rect(6, 12, 3, 4, hair, 'h');
    rect(24, 12, 3, 4, hair, 'h');
  } else if (st === 'pomp') {
    spike(12, 1, 4, 4, hair);
    spike(17, 0, 5, 5, hair);
    spike(21, 2, 3, 3, hair);
    fr([2, 2, 3, 2, 2, 1, 2, 2, 2, 3, 2, 2, 2, 3, 2, 2, 2], 8);
    rect(6, 12, 3, 4, hair, 'h');
    rect(24, 12, 3, 4, hair, 'h');
  } else if (st === 'long' || st === 'wavy') {
    fr([2, 2, 3, 2, 1, 1, 2, 3, 2, 2, 2, 3, 2, 1, 2, 2, 3], 8);
    rect(5, 12, 4, 15, hair, 'h');
    rect(24, 12, 4, 15, hair, 'h');
    if (st === 'wavy') {
      put(4, 16, hair, 'h');
      put(4, 21, hair, 'h');
      put(28, 18, hair, 'h');
      put(28, 23, hair, 'h');
      spike(12, 1, 3, 3, hair);
      spike(20, 1, 3, 3, hair);
    }
  } else {
    fr([2, 2, 3, 2, 2, 2, 1, 2, 2, 3, 2, 2, 2, 3, 2, 2, 2], 8);
    rect(6, 12, 3, 5, hair, 'h');
    rect(24, 12, 3, 5, hair, 'h');
    spike(13, 2, 2, 3, hair);
    spike(19, 1, 3, 4, hair);
  }
  if (o.band) {
    rect(7, 11, 19, 2, o.band, 'b');
    rect(5, 12, 2, 4, o.band, 'b');
  }

  // Sombreado à direita e abaixo + brilho no topo do cabelo
  const base = g.map((r) => r.slice());
  const tone: Record<string, number> = { s: 0.82, h: 0.7, j: 0.78, p: 0.82 };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const c = base[y]![x];
      const k = kind[y]![x]!;
      const tVal = tone[k];
      if (!c || !tVal) continue;
      const r = x + 1 < W ? base[y]![x + 1] : null;
      const d = y + 1 < H ? base[y + 1]![x] : null;
      const u = y > 0 ? base[y - 1]![x] : null;
      const r2 = x + 2 < W ? base[y]![x + 2] : null;
      if (!r || !d || (k === 'j' && !r2)) g[y]![x] = shadeC(c, tVal);
      else if (k === 'h' && !u) g[y]![x] = shadeC(c, 1.25);
    }
  }

  // Contorno suave (cor escura 0.38 da vizinha)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (base[y]![x]) continue;
      const nb =
        (y > 0 && base[y - 1]![x]) ||
        (x > 0 && base[y]![x - 1]) ||
        (x + 1 < W && base[y]![x + 1]) ||
        (y + 1 < H && base[y + 1]![x]);
      if (nb) g[y]![x] = shadeC(nb, 0.38);
    }
  }

  const paths: Record<string, string[]> = {};
  for (let y = 0; y < H; y++) {
    let x = 0;
    while (x < W) {
      const c = g[y]![x];
      if (!c) {
        x++;
        continue;
      }
      let e = x;
      while (e < W && g[y]![e] === c) e++;
      (paths[c] = paths[c] || []).push(`M${x} ${y}h${e - x}v1h-${e - x}z`);
      x = e;
    }
  }

  const body = Object.keys(paths)
    .map((c) => `<path fill="${c}" d="${paths[c]!.join('')}"/>`)
    .join('');
  const mk = (vb: string) =>
    'data:image/svg+xml;base64,' +
    btoa(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" shape-rendering="crispEdges">${body}</svg>`
    );

  return { img: mk('0 0 32 47'), pimg: mk('0 0 32 29'), headImg: mk('0 0 32 24') };
}

const spriteCache = new Map<string, { img: string; pimg: string; headImg: string }>();

/**
 * Jogadores que já possuem cabeça + retrato pixel art dedicados
 * em `apps/web/public/art/players/<id>_head.png`, `<id>_sprite.png` e `<id>_portrait.png`.
 */
const CUSTOM_PLAYER_ART = new Set<string>([
  'shuuya-gouenji',
  'mamoru-endou',
  'yuuto-kidou',
  'shirou-fubuki',
]);

const MODULAR_CANVAS_W = 192;
const MODULAR_CANVAS_H = 208;

const POSE_ANCHORS: Record<ChibiPose, { neckX: number; neckY: number; headRot: number }> = {
  idle: { neckX: 96, neckY: 110, headRot: 0 },
  run: { neckX: 95, neckY: 115, headRot: 5 },
  kick: { neckX: 90, neckY: 115, headRot: -6 },
  tackle: { neckX: 81, neckY: 149, headRot: -16 },
  save: { neckX: 121, neckY: 127, headRot: 24 },
  hit: { neckX: 85, neckY: 128, headRot: -18 },
  win: { neckX: 89, neckY: 124, headRot: 0 },
};

const loadedImages = new Map<string, HTMLImageElement>();
const loadingImages = new Set<string>();
const modularCompositeCache = new Map<string, string>();
const modularListeners = new Set<() => void>();

function notifyModularReady(): void {
  modularListeners.forEach((cb) => cb());
}

export function subscribeModularSprites(cb: () => void): () => void {
  modularListeners.add(cb);
  return () => {
    modularListeners.delete(cb);
  };
}

function getOrLoadImage(url: string): HTMLImageElement | null {
  const cached = loadedImages.get(url);
  if (cached) return cached;
  if (typeof window === 'undefined' || loadingImages.has(url)) return null;
  loadingImages.add(url);
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    loadedImages.set(url, img);
    loadingImages.delete(url);
    notifyModularReady();
  };
  img.onerror = () => {
    loadingImages.delete(url);
  };
  img.src = url;
  return null;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [232, 80, 58];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function buildModularCompositeWithHead(
  cacheKey: string,
  pose: ChibiPose,
  headImg: HTMLImageElement,
  shirtHex: string,
  shortsHex: string,
  flipLeft = false,
  proceduralHeadScale = false
): string | null {
  const hit = modularCompositeCache.get(cacheKey);
  if (hit) return hit;

  const bodyUrl = `/art/bodies/default/${pose}.png`;
  const bodyImg = getOrLoadImage(bodyUrl);
  if (!bodyImg || typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = MODULAR_CANVAS_W;
  canvas.height = MODULAR_CANVAS_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;

  // 1. Desenhar corpo base e recolorir camisa/calção conforme a equipe
  const bodyCanvas = document.createElement('canvas');
  bodyCanvas.width = MODULAR_CANVAS_W;
  bodyCanvas.height = MODULAR_CANVAS_H;
  const bctx = bodyCanvas.getContext('2d')!;
  bctx.imageSmoothingEnabled = false;
  bctx.drawImage(bodyImg, 0, 0, MODULAR_CANVAS_W, MODULAR_CANVAS_H);

  const imgData = bctx.getImageData(0, 0, MODULAR_CANVAS_W, MODULAR_CANVAS_H);
  const data = imgData.data;
  let by0 = MODULAR_CANVAS_H;
  let by1 = 0;
  for (let y = 0; y < MODULAR_CANVAS_H; y++) {
    for (let x = 0; x < MODULAR_CANVAS_W; x++) {
      if (data[(y * MODULAR_CANVAS_W + x) * 4 + 3]! > 128) {
        if (y < by0) by0 = y;
        if (y > by1) by1 = y;
      }
    }
  }
  const bh = Math.max(1, by1 - by0);
  const [sr, sg, sb] = hexToRgb(shirtHex);
  const [br, bg, bb] = hexToRgb(shortsHex);

  for (let y = by0; y <= by1; y++) {
    const relY = (y - by0) / bh;
    for (let x = 0; x < MODULAR_CANVAS_W; x++) {
      const idx = (y * MODULAR_CANVAS_W + x) * 4;
      const a = data[idx + 3]!;
      if (a < 128) continue;
      const r = data[idx]!;
      const g = data[idx + 1]!;
      const b = data[idx + 2]!;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      const lum = (r + g + b) / 3;

      const isJerseyZone = pose !== 'tackle' && pose !== 'save' ? relY < 0.68 : true;
      if (sat <= 24 && lum >= 165 && isJerseyZone) {
        if (pose === 'tackle' && x > MODULAR_CANVAS_W * 0.65) continue;
        if (pose === 'save' && x < MODULAR_CANVAS_W * 0.36) continue;
        const factor = lum / 242;
        data[idx] = Math.min(255, Math.round(sr * factor));
        data[idx + 1] = Math.min(255, Math.round(sg * factor));
        data[idx + 2] = Math.min(255, Math.round(sb * factor));
      } else if (b - r >= 8 && lum >= 42 && lum <= 115 && relY >= 0.38 && relY <= 0.8) {
        if (pose === 'save' && x < MODULAR_CANVAS_W * 0.32) continue;
        if (pose === 'tackle' && x > MODULAR_CANVAS_W * 0.68) continue;
        const factor = lum / 78;
        data[idx] = Math.min(255, Math.round(br * factor));
        data[idx + 1] = Math.min(255, Math.round(bg * factor));
        data[idx + 2] = Math.min(255, Math.round(bb * factor));
      }
    }
  }
  bctx.putImageData(imgData, 0, 0);

  // 2. Compor corpo + cabeça encaixada no pescoço (com espelhamento se olhando para a esquerda)
  ctx.save();
  if (flipLeft) {
    ctx.translate(MODULAR_CANVAS_W, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(bodyCanvas, 0, 0);

  const anchor = POSE_ANCHORS[pose];
  const rad = (anchor.headRot * Math.PI) / 180;
  ctx.save();
  ctx.translate(anchor.neckX, anchor.neckY + 10);
  ctx.rotate(rad);
  if (proceduralHeadScale) {
    const hw = 104;
    const hh = 78;
    ctx.drawImage(headImg, -hw / 2, -hh + 6, hw, hh);
  } else {
    ctx.drawImage(headImg, -headImg.width / 2, -headImg.height, headImg.width, headImg.height);
  }
  ctx.restore();
  ctx.restore();

  const outUrl = canvas.toDataURL('image/png');
  modularCompositeCache.set(cacheKey, outUrl);
  return outUrl;
}

function buildModularComposite(
  charId: string,
  pose: ChibiPose,
  shirtHex: string,
  shortsHex: string,
  flipLeft = false
): string | null {
  const cacheKey = `${charId}|${pose}|${shirtHex}|${shortsHex}|${flipLeft ? 'L' : 'R'}`;
  const hit = modularCompositeCache.get(cacheKey);
  if (hit) return hit;

  const headUrl = `/art/players/${charId}_head.png`;
  const headImg = getOrLoadImage(headUrl);
  if (!headImg) return null;

  return buildModularCompositeWithHead(cacheKey, pose, headImg, shirtHex, shortsHex, flipLeft, false);
}

function resolveCustomPlayerArt(
  rawId?: string,
  pose: ChibiPose = 'idle',
  shirtHex = '#e8503a',
  shortsHex = '#f4f6ff',
  flipLeft = false
): { img: string; pimg: string; isModular: boolean } | null {
  if (!rawId) return null;
  const charId = rawId.replace(/^draft_/, '');
  if (!CUSTOM_PLAYER_ART.has(charId)) return null;
  const composite = buildModularComposite(charId, pose, shirtHex, shortsHex, flipLeft);
  return {
    img: composite ?? `/art/players/${charId}_sprite.png`,
    pimg: `/art/players/${charId}_portrait.png`,
    isModular: Boolean(composite),
  };
}

export function getChibiSprite(
  unit: PlayerUnit,
  match: MatchState,
  pose: ChibiPose = 'idle',
  facingLeftOverride?: boolean
): { img: string; pimg: string; isModular?: boolean } {
  const team = match.teams[unit.side];
  const ov = FAMOUS_OVERRIDES[unit.templateId];
  const gk = unit.role === 'GK';
  const defaultShirt = unit.side === 'home' ? '#e8503a' : '#2d62c8';
  const shirt = gk
    ? '#1f8a4c'
    : unit.side === 'home'
      ? team.schoolId === 'estrela'
        ? '#e8503a'
        : team.primaryColor
      : team.schoolId === 'cascata'
        ? '#2d62c8'
        : team.primaryColor || defaultShirt;
  const shorts = unit.side === 'home' ? '#f4f6ff' : '#101d44';
  const trim = unit.side === 'home' ? '#ffd24a' : '#ffffff';
  const flipLeft = facingLeftOverride !== undefined ? facingLeftOverride : unit.side === 'away';

  const custom = resolveCustomPlayerArt(unit.templateId, pose, shirt, shorts, flipLeft);
  if (custom) return custom;

  const spec: ChibiSpec = {
    hair: ov?.hair ?? HAIRS[(unit.catalogIndex * 7 + 2) % HAIRS.length]!,
    skin: ov?.skin ?? SKINS[(unit.visualProfile.paletteIndices.skin + unit.catalogIndex) % SKINS.length]!,
    style: ov?.style ?? mapHairStyle(unit.visualProfile.hairId, unit.catalogIndex),
    band:
      ov?.band !== undefined
        ? ov.band
        : unit.visualProfile.accessoryId?.includes('headband') || unit.visualProfile.accessoryId === 'bandana'
          ? '#ffd24a'
          : null,
    eye: ov?.eye ?? EYES[unit.catalogIndex % EYES.length]!,
    gk,
    shirt,
    shorts,
    trim,
  };

  const key = JSON.stringify(spec);
  let built = spriteCache.get(key);
  if (!built) {
    built = makeSprite(spec);
    spriteCache.set(key, built);
  }

  // Compor a cabeça pixel-art procedural sobre os corpos modulares reais (idle/run/kick/tackle/save/hit/win)!
  const headEl = getOrLoadImage(built.headImg);
  if (headEl) {
    const modKey = `proc|${key}|${pose}|${flipLeft ? 'L' : 'R'}`;
    const composite = buildModularCompositeWithHead(modKey, pose, headEl, shirt, shorts, flipLeft, true);
    if (composite) {
      return { img: composite, pimg: built.pimg, isModular: true };
    }
  }

  return built;
}

export function getMenuHeroSprites(): { kael: string; marina: string } {
  const kaelSpec: ChibiSpec = {
    hair: '#e8642a',
    skin: '#f1c9a5',
    style: 'spiky',
    band: '#f4f6ff',
    eye: '#5a2a1a',
    gk: false,
    shirt: '#e8503a',
    shorts: '#f4f6ff',
    trim: '#ffd24a',
  };
  const marinaSpec: ChibiSpec = {
    hair: '#aab4e6',
    skin: '#f1c9a5',
    style: 'wavy',
    band: null,
    eye: '#b0701a',
    gk: false,
    shirt: '#2d62c8',
    shorts: '#101d44',
    trim: '#ffffff',
  };
  const kKey = JSON.stringify(kaelSpec);
  const mKey = JSON.stringify(marinaSpec);
  const kael = spriteCache.get(kKey) ?? makeSprite(kaelSpec);
  spriteCache.set(kKey, kael);
  const marina = spriteCache.get(mKey) ?? makeSprite(marinaSpec);
  spriteCache.set(mKey, marina);
  return { kael: kael.img, marina: marina.img };
}

export function getDraftCharPortrait(
  catalogIndex: number,
  isGk: boolean,
  side: 'home' | 'away' = 'home',
  isTierS = false,
  charId?: string
): { img: string; pimg: string } {
  const shirt = isGk ? '#1f8a4c' : side === 'home' ? '#e8503a' : '#2d62c8';
  const shorts = side === 'home' ? '#f4f6ff' : '#101d44';
  const custom = resolveCustomPlayerArt(charId, 'idle', shirt, shorts, false);
  if (custom) return custom;
  const styles: ChibiHairStyle[] = ['spiky', 'wavy', 'pomp', 'long', 'pony', 'flat'];
  const spec: ChibiSpec = {
    hair: HAIRS[(catalogIndex * 7 + 3) % HAIRS.length]!,
    skin: SKINS[(catalogIndex * 3) % SKINS.length]!,
    style: styles[catalogIndex % styles.length]!,
    band: isTierS ? '#ffd24a' : null,
    eye: EYES[catalogIndex % EYES.length]!,
    gk: isGk,
    shirt: side === 'home' ? '#e8503a' : '#2d62c8',
    shorts: side === 'home' ? '#f4f6ff' : '#101d44',
    trim: side === 'home' ? '#ffd24a' : '#ffffff',
  };
  const key = JSON.stringify(spec);
  const cached = spriteCache.get(key);
  if (cached) return cached;
  const built = makeSprite(spec);
  spriteCache.set(key, built);
  return built;
}
