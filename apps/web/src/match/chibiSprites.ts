import type { MatchState, PlayerUnit } from '@raio-tatico/shared-engine';

export type ChibiHairStyle = 'spiky' | 'flat' | 'long' | 'pomp' | 'pony' | 'wavy';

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
function makeSprite(o: ChibiSpec): { img: string; pimg: string } {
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

  return { img: mk('0 0 32 47'), pimg: mk('0 0 32 29') };
}

const spriteCache = new Map<string, { img: string; pimg: string }>();

/**
 * Jogadores que já possuem sprite chibi + retrato pixel art dedicados
 * em `apps/web/public/art/players/<id>_sprite.png` e `<id>_portrait.png`.
 */
const CUSTOM_PLAYER_ART = new Set<string>([
  'shuuya-gouenji',
]);

function resolveCustomPlayerArt(rawId?: string): { img: string; pimg: string } | null {
  if (!rawId) return null;
  const charId = rawId.replace(/^draft_/, '');
  if (!CUSTOM_PLAYER_ART.has(charId)) return null;
  return {
    img: `/art/players/${charId}_sprite.png`,
    pimg: `/art/players/${charId}_portrait.png`,
  };
}

export function getChibiSprite(unit: PlayerUnit, match: MatchState): { img: string; pimg: string } {
  const custom = resolveCustomPlayerArt(unit.templateId);
  if (custom) return custom;
  const team = match.teams[unit.side];
  const ov = FAMOUS_OVERRIDES[unit.templateId];
  const gk = unit.role === 'GK';
  const defaultShirt = unit.side === 'home' ? '#e8503a' : '#2d62c8';
  const shirt =
    unit.side === 'home'
      ? team.schoolId === 'estrela'
        ? '#e8503a'
        : team.primaryColor
      : team.schoolId === 'cascata'
        ? '#2d62c8'
        : team.primaryColor || defaultShirt;
  const shorts = unit.side === 'home' ? '#f4f6ff' : '#101d44';
  const trim = unit.side === 'home' ? '#ffd24a' : '#ffffff';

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
  const cached = spriteCache.get(key);
  if (cached) return cached;

  const built = makeSprite(spec);
  spriteCache.set(key, built);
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
  const custom = resolveCustomPlayerArt(charId);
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
