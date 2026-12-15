import { STAGE_H, STAGE_W } from '../match/camera3d';
import type { VfxBolt, VfxKind, VfxLayer, VfxPoint, VfxRecipe, VfxVars } from './vfxPresets';
import rawPersonagens from './data/personagens.json';
import rawHabilidades from './data/habilidades.json';

export type SkillPaletteId =
  | 'fogo'
  | 'vento'
  | 'terra'
  | 'madeira'
  | 'raio'
  | 'gelo'
  | 'agua'
  | 'luz'
  | 'sombra'
  | 'cosmico'
  | 'morte'
  | 'rosa'
  | 'metal'
  | 'neutro';

export type SkillArchetypeId =
  | 'chute'
  | 'meteoro'
  | 'feixe'
  | 'corte'
  | 'nova'
  | 'pilares'
  | 'investida'
  | 'passe'
  | 'defesa'
  | 'goleiro'
  | 'besta'
  | 'escuro'
  | 'vortice'
  | 'relampago'
  | 'tatica'
  | 'asas';

export interface SkillMixSpec {
  arq: SkillArchetypeId | string;
  v?: string;
  pal?: SkillPaletteId | string;
  at?: number;
  n?: number;
}

export interface SkillEffectSpec {
  arq: SkillArchetypeId | string;
  v?: string;
  pal?: SkillPaletteId | string;
  n?: number;
  mix?: SkillMixSpec[];
  exec?: 'S' | 'T';
}

export interface HandoffPersonagem {
  id: string;
  nome: string;
  posicoes: string[];
  times: string[];
  grupos: string[];
  habilidades: string[];
}

export interface HandoffHabilidade {
  id: string;
  nome: string;
  tipos: string[];
  usadaPor: string[];
  elemento: string;
  efeito: SkillEffectSpec;
  fase: string;
}

export interface SkillPalette {
  a: string;
  b: string;
  c: string;
  g: string;
  bolt: string;
}

export const PAL: Record<SkillPaletteId, SkillPalette> = {
  fogo: { a: '#fff6b0', b: '#ffb02a', c: '#e8380a', g: 'rgba(255,150,40,.85)', bolt: '#ffd24a' },
  vento: { a: '#ffffff', b: '#bff4ff', c: '#35c8f0', g: 'rgba(190,244,255,.8)', bolt: '#d6f8ff' },
  terra: { a: '#f0d9a8', b: '#d1a874', c: '#6f4f30', g: 'rgba(209,168,116,.7)', bolt: '#e8c48a' },
  madeira: { a: '#d8f8a8', b: '#46c46f', c: '#1d6a34', g: 'rgba(120,255,160,.6)', bolt: '#7be08a' },
  raio: { a: '#ffffff', b: '#9cc8ff', c: '#4a6aff', g: 'rgba(130,170,255,.8)', bolt: '#9cc8ff' },
  gelo: { a: '#ffffff', b: '#effcff', c: '#59b9ec', g: 'rgba(150,215,255,.7)', bolt: '#cfeeff' },
  agua: { a: '#e8fbff', b: '#7fd0ff', c: '#2d7fd0', g: 'rgba(80,170,240,.7)', bolt: '#9fdcff' },
  luz: { a: '#fffbe0', b: '#ffe27a', c: '#ffa51a', g: 'rgba(255,225,120,.8)', bolt: '#fff3b0' },
  sombra: { a: '#e8c8ff', b: '#9a5ae8', c: '#2a0f4a', g: 'rgba(140,80,230,.75)', bolt: '#c08aff' },
  cosmico: { a: '#ffe0ff', b: '#c26aff', c: '#2a2a8a', g: 'rgba(190,110,255,.75)', bolt: '#e0a8ff' },
  morte: { a: '#ffd0d0', b: '#e0243a', c: '#2a0508', g: 'rgba(220,40,60,.75)', bolt: '#ff6a7a' },
  rosa: { a: '#fff0f4', b: '#ff7aa8', c: '#c2185b', g: 'rgba(255,130,170,.7)', bolt: '#ffb0cc' },
  metal: { a: '#ffffff', b: '#c4cde0', c: '#6a7a9a', g: 'rgba(200,215,240,.7)', bolt: '#e0e8ff' },
  neutro: { a: '#ffffff', b: '#ffd24a', c: '#c28a10', g: 'rgba(255,220,100,.7)', bolt: '#ffe27a' },
};

export const HANDOFF_PERSONAGENS: HandoffPersonagem[] = rawPersonagens as HandoffPersonagem[];
export const HANDOFF_HABILIDADES: HandoffHabilidade[] = rawHabilidades as HandoffHabilidade[];

export const HANDOFF_HABILIDADE_BY_ID: Record<string, HandoffHabilidade> = Object.fromEntries(
  HANDOFF_HABILIDADES.map((h) => [h.id, h])
);

export const HANDOFF_PERSONAGEM_BY_ID: Record<string, HandoffPersonagem> = Object.fromEntries(
  HANDOFF_PERSONAGENS.map((p) => [p.id, p])
);

// Habilidades icônicas para botões rápidos de 1 clique no Laboratório de VFX
export const ICONIC_SKILL_IDS: string[] = [
  'furacao-de-fogo',
  'pinguim-imperial-no-2',
  'a-fenix',
  'mao-fantasma',
  'vendaval-eterno',
  'lobo-lendario',
  'big-bang',
  'zona-mortal',
  'a-montanha',
  'passe-relampago',
  'bola-ilusao',
  'tempestade-explosiva',
];

// Port fiel de docs/design/handoff_personagens_vfx/vfx/vfx_skills.js
export function buildSkill(
  spec: SkillEffectSpec,
  origS: VfxPoint,
  origT: VfxPoint,
  opts?: { slow?: boolean }
): VfxRecipe {
  const swapped = spec.exec === 'T';
  const S = swapped ? origT : origS;
  const T = swapped ? origS : origT;
  const k = opts?.slow ? 2 : 1;

  const R = (a: number, b: number) => a + Math.random() * (b - a);
  const P = (n: number) => `${Math.round(n * 10) / 10}px`;

  const els: VfxLayer[] = [];
  const bolts: VfxBolt[] = [];
  let shake: { at: number; ms: number } | null = null;
  let hit = -1;
  const banner = false;
  let maxT = 0;
  let T0 = 0;

  const GY = T.y + 70;
  const dirT = { x: T.x - S.x, y: T.y - S.y };
  const dist = Math.hypot(dirT.x, dirT.y) || 1;
  const ang = Math.atan2(dirT.y, dirT.x);
  const deg = (ang * 180) / Math.PI;
  const nrm = { x: -Math.sin(ang), y: Math.cos(ang) };
  const FULL = { x: STAGE_W / 2, y: STAGE_H / 2, w: STAGE_W, h: STAGE_H };

  const add = (kind: VfxKind, d: Partial<VfxLayer>): VfxLayer => {
    const e: VfxLayer = {
      kind,
      x: 0,
      y: 0,
      w: 40,
      h: 40,
      delay: 0,
      dur: 600,
      ease: 'ease-out',
      pop: false,
      vars: {},
      c1: '#fff',
      c2: 'transparent',
      z: 0,
      blend: false,
      ...d,
    };
    e.delay += T0;
    maxT = Math.max(maxT, e.delay + e.dur);
    els.push(e);
    return e;
  };

  const V = (dx: number, dy: number, extra?: VfxVars): VfxVars => ({
    dx: P(dx),
    dy: P(dy),
    ...(extra ?? {}),
  });

  const shk = (at: number, ms: number) => {
    const t = at + T0;
    if (!shake || ms > shake.ms) shake = { at: t, ms };
  };

  const hitAt = (at: number) => {
    if (hit < 0) hit = at + T0;
  };

  const ringAt = (
    x: number,
    y: number,
    delay: number,
    col: string,
    bw: number,
    s1: number,
    flat?: number
  ) =>
    add('ring', {
      x,
      y,
      w: 100,
      h: 100,
      delay,
      dur: 650,
      c1: col,
      vars: {
        bw: `${bw}px`,
        sx0: 0.15,
        sy0: 0.15 * (flat || 1),
        sx1: s1,
        sy1: s1 * (flat || 1),
        o0: 1,
        om: 1,
        o1: 0,
      },
    });

  const burst = (
    x: number,
    y: number,
    n: number,
    c1: string,
    c2: string,
    speed: number,
    size: number,
    delay: number
  ) => {
    for (let i = 0; i < n; i++) {
      const a = R(0, Math.PI * 2);
      const sp = R(speed * 0.5, speed);
      add('orb', {
        x,
        y,
        w: R(size * 0.6, size),
        h: R(size * 0.6, size),
        delay: delay + R(0, 60),
        dur: R(450, 800),
        c1,
        c2,
        vars: V(Math.cos(a) * sp, Math.sin(a) * sp * 0.8 + 40, {
          ym: P(Math.sin(a) * sp * 0.8 - R(40, 120)),
          sx1: 0.2,
          sy1: 0.2,
        }),
      });
    }
  };

  const streaks = (
    x: number,
    y: number,
    n: number,
    col: string,
    len: number,
    delay: number,
    rx?: number,
    ry?: number
  ) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 360;
      const r = (a * Math.PI) / 180;
      add('streak', {
        x,
        y,
        w: len,
        h: 8,
        delay,
        dur: 480,
        c1: col,
        vars: V(Math.cos(r) * (rx || 200), Math.sin(r) * (ry || 160), {
          r0: `${a}deg`,
          r1: `${a}deg`,
          sx1: 0.3,
        }),
      });
    }
  };

  const bolt = (a: VfxPoint, b: VfxPoint, delay: number, col: string, w: number, seg?: number) => {
    const n = seg || 9;
    const pts: Array<{ x: number; y: number }> = [];
    const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / L;
    const ny = (b.x - a.x) / L;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const j = i === 0 || i === n ? 0 : R(-34, 34);
      pts.push({
        x: Math.round(a.x + (b.x - a.x) * t + nx * j),
        y: Math.round(a.y + (b.y - a.y) * t + ny * j),
      });
    }
    bolts.push({ pts, delay: delay + T0, col, w });
    maxT = Math.max(maxT, delay + T0 + 420);
  };

  const impact = (
    C: SkillPalette,
    x: number,
    y: number,
    delay: number,
    size = 1,
    power = 1
  ) => {
    add('orb', {
      x,
      y,
      w: 380 * size,
      h: 380 * size,
      delay,
      dur: 520,
      c1: C.a,
      c2: C.b,
      blend: true,
      vars: { sx0: 0.2, sy0: 0.2, sx1: 1.1, sy1: 1.1, o0: 1, o1: 0 },
    });
    ringAt(x, y, delay, C.b, 12 * size, 5 * size, 0.5);
    ringAt(x, y, delay + 110, C.a, 6, 4 * size, 0.5);
    streaks(x, y, 14, C.a, 90 * size, delay, 220 * size, 180 * size);
    burst(x, y, Math.round(14 * size), C.a, C.b, 240 * size, 18, delay);
    shk(delay, 220 + 160 * power);
    hitAt(delay);
  };

  const incoming = (delay: number, fly: number) => {
    add('orb', {
      x: S.x,
      y: S.y,
      w: 90,
      h: 90,
      delay,
      dur: fly,
      ease: 'cubic-bezier(.4,0,.9,.6)',
      c1: '#fff6b0',
      c2: '#ff7a1a',
      z: 3,
      vars: V(dirT.x - 110, dirT.y - 20, { o0: 1, o1: 1 }),
    });
  };

  const note = (x: number, y: number, delay: number, glyph: string, col: string) =>
    add('glyph', {
      x,
      y,
      w: 40,
      h: 40,
      delay,
      dur: 900,
      txt: glyph,
      c1: col,
      vars: V(R(-40, 40), R(-120, -60), { o0: 1, o1: 0, sx0: 0.6, sy0: 0.6, sx1: 1.2, sy1: 1.2 }),
    });

  const getPal = (palName?: string): SkillPalette =>
    (palName && PAL[palName as SkillPaletteId]) || PAL.neutro;
  const C0 = getPal(spec.pal);

  const ARQ: Record<string, (C: SkillPalette, v?: string, n?: number) => void> = {
    chute(C, v, n) {
      const fly = v === 'cometa' ? 760 : 640;
      const ease = 'cubic-bezier(.5,0,.9,.6)';
      const balls = v === 'multi' ? n || 3 : 1;
      for (let b = 0; b < balls; b++) {
        const d0 = b * 120;
        const oy = v === 'multi' ? (b - (balls - 1) / 2) * 60 : 0;
        const arcY = v === 'cometa' ? -170 : v === 'cabeca' ? -90 : 0;
        const ghostA = v === 'fantasma' ? 0.45 : 1;
        const big = v === 'onda' ? 1.5 : 1;
        add('orb', {
          x: S.x,
          y: S.y + oy,
          w: 160 * big,
          h: 160 * big,
          delay: d0,
          dur: fly,
          ease,
          c1: C.g,
          blend: true,
          vars: V(dirT.x, dirT.y - oy, {
            sx0: 0.5,
            sy0: 0.5,
            sx1: 1,
            sy1: 1,
            o0: ghostA,
            o1: ghostA,
            ym: P((dirT.y - oy) * 0.5 + arcY),
          }),
        });
        add('orb', {
          x: S.x,
          y: S.y + oy,
          w: 66 * big,
          h: 66 * big,
          delay: d0,
          dur: fly,
          ease,
          c1: C.a,
          c2: C.b,
          z: 3,
          vars: V(dirT.x, dirT.y - oy, {
            sx0: 0.6,
            sy0: 0.6,
            sx1: 1.1,
            sy1: 1.1,
            o0: ghostA,
            o1: ghostA,
            ym: P((dirT.y - oy) * 0.5 + arcY),
          }),
        });
        if (v === 'onda') {
          add('crescent', {
            x: S.x + 30,
            y: S.y + oy,
            w: 240,
            h: 280,
            delay: d0,
            dur: fly,
            ease,
            c1: C.b,
            vars: V(dirT.x, dirT.y - oy, { sx0: 0.3, sy0: 0.3, sx1: 1.2, sy1: 1.2, o0: 1, o1: 1 }),
          });
        }
        const tn = v === 'cometa' ? 40 : 28;
        for (let i = 0; i < tn; i++) {
          const t = i / tn;
          const hx = v === 'espiral' ? Math.sin(t * 15) * 36 : 0;
          const px = S.x + dirT.x * t * 0.92 + nrm.x * hx;
          const py =
            S.y +
            oy +
            (dirT.y - oy) * t * 0.92 +
            nrm.y * hx +
            (arcY ? Math.sin(t * Math.PI) * arcY : 0);
          add('orb', {
            x: px + R(-10, 10),
            y: py + R(-10, 10),
            w: R(12, 30),
            h: R(12, 30),
            delay: d0 + t * fly,
            dur: R(480, 820),
            c1: C.b,
            c2: C.c,
            vars: V(R(-30, 10), R(-90, -20), { sx1: 0.15, sy1: 0.15 }),
          });
        }
        if (v === 'fantasma') {
          for (let j = 1; j <= 3; j++) {
            add('orb', {
              x: S.x,
              y: S.y,
              w: 70,
              h: 70,
              delay: d0 + j * 90,
              dur: fly,
              ease,
              c1: C.a,
              c2: C.c,
              vars: V(dirT.x, dirT.y, { o0: 0.5, o1: 0.5 }),
            });
          }
        }
      }
      const at = fly + (balls - 1) * 120;
      impact(C, T.x, T.y, at, v === 'onda' ? 1.3 : 1, 1);
      if (v === 'onda') {
        for (let i = 0; i < 3; i++) {
          ringAt(T.x, GY - 10, at + i * 100, C.b, 12 - i * 3, 5.5 - i * 0.6, 0.4);
        }
      }
    },

    meteoro(C, v) {
      const hits = v === 'chuva' ? 6 : 1;
      for (let h = 0; h < hits; h++) {
        const tx = v === 'chuva' ? T.x + R(-200, 140) : T.x;
        const ty = v === 'chuva' ? T.y + R(-30, 80) : T.y;
        const d0 = h * 140;
        const st = { x: tx + 430, y: ty - 640 };
        const fall = v === 'chuva' ? 520 : 720;
        const dx = tx - st.x;
        const dy = ty - st.y;
        const a2 = Math.atan2(dy, dx);
        const dg = (a2 * 180) / Math.PI;
        const sz = v === 'chuva' ? 0.55 : 1;
        add('streak', {
          x: st.x - Math.cos(a2) * 230,
          y: st.y - Math.sin(a2) * 230,
          w: 520 * sz,
          h: 70 * sz,
          delay: d0,
          dur: fall,
          ease: 'cubic-bezier(.55,0,1,.7)',
          c1: C.g,
          blend: true,
          vars: V(dx, dy, { r0: `${dg}deg`, r1: `${dg}deg`, o0: 1, o1: 1 }),
        });
        add('orb', {
          x: st.x,
          y: st.y,
          w: 150 * sz,
          h: 150 * sz,
          delay: d0,
          dur: fall,
          ease: 'cubic-bezier(.55,0,1,.7)',
          c1: C.g,
          blend: true,
          vars: V(dx, dy, { o0: 1, o1: 1 }),
        });
        add('orb', {
          x: st.x,
          y: st.y,
          w: 96 * sz,
          h: 96 * sz,
          delay: d0,
          dur: fall,
          ease: 'cubic-bezier(.55,0,1,.7)',
          c1: C.a,
          c2: C.b,
          z: 3,
          vars: V(dx, dy, { o0: 1, o1: 1 }),
        });
        const im = d0 + fall;
        add('ring', {
          x: tx,
          y: ty + 70,
          w: 120,
          h: 120,
          delay: im,
          dur: 800,
          c1: C.b,
          vars: { bw: '12px', sx0: 0.2, sy0: 0.09, sx1: 5 * sz + 1, sy1: 2 * sz + 0.5 },
        });
        add('orb', {
          x: tx,
          y: ty + 70,
          w: 300 * sz,
          h: 300 * sz,
          delay: im,
          dur: 700,
          c1: C.a,
          c2: C.b,
          vars: { sx0: 0.2, sy0: 0.2, sx1: 2.2, sy1: 1.3, o0: 1, o1: 0 },
        });
        for (let i = 0; i < Math.round(20 * sz + 4); i++) {
          const sx = R(-340, 340);
          add('shard', {
            x: tx + R(-30, 30),
            y: ty + 70,
            w: R(16, 40),
            h: R(26, 54),
            delay: im + R(0, 80),
            dur: R(800, 1200),
            c1: C.b,
            c2: C.c,
            vars: V(sx, R(40, 90), {
              ym: P(R(-320, -150)),
              xm: P(sx * 0.5),
              r0: '0deg',
              r1: `${R(-540, 540)}deg`,
              o0: 1,
              o1: 0,
            }),
          });
        }
        if (h === 0 || v !== 'chuva') {
          add('flash', {
            x: FULL.x,
            y: FULL.y,
            w: FULL.w,
            h: FULL.h,
            delay: im,
            dur: 600,
            c1: C.g,
            vars: { o0: 1, o1: 0 },
          });
        }
      }
      const last = (hits - 1) * 140 + (v === 'chuva' ? 520 : 720);
      shk(last - 200, 650);
      hitAt(v === 'chuva' ? 520 : 720);
    },

    feixe(C, v) {
      const fly = v === 'flecha' ? 380 : v === 'lanca' ? 520 : 460;
      if (v === 'espada') {
        [-38, 38].forEach((rot, i) =>
          add('streak', {
            x: T.x,
            y: T.y,
            w: 520,
            h: 26,
            delay: i * 90,
            dur: 420,
            c1: C.a,
            blend: true,
            vars: {
              r0: `${rot}deg`,
              r1: `${rot}deg`,
              sx0: 0.1,
              sy0: 1,
              sx1: 1.2,
              sy1: 0.4,
              o0: 1,
              om: 1,
              o1: 0,
              dx: '0px',
              dy: '0px',
            },
          })
        );
        add('streak', {
          x: S.x + 80,
          y: S.y,
          w: 360,
          h: 18,
          dur: 380,
          c1: C.b,
          blend: true,
          vars: V(dirT.x - 160, dirT.y, {
            r0: `${deg}deg`,
            r1: `${deg}deg`,
            o0: 1,
            o1: 0.6,
            sx1: 1.4,
          }),
        });
        add('crescent', {
          x: T.x,
          y: T.y,
          w: 300,
          h: 360,
          delay: 60,
          dur: 520,
          c1: C.a,
          vars: { sx0: 0.3, sy0: 0.3, sx1: 1.5, sy1: 1.5, r0: '-30deg', r1: '40deg', o0: 1, o1: 0 },
        });
        impact(C, T.x, T.y, 120, 0.9, 0.8);
        return;
      }
      if (v === 'lanca' || v === 'flecha') {
        add('shard', {
          x: S.x,
          y: S.y,
          w: v === 'flecha' ? 26 : 46,
          h: v === 'flecha' ? 160 : 210,
          dur: fly,
          ease: 'cubic-bezier(.4,0,.9,.7)',
          c1: C.a,
          c2: C.b,
          z: 3,
          vars: V(dirT.x, dirT.y, { r0: `${deg + 90}deg`, r1: `${deg + 90}deg`, o0: 1, o1: 1 }),
        });
        add('streak', {
          x: S.x - 120,
          y: S.y,
          w: 360,
          h: 26,
          dur: fly,
          ease: 'cubic-bezier(.4,0,.9,.7)',
          c1: C.g,
          blend: true,
          vars: V(dirT.x, dirT.y, { r0: `${deg}deg`, r1: `${deg}deg`, o0: 1, o1: 1 }),
        });
        for (let i = 0; i < 18; i++) {
          const t = i / 18;
          add('orb', {
            x: S.x + dirT.x * t,
            y: S.y + dirT.y * t,
            w: R(10, 22),
            h: R(10, 22),
            delay: t * fly,
            dur: 520,
            c1: C.a,
            c2: C.b,
            vars: V(R(-20, 20), R(-40, 40), { sx1: 0.2, sy1: 0.2 }),
          });
        }
        impact(C, T.x, T.y, fly, 1, 1);
        return;
      }
      add('streak', {
        x: (S.x + T.x) / 2,
        y: (S.y + T.y) / 2,
        w: dist,
        h: 70,
        dur: 760,
        c1: C.g,
        blend: true,
        vars: {
          r0: `${deg}deg`,
          r1: `${deg}deg`,
          sx0: 0.02,
          sy0: 0.2,
          sx1: 1,
          sy1: 1,
          om: 1,
          o0: 1,
          o1: 0,
          dx: '0px',
          dy: '0px',
        },
      });
      add('streak', {
        x: (S.x + T.x) / 2,
        y: (S.y + T.y) / 2,
        w: dist,
        h: 22,
        dur: 760,
        c1: C.a,
        z: 3,
        vars: {
          r0: `${deg}deg`,
          r1: `${deg}deg`,
          sx0: 0.02,
          sy0: 0.3,
          sx1: 1,
          sy1: 1,
          om: 1,
          o0: 1,
          o1: 0,
          dx: '0px',
          dy: '0px',
        },
      });
      add('orb', {
        x: S.x,
        y: S.y,
        w: 200,
        h: 200,
        dur: 700,
        c1: C.a,
        c2: C.b,
        blend: true,
        vars: { sx0: 0.3, sy0: 0.3, sx1: 1.2, sy1: 1.2, o0: 1, o1: 0 },
      });
      for (let i = 0; i < 22; i++) {
        const t = R(0, 1);
        add('orb', {
          x: S.x + dirT.x * t,
          y: S.y + dirT.y * t + R(-30, 30),
          w: R(8, 18),
          h: R(8, 18),
          delay: 120 + t * 300,
          dur: 480,
          c1: C.a,
          c2: C.b,
          vars: V(R(-30, 30), R(-60, 60), { sx1: 0.2, sy1: 0.2 }),
        });
      }
      impact(C, T.x, T.y, 300, 1.1, 1);
    },

    corte(C, v, n) {
      const fly = 700;
      const m = n || 3;
      const big = v === 'lamina' ? 1.35 : 1;
      for (let i = 0; i < m; i++) {
        add('crescent', {
          x: S.x + 60,
          y: S.y - 10 + (i - (m - 1) / 2) * 26,
          w: (150 - i * 14) * big,
          h: (230 - i * 28) * big,
          delay: i * 130,
          dur: fly,
          ease: 'cubic-bezier(.3,.1,.9,.8)',
          c1: i === 1 ? C.a : C.b,
          blend: true,
          vars: V(dirT.x - 40, dirT.y, {
            sx0: 0.4,
            sy0: 0.4,
            sx1: 1.15,
            sy1: 1.15,
            o0: 1,
            o1: 1,
            r0: '0deg',
            r1: '0deg',
          }),
        });
      }
      if (C === PAL.vento || C === PAL.madeira) {
        for (let i = 0; i < 24; i++) {
          const t = R(0, 1);
          add('leaf', {
            x: S.x + dirT.x * t * 0.85,
            y: S.y + dirT.y * t + R(-60, 60),
            w: R(12, 22),
            h: R(7, 12),
            delay: t * fly,
            dur: R(600, 900),
            c1: i % 3 ? '#6fd36f' : '#c8f08a',
            vars: V(R(60, 200), R(-120, 100), {
              ym: P(R(-120, 100)),
              r0: '0deg',
              r1: `${R(360, 900)}deg`,
              o1: 0,
            }),
          });
        }
      } else {
        for (let i = 0; i < 18; i++) {
          const t = R(0, 1);
          add('orb', {
            x: S.x + dirT.x * t * 0.85,
            y: S.y + dirT.y * t + R(-50, 50),
            w: R(8, 16),
            h: R(8, 16),
            delay: t * fly,
            dur: 600,
            c1: C.a,
            c2: C.b,
            vars: V(R(40, 140), R(-60, 60), { sx1: 0.2, sy1: 0.2 }),
          });
        }
      }
      ringAt(T.x, T.y + 30, fly, C.a, 8, 4.5, 0.5);
      ringAt(T.x, T.y + 30, fly + 100, C.b, 5, 3.2, 0.5);
      streaks(T.x, T.y, 14, C.a, 120, fly, 200, 160);
      shk(fly, 240);
      hitAt(fly);
    },

    nova(C, v) {
      const big = v === 'supernova' ? 1.5 : 1;
      const sky = { x: T.x - 60, y: T.y - 300 };
      const ch = v === 'nova' ? 300 : 720;
      if (v !== 'nova') {
        add('orb', {
          x: sky.x,
          y: sky.y,
          w: 220 * big,
          h: 220 * big,
          dur: ch,
          c1: C.a,
          c2: C.b,
          vars: { sx0: 0.1, sy0: 0.1, sx1: 1.2, sy1: 1.2, o0: 1, o1: 1 },
        });
        for (let i = 0; i < 30; i++) {
          const a = R(0, Math.PI * 2);
          const r = R(160, 300);
          add('orb', {
            x: sky.x + Math.cos(a) * r,
            y: sky.y + Math.sin(a) * r,
            w: R(10, 22),
            h: R(10, 22),
            delay: R(0, ch * 0.7),
            dur: R(300, 500),
            c1: C.a,
            c2: C.b,
            vars: V(-Math.cos(a) * r, -Math.sin(a) * r, { sx1: 0.2, sy1: 0.2 }),
          });
        }
        add('orb', {
          x: sky.x,
          y: sky.y,
          w: 260 * big,
          h: 260 * big,
          delay: ch,
          dur: 420,
          ease: 'cubic-bezier(.5,0,.9,.6)',
          c1: C.a,
          c2: C.b,
          z: 3,
          vars: V(T.x - sky.x, T.y - sky.y, {
            o0: 1,
            o1: 1,
            sx0: 1,
            sy0: 1,
            sx1: 1.3,
            sy1: 1.3,
          }),
        });
      }
      const at = ch + (v === 'nova' ? 0 : 420);
      add('flash', {
        x: FULL.x,
        y: FULL.y,
        w: FULL.w,
        h: FULL.h,
        delay: at,
        dur: 700,
        c1: C.g,
        vars: { o0: 1, o1: 0 },
      });
      add('rays', {
        x: T.x,
        y: T.y,
        w: 700 * big,
        h: 700 * big,
        delay: at,
        dur: 1000,
        c1: C.a,
        blend: true,
        vars: { sx0: 0.2, sy0: 0.2, sx1: 1.2, sy1: 1.2, o0: 1, o1: 0, r0: '0deg', r1: '60deg' },
      });
      for (let i = 0; i < 4; i++) {
        ringAt(T.x, T.y, at + i * 90, i % 2 ? C.a : C.b, 14 - i * 3, (7 - i) * big, 0.55);
      }
      add('orb', {
        x: T.x,
        y: T.y,
        w: 520 * big,
        h: 520 * big,
        delay: at,
        dur: 900,
        c1: C.a,
        c2: C.b,
        blend: true,
        vars: { sx0: 0.15, sy0: 0.15, sx1: 1.3, sy1: 1.3, o0: 1, o1: 0 },
      });
      streaks(T.x, T.y, 22, C.a, 130, at, 320 * big, 260 * big);
      burst(T.x, T.y, Math.round(26 * big), C.a, C.b, 340, 20, at);
      shk(at, 700);
      hitAt(at);
    },

    pilares(C, v) {
      const cx = T.x - 100;
      const N = v === 'gelo' ? 15 : v === 'madeira' ? 7 : 5;
      for (let i = 0; i < N; i++) {
        let x: number;
        let y: number;
        let h: number;
        let w: number;
        if (v === 'gelo') {
          const a = (i / N) * Math.PI * 2;
          x = T.x + Math.cos(a) * 170;
          y = GY + Math.sin(a) * 70;
          h = R(90, 200);
          w = R(34, 60);
        } else if (v === 'madeira') {
          x = cx + (i - 3) * 52;
          y = GY;
          h = R(190, 280);
          w = 20;
        } else {
          x = cx + (i - 2) * 38;
          y = GY;
          h = (v === 'fenda' ? 150 : 210) - Math.abs(i - 2) * 26;
          w = v === 'sombra' ? 40 : 62;
        }
        const kind: VfxKind = v === 'gelo' || v === 'sombra' ? 'shard' : 'bar';
        add(kind, {
          x,
          y: y - h / 2 + 8,
          w,
          h,
          delay: i * (v === 'gelo' ? 35 : 70),
          dur: 1700,
          pop: true,
          c1: C.b,
          c2: C.c,
          z: Math.round(y),
          vars: {
            sx0: 0.8,
            sy0: 0,
            sx1: 1,
            sy1: 1,
            om: 1,
            o1: 0,
            r0: `${R(-8, 8)}deg`,
            r1: `${R(-8, 8)}deg`,
          },
        });
        if (v === 'fogo') {
          add('orb', {
            x,
            y: y - h * 0.5,
            w: w * 2,
            h: h * 1.3,
            delay: i * 70,
            dur: 1500,
            pop: true,
            c1: C.g,
            blend: true,
            vars: { sx0: 0.3, sy0: 0, sx1: 1, sy1: 1, om: 0.9, o1: 0 },
          });
        }
        if (v === 'madeira') {
          for (let j = 0; j < 3; j++) {
            add('leaf', {
              x: x + (j % 2 ? 22 : -22),
              y: y - h * (0.3 + j * 0.25),
              w: 30,
              h: 16,
              delay: i * 70 + 250 + j * 90,
              dur: 1500,
              pop: true,
              c1: C.a,
              vars: {
                sx0: 0,
                sy0: 0,
                sx1: 1,
                sy1: 1,
                om: 1,
                o1: 0,
                r0: `${j % 2 ? 30 : -30}deg`,
                r1: `${j % 2 ? 30 : -30}deg`,
              },
            });
          }
        }
        add('orb', {
          x,
          y: GY,
          w: 150,
          h: 100,
          delay: i * 70,
          dur: 800,
          c1: 'rgba(150,120,90,.7)',
          vars: V(R(-50, 50), -50, { sx0: 0.3, sy0: 0.3, sx1: 1.5, sy1: 1.1, om: 0.9 }),
        });
      }
      if (v === 'fenda') {
        for (let i = 0; i < 9; i++) {
          const a = R(-30, 30) + (i % 2 ? 180 : 0);
          add('streak', {
            x: cx,
            y: GY + 6,
            w: R(160, 320),
            h: 7,
            dur: 1800,
            pop: true,
            c1: C.c,
            z: 0,
            vars: {
              r0: `${a}deg`,
              r1: `${a}deg`,
              sx0: 0.1,
              sy0: 1,
              sx1: 1,
              sy1: 1,
              om: 1,
              o1: 0,
              dx: '0px',
              dy: '0px',
            },
          });
        }
        shk(0, 900);
      } else {
        shk(100, 420);
      }
      for (let i = 0; i < 20; i++) {
        add('shard', {
          x: cx + R(-110, 110),
          y: GY,
          w: R(12, 26),
          h: R(14, 30),
          delay: R(0, 300),
          dur: R(700, 1000),
          c1: C.b,
          c2: C.c,
          vars: V(R(-120, 120), R(20, 60), {
            ym: P(R(-200, -90)),
            r1: `${R(-540, 540)}deg`,
            o1: 0,
          }),
        });
      }
      ringAt(cx, GY, 0, C.b, 10, 5, 0.3);
      ringAt(cx, GY, 120, C.a, 6, 4, 0.3);
      if (v === 'gelo') {
        add('flash', {
          x: FULL.x,
          y: FULL.y,
          w: FULL.w,
          h: FULL.h,
          dur: 700,
          c1: C.g,
          vars: { o0: 1, o1: 0 },
        });
      }
      hitAt(300);
    },

    investida(C, v) {
      const dur = v === 'carrinho' ? 700 : 760;
      const gx = dirT.x * 0.78;
      const N = 6;
      for (let i = 0; i < N; i++) {
        const t = i / (N - 1);
        const zz = v === 'zigue' ? (i % 2 ? -46 : 46) : 0;
        const rot = v === 'carrinho' ? 80 : 0;
        add('ghost', {
          who: swapped ? 'T' : 'S',
          x: S.x + gx * t,
          y: S.y - 20 + zz + (v === 'carrinho' ? 60 : 0),
          w: 64,
          h: 92,
          delay: t * dur * 0.8,
          dur: 520,
          c1: C.b,
          pop: false,
          vars: {
            dx: '0px',
            dy: '0px',
            o0: 0.75 - t * 0.15,
            o1: 0,
            r0: `${rot}deg`,
            r1: `${rot}deg`,
            sx0: 1,
            sy0: 1,
            sx1: 0.95,
            sy1: 0.95,
          },
        });
      }
      if (v === 'ilusao' || v === 'giro') {
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          add('ghost', {
            who: swapped ? 'T' : 'S',
            x: S.x + Math.cos(a) * 140,
            y: S.y - 20 + Math.sin(a) * 70,
            w: 64,
            h: 92,
            delay: i * 40,
            dur: 700,
            c1: C.b,
            vars: V(-Math.cos(a) * 140, -Math.sin(a) * 70, {
              o0: 0.55,
              o1: 0,
              r0: '0deg',
              r1: '0deg',
            }),
          });
        }
        add('ring', {
          x: S.x,
          y: S.y + 60,
          w: 300,
          h: 110,
          dur: 900,
          c1: C.b,
          vars: {
            bw: '8px',
            sx0: 0.3,
            sy0: 0.3,
            sx1: 1.5,
            sy1: 1.5,
            o0: 1,
            o1: 0,
            r0: '0deg',
            r1: v === 'giro' ? '360deg' : '0deg',
          },
        });
      }
      for (let i = 0; i < 24; i++) {
        const t = R(0, 1);
        add('streak', {
          x: S.x + gx * t - 40,
          y: S.y - 30 + R(-80, 80),
          w: R(120, 260),
          h: R(4, 9),
          delay: t * dur * 0.8,
          dur: 360,
          c1: v === 'fogo' ? C.b : C.a,
          blend: true,
          vars: V(-R(60, 140), 0, { r0: '0deg', r1: '0deg', o0: 1, o1: 0, sx1: 0.3 }),
        });
      }
      for (let i = 0; i < 14; i++) {
        const t = R(0, 1);
        add('orb', {
          x: S.x + gx * t,
          y: GY + 4 + R(-8, 8),
          w: R(40, 90),
          h: R(30, 60),
          delay: t * dur * 0.8,
          dur: 700,
          c1: 'rgba(170,150,120,.65)',
          vars: V(-R(40, 100), R(-40, -10), { sx0: 0.3, sy0: 0.3, sx1: 1.5, sy1: 1.2, om: 0.8 }),
        });
      }
      if (v === 'fogo') {
        for (let i = 0; i < 24; i++) {
          const t = R(0, 1);
          add('orb', {
            x: S.x + gx * t,
            y: S.y + R(-30, 80),
            w: R(24, 50),
            h: R(24, 50),
            delay: t * dur * 0.8,
            dur: 600,
            c1: C.a,
            c2: C.c,
            vars: V(-R(20, 60), R(-100, -30), { sx1: 0.2, sy1: 0.2 }),
          });
        }
      }
      if (v === 'sombra') {
        for (let i = 0; i < 20; i++) {
          const t = R(0, 1);
          add('orb', {
            x: S.x + gx * t,
            y: S.y + R(-30, 80),
            w: R(30, 70),
            h: R(30, 70),
            delay: t * dur * 0.8,
            dur: 700,
            c1: C.b,
            c2: C.c,
            vars: V(-R(20, 60), R(-60, 0), { sx1: 0.3, sy1: 0.3 }),
          });
        }
      }
      if (v === 'divino') {
        add('crescent', {
          x: S.x + gx * 0.6,
          y: S.y - 30,
          w: 220,
          h: 260,
          delay: 200,
          dur: 800,
          c1: C.a,
          vars: { sx0: 0.3, sy0: 0.3, sx1: 1.2, sy1: 1.2, o0: 1, o1: 0 },
        });
        add('crescent', {
          x: S.x + gx * 0.6,
          y: S.y - 30,
          w: 220,
          h: 260,
          delay: 200,
          dur: 800,
          c1: C.a,
          vars: { sx0: -0.3, sy0: 0.3, sx1: -1.2, sy1: 1.2, o0: 1, o1: 0 },
        });
        ringAt(S.x + gx * 0.5, S.y - 20, 100, C.a, 6, 5);
        ringAt(S.x + gx * 0.5, S.y - 20, 260, C.b, 4, 4);
      }
      if (v === 'musical') {
        for (let i = 0; i < 9; i++) {
          note(S.x + gx * R(0, 1), S.y - 60 + R(-60, 40), i * 80, i % 2 ? '♪' : '♫', C.b);
        }
      }
      if (v === 'carrinho') {
        add('crescent', {
          x: S.x + gx,
          y: GY - 10,
          w: 220,
          h: 120,
          delay: 520,
          dur: 500,
          c1: C.a,
          vars: { sx0: 0.3, sy0: 0.3, sx1: 1.3, sy1: 1.3, o0: 1, o1: 0, r0: '-90deg', r1: '-90deg' },
        });
      }
      ringAt(S.x + gx, GY, dur * 0.75, C.a, 6, 3.4, 0.35);
      add('orb', {
        x: S.x + gx,
        y: S.y,
        w: 260,
        h: 260,
        delay: dur * 0.75,
        dur: 420,
        c1: C.a,
        c2: C.b,
        blend: true,
        vars: { sx0: 0.2, sy0: 0.2, sx1: 1, sy1: 1, o0: 1, o1: 0 },
      });
      shk(dur * 0.75, 160);
    },

    passe(C, v) {
      const fly = v === 'curto' ? 380 : v === 'longo' ? 900 : 520;
      const arc = v === 'longo' ? -230 : v === 'curto' ? -30 : -70;
      const R2 = { x: T.x - 20, y: T.y + 30 };
      if (v === 'tatico') {
        const pts: VfxPoint[] = [
          S,
          { x: S.x + dirT.x * 0.3, y: S.y - 130 },
          { x: S.x + dirT.x * 0.6, y: S.y + 70 },
          { x: S.x + dirT.x * 0.85, y: S.y - 90 },
          R2,
        ];
        pts.forEach((p, i) => {
          add('ring', {
            x: p.x,
            y: p.y + 40,
            w: 70,
            h: 70,
            delay: i * 150,
            dur: 1500,
            pop: true,
            c1: C.b,
            vars: { bw: '5px', sx0: 0.3, sy0: 0.3, sx1: 1, sy1: 1, om: 1, o1: 0 },
          });
          add('orb', {
            x: p.x,
            y: p.y + 40,
            w: 46,
            h: 46,
            delay: i * 150,
            dur: 1500,
            pop: true,
            c1: C.a,
            c2: C.b,
            blend: true,
            vars: { sx0: 0.3, sy0: 0.3, sx1: 1, sy1: 1, om: 1, o1: 0 },
          });
        });
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i]!;
          const b = pts[i + 1]!;
          const L = Math.hypot(b.x - a.x, b.y - a.y);
          const dg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
          add('streak', {
            x: (a.x + b.x) / 2,
            y: (a.y + b.y) / 2 + 40,
            w: L,
            h: 7,
            delay: i * 150 + 80,
            dur: 1400,
            pop: true,
            c1: C.b,
            vars: {
              r0: `${dg}deg`,
              r1: `${dg}deg`,
              sx0: 0.05,
              sy0: 1,
              sx1: 1,
              sy1: 1,
              om: 1,
              o1: 0,
              dx: '0px',
              dy: '0px',
            },
          });
        }
        add('orb', {
          x: S.x,
          y: S.y,
          w: 60,
          h: 60,
          dur: 760,
          ease: 'ease-in-out',
          c1: C.a,
          c2: C.b,
          z: 3,
          vars: V(R2.x - S.x, R2.y - S.y, { o0: 1, o1: 1, ym: P((R2.y - S.y) * 0.5 - 120) }),
        });
        ringAt(R2.x, R2.y, 760, C.a, 6, 3, 0.5);
        hitAt(760);
        shk(760, 160);
        return;
      }
      if (v === 'relampago') {
        for (let i = 0; i < 2; i++) bolt(S, R2, i * 90, C.bolt, 7, 8);
        add('streak', {
          x: (S.x + R2.x) / 2,
          y: (S.y + R2.y) / 2,
          w: dist,
          h: 40,
          dur: 360,
          c1: C.g,
          blend: true,
          vars: {
            r0: `${deg}deg`,
            r1: `${deg}deg`,
            sx0: 0.1,
            sy0: 0.4,
            sx1: 1,
            sy1: 1,
            om: 1,
            o0: 1,
            o1: 0,
            dx: '0px',
            dy: '0px',
          },
        });
      }
      add('orb', {
        x: S.x,
        y: S.y,
        w: 120,
        h: 120,
        dur: fly,
        ease: 'ease-in-out',
        c1: C.g,
        blend: true,
        vars: V(R2.x - S.x, R2.y - S.y, { o0: 1, o1: 1, ym: P((R2.y - S.y) * 0.5 + arc) }),
      });
      add('orb', {
        x: S.x,
        y: S.y,
        w: 50,
        h: 50,
        dur: fly,
        ease: 'ease-in-out',
        c1: C.a,
        c2: C.b,
        z: 3,
        vars: V(R2.x - S.x, R2.y - S.y, { o0: 1, o1: 1, ym: P((R2.y - S.y) * 0.5 + arc) }),
      });
      for (let i = 0; i < 26; i++) {
        const t = i / 26;
        add('orb', {
          x: S.x + (R2.x - S.x) * t,
          y: S.y + (R2.y - S.y) * t + Math.sin(t * Math.PI) * arc,
          w: R(8, 18),
          h: R(8, 18),
          delay: t * fly,
          dur: 520,
          c1: C.a,
          c2: C.b,
          vars: V(R(-14, 14), R(10, 40), { sx1: 0.2, sy1: 0.2 }),
        });
      }
      if (v === 'musical') {
        for (let i = 0; i < 7; i++) {
          note(S.x + dirT.x * R(0.1, 0.9), S.y + R(-60, 20), i * 90, i % 2 ? '♪' : '♫', C.b);
        }
      }
      ringAt(R2.x, R2.y, fly, C.a, 6, 3.4, 0.5);
      burst(R2.x, R2.y, 10, C.a, C.b, 150, 12, fly);
      hitAt(fly);
      shk(fly, 140);
    },

    defesa(C, v) {
      const fly = 520;
      if (v === 'corte') {
        incoming(0, fly);
        ARQ.feixe!(C, 'espada');
        return;
      }
      incoming(0, fly);
      const at = fly;
      if (v === 'vazio') {
        for (let i = 0; i < 30; i++) {
          const a = R(0, Math.PI * 2);
          const r = R(120, 260);
          add('orb', {
            x: T.x - 30 + Math.cos(a) * r,
            y: T.y - 10 + Math.sin(a) * r,
            w: R(10, 22),
            h: R(10, 22),
            delay: 120 + R(0, 300),
            dur: 420,
            c1: C.a,
            c2: C.b,
            vars: V(-Math.cos(a) * r, -Math.sin(a) * r, { sx1: 0.2, sy1: 0.2 }),
          });
        }
        add('orb', {
          x: T.x - 30,
          y: T.y - 10,
          w: 300,
          h: 300,
          delay: 200,
          dur: 1300,
          pop: true,
          c1: C.c,
          c2: C.b,
          vars: { sx0: 0.1, sy0: 0.1, sx1: 1, sy1: 1, om: 1, o1: 0 },
        });
        for (let i = 0; i < 3; i++) ringAt(T.x - 30, T.y - 10, 260 + i * 110, i % 2 ? C.a : C.b, 7, 3.4);
      } else if (v === 'muralha' || v === 'tsunami') {
        const N = v === 'tsunami' ? 9 : 6;
        for (let i = 0; i < N; i++) {
          if (v === 'tsunami') {
            add('crescent', {
              x: T.x - 70 + i * 6,
              y: GY - 60 - i * 12,
              w: 210 + i * 24,
              h: 190,
              delay: i * 40 + 200,
              dur: 1500,
              pop: true,
              c1: i % 2 ? C.a : C.b,
              vars: { sx0: 0.6, sy0: 0, sx1: 1, sy1: 1, om: 1, o1: 0, r0: '0deg', r1: '0deg' },
            });
          } else {
            add('bar', {
              x: T.x - 120 + i * 40,
              y: GY - 130,
              w: 44,
              h: 260,
              delay: i * 50 + 200,
              dur: 1500,
              pop: true,
              c1: C.b,
              c2: C.c,
              vars: { sx0: 0.9, sy0: 0, sx1: 1, sy1: 1, om: 1, o1: 0 },
            });
          }
        }
        add('orb', {
          x: T.x - 20,
          y: GY - 80,
          w: 400,
          h: 280,
          delay: 200,
          dur: 1500,
          pop: true,
          c1: C.g,
          blend: true,
          vars: { sx0: 0.3, sy0: 0.3, sx1: 1, sy1: 1, om: 1, o1: 0 },
        });
        ringAt(T.x - 20, GY, 200, C.a, 10, 5, 0.3);
      } else {
        add('hex', {
          x: T.x - 10,
          y: T.y - 10,
          w: 330,
          h: 330,
          delay: 220,
          dur: 1400,
          pop: true,
          c1: C.b,
          c2: C.a,
          vars: { sx0: 0.2, sy0: 0.2, sx1: 1, sy1: 1, om: 0.95, o1: 0 },
        });
        add('hex', {
          x: T.x - 10,
          y: T.y - 10,
          w: 250,
          h: 250,
          delay: 320,
          dur: 1300,
          pop: true,
          c1: C.a,
          c2: C.b,
          vars: { sx0: 0.2, sy0: 0.2, sx1: 1, sy1: 1, om: 0.8, o1: 0, r0: '0deg', r1: '30deg' },
        });
        add('orb', {
          x: T.x - 10,
          y: T.y - 10,
          w: 400,
          h: 400,
          delay: 220,
          dur: 1400,
          pop: true,
          c1: C.g,
          blend: true,
          vars: { sx0: 0.2, sy0: 0.2, sx1: 1, sy1: 1, om: 0.7, o1: 0 },
        });
        for (let i = 0; i < 3; i++) ringAt(T.x - 10, T.y - 10, 260 + i * 120, i % 2 ? C.a : C.b, 7, 3.2);
      }
      add('flash', {
        x: FULL.x,
        y: FULL.y,
        w: FULL.w,
        h: FULL.h,
        delay: at,
        dur: 400,
        c1: C.g,
        vars: { o0: 1, o1: 0 },
      });
      burst(T.x - 60, T.y - 10, 22, C.a, C.b, 240, 16, at);
      shk(at, 380);
      hitAt(at);
    },

    goleiro(C, v) {
      const fly = 420;
      if (v === 'soco') {
        add('hand', {
          x: T.x + 70,
          y: T.y - 20,
          w: 120,
          h: 110,
          dur: 600,
          c1: C.b,
          c2: C.c,
          vars: V(-470, -60, {
            sx0: 0.6,
            sy0: 0.6,
            sx1: 1.2,
            sy1: 1.2,
            o0: 1,
            o1: 1,
            r0: '-90deg',
            r1: '-90deg',
          }),
        });
        add('streak', {
          x: T.x + 70,
          y: T.y - 20,
          w: 260,
          h: 30,
          dur: 600,
          c1: C.g,
          blend: true,
          vars: V(-470, -60, { o0: 1, o1: 0, r0: '180deg', r1: '180deg' }),
        });
        incoming(0, 600);
      } else {
        incoming(0, fly);
      }
      const at = fly + (v === 'soco' ? 180 : 0);
      const cx = T.x - 40;
      const cy = T.y - 10;
      add('rays', {
        x: cx,
        y: cy,
        w: 560,
        h: 560,
        delay: at - 60,
        dur: 1300,
        pop: true,
        c1: C.g,
        blend: true,
        vars: { sx0: 0.2, sy0: 0.2, sx1: 1, sy1: 1, om: 1, o1: 0, r0: '0deg', r1: '70deg' },
      });
      add('orb', {
        x: cx,
        y: cy,
        w: 380,
        h: 380,
        delay: at - 60,
        dur: 1300,
        pop: true,
        c1: C.g,
        blend: true,
        vars: { sx0: 0.2, sy0: 0.2, sx1: 1, sy1: 1, om: 1, o1: 0 },
      });
      if (v === 'mao' || !v) {
        add('hand', {
          x: cx,
          y: cy,
          w: 220,
          h: 230,
          delay: at - 100,
          dur: 1100,
          pop: true,
          c1: C.b,
          c2: C.c,
          z: 4,
          vars: { sx0: 0.3, sy0: 0.3, sx1: 1.4, sy1: 1.4, om: 0.95, o1: 0, r0: '-90deg', r1: '-90deg' },
        });
      }
      if (v === 'dupla') {
        [-1, 1].forEach((s) =>
          add('hand', {
            x: cx,
            y: cy + s * 80,
            w: 200,
            h: 210,
            delay: at - 100,
            dur: 1100,
            pop: true,
            c1: C.b,
            c2: C.c,
            z: 4,
            vars: {
              sx0: 0.3,
              sy0: 0.3,
              sx1: 1.2,
              sy1: 1.2,
              om: 0.95,
              o1: 0,
              r0: `${-90 + s * 14}deg`,
              r1: `${-90 + s * 14}deg`,
            },
          })
        );
      }
      if (v === 'punho') {
        add('hand', {
          x: cx,
          y: cy,
          w: 170,
          h: 160,
          delay: at - 100,
          dur: 1100,
          pop: true,
          c1: C.b,
          c2: C.c,
          z: 4,
          vars: { sx0: 0.3, sy0: 0.3, sx1: 1.5, sy1: 1.5, om: 0.95, o1: 0, r0: '-90deg', r1: '-90deg' },
        });
      }
      if (v === 'broca') {
        add('rays', {
          x: cx,
          y: cy,
          w: 300,
          h: 300,
          delay: at - 80,
          dur: 1100,
          pop: true,
          c1: C.a,
          vars: { sx0: 0.3, sy0: 0.3, sx1: 1.2, sy1: 1.2, om: 1, o1: 0, r0: '0deg', r1: '1080deg' },
        });
        add('shard', {
          x: cx,
          y: cy,
          w: 140,
          h: 280,
          delay: at - 80,
          dur: 1100,
          pop: true,
          c1: C.a,
          c2: C.c,
          z: 4,
          vars: { sx0: 0.3, sy0: 0.3, sx1: 1, sy1: 1, om: 1, o1: 0, r0: '-90deg', r1: '-90deg' },
        });
      }
      for (let i = 0; i < 3; i++) {
        ringAt(cx, cy, at + i * 130, i % 2 ? C.a : C.b, 12 - i * 3, 4.6 - i * 0.5);
      }
      add('flash', {
        x: FULL.x,
        y: FULL.y,
        w: FULL.w,
        h: FULL.h,
        delay: at,
        dur: 420,
        c1: C.g,
        vars: { o0: 1, o1: 0 },
      });
      add('orb', {
        x: cx,
        y: cy,
        w: 50,
        h: 50,
        delay: at + 20,
        dur: 700,
        c1: '#fff',
        c2: '#bbb',
        z: 5,
        vars: V(-420, -230, { o0: 1, o1: 1, sx1: 0.6, sy1: 0.6, ym: P(-260), xm: P(-200) }),
      });
      burst(cx - 30, cy, 22, C.a, C.b, 220, 16, at);
      shk(at, 340);
    },

    besta(C, v, n) {
      const GLYPHS: Record<string, string> = {
        dragao: '🐉',
        lobo: '🐺',
        tigre: '🐯',
        pinguim: '🐧',
        ave: '🦅',
        unicornio: '🦄',
        borboleta: '🦋',
        tubarao: '🦈',
        wyvern: '🐲',
      };
      const G = (v && GLYPHS[v]) || '🐉';
      const m = v === 'pinguim' ? n || 3 : 1;
      const fly = 720;
      const size = v === 'pinguim' ? 84 : 170;
      const goingRight = dirT.x >= 0;
      const mirror =
        v !== 'borboleta' ? (goingRight ? -1 : 1) : 1;
      add('flash', {
        x: FULL.x,
        y: FULL.y,
        w: FULL.w,
        h: FULL.h,
        dur: 380,
        c1: C.g,
        vars: { o0: 0.8, o1: 0 },
      });
      for (let i = 0; i < m; i++) {
        const oy = (i - (m - 1) / 2) * 70;
        const d0 = 160 + i * 80;
        const arcOff = v === 'dragao' || v === 'wyvern' || v === 'ave' ? 150 : 0;
        add('orb', {
          x: S.x,
          y: S.y + oy,
          w: size * 2.1,
          h: size * 2.1,
          delay: d0,
          dur: fly,
          ease: 'cubic-bezier(.35,0,.85,.7)',
          c1: C.g,
          blend: true,
          vars: V(dirT.x, dirT.y - oy, {
            sx0: 0.4,
            sy0: 0.4,
            sx1: 1.1,
            sy1: 1.1,
            o0: 1,
            o1: 1,
            ym: P((dirT.y - oy) * 0.5 - arcOff),
          }),
        });
        add('glyph', {
          x: S.x,
          y: S.y + oy,
          w: size,
          h: size,
          delay: d0,
          dur: fly,
          ease: 'cubic-bezier(.35,0,.85,.7)',
          txt: G,
          z: 4,
          c1: C.b,
          vars: V(dirT.x, dirT.y - oy, {
            sx0: 0.4 * mirror,
            sy0: 0.4,
            sx1: 1.1 * mirror,
            sy1: 1.1,
            o0: 1,
            o1: 1,
            ym: P((dirT.y - oy) * 0.5 - arcOff),
          }),
        });
        for (let j = 0; j < 22; j++) {
          const t = j / 22;
          add('orb', {
            x: S.x + dirT.x * t,
            y: S.y + oy + (dirT.y - oy) * t,
            w: R(14, 34),
            h: R(14, 34),
            delay: d0 + t * fly,
            dur: R(500, 800),
            c1: C.a,
            c2: C.b,
            vars: V(R(-40, 0), R(-70, 10), { sx1: 0.15, sy1: 0.15 }),
          });
        }
      }
      const at = 160 + fly + (m - 1) * 80;
      impact(C, T.x, T.y, at, 1.3, 1.2);
      add('rays', {
        x: T.x,
        y: T.y,
        w: 560,
        h: 560,
        delay: at,
        dur: 900,
        c1: C.a,
        blend: true,
        vars: { sx0: 0.2, sy0: 0.2, sx1: 1.1, sy1: 1.1, o0: 1, o1: 0, r0: '0deg', r1: '50deg' },
      });
    },

    escuro(C, v) {
      const ch = 650;
      add('orb', {
        x: S.x + 60,
        y: S.y - 20,
        w: 240,
        h: 240,
        dur: ch,
        c1: C.c,
        c2: C.b,
        vars: { sx0: 0.1, sy0: 0.1, sx1: 1, sy1: 1, o0: 1, o1: 1 },
      });
      for (let i = 0; i < 34; i++) {
        const a = R(0, Math.PI * 2);
        const r = R(150, 300);
        add('orb', {
          x: S.x + 60 + Math.cos(a) * r,
          y: S.y - 20 + Math.sin(a) * r,
          w: R(10, 24),
          h: R(10, 24),
          delay: R(0, ch * 0.8),
          dur: R(300, 520),
          c1: C.a,
          c2: C.b,
          vars: V(-Math.cos(a) * r, -Math.sin(a) * r, { sx1: 0.2, sy1: 0.2 }),
        });
      }
      for (let i = 0; i < 3; i++) {
        bolt(
          { x: S.x + 60, y: S.y - 20 },
          { x: S.x + 60 + R(-200, 200), y: S.y - 20 + R(-200, 200) },
          i * 160,
          C.bolt,
          5,
          6
        );
      }
      add('orb', {
        x: S.x + 60,
        y: S.y - 20,
        w: 190,
        h: 190,
        delay: ch,
        dur: 520,
        ease: 'cubic-bezier(.5,0,.9,.6)',
        c1: C.c,
        c2: C.b,
        z: 3,
        vars: V(dirT.x - 60, dirT.y + 20, { o0: 1, o1: 1, sx0: 1, sy0: 1, sx1: 1.2, sy1: 1.2 }),
      });
      add('streak', {
        x: S.x,
        y: S.y,
        w: 420,
        h: 60,
        delay: ch,
        dur: 520,
        ease: 'cubic-bezier(.5,0,.9,.6)',
        c1: C.g,
        blend: true,
        vars: V(dirT.x, dirT.y, { r0: `${deg}deg`, r1: `${deg}deg`, o0: 1, o1: 1 }),
      });
      const at = ch + 520;
      if (v === 'cosmico') {
        for (let i = 0; i < 26; i++) {
          add('orb', {
            x: T.x + R(-300, 300),
            y: T.y + R(-220, 160),
            w: R(6, 14),
            h: R(6, 14),
            delay: at + R(0, 400),
            dur: 700,
            c1: '#fff',
            c2: C.b,
            vars: { sx0: 0.1, sy0: 0.1, sx1: 1.2, sy1: 1.2, o0: 1, om: 1, o1: 0 },
          });
        }
      }
      add('orb', {
        x: T.x,
        y: T.y,
        w: 460,
        h: 460,
        delay: at,
        dur: 800,
        c1: C.c,
        c2: C.b,
        vars: { sx0: 0.2, sy0: 0.2, sx1: 1.2, sy1: 1.2, o0: 1, o1: 0 },
      });
      add('flash', {
        x: FULL.x,
        y: FULL.y,
        w: FULL.w,
        h: FULL.h,
        delay: at,
        dur: 700,
        c1: C.g,
        vars: { o0: 1, o1: 0 },
      });
      for (let i = 0; i < 3; i++) ringAt(T.x, T.y, at + i * 110, i % 2 ? C.a : C.b, 12 - i * 3, 6 - i);
      streaks(T.x, T.y, 18, C.b, 110, at, 260, 200);
      burst(T.x, T.y, 22, C.a, C.b, 300, 18, at);
      shk(at, 600);
      hitAt(at);
    },

    vortice(C, v) {
      const n = 9;
      const sand = v === 'areia';
      for (let i = 0; i < n; i++) {
        const w = (sand ? 90 : 70) + i * 30;
        add('ring', {
          x: T.x,
          y: GY - 20 - i * 36,
          w,
          h: w * 0.3,
          delay: i * 55,
          dur: 1700,
          pop: true,
          c1: i % 2 ? C.a : C.b,
          vars: { bw: '7px', sx0: 0.2, sy0: 0.2, sx1: 1, sy1: 1, om: 1, o1: 0, x0: P(-18), dx: P(18) },
        });
      }
      for (let i = 0; i < 24; i++) {
        const lvl = R(0, 8);
        const w = 70 + lvl * 30;
        add(sand ? 'orb' : 'leaf', {
          x: T.x - w / 2,
          y: GY - 20 - lvl * 36,
          w: R(12, 24),
          h: R(8, 18),
          delay: R(100, 700),
          dur: R(900, 1300),
          c1: sand ? C.b : i % 2 ? '#c8f08a' : C.a,
          c2: C.c,
          vars: V(w, R(-40, 20), { xm: P(w / 2), ym: P(R(-60, 40)), r0: '0deg', r1: '1080deg', o1: 0 }),
        });
      }
      add('orb', {
        x: T.x,
        y: GY,
        w: 260,
        h: 60,
        dur: 1700,
        pop: true,
        c1: 'rgba(0,0,0,.28)',
        vars: { sx0: 0.3, sy0: 0.3, sx1: 1, sy1: 1, o1: 0 },
      });
      if (sand) {
        add('orb', {
          x: T.x,
          y: GY - 120,
          w: 360,
          h: 320,
          dur: 1700,
          pop: true,
          c1: C.g,
          blend: false,
          vars: { sx0: 0.3, sy0: 0.3, sx1: 1, sy1: 1, om: 0.55, o1: 0 },
        });
      }
      hitAt(250);
      shk(250, 260);
    },

    relampago(C, v) {
      const n1 = { x: T.x - 260, y: T.y - 190 };
      const n2 = { x: T.x + 150, y: T.y - 250 };
      [0, 260, 520].forEach((d) =>
        add('flash', {
          x: FULL.x,
          y: FULL.y,
          w: FULL.w,
          h: FULL.h,
          delay: d,
          dur: 260,
          c1: C.g,
          vars: { o0: 1, om: 1, o1: 0 },
        })
      );
      for (let i = 0; i < 3; i++) bolt(S, T, i * 130, C.bolt, 8);
      if (v === 'cadeia') {
        bolt(T, n1, 220, C.bolt, 7, 6);
        bolt(n1, n2, 300, C.bolt, 7, 7);
        bolt(n2, { x: T.x + 330, y: T.y + 10 }, 380, C.bolt, 6, 6);
      }
      (v === 'cadeia' ? [S, T, n1, n2] : [S, T]).forEach((p, i) => {
        add('orb', {
          x: p.x,
          y: p.y,
          w: 150,
          h: 150,
          delay: i * 90,
          dur: 600,
          c1: C.a,
          c2: C.b,
          blend: true,
          vars: { sx0: 0.3, sy0: 0.3, sx1: 1.3, sy1: 1.3, o0: 1, o1: 0 },
        });
        ringAt(p.x, p.y, i * 90 + 40, C.a, 5, 2.6);
        burst(p.x, p.y, 8, C.a, C.b, 120, 12, i * 90 + 20);
      });
      streaks(T.x, T.y, 16, C.a, 70, 100, 190, 150);
      shk(120, 380);
      hitAt(130);
    },

    tatica(C, v) {
      if (v === 'scan') {
        for (let i = 0; i < 3; i++) {
          add('ring', {
            x: S.x,
            y: S.y + 40,
            w: 200,
            h: 80,
            delay: i * 220,
            dur: 1100,
            c1: C.b,
            vars: { bw: '5px', sx0: 0.2, sy0: 0.2, sx1: 9, sy1: 9, o0: 1, om: 1, o1: 0 },
          });
        }
        for (let i = 0; i < 12; i++) {
          add('hex', {
            x: T.x + R(-200, 200),
            y: T.y + R(-180, 140),
            w: 70,
            h: 70,
            delay: 500 + i * 60,
            dur: 1100,
            pop: true,
            c1: C.b,
            c2: C.a,
            vars: { sx0: 0.2, sy0: 0.2, sx1: 1, sy1: 1, om: 0.9, o1: 0 },
          });
        }
        ringAt(T.x, T.y, 760, C.a, 6, 3.4, 0.5);
        hitAt(760);
        shk(760, 140);
        return;
      }
      ARQ.passe!(C, 'tatico');
    },

    asas(C) {
      const cx = S.x + 30;
      const cy = S.y - 40;
      [-1, 1].forEach((s) => {
        add('crescent', {
          x: cx - s * 60,
          y: cy,
          w: 300,
          h: 340,
          dur: 1300,
          pop: true,
          c1: C.a,
          blend: true,
          vars: {
            sx0: -s * 0.3,
            sy0: 0.3,
            sx1: -s * 1.2,
            sy1: 1.2,
            om: 1,
            o1: 0,
            r0: `${s * 10}deg`,
            r1: `${s * -8}deg`,
          },
        });
      });
      add('rays', {
        x: cx,
        y: cy,
        w: 420,
        h: 420,
        dur: 1300,
        pop: true,
        c1: C.g,
        blend: true,
        vars: { sx0: 0.2, sy0: 0.2, sx1: 1, sy1: 1, om: 1, o1: 0, r0: '0deg', r1: '40deg' },
      });
      ringAt(cx, cy, 80, C.a, 8, 4);
      ringAt(cx, cy, 220, C.b, 5, 3.4);
      for (let i = 0; i < 26; i++) {
        add('orb', {
          x: cx + R(-200, 200),
          y: cy + R(-160, 160),
          w: R(8, 16),
          h: R(8, 16),
          delay: R(0, 700),
          dur: R(700, 1100),
          c1: C.a,
          c2: C.b,
          vars: V(R(-30, 30), R(-140, -60), { sx1: 0.2, sy1: 0.2 }),
        });
      }
    },
  };

  const run = (sp: SkillEffectSpec | SkillMixSpec, t0: number) => {
    T0 = t0 || 0;
    const C = sp.pal ? getPal(sp.pal) : C0;
    const fn = ARQ[sp.arq] || ARQ.chute!;
    fn(C, sp.v, sp.n);
  };

  run(spec, 0);
  (spec.mix ?? []).forEach((m) => run(m, m.at ?? 0));
  T0 = 0;

  els.forEach((e) => {
    e.delay *= k;
    e.dur *= k;
  });
  bolts.forEach((b) => {
    b.delay *= k;
  });
  if (shake) {
    (shake as { at: number; ms: number }).at *= k;
    (shake as { at: number; ms: number }).ms *= k;
  }
  if (hit >= 0) hit *= k;

  return { els, bolts, dur: maxT * k, shake, hit, banner, swapped };
}

// Mapeia os 28 Hissatsus do jogo para arquétipos ricos de buildSkill
const GAME_HISSATSU_SPECS: Record<string, SkillEffectSpec> = {
  chute_faisca: { arq: 'chute', v: 'bola', pal: 'fogo' },
  arrancada_flamejante: { arq: 'investida', v: 'fogo', pal: 'fogo' },
  passe_relampago: { arq: 'passe', v: 'relampago', pal: 'raio' },
  pressao_ardente: { arq: 'investida', v: 'carrinho', pal: 'fogo', exec: 'T' },
  chute_rajada: { arq: 'corte', v: 'corte', pal: 'vento', n: 3 },
  bicicleta_relampago: {
    arq: 'chute',
    v: 'cometa',
    pal: 'raio',
    mix: [{ arq: 'relampago', v: 'descarga', pal: 'raio', at: 180 }],
  },
  passo_fantasma: { arq: 'investida', v: 'ilusao', pal: 'vento' },
  vento_cortante: { arq: 'corte', v: 'lamina', pal: 'vento', n: 3 },
  investida_trator: { arq: 'investida', v: 'rapido', pal: 'terra' },
  muralha_basalto: { arq: 'pilares', v: 'terra', pal: 'terra' },
  punho_guardiao: { arq: 'goleiro', v: 'punho', pal: 'luz' },
  canhao_raizes: { arq: 'pilares', v: 'madeira', pal: 'madeira' },
  danca_folhas: { arq: 'vortice', v: 'ciclone', pal: 'madeira' },
  raio_cortante: { arq: 'feixe', v: 'espada', pal: 'raio' },
  escudo_vitorias_regias: { arq: 'defesa', v: 'escudo', pal: 'madeira' },
  mao_vulcanica: { arq: 'goleiro', v: 'mao', pal: 'fogo' },
  furacao_carmesim: {
    arq: 'chute',
    v: 'espiral',
    pal: 'fogo',
    mix: [{ arq: 'vortice', v: 'ciclone', pal: 'fogo', at: 260 }],
  },
  chute_meteoro: { arq: 'meteoro', v: 'meteoro', pal: 'fogo' },
  mao_sismica: { arq: 'goleiro', v: 'dupla', pal: 'terra' },
  lancamento_torrente: { arq: 'passe', v: 'longo', pal: 'agua' },
  mare_gemea: { arq: 'chute', v: 'onda', pal: 'agua' },
  vortice_mares: { arq: 'defesa', v: 'tsunami', pal: 'agua' },
  lanca_gelo: { arq: 'feixe', v: 'lanca', pal: 'gelo' },
  nevasca_eterna: {
    arq: 'chute',
    v: 'cometa',
    pal: 'gelo',
    mix: [{ arq: 'pilares', v: 'gelo', pal: 'gelo', at: 320 }],
  },
  geleira_absoluta: { arq: 'defesa', v: 'muralha', pal: 'gelo' },
  trovao_vulcanico: {
    arq: 'nova',
    v: 'bigbang',
    pal: 'fogo',
    mix: [{ arq: 'relampago', v: 'cadeia', pal: 'raio', at: 400 }],
  },
  impacto_sismico: { arq: 'pilares', v: 'fenda', pal: 'terra' },
  explosao_defensiva: { arq: 'defesa', v: 'escudo', pal: 'luz' },
};

export function mapHissatsuToSkillSpec(hissatsuId?: string): SkillEffectSpec | null {
  if (!hissatsuId) return null;
  if (GAME_HISSATSU_SPECS[hissatsuId]) return GAME_HISSATSU_SPECS[hissatsuId]!;
  if (HANDOFF_HABILIDADE_BY_ID[hissatsuId]) return HANDOFF_HABILIDADE_BY_ID[hissatsuId]!.efeito;
  return null;
}
