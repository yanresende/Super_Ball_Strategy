// Câmera inclinada 3D oficial da Opção C (constantes e fórmulas de referencia_opcao_c.html)
export const STAGE_W = 1920;
export const STAGE_H = 1080;
export const PW = 1400;
export const PH = 814;
export const TWp = 70; // 1400 / 20
export const THp = 74; // 814 / 11
export const PP = 2000;
export const AN = (37 * Math.PI) / 180;
export const OX = 960;
export const OY = 445;

export interface ProjectedPoint {
  x: number;
  y: number;
  s: number;
}

export function proj(px: number, py: number): ProjectedPoint {
  const x = px - PW / 2;
  const y = py - PH / 2;
  const s = PP / (PP - y * Math.sin(AN));
  return {
    x: OX + x * s,
    y: OY + y * Math.cos(AN) * s,
    s,
  };
}

export function gridCenter(gx: number, gy: number): ProjectedPoint {
  return proj((gx + 0.5) * TWp, (gy + 0.5) * THp);
}

export function P3(px: number, py: number, z: number): string {
  const x = px - PW / 2;
  const y = py - PH / 2;
  const y1 = y * Math.cos(AN) - z * Math.sin(AN);
  const z1 = y * Math.sin(AN) + z * Math.cos(AN);
  const s = PP / (PP - z1);
  return `${(OX + x * s).toFixed(1)} ${(OY + y1 * s).toFixed(1)}`;
}

export interface IslandGeometry {
  sand: string;
  grass: string;
  cliff: string;
  fx: string;
  fy: string;
  fall: string;
}

export function buildIslandGeometry(): IslandGeometry {
  const P2 = (a: number, b: number) => {
    const q = proj(a, b);
    return `${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
  };
  const poly = (m: number) =>
    `M${P2(-m, -m)} L${P2(PW + m, -m)} L${P2(PW + m, PH + m)} L${P2(-m, PH + m)} Z`;

  const fl = proj(-84, PH + 60);
  const fr = proj(PW + 84, PH + 60);
  let cl = `M${fl.x.toFixed(1)} ${fl.y.toFixed(1)}`;
  const N = 24;
  const DEP = 52;
  for (let i = 0; i <= N; i++) {
    const q = i / N;
    cl += ` L${(fl.x + (fr.x - fl.x) * q).toFixed(1)} ${(fl.y + (fr.y - fl.y) * q + 8).toFixed(1)}`;
  }
  for (let i = N; i >= 0; i--) {
    const q = i / N;
    const wave = Math.round(Math.sin(i * 2.3) * 6 + Math.cos(i * 1.1) * 5);
    cl += ` L${(fl.x + (fr.x - fl.x) * q).toFixed(1)} ${(fl.y + (fr.y - fl.y) * q + DEP + wave).toFixed(1)}`;
  }
  cl += ' Z';

  const fx = fl.x + (fr.x - fl.x) * 0.42;
  const fyT = fl.y + 8;
  const fyB = fl.y + DEP + 40;
  const fall = `M${(fx - 36).toFixed(1)} ${fyT.toFixed(1)} L${(fx + 36).toFixed(1)} ${fyT.toFixed(1)} L${(fx + 46).toFixed(1)} ${fyB.toFixed(1)} L${(fx - 46).toFixed(1)} ${fyB.toFixed(1)} Z`;

  return {
    sand: poly(116),
    grass: poly(84),
    cliff: cl,
    fx: fx.toFixed(1),
    fy: fyB.toFixed(1),
    fall,
  };
}

export interface Goal3DGeometry {
  floor: string;
  back: string;
  north: string;
  top: string;
  south: string;
  thin: string;
  thick: string;
}

function mkGoal(X: number, dir: -1 | 1): Goal3DGeometry {
  const D = 78;
  const GH = 106;
  const y0 = PH / 2 - THp * 1.5;
  const y1 = PH / 2 + THp * 1.5;
  const XB = X + dir * D;
  const A0 = P3(X, y0, 0);
  const A1 = P3(X, y0, GH);
  const B0 = P3(X, y1, 0);
  const B1 = P3(X, y1, GH);
  const C0 = P3(XB, y0, 0);
  const C1 = P3(XB, y0, GH);
  const D0 = P3(XB, y1, 0);
  const D1 = P3(XB, y1, GH);
  const q = (...pts: string[]) => `M${pts.join(' L')} Z`;
  return {
    floor: q(A0, B0, D0, C0),
    back: q(C0, C1, D1, D0),
    north: q(A0, A1, C1, C0),
    top: q(C1, A1, B1, D1),
    south: q(D0, D1, B1, B0),
    thin: `M${C0} L${C1} M${D0} L${D1} M${C1} L${D1} M${A1} L${C1} M${B1} L${D1} M${C0} L${D0} M${D0} L${B0} M${A0} L${C0}`,
    thick: `M${A0} L${A1} L${B1} L${B0}`,
  };
}

export function buildGoals3D(): { l: Goal3DGeometry; r: Goal3DGeometry } {
  return {
    l: mkGoal(0, -1),
    r: mkGoal(PW, 1),
  };
}
