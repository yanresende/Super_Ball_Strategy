import { ELEMENT_META, SCHOOL_PRESETS, type PlayerUnit } from '@raio-tatico/shared-engine';

const SKIN_PALETTES = [
  { base: '#fbd6b3', shade: '#d99e73', hi: '#ffebd6' },
  { base: '#e5b27e', shade: '#b87d4b', hi: '#f7cfa5' },
  { base: '#b97b4c', shade: '#87512b', hi: '#d69868' },
];

const HAIR_PALETTES = [
  { base: '#d93829', shade: '#8c1914', hi: '#ff8a4c' },
  { base: '#4a3222', shade: '#291a10', hi: '#7c583e' },
  { base: '#f2c230', shade: '#b87d14', hi: '#fff199' },
  { base: '#2c6e49', shade: '#174028', hi: '#5ec287' },
  { base: '#262b38', shade: '#12151f', hi: '#525d75' },
  { base: '#0ea5e9', shade: '#035388', hi: '#7dd3fc' },
  { base: '#e86f2c', shade: '#9e3e12', hi: '#ffb36b' },
  { base: '#5e3c2c', shade: '#361f15', hi: '#8c614c' },
  { base: '#1d4ed8', shade: '#122a6e', hi: '#93c5fd' },
];

const portraitCache = new Map<string, string>();

/**
 * Gera um retrato Pixel Art Anime 32x32 (escalado crisply no HUD e Cut-Ins)
 * inspirado em Super Onze (fundo elemental + speed-lines + rosto expressivo cel-shaded).
 */
export function getUnitPortraitDataUrl(unit: Pick<PlayerUnit, 'templateId' | 'schoolId' | 'role' | 'element' | 'visualProfile'>): string {
  const key = `${unit.templateId}|${unit.schoolId}|${unit.element}`;
  const cached = portraitCache.get(key);
  if (cached) return cached;

  const W = 32;
  const H = 32;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const px = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };

  const elemColor = ELEMENT_META[unit.element].color;
  const school = SCHOOL_PRESETS[unit.schoolId];
  const jersey = unit.role === 'GK' ? '#16a34a' : school.primaryColor;
  const trim = school.secondaryColor;
  const skin = SKIN_PALETTES[unit.visualProfile.paletteIndices.skin % SKIN_PALETTES.length]!;
  const hair = HAIR_PALETTES[unit.visualProfile.paletteIndices.hair % HAIR_PALETTES.length]!;

  // Fundo estilo anime com speed-lines elementais
  px(0, 0, W, H, '#121b33');
  px(0, 0, W, 12, '#1b294d');
  for (let i = 0; i < 6; i++) {
    px(i * 6, 0, 2, H, elemColor);
    ctx.globalAlpha = 0.22;
  }
  ctx.globalAlpha = 1;
  px(0, 0, W, H, 'rgba(12, 18, 34, 0.55)');

  // Ombros / Camisa
  px(5, 24, 22, 8, jersey);
  px(8, 24, 16, 2, trim);
  px(12, 25, 8, 2, '#0f172a'); // gola V
  px(13, 22, 6, 4, skin.shade); // pescoço

  // Rosto anime (contorno + sombra no queixo)
  px(9, 10, 14, 13, '#141221');
  px(10, 11, 12, 11, skin.base);
  px(10, 19, 12, 3, skin.shade);
  px(11, 12, 5, 3, skin.hi);

  // Orelhas
  px(8, 15, 2, 3, skin.shade);
  px(22, 15, 2, 3, skin.shade);

  // Olhos anime grandes e determinados
  px(11, 15, 4, 3, '#ffffff');
  px(12, 15, 2, 3, '#0f172a');
  px(12, 15, 1, 1, '#38bdf8');
  px(17, 15, 4, 3, '#ffffff');
  px(18, 15, 2, 3, '#0f172a');
  px(18, 15, 1, 1, '#38bdf8');
  // Sobrancelhas fortes
  px(11, 13, 4, 1, hair.shade);
  px(17, 13, 4, 1, hair.shade);
  // Sorriso confiante shonen
  px(14, 20, 4, 1, '#8c4a32');

  // Cabelo anime detalhado
  const hairId = unit.visualProfile.hairId;
  px(8, 6, 16, 6, '#141221');
  px(9, 7, 14, 5, hair.base);
  px(11, 8, 8, 2, hair.hi);
  px(8, 10, 2, 6, hair.shade);
  px(22, 10, 2, 6, hair.shade);

  if (hairId.includes('spiky') || hairId.includes('flame')) {
    px(7, 3, 4, 5, hair.base);
    px(12, 2, 4, 6, hair.base);
    px(17, 2, 4, 6, hair.base);
    px(21, 4, 4, 5, hair.shade);
    px(13, 3, 2, 2, hair.hi);
    px(18, 3, 2, 2, hair.hi);
    // Franja espetada
    px(10, 11, 3, 3, hair.base);
    px(16, 11, 3, 3, hair.base);
  } else if (hairId.includes('wave') || hairId.includes('long')) {
    px(7, 10, 3, 13, hair.base);
    px(22, 10, 3, 13, hair.base);
    px(9, 10, 7, 3, hair.base);
    px(15, 9, 6, 2, hair.hi);
  } else if (hairId.includes('ponytail')) {
    px(23, 8, 4, 10, hair.base);
    px(24, 13, 4, 6, hair.shade);
    px(24, 9, 2, 3, hair.hi);
  } else if (hairId.includes('twin')) {
    px(5, 10, 3, 12, hair.base);
    px(24, 10, 3, 12, hair.base);
  } else if (hairId.includes('curly')) {
    px(8, 4, 5, 4, hair.base);
    px(13, 3, 6, 4, hair.base);
    px(19, 4, 5, 4, hair.base);
    px(15, 4, 2, 2, hair.hi);
  } else {
    px(10, 5, 12, 3, hair.base);
    px(12, 6, 6, 1, hair.hi);
  }

  // Acessórios
  const acc = unit.visualProfile.accessoryId;
  if (acc?.includes('headband') || acc === 'bandana') {
    const col = acc === 'bandana' ? '#ef4444' : '#fbbf24';
    px(9, 10, 14, 2, col);
    px(11, 10, 6, 1, '#fef9c3');
  } else if (acc === 'glasses') {
    px(10, 14, 5, 4, 'rgba(56, 189, 248, 0.35)');
    px(17, 14, 5, 4, 'rgba(56, 189, 248, 0.35)');
    px(15, 15, 2, 1, '#0f172a');
  } else if (acc === 'visor') {
    px(9, 13, 14, 3, '#38bdf8');
    px(11, 13, 6, 1, '#e0f2fe');
  }

  const url = canvas.toDataURL('image/png');
  portraitCache.set(key, url);
  return url;
}
