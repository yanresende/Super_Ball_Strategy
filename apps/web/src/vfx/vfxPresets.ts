import {
  HISSATSU_LIBRARY,
  getGoalCenter,
  getOppositeSide,
  type GridCoord,
  type MatchEvent,
  type MatchState,
} from '@raio-tatico/shared-engine';
import { gridCenter } from '../match/camera3d';
import { mapHissatsuToSkillSpec, type SkillEffectSpec } from './vfxSkills';

export type VfxPresetId =
  | 'fogo'
  | 'meteoro'
  | 'vento'
  | 'tornado'
  | 'terra'
  | 'madeira'
  | 'raio'
  | 'gelo'
  | 'agua'
  | 'guardiao'
  | 'gol'
  | 'impacto';

export const ALL_VFX_PRESETS: VfxPresetId[] = [
  'fogo',
  'meteoro',
  'vento',
  'tornado',
  'terra',
  'madeira',
  'raio',
  'gelo',
  'agua',
  'guardiao',
  'gol',
  'impacto',
];

export type VfxKind =
  | 'orb'
  | 'ring'
  | 'shard'
  | 'streak'
  | 'bar'
  | 'crescent'
  | 'leaf'
  | 'flash'
  | 'rays'
  | 'fist'
  | 'conf'
  | 'hex'
  | 'hand'
  | 'ghost'
  | 'glyph';

export interface VfxPoint {
  x: number;
  y: number;
}

export interface VfxVars {
  x0?: string;
  dx?: string;
  xm?: string;
  y0?: string;
  dy?: string;
  ym?: string;
  sx0?: number;
  sy0?: number;
  sx1?: number;
  sy1?: number;
  r0?: string;
  r1?: string;
  o0?: number;
  om?: number;
  o1?: number;
  bw?: string;
}

export interface VfxLayer {
  kind: VfxKind;
  x: number;
  y: number;
  w: number;
  h: number;
  delay: number;
  dur: number;
  ease: string;
  pop: boolean;
  vars: VfxVars;
  c1: string;
  c2: string;
  z: number;
  blend: boolean;
  txt?: string;
  who?: 'S' | 'T';
}

export interface VfxBolt {
  pts: Array<{ x: number; y: number }>;
  delay: number;
  col: string;
  w: number;
}

export interface VfxRecipe {
  els: VfxLayer[];
  bolts: VfxBolt[];
  dur: number;
  shake: { at: number; ms: number } | null;
  hit: number;
  banner: boolean;
  swapped?: boolean;
}

// Port tipado e fiel de docs/design/handoff_vfx/vfx/vfx_presets.js
export function buildEffect(
  id: VfxPresetId,
  S: VfxPoint,
  T: VfxPoint,
  o?: { slow?: boolean }
): VfxRecipe {
  const k = o?.slow ? 2 : 1;
  const R = (a: number, b: number) => a + Math.random() * (b - a);
  const P = (n: number) => `${Math.round(n * 10) / 10}px`;
  const els: VfxLayer[] = [];
  const bolts: VfxBolt[] = [];
  let shake: { at: number; ms: number } | null = null;
  let hit = -1;
  let banner = false;
  let maxT = 0;
  const GY = T.y + 70;

  const add = (kind: VfxKind, d: Partial<VfxLayer>) => {
    const dl = d.delay ?? 0;
    const du = d.dur ?? 600;
    maxT = Math.max(maxT, dl + du);
    els.push({
      kind,
      x: d.x ?? 0,
      y: d.y ?? 0,
      w: d.w ?? 40,
      h: d.h ?? 40,
      delay: dl,
      dur: du,
      ease: d.ease ?? 'ease-out',
      pop: d.pop ?? false,
      vars: d.vars ?? {},
      c1: d.c1 ?? '#fff',
      c2: d.c2 ?? 'transparent',
      z: d.z ?? 0,
      blend: d.blend ?? false,
    });
  };

  const V = (dx: number, dy: number, extra?: VfxVars): VfxVars => ({
    dx: P(dx),
    dy: P(dy),
    ...(extra ?? {}),
  });

  const dirT = { x: T.x - S.x, y: T.y - S.y };

  const burst = (
    x: number,
    y: number,
    n: number,
    col1: string,
    col2: string,
    speed: number,
    size: number,
    delay: number,
    kind?: VfxKind
  ) => {
    for (let i = 0; i < n; i++) {
      const a = R(0, Math.PI * 2);
      const sp = R(speed * 0.5, speed);
      add(kind ?? 'orb', {
        x,
        y,
        w: R(size * 0.6, size),
        h: R(size * 0.6, size),
        delay: delay + R(0, 60),
        dur: R(450, 800),
        c1: col1,
        c2: col2,
        vars: V(Math.cos(a) * sp, Math.sin(a) * sp * 0.8 + 40, {
          ym: P(Math.sin(a) * sp * 0.8 - R(40, 120)),
          sx1: 0.2,
          sy1: 0.2,
        }),
      });
    }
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
        sy0: 0.15 * (flat ?? 1),
        sx1: s1,
        sy1: s1 * (flat ?? 1),
        o0: 1,
        om: 1,
        o1: 0,
      },
    });

  const bolt = (a: VfxPoint, b: VfxPoint, delay: number, col: string, w: number, seg?: number) => {
    const n = seg ?? 9;
    const pts: Array<{ x: number; y: number }> = [];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / len;
    const ny = (b.x - a.x) / len;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const j = i === 0 || i === n ? 0 : R(-34, 34);
      pts.push({
        x: Math.round(a.x + (b.x - a.x) * t + nx * j),
        y: Math.round(a.y + (b.y - a.y) * t + ny * j),
      });
    }
    bolts.push({ pts, delay, col, w });
    maxT = Math.max(maxT, delay + 420);
  };

  if (id === 'fogo') {
    const fly = 640;
    add('orb', {
      x: S.x,
      y: S.y,
      w: 150,
      h: 150,
      dur: fly,
      ease: 'cubic-bezier(.5,0,.9,.6)',
      c1: 'rgba(255,150,40,.85)',
      c2: 'transparent',
      blend: true,
      vars: V(dirT.x, dirT.y, { sx0: 0.5, sy0: 0.5, sx1: 1, sy1: 1, o0: 1, o1: 1 }),
    });
    add('orb', {
      x: S.x,
      y: S.y,
      w: 64,
      h: 64,
      dur: fly,
      ease: 'cubic-bezier(.5,0,.9,.6)',
      c1: '#fff6b0',
      c2: '#ff5a1a',
      z: 3,
      vars: V(dirT.x, dirT.y, { sx0: 0.6, sy0: 0.6, sx1: 1.1, sy1: 1.1, o0: 1, o1: 1 }),
    });
    for (let i = 0; i < 30; i++) {
      const t = i / 30;
      add('orb', {
        x: S.x + dirT.x * t * 0.92 + R(-14, 14),
        y: S.y + dirT.y * t * 0.92 + R(-14, 14),
        w: R(12, 30),
        h: R(12, 30),
        delay: t * fly,
        dur: R(500, 850),
        c1: '#ffd24a',
        c2: '#ff3d00',
        vars: V(R(-30, 10), R(-110, -30), { sx1: 0.15, sy1: 0.15 }),
      });
    }
    ringAt(T.x, T.y, fly, '#ffb02a', 12, 5, 0.5);
    ringAt(T.x, T.y, fly + 110, '#fff2a0', 6, 4, 0.5);
    add('orb', {
      x: T.x,
      y: T.y,
      w: 460,
      h: 460,
      delay: fly,
      dur: 520,
      c1: 'rgba(255,210,90,.95)',
      blend: true,
      vars: { sx0: 0.2, sy0: 0.2, sx1: 1.1, sy1: 1.1, o0: 1, o1: 0 },
    });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * 360;
      const r = (a * Math.PI) / 180;
      add('streak', {
        x: T.x,
        y: T.y,
        w: 90,
        h: 9,
        delay: fly,
        dur: 520,
        c1: '#ffd24a',
        vars: V(Math.cos(r) * 230, Math.sin(r) * 190, { r0: `${a}deg`, r1: `${a}deg`, sx1: 0.3 }),
      });
    }
    for (let i = 0; i < 12; i++) {
      add('orb', {
        x: T.x + R(-60, 60),
        y: T.y + R(-20, 60),
        w: R(50, 100),
        h: R(50, 100),
        delay: fly + R(0, 120),
        dur: R(700, 1000),
        c1: '#ffcf4a',
        c2: '#e8380a',
        vars: V(R(-60, 60), R(-190, -80), { sx1: 0.3, sy1: 0.5 }),
      });
    }
    shake = { at: fly, ms: 320 };
    hit = fly;
  }

  if (id === 'meteoro') {
    const st = { x: T.x + 430, y: T.y - 640 };
    const fall = 720;
    const dx = T.x - st.x;
    const dy = T.y - st.y;
    const a2 = Math.atan2(dy, dx);
    const deg = (a2 * 180) / Math.PI;
    add('streak', {
      x: st.x - Math.cos(a2) * 230,
      y: st.y - Math.sin(a2) * 230,
      w: 520,
      h: 70,
      dur: fall,
      ease: 'cubic-bezier(.55,0,1,.7)',
      c1: 'rgba(255,120,30,.95)',
      blend: true,
      vars: V(dx, dy, { r0: `${deg}deg`, r1: `${deg}deg`, o0: 1, o1: 1 }),
    });
    add('orb', {
      x: st.x,
      y: st.y,
      w: 150,
      h: 150,
      dur: fall,
      ease: 'cubic-bezier(.55,0,1,.7)',
      c1: 'rgba(255,170,60,.8)',
      blend: true,
      vars: V(dx, dy, { o0: 1, o1: 1 }),
    });
    add('orb', {
      x: st.x,
      y: st.y,
      w: 96,
      h: 96,
      dur: fall,
      ease: 'cubic-bezier(.55,0,1,.7)',
      c1: '#ffe9a0',
      c2: '#ff4a0a',
      z: 3,
      vars: V(dx, dy, { o0: 1, o1: 1 }),
    });
    const im = fall;
    add('flash', {
      x: 960,
      y: 540,
      w: 1920,
      h: 1080,
      delay: im,
      dur: 600,
      c1: 'rgba(255,140,40,.7)',
      vars: { o0: 1, o1: 0 },
    });
    add('ring', {
      x: T.x,
      y: GY,
      w: 120,
      h: 120,
      delay: im,
      dur: 800,
      c1: '#ff7a1a',
      vars: { bw: '14px', sx0: 0.2, sy0: 0.09, sx1: 6.5, sy1: 2.5 },
    });
    add('ring', {
      x: T.x,
      y: GY,
      w: 120,
      h: 120,
      delay: im + 120,
      dur: 800,
      c1: '#ffd24a',
      vars: { bw: '8px', sx0: 0.2, sy0: 0.09, sx1: 5, sy1: 1.9 },
    });
    add('orb', {
      x: T.x,
      y: GY,
      w: 300,
      h: 300,
      delay: im,
      dur: 700,
      c1: '#fff3b0',
      c2: '#ff5a1a',
      vars: { sx0: 0.2, sy0: 0.2, sx1: 2.4, sy1: 1.4, o0: 1, o1: 0 },
    });
    for (let i = 0; i < 28; i++) {
      const sx = R(-380, 380);
      add('shard', {
        x: T.x + R(-30, 30),
        y: GY,
        w: R(18, 46),
        h: R(28, 60),
        delay: im + R(0, 80),
        dur: R(800, 1200),
        c1: '#ffb040',
        c2: '#6a2a10',
        vars: V(sx, R(40, 90), {
          ym: P(R(-340, -160)),
          xm: P(sx * 0.5),
          r0: '0deg',
          r1: `${R(-540, 540)}deg`,
          o0: 1,
          o1: 0,
        }),
      });
    }
    for (let i = 0; i < 10; i++) {
      add('orb', {
        x: T.x + R(-200, 200),
        y: GY - 10,
        w: R(100, 190),
        h: R(80, 140),
        delay: im + R(0, 160),
        dur: R(1000, 1400),
        c1: 'rgba(120,100,90,.7)',
        vars: V(R(-80, 80), R(-120, -50), { sx1: 1.8, sy1: 1.5, om: 0.8 }),
      });
    }
    shake = { at: im, ms: 650 };
    hit = im;
  }

  if (id === 'vento') {
    const fly = 700;
    for (let i = 0; i < 3; i++) {
      add('crescent', {
        x: S.x + 60,
        y: S.y - 10 + (i - 1) * 24,
        w: 150 - i * 20,
        h: 230 - i * 36,
        delay: i * 130,
        dur: fly,
        ease: 'cubic-bezier(.3,.1,.9,.8)',
        c1: i === 1 ? '#ffffff' : '#bff4ff',
        blend: true,
        vars: V(dirT.x - 40, dirT.y, { sx0: 0.4, sy0: 0.4, sx1: 1.15, sy1: 1.15, o0: 1, o1: 1 }),
      });
    }
    for (let i = 0; i < 28; i++) {
      const t = R(0, 1);
      add('leaf', {
        x: S.x + dirT.x * t * 0.85,
        y: S.y + dirT.y * t + R(-60, 60),
        w: R(12, 22),
        h: R(7, 12),
        delay: t * fly + R(0, 100),
        dur: R(600, 900),
        c1: i % 3 ? '#6fd36f' : '#c8f08a',
        vars: V(R(60, 200), R(-120, 100), { ym: P(R(-120, 100)), r0: '0deg', r1: `${R(360, 900)}deg`, o1: 0 }),
      });
    }
    ringAt(T.x, T.y + 30, fly, '#d6f8ff', 8, 4.5, 0.5);
    ringAt(T.x, T.y + 30, fly + 100, '#ffffff', 5, 3.2, 0.5);
    for (let i = 0; i < 14; i++) {
      const a = R(0, 360);
      const r = (a * Math.PI) / 180;
      add('streak', {
        x: T.x,
        y: T.y,
        w: 120,
        h: 6,
        delay: fly,
        dur: 500,
        c1: '#d6f8ff',
        vars: V(Math.cos(r) * 200, Math.sin(r) * 160, { r0: `${a + 90}deg`, r1: `${a + 210}deg`, sx1: 0.3 }),
      });
    }
    shake = { at: fly, ms: 220 };
    hit = fly;
  }

  if (id === 'tornado') {
    const n = 9;
    for (let i = 0; i < n; i++) {
      const w = 70 + i * 30;
      add('ring', {
        x: T.x,
        y: GY - 20 - i * 36,
        w,
        h: w * 0.3,
        delay: i * 55,
        dur: 1700,
        pop: true,
        c1: i % 2 ? 'rgba(255,255,255,.9)' : 'rgba(190,240,255,.85)',
        vars: { bw: '7px', sx0: 0.2, sy0: 0.2, sx1: 1, sy1: 1, om: 1, o1: 0, x0: P(-18), dx: P(18) },
      });
    }
    for (let i = 0; i < 22; i++) {
      const lvl = R(0, 8);
      const w = 70 + lvl * 30;
      add('leaf', {
        x: T.x - w / 2,
        y: GY - 20 - lvl * 36,
        w: R(12, 20),
        h: R(7, 11),
        delay: R(100, 700),
        dur: R(900, 1300),
        c1: i % 2 ? '#6fd36f' : '#c8f08a',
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
    hit = 250;
    shake = { at: 250, ms: 260 };
  }

  if (id === 'terra') {
    const xs = [-150, -75, 0, 75, 150];
    xs.forEach((dx, i) => {
      const h = 210 - Math.abs(dx) * 0.35;
      add('bar', {
        x: T.x - 120 + dx * 0.5,
        y: GY - h / 2 + 8,
        w: 62,
        h,
        delay: i * 70,
        dur: 1700,
        pop: true,
        c1: '#d1a874',
        c2: '#6f4f30',
        vars: { sx0: 0.8, sy0: 0, sx1: 1, sy1: 1, om: 1, o1: 0, r0: `${R(-6, 6)}deg`, r1: `${R(-6, 6)}deg` },
      });
      add('orb', {
        x: T.x - 120 + dx * 0.5,
        y: GY,
        w: 150,
        h: 100,
        delay: i * 70,
        dur: 800,
        c1: 'rgba(150,120,90,.75)',
        vars: V(R(-50, 50), -50, { sx0: 0.3, sy0: 0.3, sx1: 1.5, sy1: 1.1, om: 0.9 }),
      });
    });
    for (let i = 0; i < 20; i++) {
      add('shard', {
        x: T.x - 120 + R(-110, 110),
        y: GY,
        w: R(12, 26),
        h: R(14, 30),
        delay: R(0, 300),
        dur: R(700, 1000),
        c1: '#c9a06a',
        c2: '#5a3a20',
        vars: V(R(-120, 120), R(20, 60), { ym: P(R(-200, -90)), r1: `${R(-540, 540)}deg`, o1: 0 }),
      });
    }
    ringAt(T.x - 120, GY, 0, '#e8c48a', 10, 5, 0.3);
    add('ring', {
      x: T.x - 120,
      y: GY - 90,
      w: 360,
      h: 300,
      dur: 1700,
      delay: 380,
      pop: true,
      c1: 'rgba(255,230,150,.9)',
      vars: { bw: '6px', sx0: 0.6, sy0: 0.6, sx1: 1, sy1: 1, om: 0.9, o1: 0 },
    });
    shake = { at: 100, ms: 420 };
    hit = 450;
  }

  if (id === 'madeira') {
    for (let i = 0; i < 7; i++) {
      const dx = (i - 3) * 52;
      const h = R(190, 280);
      add('bar', {
        x: T.x - 110 + dx,
        y: GY - h / 2 + 6,
        w: 20,
        h,
        delay: i * 70,
        dur: 1800,
        pop: true,
        c1: '#46c46f',
        c2: '#1d6a34',
        vars: { sx0: 1, sy0: 0, sx1: 1, sy1: 1, om: 1, o1: 0, r0: `${R(-16, 16)}deg`, r1: `${R(-16, 16)}deg` },
      });
      for (let j = 0; j < 3; j++) {
        add('leaf', {
          x: T.x - 110 + dx + (j % 2 ? 22 : -22),
          y: GY - h * (0.3 + j * 0.25),
          w: 30,
          h: 16,
          delay: i * 70 + 250 + j * 90,
          dur: 1500,
          pop: true,
          c1: '#7be08a',
          vars: { sx0: 0, sy0: 0, sx1: 1, sy1: 1, om: 1, o1: 0, r0: `${j % 2 ? 30 : -30}deg`, r1: `${j % 2 ? 30 : -30}deg` },
        });
      }
    }
    add('orb', {
      x: T.x - 110,
      y: GY - 80,
      w: 420,
      h: 260,
      dur: 1800,
      pop: true,
      c1: 'rgba(120,255,160,.5)',
      blend: true,
      vars: { sx0: 0.2, sy0: 0.2, sx1: 1, sy1: 1, om: 1, o1: 0 },
    });
    for (let i = 0; i < 26; i++) {
      add('leaf', {
        x: T.x - 110 + R(-180, 180),
        y: GY - R(150, 330),
        w: R(12, 22),
        h: R(8, 13),
        delay: R(300, 1000),
        dur: R(900, 1400),
        c1: i % 2 ? '#6fd36f' : '#b8f08a',
        vars: V(R(-60, 60), R(120, 220), { xm: P(R(-50, 50)), ym: P(R(40, 100)), r1: `${R(360, 900)}deg`, o1: 0 }),
      });
    }
    ringAt(T.x - 110, GY, 0, '#7be08a', 8, 5, 0.3);
    hit = 350;
  }

  if (id === 'raio') {
    const n1 = { x: T.x - 260, y: T.y - 190 };
    const n2 = { x: T.x + 150, y: T.y - 250 };
    [0, 260, 520].forEach((d) =>
      add('flash', { x: 960, y: 540, w: 1920, h: 1080, delay: d, dur: 260, c1: 'rgba(190,215,255,.55)', vars: { o0: 1, om: 1, o1: 0 } })
    );
    for (let i = 0; i < 3; i++) bolt(S, T, i * 130, '#9cc8ff', 8);
    bolt(T, n1, 220, '#9cc8ff', 7, 6);
    bolt(n1, n2, 300, '#9cc8ff', 7, 7);
    bolt(n2, { x: T.x + 330, y: T.y + 10 }, 380, '#9cc8ff', 6, 6);
    [S, T, n1, n2].forEach((p, i) => {
      add('orb', {
        x: p.x,
        y: p.y,
        w: 150,
        h: 150,
        delay: i * 90,
        dur: 600,
        c1: '#ffffff',
        c2: '#6a9aff',
        blend: true,
        vars: { sx0: 0.3, sy0: 0.3, sx1: 1.3, sy1: 1.3, o0: 1, o1: 0 },
      });
      ringAt(p.x, p.y, i * 90 + 40, '#bfe0ff', 5, 2.6);
      burst(p.x, p.y, 8, '#ffffff', '#7aaaff', 120, 12, i * 90 + 20);
    });
    for (let i = 0; i < 16; i++) {
      const a = R(0, 360);
      const r = (a * Math.PI) / 180;
      add('streak', {
        x: T.x,
        y: T.y,
        w: 70,
        h: 5,
        delay: 100,
        dur: 420,
        c1: '#fff',
        vars: V(Math.cos(r) * 190, Math.sin(r) * 150, { r0: `${a}deg`, r1: `${a}deg`, sx1: 0.3 }),
      });
    }
    shake = { at: 120, ms: 380 };
    hit = 130;
  }

  if (id === 'gelo') {
    for (let i = 0; i < 15; i++) {
      const a = (i / 15) * Math.PI * 2;
      const rx = 170;
      const ry = 70;
      const h = R(90, 200);
      const x = T.x + Math.cos(a) * rx;
      const y = GY + Math.sin(a) * ry;
      add('shard', {
        x,
        y: y - h / 2 + 6,
        w: R(34, 60),
        h,
        delay: i * 35,
        dur: 1700,
        pop: true,
        c1: '#effcff',
        c2: '#59b9ec',
        z: Math.round(y),
        vars: { sx0: 0.6, sy0: 0, sx1: 1, sy1: 1, om: 1, o1: 0, r0: `${Math.cos(a) * 14}deg`, r1: `${Math.cos(a) * 14}deg` },
      });
    }
    for (let i = 0; i < 5; i++) {
      add('shard', {
        x: T.x + R(-40, 40),
        y: GY - 100 + i * 4,
        w: R(44, 70),
        h: R(180, 270),
        delay: 300 + i * 40,
        dur: 1500,
        pop: true,
        c1: '#ffffff',
        c2: '#7fd0f4',
        z: 900,
        vars: { sx0: 0.6, sy0: 0, sx1: 1, sy1: 1, om: 1, o1: 0, r0: `${R(-14, 14)}deg`, r1: `${R(-14, 14)}deg` },
      });
    }
    ringAt(T.x, GY, 0, '#cfeeff', 10, 6, 0.35);
    ringAt(T.x, GY, 120, '#ffffff', 6, 4.5, 0.35);
    add('flash', { x: 960, y: 540, w: 1920, h: 1080, dur: 700, c1: 'rgba(150,215,255,.45)', vars: { o0: 1, o1: 0 } });
    for (let i = 0; i < 36; i++) {
      add('orb', {
        x: T.x + R(-240, 240),
        y: GY - R(260, 340),
        w: R(8, 16),
        h: R(8, 16),
        delay: R(100, 900),
        dur: R(900, 1400),
        c1: '#ffffff',
        c2: 'rgba(200,240,255,0)',
        vars: V(R(-50, 50), R(220, 330), { xm: P(R(-40, 40)), ym: P(R(60, 140)), o1: 0 }),
      });
    }
    shake = { at: 80, ms: 300 };
    hit = 150;
  }

  if (id === 'agua') {
    const fly = 700;
    add('crescent', {
      x: S.x + 40,
      y: S.y,
      w: 230,
      h: 260,
      dur: fly,
      ease: 'cubic-bezier(.3,.1,.8,.8)',
      c1: '#7fd0ff',
      blend: false,
      vars: V(dirT.x, dirT.y, { sx0: 0.3, sy0: 0.3, sx1: 1.2, sy1: 1.2, o0: 1, o1: 1 }),
    });
    add('orb', {
      x: S.x + 40,
      y: S.y,
      w: 200,
      h: 220,
      dur: fly,
      ease: 'cubic-bezier(.3,.1,.8,.8)',
      c1: 'rgba(80,170,240,.6)',
      blend: true,
      vars: V(dirT.x, dirT.y, { sx0: 0.3, sy0: 0.3, sx1: 1.2, sy1: 1.2, o0: 1, o1: 1 }),
    });
    for (let i = 0; i < 20; i++) {
      const t = R(0, 1);
      add('orb', {
        x: S.x + dirT.x * t,
        y: S.y + dirT.y * t + R(-50, 50),
        w: R(8, 18),
        h: R(8, 18),
        delay: t * fly,
        dur: R(500, 800),
        c1: '#d6f4ff',
        c2: '#4aa8e8',
        vars: V(R(-30, 30), R(30, 110), { sx1: 0.3, sy1: 0.3 }),
      });
    }
    [0, 110, 220].forEach((d, i) =>
      ringAt(T.x, GY - 10, fly + d, i % 2 ? '#d6f4ff' : '#59b6f0', 14 - i * 3, 5.5 - i * 0.6, 0.4)
    );
    add('orb', {
      x: T.x,
      y: T.y,
      w: 360,
      h: 360,
      delay: fly,
      dur: 900,
      c1: 'rgba(100,190,250,.7)',
      blend: true,
      vars: { sx0: 0.2, sy0: 0.2, sx1: 1.2, sy1: 1.2, o0: 1, o1: 0 },
    });
    for (let i = 0; i < 34; i++) {
      const a = R(-Math.PI, 0);
      const sp = R(120, 300);
      add('orb', {
        x: T.x,
        y: GY - 20,
        w: R(10, 22),
        h: R(12, 26),
        delay: fly + R(0, 100),
        dur: R(800, 1200),
        c1: '#e8fbff',
        c2: '#3a98e0',
        vars: V(Math.cos(a) * sp, R(30, 80), {
          ym: P(Math.sin(a) * sp * 1.1),
          xm: P(Math.cos(a) * sp * 0.5),
          o1: 0,
        }),
      });
    }
    for (let i = 0; i < 4; i++) {
      add('crescent', {
        x: T.x,
        y: T.y + 20,
        w: 90 + i * 40,
        h: 120 + i * 50,
        delay: fly + 40 + i * 80,
        dur: 900,
        c1: '#9fdcff',
        vars: { sx0: 0.3, sy0: 0.3, sx1: 1.5, sy1: 1.5, r0: `${i * 80}deg`, r1: `${i * 80 + 400}deg`, o0: 1, o1: 0 },
      });
    }
    shake = { at: fly, ms: 260 };
    hit = fly;
  }

  if (id === 'guardiao') {
    add('rays', {
      x: T.x,
      y: T.y - 20,
      w: 560,
      h: 560,
      dur: 1500,
      pop: true,
      c1: 'rgba(255,225,120,.9)',
      blend: true,
      vars: { sx0: 0.2, sy0: 0.2, sx1: 1, sy1: 1, om: 1, o1: 0, r0: '0deg', r1: '70deg' },
    });
    add('orb', {
      x: T.x,
      y: T.y - 20,
      w: 360,
      h: 360,
      dur: 1500,
      pop: true,
      c1: 'rgba(255,215,90,.55)',
      c2: 'transparent',
      blend: true,
      vars: { sx0: 0.2, sy0: 0.2, sx1: 1, sy1: 1, om: 1, o1: 0 },
    });
    [0, 140, 280].forEach((d, i) =>
      ringAt(T.x, T.y - 20, d, i % 2 ? '#fff3c0' : '#ffc93c', 12 - i * 3, 4.6 - i * 0.5)
    );
    add('fist', {
      x: T.x - 20,
      y: T.y - 20,
      w: 120,
      h: 120,
      dur: 1100,
      pop: true,
      z: 4,
      vars: { sx0: 0.3, sy0: 0.3, sx1: 1.4, sy1: 1.4, om: 1, o1: 0, dx: P(-60), x0: P(40) },
    });
    add('orb', {
      x: T.x - 20,
      y: T.y - 20,
      w: 50,
      h: 50,
      delay: 260,
      dur: 700,
      c1: '#fff',
      c2: '#bbb',
      z: 5,
      vars: V(-420, -230, { o0: 1, o1: 1, sx1: 0.6, sy1: 0.6, ym: P(-260), xm: P(-200) }),
    });
    burst(T.x - 70, T.y - 20, 22, '#fff3c0', '#ffb02a', 220, 16, 240);
    add('flash', {
      x: 960,
      y: 540,
      w: 1920,
      h: 1080,
      delay: 240,
      dur: 420,
      c1: 'rgba(255,225,130,.55)',
      vars: { o0: 1, o1: 0 },
    });
    shake = { at: 240, ms: 340 };
    hit = -1;
  }

  if (id === 'gol') {
    banner = true;
    ['#ffd24a', '#ff5a4f', '#5db3ff', '#5be0a0', '#ffffff', '#c2a2ff'].forEach((c) => {
      for (let i = 0; i < 14; i++) {
        add('conf', {
          x: R(180, 1740),
          y: R(-60, 80),
          w: R(8, 14),
          h: R(14, 24),
          delay: R(0, 700),
          dur: R(1400, 2200),
          c1: c,
          ease: 'ease-in',
          vars: V(R(-80, 80), R(860, 1080), {
            xm: P(R(-120, 120)),
            ym: P(R(320, 480)),
            r1: `${R(360, 1080)}deg`,
            o0: 1,
            o1: 1,
          }),
        });
      }
    });
    [
      [560, 320],
      [1360, 280],
      [960, 420],
    ].forEach((p, i) => {
      const col = ['#ffd24a', '#5db3ff', '#ff5a4f'][i]!;
      ringAt(p[0]!, p[1]!, 200 + i * 220, col, 8, 6);
      burst(p[0]!, p[1]!, 18, '#fff', col, 260, 14, 200 + i * 220);
    });
    add('flash', { x: 960, y: 540, w: 1920, h: 1080, dur: 500, c1: 'rgba(255,240,170,.6)', vars: { o0: 1, o1: 0 } });
    shake = { at: 0, ms: 500 };
    maxT = 2600;
  }

  if (id === 'impacto') {
    ringAt(T.x, T.y, 0, '#fff', 10, 4);
    ringAt(T.x, T.y, 90, '#ffd24a', 6, 3);
    add('orb', {
      x: T.x,
      y: T.y,
      w: 260,
      h: 260,
      dur: 360,
      c1: '#fff',
      c2: '#ffd24a',
      vars: { sx0: 0.2, sy0: 0.2, sx1: 1.1, sy1: 1.1, o0: 1, o1: 0 },
    });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 360;
      const r = (a * Math.PI) / 180;
      add('streak', {
        x: T.x,
        y: T.y,
        w: 80,
        h: 8,
        dur: 380,
        c1: '#fff',
        vars: V(Math.cos(r) * 170, Math.sin(r) * 140, { r0: `${a}deg`, r1: `${a}deg`, sx1: 0.3 }),
      });
    }
    shake = { at: 0, ms: 240 };
    hit = 0;
  }

  els.forEach((e) => {
    e.delay *= k;
    e.dur *= k;
  });
  bolts.forEach((b) => {
    b.delay *= k;
  });
  if (shake) {
    shake.at *= k;
    shake.ms *= k;
  }
  if (hit >= 0) hit *= k;
  return { els, bolts, dur: maxT * k, shake, hit, banner };
}

// Mapeia qualquer Hissatsu do catálogo oficial para seu preset VFX exato
export function mapHissatsuToVfx(hissatsuId?: string): VfxPresetId {
  if (!hissatsuId) return 'impacto';
  switch (hissatsuId) {
    case 'chute_meteoro':
    case 'trovao_vulcanico':
      return 'meteoro';
    case 'furacao_carmesim':
    case 'chute_faisca':
    case 'arrancada_flamejante':
    case 'pressao_ardente':
      return 'fogo';
    case 'passe_relampago':
    case 'bicicleta_relampago':
      return 'raio';
    case 'lancamento_torrente':
    case 'mare_gemea':
    case 'vortice_mares':
      return 'agua';
    case 'lanca_gelo':
    case 'nevasca_eterna':
    case 'geleira_absoluta':
      return 'gelo';
    case 'passo_fantasma':
    case 'chute_rajada':
    case 'vento_cortante':
      return 'vento';
    case 'muralha_basalto':
    case 'investida_trator':
    case 'impacto_sismico':
      return 'terra';
    case 'canhao_raizes':
    case 'danca_folhas':
    case 'raio_cortante':
    case 'escudo_vitorias_regias':
      return 'madeira';
    case 'punho_guardiao':
    case 'mao_sismica':
    case 'mao_vulcanica':
    case 'explosao_defensiva':
      return 'guardiao';
    default: {
      const def = HISSATSU_LIBRARY[hissatsuId];
      if (!def) return 'impacto';
      if (def.category === 'GK') return 'guardiao';
      if (def.element === 'fire') return 'fogo';
      if (def.element === 'wind') return 'vento';
      if (def.element === 'wood') return 'madeira';
      return 'terra';
    }
  }
}

export function mapMatchEventToVfx(
  ev: MatchEvent,
  match: MatchState
): {
  id?: VfxPresetId;
  skillSpec?: SkillEffectSpec;
  S: VfxPoint;
  T: VfxPoint;
  sourceUnitId?: string;
  targetUnitId?: string;
} | null {
  const p = ev.payload;
  const ptOfUnit = (uid?: unknown): VfxPoint | null => {
    if (typeof uid !== 'string') return null;
    const u = match.units.find((item) => item.id === uid);
    if (!u?.coord) return null;
    const gp = gridCenter(u.coord.x, u.coord.y);
    return { x: gp.x, y: gp.y - 28 };
  };
  const ptOfCoord = (c?: unknown): VfxPoint | null => {
    if (!c || typeof c !== 'object') return null;
    const gc = c as GridCoord;
    if (typeof gc.x !== 'number' || typeof gc.y !== 'number') return null;
    const gp = gridCenter(gc.x, gc.y);
    return { x: gp.x, y: gp.y - 28 };
  };

  const center: VfxPoint = { x: 960, y: 420 };

  if (ev.kind === 'GOAL_SCORED') {
    const shooter = typeof p.shooterId === 'string' ? match.units.find((u) => u.id === p.shooterId) : undefined;
    const goalCoord = shooter ? getGoalCenter(getOppositeSide(shooter.side)) : getGoalCenter('away');
    const S = ptOfUnit(p.shooterId) ?? ptOfCoord(p.from) ?? center;
    const T = ptOfCoord(goalCoord) ?? center;
    return {
      id: 'gol',
      S,
      T,
      sourceUnitId: typeof p.shooterId === 'string' ? p.shooterId : undefined,
    };
  }
  if (ev.kind === 'CRITICAL_TRIGGERED') {
    const uPt = ptOfUnit(p.unitId) ?? center;
    return { id: 'raio', S: { x: uPt.x - 160, y: uPt.y - 180 }, T: uPt };
  }
  if (ev.kind === 'MIRACLE_SAVE') {
    const gkPt = ptOfUnit(p.gkId) ?? center;
    const shooterPt = ptOfUnit(p.shooterId) ?? ptOfCoord(p.from) ?? center;
    return {
      id: 'guardiao',
      S: shooterPt,
      T: gkPt,
      sourceUnitId: typeof p.shooterId === 'string' ? p.shooterId : undefined,
      targetUnitId: typeof p.gkId === 'string' ? p.gkId : undefined,
    };
  }
  if (ev.kind === 'TEAM_TACTIC_ACTIVATED') {
    const tid = typeof p.tacticId === 'string' ? p.tacticId : '';
    const vfxId: VfxPresetId =
      tid === 'espiral_mare'
        ? 'agua'
        : tid === 'armadilha_polar'
          ? 'gelo'
          : tid === 'tempestade_pressao'
            ? 'raio'
            : 'tornado';
    return { id: vfxId, S: ptOfUnit(p.captainId) ?? center, T: center };
  }
  if (ev.kind === 'TIDE_EVENT') {
    return { id: 'agua', S: { x: 320, y: 600 }, T: { x: 1580, y: 600 } };
  }
  if (ev.kind === 'HISSATSU_CUTIN' || ev.kind === 'HISSATSU_CLASH' || ev.kind === 'CHAIN_SHOT_LINKED') {
    const hid =
      typeof p.hissatsuId === 'string'
        ? p.hissatsuId
        : typeof p.shotHissatsuId === 'string'
          ? p.shotHissatsuId
          : typeof p.hissatsu2Id === 'string'
            ? p.hissatsu2Id
            : undefined;
    const shooterId = p.shooterId ?? p.unitId ?? p.attackerId ?? p.shooter2Id;
    const targetId = p.gkId ?? p.defenderId;
    const actor = typeof shooterId === 'string' ? match.units.find((u) => u.id === shooterId) : undefined;
    const S = ptOfUnit(shooterId) ?? center;
    const goalCoord = actor ? getGoalCenter(getOppositeSide(actor.side)) : getGoalCenter('away');
    const T = ptOfUnit(targetId) ?? ptOfCoord(goalCoord) ?? center;
    const skillSpec = mapHissatsuToSkillSpec(hid);
    return {
      id: mapHissatsuToVfx(hid),
      skillSpec: skillSpec ?? undefined,
      S,
      T,
      sourceUnitId: typeof shooterId === 'string' ? shooterId : undefined,
      targetUnitId: typeof targetId === 'string' ? targetId : undefined,
    };
  }
  if (ev.kind === 'DUEL_RESOLVED' || ev.kind === 'PATH_COLLISION') {
    const S = ptOfUnit(p.winnerId ?? p.unitAId) ?? center;
    const T = ptOfUnit(p.loserId ?? p.unitBId) ?? center;
    return {
      id: 'impacto',
      S,
      T,
      targetUnitId: typeof p.loserId === 'string' ? p.loserId : undefined,
    };
  }
  return null;
}
