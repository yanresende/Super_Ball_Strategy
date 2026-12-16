import { useEffect, useRef } from 'react';
import { Application, Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import { STAGE_H, STAGE_W } from '../match/camera3d';
import { buildEffect, type VfxBolt, type VfxLayer, type VfxPoint, type VfxPresetId } from './vfxPresets';
import { buildSkill, type SkillEffectSpec } from './vfxSkills';

export interface ActiveVfxTrigger {
  nonce: number;
  id?: VfxPresetId;
  skillSpec?: SkillEffectSpec;
  S: VfxPoint;
  T: VfxPoint;
  slow?: boolean;
  sourceUnitId?: string;
  targetUnitId?: string;
  sourceSpriteUrl?: string;
  targetSpriteUrl?: string;
}

const spriteTexCache = new Map<string, Texture>();

function getChibiTexture(url: string): Texture {
  const existing = spriteTexCache.get(url);
  if (existing) return existing;
  const img = new Image();
  img.src = url;
  const tex = Texture.from(img);
  tex.source.scaleMode = 'nearest';
  spriteTexCache.set(url, tex);
  return tex;
}

interface VfxStageOverlayProps {
  trigger: ActiveVfxTrigger | null;
  onShake?: (ms: number) => void;
  onHit?: (targetUnitId?: string) => void;
}

function parseNum(v: string | number | undefined, fallback = 0): number {
  if (typeof v === 'number') return v;
  if (typeof v === 'string') {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback;
}

function parseColor(str: string): { hex: number; alpha: number } {
  const s = (str || '#ffffff').trim();
  if (s === 'transparent') return { hex: 0xffffff, alpha: 0 };
  if (s.startsWith('#')) {
    let h = s.slice(1);
    if (h.length === 3) h = h[0]! + h[0]! + h[1]! + h[1]! + h[2]! + h[2]!;
    return { hex: parseInt(h, 16) || 0xffffff, alpha: 1 };
  }
  const m = s.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (m) {
    const r = Math.min(255, Math.round(Number(m[1])));
    const g = Math.min(255, Math.round(Number(m[2])));
    const b = Math.min(255, Math.round(Number(m[3])));
    const a = m[4] !== undefined ? Number(m[4]) : 1;
    return { hex: (r << 16) | (g << 8) | b, alpha: a };
  }
  return { hex: 0xffffff, alpha: 1 };
}

function drawLayerShape(g: Graphics, el: VfxLayer) {
  const c1 = parseColor(el.c1);
  const c2 = parseColor(el.c2);
  const hw = el.w / 2;
  const hh = el.h / 2;

  switch (el.kind) {
    case 'orb': {
      if (c2.alpha > 0) {
        g.ellipse(0, 0, hw, hh).fill({ color: c2.hex, alpha: c2.alpha * 0.9 });
        g.ellipse(0, 0, hw * 0.62, hh * 0.62).fill({ color: c1.hex, alpha: c1.alpha });
      } else {
        g.ellipse(0, 0, hw, hh).fill({ color: c1.hex, alpha: c1.alpha * 0.65 });
        g.ellipse(0, 0, hw * 0.55, hh * 0.55).fill({ color: c1.hex, alpha: c1.alpha });
      }
      break;
    }
    case 'ring': {
      const bw = parseNum(el.vars.bw, 8);
      g.ellipse(0, 0, hw, hh).stroke({ width: bw, color: c1.hex, alpha: c1.alpha });
      break;
    }
    case 'shard': {
      g.poly([0, -hh, hw, hh * 0.4, 0, hh, -hw, hh * 0.4]).fill({
        color: c2.alpha > 0 ? c2.hex : c1.hex,
        alpha: 0.95,
      });
      g.poly([0, -hh, hw * 0.45, hh * 0.25, 0, hh * 0.7, -hw * 0.45, hh * 0.25]).fill({
        color: c1.hex,
        alpha: c1.alpha,
      });
      break;
    }
    case 'streak': {
      g.roundRect(-hw, -hh, el.w, el.h, hh).fill({ color: c1.hex, alpha: c1.alpha });
      g.roundRect(-hw * 0.7, -hh * 0.4, el.w * 0.7, el.h * 0.4, hh * 0.4).fill({
        color: 0xffffff,
        alpha: c1.alpha * 0.75,
      });
      break;
    }
    case 'bar': {
      g.roundRect(-hw, -hh, el.w, el.h, 6).fill({
        color: c2.alpha > 0 ? c2.hex : c1.hex,
        alpha: 0.95,
      });
      g.roundRect(-hw + 4, -hh + 4, Math.max(4, el.w - 10), Math.max(4, el.h - 8), 4).fill({
        color: c1.hex,
        alpha: c1.alpha,
      });
      break;
    }
    case 'crescent': {
      g.arc(0, 0, hw, -Math.PI * 0.42, Math.PI * 0.42).stroke({
        width: Math.max(10, el.w * 0.16),
        color: c1.hex,
        alpha: c1.alpha,
      });
      g.arc(0, 0, hw * 0.88, -Math.PI * 0.35, Math.PI * 0.35).stroke({
        width: Math.max(4, el.w * 0.06),
        color: 0xffffff,
        alpha: c1.alpha * 0.85,
      });
      break;
    }
    case 'leaf': {
      g.poly([-hw, 0, 0, -hh, hw, 0, 0, hh]).fill({ color: c1.hex, alpha: c1.alpha });
      break;
    }
    case 'flash': {
      g.rect(-hw, -hh, el.w, el.h).fill({ color: c1.hex, alpha: c1.alpha });
      break;
    }
    case 'rays': {
      const spokes = 12;
      for (let i = 0; i < spokes; i++) {
        const a0 = (i / spokes) * Math.PI * 2;
        const a1 = a0 + 0.18;
        g.poly([0, 0, Math.cos(a0) * hw, Math.sin(a0) * hh, Math.cos(a1) * hw, Math.sin(a1) * hh]).fill({
          color: c1.hex,
          alpha: c1.alpha * 0.75,
        });
      }
      break;
    }
    case 'fist': {
      // Punho dourado gigante estilo Punho do Guardião / God Hand!
      g.roundRect(-hw * 0.75, -hh * 0.65, el.w * 0.75, el.h * 0.65, 16)
        .fill({ color: 0xffd24a, alpha: 0.95 })
        .stroke({ width: 5, color: 0xfff3c0 });
      g.roundRect(-hw * 0.45, hh * 0.0, el.w * 0.45, el.h * 0.36, 10)
        .fill({ color: 0xf59e0b, alpha: 0.95 })
        .stroke({ width: 4, color: 0xfff3c0 });
      break;
    }
    case 'conf': {
      g.rect(-hw, -hh, el.w, el.h).fill({ color: c1.hex, alpha: c1.alpha });
      break;
    }
    case 'hex': {
      const pts: number[] = [];
      const inner: number[] = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
        pts.push(Math.cos(a) * hw, Math.sin(a) * hh);
        inner.push(Math.cos(a) * hw * 0.72, Math.sin(a) * hh * 0.72);
      }
      g.poly(pts)
        .fill({ color: c1.hex, alpha: c1.alpha * 0.28 })
        .stroke({ width: 5, color: c1.hex, alpha: Math.min(1, c1.alpha * 0.95) });
      g.poly(inner).stroke({ width: 2.5, color: c2.alpha > 0 ? c2.hex : 0xffffff, alpha: 0.85 });
      break;
    }
    case 'hand': {
      // Mão/Punho guardião estilo Mão Fantasma / Mão Demoníaca / Punho da Justiça
      const strokeCol = c2.alpha > 0 ? c2.hex : 0xfff3c0;
      // Palma
      g.roundRect(-hw * 0.56, -hh * 0.12, el.w * 0.56, el.h * 0.54, 18)
        .fill({ color: c1.hex, alpha: Math.max(0.88, c1.alpha) })
        .stroke({ width: 5, color: strokeCol });
      // 4 dedos superiores
      const fW = el.w * 0.12;
      const fH = el.h * 0.42;
      [-0.36, -0.12, 0.12, 0.36].forEach((off, idx) => {
        const hScale = idx === 1 || idx === 2 ? 1.08 : 0.92;
        g.roundRect(off * hw - fW / 2, -hh * 0.62 * hScale, fW, fH * hScale, 7)
          .fill({ color: c1.hex, alpha: Math.max(0.88, c1.alpha) })
          .stroke({ width: 4, color: strokeCol });
      });
      // Polegar lateral
      g.roundRect(hw * 0.36, -hh * 0.04, el.w * 0.24, el.h * 0.18, 8)
        .fill({ color: c1.hex, alpha: Math.max(0.88, c1.alpha) })
        .stroke({ width: 4, color: strokeCol });
      // Núcleo brilhante na palma
      g.circle(0, hh * 0.14, Math.min(hw, hh) * 0.22).fill({ color: 0xffffff, alpha: 0.65 });
      break;
    }
    case 'ghost': {
      // Fallback caso não haja spriteUrl disponível
      g.roundRect(-hw * 0.6, -hh * 0.7, el.w * 0.6, el.h * 0.7, 14).fill({
        color: c1.hex,
        alpha: 0.7,
      });
      break;
    }
  }
}

interface RunningLayer {
  gfx: Container;
  isSprite?: boolean;
  el: VfxLayer;
  x0: number;
  xm: number;
  dx: number;
  y0: number;
  ym: number;
  dy: number;
  sx0: number;
  sx1: number;
  sy0: number;
  sy1: number;
  r0: number;
  r1: number;
  o0: number;
  om: number;
  o1: number;
}

interface RunningBolt {
  gfx: Graphics;
  bolt: VfxBolt;
}

interface RunningEffect {
  elapsed: number;
  dur: number;
  layers: RunningLayer[];
  bolts: RunningBolt[];
  shake: { at: number; ms: number; fired: boolean } | null;
  hit: { at: number; fired: boolean; targetUnitId?: string } | null;
}

export function VfxStageOverlay({ trigger, onShake, onHit }: VfxStageOverlayProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const effectsRef = useRef<RunningEffect[]>([]);
  const appRef = useRef<Application | null>(null);
  const callbacksRef = useRef({ onShake, onHit });
  callbacksRef.current = { onShake, onHit };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let app: Application | null = null;

    (async () => {
      const instance = new Application();
      await instance.init({
        width: STAGE_W,
        height: STAGE_H,
        backgroundAlpha: 0,
        antialias: true,
        resolution: 1,
      });
      if (cancelled) {
        instance.destroy(true, { children: true });
        return;
      }
      app = instance;
      appRef.current = instance;
      instance.stage.sortableChildren = true;
      instance.canvas.style.width = `${STAGE_W}px`;
      instance.canvas.style.height = `${STAGE_H}px`;
      host.appendChild(instance.canvas);

      instance.ticker.add((ticker) => {
        const dtMs = Math.min(50, ticker.deltaMS);
        const list = effectsRef.current;

        for (let i = list.length - 1; i >= 0; i--) {
          const eff = list[i]!;
          eff.elapsed += dtMs;

          if (eff.shake && !eff.shake.fired && eff.elapsed >= eff.shake.at) {
            eff.shake.fired = true;
            callbacksRef.current.onShake?.(eff.shake.ms);
          }
          if (eff.hit && !eff.hit.fired && eff.elapsed >= eff.hit.at) {
            eff.hit.fired = true;
            callbacksRef.current.onHit?.(eff.hit.targetUnitId);
          }

          // Atualiza camadas (tween x0->xm->dx, escala, rotação, alpha e modo pop 22%)
          for (const item of eff.layers) {
            const localT = eff.elapsed - item.el.delay;
            if (localT < 0 || localT > item.el.dur) {
              item.gfx.visible = false;
              continue;
            }
            item.gfx.visible = true;
            const u = Math.max(0, Math.min(1, localT / item.el.dur));

            let posT = u;
            let alpha = 1;
            if (item.el.pop) {
              // Conforme LEIA-ME.md: pop chega ao estado final em 22%, segura e some no fim
              if (u < 0.22) {
                posT = u / 0.22;
                alpha = item.o0 + (item.om - item.o0) * posT;
              } else if (u < 0.78) {
                posT = 1;
                alpha = item.om;
              } else {
                posT = 1;
                const fadeU = (u - 0.78) / 0.22;
                alpha = item.om + (item.o1 - item.om) * fadeU;
              }
            } else {
              // Easing suave + alpha o0 -> om -> o1
              posT = item.el.ease === 'ease-in' ? u * u : 1 - (1 - u) * (1 - u);
              if (u < 0.5) {
                alpha = item.o0 + (item.om - item.o0) * (u * 2);
              } else {
                alpha = item.om + (item.o1 - item.om) * ((u - 0.5) * 2);
              }
            }

            // Interpolação quadrática x0 -> xm -> dx
            const inv = 1 - posT;
            const ox = inv * inv * item.x0 + 2 * inv * posT * item.xm + posT * posT * item.dx;
            const oy = inv * inv * item.y0 + 2 * inv * posT * item.ym + posT * posT * item.dy;

            item.gfx.x = item.el.x + ox;
            item.gfx.y = item.el.y + oy;
            item.gfx.scale.set(
              item.sx0 + (item.sx1 - item.sx0) * posT,
              item.sy0 + (item.sy1 - item.sy0) * posT
            );
            item.gfx.rotation = ((item.r0 + (item.r1 - item.r0) * posT) * Math.PI) / 180;
            item.gfx.alpha = Math.max(0, Math.min(1, alpha));
          }

          // Atualiza polilinhas de raio (bolts)
          for (const rb of eff.bolts) {
            const bt = eff.elapsed - rb.bolt.delay;
            if (bt < 0 || bt > 380) {
              rb.gfx.visible = false;
            } else {
              rb.gfx.visible = true;
              rb.gfx.alpha = bt < 90 ? 1 : Math.max(0, 1 - (bt - 90) / 290);
            }
          }

          if (eff.elapsed > eff.dur + 120) {
            for (const item of eff.layers) {
              instance.stage.removeChild(item.gfx);
              if (item.isSprite) {
                item.gfx.destroy({ children: true, texture: false });
              } else {
                item.gfx.destroy();
              }
            }
            for (const rb of eff.bolts) {
              instance.stage.removeChild(rb.gfx);
              rb.gfx.destroy();
            }
            list.splice(i, 1);
          }
        }
      });
    })();

    return () => {
      cancelled = true;
      effectsRef.current = [];
      appRef.current = null;
      if (app) {
        app.destroy(true, { children: true });
        app = null;
      }
    };
  }, []);

  // Dispara um novo preset VFX quando trigger muda
  useEffect(() => {
    const app = appRef.current;
    if (!trigger || !app) return;

    const recipe = trigger.skillSpec
      ? buildSkill(trigger.skillSpec, trigger.S, trigger.T, { slow: trigger.slow })
      : buildEffect(trigger.id ?? 'fogo', trigger.S, trigger.T, { slow: trigger.slow });

    const layers: RunningLayer[] = recipe.els.map((el) => {
      let node: Container;
      let isSprite = false;

      if (el.kind === 'glyph') {
        const c1 = parseColor(el.c1);
        const textNode = new Text({
          text: el.txt || '✦',
          style: {
            fontSize: Math.max(26, Math.round(el.w * 0.78)),
            fill: c1.hex,
            dropShadow: {
              color: c1.hex,
              blur: 10,
              distance: 0,
              alpha: 0.9,
            },
          },
        });
        textNode.anchor.set(0.5);
        node = textNode;
      } else if (el.kind === 'ghost') {
        const url = el.who === 'T' ? trigger.targetSpriteUrl : trigger.sourceSpriteUrl;
        if (url) {
          const wrap = new Container();
          const spr = new Sprite(getChibiTexture(url));
          spr.anchor.set(0.5);
          spr.scale.set(el.w / 32, el.h / 47);
          spr.tint = parseColor(el.c1).hex;
          wrap.addChild(spr);
          node = wrap;
          isSprite = true;
        } else {
          const gfx = new Graphics();
          drawLayerShape(gfx, el);
          node = gfx;
        }
      } else {
        const gfx = new Graphics();
        drawLayerShape(gfx, el);
        node = gfx;
      }

      node.visible = false;
      node.zIndex = el.z;
      if (el.blend) node.blendMode = 'add';
      app.stage.addChild(node);

      const x0 = parseNum(el.vars.x0, 0);
      const dx = parseNum(el.vars.dx, 0);
      const xm = el.vars.xm !== undefined ? parseNum(el.vars.xm, (x0 + dx) / 2) : (x0 + dx) / 2;
      const y0 = parseNum(el.vars.y0, 0);
      const dy = parseNum(el.vars.dy, 0);
      const ym = el.vars.ym !== undefined ? parseNum(el.vars.ym, (y0 + dy) / 2) : (y0 + dy) / 2;

      return {
        gfx: node,
        isSprite,
        el,
        x0,
        xm,
        dx,
        y0,
        ym,
        dy,
        sx0: el.vars.sx0 ?? 1,
        sx1: el.vars.sx1 ?? 1,
        sy0: el.vars.sy0 ?? 1,
        sy1: el.vars.sy1 ?? 1,
        r0: parseNum(el.vars.r0, 0),
        r1: parseNum(el.vars.r1, 0),
        o0: el.vars.o0 ?? 1,
        om: el.vars.om ?? 1,
        o1: el.vars.o1 ?? 0,
      };
    });

    const bolts: RunningBolt[] = recipe.bolts.map((b) => {
      const gfx = new Graphics();
      const col = parseColor(b.col);
      if (b.pts.length >= 2) {
        gfx.moveTo(b.pts[0]!.x, b.pts[0]!.y);
        for (let i = 1; i < b.pts.length; i++) gfx.lineTo(b.pts[i]!.x, b.pts[i]!.y);
        gfx.stroke({ width: b.w * 2.1, color: col.hex, alpha: 0.45 });

        gfx.moveTo(b.pts[0]!.x, b.pts[0]!.y);
        for (let i = 1; i < b.pts.length; i++) gfx.lineTo(b.pts[i]!.x, b.pts[i]!.y);
        gfx.stroke({ width: b.w, color: 0xffffff, alpha: 0.98 });
      }
      gfx.visible = false;
      gfx.zIndex = 950;
      gfx.blendMode = 'add';
      app.stage.addChild(gfx);
      return { gfx, bolt: b };
    });

    const hitTargetId = recipe.swapped ? trigger.sourceUnitId : trigger.targetUnitId;
    effectsRef.current.push({
      elapsed: 0,
      dur: Math.min(4500, Math.max(300, Number.isFinite(recipe.dur) ? recipe.dur : 1100)),
      layers,
      bolts,
      shake: recipe.shake ? { ...recipe.shake, fired: false } : null,
      hit: recipe.hit >= 0 ? { at: recipe.hit, fired: false, targetUnitId: hitTargetId } : null,
    });
  }, [trigger]);

  return (
    <div
      ref={hostRef}
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 940,
      }}
    />
  );
}
