import { useEffect, useRef } from 'react';
import { Application, Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import {
  ELEMENT_META,
  GRID_HEIGHT,
  GRID_WIDTH,
  HISSATSU_LIBRARY,
  computeReachableTiles,
  computeShotPreview,
  getFormationShiftPreviews,
  getGoalCenter,
  manhattanDistance,
  type ElementType,
  type GridCoord,
  type MatchEvent,
  type MatchState,
  type PlannedOrder,
  type PlayerUnit,
} from '@raio-tatico/shared-engine';
import { useGameStore } from '../store/gameStore';
import { OX, OY, TILE, VIEW_H, VIEW_W, getDioramaTextures } from '../art/dioramaRenderer';
import {
  getElementAuraTextures,
  getPixelBallTexture,
  getUnitSpriteTextures,
} from '../art/pixelSprites';

const hex = (s: string) => parseInt(s.replace('#', ''), 16);
const tilePx = (c: GridCoord) => ({ x: OX + c.x * TILE, y: OY + c.y * TILE });
const tileCenter = (c: GridCoord) => ({ x: OX + c.x * TILE + TILE / 2, y: OY + c.y * TILE + TILE / 2 });

function drawArrow(
  g: Graphics,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: number,
  width = 2,
  alpha = 1,
  dashed = false
) {
  if (dashed) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const seg = 4;
    for (let d = 0; d < len - 4; d += seg * 2) {
      const t1 = d / len;
      const t2 = Math.min(1, (d + seg) / len);
      g.moveTo(x1 + (x2 - x1) * t1, y1 + (y2 - y1) * t1)
        .lineTo(x1 + (x2 - x1) * t2, y1 + (y2 - y1) * t2)
        .stroke({ width, color, alpha });
    }
  } else {
    g.moveTo(x1, y1).lineTo(x2, y2).stroke({ width, color, alpha });
  }
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const s = 5.5;
  g.poly([
    x2,
    y2,
    x2 - s * Math.cos(ang - 0.52),
    y2 - s * Math.sin(ang - 0.52),
    x2 - s * Math.cos(ang + 0.52),
    y2 - s * Math.sin(ang + 0.52),
  ]).fill({ color, alpha });
}

// Seta curva estilizada (inspirada na referência oficial com balão magenta de %)
function drawCurvedShotArrow(
  g: Graphics,
  textLayer: Container,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: number,
  pctLabel: string
) {
  const mx = (x1 + x2) / 2;
  const my = Math.min(y1, y2) - 24;
  const steps = 16;
  let prevX = x1;
  let prevY = y1;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    const cx = inv * inv * x1 + 2 * inv * t * mx + t * t * x2;
    const cy = inv * inv * y1 + 2 * inv * t * my + t * t * y2;
    if (i > 4 || i % 2 === 1) {
      g.moveTo(prevX, prevY).lineTo(cx, cy).stroke({ width: 4.5, color: 0x141221, alpha: 0.85 });
      g.moveTo(prevX, prevY).lineTo(cx, cy).stroke({ width: 2.5, color, alpha: 1 });
    }
    prevX = cx;
    prevY = cy;
  }
  const ang = Math.atan2(y2 - my, x2 - mx);
  const s = 7;
  g.poly([
    x2,
    y2,
    x2 - s * Math.cos(ang - 0.55),
    y2 - s * Math.sin(ang - 0.55),
    x2 - s * Math.cos(ang + 0.55),
    y2 - s * Math.sin(ang + 0.55),
  ])
    .fill(color)
    .stroke({ width: 1, color: 0x141221 });

  // Balão de % flutuante (estilo 64% da referência!)
  const bx = mx;
  const by = my - 4;
  g.roundRect(bx - 16, by - 7, 32, 13, 3)
    .fill(color)
    .stroke({ width: 1.2, color: 0x141221 });
  const label = new Text({
    text: pctLabel,
    style: {
      fontFamily: 'monospace',
      fontSize: 8,
      fill: 0xffffff,
      fontWeight: 'bold',
      stroke: { color: 0x141221, width: 2 },
    },
  });
  label.anchor.set(0.5);
  label.position.set(bx, by);
  textLayer.addChild(label);
}

interface UnitView {
  root: Container;
  baseRing: Graphics;
  aura: Sprite;
  sprite: Sprite;
  status: Graphics;
  label: Text;
  paTag: Text;
  frames: [Texture, Texture, Texture];
  auraFrames: Texture[];
  showAura: boolean;
  targetX: number;
  targetY: number;
  bodyKey: string;
}

function getOrderOrigin(match: MatchState, order: PlannedOrder): GridCoord | null {
  const actor = match.units.find((u) => u.id === order.actorId);
  return order.moveTo ?? actor?.coord ?? null;
}

export function PitchCanvas() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let app: Application | null = null;
    let unsubscribe: (() => void) | null = null;
    let resizeObs: ResizeObserver | null = null;

    (async () => {
      const instance = new Application();
      await instance.init({
        width: VIEW_W,
        height: VIEW_H,
        background: 0x1b6fae,
        antialias: false,
        resolution: 2,
        autoDensity: false,
      });
      if (cancelled) {
        instance.destroy(true, { children: true });
        return;
      }
      app = instance;
      host.appendChild(instance.canvas);

      const fit = () => {
        const w = host.clientWidth;
        const h = host.clientHeight;
        let scale = Math.min(w / VIEW_W, h / VIEW_H);
        if (scale >= 2) scale = Math.floor(scale * 2) / 2;
        instance.canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
        instance.canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
      };
      fit();
      resizeObs = new ResizeObserver(fit);
      resizeObs.observe(host);

      const worldRoot = new Container();
      const dioramaSprite = new Sprite();
      const tileOverlay = new Graphics();
      const unitLayer = new Container();
      unitLayer.sortableChildren = true;
      const arrowLayer = new Graphics();
      const textLayer = new Container();
      const pulseLayer = new Graphics();
      const vfxLayer = new Graphics();

      const ball = new Container();
      const ballShadow = new Graphics();
      ballShadow.ellipse(0, 4, 4, 1.6).fill({ color: 0x000000, alpha: 0.42 });
      const ballSprite = new Sprite(getPixelBallTexture());
      ballSprite.anchor.set(0.5);
      ball.addChild(ballShadow, ballSprite);
      ball.zIndex = 10_000;

      worldRoot.addChild(
        dioramaSprite,
        tileOverlay,
        arrowLayer,
        unitLayer,
        pulseLayer,
        vfxLayer,
        textLayer
      );
      instance.stage.addChild(worldRoot);
      unitLayer.addChild(ball);

      interface Particle {
        x: number;
        y: number;
        vx: number;
        vy: number;
        color: number;
        size: number;
        life: number;
        maxLife: number;
      }
      interface Shockwave {
        x: number;
        y: number;
        maxR: number;
        color: number;
        life: number;
        maxLife: number;
      }
      interface BallFlight {
        fromX: number;
        fromY: number;
        toX: number;
        toY: number;
        elapsed: number;
        duration: number;
        isLob: boolean;
        isShot: boolean;
        color: number;
      }

      const particles: Particle[] = [];
      const shockwaves: Shockwave[] = [];
      let activeFlight: BallFlight | null = null;
      let shakeTime = 0;
      let shakeIntensity = 0;
      let flashTime = 0;
      let flashColor = 0xfde047;
      let lastVfxNonce = 0;
      let dioramaFrames: Texture[] = [];
      let lastDioramaKey = '';

      const spawnBurst = (x: number, y: number, color: number, count: number, speed = 80) => {
        for (let i = 0; i < count; i++) {
          const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
          const spd = speed * (0.4 + Math.random() * 0.8);
          particles.push({
            x,
            y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            color,
            size: 1.8 + Math.random() * 2.2,
            life: 0,
            maxLife: 0.35 + Math.random() * 0.35,
          });
        }
      };

      const triggerEventVfx = (ev: MatchEvent, match: MatchState) => {
        const p = ev.payload;
        const unitCenter = (id?: unknown): { x: number; y: number } => {
          const u = typeof id === 'string' ? match.units.find((item) => item.id === id) : undefined;
          return u?.coord ? tileCenter(u.coord) : { x: VIEW_W / 2, y: VIEW_H / 2 };
        };
        const elemHex = (el?: unknown): number => {
          if (el === 'fire' || el === 'wood' || el === 'wind' || el === 'earth') {
            return hex(ELEMENT_META[el as ElementType].color);
          }
          return 0xfbbf24;
        };

        if (ev.kind === 'BALL_TRAJECTORY' && p.from && p.to) {
          const from = tileCenter(p.from as GridCoord);
          const to = tileCenter(p.to as GridCoord);
          const isShot = Boolean(p.isShot);
          const isLob = Boolean(p.isLob);
          const col = elemHex(p.element);
          activeFlight = {
            fromX: from.x,
            fromY: from.y,
            toX: to.x,
            toY: to.y,
            elapsed: 0,
            duration: isShot ? 0.38 : isLob ? 0.42 : 0.3,
            isLob,
            isShot,
            color: col,
          };
          if (isShot) {
            spawnBurst(from.x, from.y, col, 18, 95);
            shakeTime = 0.22;
            shakeIntensity = 3.2;
          }
        } else if (ev.kind === 'HISSATSU_CUTIN') {
          const c = unitCenter(p.unitId);
          const col = elemHex(p.element);
          spawnBurst(c.x, c.y, col, 24, 100);
          shockwaves.push({ x: c.x, y: c.y, maxR: 38, color: col, life: 0, maxLife: 0.45 });
        } else if (ev.kind === 'HISSATSU_CLASH' || ev.kind === 'CHAIN_SHOT_LINKED') {
          const c = unitCenter(p.shooterId ?? p.attackerId ?? p.shooter2Id);
          spawnBurst(c.x, c.y, 0xfbbf24, 30, 125);
          spawnBurst(c.x, c.y, 0x38bdf8, 20, 100);
          shockwaves.push({ x: c.x, y: c.y, maxR: 52, color: 0xfde047, life: 0, maxLife: 0.5 });
          shakeTime = 0.35;
          shakeIntensity = 4.8;
        } else if (ev.kind === 'CRITICAL_TRIGGERED') {
          const c = unitCenter(p.unitId);
          spawnBurst(c.x, c.y, 0xfde047, 32, 145);
          shockwaves.push({ x: c.x, y: c.y, maxR: 58, color: 0xfde047, life: 0, maxLife: 0.4 });
          flashColor = 0xfde047;
          flashTime = 0.24;
          shakeTime = 0.38;
          shakeIntensity = 5.5;
        } else if (ev.kind === 'MIRACLE_SAVE') {
          const c = unitCenter(p.gkId);
          spawnBurst(c.x, c.y, 0x22d3ee, 30, 115);
          shockwaves.push({ x: c.x, y: c.y, maxR: 60, color: 0x67e8f9, life: 0, maxLife: 0.55 });
          flashColor = 0x67e8f9;
          flashTime = 0.22;
          shakeTime = 0.28;
          shakeIntensity = 3.8;
        } else if (ev.kind === 'GOAL_SCORED') {
          const goalSide = p.scoringSide === 'home' ? 'away' : 'home';
          const gc = tileCenter(getGoalCenter(goalSide));
          for (const col of [0xfbbf24, 0xef4444, 0x38bdf8, 0x4ade80]) {
            spawnBurst(gc.x, gc.y, col, 16, 135);
          }
          shockwaves.push({ x: gc.x, y: gc.y, maxR: 68, color: 0x4ade80, life: 0, maxLife: 0.6 });
          shakeTime = 0.45;
          shakeIntensity = 6.5;
        } else if (ev.kind === 'TEAM_TACTIC_ACTIVATED' || ev.kind === 'TIDE_EVENT') {
          shockwaves.push({
            x: VIEW_W / 2,
            y: VIEW_H / 2,
            maxR: 185,
            color: ev.kind === 'TIDE_EVENT' ? 0x38bdf8 : 0xfbbf24,
            life: 0,
            maxLife: 0.7,
          });
          shakeTime = 0.28;
          shakeIntensity = 3.2;
        }
      };

      const unitViews = new Map<string, UnitView>();
      let ballTarget = { x: 0, y: 0 };
      let looseCoord: GridCoord | null = null;

      const ensureUnitView = (unit: PlayerUnit, match: MatchState): UnitView => {
        let view = unitViews.get(unit.id);
        if (!view) {
          const root = new Container();
          const baseRing = new Graphics();
          const auraFrames = getElementAuraTextures(unit.element);
          const aura = new Sprite(auraFrames[0]);
          aura.position.set(-2, -4);
          aura.alpha = 0.85;
          aura.visible = false;

          const frames = getUnitSpriteTextures(unit, match);
          const sprite = new Sprite(frames[0]);
          const status = new Graphics();
          const label = new Text({
            text: unit.shortName,
            style: {
              fontFamily: 'monospace',
              fontSize: 6.5,
              fill: 0xffffff,
              fontWeight: 'bold',
              stroke: { color: 0x0f172a, width: 2.2 },
            },
          });
          label.anchor.set(0.5, 0);
          label.position.set(12, 27);
          const paTag = new Text({
            text: '1',
            style: { fontFamily: 'monospace', fontSize: 7, fill: 0x111111, fontWeight: 'bold' },
          });
          paTag.anchor.set(0.5);
          paTag.position.set(12, -6);

          root.addChild(baseRing, aura, sprite, status, label, paTag);
          const p = unit.coord ? tilePx(unit.coord) : { x: 0, y: 0 };
          root.position.set(p.x, p.y - 4);
          view = {
            root,
            baseRing,
            aura,
            sprite,
            status,
            label,
            paTag,
            frames,
            auraFrames,
            showAura: false,
            targetX: p.x,
            targetY: p.y - 4,
            bodyKey: '',
          };
          unitViews.set(unit.id, view);
          unitLayer.addChild(root);
        }
        return view;
      };

      const redraw = () => {
        const s = useGameStore.getState();
        const match = s.match;

        const dioramaKey = `${match.arenaId}|${match.tideRemainingRounds ?? 0}`;
        if (lastDioramaKey !== dioramaKey) {
          dioramaFrames = getDioramaTextures(match.arenaId, match.tiles, match.tideRemainingRounds ?? 0);
          dioramaSprite.texture = dioramaFrames[0]!;
          lastDioramaKey = dioramaKey;
        }

        if (s.activeVfxEvent && s.vfxNonce !== lastVfxNonce) {
          lastVfxNonce = s.vfxNonce;
          triggerEventVfx(s.activeVfxEvent, match);
        }

        // ---------------- Unidades ----------------
        const seen = new Set<string>();
        const plannedByActor = new Map(s.plannedOrders.map((o) => [o.actorId, o]));
        for (const unit of match.units) {
          if (unit.onBench || !unit.coord) continue;
          seen.add(unit.id);
          const view = ensureUnitView(unit, match);
          const key = `${unit.side}|${match.teams[unit.side].primaryColor}|${unit.id}`;
          if (view.bodyKey !== key) {
            view.frames = getUnitSpriteTextures(unit, match);
            view.sprite.texture = view.frames[0];
            view.bodyKey = key;
          }

          const p = tilePx(unit.coord);
          view.targetX = p.x;
          view.targetY = p.y - 4;
          view.root.zIndex = unit.coord.y * 100 + unit.coord.x;
          view.root.visible = true;

          const isSelected = s.selectedUnitId === unit.id;
          const isCarrier = match.ball.carrierUnitId === unit.id;
          const order = plannedByActor.get(unit.id);
          const hasHissatsuArmed = Boolean(order?.hissatsuId);
          view.showAura = isCarrier || hasHissatsuArmed;
          view.aura.visible = view.showAura;

          // Sombra + anel de base (círculo = Casa, losango = Visitante)
          const elemColor = hex(ELEMENT_META[unit.element].color);
          view.baseRing.clear();
          view.baseRing.ellipse(12, 26, 7.5, 2.8).fill({ color: 0x000000, alpha: 0.36 });
          if (unit.side === 'home') {
            view.baseRing.ellipse(12, 26, 9.5, 3.6).stroke({ width: 1.2, color: elemColor, alpha: 0.95 });
          } else {
            view.baseRing
              .poly([2.5, 26, 12, 22, 21.5, 26, 12, 30])
              .stroke({ width: 1.2, color: elemColor, alpha: 0.95 });
          }

          view.status.clear();
          if (isSelected) {
            view.status.ellipse(12, 26, 11.5, 4.8).stroke({ width: 1.6, color: 0xfde047 });
          }
          if (unit.statusEffects.includes('stunned')) {
            for (let i = 0; i < 3; i++) view.status.star(6 + i * 6, -1, 5, 2.2, 1).fill(0xfde047);
          }
          if (unit.statusEffects.includes('exhausted')) {
            view.status.circle(19, 3, 1.8).fill(0x60a5fa);
          }
          if (unit.statusEffects.includes('isolated')) {
            view.status.rect(2, 0, 2, 5).fill(0x94a3b8);
            view.status.rect(2, 6, 2, 1.5).fill(0x94a3b8);
          }
          if (order) {
            view.status.roundRect(7, -11, 10, 9, 2).fill(0xfbbf24).stroke({ width: 1, color: 0x141221 });
            view.paTag.text = String(order.orderIndex);
            view.paTag.visible = true;
          } else {
            view.paTag.visible = false;
          }
          view.label.visible = isSelected || isCarrier;
        }
        for (const [id, view] of unitViews) {
          if (!seen.has(id)) view.root.visible = false;
        }

        // ---------------- Bola ----------------
        const carrier = match.units.find((u) => u.id === match.ball.carrierUnitId && u.coord);
        if (carrier && carrier.coord) {
          const p = tilePx(carrier.coord);
          ballTarget = { x: p.x + 19, y: p.y + 20 };
        } else {
          const c = tileCenter(match.ball.coord);
          ballTarget = { x: c.x, y: c.y + 4 };
        }
        looseCoord = match.ball.loose && !match.ball.carrierUnitId ? match.ball.loose.coord : null;

        // ---------------- Overlays de tiles e setas ----------------
        tileOverlay.clear();
        arrowLayer.clear();
        for (const child of textLayer.removeChildren()) child.destroy();

        const planning = !s.isResolving && (match.phase === 'PLANNING' || match.phase === 'CORNER_KICK');
        const selected = match.units.find((u) => u.id === s.selectedUnitId && u.side === s.localSide && !u.onBench);
        const selOrder = selected ? plannedByActor.get(selected.id) : undefined;

        if (planning && selected && selected.coord && !selected.statusEffects.includes('stunned')) {
          const hDef = s.selectedHissatsuId ? HISSATSU_LIBRARY[s.selectedHissatsuId] : undefined;
          const origin = selOrder?.moveTo ?? selected.coord;
          const isPassMode =
            s.actionMode === 'PASS' || s.actionMode === 'LOB' || (s.actionMode === 'HISSATSU' && hDef?.category === 'UTIL');

          if (isPassMode) {
            const range = s.selectedHissatsuId === 'lancamento_torrente' ? 9 : s.actionMode === 'LOB' ? 8 : 6;
            for (let y = 0; y < GRID_HEIGHT; y++) {
              for (let x = 0; x < GRID_WIDTH; x++) {
                const d = manhattanDistance(origin, { x, y });
                if (d > 0 && d <= range) {
                  const p = tilePx({ x, y });
                  tileOverlay
                    .rect(p.x + 1, p.y + 1, TILE - 2, TILE - 2)
                    .fill({ color: 0xf472b6, alpha: 0.2 })
                    .stroke({ width: 0.8, color: 0xf9a8d4, alpha: 0.5 });
                }
              }
            }
          } else if (hDef?.isTeleport) {
            for (const d of [{ x: 2, y: 0 }, { x: -2, y: 0 }, { x: 0, y: 2 }, { x: 0, y: -2 }]) {
              const c = { x: selected.coord.x + d.x, y: selected.coord.y + d.y };
              if (c.x < 0 || c.y < 0 || c.x >= GRID_WIDTH || c.y >= GRID_HEIGHT) continue;
              const p = tilePx(c);
              tileOverlay
                .rect(p.x + 1, p.y + 1, TILE - 2, TILE - 2)
                .fill({ color: 0x22d3ee, alpha: 0.42 })
                .stroke({ width: 1, color: 0xe0f2fe, alpha: 0.9 });
            }
          } else {
            const blocked = s.plannedOrders.filter((o) => o.actorId !== selected.id && o.moveTo).map((o) => o.moveTo!);
            const reach = computeReachableTiles(match, selected, { useSprint: s.useSprint, blockedAllyTargets: blocked });
            const tint =
              s.actionMode === 'TACKLE' || s.actionMode === 'GO_AT' || (s.actionMode === 'HISSATSU' && hDef?.category === 'BL')
                ? 0xf87171
                : 0x67e8f9;
            for (const c of reach) {
              const p = tilePx(c);
              const extra = manhattanDistance(selected.coord, c) > selected.stats.mov;
              const col = extra ? 0xfacc15 : tint;
              tileOverlay
                .rect(p.x + 1, p.y + 1, TILE - 2, TILE - 2)
                .fill({ color: col, alpha: 0.3 })
                .stroke({ width: 1, color: extra ? 0xfef08a : 0xe0f2fe, alpha: 0.7 });
            }
          }
        }

        if (s.hoveredTile && planning) {
          const p = tilePx(s.hoveredTile);
          tileOverlay.rect(p.x + 0.5, p.y + 0.5, TILE - 1, TILE - 1).stroke({ width: 1.5, color: 0xffffff, alpha: 0.95 });
        }

        if (planning) {
          const previews = getFormationShiftPreviews(match, s.localSide, s.plannedOrders);
          for (const pv of previews) {
            const a = tileCenter(pv.from);
            const b = tileCenter(pv.to);
            drawArrow(
              arrowLayer,
              a.x + (b.x - a.x) * 0.2,
              a.y + (b.y - a.y) * 0.2,
              a.x + (b.x - a.x) * 0.7,
              a.y + (b.y - a.y) * 0.7,
              0xe2e8f0,
              1,
              0.55
            );
          }
        }

        const drawOrders = (orders: PlannedOrder[], color: number, ghostLabel: string) => {
          for (const order of orders) {
            const actor = match.units.find((u) => u.id === order.actorId);
            if (!actor?.coord) continue;
            const start = tileCenter(actor.coord);
            if (order.moveTo) {
              const end = tileCenter(order.moveTo);
              drawArrow(arrowLayer, start.x, start.y, end.x, end.y, order.useSprint ? 0xfacc15 : color, 2.2, 0.95);
              const gp = tilePx(order.moveTo);
              arrowLayer
                .roundRect(gp.x + 3, gp.y + 3, TILE - 6, TILE - 6, 4)
                .fill({ color, alpha: 0.26 })
                .stroke({ width: 1.2, color, alpha: 0.95 });
              const t = new Text({
                text: ghostLabel,
                style: {
                  fontFamily: 'monospace',
                  fontSize: 8,
                  fill: 0xffffff,
                  fontWeight: 'bold',
                  stroke: { color: 0x0f172a, width: 2 },
                },
              });
              t.anchor.set(0.5);
              t.position.set(gp.x + TILE / 2, gp.y + TILE / 2);
              textLayer.addChild(t);
            }
            const origin = getOrderOrigin(match, order);
            if (!origin) continue;
            const o = tileCenter(origin);
            const hCat = order.hissatsuId ? HISSATSU_LIBRARY[order.hissatsuId]?.category : undefined;
            if ((order.type === 'PASS' || order.type === 'LOB' || hCat === 'UTIL') && order.targetCoord) {
              const tc = tileCenter(order.targetCoord);
              drawArrow(arrowLayer, o.x, o.y, tc.x, tc.y, order.type === 'LOB' ? 0xc084fc : 0xf472b6, 2.2, 0.95, true);
            }
            if (order.type === 'SHOOT' || hCat === 'CH') {
              const goal = tileCenter(getGoalCenter(actor.side === 'home' ? 'away' : 'home'));
              const gx = actor.side === 'home' ? goal.x + 12 : goal.x - 12;
              const shotH = order.hissatsuId
                ? actor.hissatsus.find((h) => h.hissatsuId === order.hissatsuId)
                : undefined;
              const preview = computeShotPreview(match, actor, origin, shotH);
              drawCurvedShotArrow(
                arrowLayer,
                textLayer,
                o.x,
                o.y,
                gx,
                goal.y,
                hCat === 'CH' ? 0xec4899 : 0xf43f5e,
                `${preview.chancePercent}%`
              );
            }
            if (order.type === 'CHAIN_SUPPORT') {
              const goal = tileCenter(getGoalCenter(actor.side === 'home' ? 'away' : 'home'));
              drawArrow(arrowLayer, o.x, o.y, goal.x, goal.y, 0xfde047, 2.2, 0.95, true);
            }
            if ((order.type === 'TACKLE' || order.type === 'GO_AT' || hCat === 'BL' || hCat === 'DR') && order.targetUnitId) {
              const target = match.units.find((u) => u.id === order.targetUnitId);
              if (target?.coord) {
                const tc = tileCenter(target.coord);
                arrowLayer.circle(tc.x, tc.y, 10).stroke({ width: 1.8, color: 0xef4444, alpha: 0.95 });
              }
            }
          }
        };
        if (planning) drawOrders(s.plannedOrders, 0x38bdf8, 'G');
        if (s.isResolving && s.revealedAwayPlan && s.currentSubphase === 'REVEAL') {
          drawOrders(s.revealedAwayPlan.orders, 0x60a5fa, 'R');
        }
      };

      unsubscribe = useGameStore.subscribe(redraw);
      redraw();

      let t = 0;
      instance.ticker.add((ticker) => {
        const dt = Math.min(0.05, ticker.deltaMS / 1000);
        t += dt;
        const k = Math.min(1, 0.18 * ticker.deltaTime);

        // Anima o diorama (ondas, cachoeira, torcida) a 2.5 FPS
        if (dioramaFrames.length > 1) {
          dioramaSprite.texture = dioramaFrames[Math.floor(t * 2.5) % dioramaFrames.length]!;
        }

        const runCycleFrame = (Math.floor(t * 9) % 2) + 1;
        const auraIdx = Math.floor(t * 8) % 3;

        for (const view of unitViews.values()) {
          const dx = view.targetX - view.root.x;
          const dy = view.targetY - view.root.y;
          view.root.x += dx * k;
          view.root.y += dy * k;
          const moving = Math.hypot(dx, dy) > 1.2;
          view.sprite.texture = moving ? view.frames[runCycleFrame as 1 | 2] : view.frames[0];
          if (view.showAura) {
            view.aura.texture = view.auraFrames[auraIdx]!;
          }
        }

        vfxLayer.clear();

        if (activeFlight) {
          activeFlight.elapsed += dt;
          const progress = Math.min(1, activeFlight.elapsed / activeFlight.duration);
          const bx = activeFlight.fromX + (activeFlight.toX - activeFlight.fromX) * progress;
          const arcLift = activeFlight.isLob ? -Math.sin(progress * Math.PI) * 28 : 0;
          const by = activeFlight.fromY + (activeFlight.toY - activeFlight.fromY) * progress + arcLift;
          ball.x = bx;
          ball.y = by;
          ballSprite.rotation += dt * 16;

          if (activeFlight.isShot) {
            const tailP = Math.max(0, progress - 0.28);
            const tx = activeFlight.fromX + (activeFlight.toX - activeFlight.fromX) * tailP;
            const ty = activeFlight.fromY + (activeFlight.toY - activeFlight.fromY) * tailP;
            vfxLayer.moveTo(tx, ty).lineTo(bx, by).stroke({ width: 6, color: activeFlight.color, alpha: 0.75 });
            vfxLayer.moveTo(tx, ty).lineTo(bx, by).stroke({ width: 2.5, color: 0xffffff, alpha: 0.95 });
            if (Math.random() < 0.75) {
              particles.push({
                x: bx,
                y: by,
                vx: (Math.random() - 0.5) * 28,
                vy: (Math.random() - 0.5) * 28,
                color: activeFlight.color,
                size: 2.2,
                life: 0,
                maxLife: 0.24,
              });
            }
          } else if (activeFlight.isLob) {
            const shadowY = activeFlight.fromY + (activeFlight.toY - activeFlight.fromY) * progress + 5;
            vfxLayer.ellipse(bx, shadowY, 4.5, 1.8).fill({ color: 0x000000, alpha: 0.35 });
          }

          if (progress >= 1) activeFlight = null;
        } else {
          ball.x += (ballTarget.x - ball.x) * k;
          ball.y += (ballTarget.y - ball.y) * k;
          ballSprite.rotation = 0;
        }

        for (let i = particles.length - 1; i >= 0; i--) {
          const pt = particles[i]!;
          pt.life += dt;
          if (pt.life >= pt.maxLife) {
            particles.splice(i, 1);
            continue;
          }
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.vx *= 0.94;
          pt.vy *= 0.94;
          const alpha = 1 - pt.life / pt.maxLife;
          vfxLayer
            .rect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size)
            .fill({ color: pt.color, alpha });
        }

        for (let i = shockwaves.length - 1; i >= 0; i--) {
          const sw = shockwaves[i]!;
          sw.life += dt;
          if (sw.life >= sw.maxLife) {
            shockwaves.splice(i, 1);
            continue;
          }
          const prog = sw.life / sw.maxLife;
          vfxLayer
            .circle(sw.x, sw.y, Math.max(2, sw.maxR * prog))
            .stroke({ width: 2.8 * (1 - prog) + 0.5, color: sw.color, alpha: 1 - prog });
        }

        if (flashTime > 0) {
          flashTime = Math.max(0, flashTime - dt);
          vfxLayer.rect(0, 0, VIEW_W, VIEW_H).fill({ color: flashColor, alpha: flashTime * 1.4 });
        }

        if (shakeTime > 0) {
          shakeTime = Math.max(0, shakeTime - dt);
          worldRoot.x = (Math.random() - 0.5) * 2 * shakeIntensity;
          worldRoot.y = (Math.random() - 0.5) * 2 * shakeIntensity;
        } else {
          worldRoot.x = 0;
          worldRoot.y = 0;
        }

        pulseLayer.clear();
        if (looseCoord) {
          const c = tileCenter(looseCoord);
          const r = 8.5 + Math.sin(t * 6) * 2;
          pulseLayer.circle(c.x, c.y, r).stroke({ width: 1.8, color: 0xfbbf24, alpha: 0.95 });
        }
      });

      instance.stage.eventMode = 'static';
      instance.stage.hitArea = instance.screen;
      const toTile = (gx: number, gy: number): GridCoord | null => {
        const x = Math.floor((gx - OX) / TILE);
        const y = Math.floor((gy - OY) / TILE);
        if (x < 0 || y < 0 || x >= GRID_WIDTH || y >= GRID_HEIGHT) return null;
        return { x, y };
      };
      instance.stage.on('pointermove', (e) => {
        const c = toTile(e.global.x, e.global.y);
        const prev = useGameStore.getState().hoveredTile;
        if ((c?.x ?? -1) !== (prev?.x ?? -1) || (c?.y ?? -1) !== (prev?.y ?? -1)) {
          useGameStore.getState().setHoveredTile(c);
        }
      });
      instance.stage.on('pointerdown', (e) => {
        const c = toTile(e.global.x, e.global.y);
        if (c) useGameStore.getState().handleTileClick(c);
      });
    })();

    return () => {
      cancelled = true;
      unsubscribe?.();
      resizeObs?.disconnect();
      if (app) {
        app.destroy(true, { children: true });
        app = null;
      }
    };
  }, []);

  return <div ref={hostRef} className="pitch-canvas-frame" />;
}
