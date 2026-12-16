import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CLIMAX_START_ROUND,
  ELEMENT_META,
  GRID_HEIGHT,
  GRID_WIDTH,
  HISSATSU_LIBRARY,
  TEAM_TACTIC_META,
  TEAM_TACTIC_SPIRIT_COST,
  computePassSuccessPct,
  computeReachableTiles,
  computeShotPreview,
  getFormationShiftPreviews,
  getGoalCenter,
  getOppositeSide,
  manhattanDistance,
  sameCoord,
  type ConditionalTriggerRule,
  type FormationType,
  type GridCoord,
  type PlayerHissatsu,
  type PlayerUnit,
  type ResolutionSubphase,
  type TacticalStance,
} from '@raio-tatico/shared-engine';
import { useGameStore, type ColorblindMode, type SpeedMode } from '../store/gameStore';
import {
  PH,
  PW,
  STAGE_H,
  STAGE_W,
  THp,
  TWp,
  buildGoals3D,
  buildIslandGeometry,
  gridCenter,
} from './camera3d';
import { getChibiSprite, subscribeModularSprites, type ChibiPose } from './chibiSprites';
import { getHissatsuArtUrl } from '../art/hissatsuArt';
import { VfxStageOverlay, type ActiveVfxTrigger } from '../vfx/VfxStageOverlay';
import {
  ALL_VFX_PRESETS,
  mapMatchEventToVfx,
  type VfxPresetId,
} from '../vfx/vfxPresets';
import {
  HANDOFF_HABILIDADES,
  HANDOFF_HABILIDADE_BY_ID,
  HANDOFF_PERSONAGENS,
  HANDOFF_PERSONAGEM_BY_ID,
  ICONIC_SKILL_IDS,
  type HandoffHabilidade,
} from '../vfx/vfxSkills';

const CAT_LABEL: Record<string, string> = {
  DR: 'Drible',
  CH: 'Chute',
  UTIL: 'Passe',
  BL: 'Defesa',
  GK: 'Goleiro',
};

const CAT_COLOR: Record<string, string> = {
  DR: '#5db3ff',
  CH: '#ff7a70',
  UTIL: '#5be0a0',
  BL: '#c2a2ff',
  GK: '#ffd75a',
};

const STEPS: Array<{ id: ResolutionSubphase; n: string; label: string }> = [
  { id: 'REVEAL', n: '0', label: 'Revelação' },
  { id: 'TEAM_TACTIC', n: '0,5', label: 'Tática' },
  { id: 'MOVEMENT_AND_SHIFT', n: '1', label: 'Movimento' },
  { id: 'DUELS_AND_CLASHES', n: '2', label: 'Duelos' },
  { id: 'PASSES_AND_SUBS', n: '3', label: 'Passes' },
  { id: 'SHOTS_AND_GK', n: '4', label: 'Chutes' },
];

const STANCES: Array<{ id: TacticalStance; label: string }> = [
  { id: 'possession', label: 'Posse e controle' },
  { id: 'high_press', label: 'Pressão alta' },
  { id: 'low_block', label: 'Retranca' },
  { id: 'counter', label: 'Contra-ataque' },
];

const FORMS: FormationType[] = ['4-3-3', '4-2-3-1', '3-5-2', '4-4-2'];

const GK_RULES: Array<{ id: ConditionalTriggerRule | 'OFF'; label: string }> = [
  { id: 'HISSATSU_ONLY', label: 'Só contra Hissatsu' },
  { id: 'ANY_SHOT', label: 'Qualquer chute' },
  { id: 'DANGEROUS_THREAT', label: 'Ameaça perigosa' },
  { id: 'OFF', label: 'Desligada' },
];

type CmdMenu = 'cmd' | 'pass' | 'def' | 'tech' | null;

function orderSummary(type: string, hissatsuId?: string, targetName?: string): string {
  if (hissatsuId && HISSATSU_LIBRARY[hissatsuId]) return HISSATSU_LIBRARY[hissatsuId]!.name;
  switch (type) {
    case 'MOVE':
      return 'Mover';
    case 'PASS':
      return targetName ? `Passe → ${targetName}` : 'Passe futuro';
    case 'LOB':
      return targetName ? `Lançar → ${targetName}` : 'Lançar';
    case 'SHOOT':
      return 'Chutar ao gol';
    case 'TACKLE':
      return targetName ? `Desarmar → ${targetName}` : 'Desarmar';
    case 'GO_AT':
      return targetName ? `Enfrentar → ${targetName}` : 'Enfrentar';
    case 'HOLD':
      return 'Segurar (+3 Esp)';
    case 'CHAIN_SUPPORT':
      return 'Apoio de Corrente';
    case 'USE_TEAM_TACTIC':
      return 'Tática Especial';
    case 'SUBSTITUTE':
      return 'Substituição';
    default:
      return type;
  }
}

export function MatchScreenOpcaoC() {
  const s = useGameStore();
  const { match, localSide, plannedOrders, isResolving } = s;
  const enemySide = getOppositeSide(localSide);

  // Estado local da UX de menus da Opção C
  const [menu, setMenu] = useState<CmdMenu>('cmd');
  const [pickingMode, setPickingMode] = useState<'MOVE' | 'PASS' | 'LOB' | 'TACKLE' | 'GO_AT' | 'HISSATSU' | null>(null);
  const [hoverCmd, setHoverCmd] = useState<string | null>(null);
  const [hoverHissId, setHoverHissId] = useState<string | null>(null);
  const [hoverUnitId, setHoverUnitId] = useState<string | null>(null);
  const [hoverTile, setHoverTile] = useState<GridCoord | null>(null);
  const [panelTac, setPanelTac] = useState(false);
  const [replayCopied, setReplayCopied] = useState(false);
  const [, setModularSpriteTick] = useState(0);

  useEffect(() => subscribeModularSprites(() => setModularSpriteTick((t) => t + 1)), []);

  // Estado do motor VFX PixiJS v8 + shake + hit flash + Laboratório 100p/246h
  const [vfxTrigger, setVfxTrigger] = useState<ActiveVfxTrigger | null>(null);
  const [shaking, setShaking] = useState(false);
  const [hitUnitId, setHitUnitId] = useState<string | null>(null);
  const [vfxCharId, setVfxCharId] = useState<string>('');
  const [vfxSearch, setVfxSearch] = useState<string>('');
  const [vfxSkillId, setVfxSkillId] = useState<string>('pinguim-imperial-no-2');
  const [vfxSlow, setVfxSlow] = useState<boolean>(false);
  const vfxNonceRef = useRef(0);
  const shakeTimerRef = useRef<number | null>(null);
  const hitTimerRef = useRef<number | null>(null);

  const filteredLabSkills = useMemo(() => {
    const q = vfxSearch.trim().toLowerCase();
    const char = vfxCharId ? HANDOFF_PERSONAGEM_BY_ID[vfxCharId] : null;
    const base = char
      ? char.habilidades
          .map((id) => HANDOFF_HABILIDADE_BY_ID[id])
          .filter((h): h is HandoffHabilidade => Boolean(h))
      : HANDOFF_HABILIDADES;
    if (!q) return base;
    return base.filter(
      (h) =>
        h.nome.toLowerCase().includes(q) ||
        h.elemento.toLowerCase().includes(q) ||
        h.efeito.arq.toLowerCase().includes(q)
    );
  }, [vfxCharId, vfxSearch]);

  const handleVfxShake = useCallback((ms: number) => {
    setShaking(false);
    window.requestAnimationFrame(() => setShaking(true));
    if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
    shakeTimerRef.current = window.setTimeout(() => {
      setShaking(false);
      shakeTimerRef.current = null;
    }, Math.max(180, ms));
  }, []);

  const handleVfxHit = useCallback((targetUnitId?: string) => {
    if (!targetUnitId) return;
    setHitUnitId(null);
    window.requestAnimationFrame(() => setHitUnitId(targetUnitId));
    if (hitTimerRef.current !== null) window.clearTimeout(hitTimerRef.current);
    hitTimerRef.current = window.setTimeout(() => {
      setHitUnitId(null);
      hitTimerRef.current = null;
    }, 340);
  }, []);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
      if (hitTimerRef.current !== null) window.clearTimeout(hitTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!s.activeVfxEvent || s.vfxNonce === 0) return;
    const mapped = mapMatchEventToVfx(s.activeVfxEvent, match);
    if (!mapped) return;
    const srcUnit = mapped.sourceUnitId ? match.units.find((u) => u.id === mapped.sourceUnitId) : undefined;
    const tgtUnit = mapped.targetUnitId ? match.units.find((u) => u.id === mapped.targetUnitId) : undefined;
    vfxNonceRef.current += 1;
    setVfxTrigger({
      nonce: vfxNonceRef.current,
      id: mapped.id,
      skillSpec: mapped.skillSpec,
      S: mapped.S,
      T: mapped.T,
      sourceUnitId: mapped.sourceUnitId,
      targetUnitId: mapped.targetUnitId,
      sourceSpriteUrl: srcUnit ? getChibiSprite(srcUnit, match).img : undefined,
      targetSpriteUrl: tgtUnit ? getChibiSprite(tgtUnit, match).img : undefined,
      slow: false,
    });
  }, [s.vfxNonce, s.activeVfxEvent, match]);

  // Timer circular de 40s (auto-commit no PvP)
  const [secs, setSecs] = useState(40);
  useEffect(() => {
    setSecs(40);
  }, [match.roundNumber, match.phase]);

  useEffect(() => {
    if (
      isResolving ||
      (match.phase !== 'PLANNING' && match.phase !== 'CORNER_KICK') ||
      s.pvp?.waitingForOpponent ||
      s.pvp?.lobbyOpen
    ) {
      return;
    }
    const iv = window.setInterval(() => {
      setSecs((prev) => {
        if (prev <= 1) {
          if (s.pvp && s.pvp.connected) void s.commitPlan();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(iv);
  }, [isResolving, match.phase, s.pvp, s.commitPlan]);

  // Escala responsiva 1920x1080
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const update = () => {
      setScale(Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H));
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const isl = useMemo(() => buildIslandGeometry(), []);
  const goals = useMemo(() => buildGoals3D(), []);
  const specialTiles = useMemo(() => match.tiles.filter((t) => t.terrain !== 'grass'), [match.tiles]);
  const onPitchUnits = useMemo(() => match.units.filter((u) => !u.onBench && u.coord), [match.units]);

  const homeStarters = useMemo(
    () =>
      match.units
        .filter((u) => u.side === localSide && !u.onBench)
        .sort((a, b) => a.formationSlotIndex - b.formationSlotIndex),
    [match.units, localSide]
  );
  const awayStarters = useMemo(
    () =>
      match.units
        .filter((u) => u.side === enemySide && !u.onBench)
        .sort((a, b) => a.formationSlotIndex - b.formationSlotIndex),
    [match.units, enemySide]
  );
  const myBench = useMemo(
    () => match.units.filter((u) => u.side === localSide && u.onBench),
    [match.units, localSide]
  );

  const sel =
    homeStarters.find((u) => u.id === s.selectedUnitId) ??
    homeStarters.find((u) => u.id === match.ball.carrierUnitId) ??
    homeStarters[0]!;

  const myTeam = match.teams[localSide];
  const myGk = homeStarters.find((u) => u.role === 'GK');
  const myCaptain = homeStarters.find((u) => u.isCaptain);
  const selOrder = plannedOrders.find((o) => o.actorId === sel.id);
  const selOrigin = selOrder?.moveTo ?? sel.coord!;

  const incomingPassReceivers = useMemo(() => {
    const set = new Set<string>();
    for (const o of plannedOrders) {
      const isPassLike =
        o.type === 'PASS' ||
        o.type === 'LOB' ||
        (o.type === 'USE_HISSATSU' && o.hissatsuId && HISSATSU_LIBRARY[o.hissatsuId]?.category === 'UTIL');
      if (!isPassLike) continue;
      if (o.targetUnitId) set.add(o.targetUnitId);
      if (o.targetCoord) {
        const ghost = plannedOrders.find((g) => g.moveTo && sameCoord(g.moveTo, o.targetCoord));
        if (ghost?.actorId) set.add(ghost.actorId);
        const standing = homeStarters.find((u) => u.coord && sameCoord(u.coord, o.targetCoord));
        if (standing) set.add(standing.id);
      }
    }
    return set;
  }, [plannedOrders, homeStarters]);

  const isFutureReceiver = match.ball.carrierUnitId !== sel.id && incomingPassReceivers.has(sel.id);
  const isCarrier = match.ball.carrierUnitId === sel.id || incomingPassReceivers.has(sel.id);

  // Cálculo de Espírito (livre, reservado, ganho ao segurar)
  const reservedSpirit = plannedOrders.reduce((acc, o) => {
    if (o.type === 'USE_TEAM_TACTIC') return acc + TEAM_TACTIC_SPIRIT_COST;
    if (o.hissatsuId) return acc + (HISSATSU_LIBRARY[o.hissatsuId]?.spiritCost ?? 0);
    return acc;
  }, 0);
  const gainSpirit = plannedOrders.reduce((acc, o) => acc + (o.type === 'HOLD' ? 3 : 0), 0);
  const freeSpirit = Math.max(0, myTeam.teamSpirit - reservedSpirit);

  const shotPreview = useMemo(
    () => computeShotPreview(match, sel, selOrigin),
    [match, sel, selOrigin]
  );

  const shiftPreviews = useMemo(
    () =>
      !isResolving && (match.phase === 'PLANNING' || match.phase === 'CORNER_KICK')
        ? getFormationShiftPreviews(match, localSide, plannedOrders)
        : [],
    [match, localSide, plannedOrders, isResolving]
  );

  // Preview mode (real ou hover sobre comando)
  const hovHiss = menu === 'tech' && hoverHissId ? sel.hissatsus.find((h) => h.hissatsuId === hoverHissId) : null;
  const pm =
    pickingMode ??
    (menu === 'cmd' ? hoverCmd : null) ??
    (hovHiss && (hovHiss.category === 'DR' || hovHiss.category === 'BL') ? 'MOVE' : null) ??
    (hovHiss && hovHiss.category === 'UTIL' ? 'PASS' : null);
  const isRealPick = Boolean(pickingMode);
  const isPassOrLobPick = pm === 'PASS' || pm === 'LOB';

  const reachableTiles = useMemo(() => {
    if (isResolving) return [];
    if (isPassOrLobPick) {
      const range =
        s.selectedHissatsuId === 'lancamento_torrente'
          ? 9
          : pm === 'LOB'
            ? 11
            : 8;
      const list: GridCoord[] = [];
      for (let y = 0; y < GRID_HEIGHT; y++) {
        for (let x = 0; x < GRID_WIDTH; x++) {
          const d = manhattanDistance(selOrigin, { x, y });
          if (d > 0 && d <= range) list.push({ x, y });
        }
      }
      return list;
    }
    if (pm !== 'MOVE' && pm !== 'HISSATSU') return [];
    const hDef = s.selectedHissatsuId ? HISSATSU_LIBRARY[s.selectedHissatsuId] : undefined;
    if (hDef?.isTeleport && sel.coord) {
      return [
        { x: sel.coord.x + 2, y: sel.coord.y },
        { x: sel.coord.x - 2, y: sel.coord.y },
        { x: sel.coord.x, y: sel.coord.y + 2 },
        { x: sel.coord.x, y: sel.coord.y - 2 },
      ].filter((c) => c.x >= 0 && c.y >= 0 && c.x < GRID_WIDTH && c.y < GRID_HEIGHT);
    }
    const blocked = plannedOrders
      .filter((o) => o.actorId !== sel.id && o.moveTo)
      .map((o) => o.moveTo!);
    const tiles = computeReachableTiles(match, sel, { useSprint: s.useSprint, blockedAllyTargets: blocked });
    // Para Apoio de Corrente (CHAIN_SUPPORT), permite confirmar na própria casa atual também
    if (s.actionMode === 'CHAIN_SUPPORT' && sel.coord) {
      return [sel.coord, ...tiles];
    }
    return tiles;
  }, [isResolving, isPassOrLobPick, pm, match, sel, selOrigin, s.useSprint, s.selectedHissatsuId, s.actionMode, plannedOrders]);

  // Funções de interação ligadas ao useGameStore real
  const closeMenu = () => {
    setMenu(null);
    setPickingMode(null);
    setHoverCmd(null);
    setHoverHissId(null);
    setPanelTac(false);
    s.setActionMode('MOVE', null);
  };

  const handleSelectAthlete = (u: PlayerUnit) => {
    if (isResolving) return;
    s.selectUnit(u.id);
    setMenu('cmd');
    setPickingMode(null);
    setHoverCmd(null);
    setHoverHissId(null);
    setPanelTac(false);
  };

  const handleTokenClick = (u: PlayerUnit) => {
    if (isResolving) return;
    if ((pickingMode === 'PASS' || pickingMode === 'LOB') && u.side === localSide && u.id !== sel.id && u.coord) {
      const targetOrder = plannedOrders.find((o) => o.actorId === u.id);
      s.handleTileClick(targetOrder?.moveTo ?? u.coord);
      setPickingMode(null);
      setMenu(null);
      return;
    }
    if ((pickingMode === 'TACKLE' || pickingMode === 'GO_AT' || pickingMode === 'HISSATSU') && u.side === enemySide && u.coord) {
      s.handleTileClick(u.coord);
      setPickingMode(null);
      setMenu(null);
      return;
    }
    if (u.side === localSide) {
      handleSelectAthlete(u);
    }
  };

  const handleTilePick = (coord: GridCoord) => {
    const wasPassOrLob = pickingMode === 'PASS' || pickingMode === 'LOB';
    s.handleTileClick(coord);
    setPickingMode(null);
    setHoverTile(null);
    setMenu(wasPassOrLob ? null : 'cmd');
  };

  const handleMenuPick = (key: string) => {
    if (key === 'MOVE') {
      s.setActionMode('MOVE', null);
      setPickingMode('MOVE');
      setMenu(null);
      setHoverCmd(null);
    } else if (key === 'PASS_MENU') {
      if (!isCarrier) return;
      setMenu('pass');
      setHoverCmd(null);
    } else if (key === 'PASS') {
      if (!isCarrier) return;
      s.setActionMode('PASS', null);
      setPickingMode('PASS');
      setMenu(null);
      setHoverCmd(null);
    } else if (key === 'LOB') {
      if (!isCarrier) return;
      s.setActionMode('LOB', null);
      setPickingMode('LOB');
      setMenu(null);
      setHoverCmd(null);
    } else if (key === 'SHOOT') {
      if (!isCarrier) return;
      s.orderShootSelected();
      setPickingMode(null);
      setMenu(null);
      setHoverCmd(null);
    } else if (key === 'TACKLE') {
      if (isCarrier) return;
      s.setActionMode('TACKLE', null);
      setPickingMode('TACKLE');
      setMenu(null);
      setHoverCmd(null);
    } else if (key === 'GO_AT') {
      if (!isCarrier) return;
      s.setActionMode('GO_AT', null);
      setPickingMode('GO_AT');
      setMenu(null);
      setHoverCmd(null);
    } else if (key === 'HOLD') {
      s.orderHoldSelected();
      setPickingMode(null);
      setMenu(null);
      setHoverCmd(null);
    } else if (key === 'DEF') {
      setMenu('def');
      setHoverCmd(null);
    } else if (key === 'TECH') {
      setMenu('tech');
      setHoverCmd(null);
    } else if (key === 'BACK') {
      setMenu('cmd');
      setHoverCmd(null);
      setHoverHissId(null);
    }
  };

  const handlePickHissatsu = (h: PlayerHissatsu) => {
    if (h.category === 'GK') {
      s.setConditionalDefense(h.hissatsuId);
      setMenu(null);
      setHoverHissId(null);
      return;
    }
    if (h.category === 'CH') {
      const otherShot = plannedOrders.find(
        (o) =>
          o.actorId !== sel.id &&
          (o.type === 'SHOOT' ||
            (o.type === 'USE_HISSATSU' && o.hissatsuId && HISSATSU_LIBRARY[o.hissatsuId]?.category === 'CH'))
      );
      if (otherShot && !isCarrier && h.supportsChainShot) {
        s.setActionMode('CHAIN_SUPPORT', h.hissatsuId);
        setPickingMode('HISSATSU');
        setMenu(null);
        setHoverHissId(null);
        return;
      }
      if (!isCarrier) return;
      s.orderShootSelected(h.hissatsuId);
      setMenu(null);
      setHoverHissId(null);
      return;
    }
    s.setActionMode('HISSATSU', h.hissatsuId);
    setPickingMode(h.category === 'UTIL' ? 'PASS' : 'HISSATSU');
    setMenu(null);
    setHoverHissId(null);
  };

  // Atalhos de teclado preservados
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (useGameStore.getState().isResolving) return;
      const k = e.key.toLowerCase();
      if (k === 'escape') {
        closeMenu();
      } else if (k === '1' && menu === 'cmd') {
        handleMenuPick('MOVE');
      } else if (k === '2' && menu === 'cmd') {
        handleMenuPick('PASS');
      } else if (k === '3' && menu === 'cmd') {
        handleMenuPick('SHOOT');
      } else if (k === '4' && menu === 'cmd') {
        handleMenuPick('TECH');
      } else if (k === '5' && menu === 'cmd') {
        handleMenuPick('DEF');
      } else if (k === '6' && menu === 'cmd') {
        handleMenuPick('HOLD');
      } else if (k === 'r') {
        s.toggleSprint();
      } else if (k === 't') {
        setPanelTac((p) => !p);
      } else if (k === 'v') {
        s.setSpeedMode(s.speedMode === 'normal' ? 'fast' : s.speedMode === 'fast' ? 'competitive' : 'normal');
      } else if (k === 'backspace') {
        s.undoLastOrder();
      } else if (k === 'enter') {
        void s.commitPlan();
      } else {
        return;
      }
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Geometria de linhas e bolha de prévia (%)
  const lx = (x: number) => (x + 0.5) * TWp;
  const ly = (y: number) => (y + 0.5) * THp;
  const mkLineStyle = (ax: number, ay: number, bx: number, by: number) => {
    const len = Math.hypot(bx - ax, by - ay);
    const ang = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
    return { left: ax, top: ay, width: len, transform: `rotate(${ang}deg)` };
  };

  const goalTarget = getGoalCenter(enemySide);
  const hoverUnit = onPitchUnits.find((u) => u.id === hoverUnitId);
  let bubble: { on: boolean; x: number; y: number; k: string; v: string } = {
    on: false,
    x: 0,
    y: 0,
    k: '',
    v: '',
  };
  let previewLine: { ax: number; ay: number; bx: number; by: number } | null = null;

  if (!isResolving && (pm === 'SHOOT' || (hovHiss && hovHiss.category === 'CH' && isCarrier))) {
    const g1 = gridCenter(goalTarget.x, goalTarget.y);
    bubble = {
      on: true,
      x: g1.x - (enemySide === 'away' ? 10 : -10),
      y: g1.y - 82,
      k: hovHiss ? hovHiss.name : 'CHUTE',
      v: hovHiss ? `+${hovHiss.powerBonus}` : `${shotPreview.chancePercent}%`,
    };
    previewLine = { ax: lx(selOrigin.x), ay: ly(selOrigin.y), bx: lx(goalTarget.x), by: ly(goalTarget.y) };
  } else if (hoverTile && !isResolving && (pickingMode === 'PASS' || pickingMode === 'LOB')) {
    const ghostAtTile = plannedOrders.find((o) => o.actorId !== sel.id && sameCoord(o.moveTo, hoverTile));
    const ghostActor = ghostAtTile ? match.units.find((u) => u.id === ghostAtTile.actorId) : null;
    const isSync = Boolean(
      ghostActor?.coord && manhattanDistance(ghostActor.coord, hoverTile) >= 2
    );
    const pct = computePassSuccessPct(match, sel, selOrigin, hoverTile, pickingMode === 'LOB', {
      hasRunSync: isSync,
      hissatsuId: s.selectedHissatsuId ?? undefined,
    });
    const g2 = gridCenter(hoverTile.x, hoverTile.y);
    bubble = {
      on: true,
      x: g2.x,
      y: g2.y - 82,
      k: ghostActor
        ? `PONTO FUTURO → ${ghostActor.name}${isSync ? ' (+5%)' : ''}`
        : `${pickingMode === 'LOB' ? 'LANÇAR' : 'PASSE'} (${hoverTile.x},${hoverTile.y})`,
      v: `${pct}%`,
    };
    previewLine = { ax: lx(selOrigin.x), ay: ly(selOrigin.y), bx: lx(hoverTile.x), by: ly(hoverTile.y) };
  } else if (hoverUnit && hoverUnit.coord && !isResolving) {
    if ((pickingMode === 'PASS' || pickingMode === 'LOB') && hoverUnit.side === localSide && hoverUnit.id !== sel.id) {
      const pct = computePassSuccessPct(match, sel, selOrigin, hoverUnit.coord, pickingMode === 'LOB');
      const g2 = gridCenter(hoverUnit.coord.x, hoverUnit.coord.y);
      bubble = {
        on: true,
        x: g2.x,
        y: g2.y - 82,
        k: `${pickingMode === 'LOB' ? 'LANÇAR' : 'PASSE'} → ${hoverUnit.name}`,
        v: `${pct}%`,
      };
      previewLine = { ax: lx(selOrigin.x), ay: ly(selOrigin.y), bx: lx(hoverUnit.coord.x), by: ly(hoverUnit.coord.y) };
    } else if (hoverUnit.side === enemySide) {
      const g2 = gridCenter(hoverUnit.coord.x, hoverUnit.coord.y);
      bubble = {
        on: true,
        x: g2.x,
        y: g2.y - 82,
        k: `${hoverUnit.name} · ${hoverUnit.positionLabel} · DEF ${hoverUnit.stats.def}`,
        v: ELEMENT_META[hoverUnit.element].label,
      };
    }
  }

  // Estatísticas da janela ATLETA
  const selSprite = getChibiSprite(sel, match);
  const selElem = ELEMENT_META[sel.element];
  const selStats = [
    { l: 'CHU', v: sel.stats.chu, w: `${Math.min(100, sel.stats.chu)}%` },
    { l: 'DRI', v: sel.stats.dri, w: `${Math.min(100, sel.stats.dri)}%` },
    { l: 'PAS', v: sel.stats.pas, w: `${Math.min(100, sel.stats.pas)}%` },
    { l: 'DEF', v: sel.stats.def, w: `${Math.min(100, sel.stats.def)}%` },
    { l: 'GOL', v: sel.stats.gol, w: `${Math.min(100, sel.stats.gol)}%` },
    { l: 'MOV', v: sel.stats.mov, w: `${(sel.stats.mov / 5) * 100}%` },
  ];

  // Timer & placar
  const inOvertime = (match.overtimeRound ?? 0) > 0;
  const minute = inOvertime
    ? Math.min(120, 90 + (match.overtimeRound ?? 1) * 10)
    : Math.round(((match.roundNumber - 1) / match.maxRounds) * 90);
  const roundLabel = inOvertime
    ? `GOL DE OURO ${match.overtimeRound}/3 · ${minute}'`
    : `RODADA ${match.roundNumber}/${match.maxRounds} · ${minute}'`;
  const circ = 125.66;
  const timerOff = (circ * (1 - secs / 40)).toFixed(2);
  const activeStepIdx = STEPS.findIndex((st) => st.id === s.currentSubphase);

  const spiritPct = (v: number) => `${Math.max(0, Math.min(100, (v / 30) * 100)).toFixed(2)}%`;
  const lockCls = isResolving || Boolean(s.pvp?.waitingForOpponent) ? 'locked' : '';
  const showList = !isResolving && !pickingMode && Boolean(menu);
  const showMode = !isResolving && Boolean(pickingMode);

  const modeDescriptions: Record<string, [string, string]> = {
    MOVE: ['MOVER', `Toque em uma casa destacada · alcance ${sel.stats.mov + (s.useSprint ? 1 : 0)}`],
    PASS: ['PASSAR', 'Toque em um companheiro ou Fantasma (G)'],
    LOB: ['LANÇAR', 'Toque em um companheiro (ignora linha/poças)'],
    TACKLE: ['DESARMAR', 'Toque em um rival dentro do alcance'],
    GO_AT: ['ENFRENTAR', `Toque no rival que ${sel.name} vai encarar`],
    HISSATSU: [
      'TÉCNICA',
      `${s.selectedHissatsuId ? HISSATSU_LIBRARY[s.selectedHissatsuId]?.name : 'Hissatsu'} · escolha o destino`,
    ],
  };

  const activeTacticMeta = TEAM_TACTIC_META[myTeam.teamTacticId];
  const tacticDisabled =
    myTeam.teamTacticUsed ||
    freeSpirit < TEAM_TACTIC_SPIRIT_COST ||
    !myCaptain ||
    plannedOrders.length >= 3;

  // Dados do Cut-In Diagonal Anime (hover em técnica OU evento de resolução!)
  const cutinData = useMemo(() => {
    if (hovHiss && !isResolving) {
      let why = '';
      if (hovHiss.spiritCost > freeSpirit) why = `Faltam ${hovHiss.spiritCost - freeSpirit} Esp`;
      else if (sel.stamina < hovHiss.staminaCost) why = 'Falta Fôlego';
      else if (hovHiss.remainingCooldown > 0) why = `Recarga ${hovHiss.remainingCooldown}r`;
      else if (hovHiss.category === 'CH' && !isCarrier && !hovHiss.supportsChainShot) why = 'Sem a bola';
      return {
        img: getHissatsuArtUrl(hovHiss.hissatsuId, hovHiss.element, hovHiss.category),
        pimg: selSprite.pimg,
        ring: selElem.color,
        tag: `HISSATSU · ${(CAT_LABEL[hovHiss.category] ?? hovHiss.category).toUpperCase()}`,
        name: hovHiss.name,
        elLabel: ELEMENT_META[hovHiss.element].label,
        catColor: CAT_COLOR[hovHiss.category] ?? '#ffd24a',
        sp: hovHiss.spiritCost,
        sta: hovHiss.staminaCost,
        stCls: why ? 'no' : 'ok',
        stTxt: why || 'PRONTA',
        pw: `+${hovHiss.powerBonus}`,
        pwSub: 'PODER',
      };
    }
    if (isResolving && s.activeBanner) {
      const b = s.activeBanner;
      const evUnit =
        match.units.find((u) => u.id === (b.unitId ?? b.clashLeftUnitId)) ?? sel;
      const evSprite = getChibiSprite(evUnit, match);
      const evEl = ELEMENT_META[evUnit.element];
      const art = b.artUrl ?? b.clashLeftArtUrl ?? getHissatsuArtUrl(undefined, evUnit.element, 'CH');
      const hid =
        typeof s.activeVfxEvent?.payload.hissatsuId === 'string'
          ? s.activeVfxEvent.payload.hissatsuId
          : typeof s.activeVfxEvent?.payload.shotHissatsuId === 'string'
            ? s.activeVfxEvent.payload.shotHissatsuId
            : undefined;
      const hDef = hid ? HISSATSU_LIBRARY[hid] : undefined;
      return {
        img: art,
        pimg: evSprite.pimg,
        ring: evEl.color,
        tag: b.isClash ? 'SPLIT-SCREEN CLASH' : b.title,
        name: b.isClash ? `${b.clashLeft} × ${b.clashRight}` : hDef?.name ?? b.title,
        elLabel: evUnit.name,
        catColor: b.accent,
        sp: hDef?.spiritCost ?? 0,
        sta: hDef?.staminaCost ?? 0,
        stCls: 'ok',
        stTxt: 'EXECUTANDO',
        pw: hDef ? `+${hDef.powerBonus}` : '⚡',
        pwSub: hDef ? 'PODER' : 'EVENTO',
      };
    }
    return null;
  }, [hovHiss, isResolving, freeSpirit, sel, isCarrier, selSprite.pimg, selElem.color, s.activeBanner, s.activeVfxEvent, match]);

  const copyReplayJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(s.replayLog, null, 2));
      setReplayCopied(true);
      setTimeout(() => setReplayCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className={`oc-viewport cb-${s.colorblindMode}`}>
      <div className={`oc-app arena-${match.arenaId} ${shaking ? 'shaking' : ''}`} style={{ transform: `scale(${scale})` }}>
        {/* Mar com ondas */}
        <div className="oc-sea" />
        <div className="oc-waves" />

        {/* Ilha em perspectiva */}
        <svg
          className="oc-isle"
          width={STAGE_W}
          height={STAGE_H}
          viewBox={`0 0 ${STAGE_W} ${STAGE_H}`}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="oc-rk" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#b57a44" />
              <stop offset="1" stopColor="#5e3a22" />
            </linearGradient>
            <linearGradient id="oc-wf" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#e8fbff" />
              <stop offset="1" stopColor="#7fd3f5" />
            </linearGradient>
            <pattern id="oc-netp" width="7" height="7" patternUnits="userSpaceOnUse">
              <path d="M0 0L7 7M7 0L0 7" stroke="rgba(255,255,255,.55)" strokeWidth="1" />
            </pattern>
            <pattern id="oc-st" width="46" height="16" patternUnits="userSpaceOnUse">
              <path d="M0 14h46" stroke="rgba(0,0,0,.2)" strokeWidth="3" />
              <path d="M6 4h12M28 9h10" stroke="rgba(255,255,255,.12)" strokeWidth="3" />
            </pattern>
          </defs>
          <path d={isl.sand} fill="#f0d9a0" />
          <path d={isl.cliff} fill="url(#oc-rk)" stroke="#3d2614" strokeWidth="3" />
          <path d={isl.cliff} fill="url(#oc-st)" />
          <ellipse cx={isl.fx} cy={isl.fy} rx="90" ry="20" fill="rgba(255,255,255,.55)" />
          <path d={isl.fall} fill="url(#oc-wf)" />
          <path d={isl.grass} fill="#5ec062" stroke="#3f9a47" strokeWidth="4" />
        </svg>

        {/* Fundo pixel-art oficial cenario_escola.png */}
        <div className="oc-backdrop" />

        {/* Plano inclinado sincronizado com PW x PH */}
        <div className="oc-plane">
          {specialTiles.map((t) => (
            <div
              key={`${t.x}-${t.y}`}
              className={`oc-terrain-cell ${t.terrain}`}
              style={{ left: t.x * TWp, top: t.y * THp }}
            />
          ))}
          <div className="oc-pl" style={{ left: PW / 2 - 2, top: 0, width: 4, height: PH }} />
          <div className="oc-plb" style={{ left: 0, top: 0, width: PW, height: PH }} />
          <div
            className="oc-plb"
            style={{ left: PW / 2 - 78, top: PH / 2 - 78, width: 156, height: 156, borderRadius: '50%' }}
          />
          <div
            className="oc-plb"
            style={{ left: 0, top: THp * 3, width: TWp * 3, height: THp * 5, borderLeft: 'none' }}
          />
          <div
            className="oc-plb"
            style={{ left: PW - TWp * 3, top: THp * 3, width: TWp * 3, height: THp * 5, borderRight: 'none' }}
          />
          <div
            className="oc-plb"
            style={{ left: 0, top: THp * 4, width: TWp, height: THp * 3, borderLeft: 'none' }}
          />
          <div
            className="oc-plb"
            style={{ left: PW - TWp, top: THp * 4, width: TWp, height: THp * 3, borderRight: 'none' }}
          />

          {/* Mini-linhas sutis do FORMATION_SHIFT */}
          {shiftPreviews.map((pv) => (
            <div
              key={`sh-${pv.unitId}`}
              className="oc-lnx oc-l-shift"
              style={mkLineStyle(lx(pv.from.x), ly(pv.from.y), lx(pv.to.x), ly(pv.to.y))}
            />
          ))}

          {/* Linhas de ordens planejadas */}
          {plannedOrders.map((o) => {
            const actor = match.units.find((u) => u.id === o.actorId);
            if (!actor?.coord) return null;
            const elems = [];
            if (o.moveTo) {
              elems.push(
                <div
                  key={`lm-${o.orderIndex}`}
                  className="oc-lnx oc-l-move"
                  style={mkLineStyle(lx(actor.coord.x), ly(actor.coord.y), lx(o.moveTo.x), ly(o.moveTo.y))}
                />
              );
            }
            if (o.targetCoord && (o.type === 'PASS' || o.type === 'LOB' || o.type === 'SHOOT' || o.type === 'USE_HISSATSU')) {
              const orig = o.moveTo ?? actor.coord;
              const cls = o.type === 'PASS' || o.type === 'LOB' ? 'oc-l-pass' : 'oc-l-duel';
              elems.push(
                <div
                  key={`lp-${o.orderIndex}`}
                  className={`oc-lnx ${cls}`}
                  style={mkLineStyle(lx(orig.x), ly(orig.y), lx(o.targetCoord.x), ly(o.targetCoord.y))}
                />
              );
            }
            return elems;
          })}

          {/* Linha de prévia (hover / chute / passe) */}
          {previewLine ? (
            <div
              className="oc-lnx oc-l-prev"
              style={mkLineStyle(previewLine.ax, previewLine.ay, previewLine.bx, previewLine.by)}
            />
          ) : null}

          {/* Casas alcançáveis no plano 3D (Movimento, Passe/Ponto Futuro e Hissatsu) */}
          {reachableTiles.map((c) => {
            const isExtra = !isPassOrLobPick && sel.coord ? manhattanDistance(sel.coord, c) > sel.stats.mov : false;
            const hasGhost = isPassOrLobPick && plannedOrders.some((o) => o.actorId !== sel.id && sameCoord(o.moveTo, c));
            return (
              <button
                key={`tl-${c.x}-${c.y}`}
                className={`oc-tile ${isRealPick ? '' : 'pv'} ${isExtra ? 'sprint' : ''} ${isPassOrLobPick ? 'pass' : ''} ${hasGhost ? 'future' : ''}`}
                style={{ left: c.x * TWp + 3, top: c.y * THp + 3 }}
                aria-label={`Escolher casa (${c.x},${c.y})`}
                onMouseEnter={() => isRealPick && setHoverTile(c)}
                onMouseLeave={() => setHoverTile(null)}
                onClick={() => isRealPick && handleTilePick(c)}
              />
            );
          })}
        </div>

        <button className="oc-bgclick" onClick={closeMenu} aria-label="Fechar menu" />

        {/* Gols 3D */}
        <svg className="oc-goalsvg" width={STAGE_W} height={STAGE_H} viewBox={`0 0 ${STAGE_W} ${STAGE_H}`} aria-hidden="true">
          {([goals.l, goals.r] as const).map((g, idx) => (
            <g key={idx}>
              <path d={g.floor} fill="rgba(0,0,0,.16)" />
              <path d={g.back} fill="rgba(10,20,40,.45)" />
              <path d={g.back} fill="url(#oc-netp)" />
              <path d={g.north} fill="rgba(10,20,40,.25)" />
              <path d={g.north} fill="url(#oc-netp)" />
              <path d={g.top} fill="rgba(255,255,255,.16)" />
              <path d={g.top} fill="url(#oc-netp)" />
              <path d={g.south} fill="rgba(10,20,40,.22)" />
              <path d={g.south} fill="url(#oc-netp)" />
              <path d={g.thin} fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              <path d={g.thick} fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
              <path d={g.thick} fill="none" stroke="#c9d2ea" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          ))}
        </svg>

        {/* Fantasmas (G) — clicáveis no modo PASS/LOB para Passe no Ponto Futuro! */}
        {plannedOrders.map((o) => {
          if (!o.moveTo) return null;
          const gp = gridCenter(o.moveTo.x, o.moveTo.y);
          const canPassToGhost =
            !isResolving &&
            (pickingMode === 'PASS' || pickingMode === 'LOB') &&
            o.actorId !== sel.id;
          return (
            <div
              key={`gh-${o.orderIndex}`}
              className={`oc-gh ${canPassToGhost ? 'clickable' : ''}`}
              style={{
                left: gp.x - 23,
                top: gp.y - 62,
                transform: `scale(${gp.s})`,
                transformOrigin: '50% 100%',
              }}
              onMouseEnter={() => canPassToGhost && setHoverTile(o.moveTo!)}
              onMouseLeave={() => canPassToGhost && setHoverTile(null)}
              onClick={() => canPassToGhost && handleTilePick(o.moveTo!)}
              title={canPassToGhost ? 'Clique para Passe no Ponto Futuro (+5% Sincronia)' : undefined}
            >
              G<b>{o.orderIndex}</b>
            </div>
          );
        })}

        {/* Bola Solta */}
        {match.ball.loose && !match.ball.carrierUnitId ? (() => {
          const bp = gridCenter(match.ball.loose.coord.x, match.ball.loose.coord.y);
          return (
            <div
              className="oc-loose-ball"
              style={{ left: bp.x - 14, top: bp.y - 14, transform: `scale(${bp.s})` }}
            />
          );
        })() : null}

        {/* 22 Atletas Chibi em pé (com poses dinâmicas: idle, run, kick, tackle, save, hit, win) */}
        {onPitchUnits.map((u) => {
          const gp = gridCenter(u.coord!.x, u.coord!.y);
          const isSel = u.id === sel.id;
          const hasBall = match.ball.carrierUnitId === u.id;
          const ord = plannedOrders.find((o) => o.actorId === u.id);
          const isTarget =
            !isResolving &&
            (((pm === 'PASS' || pm === 'LOB') && u.side === localSide && u.id !== sel.id) ||
              ((pm === 'TACKLE' || pm === 'GO_AT') &&
                u.side === enemySide &&
                manhattanDistance(selOrigin, u.coord!) <= sel.stats.mov + 2));

          const activeEv = s.activeVfxEvent;
          const evPayload = activeEv?.payload ?? {};
          const evActorId =
            (typeof evPayload.actorId === 'string' ? evPayload.actorId : undefined) ??
            (typeof evPayload.unitId === 'string' ? evPayload.unitId : undefined) ??
            (typeof evPayload.shooterId === 'string' ? evPayload.shooterId : undefined) ??
            (typeof evPayload.scorerId === 'string' ? evPayload.scorerId : undefined);
          const evTargetId =
            (typeof evPayload.targetId === 'string' ? evPayload.targetId : undefined) ??
            (typeof evPayload.defenderId === 'string' ? evPayload.defenderId : undefined) ??
            (typeof evPayload.keeperId === 'string' ? evPayload.keeperId : undefined);
          const evSide = typeof evPayload.side === 'string' ? evPayload.side : undefined;

          let pose: ChibiPose = 'idle';
          if (hitUnitId === u.id || u.statusEffects.includes('stunned')) {
            pose = 'hit';
          } else if (activeEv) {
            if (activeEv.kind === 'GOAL_SCORED' && (u.id === evActorId || u.side === evSide)) {
              pose = 'win';
            } else if ((activeEv.kind === 'SAVE_MADE' || activeEv.kind === 'MIRACLE_SAVE') && (u.id === evActorId || u.id === evTargetId || u.role === 'GK')) {
              pose = 'save';
            } else if (activeEv.kind === 'KNOCKBACK_UNIT' && (u.id === evTargetId || u.id === evActorId)) {
              pose = 'hit';
            } else if (
              (activeEv.kind === 'DUEL_RESOLVED' || activeEv.kind === 'PASS_INTERCEPTED' || activeEv.kind === 'PATH_COLLISION') &&
              (u.id === evActorId || u.id === evTargetId)
            ) {
              pose = 'tackle';
            } else if (
              (activeEv.kind === 'BALL_TRAJECTORY' || activeEv.kind === 'HISSATSU_CUTIN' || activeEv.kind === 'HISSATSU_CLASH' || activeEv.kind === 'CHAIN_SHOT_LINKED') &&
              u.id === evActorId
            ) {
              pose = 'kick';
            } else if (activeEv.kind === 'UNIT_MOVED' && u.id === evActorId) {
              pose = 'run';
            }
          } else if (isResolving && s.currentSubphase === 'MOVEMENT_AND_SHIFT') {
            pose = 'run';
          } else if (
            match.phase === 'FINISHED' &&
            ((u.side === 'home' && match.teams.home.score > match.teams.away.score) ||
              (u.side === 'away' && match.teams.away.score > match.teams.home.score))
          ) {
            pose = 'win';
          }

          const { img, isModular } = getChibiSprite(u, match, pose);
          const sprW = isModular ? 48 : 36;
          return (
            <button
              key={u.id}
              className={`oc-tkn ${u.side} ${isSel ? 'sel' : ''} ${isTarget ? 'tgt' : ''} ${u.statusEffects.includes('stunned') ? 'stunned' : ''} ${hitUnitId === u.id ? 'hit' : ''}`}
              style={{
                left: gp.x - sprW / 2,
                top: gp.y - 48,
                zIndex: Math.round(gp.y),
                transform: `scale(${gp.s})`,
                transformOrigin: '50% 100%',
              }}
              aria-label={`${u.name}, ${u.positionLabel}`}
              onClick={() => handleTokenClick(u)}
              onMouseEnter={() => setHoverUnitId(u.id)}
              onMouseLeave={() => setHoverUnitId(null)}
            >
              <span className="gm" />
              {hasBall ? <i className="oc-fl" /> : null}
              <img className="spr" src={img} width={sprW} height={52} alt="" />
              {isSel ? <i className="oc-arr" /> : null}
              {hasBall ? <i className="oc-bl" /> : null}
              {!hasBall && incomingPassReceivers.has(u.id) ? (
                <span className="oc-1t" title="Vai receber passe nesta rodada — pode armar Chute ou Passe de 1º Toque!">
                  ⚡1º
                </span>
              ) : null}
              {ord ? <b className="oc-ord">{ord.orderIndex}</b> : null}
              <span className="oc-nmt">
                {u.name}
                {u.isCaptain ? ' ©' : ''}
              </span>
            </button>
          );
        })}

        {/* Bolha de prévia (CHUTE 64% / PASSE 88% / Rival) */}
        {bubble.on ? (
          <div className="oc-bub" style={{ left: bubble.x, top: bubble.y }}>
            {bubble.k}
            <b>{bubble.v}</b>
          </div>
        ) : null}

        {/* TOPO: Marca + Placar + Timer/Tática */}
        <button className="oc-hud oc-brandc" onClick={s.openSetupScreen} title="Voltar ao Menu Inicial">
          <div className="oc-logo">
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M13 2L4 14h7l-1 8 9-12h-7z" fill="#3a1d00" />
            </svg>
          </div>
          <div className="oc-wordmark">
            {s.miniCup
              ? `COPA ${s.miniCup.stageIndex + 1}/3`
              : s.pvp
                ? `SALA ${s.pvp.roomCode}`
                : 'SUPER BALL STRATEGY'}
          </div>
        </button>

        <div className="oc-hud oc-sb">
          <div className="tm h">
            <small>{match.teams.home.shortTag}</small>
            {match.teams.home.displayName.replace(/^(Escola|Colégio|Instituto|Academia)\s+/i, '')}
            <b>{match.teams.home.score}</b>
          </div>
          <div className="mid">
            <span className="ph">
              {match.roundNumber >= CLIMAX_START_ROUND ? 'CLÍMAX!' : 'FASE TÁTICA'}
            </span>
            <span className="rd">{roundLabel}</span>
          </div>
          <div className="tm a">
            <b>{match.teams.away.score}</b>
            {match.teams.away.displayName.replace(/^(Escola|Colégio|Instituto|Academia)\s+/i, '')}
            <small>{match.teams.away.shortTag}</small>
          </div>
        </div>

        <div className="oc-hud oc-topr">
          {s.aiVsAi ? (
            <button
              className={`oc-ib ${s.aiVsAiPaused ? '' : 'on'}`}
              onClick={s.toggleAiVsAiPaused}
              title="Pausar ou continuar simulação IA vs IA"
              style={{ width: 'auto', padding: '0 12px', gap: 6, fontWeight: 800, fontSize: 12 }}
            >
              {s.aiVsAiPaused ? '▶ Retomar IA vs IA' : '⏸ IA vs IA'}
            </button>
          ) : null}
          <div className={`oc-timer ${secs <= 10 ? 'low' : ''}`} title="Tempo para planejar">
            <svg width="46" height="46" viewBox="0 0 48 48" aria-hidden="true">
              <circle cx="24" cy="24" r="20" fill="none" stroke="#27396c" strokeWidth="5" />
              <circle
                cx="24"
                cy="24"
                r="20"
                fill="none"
                stroke="currentColor"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray="125.66"
                strokeDashoffset={timerOff}
                transform="rotate(-90 24 24)"
              />
            </svg>
            <b>{secs}</b>
          </div>
          <button className={`oc-ib ${s.bgmEnabled ? 'on' : ''}`} onClick={s.toggleBgm} title="Música Dinâmica">
            🎵
          </button>
          <button className="oc-ib" onClick={s.toggleSfx} title="SFX 16-bit">
            {s.sfxMuted ? '🔇' : '🔊'}
          </button>
          <button
            className={`oc-ib ${panelTac ? 'on' : ''}`}
            onClick={() => {
              setPanelTac((p) => !p);
              setMenu(null);
              setPickingMode(null);
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="5" y="4" width="14" height="17" rx="2" />
              <path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3" />
            </svg>
            Tática
          </button>
        </div>

        {/* Toast de validação / aviso */}
        {!isResolving && s.validationMessage ? (
          <div className="oc-hud oc-toast">
            <span className="k">ATENÇÃO</span>
            <span>{s.validationMessage}</span>
          </div>
        ) : null}

        {/* Faixa das subfases na resolução */}
        {isResolving ? (
          <div className="oc-hud oc-rstrip">
            {STEPS.map((st, idx) => (
              <span
                key={st.id}
                className={`oc-rs ${idx < activeStepIdx ? 'done' : idx === activeStepIdx ? 'now' : ''}`}
              >
                <b>{st.n}</b>
                {st.label}
              </span>
            ))}
          </div>
        ) : null}

        {/* TRILHOS LATERAIS DE RETRATOS */}
        <div className="oc-railt" style={{ left: 20 }}>
          SEU TIME
        </div>
        <div className="oc-rail" style={{ left: 20 }}>
          {homeStarters.map((u) => {
            const ord = plannedOrders.find((o) => o.actorId === u.id);
            const { pimg } = getChibiSprite(u, match);
            return (
              <button
                key={u.id}
                className={`oc-ri ${u.id === sel.id ? 'sel' : ''}`}
                onClick={() => handleSelectAthlete(u)}
                aria-label={`${u.name}, ${u.positionLabel}`}
              >
                <img src={pimg} width={36} height={33} alt="" />
                <span>
                  <b className="nm">
                    {u.name}
                    {u.isCaptain ? ' ©' : ''}
                  </b>
                  <i className="ps" style={{ fontStyle: 'normal' }}>
                    {u.positionLabel}
                  </i>
                  <span className={`oc-seg ${u.stamina <= 2 ? 'low' : ''}`}>
                    <i style={{ width: `${(u.stamina / 8) * 100}%` }} />
                  </span>
                </span>
                {ord ? <b className="on">{ord.orderIndex}</b> : null}
              </button>
            );
          })}
        </div>

        <div className="oc-railt" style={{ left: 1792 }}>
          RIVAIS
        </div>
        <div className="oc-rail" style={{ left: 1792 }}>
          {awayStarters.map((u) => {
            const { pimg } = getChibiSprite(u, match);
            return (
              <div key={u.id} className="oc-ri mute">
                <img src={pimg} width={36} height={31} alt="" />
                <span>
                  <b className="nm">
                    {u.name}
                    {u.isCaptain ? ' ©' : ''}
                  </b>
                  <i className="ps" style={{ fontStyle: 'normal' }}>
                    {u.positionLabel}
                  </i>
                  <span className={`oc-seg ${u.stamina <= 2 ? 'low' : ''}`}>
                    <i style={{ width: `${(u.stamina / 8) * 100}%` }} />
                  </span>
                </span>
              </div>
            );
          })}
        </div>

        {/* JANELA 1: COMANDOS */}
        <div className={`oc-win oc-cmdw ${lockCls}`}>
          <div className="oc-wt">{isFutureReceiver ? 'COMANDOS · ⚡ 1º TOQUE' : 'COMANDOS'}</div>
          {showList && menu === 'cmd' ? (
            <>
              <button
                className="oc-ci"
                onClick={() => handleMenuPick('MOVE')}
                onMouseEnter={() => setHoverCmd('MOVE')}
                onMouseLeave={() => setHoverCmd(null)}
              >
                <i className="cur">▶</i>
                <b>1</b>
                <span>MOVER</span>
                <em />
              </button>
              <button
                className={`oc-ci ${!isCarrier ? 'dis' : ''}`}
                onClick={() => handleMenuPick('PASS_MENU')}
                onMouseEnter={() => setHoverCmd('PASS')}
                onMouseLeave={() => setHoverCmd(null)}
              >
                <i className="cur">▶</i>
                <b>2</b>
                <span>PASSAR / LOB</span>
                <em>▸</em>
              </button>
              <button
                className={`oc-ci ${!isCarrier ? 'dis' : ''}`}
                onClick={() => handleMenuPick('SHOOT')}
                onMouseEnter={() => setHoverCmd('SHOOT')}
                onMouseLeave={() => setHoverCmd(null)}
              >
                <i className="cur">▶</i>
                <b>3</b>
                <span>CHUTAR</span>
                {isCarrier ? <span className="pc">{shotPreview.chancePercent}%</span> : <em />}
              </button>
              <button
                className="oc-ci"
                onClick={() => handleMenuPick('TECH')}
                onMouseEnter={() => setHoverCmd('TECH')}
                onMouseLeave={() => setHoverCmd(null)}
              >
                <i className="cur">▶</i>
                <b>4</b>
                <span>HISSATSU</span>
                <em>▸</em>
              </button>
              <button
                className="oc-ci"
                onClick={() => handleMenuPick('DEF')}
                onMouseEnter={() => setHoverCmd('DEF')}
                onMouseLeave={() => setHoverCmd(null)}
              >
                <i className="cur">▶</i>
                <b>5</b>
                <span>DUELO 1v1</span>
                <em>▸</em>
              </button>
              <button
                className="oc-ci"
                onClick={() => handleMenuPick('HOLD')}
                onMouseEnter={() => setHoverCmd('HOLD')}
                onMouseLeave={() => setHoverCmd(null)}
              >
                <i className="cur">▶</i>
                <b>6</b>
                <span>SEGURAR</span>
                <em>+3 Esp</em>
              </button>
            </>
          ) : null}

          {showList && menu === 'pass' ? (
            <>
              <button
                className={`oc-ci ${!isCarrier ? 'dis' : ''}`}
                onClick={() => handleMenuPick('PASS')}
                onMouseEnter={() => setHoverCmd('PASS')}
                onMouseLeave={() => setHoverCmd(null)}
              >
                <i className="cur">▶</i>
                <b>1</b>
                <span>PASSE RASTEIRO</span>
                <em>8 tiles · 90%</em>
              </button>
              <button
                className={`oc-ci ${!isCarrier ? 'dis' : ''}`}
                onClick={() => handleMenuPick('LOB')}
                onMouseEnter={() => setHoverCmd('LOB')}
                onMouseLeave={() => setHoverCmd(null)}
              >
                <i className="cur">▶</i>
                <b>2</b>
                <span>LANÇAR (LOB)</span>
                <em>11 tiles · alto</em>
              </button>
              <button className="oc-ci" onClick={() => handleMenuPick('BACK')}>
                <i className="cur">▶</i>
                <b>‹</b>
                <span>VOLTAR</span>
                <em />
              </button>
            </>
          ) : null}

          {showList && menu === 'def' ? (
            <>
              <button
                className={`oc-ci ${isCarrier ? 'dis' : ''}`}
                onClick={() => handleMenuPick('TACKLE')}
                onMouseEnter={() => setHoverCmd('TACKLE')}
                onMouseLeave={() => setHoverCmd(null)}
              >
                <i className="cur">▶</i>
                <b>1</b>
                <span>DESARMAR</span>
                <em>sem bola · DEF</em>
              </button>
              <button
                className={`oc-ci ${!isCarrier ? 'dis' : ''}`}
                onClick={() => handleMenuPick('GO_AT')}
                onMouseEnter={() => setHoverCmd('GO_AT')}
                onMouseLeave={() => setHoverCmd(null)}
              >
                <i className="cur">▶</i>
                <b>2</b>
                <span>ENFRENTAR</span>
                <em>com bola · DRI</em>
              </button>
              <button className="oc-ci" onClick={() => handleMenuPick('BACK')}>
                <i className="cur">▶</i>
                <b>‹</b>
                <span>VOLTAR</span>
                <em />
              </button>
            </>
          ) : null}

          {showList && menu === 'tech' ? (
            <>
              {sel.hissatsus.map((h, i) => {
                const bad =
                  h.spiritCost > freeSpirit ||
                  sel.stamina < h.staminaCost ||
                  h.remainingCooldown > 0 ||
                  (h.category === 'CH' && !isCarrier && !h.supportsChainShot);
                return (
                  <button
                    key={h.hissatsuId}
                    className={`oc-ci ${bad ? 'dis' : ''}`}
                    onClick={() => handlePickHissatsu(h)}
                    onMouseEnter={() => setHoverHissId(h.hissatsuId)}
                    onMouseLeave={() => setHoverHissId(null)}
                  >
                    <i className="cur">▶</i>
                    <b>{i + 1}</b>
                    <span>{h.name.toUpperCase()}</span>
                    <em>Esp {h.spiritCost}</em>
                  </button>
                );
              })}
              <button className="oc-ci" onClick={() => handleMenuPick('BACK')}>
                <i className="cur">▶</i>
                <b>‹</b>
                <span>VOLTAR</span>
                <em />
              </button>
            </>
          ) : null}

          {showMode && pickingMode ? (
            <div className="oc-modebox">
              <div className="oc-mk">{modeDescriptions[pickingMode]?.[0]}</div>
              <div className="oc-mt">{modeDescriptions[pickingMode]?.[1]}</div>
              {pickingMode === 'MOVE' ? (
                <button className={`oc-tg ${s.useSprint ? 'on' : ''}`} onClick={s.toggleSprint}>
                  Arrancada +1 casa
                </button>
              ) : null}
              <button
                className="oc-ci"
                onClick={() => {
                  setPickingMode(null);
                  setMenu('cmd');
                  s.setActionMode('MOVE', null);
                }}
              >
                <i className="cur">▶</i>
                <b>✕</b>
                <span>CANCELAR</span>
                <em />
              </button>
            </div>
          ) : null}

          {!showList && !showMode ? (
            <div className="oc-hintbox">
              <div>
                <b>Sua vez!</b>
                Toque em um atleta do seu time para dar uma ordem.
              </div>
            </div>
          ) : null}
        </div>

        {/* JANELA 2: ATLETA */}
        <div className={`oc-win oc-athw ${lockCls}`}>
          <div className="oc-wt">ATLETA</div>
          <div className="oc-port" style={{ ['--ring' as string]: selElem.color }}>
            <img src={selSprite.pimg} width={94} height={85} alt={sel.name} />
          </div>
          <div>
            <div className="oc-aname">
              {sel.name}
              {sel.isCaptain ? <b className="oc-cap">©</b> : null}
            </div>
            <div className="oc-tags">
              <span className="oc-tag">{sel.positionLabel}</span>
              <span className="oc-tag" style={{ background: selElem.color, color: '#08101f' }}>
                {selElem.label}
              </span>
            </div>
          </div>
          <div className="oc-stats">
            {selStats.map((st) => (
              <div key={st.l} className="oc-st">
                <span>{st.l}</span>
                <span className="oc-bar">
                  <i style={{ width: st.w }} />
                </span>
                <em>{st.v}</em>
              </div>
            ))}
          </div>
          <div className="oc-fol">
            <span>FÔLEGO</span>
            <span className={`oc-seg ${sel.stamina <= 2 ? 'low' : ''}`}>
              <i style={{ width: `${(sel.stamina / 8) * 100}%` }} />
            </span>
            <span style={{ color: '#fff', fontSize: 14 }}>{sel.stamina}/8</span>
          </div>
        </div>

        {/* JANELA 3: PLANO SECRETO · 4 PA */}
        <div className="oc-win oc-planw">
          <div className="oc-wt">PLANO SECRETO · 4 PA</div>
          <div className="oc-slots">
            {[0, 1, 2, 3].map((idx) => {
              const o = plannedOrders[idx];
              if (!o) {
                return (
                  <div key={idx} className="oc-slot">
                    <span>Ação {idx + 1} livre</span>
                  </div>
                );
              }
              const actor = match.units.find((u) => u.id === o.actorId);
              const target = match.units.find((u) => u.id === o.targetUnitId);
              return (
                <div key={idx} className="oc-slot f">
                  <b className="oc-sn">{idx + 1}</b>
                  <div className="oc-sx">
                    <strong>{actor?.name ?? '?'}</strong>
                    <span>{orderSummary(o.type, o.hissatsuId, target?.name)}</span>
                  </div>
                  <button
                    className="oc-rm2"
                    onClick={() => s.removeOrderAt(idx)}
                    aria-label={`Remover ordem ${idx + 1}`}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </button>
                </div>
              );
            })}
          </div>

          <div className="oc-pr">
            <div>
              <div className="oc-spl">
                <span>ESPÍRITO</span>
                <b>{myTeam.teamSpirit}/30</b>
                <em>
                  {reservedSpirit > 0
                    ? `−${reservedSpirit} reservado`
                    : gainSpirit > 0
                      ? `+${gainSpirit} ao segurar`
                      : ''}
                </em>
              </div>
              <div className="oc-spbar">
                <i style={{ left: 0, width: spiritPct(freeSpirit), background: '#ffc93c' }} />
                <i
                  style={{
                    left: spiritPct(freeSpirit),
                    width: spiritPct(reservedSpirit),
                    background: '#ff7a3c',
                  }}
                />
                <i
                  style={{
                    left: spiritPct(myTeam.teamSpirit),
                    width: spiritPct(gainSpirit),
                    background: '#4ade80',
                  }}
                />
              </div>
            </div>
            <button
              className="oc-lock"
              disabled={isResolving || Boolean(s.pvp?.waitingForOpponent) || match.phase === 'FINISHED' || match.phase === 'HALFTIME'}
              onClick={() => void s.commitPlan()}
            >
              {isResolving
                ? 'RESOLVENDO…'
                : s.pvp?.waitingForOpponent
                  ? 'AGUARDANDO…'
                  : '★ TRAVAR'}
              <small>
                {isResolving ? 'aguarde' : `PLANO · ${plannedOrders.length}/4 PA`}
              </small>
            </button>
          </div>
        </div>

        {/* CUT-IN DIAGONAL ESTILO ANIME (hover em Hissatsu + resolução) */}
        {cutinData ? (
          <div className="oc-cutin">
            <div className="bg" style={{ backgroundImage: `url(${cutinData.img})` }} />
            <div className="sh" />
            <div className="who" style={{ ['--ring' as string]: cutinData.ring }}>
              <img src={cutinData.pimg} width={200} height={181} alt="" />
            </div>
            <div className="tx">
              <span className="tag">{cutinData.tag}</span>
              <div className="nm">{cutinData.name}</div>
              <div className="meta">
                <span className="oc-cost" style={{ color: cutinData.catColor }}>
                  {cutinData.elLabel}
                </span>
                {cutinData.sp > 0 ? <span className="oc-cost sp">Esp {cutinData.sp}</span> : null}
                {cutinData.sta > 0 ? <span className="oc-cost sta">Fôl {cutinData.sta}</span> : null}
                <span className={`oc-cost ${cutinData.stCls}`}>{cutinData.stTxt}</span>
              </div>
            </div>
            <div className="pw">
              <small>{cutinData.pwSub}</small>
              {cutinData.pw}
            </div>
          </div>
        ) : null}

        {/* Barra de dica em Puzzles Táticos */}
        {s.activePuzzle && !isResolving && !s.puzzleResult ? (
          <div className="oc-hud oc-toast" style={{ top: 774, borderColor: '#c084fc' }}>
            <span className="k" style={{ background: '#c084fc' }}>
              PUZZLE
            </span>
            <span>
              {s.activePuzzle.objective} · Dica: {s.activePuzzle.hint}
            </span>
          </div>
        ) : null}

        {/* POPOVER SOB DEMANDA: TÁTICA DO TIME */}
        {panelTac ? (
          <aside className="oc-win oc-pop">
            <div className="oc-wt">TÁTICA DO TIME</div>
            <div className="oc-lab">POSTURA</div>
            <div className="oc-opt">
              {STANCES.map((st) => (
                <button
                  key={st.id}
                  className={`oc-chip ${(s.pendingStance ?? myTeam.stance) === st.id ? 'on' : ''}`}
                  onClick={() => s.setPendingStance(st.id)}
                >
                  {st.label}
                </button>
              ))}
            </div>
            <div className="oc-lab">FORMAÇÃO</div>
            <div className="oc-opt">
              {FORMS.map((f) => (
                <button
                  key={f}
                  className={`oc-chip ${(s.pendingFormation ?? myTeam.formation) === f ? 'on' : ''}`}
                  onClick={() => s.setPendingFormation(f)}
                >
                  {f}
                </button>
              ))}
            </div>
            <div className="oc-lab">
              GOLEIRO · HISSATSU CONDICIONAL (CUSTO ZERO SE NÃO DISPARAR)
            </div>
            <div className="oc-opt">
              {myGk?.hissatsus.map((h) => (
                <button
                  key={h.hissatsuId}
                  className={`oc-chip ${s.conditionalDefense?.hissatsuId === h.hissatsuId ? 'on' : ''}`}
                  disabled={h.remainingCooldown > 0}
                  onClick={() =>
                    s.setConditionalDefense(
                      h.hissatsuId,
                      s.conditionalDefense?.triggerRule ?? 'HISSATSU_ONLY'
                    )
                  }
                >
                  {h.name} (Esp {h.spiritCost})
                </button>
              ))}
            </div>
            <div className="oc-opt">
              {GK_RULES.map((r) => {
                const isOn =
                  r.id === 'OFF'
                    ? !s.conditionalDefense
                    : s.conditionalDefense?.triggerRule === r.id;
                return (
                  <button
                    key={r.id}
                    className={`oc-chip ${isOn ? 'on' : ''}`}
                    onClick={() => {
                      if (r.id === 'OFF') s.setConditionalDefense(null);
                      else if (myGk?.hissatsus[0]) {
                        s.setConditionalDefense(
                          s.conditionalDefense?.hissatsuId ?? myGk.hissatsus[0].hissatsuId,
                          r.id
                        );
                      }
                    }}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
            <div className="oc-lab">TÁTICA ESPECIAL</div>
            <button
              className="oc-chip"
              style={{ height: 42, textAlign: 'left' }}
              disabled={tacticDisabled}
              onClick={() => {
                s.orderTeamTactic();
                setPanelTac(false);
              }}
            >
              {activeTacticMeta.name} ·{' '}
              {myTeam.teamTacticUsed
                ? 'já usada'
                : freeSpirit < TEAM_TACTIC_SPIRIT_COST
                  ? `faltam ${TEAM_TACTIC_SPIRIT_COST - freeSpirit} Esp`
                  : `${TEAM_TACTIC_SPIRIT_COST} Esp + 1 PA`}
            </button>
            <div className="oc-lab">RESERVAS ({myTeam.substitutionsLeft}/3 SUB)</div>
            <div className="oc-opt">
              {myBench.map((sub) => (
                <button
                  key={sub.id}
                  className="oc-chip"
                  disabled={sel.role === 'GK' || myTeam.substitutionsLeft <= 0}
                  onClick={() => {
                    s.orderSubstitution(sel.id, sub.id);
                    setPanelTac(false);
                  }}
                >
                  {sub.name} ({sub.positionLabel})
                </button>
              ))}
            </div>
            <div className="oc-lab">VELOCIDADE & ACESSIBILIDADE</div>
            <div className="oc-opt">
              {(['normal', 'fast', 'competitive'] as SpeedMode[]).map((sp) => (
                <button
                  key={sp}
                  className={`oc-chip ${s.speedMode === sp ? 'on' : ''}`}
                  onClick={() => s.setSpeedMode(sp)}
                >
                  {sp === 'normal' ? 'Normal' : sp === 'fast' ? 'Rápido' : 'Comp.'}
                </button>
              ))}
              <select
                className="oc-chip"
                value={s.colorblindMode}
                onChange={(e) => s.setColorblindMode(e.target.value as ColorblindMode)}
                aria-label="Preset de daltonismo"
              >
                <option value="none">Cores Padrão</option>
                <option value="protanopia">Protanopia</option>
                <option value="deuteranopia">Deuteranopia</option>
                <option value="tritanopia">Tritanopia</option>
              </select>
            </div>
            <div className="oc-lab">
              ✨ LABORATÓRIO VFX ({HANDOFF_PERSONAGENS.length} PERS. · {HANDOFF_HABILIDADES.length} HAB.)
            </div>
            <div className="oc-vfx-lab">
              <div className="oc-vfx-row">
                <select
                  className="oc-vfx-select"
                  value={vfxCharId}
                  onChange={(e) => {
                    const nextCharId = e.target.value;
                    setVfxCharId(nextCharId);
                    const ch = nextCharId ? HANDOFF_PERSONAGEM_BY_ID[nextCharId] : null;
                    if (ch?.habilidades[0]) setVfxSkillId(ch.habilidades[0]);
                  }}
                  aria-label="Filtrar por personagem"
                >
                  <option value="">Todos os {HANDOFF_PERSONAGENS.length} personagens</option>
                  {HANDOFF_PERSONAGENS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome} ({p.habilidades.length})
                    </option>
                  ))}
                </select>
                <input
                  className="oc-vfx-input"
                  type="text"
                  value={vfxSearch}
                  onChange={(e) => setVfxSearch(e.target.value)}
                  placeholder="Buscar habilidade..."
                  aria-label="Buscar habilidade"
                  style={{ maxWidth: 145 }}
                />
              </div>
              <div className="oc-vfx-row">
                <select
                  className="oc-vfx-select"
                  value={vfxSkillId}
                  onChange={(e) => setVfxSkillId(e.target.value)}
                  aria-label="Escolher habilidade VFX"
                >
                  {filteredLabSkills.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.nome} [{h.elemento} · {h.efeito.arq}]
                    </option>
                  ))}
                </select>
                <button
                  className={`oc-chip vfx ${vfxSlow ? 'on' : ''}`}
                  onClick={() => setVfxSlow((prev) => !prev)}
                  title="Câmera lenta 0.5x"
                >
                  0.5x
                </button>
                <button
                  className="oc-chip vfx on"
                  onClick={() => {
                    const chosen =
                      HANDOFF_HABILIDADE_BY_ID[vfxSkillId] ?? filteredLabSkills[0];
                    if (!chosen) return;
                    const isDef = chosen.tipos.includes('Defensiva');
                    const enemyFwd =
                      match.units.find((u) => u.side === enemySide && !u.onBench && u.coord && u.role === 'FW') ??
                      match.units.find((u) => u.side === enemySide && !u.onBench && u.coord);
                    const enemyGk = match.units.find(
                      (u) => u.side === enemySide && u.role === 'GK' && !u.onBench && u.coord
                    );
                    const oppGoal = getGoalCenter(enemySide);
                    const selCoord = sel.coord ?? { x: 7, y: 4 };
                    const selPt = gridCenter(selCoord.x, selCoord.y);
                    const enemyGkPt = enemyGk?.coord
                      ? gridCenter(enemyGk.coord.x, enemyGk.coord.y)
                      : gridCenter(oppGoal.x, oppGoal.y);
                    const enemyFwdPt = enemyFwd?.coord
                      ? gridCenter(enemyFwd.coord.x, enemyFwd.coord.y)
                      : gridCenter(9, 4);

                    // Convenção LEIA-ME.md:
                    // Defensiva: S = atacante (origem da bola), T = defensor que usa a habilidade
                    // Ofensiva/Drible/Passe: S = executor, T = alvo/goleiro
                    const srcUnit = isDef ? enemyFwd : sel;
                    const tgtUnit = isDef ? sel : enemyGk;
                    const S = isDef
                      ? { x: enemyFwdPt.x, y: enemyFwdPt.y - 28 }
                      : { x: selPt.x, y: selPt.y - 28 };
                    const T = isDef
                      ? { x: selPt.x, y: selPt.y - 28 }
                      : { x: enemyGkPt.x, y: enemyGkPt.y - 28 };

                    vfxNonceRef.current += 1;
                    setPanelTac(false);
                    setVfxTrigger({
                      nonce: vfxNonceRef.current,
                      skillSpec: chosen.efeito,
                      S,
                      T,
                      sourceUnitId: srcUnit?.id,
                      targetUnitId: tgtUnit?.id,
                      sourceSpriteUrl: srcUnit ? getChibiSprite(srcUnit, match).img : undefined,
                      targetSpriteUrl: tgtUnit ? getChibiSprite(tgtUnit, match).img : undefined,
                      slow: vfxSlow,
                    });
                  }}
                >
                  ▶ Disparar
                </button>
              </div>
              <div className="oc-opt">
                {ICONIC_SKILL_IDS.map((sid) => {
                  const h = HANDOFF_HABILIDADE_BY_ID[sid];
                  if (!h) return null;
                  return (
                    <button
                      key={sid}
                      className="oc-chip vfx"
                      onClick={() => {
                        setVfxSkillId(sid);
                        const isDef = h.tipos.includes('Defensiva');
                        const enemyFwd =
                          match.units.find((u) => u.side === enemySide && !u.onBench && u.coord && u.role === 'FW') ??
                          match.units.find((u) => u.side === enemySide && !u.onBench && u.coord);
                        const enemyGk = match.units.find(
                          (u) => u.side === enemySide && u.role === 'GK' && !u.onBench && u.coord
                        );
                        const oppGoal = getGoalCenter(enemySide);
                        const selCoord = sel.coord ?? { x: 7, y: 4 };
                        const selPt = gridCenter(selCoord.x, selCoord.y);
                        const enemyGkPt = enemyGk?.coord
                          ? gridCenter(enemyGk.coord.x, enemyGk.coord.y)
                          : gridCenter(oppGoal.x, oppGoal.y);
                        const enemyFwdPt = enemyFwd?.coord
                          ? gridCenter(enemyFwd.coord.x, enemyFwd.coord.y)
                          : gridCenter(9, 4);

                        const srcUnit = isDef ? enemyFwd : sel;
                        const tgtUnit = isDef ? sel : enemyGk;
                        const S = isDef
                          ? { x: enemyFwdPt.x, y: enemyFwdPt.y - 28 }
                          : { x: selPt.x, y: selPt.y - 28 };
                        const T = isDef
                          ? { x: selPt.x, y: selPt.y - 28 }
                          : { x: enemyGkPt.x, y: enemyGkPt.y - 28 };

                        vfxNonceRef.current += 1;
                        setPanelTac(false);
                        setVfxTrigger({
                          nonce: vfxNonceRef.current,
                          skillSpec: h.efeito,
                          S,
                          T,
                          sourceUnitId: srcUnit?.id,
                          targetUnitId: tgtUnit?.id,
                          sourceSpriteUrl: srcUnit ? getChibiSprite(srcUnit, match).img : undefined,
                          targetSpriteUrl: tgtUnit ? getChibiSprite(tgtUnit, match).img : undefined,
                          slow: vfxSlow,
                        });
                      }}
                    >
                      {h.nome}
                    </button>
                  );
                })}
              </div>
              <div className="oc-lab">PRESETS BASE (12)</div>
              <div className="oc-opt">
                {ALL_VFX_PRESETS.map((presetId: VfxPresetId) => (
                  <button
                    key={presetId}
                    className="oc-chip vfx"
                    onClick={() => {
                      const srcCoord = sel.coord ?? { x: 7, y: 4 };
                      const srcGp = gridCenter(srcCoord.x, srcCoord.y);
                      const oppGoal = getGoalCenter(enemySide);
                      const enemyGk = match.units.find(
                        (u) => u.side === enemySide && u.role === 'GK' && !u.onBench && u.coord
                      );
                      const dstGp = enemyGk?.coord
                        ? gridCenter(enemyGk.coord.x, enemyGk.coord.y)
                        : gridCenter(oppGoal.x, oppGoal.y);
                      vfxNonceRef.current += 1;
                      setPanelTac(false);
                      setVfxTrigger({
                        nonce: vfxNonceRef.current,
                        id: presetId,
                        S: { x: srcGp.x, y: srcGp.y - 28 },
                        T: { x: dstGp.x, y: dstGp.y - 28 },
                        sourceUnitId: sel.id,
                        targetUnitId: enemyGk?.id,
                        sourceSpriteUrl: getChibiSprite(sel, match).img,
                        targetSpriteUrl: enemyGk ? getChibiSprite(enemyGk, match).img : undefined,
                        slow: vfxSlow,
                      });
                    }}
                  >
                    {presetId}
                  </button>
                ))}
              </div>
            </div>
          </aside>
        ) : null}

        {/* Overlay VFX PixiJS v8 (1920x1080 transparente) */}
        <VfxStageOverlay
          trigger={vfxTrigger}
          onShake={handleVfxShake}
          onHit={handleVfxHit}
        />

        {/* LOBBY PvP (2 JOGADORES NA SALA + DRAFT JUNTOS / INICIAR PARTIDA) */}
        {s.pvp && s.pvp.lobbyOpen ? (() => {
          const pvp = s.pvp;
          const myLobbySeat = localSide === 'home' ? pvp.homePlayer : pvp.awayPlayer;
          const bothInRoom = Boolean(pvp.homePlayer && pvp.awayPlayer);
          const isDraftMode = pvp.roomMode === 'draft';
          const bothDrafted = Boolean(pvp.homePlayer?.draftSubmitted && pvp.awayPlayer?.draftSubmitted);
          const needDraft = isDraftMode && !bothDrafted;
          const iAmReady = Boolean(myLobbySeat?.readyToStart);
          const inviteUrl =
            typeof window !== 'undefined'
              ? `${window.location.origin}/?sala=${encodeURIComponent(pvp.roomCode)}`
              : '';
          return (
            <div className="modal-overlay" style={{ zIndex: 980 }}>
              <div className="modal-card" style={{ maxWidth: 680, width: '92%' }}>
                <h2 className="oc-px" style={{ margin: '0 0 6px', color: '#ffd24a', fontSize: 30 }}>
                  SALA PvP · {pvp.roomCode} {isDraftMode ? '· DRAFT' : ''}
                </h2>
                <p style={{ margin: '0 0 16px', fontSize: 15, color: '#b7c8ee' }}>
                  {pvp.error
                    ? pvp.error
                    : !bothInRoom
                      ? 'Aguardando o 2º jogador entrar na sala. Envie o código ou link abaixo:'
                      : needDraft
                        ? myLobbySeat?.draftSubmitted
                          ? 'Seu Draft está pronto! Aguardando o oponente concluir as 14 escolhas...'
                          : 'Os 2 jogadores estão na sala! Clique em INICIAR DRAFT JUNTOS para sortear os elencos (mesma quantidade de Tiers S/A/B/C).'
                        : 'Os 2 times estão prontos! Ambos devem clicar em INICIAR PARTIDA.'}
                </p>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr auto 1fr',
                    gap: 12,
                    alignItems: 'center',
                    marginBottom: 18,
                  }}
                >
                  {/* Jogador 1 (Casa) */}
                  <div
                    style={{
                      padding: 14,
                      borderRadius: 10,
                      background: 'rgba(217, 56, 46, 0.16)',
                      border: `2px solid ${pvp.homePlayer?.readyToStart || pvp.homePlayer?.draftSubmitted ? '#4ade80' : 'rgba(255,210,74,0.45)'}`,
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ fontSize: 11, fontWeight: 800, color: '#ff9b95' }}>
                      CASA (JOGADOR 1) {localSide === 'home' ? '· VOCÊ' : ''}
                    </div>
                    <div style={{ fontSize: 18, fontWeight: 800, color: '#fff', marginTop: 4 }}>
                      {pvp.homePlayer ? pvp.homePlayer.displayName : 'Aguardando...'}
                    </div>
                    <div style={{ fontSize: 12, color: '#cbd5e1', marginTop: 2 }}>
                      {pvp.homePlayer ? pvp.homePlayer.squadLabel : 'Vaga aberta'}
                    </div>
                    <div
                      style={{
                        marginTop: 8,
                        fontSize: 12,
                        fontWeight: 800,
                        color: pvp.homePlayer?.readyToStart ? '#4ade80' : '#ffd24a',
                      }}
                    >
                      {pvp.homePlayer
                        ? pvp.homePlayer.readyToStart
                          ? '✓ PRONTO PARA JOGAR'
                          : isDraftMode && pvp.homePlayer.draftSubmitted
                            ? '✓ Draft concluído'
                            : '● Conectado'
                        : '○ Vazio'}
                    </div>
                  </div>

                  <div className="oc-px" style={{ fontSize: 22, color: '#ffd24a' }}>
                    VS
                  </div>

                  {/* Jogador 2 (Visitante) */}
                  <div
                    style={{
                      padding: 14,
                      borderRadius: 10,
                      background: 'rgba(43, 102, 200, 0.2)',
                      border: `2px solid ${pvp.awayPlayer?.readyToStart || pvp.awayPlayer?.draftSubmitted ? '#4ade80' : 'rgba(147,197,253,0.45)'}`,
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ fontSize: 11, fontWeight: 800, color: '#93c5fd' }}>
                      VISITANTE (JOGADOR 2) {localSide === 'away' ? '· VOCÊ' : ''}
                    </div>
                    <div style={{ fontSize: 18, fontWeight: 800, color: '#fff', marginTop: 4 }}>
                      {pvp.awayPlayer ? pvp.awayPlayer.displayName : 'Aguardando entrar...'}
                    </div>
                    <div style={{ fontSize: 12, color: '#cbd5e1', marginTop: 2 }}>
                      {pvp.awayPlayer ? pvp.awayPlayer.squadLabel : 'Envie o link de convite'}
                    </div>
                    <div
                      style={{
                        marginTop: 8,
                        fontSize: 12,
                        fontWeight: 800,
                        color: pvp.awayPlayer?.readyToStart ? '#4ade80' : pvp.awayPlayer ? '#ffd24a' : '#94a3b8',
                      }}
                    >
                      {pvp.awayPlayer
                        ? pvp.awayPlayer.readyToStart
                          ? '✓ PRONTO PARA JOGAR'
                          : isDraftMode && pvp.awayPlayer.draftSubmitted
                            ? '✓ Draft concluído'
                            : '● Conectado'
                        : '○ Aguardando...'}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
                  <button
                    className="oc-chip"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(inviteUrl);
                        setReplayCopied(true);
                        window.setTimeout(() => setReplayCopied(false), 2000);
                      } catch {
                        // ignore
                      }
                    }}
                  >
                    {replayCopied ? '✓ Link copiado!' : '📋 Copiar Link de Convite'}
                  </button>
                  {needDraft ? (
                    <button
                      className="oc-chip on"
                      disabled={!bothInRoom || Boolean(myLobbySeat?.draftSubmitted) || !pvp.connected}
                      style={{
                        background:
                          bothInRoom && !myLobbySeat?.draftSubmitted
                            ? 'linear-gradient(180deg,#ffd24a,#ff9d1a)'
                            : undefined,
                        color: bothInRoom && !myLobbySeat?.draftSubmitted ? '#1c1200' : undefined,
                        fontWeight: 900,
                        opacity: !bothInRoom || myLobbySeat?.draftSubmitted ? 0.65 : 1,
                      }}
                      onClick={s.startPvpDraft}
                    >
                      {myLobbySeat?.draftSubmitted
                        ? '✓ Draft enviado! Aguardando rival...'
                        : bothInRoom
                          ? '⚡ INICIAR DRAFT JUNTOS'
                          : 'Aguardando 2º jogador...'}
                    </button>
                  ) : (
                    <button
                      className="oc-chip on"
                      disabled={!bothInRoom || iAmReady || !pvp.connected}
                      style={{
                        background: bothInRoom && !iAmReady ? 'linear-gradient(180deg,#ffd24a,#ff9d1a)' : undefined,
                        color: bothInRoom && !iAmReady ? '#1c1200' : undefined,
                        fontWeight: 900,
                        opacity: !bothInRoom || iAmReady ? 0.65 : 1,
                      }}
                      onClick={s.confirmPvpStart}
                    >
                      {iAmReady
                        ? '✓ PRONTO! Aguardando oponente...'
                        : bothInRoom
                          ? '★ INICIAR PARTIDA'
                          : 'Aguardando 2º jogador...'}
                    </button>
                  )}
                  <button className="oc-chip" onClick={s.openSetupScreen}>
                    ← Sair da Sala
                  </button>
                </div>
              </div>
            </div>
          );
        })() : null}

        {/* MODAIS DE INTERVALO / FIM DE JOGO / PUZZLE */}
        {match.phase === 'HALFTIME' && !isResolving ? (
          <div className="modal-overlay">
            <div className="modal-card">
              <h2 className="oc-px" style={{ margin: '0 0 8px', color: '#ffd24a', fontSize: 32 }}>
                INTERVALO (45')
              </h2>
              <p style={{ margin: '0 0 14px', fontSize: 16, color: '#d6e0fa' }}>
                {match.teams.home.displayName} {match.teams.home.score} x {match.teams.away.score}{' '}
                {match.teams.away.displayName}
                <br />
                Todos os titulares recuperaram +3 Fôlego.
              </p>
              <button className="oc-lock" style={{ width: '100%', height: 64 }} onClick={s.resumeFromHalftime}>
                INICIAR 2º TEMPO
              </button>
            </div>
          </div>
        ) : null}

        {match.phase === 'FINISHED' && !isResolving && !s.activePuzzle ? (
          <div className="modal-overlay">
            <div className="modal-card">
              <h2 className="oc-px" style={{ margin: '0 0 6px', color: '#ffd24a', fontSize: 34 }}>
                FIM DE JOGO!
              </h2>
              <div className="oc-px" style={{ fontSize: 44, fontWeight: 700, margin: '8px 0' }}>
                {match.teams.home.score} - {match.teams.away.score}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {s.miniCup && match.winner === 'home' && s.miniCup.stageIndex < 2 ? (
                  <button className="oc-lock" style={{ height: 64 }} onClick={s.advanceMiniCup}>
                    AVANÇAR NA COPA
                  </button>
                ) : (
                  <button
                    className="oc-lock"
                    style={{ height: 64 }}
                    onClick={() => s.startNewMatch({ keepCup: Boolean(s.miniCup) })}
                  >
                    JOGAR NOVAMENTE
                  </button>
                )}
                <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
                  <button className="oc-chip" onClick={() => void copyReplayJson()}>
                    {replayCopied ? '✓ Replay Copiado!' : '📋 Copiar Replay JSON'}
                  </button>
                  <button className="oc-chip" onClick={s.openSetupScreen}>
                    Menu Principal
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {s.activePuzzle && s.puzzleResult && !isResolving ? (
          <div className="modal-overlay">
            <div className="modal-card">
              <h2
                className="oc-px"
                style={{
                  margin: '0 0 8px',
                  fontSize: 32,
                  color: s.puzzleResult === 'won' ? '#4ade80' : '#ff8b85',
                }}
              >
                {s.puzzleResult === 'won' ? 'PUZZLE RESOLVIDO!' : 'TENTE NOVAMENTE!'}
              </h2>
              <p style={{ fontSize: 15, color: '#d6e0fa', margin: '0 0 14px' }}>
                {s.puzzleResult === 'won' ? s.activePuzzle.description : `Dica: ${s.activePuzzle.hint}`}
              </p>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
                <button className="oc-chip on" onClick={() => s.startPuzzle(s.activePuzzle!.id)}>
                  Repetir Puzzle
                </button>
                <button className="oc-chip" onClick={s.openSetupScreen}>
                  Menu Principal
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
