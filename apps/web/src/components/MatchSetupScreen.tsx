import { useEffect, useMemo, useState } from 'react';
import {
  ALL_SCHOOL_IDS,
  ARENA_META,
  BASE_HISSATSU_IDS,
  DRAFT_CHARACTERS,
  ELEMENT_META,
  HISSATSU_LIBRARY,
  SCHOOL_PRESETS,
  TACTICAL_PUZZLES,
  TEAM_CAP_BUDGET,
  TEAM_TACTIC_META,
  computeSquadCapCost,
  type AiDifficulty,
  type ArenaId,
  type SchoolId,
} from '@raio-tatico/shared-engine';
import { getHissatsuArtUrl } from '../art/hissatsuArt';
import { getMenuHeroSprites } from '../match/chibiSprites';
import { STAGE_H, STAGE_W } from '../match/camera3d';
import { useGameStore } from '../store/gameStore';
import './menuSuperOnze.css';

type MenuSectionId = 'quick' | 'draft' | 'cup' | 'puz' | 'gal' | 'pvp' | 'team';

const ALL_ARENAS: ArenaId[] = [
  'escola_estrela',
  'floresta_cachoeiras',
  'praia_ondas',
  'pico_branco',
  'cratera_trovao',
];

const ARENA_BG: Record<ArenaId, string> = {
  escola_estrela:
    'linear-gradient(#7fd0f2 0 28%,transparent 28%),repeating-linear-gradient(90deg,#5ec062 0 24px,#6ccf70 24px 48px)',
  floresta_cachoeiras:
    'radial-gradient(ellipse at 40% 60%,#4aa8e8 0 16%,transparent 17%),radial-gradient(ellipse at 66% 66%,#4aa8e8 0 12%,transparent 13%),linear-gradient(#2f7a3a 0 30%,transparent 30%),#4aa84f',
  praia_ondas: 'linear-gradient(#3aa6e0 0 34%,#8fd4f0 34% 42%,#f0d9a0 42%)',
  pico_branco:
    'repeating-linear-gradient(45deg,rgba(255,255,255,.35) 0 8px,transparent 8px 18px),linear-gradient(#cfeeff,#8fd0f0)',
  cratera_trovao:
    'radial-gradient(circle at 25% 30%,#ffd24a 0 7%,#ff7a1a 8% 14%,transparent 15%),radial-gradient(circle at 75% 30%,#ffd24a 0 7%,#ff7a1a 8% 14%,transparent 15%),radial-gradient(circle at 25% 72%,#ffd24a 0 7%,#ff7a1a 8% 14%,transparent 15%),radial-gradient(circle at 75% 72%,#ffd24a 0 7%,#ff7a1a 8% 14%,transparent 15%),#4a2c24',
};

const SCHOOL_CREST_COLOR: Record<SchoolId, string> = {
  estrela: '#d9382e',
  cascata: '#2b66c8',
  pico_branco: '#2a3f8a',
  trovao: '#7a3ad8',
};

const DIFF_OPTIONS: Array<{ id: AiDifficulty; label: string }> = [
  { id: 'easy', label: 'Fácil' },
  { id: 'normal', label: 'Normal' },
  { id: 'tactical', label: 'Difícil' },
];

const PUZZLE_BADGE: Record<string, { label: string; color: string }> = {
  Iniciante: { label: 'INICIANTE', color: '#4ade80' },
  'Intermediário': { label: 'INTERMEDIÁRIO', color: '#ffd24a' },
  'Avançado': { label: 'AVANÇADO', color: '#ff7a70' },
};

const CAT_LABEL: Record<string, string> = {
  DR: 'Drible',
  CH: 'Chute',
  UTIL: 'Passe / Util.',
  BL: 'Defesa',
  GK: 'Goleiro',
};

function Crest({ abbr, color }: { abbr: string; color: string }) {
  return (
    <span className="mn-crest" style={{ ['--c1' as string]: color }}>
      <i className="o" />
      <i className="m" />
      <i className="h" />
      <b>{abbr}</b>
    </span>
  );
}

export function MatchSetupScreen() {
  const homeSchool = useGameStore((s) => s.homeSchool);
  const awaySchool = useGameStore((s) => s.awaySchool);
  const useCustomHome = useGameStore((s) => s.useCustomHome);
  const customSquad = useGameStore((s) => s.customSquad);
  const arenaId = useGameStore((s) => s.arenaId);
  const setSetupSelection = useGameStore((s) => s.setSetupSelection);
  const startNewMatch = useGameStore((s) => s.startNewMatch);
  const startMiniCup = useGameStore((s) => s.startMiniCup);
  const startPuzzle = useGameStore((s) => s.startPuzzle);
  const aiDifficulty = useGameStore((s) => s.aiDifficulty);
  const setAiDifficulty = useGameStore((s) => s.setAiDifficulty);
  const openBuilderScreen = useGameStore((s) => s.openBuilderScreen);
  const openDraftScreen = useGameStore((s) => s.openDraftScreen);
  const openAdminScreen = useGameStore((s) => s.openAdminScreen);
  const connectPvpRoom = useGameStore((s) => s.connectPvpRoom);

  const hasRoomInUrl =
    typeof window !== 'undefined' && Boolean(new URLSearchParams(window.location.search).get('sala'));
  const [sec, setSec] = useState<MenuSectionId>(() => (hasRoomInUrl ? 'pvp' : 'quick'));
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [pvpRoomMode, setPvpRoomMode] = useState<'draft' | 'schools'>('draft');
  const [selectedHissatsuId, setSelectedHissatsuId] = useState<string>(
    () => Object.values(HISSATSU_LIBRARY)[0]?.hissatsuId ?? 'chute_faisca'
  );

  const initialCode =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('sala')?.toUpperCase() ||
        `RAIO-${Math.floor(10 + Math.random() * 89)}`
      : 'RAIO-71';
  const [roomCode, setRoomCode] = useState(initialCode);
  const [pvpCopied, setPvpCopied] = useState(false);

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

  const heroes = useMemo(() => getMenuHeroSprites(), []);
  const customCap = useMemo(
    () => computeSquadCapCost(customSquad.unitCatalogIndexes),
    [customSquad.unitCatalogIndexes]
  );
  const allHissatsus = useMemo(
    () => BASE_HISSATSU_IDS.map((id) => HISSATSU_LIBRARY[id]!).filter(Boolean),
    []
  );
  const activeHissatsu = HISSATSU_LIBRARY[selectedHissatsuId] ?? allHissatsus[0]!;

  const menuItems = useMemo(
    (): Array<{ id: MenuSectionId; no: string; label: string; sub: string }> => [
      { id: 'quick', no: '1', label: 'PARTIDA RÁPIDA', sub: '' },
      { id: 'draft', no: '2', label: 'DRAFT 11v11', sub: `${DRAFT_CHARACTERS.length} pers.` },
      { id: 'cup', no: '3', label: 'MINI-COPA', sub: '3 jogos' },
      { id: 'puz', no: '4', label: 'PUZZLES', sub: `${TACTICAL_PUZZLES.length} desafios` },
      { id: 'gal', no: '5', label: 'HISSATSU', sub: `${allHissatsus.length} técnicas` },
      { id: 'pvp', no: '6', label: 'PVP ONLINE', sub: 'link / código' },
      { id: 'team', no: '7', label: 'MEU TIME', sub: `${customCap}/${TEAM_CAP_BUDGET}` },
    ],
    [allHissatsus.length, customCap]
  );

  // Navegação por teclado (1–6, setas ↑↓, Enter)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.key >= '1' && e.key <= '7') {
        const idx = Number(e.key) - 1;
        const item = menuItems[idx];
        if (item) {
          e.preventDefault();
          setSec(item.id);
        }
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const curIdx = menuItems.findIndex((m) => m.id === sec);
        const nextIdx =
          e.key === 'ArrowDown'
            ? (curIdx + 1) % menuItems.length
            : (curIdx - 1 + menuItems.length) % menuItems.length;
        setSec(menuItems[nextIdx]!.id);
        return;
      }
      if (e.key === 'Enter' && target?.tagName !== 'BUTTON') {
        e.preventDefault();
        if (sec === 'quick') {
          if (step < 3) setStep((step + 1) as 2 | 3);
          else startNewMatch({ homeSchool, awaySchool, arenaId, useCustomHome });
        } else if (sec === 'draft') {
          openDraftScreen();
        } else if (sec === 'cup') {
          startMiniCup();
        } else if (sec === 'puz' && TACTICAL_PUZZLES[0]) {
          startPuzzle(TACTICAL_PUZZLES[0].id);
        } else if (sec === 'team') {
          setSetupSelection({ useCustomHome: true });
          setSec('quick');
          setStep(2);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    menuItems,
    sec,
    step,
    homeSchool,
    awaySchool,
    arenaId,
    useCustomHome,
    startNewMatch,
    openDraftScreen,
    startMiniCup,
    startPuzzle,
    setSetupSelection,
  ]);

  const homePreset = SCHOOL_PRESETS[homeSchool];
  const awayPreset = SCHOOL_PRESETS[awaySchool];
  const arenaMeta = ARENA_META[arenaId];

  const homeCardInfo = useCustomHome
    ? {
        id: 'custom' as const,
        name: customSquad.displayName || 'Seleção Estelar',
        abbr: 'SEL',
        form: customSquad.formation,
        color: '#c98a12',
        motto: 'Time customizado com os melhores atletas dos 4 colégios.',
        tac: TEAM_TACTIC_META[customSquad.teamTacticId].name,
        stars: `Cap ${customCap}/${TEAM_CAP_BUDGET}`,
      }
    : {
        id: homeSchool,
        name: homePreset.displayName,
        abbr: homePreset.shortTag,
        form: homePreset.defaultFormation,
        color: SCHOOL_CREST_COLOR[homeSchool],
        motto: homePreset.motto,
        tac: TEAM_TACTIC_META[homePreset.teamTacticId].name,
        stars: homePreset.roster
          .filter((p) => p.capCost === 4)
          .map((p) => p.name)
          .join(', '),
      };

  const awayCardInfo = {
    id: awaySchool,
    name: awayPreset.displayName,
    abbr: awayPreset.shortTag,
    form: awayPreset.defaultFormation,
    color: SCHOOL_CREST_COLOR[awaySchool],
    motto: awayPreset.motto,
    tac: TEAM_TACTIC_META[awayPreset.teamTacticId].name,
    stars: awayPreset.roster
      .filter((p) => p.capCost === 4)
      .map((p) => p.name)
      .join(', '),
  };

  const schoolOptions = useMemo(() => {
    const base = ALL_SCHOOL_IDS.map((id) => {
      const p = SCHOOL_PRESETS[id];
      return {
        id,
        isCustom: false as const,
        name: p.displayName,
        abbr: p.shortTag,
        form: p.defaultFormation,
        color: SCHOOL_CREST_COLOR[id],
      };
    });
    return [
      ...base,
      {
        id: 'custom' as const,
        isCustom: true as const,
        name: customSquad.displayName || 'Seleção Estelar',
        abbr: 'SEL',
        form: customSquad.formation,
        color: '#c98a12',
      },
    ];
  }, [customSquad.displayName, customSquad.formation]);

  const cupOpponents = useMemo(() => {
    const others = ALL_SCHOOL_IDS.filter((id) => (useCustomHome ? true : id !== homeSchool)).slice(0, 3);
    const arenas: ArenaId[] = ['escola_estrela', 'pico_branco', 'cratera_trovao'];
    return others.map((oppId, idx) => {
      const opp = SCHOOL_PRESETS[oppId];
      const ar = ARENA_META[arenas[idx] ?? 'escola_estrela'];
      return {
        n: String(idx + 1),
        title: `${homeCardInfo.abbr} x ${opp.shortTag}`,
        sub:
          idx === 0
            ? `Primeiro jogo · ${opp.displayName} (${ar.name})`
            : `${opp.displayName} · ${ar.name}`,
        locked: idx > 0,
        tag: idx === 0 ? 'PRÓXIMO' : idx === 1 ? 'BLOQUEADO' : 'FINAL',
        tc: idx === 0 ? '#ffd24a' : '#9aa8cc',
      };
    });
  }, [homeSchool, useCustomHome, homeCardInfo.abbr]);

  const copyInviteLink = async (codeOverride?: string) => {
    if (typeof window === 'undefined') return;
    const code = (codeOverride ?? roomCode).trim().toUpperCase();
    const url = `${window.location.origin}${window.location.pathname}?sala=${encodeURIComponent(code)}`;
    try {
      await navigator.clipboard.writeText(url);
      setPvpCopied(true);
      window.setTimeout(() => setPvpCopied(false), 2000);
    } catch {
      // Fallback silencioso
    }
  };

  const handleCreateRoom = () => {
    const fresh = `RAIO-${Math.floor(10 + Math.random() * 89)}`;
    setRoomCode(fresh);
    void copyInviteLink(fresh);
  };

  const diffLabel = DIFF_OPTIONS.find((d) => d.id === aiDifficulty)?.label.toUpperCase() ?? 'NORMAL';

  const stepTitles: Record<1 | 2 | 3, { title: string; sub: string }> = {
    1: { title: 'Escolha o seu colégio', sub: 'Você joga em casa, de vermelho' },
    2: { title: 'Escolha o adversário', sub: 'A IA joga como visitante' },
    3: { title: 'Escolha a arena', sub: 'O terreno muda as regras da partida' },
  };

  return (
    <div className="mn-viewport">
      <div className="mn-app" style={{ transform: `scale(${scale})` }}>
        <div className="mn-sea" />
        <div className="mn-waves" />

        {/* Palco diorama: escola, gramado e heróis com bola */}
        <div className="mn-stage" aria-hidden="true">
          <div className="mn-school" />
          <div className="mn-grass" />
          <i className="mn-fl" style={{ left: 70, top: 70 }} />
          <img
            className="mn-hero"
            src={heroes.kael}
            width={138}
            height={203}
            style={{ left: 86, top: 74 }}
            alt=""
          />
          <i className="mn-ball" style={{ left: 226, top: 250 }} />
          <i className="mn-wd" style={{ left: 430, top: 66 }} />
          <img
            className="mn-hero"
            src={heroes.marina}
            width={138}
            height={203}
            style={{ left: 446, top: 74, transform: 'scaleX(-1)' }}
            alt=""
          />
        </div>

        {/* Logo */}
        <header className="mn-logo">
          <svg className="bolt" width="64" height="100" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M13 2L4 14h7l-1 8 9-12h-7z"
              fill="#ffd24a"
              stroke="#7a3b00"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          </svg>
          <h1>SUPER BALL</h1>
          <h2>STRATEGY</h2>
          <p>Futebol tático 11v11 em turnos simultâneos</p>
        </header>

        {/* Janela MENU */}
        <nav className="mn-win mn-mainw" aria-label="Menu principal">
          <div className="mn-wt">MENU</div>
          {menuItems.map((m) => {
            const active = sec === m.id;
            return (
              <button
                key={m.id}
                className={`mn-mi ${active ? 'on' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => setSec(m.id)}
              >
                <i className="cur" aria-hidden="true">
                  ▶
                </i>
                <b>{m.no}</b>
                <span>{m.label}</span>
                <em>{m.sub}</em>
              </button>
            );
          })}
          <button
            className="mn-mi"
            style={{ marginTop: 'auto', borderTop: '1px solid rgba(255,210,74,0.22)' }}
            onClick={openAdminScreen}
          >
            <i className="cur" aria-hidden="true">
              ⚙
            </i>
            <b>AD</b>
            <span>PAINEL ADMIN</span>
            <em>Personagens · Hissatsu · BD Railway</em>
          </button>
        </nav>

        {/* PAINEL 1: PARTIDA RÁPIDA (Assistente 3 passos) */}
        {sec === 'quick' ? (
          <section className="mn-win mn-panel" aria-label="Partida Rápida">
            <div className="mn-wt">PARTIDA RÁPIDA</div>
            <div className="mn-steps" role="tablist" aria-label="Etapas da partida">
              {[
                { n: 1 as const, label: 'Seu colégio', sub: homeCardInfo.abbr },
                { n: 2 as const, label: 'Adversário', sub: awayCardInfo.abbr },
                { n: 3 as const, label: 'Arena', sub: arenaMeta.name },
              ].map((st) => {
                const isCur = step === st.n;
                const isDone = step > st.n;
                return (
                  <button
                    key={st.n}
                    role="tab"
                    aria-selected={isCur}
                    className={`mn-st ${isCur ? 'on' : isDone ? 'done' : ''}`}
                    onClick={() => setStep(st.n)}
                  >
                    <i>{isDone ? '✓' : st.n}</i>
                    <span>
                      {st.label}
                      <small>{st.sub}</small>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mn-ptitle">
              {stepTitles[step].title}
              <small>{stepTitles[step].sub}</small>
            </div>

            {/* Passos 1 e 2: Colégios */}
            {step < 3 ? (
              <div className="mn-grid5">
                {schoolOptions.map((c) => {
                  const isHomePicked = c.isCustom ? useCustomHome : !useCustomHome && homeSchool === c.id;
                  const isAwayPicked = !c.isCustom && awaySchool === c.id;
                  const isSelected = step === 1 ? isHomePicked : isAwayPicked;
                  const blocked = step === 2 && (isHomePicked || c.isCustom);
                  const badge =
                    step === 2 && isHomePicked
                      ? 'SEU TIME'
                      : c.isCustom
                        ? step === 2
                          ? 'SÓ CASA'
                          : 'CUSTOM'
                        : '';
                  return (
                    <button
                      key={c.id}
                      className={`mn-sc ${isSelected ? 'on' : ''} ${blocked ? 'off' : ''}`}
                      style={{ ['--c1' as string]: c.color }}
                      disabled={blocked}
                      aria-pressed={isSelected}
                      onClick={() => {
                        if (blocked) return;
                        if (step === 1) {
                          if (c.isCustom) {
                            setSetupSelection({ useCustomHome: true });
                          } else {
                            const nextAway =
                              c.id === awaySchool ? (c.id === 'estrela' ? 'cascata' : 'estrela') : awaySchool;
                            setSetupSelection({ homeSchool: c.id, awaySchool: nextAway, useCustomHome: false });
                          }
                        } else if (!c.isCustom) {
                          setSetupSelection({ awaySchool: c.id });
                        }
                      }}
                    >
                      {badge ? <span className="mn-badge">{badge}</span> : null}
                      <Crest abbr={c.abbr} color={c.color} />
                      <span className="nm">{c.name}</span>
                      <span className="mn-fm">{c.form}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              /* Passo 3: Arenas */
              <div className="mn-grid5">
                {ALL_ARENAS.map((id) => {
                  const meta = ARENA_META[id];
                  const isOn = arenaId === id;
                  return (
                    <button
                      key={id}
                      className={`mn-ac ${isOn ? 'on' : ''}`}
                      aria-pressed={isOn}
                      onClick={() => setSetupSelection({ arenaId: id })}
                    >
                      <span className="th" style={{ background: ARENA_BG[id] }} />
                      <span className="tx">
                        <span className="nm">{meta.name}</span>
                        <span className="tg">{meta.subtitle}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Painel de detalhe */}
            {step === 3 ? (
              <div className="mn-detail">
                <div className="dt">{arenaMeta.name}</div>
                <span className="k">REGRA</span>
                <span className="v">{arenaMeta.terrainSummary}</span>
              </div>
            ) : (
              (() => {
                const info = step === 1 ? homeCardInfo : awayCardInfo;
                return (
                  <div className="mn-detail">
                    <div className="dt">
                      {info.name} · {info.form}
                    </div>
                    <span className="k">LEMA</span>
                    <span className="v">{info.motto}</span>
                    <span className="k">TÁTICA</span>
                    <span className="v">{info.tac}</span>
                    <span className="k">CRAQUES</span>
                    <span className="v">{info.stars}</span>
                  </div>
                );
              })()
            )}

            {/* Seletor de dificuldade no passo 2 */}
            {step === 2 ? (
              <div className="mn-chips">
                <span>DIFICULDADE DA IA</span>
                {DIFF_OPTIONS.map((d) => (
                  <button
                    key={d.id}
                    className={`mn-chip ${aiDifficulty === d.id ? 'on' : ''}`}
                    aria-pressed={aiDifficulty === d.id}
                    onClick={() => setAiDifficulty(d.id)}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            ) : null}

            {/* Cartão VS */}
            <div className="mn-vs">
              <div className="t">
                <Crest abbr={homeCardInfo.abbr} color={homeCardInfo.color} />
                <div>
                  <small>CASA</small>
                  {homeCardInfo.name}
                </div>
              </div>
              <div className="x">VS</div>
              <div className="t">
                <Crest abbr={awayCardInfo.abbr} color={awayCardInfo.color} />
                <div>
                  <small>VISITANTE · IA {diffLabel}</small>
                  {awayCardInfo.name}
                </div>
              </div>
              <div className="ar">
                <i style={{ background: ARENA_BG[arenaId] }} />
                <div>
                  <small>ARENA</small>
                  {arenaMeta.name}
                </div>
              </div>
            </div>

            {/* Barra inferior */}
            <div className="mn-bar">
              <div className="sum">
                {step < 3 ? (
                  <>
                    Etapa <b>{step} de 3</b> · {homeCardInfo.abbr} x {awayCardInfo.abbr}
                  </>
                ) : (
                  <>
                    Tudo pronto · <b>{homeCardInfo.abbr} x {awayCardInfo.abbr}</b>
                  </>
                )}
              </div>
              {step > 1 ? (
                <button className="mn-btn" onClick={() => setStep((step - 1) as 1 | 2)}>
                  ‹ Voltar
                </button>
              ) : null}
              {step < 3 ? (
                <>
                  <button
                    className="mn-btn"
                    title="Assistir os dois times jogando automaticamente (IA vs IA)"
                    onClick={() => startNewMatch({ homeSchool, awaySchool, arenaId, useCustomHome, aiVsAi: true })}
                  >
                    👁 IA vs IA
                  </button>
                  <button className="mn-btn go" onClick={() => setStep((step + 1) as 2 | 3)}>
                    PRÓXIMO ›
                  </button>
                </>
              ) : (
                <>
                  <button
                    className="mn-btn"
                    title="Assistir os dois times jogando automaticamente (IA vs IA)"
                    onClick={() => startNewMatch({ homeSchool, awaySchool, arenaId, useCustomHome, aiVsAi: true })}
                  >
                    👁 ASSISTIR IA vs IA
                  </button>
                  <button
                    className="mn-btn go"
                    onClick={() => startNewMatch({ homeSchool, awaySchool, arenaId, useCustomHome })}
                  >
                    ★ INICIAR PARTIDA
                  </button>
                </>
              )}
            </div>
          </section>
        ) : null}

        {/* PAINEL 2: DRAFT 11v11 */}
        {sec === 'draft' ? (
          <section className="mn-win mn-panel" aria-label="Draft 11v11">
            <div className="mn-wt">DRAFT ESTELAR 11v11</div>
            <div className="mn-ptitle">
              Monte seus 11 titulares em turno alternado
              <small>{DRAFT_CHARACTERS.length} personagens com Tiers S / A / B / C e 246 habilidades reais</small>
            </div>
            <div className="mn-grid5">
              {ALL_ARENAS.map((id) => {
                const meta = ARENA_META[id];
                const isOn = arenaId === id;
                return (
                  <button
                    key={id}
                    className={`mn-ac ${isOn ? 'on' : ''}`}
                    aria-pressed={isOn}
                    onClick={() => setSetupSelection({ arenaId: id })}
                  >
                    <span className="th" style={{ background: ARENA_BG[id] }} />
                    <span className="tx">
                      <span className="nm">{meta.name}</span>
                      <span className="tg">{meta.subtitle}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="mn-detail">
              <div className="dt">Regras do Draft Serpente (22 escolhas)</div>
              <span className="k">TIERS</span>
              <span className="v">
                <b>S</b> (Protagonistas &amp; Chefes · OVR 85–93), <b>A</b> (Craques · 76–84), <b>B</b> (Titulares · 68–75) e <b>C</b> (Coadjuvantes · 60–67).
              </span>
              <span className="k">COUNTER</span>
              <span className="v">
                A IA faz contra-picks elementais e monta sua formação em tempo real. Você pode escolher cada um dos 11 ou usar Auto-Completar quando quiser.
              </span>
              <span className="k">VFX</span>
              <span className="v">
                Todos os personagens entram em campo com suas habilidades reais e animações PixiJS v8 exclusivas.
              </span>
            </div>
            <div className="mn-chips">
              <span>DIFICULDADE DA IA</span>
              {DIFF_OPTIONS.map((d) => (
                <button
                  key={d.id}
                  className={`mn-chip ${aiDifficulty === d.id ? 'on' : ''}`}
                  aria-pressed={aiDifficulty === d.id}
                  onClick={() => setAiDifficulty(d.id)}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <div className="mn-bar">
              <div className="sum">
                Arena escolhida: <b>{arenaMeta.name}</b> · IA <b>{diffLabel}</b>
              </div>
              <button className="mn-btn go" onClick={openDraftScreen}>
                ★ INICIAR DRAFT 11v11
              </button>
            </div>
          </section>
        ) : null}

        {/* PAINEL 3: MINI-COPA */}
        {sec === 'cup' ? (
          <section className="mn-win mn-panel" aria-label="Mini-Copa Escolar">
            <div className="mn-wt">MINI-COPA ESCOLAR</div>
            <div className="mn-ptitle">
              3 jogos, 1 campeão
              <small>Enfrente os outros colégios em sequência</small>
            </div>
            <div className="mn-list">
              {cupOpponents.map((g) => (
                <div key={g.n} className={`mn-row ${g.locked ? 'lock' : ''}`}>
                  <span className="n">{g.n}</span>
                  <div>
                    <h4>{g.title}</h4>
                    <p>{g.sub}</p>
                  </div>
                  <span className="mn-tagd" style={{ background: g.tc }}>
                    {g.tag}
                  </span>
                </div>
              ))}
            </div>
            <div className="mn-bar">
              <div className="sum">
                Seu time: <b>{homeCardInfo.name}</b>
              </div>
              <button className="mn-btn go" onClick={startMiniCup}>
                ★ COMEÇAR COPA
              </button>
            </div>
          </section>
        ) : null}

        {/* PAINEL 3: PUZZLES TÁTICOS */}
        {sec === 'puz' ? (
          <section className="mn-win mn-panel" aria-label="Puzzles Táticos">
            <div className="mn-wt">PUZZLES TÁTICOS</div>
            <div className="mn-ptitle">
              Resolva em 1 rodada
              <small>Cenários prontos para treinar a leitura de jogo</small>
            </div>
            <div className="mn-list">
              {TACTICAL_PUZZLES.map((pz, idx) => {
                const badge = PUZZLE_BADGE[pz.difficulty] ?? {
                  label: pz.difficulty.toUpperCase(),
                  color: '#ffd24a',
                };
                return (
                  <div key={pz.id} className="mn-row">
                    <span className="n">{idx + 1}</span>
                    <div>
                      <h4>{pz.title}</h4>
                      <p>{pz.objective}</p>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-end' }}>
                      <span className="mn-tagd" style={{ background: badge.color }}>
                        {badge.label}
                      </span>
                      <button className="mn-chip on" onClick={() => startPuzzle(pz.id)}>
                        JOGAR
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}

        {/* PAINEL 4: GALERIA DE 28 HISSATSU */}
        {sec === 'gal' ? (
          <section className="mn-win mn-panel" aria-label="Galeria de Hissatsu">
            <div className="mn-wt">GALERIA DE HISSATSU</div>
            <div className="mn-ptitle">
              {allHissatsus.length} técnicas
              <small>Toque em uma para ver os detalhes</small>
            </div>
            <div className="mn-gal">
              {allHissatsus.map((h, idx) => {
                const art = getHissatsuArtUrl(h.hissatsuId, h.element, h.category);
                const isSel = activeHissatsu.hissatsuId === h.hissatsuId;
                return (
                  <button
                    key={h.hissatsuId}
                    className={`mn-gt ${isSel ? 'on' : ''}`}
                    style={{ backgroundImage: `url(${art})` }}
                    aria-pressed={isSel}
                    onClick={() => setSelectedHissatsuId(h.hissatsuId)}
                  >
                    <span className="sh" />
                    <b>{String(idx + 1).padStart(2, '0')}</b>
                    <span>{h.name}</span>
                  </button>
                );
              })}
            </div>
            <div className="mn-detail">
              <div className="dt">
                {activeHissatsu.name} · {ELEMENT_META[activeHissatsu.element].label} ·{' '}
                {CAT_LABEL[activeHissatsu.category] ?? activeHissatsu.category}
              </div>
              <span className="k">CUSTO</span>
              <span className="v">
                Espírito {activeHissatsu.spiritCost} · Fôlego {activeHissatsu.staminaCost} · Poder{' '}
                +{activeHissatsu.powerBonus} · Recarga {activeHissatsu.cooldownTurns}r
              </span>
              <span className="k">EFEITO</span>
              <span className="v">{activeHissatsu.description}</span>
            </div>
          </section>
        ) : null}

        {/* PAINEL 5: PVP ONLINE */}
        {sec === 'pvp' ? (
          <section className="mn-win mn-panel" aria-label="PvP Online">
            <div className="mn-wt">PVP ONLINE</div>
            <div className="mn-ptitle">
              Jogue com um amigo
              <small>Sem login: crie uma sala, envie o link e jogue com Fog of War</small>
            </div>
            <div className="mn-list">
              <div className="mn-row" style={{ gridTemplateColumns: '1fr auto auto' }}>
                <div>
                  <h4>Modo da sala PvP</h4>
                  <p>
                    {pvpRoomMode === 'draft'
                      ? 'Draft Super Onze juntos: mesma quantidade de Tiers S/A/B/C em posições aleatórias!'
                      : 'Partida rápida com os 4 Colégios Clássicos ou Meu Time.'}
                  </p>
                </div>
                <button
                  className={`mn-chip ${pvpRoomMode === 'draft' ? 'on' : ''}`}
                  onClick={() => setPvpRoomMode('draft')}
                >
                  ⚡ Draft Super Onze
                </button>
                <button
                  className={`mn-chip ${pvpRoomMode === 'schools' ? 'on' : ''}`}
                  onClick={() => setPvpRoomMode('schools')}
                >
                  ⚽ Colégios
                </button>
              </div>
              <div className="mn-row" style={{ gridTemplateColumns: '1fr auto' }}>
                <div>
                  <h4>Criar sala</h4>
                  <p>Gera um novo código de sala e copia o link de convite automaticamente.</p>
                </div>
                <button
                  className="mn-btn go"
                  style={{ height: 64, fontSize: 22 }}
                  onClick={() => {
                    const fresh = `RAIO-${Math.floor(10 + Math.random() * 89)}`;
                    setRoomCode(fresh);
                    void copyInviteLink(fresh);
                    connectPvpRoom(fresh, undefined, { roomMode: pvpRoomMode });
                  }}
                >
                  CRIAR E ENTRAR
                </button>
              </div>
              <div className="mn-row" style={{ gridTemplateColumns: '1fr auto auto' }}>
                <div>
                  <h4>Código da sala</h4>
                  <p>Digite o código recebido ou copie o link para enviar ao amigo.</p>
                </div>
                <input
                  className="mn-code"
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  aria-label="Código da sala PvP"
                  placeholder="RAIO-71"
                />
                <button className="mn-btn" onClick={() => void copyInviteLink()}>
                  {pvpCopied ? 'Copiado!' : 'Copiar link'}
                </button>
              </div>
              <div className="mn-row" style={{ gridTemplateColumns: '1fr auto' }}>
                <div>
                  <h4>Entrar na sala</h4>
                  <p>
                    Entre na sala {roomCode || 'RAIO-71'} (
                    {pvpRoomMode === 'draft' ? 'Draft Super Onze juntos' : 'Colégios'}).
                  </p>
                </div>
                <button
                  className="mn-btn"
                  style={{ borderColor: '#4ade80', color: '#b9f6ce' }}
                  onClick={() => connectPvpRoom(roomCode, undefined, { roomMode: pvpRoomMode })}
                >
                  Entrar na sala PvP
                </button>
              </div>
            </div>
          </section>
        ) : null}

        {/* PAINEL 6: MEU TIME */}
        {sec === 'team' ? (
          <section className="mn-win mn-panel" aria-label="Meu Time">
            <div className="mn-wt">MEU TIME</div>
            <div className="mn-ptitle">
              {customSquad.displayName || 'Seleção Estelar'}
              <small>
                Time customizado · {customSquad.formation} · Cap {customCap}/{TEAM_CAP_BUDGET}
              </small>
            </div>
            <div className="mn-detail">
              <div className="dt">{TEAM_TACTIC_META[customSquad.teamTacticId].name}</div>
              <span className="k">TÁTICA</span>
              <span className="v">{TEAM_TACTIC_META[customSquad.teamTacticId].description}</span>
              <span className="k">CAP</span>
              <span className="v">
                {customCap} de {TEAM_CAP_BUDGET} pontos usados · 14 atletas (11 titulares + 3 reservas)
              </span>
            </div>
            <div className="mn-hint">
              Monte seu time escolhendo atletas dos 4 colégios dentro do limite de pontos. O time salvo
              aparece na Partida Rápida como a quinta opção e pode ser exportado por código <b>RT1-…</b>.
            </div>
            <div className="mn-bar">
              <div className="sum">
                Status: <b>{useCustomHome ? 'Ativo na Partida Rápida' : 'Pronto para uso'}</b>
              </div>
              <button className="mn-btn" onClick={openBuilderScreen}>
                Montar time customizado
              </button>
              <button
                className="mn-btn go"
                onClick={() => {
                  setSetupSelection({ useCustomHome: true });
                  setSec('quick');
                  setStep(2);
                }}
              >
                USAR NA PARTIDA
              </button>
            </div>
          </section>
        ) : null}

        {/* Rodapé */}
        <footer className="mn-footer">
          <div>
            <kbd>1</kbd>–<kbd>7</kbd> Menu &nbsp;·&nbsp; <kbd>↑</kbd>
            <kbd>↓</kbd> Navegar &nbsp;·&nbsp; <kbd>Enter</kbd> Confirmar
          </div>
          <div>Super Ball Strategy · v3.1</div>
        </footer>
      </div>
    </div>
  );
}
