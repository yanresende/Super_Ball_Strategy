import { Texture } from 'pixi.js';
import { GRID_HEIGHT, GRID_WIDTH, type ArenaId, type Tile } from '@raio-tatico/shared-engine';

export const VIEW_W = 640;
export const VIEW_H = 360;
export const TILE = 24;
export const OX = Math.round((VIEW_W - GRID_WIDTH * TILE) / 2); // 128
export const OY = 68;

interface DioramaPalette {
  seaTop: string;
  seaBot: string;
  wave: string;
  foam: string;
  cliffLight: string;
  cliffMid: string;
  cliffDark: string;
  turfTop: string;
  turfMid: string;
  turfEdge: string;
  grassA: string;
  grassB: string;
  grassBlade: string;
  treeDark: string;
  treeMid: string;
  treeHi: string;
  roofDark: string;
  roofMid: string;
  roofHi: string;
  waterA: string;
  waterB: string;
}

const PALETTES: Record<ArenaId, DioramaPalette> = {
  escola_estrela: {
    seaTop: '#3e92cc',
    seaBot: '#2972a8',
    wave: '#8fd3f4',
    foam: '#e0f7ff',
    cliffLight: '#9c6644',
    cliffMid: '#7f4f24',
    cliffDark: '#582f0e',
    turfTop: '#7cc957',
    turfMid: '#5ca941',
    turfEdge: '#3e7d2c',
    grassA: '#6ab84a',
    grassB: '#5da83f',
    grassBlade: '#4e9133',
    treeDark: '#23632e',
    treeMid: '#3a8c3f',
    treeHi: '#74c655',
    roofDark: '#1e3a5f',
    roofMid: '#30578a',
    roofHi: '#5b8cc4',
    waterA: '#67c8f2',
    waterB: '#d8f3ff',
  },
  floresta_cachoeiras: {
    seaTop: '#16697a',
    seaBot: '#0f4c5c',
    wave: '#64dfdf',
    foam: '#d8f3dc',
    cliffLight: '#7a6354',
    cliffMid: '#5c4738',
    cliffDark: '#3b2c22',
    turfTop: '#52b788',
    turfMid: '#2d8a5e',
    turfEdge: '#1b5e3f',
    grassA: '#4ba35e',
    grassB: '#3f9151',
    grassBlade: '#2f7840',
    treeDark: '#14452f',
    treeMid: '#1f6f4a',
    treeHi: '#52b788',
    roofDark: '#134e4a',
    roofMid: '#0f766e',
    roofHi: '#2dd4bf',
    waterA: '#48bfe3',
    waterB: '#caf0f8',
  },
  praia_ondas: {
    seaTop: '#0096c7',
    seaBot: '#0077b6',
    wave: '#90e0ef',
    foam: '#ffffff',
    cliffLight: '#c89f68',
    cliffMid: '#a47944',
    cliffDark: '#735129',
    turfTop: '#f3d999',
    turfMid: '#e2c175',
    turfEdge: '#bfa054',
    grassA: '#78bf56',
    grassB: '#6ab049',
    grassBlade: '#559638',
    treeDark: '#166534',
    treeMid: '#22a14d',
    treeHi: '#6ee787',
    roofDark: '#9a3412',
    roofMid: '#d97706',
    roofHi: '#fbbf24',
    waterA: '#72efdd',
    waterB: '#ffffff',
  },
  pico_branco: {
    seaTop: '#1d3557',
    seaBot: '#0f203b',
    wave: '#a8dadc',
    foam: '#f1faee',
    cliffLight: '#7b8fa6',
    cliffMid: '#52657a',
    cliffDark: '#334155',
    turfTop: '#eef6ff',
    turfMid: '#cde4fa',
    turfEdge: '#8cb4de',
    grassA: '#8ac7ba',
    grassB: '#7ab8ab',
    grassBlade: '#63a194',
    treeDark: '#1e3a5f',
    treeMid: '#355c7d',
    treeHi: '#e0f2fe',
    roofDark: '#172554',
    roofMid: '#1d4ed8',
    roofHi: '#93c5fd',
    waterA: '#93c5fd',
    waterB: '#ffffff',
  },
  cratera_trovao: {
    seaTop: '#2a1547',
    seaBot: '#160929',
    wave: '#a855f7',
    foam: '#facc15',
    cliffLight: '#5c3c6e',
    cliffMid: '#3d244d',
    cliffDark: '#21112b',
    turfTop: '#6b4580',
    turfMid: '#4f3061',
    turfEdge: '#311a3d',
    grassA: '#546657',
    grassB: '#48594b',
    grassBlade: '#37453a',
    treeDark: '#3b0764',
    treeMid: '#6b21a8',
    treeHi: '#facc15',
    roofDark: '#3b0764',
    roofMid: '#7c3aed',
    roofHi: '#fde047',
    waterA: '#c084fc',
    waterB: '#fef08a',
  },
};

function drawPixelTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pal: DioramaPalette
) {
  const px = (rx: number, ry: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x + rx, y + ry, w, h);
  };
  // Sombra no chão
  px(2, 22, 16, 4, 'rgba(0,0,0,0.28)');
  // Tronco com sombreamento
  px(7, 15, 6, 9, '#5c3a21');
  px(8, 15, 2, 9, '#8b5e34');
  px(11, 15, 2, 9, '#3d2514');
  // Copa cel-shaded com contorno escuro
  px(3, 2, 14, 14, '#14261c');
  px(1, 5, 18, 9, '#14261c');
  px(4, 3, 12, 12, pal.treeDark);
  px(2, 6, 16, 7, pal.treeDark);
  px(4, 3, 11, 9, pal.treeMid);
  px(3, 6, 13, 5, pal.treeMid);
  // Clusters de brilho
  px(5, 4, 6, 3, pal.treeHi);
  px(4, 6, 4, 2, pal.treeHi);
  px(11, 5, 3, 2, pal.treeHi);
}

function drawClubhouse(ctx: CanvasRenderingContext2D, x: number, y: number, pal: DioramaPalette) {
  const px = (rx: number, ry: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x + rx, y + ry, w, h);
  };
  // Sombra
  px(2, 34, 78, 4, 'rgba(0,0,0,0.28)');
  // Parede principal (madeira + reboco estilo clube escolar japonês)
  px(5, 16, 70, 19, '#1a1a2e');
  px(6, 17, 68, 17, '#e6d5b8');
  px(6, 28, 68, 6, '#b08968');
  // Vigas de madeira
  for (let i = 0; i < 6; i++) px(6 + i * 13, 17, 2, 17, '#7f5539');
  // Porta de entrada central
  px(33, 21, 14, 13, '#3d2514');
  px(34, 22, 12, 12, '#9c6644');
  px(39, 22, 2, 12, '#3d2514');
  // Janelas com brilho
  for (const wx of [12, 54]) {
    px(wx, 20, 14, 9, '#1e293b');
    px(wx + 1, 21, 12, 7, '#7dd3fc');
    px(wx + 2, 22, 4, 2, '#e0f2fe');
    px(wx + 6, 21, 1, 7, '#1e293b');
    px(wx + 1, 24, 12, 1, '#1e293b');
  }
  // Telhado Kawara (telhas japonesas em camadas)
  px(1, 12, 78, 6, '#141221');
  px(5, 7, 70, 6, '#141221');
  px(11, 3, 58, 5, '#141221');
  px(2, 13, 76, 4, pal.roofDark);
  px(6, 8, 68, 5, pal.roofMid);
  px(12, 4, 56, 4, pal.roofHi);
  // Linhas de telha
  for (let tx = 8; tx < 72; tx += 6) {
    px(tx, 5, 1, 12, pal.roofDark);
  }
  // Frontão triangular com Relógio Escolar!
  px(32, 9, 16, 10, '#141221');
  px(33, 10, 14, 8, '#f5ebe0');
  px(37, 11, 6, 6, '#1e293b');
  px(38, 12, 4, 4, '#ffffff');
  px(39, 13, 1, 2, '#dc2626');
  px(40, 14, 1, 1, '#111827');
}

function drawBleachers(ctx: CanvasRenderingContext2D, x: number, y: number, animPhase: number) {
  const px = (rx: number, ry: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x + rx, y + ry, w, h);
  };
  px(0, 26, 124, 4, 'rgba(0,0,0,0.28)');
  px(0, 4, 124, 23, '#3b2414');
  px(2, 5, 120, 21, '#8b5e34');
  const fanShirts = ['#dc2626', '#0284c7', '#fbbf24', '#16a34a', '#9333ea', '#f97316'];
  const skins = ['#fbd6b3', '#e5b27e', '#b97b4c'];
  for (let row = 0; row < 3; row++) {
    const ry = 6 + row * 7;
    px(2, ry + 5, 120, 2, '#5c3a21');
    for (let i = 0; i < 13; i++) {
      const fx = 5 + i * 9 + (row % 2) * 2;
      const cheer = (i + row + animPhase) % 3 === 0 ? -1 : 0;
      const shirt = fanShirts[(i * 3 + row) % fanShirts.length]!;
      const skin = skins[(i + row) % skins.length]!;
      // Cabeça + camisa da torcida animada
      px(fx + 1, ry - 1 + cheer, 4, 3, '#1e1b2e');
      px(fx + 2, ry + cheer, 2, 2, skin);
      px(fx, ry + 2 + cheer, 6, 4, shirt);
      if (cheer < 0) {
        // Braços levantados comemorando!
        px(fx - 1, ry + cheer, 1, 3, skin);
        px(fx + 6, ry + cheer, 1, 3, skin);
      }
    }
  }
}

function drawGoal3D(ctx: CanvasRenderingContext2D, side: 'home' | 'away') {
  const fieldW = GRID_WIDTH * TILE;
  const gy = OY + 3 * TILE;
  const gh = 3 * TILE;
  const depth = 16;
  const gx = side === 'home' ? OX - depth : OX + fieldW;

  ctx.save();
  // Fundo da rede
  ctx.fillStyle = 'rgba(241, 245, 249, 0.22)';
  ctx.fillRect(gx, gy, depth, gh);
  // Malha da rede pixel art
  ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
  for (let i = 0; i <= depth; i += 4) ctx.fillRect(gx + i, gy, 1, gh);
  for (let j = 0; j <= gh; j += 4) ctx.fillRect(gx, gy + j, depth, 1);

  // Postes e travessão com contorno escuro 3D
  const drawBar = (x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x, y, w, h);
  };
  drawBar(gx, gy - 1, depth, 2);
  drawBar(gx, gy + gh - 1, depth, 2);
  const backX = side === 'home' ? gx : gx + depth - 2;
  drawBar(backX, gy, 2, gh);
  const frontX = side === 'home' ? OX - 2 : OX + fieldW;
  drawBar(frontX, gy - 1, 2, gh + 2);
  ctx.restore();
}

const dioramaCache = new Map<string, Texture[]>();

export function getDioramaTextures(arenaId: ArenaId, tiles: Tile[], tideKey: number): Texture[] {
  const key = `${arenaId}|${tideKey}`;
  const cached = dioramaCache.get(key);
  if (cached) return cached;

  const pal = PALETTES[arenaId];
  const fieldW = GRID_WIDTH * TILE;
  const fieldH = GRID_HEIGHT * TILE;
  const islandX = OX - 34;
  const islandY = OY - 44;
  const islandW = fieldW + 68;
  const islandH = fieldH + 60;

  const frames: Texture[] = [];
  for (let f = 0; f < 2; f++) {
    const canvas = document.createElement('canvas');
    canvas.width = VIEW_W;
    canvas.height = VIEW_H;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    const px = (x: number, y: number, w: number, h: number, c: string) => {
      ctx.fillStyle = c;
      ctx.fillRect(x, y, w, h);
    };

    // 1. Oceano com gradiente pixel-art em faixas + ondas animadas
    const bands = 12;
    for (let b = 0; b < bands; b++) {
      const y0 = Math.floor((b / bands) * VIEW_H);
      const y1 = Math.ceil(((b + 1) / bands) * VIEW_H);
      ctx.fillStyle = b % 2 === 0 ? pal.seaTop : pal.seaBot;
      ctx.fillRect(0, y0, VIEW_W, y1 - y0);
    }
    // Ondas brilhosas
    for (let i = 0; i < 48; i++) {
      const wx = ((i * 89 + f * 7) % (VIEW_W - 14)) + 4;
      const wy = ((i * 53 + (i % 3) * 11) % (VIEW_H - 8)) + 4;
      px(wx, wy, 8, 1, pal.wave);
      px(wx + 2, wy + 1, 4, 1, pal.foam);
    }

    // 2. Espuma na base da ilha no oceano
    px(islandX - 4, islandY + islandH + 22, islandW + 8, 8, pal.foam);
    px(islandX - 8, islandY + islandH + 25, islandW + 16, 4, pal.wave);

    // 3. Penhasco rochoso texturizado em 3 camadas
    px(islandX + 2, islandY + islandH - 2, islandW - 4, 28, '#1b1626');
    px(islandX + 4, islandY + islandH, islandW - 8, 24, pal.cliffMid);
    // Blocos de rocha clara e fendas escuras
    for (let rx = islandX + 6; rx < islandX + islandW - 14; rx += 14) {
      const h1 = 8 + ((rx * 7) % 9);
      px(rx, islandY + islandH + 2, 10, h1, pal.cliffLight);
      px(rx + 10, islandY + islandH, 3, 22, pal.cliffDark);
      px(rx + 2, islandY + islandH + h1 + 2, 8, 6, pal.cliffDark);
    }

    // 4. Platô da Ilha (gramado/areia/neve) com contorno escuro e borda caída
    px(islandX - 2, islandY - 2, islandW + 4, islandH + 4, '#1b2620');
    px(islandX, islandY, islandW, islandH, pal.turfMid);
    px(islandX + 2, islandY + 2, islandW - 4, islandH - 8, pal.turfTop);
    px(islandX, islandY + islandH - 6, islandW, 6, pal.turfEdge);
    // Tufos de grama pendentes no penhasco
    for (let tx = islandX + 6; tx < islandX + islandW - 10; tx += 12) {
      px(tx, islandY + islandH - 2, 6, 4, pal.turfEdge);
    }
    // Floreszinhas pixel art na borda
    for (let i = 0; i < 16; i++) {
      const fx = islandX + 12 + ((i * 67) % (islandW - 24));
      const fy = i % 2 === 0 ? islandY + 6 + (i % 5) * 4 : islandY + islandH - 12;
      px(fx, fy, 2, 2, i % 3 === 0 ? '#fef08a' : '#ffffff');
    }

    // 5. Cachoeira Animada na borda sul-esquerda
    const wfX = OX + 36;
    const wfY = islandY + islandH - 3;
    px(wfX - 2, wfY, 34, 30, '#1e3a5f');
    px(wfX, wfY, 30, 29, pal.waterA);
    for (let s = 0; s < 5; s++) {
      const sy = wfY + ((f * 4 + s * 3) % 10);
      px(wfX + 2 + s * 6, sy, 3, 18, pal.waterB);
    }
    // Espuma de impacto na água
    px(wfX - 6 - f * 2, wfY + 26, 42 + f * 4, 6, pal.foam);
    px(wfX - 2, wfY + 24, 34, 4, '#ffffff');

    // 6. Vestiário japonês, Arquibancada com torcida animada e Árvores
    drawClubhouse(ctx, OX + 6, islandY + 2, pal);
    drawBleachers(ctx, OX + fieldW - 148, islandY + 8, f);
    drawPixelTree(ctx, islandX + 6, islandY + 4, pal);
    drawPixelTree(ctx, islandX + islandW - 28, islandY + 6, pal);
    drawPixelTree(ctx, islandX + 4, islandY + islandH - 34, pal);
    drawPixelTree(ctx, islandX + islandW - 26, islandY + islandH - 34, pal);

    // 7. Gramado do Grid 16x9 com faixas alternadas, textura de grama e terrenos especiais
    for (const t of tiles) {
      const gx = OX + t.x * TILE;
      const gy = OY + t.y * TILE;
      let col = t.x % 2 === 0 ? pal.grassA : pal.grassB;
      if (t.terrain === 'puddle') col = '#2a85c4';
      else if (t.terrain === 'ice') col = '#b8e8fc';
      else if (t.terrain === 'soft_sand') col = '#ebd294';
      else if (t.terrain === 'firm_sand') col = '#c9a663';
      px(gx, gy, TILE, TILE, col);

      // Textura pixel art sutil por terreno
      if (t.terrain === 'grass') {
        px(gx + ((t.x * 7 + t.y * 5) % 18) + 2, gy + ((t.y * 11 + t.x * 3) % 18) + 2, 2, 1, pal.grassBlade);
        px(gx + ((t.x * 13 + t.y * 9) % 18) + 2, gy + ((t.y * 7 + t.x * 11) % 18) + 2, 1, 2, pal.grassBlade);
      } else if (t.terrain === 'puddle') {
        px(gx + 2, gy + 2, TILE - 4, TILE - 4, '#3aa0e0');
        px(gx + 4 + f * 2, gy + 7, 8, 1, '#e0f2fe');
        px(gx + 10 - f * 2, gy + 15, 7, 1, '#bae6fd');
      } else if (t.terrain === 'ice') {
        px(gx + 1, gy + 1, TILE - 2, TILE - 2, '#d8f3ff');
        px(gx + 4, gy + 5, 7, 1, '#ffffff');
        px(gx + 12, gy + 14, 6, 1, '#7dd3fc');
      } else if (t.terrain === 'soft_sand') {
        px(gx + 4, gy + 6, 4, 1, '#d4b46c');
        px(gx + 14, gy + 16, 5, 1, '#f7e6b7');
      } else if (t.terrain === 'firm_sand') {
        px(gx + 3, gy + 10 + f, 16, 1, '#38bdf8');
        px(gx + 6, gy + 16 - f, 12, 1, '#e0f2fe');
      } else if (t.terrain === 'energy_core') {
        px(gx + 4, gy + 4, 16, 16, '#581c87');
        px(gx + 6, gy + 6, 12, 12, f === 0 ? '#a855f7' : '#d946ef');
        px(gx + 8, gy + 8, 8, 8, '#facc15');
        px(gx + 10, gy + 10, 4, 4, '#ffffff');
      }

      // Grade super discreta para clareza tática
      ctx.fillStyle = 'rgba(0,0,0,0.06)';
      ctx.fillRect(gx, gy, TILE, 1);
      ctx.fillRect(gx, gy, 1, TILE);
    }

    // 8. Linhas brancas nítidas do campo
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(OX + 0.5, OY + 0.5, fieldW - 1, fieldH - 1);
    ctx.beginPath();
    ctx.moveTo(OX + fieldW / 2, OY);
    ctx.lineTo(OX + fieldW / 2, OY + fieldH);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(OX + fieldW / 2, OY + fieldH / 2, 29, 0, Math.PI * 2);
    ctx.stroke();
    px(OX + fieldW / 2 - 2, OY + fieldH / 2 - 2, 4, 4, '#ffffff');
    // Grandes Áreas 3x5
    ctx.strokeRect(OX + 0.5, OY + 2 * TILE, 3 * TILE, 5 * TILE);
    ctx.strokeRect(OX + fieldW - 3 * TILE - 0.5, OY + 2 * TILE, 3 * TILE, 5 * TILE);

    // 9. Gols em perspectiva 3D pixel art
    drawGoal3D(ctx, 'home');
    drawGoal3D(ctx, 'away');

    const tex = Texture.from(canvas);
    tex.source.scaleMode = 'nearest';
    frames.push(tex);
  }

  dioramaCache.set(key, frames);
  return frames;
}
