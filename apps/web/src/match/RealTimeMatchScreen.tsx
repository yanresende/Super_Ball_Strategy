import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DRAFT_CHARACTER_BY_ID,
  ELEMENT_META,
  FLY_ARCHETYPE_META,
  GRID_WIDTH,
  RT_FATIGUE_THRESHOLD_PCT,
  RT_TOTAL_DURATION_SEC,
  activateHissatsuCard,
  canActivateHissatsuCardNow,
  createRealTimeMatch,
  formatMatchClock,
  performQuickSub,
  resolveSlowMoDecision,
  resumeFromHalftime,
  setLiveFormation,
  setLivePosture,
  stepRealTimeMatch,
  type FormationType,
  type LivePosture,
  type RallyPhase,
  type RealTimeMatchState,
} from '@raio-tatico/shared-engine';
import { getHissatsuArtUrl } from '../art/hissatsuArt';
import { bgm } from '../audio/bgm';
import { sfx } from '../audio/sfx';
import { useGameStore } from '../store/gameStore';
import {
  PH,
  PW,
  STAGE_H,
  STAGE_W,
  THp,
  TWp,
  buildGoals3D,
  buildIslandGeometry,
  proj,
} from './camera3d';
import { getChibiSprite, subscribeModularSprites, type ChibiPose } from './chibiSprites';
import { VfxStageOverlay, type ActiveVfxTrigger } from '../vfx/VfxStageOverlay';
import { HANDOFF_HABILIDADE_BY_ID } from '../vfx/vfxSkills';
import type { VfxPresetId } from '../vfx/vfxPresets';
import './opcaoC.css';
import './realtimeMatch.css';

const RALLY_STEPS: Array<{ id: RallyPhase; label: string }> = [
  { id: 'BUILDUP', label: '1. Construção' },
  { id: 'INFILTRATION', label: '2. Infiltração' },
  { id: 'DECISIVE_PASS', label: '3. Passe' },
  { id: 'SHOT_CLASH', label: '4. Chute × Def' },
];

const POSTURE_OPTIONS: Array<{ id: LivePosture; label: string }> = [
  { id: 'high_press', label: '🔥 Pressão' },
  { id: 'balanced', label: '⚖️ Equilib.' },
  { id: 'counter', label: '⚡ Contra-Atq' },
];

const FORMATIONS: FormationType[] = ['4-3-3', '4-2-3-1', '3-5-2', '4-4-2'];

export function RealTimeMatchScreen() {
  const baseMatch = useGameStore((s) => s.match);
  const localSide = useGameStore((s) => s.localSide);
  const aiVsAi = useGameStore((s) => s.aiVsAi);
  const colorblindMode = useGameStore((s) => s.colorblindMode);
  const openSetupScreen = useGameStore((s) => s.openSetupScreen);
  const startNewMatch = useGameStore((s) => s.startNewMatch);
  const setMatchEngineMode = useGameStore((s) => s.setMatchEngineMode);
  const advanceMiniCup = useGameStore((s) => s.advanceMiniCup);
  const miniCup = useGameStore((s) => s.miniCup);

  const rtRef = useRef<RealTimeMatchState>(
    createRealTimeMatch(baseMatch, {
      localSide,
      aiVsAi,
      controlMode: aiVsAi ? 'auto' : 'manual',
      speed: 1,
    })
  );
  const [, setFrameTick] = useState(0);
  const [scale, setScale] = useState(1);
  const [benchOpen, setBenchOpen] = useState(false);
  const [bgmOn, setBgmOn] = useState(bgm.enabled);
  const [shaking, setShaking] = useState(false);
  const [vfxTrigger, setVfxTrigger] = useState<ActiveVfxTrigger | null>(null);
  const lastVfxNonceRef = useRef<number>(0);

  // Reinicia motor se o usuário iniciar nova partida
  const matchSeedKey = `${baseMatch.matchId}-${baseMatch.teams.home.displayName}-${baseMatch.teams.away.displayName}-${aiVsAi}`;
  useEffect(() => {
    rtRef.current = createRealTimeMatch(baseMatch, {
      localSide,
      aiVsAi,
      controlMode: aiVsAi ? 'auto' : 'manual',
      speed: 1,
    });
    lastVfxNonceRef.current = 0;
    setVfxTrigger(null);
    setFrameTick((t) => t + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchSeedKey]);

  // Escala responsiva 1920x1080
  useEffect(() => {
    const update = () => {
      setScale(Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H));
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  // Re-render quando sprites modulares carregam
  useEffect(() => {
    return subscribeModularSprites(() => setFrameTick((t) => t + 1));
  }, []);

  // Loop de tempo real (requestAnimationFrame ~30fps UI)
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const rt = rtRef.current;
      stepRealTimeMatch(rt, dt);

      // Sincronizar camada musical com Modo Despertar (TMA)
      const anyAwakening =
        rt.teams.home.awakeningRemainingSec > 0 || rt.teams.away.awakeningRemainingSec > 0;
      if (bgm.enabled) {
        bgm.setLayer(anyAwakening || rt.elapsedSec >= 150 ? 'climax' : 'heroic');
      }

      // Disparar PixiJS v8 VFX + SFX quando houver novo evento
      if (rt.lastVfxEvent && rt.lastVfxEvent.nonce !== lastVfxNonceRef.current) {
        const ev = rt.lastVfxEvent;
        lastVfxNonceRef.current = ev.nonce;
        const pFrom = proj((ev.from.x + 0.5) * TWp, (ev.from.y + 0.5) * THp);
        const pTo = proj((ev.to.x + 0.5) * TWp, (ev.to.y + 0.5) * THp);
        const handoff = ev.hissatsuId ? HANDOFF_HABILIDADE_BY_ID[ev.hissatsuId] : undefined;

        let presetId: VfxPresetId | undefined;
        if (!handoff) {
          if (ev.kind === 'GOAL') presetId = 'gol';
          else if (ev.outcome === 'PERFECT_BLOCK') presetId = 'guardiao';
          else if (ev.kind === 'AWAKENING') presetId = 'raio';
          else if (ev.kind === 'SHOT') presetId = 'fogo';
          else presetId = 'vento';
        }

        const srcUnit = ev.sourceUnitId ? rt.units[ev.sourceUnitId]?.unit : undefined;
        const tgtUnit = ev.targetUnitId ? rt.units[ev.targetUnitId]?.unit : undefined;

        setVfxTrigger({
          nonce: ev.nonce,
          id: presetId,
          skillSpec: handoff?.efeito,
          S: { x: pFrom.x, y: pFrom.y },
          T: { x: pTo.x, y: pTo.y },
          slow: ev.kind === 'GOAL' || ev.isCritical,
          sourceUnitId: ev.sourceUnitId,
          targetUnitId: ev.targetUnitId,
          sourceSpriteUrl: srcUnit ? getChibiSprite(srcUnit, baseMatch).pimg : undefined,
          targetSpriteUrl: tgtUnit ? getChibiSprite(tgtUnit, baseMatch).pimg : undefined,
        });

        if (ev.kind === 'GOAL') {
          sfx.playEvent('GOAL_SCORED');
          bgm.duck(1100);
        } else if (ev.kind === 'AWAKENING') {
          sfx.playEvent('TEAM_TACTIC_ACTIVATED');
          bgm.duck(900);
        } else if (ev.hissatsuId) {
          sfx.playEvent('HISSATSU_CLASH');
          bgm.duck(850);
        } else if (ev.outcome === 'PERFECT_BLOCK') {
          sfx.playEvent('MIRACLE_SAVE');
        } else {
          sfx.playEvent('DUEL_RESOLVED');
        }
      }

      setFrameTick((t) => (t + 1) % 1000000);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [baseMatch]);

  // Atalhos de teclado: Espaço/Enter ativa Hissatsu no Slow-Mo, Esc guarda, 1-5 cartas
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const rt = rtRef.current;
      if (rt.slowMoPrompt) {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          resolveSlowMoDecision(rt, true);
          setFrameTick((t) => t + 1);
          return;
        }
        if (e.code === 'Escape') {
          e.preventDefault();
          resolveSlowMoDecision(rt, false);
          setFrameTick((t) => t + 1);
          return;
        }
      }
      if (e.key >= '1' && e.key <= '5') {
        const idx = Number(e.key) - 1;
        const cardId = rt.teams[rt.localSide].starCardIds[idx];
        if (cardId) {
          activateHissatsuCard(rt, cardId);
          setFrameTick((t) => t + 1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const triggerShake = useCallback((ms: number) => {
    setShaking(true);
    window.setTimeout(() => setShaking(false), Math.min(ms, 450));
  }, []);

  const isl = useMemo(() => buildIslandGeometry(), []);
  const goals = useMemo(() => buildGoals3D(), []);

  const rt = rtRef.current;
  const homeTeam = rt.teams.home;
  const awayTeam = rt.teams.away;
  const myTeam = rt.teams[rt.localSide];

  const activeStarters = Object.values(rt.units)
    .filter((u) => !u.unit.onBench)
    .sort((a, b) => a.y - b.y);

  const myBench = Object.values(rt.units).filter(
    (u) => u.unit.side === rt.localSide && u.unit.onBench
  );
  const myTiredStarters = Object.values(rt.units)
    .filter((u) => u.unit.side === rt.localSide && !u.unit.onBench)
    .sort((a, b) => a.staminaPct - b.staminaPct);

  const starCards = myTeam.starCardIds
    .map((id) => rt.units[id])
    .filter((u): u is NonNullable<typeof u> => Boolean(u));

  const ballProj = proj((rt.ball.x + 0.5) * TWp, (rt.ball.y + 0.5) * THp);
  const ballLiftPx = rt.ball.z * 78;

  const anyAwakening =
    homeTeam.awakeningRemainingSec > 0 || awayTeam.awakeningRemainingSec > 0;

  const forceRender = () => setFrameTick((t) => t + 1);

  return (
    <div className={`oc-viewport cb-${colorblindMode}`}>
      <div
        className={`oc-app arena-${rt.arenaId} ${shaking ? 'shaking' : ''}`}
        style={{ transform: `scale(${scale})` }}
      >
        {/* Mar + Ondas + Ilha 3D */}
        <div className="oc-sea" />
        <div className="oc-waves" />
        <svg
          className="oc-isle"
          width={STAGE_W}
          height={STAGE_H}
          viewBox={`0 0 ${STAGE_W} ${STAGE_H}`}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="fh-rk" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#b57a44" />
              <stop offset="1" stopColor="#5e3a22" />
            </linearGradient>
            <linearGradient id="fh-wf" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#e8fbff" />
              <stop offset="1" stopColor="#7fd3f5" />
            </linearGradient>
            <pattern id="fh-netp" width="7" height="7" patternUnits="userSpaceOnUse">
              <path d="M0 0L7 7M7 0L0 7" stroke="rgba(255,255,255,.55)" strokeWidth="1" />
            </pattern>
            <pattern id="fh-st" width="46" height="16" patternUnits="userSpaceOnUse">
              <path d="M0 14h46" stroke="rgba(0,0,0,.2)" strokeWidth="3" />
              <path d="M6 4h12M28 9h10" stroke="rgba(255,255,255,.12)" strokeWidth="3" />
            </pattern>
          </defs>
          <path d={isl.sand} fill="#f0d9a0" />
          <path d={isl.cliff} fill="url(#fh-rk)" stroke="#3d2614" strokeWidth="3" />
          <path d={isl.cliff} fill="url(#fh-st)" />
          <ellipse cx={isl.fx} cy={isl.fy} rx="90" ry="20" fill="rgba(255,255,255,.55)" />
          <path d={isl.fall} fill="url(#fh-wf)" />
          <path d={isl.grass} fill="#5ec062" stroke="#3f9a47" strokeWidth="4" />
        </svg>

        <div className="oc-backdrop" />

        {/* Plano inclinado do gramado 3D */}
        <div className="oc-plane">
          <div className="oc-pl" style={{ left: PW / 2 - 2, top: 0, width: 4, height: PH }} />
          <div className="oc-plb" style={{ left: 0, top: 0, width: PW, height: PH }} />
          <div
            className="oc-plb"
            style={{
              left: PW / 2 - 78,
              top: PH / 2 - 78,
              width: 156,
              height: 156,
              borderRadius: '50%',
            }}
          />
          <div
            className="oc-plb"
            style={{ left: 0, top: THp * 3, width: TWp * 3, height: THp * 5, borderLeft: 'none' }}
          />
          <div
            className="oc-plb"
            style={{
              left: PW - TWp * 3,
              top: THp * 3,
              width: TWp * 3,
              height: THp * 5,
              borderRight: 'none',
            }}
          />
          <div
            className="oc-plb"
            style={{ left: 0, top: THp * 4, width: TWp, height: THp * 3, borderLeft: 'none' }}
          />
          <div
            className="oc-plb"
            style={{
              left: PW - TWp,
              top: THp * 4,
              width: TWp,
              height: THp * 3,
              borderRight: 'none',
            }}
          />
        </div>

        {/* Gols 3D */}
        <svg
          className="oc-goalsvg"
          width={STAGE_W}
          height={STAGE_H}
          viewBox={`0 0 ${STAGE_W} ${STAGE_H}`}
          aria-hidden="true"
        >
          {[goals.l, goals.r].map((g, i) => (
            <g key={i}>
              <path d={g.floor} fill="rgba(0,0,0,.16)" />
              <path d={g.back} fill="rgba(10,20,40,.45)" />
              <path d={g.back} fill="url(#fh-netp)" />
              <path d={g.north} fill="rgba(10,20,40,.25)" />
              <path d={g.north} fill="url(#fh-netp)" />
              <path d={g.top} fill="rgba(255,255,255,.16)" />
              <path d={g.top} fill="url(#fh-netp)" />
              <path d={g.south} fill="rgba(10,20,40,.22)" />
              <path d={g.south} fill="url(#fh-netp)" />
              <path d={g.thin} fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              <path d={g.thick} fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          ))}
        </svg>

        {/* Aura dourada quando algum time está em MODO DESPERTAR */}
        {anyAwakening ? <div className="fh-awakening-aura" /> : null}

        {/* 22 Chibis em movimento contínuo a 60fps com poses reais (run, kick, tackle, save, hit, win) */}
        {activeStarters.map((ru) => {
          const pt = proj((ru.x + 0.5) * TWp, (ru.y + 0.5) * THp);
          const isCarrier = rt.ball.carrierId === ru.unit.id && !rt.ball.inFlight;
          const isTired = ru.staminaPct < RT_FATIGUE_THRESHOLD_PCT;
          const isReady = ru.charge >= 100 && ru.unit.side === rt.localSide;

          let pose: ChibiPose = ru.isMoving ? 'run' : 'idle';
          if (rt.phase === 'GOAL_CELEBRATION' && ru.unit.side === rt.possessionSide) {
            pose = 'win';
          } else if (ru.actionPoseTimerSec > 0 && ru.actionPose !== 'idle') {
            pose = ru.actionPose;
          }

          const { img, isModular } = getChibiSprite(ru.unit, baseMatch, pose, ru.facing < 0);
          const sprW = isModular ? 52 : 36;
          const poseCls =
            pose === 'run'
              ? 'fh-running'
              : pose === 'tackle'
              ? 'fh-tackle'
              : pose === 'kick'
              ? 'fh-kick'
              : pose === 'save'
              ? 'fh-save'
              : pose === 'hit'
              ? 'hit'
              : pose === 'win'
              ? 'fh-win'
              : '';

          return (
            <div
              key={ru.unit.id}
              className={`oc-tkn fh-tkn ${ru.unit.side} ${isCarrier ? 'sel' : ''} ${poseCls}`}
              style={{
                left: pt.x - sprW / 2,
                top: pt.y - 50,
                zIndex: Math.round(pt.y),
                transform: `scale(${pt.s.toFixed(3)})`,
                transformOrigin: '50% 100%',
                pointerEvents: 'none',
              }}
            >
              {isReady ? <div className="fh-unit-charge-ring" /> : null}
              <span className="gm" />
              {isCarrier ? <i className="oc-fl" /> : null}
              <img
                className="spr"
                src={img}
                width={sprW}
                height={56}
                alt={ru.unit.shortName}
                style={{
                  filter: isTired ? 'saturate(0.55) brightness(0.92)' : undefined,
                }}
              />
              <span className="oc-nmt">
                {ru.unit.shortName}
                {isTired ? ' 😓' : ''}
              </span>
              <div className="fh-unit-pip">
                <div
                  className={`fh-unit-pip-fill ${isTired ? 'low' : ''}`}
                  style={{ width: `${Math.round(ru.staminaPct)}%` }}
                />
              </div>
            </div>
          );
        })}

        {/* Bola 3D SVG com sombra e elevação (zIndex 2 dentro da rede para ficar atrás das traves/rede do gol 3D) */}
        {(() => {
          const inGoalNet =
            rt.ball.x <= -0.1 ||
            rt.ball.x >= GRID_WIDTH - 0.85 ||
            (rt.phase === 'GOAL_CELEBRATION' && rt.ball.flightProgress >= 0.72);
          return (
            <div
              className="oc-loose-ball"
              style={{
                left: ballProj.x - 16,
                top: ballProj.y - 16 - ballLiftPx,
                zIndex: inGoalNet ? 2 : Math.round(ballProj.y) + 18,
                transform: `scale(${(ballProj.s * (1 + rt.ball.z * 0.25)).toFixed(3)})`,
                pointerEvents: 'none',
              }}
            >
              <svg viewBox="0 0 36 36" width="32" height="32" aria-hidden="true">
                <defs>
                  <radialGradient id="fh-ball-g" cx="35%" cy="30%" r="70%">
                    <stop offset="0%" stopColor="#ffffff" />
                    <stop offset="68%" stopColor="#e2e8f0" />
                    <stop offset="100%" stopColor="#94a3b8" />
                  </radialGradient>
                </defs>
                <circle cx="18" cy="18" r="15.5" fill="url(#fh-ball-g)" stroke="#0f172a" strokeWidth="2.4" />
                <polygon points="18,10 24,14.5 21.8,21.5 14.2,21.5 12,14.5" fill="#0f172a" />
                <path
                  d="M18,10 L18,2.5 M24,14.5 L31.5,11.5 M21.8,21.5 L27.5,29 M14.2,21.5 L8.5,29 M12,14.5 L4.5,11.5"
                  stroke="#0f172a"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          );
        })()}

        {/* Motor VFX PixiJS v8 (246 Habilidades reais!) */}
        <VfxStageOverlay trigger={vfxTrigger} onShake={triggerShake} />

        {/* ---------- TOP HUD BAR ---------- */}
        <header className="fh-topbar">
          {/* HOME TEAM */}
          <section className={`fh-team-panel home ${homeTeam.awakeningRemainingSec > 0 ? 'awakening' : ''}`}>
            <div className="fh-team-head">
              <div className="fh-team-title">
                <span className="fh-team-dot" style={{ background: homeTeam.primaryColor }} />
                <span>{homeTeam.name}</span>
                <span
                  className="fh-arch-pill"
                  style={{ background: FLY_ARCHETYPE_META[homeTeam.archetype].color }}
                  title={FLY_ARCHETYPE_META[homeTeam.archetype].summary}
                >
                  {FLY_ARCHETYPE_META[homeTeam.archetype].icon}{' '}
                  {FLY_ARCHETYPE_META[homeTeam.archetype].shortName}
                </span>
              </div>
              <span className="fh-score-num">{homeTeam.score}</span>
            </div>

            <div className="fh-morale-row">
              <span className="fh-morale-label">
                {homeTeam.awakeningRemainingSec > 0
                  ? `🔥 DESPERTAR ${homeTeam.awakeningRemainingSec.toFixed(1)}s`
                  : '⚡ Moral (TMA)'}
              </span>
              <div className="fh-morale-track">
                <div
                  className={`fh-morale-fill ${homeTeam.awakeningRemainingSec > 0 ? 'awakening' : ''}`}
                  style={{
                    width:
                      homeTeam.awakeningRemainingSec > 0
                        ? `${(homeTeam.awakeningRemainingSec / 15) * 100}%`
                        : `${homeTeam.morale}%`,
                  }}
                />
              </div>
              <span className="fh-morale-pct">
                {homeTeam.awakeningRemainingSec > 0 ? 'MAX' : `${homeTeam.morale}%`}
              </span>
            </div>

            {homeTeam.bonds.length > 0 ? (
              <div className="fh-bonds-row">
                {homeTeam.bonds.slice(0, 3).map((b) => (
                  <span key={b.id} className="fh-bond-chip" title={b.description}>
                    {b.icon} {b.name}
                  </span>
                ))}
              </div>
            ) : null}
          </section>

          {/* CENTER CLOCK + 4-PHASE RALLY FLOW */}
          <section className="fh-clock-box">
            <div className="fh-clock-top">
              <span className="fh-half-tag">{rt.half}º TEMPO</span>
              <span className="fh-clock-time">{formatMatchClock(rt.elapsedSec)}</span>
              <span className="fh-clock-total">/ {formatMatchClock(RT_TOTAL_DURATION_SEC)}</span>
            </div>
            <div className="fh-rally-flow">
              {RALLY_STEPS.map((st) => (
                <div
                  key={st.id}
                  className={`fh-rally-step ${rt.phase === st.id ? 'active' : ''}`}
                >
                  {st.label}
                </div>
              ))}
            </div>
          </section>

          {/* AWAY TEAM */}
          <section className={`fh-team-panel away ${awayTeam.awakeningRemainingSec > 0 ? 'awakening' : ''}`}>
            <div className="fh-team-head">
              <div className="fh-team-title">
                <span
                  className="fh-arch-pill"
                  style={{ background: FLY_ARCHETYPE_META[awayTeam.archetype].color }}
                  title={FLY_ARCHETYPE_META[awayTeam.archetype].summary}
                >
                  {FLY_ARCHETYPE_META[awayTeam.archetype].icon}{' '}
                  {FLY_ARCHETYPE_META[awayTeam.archetype].shortName}
                </span>
                <span>{awayTeam.name}</span>
                <span className="fh-team-dot" style={{ background: awayTeam.primaryColor }} />
              </div>
              <span className="fh-score-num">{awayTeam.score}</span>
            </div>

            <div className="fh-morale-row">
              <span className="fh-morale-pct">
                {awayTeam.awakeningRemainingSec > 0 ? 'MAX' : `${awayTeam.morale}%`}
              </span>
              <div className="fh-morale-track">
                <div
                  className={`fh-morale-fill ${awayTeam.awakeningRemainingSec > 0 ? 'awakening' : ''}`}
                  style={{
                    width:
                      awayTeam.awakeningRemainingSec > 0
                        ? `${(awayTeam.awakeningRemainingSec / 15) * 100}%`
                        : `${awayTeam.morale}%`,
                  }}
                />
              </div>
              <span className="fh-morale-label" style={{ textAlign: 'right' }}>
                {awayTeam.awakeningRemainingSec > 0
                  ? `🔥 DESPERTAR ${awayTeam.awakeningRemainingSec.toFixed(1)}s`
                  : '⚡ Moral (TMA)'}
              </span>
            </div>

            {awayTeam.bonds.length > 0 ? (
              <div className="fh-bonds-row" style={{ justifyContent: 'flex-end' }}>
                {awayTeam.bonds.slice(0, 3).map((b) => (
                  <span key={b.id} className="fh-bond-chip" title={b.description}>
                    {b.icon} {b.name}
                  </span>
                ))}
              </div>
            ) : null}
          </section>
        </header>

        {/* ---------- LIVE PLAY-BY-PLAY TICKER ---------- */}
        <aside className="fh-ticker" aria-live="polite">
          {rt.ticker.slice(0, 4).map((item) => (
            <div key={item.id} className={`fh-ticker-item ${item.tone}`}>
              <span className="fh-ticker-clock">[{item.clockLabel}]</span>
              {item.text}
            </div>
          ))}
        </aside>

        {/* ---------- SPLIT-SCREEN DIAGONAL CLASH (CHUTES & EMBATES DE HISSATSU) ---------- */}
        {rt.activeClash && !rt.slowMoPrompt ? (() => {
          const c = rt.activeClash;
          const isBigClash =
            c.kind === 'SHOT' ||
            Boolean(c.attackerHissatsuId && c.defenderHissatsuId) ||
            (!rt.aiVsAi && Boolean(c.attackerHissatsuId || c.defenderHissatsuId));
          const atkUnit = rt.units[c.attackerId]?.unit;
          const defUnit = rt.units[c.defenderId]?.unit;
          const atkSplashChar = atkUnit ? DRAFT_CHARACTER_BY_ID[atkUnit.templateId]?.imageUrl : null;
          const defSplashChar = defUnit ? DRAFT_CHARACTER_BY_ID[defUnit.templateId]?.imageUrl : null;
          const atkPortrait = atkUnit ? getChibiSprite(atkUnit, baseMatch).pimg : '';
          const defPortrait = defUnit ? getChibiSprite(defUnit, baseMatch).pimg : '';
          const atkBg = getHissatsuArtUrl(
            c.attackerHissatsuId,
            c.attackerElement,
            c.kind === 'SHOT' ? 'CH' : 'DR'
          );
          const defBg = getHissatsuArtUrl(
            c.defenderHissatsuId,
            c.defenderElement,
            defUnit?.role === 'GK' ? 'GK' : 'BL'
          );
          const atkPct = Math.round(
            (c.attackPower / Math.max(1, c.attackPower + c.defensePower)) * 100
          );

          if (isBigClash) {
            return (
              <div className="fh-split-clash">
                <div className="fh-split-stage">
                  <div
                    className="fh-split-half left"
                    style={{ backgroundImage: `url(${atkBg})` }}
                  />
                  <div
                    className="fh-split-half right"
                    style={{ backgroundImage: `url(${defBg})` }}
                  />
                  <div className="fh-split-slash" />
                  <div className="fh-split-vs">VS</div>

                  <div className="fh-split-content">
                    {/* LADO ESQUERDO — ATACANTE */}
                    <div className="fh-split-side left">
                      <div className="fh-split-portrait">
                        <img
                          src={atkSplashChar || atkPortrait}
                          alt={c.attackerName}
                          className={atkSplashChar ? '' : 'pixel'}
                          referrerPolicy="no-referrer"
                        />
                      </div>
                      <div className="fh-split-info">
                        <span className="fh-split-kicker">
                          {c.attackerName} · {c.attackerPos} · {ELEMENT_META[c.attackerElement].label}
                        </span>
                        <span className="fh-split-skill">
                          {c.attackerHissatsuName ?? (c.kind === 'SHOT' ? 'Chute Potente' : 'Avanço Rápido')}
                        </span>
                        <span className="fh-split-num">
                          {c.attackPower.toLocaleString('pt-BR')}
                        </span>
                        <div className="fh-split-tags">
                          <span className="fh-split-tag">
                            {FLY_ARCHETYPE_META[c.attackerArchetype].icon}{' '}
                            {FLY_ARCHETYPE_META[c.attackerArchetype].shortName}
                          </span>
                          {c.archetypeAdvantage === 'attacker' ? (
                            <span className="fh-split-tag" style={{ borderColor: '#facc15', color: '#fde047' }}>
                              +20% CONTRA-JOGO
                            </span>
                          ) : null}
                          {c.isCritical ? (
                            <span className="fh-split-tag" style={{ borderColor: '#f97316', color: '#fed7aa' }}>
                              ⚡ CRÍTICO
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {/* LADO DIREITO — DEFENSOR / GOLEIRO */}
                    <div className="fh-split-side right">
                      <div className="fh-split-portrait">
                        <img
                          src={defSplashChar || defPortrait}
                          alt={c.defenderName}
                          className={defSplashChar ? '' : 'pixel'}
                          referrerPolicy="no-referrer"
                        />
                      </div>
                      <div className="fh-split-info">
                        <span className="fh-split-kicker">
                          {c.defenderName} · {c.defenderPos} · {ELEMENT_META[c.defenderElement].label}
                        </span>
                        <span className="fh-split-skill">
                          {c.defenderHissatsuName ?? (defUnit?.role === 'GK' ? 'Defesa de Goleiro' : 'Bote Defensivo')}
                        </span>
                        <span className="fh-split-num">
                          {c.defensePower.toLocaleString('pt-BR')}
                        </span>
                        <div className="fh-split-tags">
                          <span className="fh-split-tag">
                            {FLY_ARCHETYPE_META[c.defenderArchetype].icon}{' '}
                            {FLY_ARCHETYPE_META[c.defenderArchetype].shortName}
                          </span>
                          {c.archetypeAdvantage === 'defender' ? (
                            <span className="fh-split-tag" style={{ borderColor: '#facc15', color: '#fde047' }}>
                              +20% CONTRA-JOGO
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="fh-split-footer">
                  <div className="fh-split-foot-row">
                    <span className="fh-split-outcome">{c.headline}</span>
                    <span className="fh-split-subline">{c.subline}</span>
                  </div>
                  <div className="fh-clash-bar" style={{ marginTop: 0 }}>
                    <div className="fh-clash-bar-atk" style={{ width: `${atkPct}%` }} />
                  </div>
                </div>
              </div>
            );
          }

          return (
            <div className="fh-clash-banner">
              <div className="fh-clash-head">
                <span className="fh-clash-headline">{c.headline}</span>
                {c.archetypeAdvantage !== 'neutral' ? (
                  <span className="fh-clash-adv">
                    {c.archetypeAdvantage === 'attacker'
                      ? `VANTAGEM ${FLY_ARCHETYPE_META[c.attackerArchetype].shortName} (+20%)`
                      : `CONTRA-JOGO ${FLY_ARCHETYPE_META[c.defenderArchetype].shortName} (+20%)`}
                  </span>
                ) : null}
              </div>
              <div className="fh-clash-nums">
                <div className="fh-clash-fighter">
                  <span className="fh-clash-name">
                    {c.attackerName} ({FLY_ARCHETYPE_META[c.attackerArchetype].icon})
                  </span>
                  <span className="fh-clash-power atk">
                    {c.attackPower.toLocaleString('pt-BR')}
                  </span>
                </div>
                <div className="fh-clash-vs">VS</div>
                <div className="fh-clash-fighter right">
                  <span className="fh-clash-name">
                    ({FLY_ARCHETYPE_META[c.defenderArchetype].icon}) {c.defenderName}
                  </span>
                  <span className="fh-clash-power def">
                    {c.defensePower.toLocaleString('pt-BR')}
                  </span>
                </div>
              </div>
              <div className="fh-clash-bar">
                <div className="fh-clash-bar-atk" style={{ width: `${atkPct}%` }} />
              </div>
              <div className="fh-clash-sub">{c.subline}</div>
            </div>
          );
        })() : null}

        {/* ---------- SLOW-MOTION 2s HISSATSU CUT-IN COM SPLASH ART (MANUAL) ---------- */}
        {rt.slowMoPrompt ? (() => {
          const sm = rt.slowMoPrompt;
          const userU = rt.units[sm.userUnitId]?.unit;
          const oppU = rt.units[sm.opponentUnitId]?.unit;
          const hissArt = getHissatsuArtUrl(
            sm.userHissatsu.hissatsuId,
            sm.userHissatsu.element,
            sm.userHissatsu.category
          );
          const charSplash = userU ? DRAFT_CHARACTER_BY_ID[userU.templateId]?.imageUrl : null;
          const charPortrait = userU ? getChibiSprite(userU, baseMatch).pimg : '';
          const myBasePower = sm.userIsAttacker ? sm.baseAttackPower : sm.baseDefensePower;
          const oppBasePower = sm.userIsAttacker ? sm.baseDefensePower : sm.baseAttackPower;
          const tierMult =
            sm.userHissatsu.tier === 'ultimate' ? 1.45 : sm.userHissatsu.tier === 'advanced' ? 1.25 : 1.05;
          const estBonus = Math.round((260 + sm.userHissatsu.powerBonus * 14) * tierMult);

          return (
            <div className="fh-slowmo-overlay">
              <div className="fh-slowmo-stage">
                <div className="fh-slowmo-bg" style={{ backgroundImage: `url(${hissArt})` }} />
                <div className="fh-slowmo-bg-grad" />

                <div className="fh-slowmo-inner">
                  <div className="fh-slowmo-toprow">
                    <span className="fh-slowmo-tag">
                      ⏱️ SLOW-MOTION DECISIVO · {sm.remainingSec.toFixed(1)}s
                    </span>
                    <span style={{ fontWeight: 900, fontSize: 15, color: '#fef08a' }}>
                      {sm.headline}
                    </span>
                  </div>

                  <div className="fh-slowmo-hero">
                    <div className="fh-slowmo-portrait">
                      <img
                        src={charSplash || charPortrait}
                        alt={userU?.shortName ?? ''}
                        className={charSplash ? '' : 'pixel'}
                        referrerPolicy="no-referrer"
                      />
                    </div>

                    <div className="fh-slowmo-skill-meta">
                      <span className="fh-slowmo-kicker">
                        {userU?.name} · {userU?.positionLabel} · {ELEMENT_META[sm.userHissatsu.element].label}
                      </span>
                      <h2 className="fh-slowmo-skill-name">{sm.userHissatsu.name}</h2>
                      <div className="fh-slowmo-badges">
                        <span className="fh-slowmo-badge" style={{ color: '#4ade80', borderColor: '#4ade80' }}>
                          ⚡ +{estBonus} PODER
                        </span>
                        <span className="fh-slowmo-badge">
                          SEU PODER: {myBasePower.toLocaleString('pt-BR')} →{' '}
                          {(myBasePower + estBonus).toLocaleString('pt-BR')}
                        </span>
                        <span className="fh-slowmo-badge">
                          +15% MORAL (TMA)
                        </span>
                      </div>
                    </div>

                    <div className="fh-slowmo-opp-box">
                      <span style={{ fontSize: 11, fontWeight: 900, color: '#94a3b8' }}>OPONENTE NO DUELO</span>
                      <span style={{ fontSize: 18, fontWeight: 900, color: '#f8fafc' }}>
                        {oppU?.shortName} ({oppU?.positionLabel})
                      </span>
                      <span style={{ fontSize: 28, fontWeight: 900, color: '#fb7185' }}>
                        {oppBasePower.toLocaleString('pt-BR')}
                      </span>
                      <span style={{ fontSize: 11, fontWeight: 800, color: '#cbd5e1' }}>
                        {FLY_ARCHETYPE_META[sm.userIsAttacker ? sm.defenderArchetype : sm.attackerArchetype].icon}{' '}
                        {FLY_ARCHETYPE_META[sm.userIsAttacker ? sm.defenderArchetype : sm.attackerArchetype].shortName}
                      </span>
                    </div>
                  </div>

                  <div className="fh-slowmo-timer-bar">
                    <div
                      className="fh-slowmo-timer-fill"
                      style={{
                        width: `${(sm.remainingSec / sm.totalSec) * 100}%`,
                      }}
                    />
                  </div>

                  <div className="fh-slowmo-actions">
                    <button
                      type="button"
                      className="fh-btn-hissatsu"
                      onClick={() => {
                        resolveSlowMoDecision(rt, true);
                        forceRender();
                      }}
                    >
                      ⚡ DISPARAR {sm.userHissatsu.name.toUpperCase()} (Espaço)
                    </button>
                    <button
                      type="button"
                      className="fh-btn-hold"
                      onClick={() => {
                        resolveSlowMoDecision(rt, false);
                        forceRender();
                      }}
                    >
                      Guardar Carga (Esc)
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })() : null}

        {/* ---------- 1-CLICK BENCH DRAWER ---------- */}
        {benchOpen ? (
          <div className="fh-bench-drawer">
            <div className="fh-bench-head">
              <span>🔄 BANCO DE RESERVAS (Substituição em 1 clique)</span>
              <button
                type="button"
                className="fh-ctrl-btn"
                style={{ flex: 'none', minWidth: 32, padding: '3px 8px' }}
                onClick={() => setBenchOpen(false)}
              >
                ✕
              </button>
            </div>
            <div className="fh-bench-list">
              {myBench.length === 0 ? (
                <div style={{ fontSize: 13, color: '#94a3b8' }}>Sem reservas disponíveis.</div>
              ) : (
                myBench.map((sub) => {
                  const compatibleOut =
                    myTiredStarters.find((st) => st.unit.role === sub.unit.role) ??
                    myTiredStarters.find((st) => (sub.unit.role === 'GK' ? st.unit.role === 'GK' : st.unit.role !== 'GK'));
                  return (
                    <div key={sub.unit.id} className="fh-bench-row">
                      <div>
                        <div style={{ fontWeight: 900, fontSize: 14 }}>
                          {sub.unit.shortName}{' '}
                          <span style={{ color: '#93c5fd', fontSize: 12 }}>({sub.unit.positionLabel})</span>
                        </div>
                        <div style={{ fontSize: 11.5, color: '#cbd5e1' }}>
                          {FLY_ARCHETYPE_META[sub.archetype].icon} {FLY_ARCHETYPE_META[sub.archetype].shortName} ·{' '}
                          Fôlego 100%
                          {compatibleOut
                            ? ` · Entra no lugar de ${compatibleOut.unit.shortName} (${Math.round(compatibleOut.staminaPct)}%)`
                            : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="fh-sub-btn"
                        disabled={!compatibleOut}
                        onClick={() => {
                          if (!compatibleOut) return;
                          performQuickSub(rt, rt.localSide, compatibleOut.unit.id, sub.unit.id);
                          forceRender();
                        }}
                      >
                        Entrar
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : null}

        {/* ---------- BOTTOM FLY HIGH DOCK (5 CARTAS + CONTROLES) ---------- */}
        <footer className="fh-bottom-dock">
          <div className="fh-cards-strip">
            {starCards.map((ru, idx) => {
              const sp = getChibiSprite(ru.unit, baseMatch);
              const actCheck = canActivateHissatsuCardNow(rt, ru.unit.id);
              const isCharged = ru.charge >= 100 && Boolean(ru.primaryHissatsu);
              const isUsableNow = actCheck.ok;
              const isPrompted = rt.slowMoPrompt?.userUnitId === ru.unit.id;
              const isTired = ru.staminaPct < RT_FATIGUE_THRESHOLD_PCT;

              const cardBg = ru.primaryHissatsu
                ? getHissatsuArtUrl(
                    ru.primaryHissatsu.hissatsuId,
                    ru.primaryHissatsu.element,
                    ru.primaryHissatsu.category
                  )
                : null;
              const charSplash = DRAFT_CHARACTER_BY_ID[ru.unit.templateId]?.imageUrl;

              return (
                <button
                  key={ru.unit.id}
                  type="button"
                  className={`fh-star-card ${isUsableNow ? 'ready' : ''} ${isPrompted ? 'prompted' : ''} ${
                    isTired ? 'tired' : ''
                  }`}
                  disabled={!isUsableNow}
                  title={isUsableNow ? `Pressione [${idx + 1}] ou clique para ativar` : actCheck.reason}
                  style={!isUsableNow ? { opacity: isCharged ? 0.84 : 0.66, cursor: 'not-allowed' } : undefined}
                  onClick={() => {
                    activateHissatsuCard(rt, ru.unit.id);
                    forceRender();
                  }}
                >
                  {cardBg ? (
                    <div
                      className="fh-star-card-bg"
                      style={{ backgroundImage: `url(${cardBg})` }}
                    />
                  ) : null}
                  {isPrompted ? (
                    <span className="fh-ready-badge">⚡ ATIVAR!</span>
                  ) : isUsableNow ? (
                    <span className="fh-ready-badge">[{idx + 1}] {actCheck.reason}</span>
                  ) : isCharged ? (
                    <span
                      className="fh-ready-badge"
                      style={{
                        background: 'rgba(15, 23, 42, 0.9)',
                        color: '#cbd5e1',
                        border: '1px solid rgba(148,163,184,0.45)',
                      }}
                    >
                      100% · {actCheck.reason}
                    </span>
                  ) : null}

                  <div className="fh-star-top">
                    <div className="fh-star-avatar">
                      <img
                        src={charSplash || sp.pimg}
                        alt={ru.unit.shortName}
                        referrerPolicy="no-referrer"
                        style={charSplash ? { width: '100%', height: '100%', objectFit: 'cover', imageRendering: 'auto' } : undefined}
                      />
                    </div>
                    <div className="fh-star-meta">
                      <div className="fh-star-name">{ru.unit.shortName}</div>
                      <div className="fh-star-role">
                        <span>{ru.unit.positionLabel}</span>
                        <span>{FLY_ARCHETYPE_META[ru.archetype].icon}</span>
                        {isTired ? <span style={{ color: '#f87171' }}>-20%</span> : null}
                      </div>
                    </div>
                  </div>

                  <div className="fh-star-skill">
                    {ru.primaryHissatsu?.name ?? 'Sem Hissatsu'}
                  </div>

                  <div className="fh-bar-mini">
                    <span style={{ color: '#fde047', minWidth: 26 }}>CHG</span>
                    <div className="fh-bar-mini-track">
                      <div
                        className="fh-bar-mini-fill charge"
                        style={{ width: `${Math.round(ru.charge)}%` }}
                      />
                    </div>
                    <span>{Math.round(ru.charge)}%</span>
                  </div>

                  <div className="fh-bar-mini">
                    <span style={{ color: isTired ? '#f87171' : '#4ade80', minWidth: 26 }}>FOL</span>
                    <div className="fh-bar-mini-track">
                      <div
                        className={`fh-bar-mini-fill stamina ${isTired ? 'low' : ''}`}
                        style={{ width: `${Math.round(ru.staminaPct)}%` }}
                      />
                    </div>
                    <span>{Math.round(ru.staminaPct)}%</span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="fh-controls-panel">
            <div className="fh-ctrl-row">
              <button
                type="button"
                className={`fh-ctrl-btn ${rt.controlMode === 'auto' ? 'auto-on' : 'active'}`}
                onClick={() => {
                  rt.controlMode = rt.controlMode === 'manual' ? 'auto' : 'manual';
                  if (rt.controlMode === 'auto' && rt.slowMoPrompt) {
                    resolveSlowMoDecision(rt, true);
                  }
                  forceRender();
                }}
              >
                {rt.controlMode === 'auto' ? '🤖 AUTO' : '🎮 MANUAL'}
              </button>
              <button
                type="button"
                className={`fh-ctrl-btn ${rt.speed === 2 ? 'active' : ''}`}
                onClick={() => {
                  rt.speed = rt.speed === 1 ? 2 : 1;
                  forceRender();
                }}
              >
                ⏩ {rt.speed}x
              </button>
              <button
                type="button"
                className="fh-ctrl-btn"
                onClick={() => {
                  rt.isPaused = !rt.isPaused;
                  forceRender();
                }}
              >
                {rt.isPaused ? '▶ Retomar' : '⏸ Pausar'}
              </button>
              <button
                type="button"
                className={`fh-ctrl-btn ${benchOpen ? 'active' : ''}`}
                onClick={() => setBenchOpen((o) => !o)}
              >
                🔄 Banco ({myBench.length})
              </button>
            </div>

            <div className="fh-ctrl-label">Postura ao Vivo</div>
            <div className="fh-ctrl-row">
              {POSTURE_OPTIONS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`fh-ctrl-btn ${myTeam.posture === p.id ? 'active' : ''}`}
                  onClick={() => {
                    setLivePosture(rt, rt.localSide, p.id);
                    forceRender();
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="fh-ctrl-row">
              {FORMATIONS.map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`fh-ctrl-btn ${myTeam.formation === f ? 'active' : ''}`}
                  style={{ minWidth: 52, padding: '5px 6px' }}
                  onClick={() => {
                    setLiveFormation(rt, rt.localSide, f);
                    forceRender();
                  }}
                >
                  {f}
                </button>
              ))}
              <button
                type="button"
                className="fh-ctrl-btn"
                style={{ minWidth: 42, flex: 'none' }}
                title="Alternar Música"
                onClick={() => setBgmOn(bgm.toggle())}
              >
                {bgmOn ? '🔊' : '🔇'}
              </button>
              <button
                type="button"
                className="fh-ctrl-btn"
                style={{ minWidth: 68, flex: 'none' }}
                title="Trocar para Modo Tático em Turnos"
                onClick={() => setMatchEngineMode('tactical')}
              >
                ♟ Turnos
              </button>
              <button
                type="button"
                className="fh-ctrl-btn danger"
                style={{ minWidth: 64, flex: 'none' }}
                onClick={() => {
                  bgm.stop();
                  openSetupScreen();
                }}
              >
                Menu
              </button>
            </div>
          </div>
        </footer>

        {/* ---------- HALFTIME MODAL ---------- */}
        {rt.phase === 'HALFTIME' ? (
          <div className="fh-modal-backdrop">
            <div className="fh-modal-card">
              <span className="fh-slowmo-tag">INTERVALO · 1º TEMPO ENCERRADO</span>
              <div className="fh-modal-score">
                {homeTeam.name} {homeTeam.score} × {awayTeam.score} {awayTeam.name}
              </div>
              <p style={{ color: '#cbd5e1', marginBottom: 18 }}>
                Titulares recuperam <strong>+28% de fôlego</strong>. Aproveite para fazer substituições no banco!
              </p>
              <div className="fh-modal-actions">
                <button
                  type="button"
                  className="fh-btn-hissatsu"
                  onClick={() => {
                    resumeFromHalftime(rt);
                    forceRender();
                  }}
                >
                  ▶ INICIAR 2º TEMPO
                </button>
                <button
                  type="button"
                  className="fh-btn-hold"
                  onClick={() => setBenchOpen(true)}
                >
                  🔄 Abrir Banco
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* ---------- FULLTIME MODAL ---------- */}
        {rt.phase === 'FINISHED' ? (
          <div className="fh-modal-backdrop">
            <div className="fh-modal-card">
              <span className="fh-slowmo-tag">🏆 FIM DE JOGO — 3:00</span>
              <div className="fh-modal-score">
                {homeTeam.name} {homeTeam.score} × {awayTeam.score} {awayTeam.name}
              </div>

              <div className="fh-stats-grid">
                <div>{homeTeam.stats.shots}</div>
                <div className="fh-stats-lbl">Chutes</div>
                <div>{awayTeam.stats.shots}</div>

                <div>{homeTeam.stats.saves}</div>
                <div className="fh-stats-lbl">Defesas</div>
                <div>{awayTeam.stats.saves}</div>

                <div>{homeTeam.stats.dribblesWon}</div>
                <div className="fh-stats-lbl">Dribles</div>
                <div>{awayTeam.stats.dribblesWon}</div>

                <div>{homeTeam.stats.hissatsusUsed}</div>
                <div className="fh-stats-lbl">Hissatsus</div>
                <div>{awayTeam.stats.hissatsusUsed}</div>

                <div>{homeTeam.stats.awakenings}</div>
                <div className="fh-stats-lbl">Despertares (TMA)</div>
                <div>{awayTeam.stats.awakenings}</div>
              </div>

              <div className="fh-modal-actions">
                {miniCup && homeTeam.score >= awayTeam.score ? (
                  <button
                    type="button"
                    className="fh-btn-hissatsu"
                    onClick={() => advanceMiniCup()}
                  >
                    🏆 PRÓXIMA FASE DA COPA
                  </button>
                ) : (
                  <button
                    type="button"
                    className="fh-btn-hissatsu"
                    onClick={() => startNewMatch()}
                  >
                    🔁 JOGAR NOVAMENTE
                  </button>
                )}
                <button
                  type="button"
                  className="fh-btn-hold"
                  onClick={() => {
                    bgm.stop();
                    openSetupScreen();
                  }}
                >
                  Voltar ao Menu
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
