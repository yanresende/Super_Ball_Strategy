import { create } from 'zustand';
import {
  type AiDifficulty,
  type ArenaId,
  type ClientToServerMessage,
  type ConditionalDefenseOrder,
  type ConditionalTriggerRule,
  type CustomSquadConfig,
  type FormationType,
  type GridCoord,
  type MatchEvent,
  type MatchState,
  type PlannedOrder,
  type PlayerUnit,
  type PvpLobbyPlayer,
  type PvpRoomMode,
  type PvpRoomStage,
  type ReplayLog,
  type ResolutionSubphase,
  type RoundPlan,
  type RoundResolutionResult,
  type SchoolId,
  type ServerToClientMessage,
  type TacticalPuzzle,
  type TacticalStance,
  type TeamSide,
  ALL_SCHOOL_IDS,
  ARENA_META,
  CLIMAX_START_ROUND,
  HISSATSU_LIBRARY,
  MAX_PA_PER_ROUND,
  SCHOOL_PRESETS,
  TACTICAL_PUZZLES,
  TEAM_TACTIC_META,
  TEAM_TACTIC_SPIRIT_COST,
  computeReachableTiles,
  createMatchState,
  createSeededRng,
  getDefaultCustomSquad,
  getGoalCenter,
  getOppositeSide,
  manhattanDistance,
  resolveSimultaneousRound,
  sameCoord,
  validateRoundPlan,
} from '@raio-tatico/shared-engine';
import { sfx } from '../audio/sfx';
import { bgm } from '../audio/bgm';
import { computeAiPlanAsync } from '../workers/aiClient';
import { getHissatsuArtUrl } from '../art/hissatsuArt';

export type ActionMode =
  | 'MOVE'
  | 'PASS'
  | 'LOB'
  | 'SHOOT'
  | 'TACKLE'
  | 'GO_AT'
  | 'HISSATSU'
  | 'CHAIN_SUPPORT';

export type SpeedMode = 'normal' | 'fast' | 'competitive';
export type ColorblindMode = 'none' | 'protanopia' | 'deuteranopia' | 'tritanopia';
export type MatchEngineMode = 'realtime' | 'tactical';

export interface ActiveBanner {
  title: string;
  subtitle: string;
  accent: string;
  unitId?: string;
  artUrl?: string;
  isClash?: boolean;
  clashLeft?: string;
  clashRight?: string;
  clashLeftUnitId?: string;
  clashRightUnitId?: string;
  clashLeftArtUrl?: string;
  clashRightArtUrl?: string;
}

const DEFAULT_PVP_WS_URL =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_PVP_WS_URL ||
  'ws://localhost:8787';

const TUTORIAL_STORAGE_KEY = 'raio_tatico_tutorial_done_v1';

function loadInitialTutorialStep(): number | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(TUTORIAL_STORAGE_KEY) ? null : 0;
  } catch {
    return null;
  }
}

export interface MiniCupState {
  stageIndex: number; // 0 = Quartas, 1 = Semifinal, 2 = Final
  opponents: SchoolId[];
  arenas: ArenaId[];
  stageLabels: string[];
}

const CUSTOM_SQUAD_STORAGE_KEY = 'raio_tatico_custom_squad_v1';

function loadSavedCustomSquad(): CustomSquadConfig {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(CUSTOM_SQUAD_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CustomSquadConfig;
        if (Array.isArray(parsed.unitCatalogIndexes) && parsed.unitCatalogIndexes.length === 14) {
          return parsed;
        }
      }
    } catch {
      // Fallback para elenco padrão
    }
  }
  return getDefaultCustomSquad();
}

export interface PvpSessionState {
  roomCode: string;
  serverUrl: string;
  connected: boolean;
  opponentConnected: boolean;
  opponentReady: boolean;
  waitingForOpponent: boolean;
  lobbyOpen: boolean;
  isDraftRoom: boolean;
  roomMode: PvpRoomMode;
  roomStage: PvpRoomStage;
  draftSeed: string;
  homePlayer?: PvpLobbyPlayer;
  awayPlayer?: PvpLobbyPlayer;
  error: string | null;
}

let activePvpSocket: WebSocket | null = null;
let aiVsAiTimer: ReturnType<typeof setTimeout> | null = null;
let resolutionEpoch = 0;

function clearAiVsAiTimer() {
  if (aiVsAiTimer) {
    clearTimeout(aiVsAiTimer);
    aiVsAiTimer = null;
  }
}

function sendPvpMessage(msg: ClientToServerMessage) {
  if (activePvpSocket && activePvpSocket.readyState === WebSocket.OPEN) {
    activePvpSocket.send(JSON.stringify(msg));
  }
}

interface GameStore {
  screen: 'setup' | 'builder' | 'draft' | 'match' | 'admin';
  matchEngineMode: MatchEngineMode;
  catalogVersion: number;
  localSide: TeamSide;
  homeSchool: SchoolId;
  awaySchool: SchoolId;
  useCustomHome: boolean;
  customSquad: CustomSquadConfig;
  miniCup: MiniCupState | null;
  activePuzzle: TacticalPuzzle | null;
  puzzleResult: 'won' | 'lost' | null;
  aiDifficulty: AiDifficulty;
  aiVsAi: boolean;
  aiVsAiPaused: boolean;
  pvp: PvpSessionState | null;
  match: MatchState;
  replayLog: ReplayLog;
  arenaId: ArenaId;
  selectedUnitId: string | null;
  actionMode: ActionMode;
  selectedHissatsuId: string | null;
  useSprint: boolean;
  hoveredTile: GridCoord | null;

  // Planejamento Home (jogador)
  plannedOrders: PlannedOrder[];
  conditionalDefense: ConditionalDefenseOrder | undefined;
  pendingStance: TacticalStance | undefined;
  pendingFormation: FormationType | undefined;
  validationMessage: string | null;

  // Reprodução das 4 Subfases
  isResolving: boolean;
  speedMode: SpeedMode;
  colorblindMode: ColorblindMode;
  mobileRosterOpen: boolean;
  sfxMuted: boolean;
  bgmEnabled: boolean;
  tutorialStep: number | null;
  currentSubphase: ResolutionSubphase | null;
  activeBanner: ActiveBanner | null;
  activeVfxEvent: MatchEvent | null;
  vfxNonce: number;
  revealedAwayPlan: RoundPlan | null;
  liveHeadline: string;
  eventHistory: string[];

  // Actions
  openSetupScreen: () => void;
  openBuilderScreen: () => void;
  openDraftScreen: () => void;
  openAdminScreen: () => void;
  setMatchEngineMode: (mode: MatchEngineMode) => void;
  bumpCatalogVersion: () => void;
  startDraftMatch: (opts: {
    homeDraftIds: string[];
    awayDraftIds: string[];
    arenaId?: ArenaId;
    homeFormation?: FormationType;
    awayFormation?: FormationType;
    aiVsAi?: boolean;
  }) => void;
  setSetupSelection: (opts: { homeSchool?: SchoolId; awaySchool?: SchoolId; arenaId?: ArenaId; useCustomHome?: boolean }) => void;
  saveCustomSquad: (config: CustomSquadConfig) => void;
  startNewMatch: (opts?: {
    homeSchool?: SchoolId;
    awaySchool?: SchoolId;
    arenaId?: ArenaId;
    useCustomHome?: boolean;
    keepCup?: boolean;
    aiVsAi?: boolean;
  }) => void;
  startMiniCup: () => void;
  advanceMiniCup: () => void;
  startPuzzle: (puzzleId: string) => void;
  setAiDifficulty: (diff: AiDifficulty) => void;
  toggleAiVsAiPaused: () => void;
  runAiVsAiStep: () => Promise<void>;
  toggleBgm: () => void;
  advanceTutorial: () => void;
  dismissTutorial: () => void;
  connectPvpRoom: (
    roomCode: string,
    serverUrl?: string,
    opts?: { draftIds?: string[]; displayName?: string; arenaId?: ArenaId; roomMode?: PvpRoomMode }
  ) => void;
  startPvpDraft: () => void;
  sendPvpDraftProgress: (pickedCount: number) => void;
  submitPvpDraft: (draftIds: string[], displayName?: string) => void;
  confirmPvpStart: () => void;
  disconnectPvp: () => void;
  playResolutionResult: (result: RoundResolutionResult) => Promise<void>;
  selectUnit: (unitId: string | null) => void;
  setActionMode: (mode: ActionMode, hissatsuId?: string | null) => void;
  toggleSprint: () => void;
  toggleSfx: () => void;
  setHoveredTile: (coord: GridCoord | null) => void;
  setSpeedMode: (speed: SpeedMode) => void;
  setColorblindMode: (mode: ColorblindMode) => void;
  toggleMobileRoster: () => void;

  handleTileClick: (coord: GridCoord) => void;
  orderShootSelected: (hissatsuId?: string) => void;
  orderHoldSelected: () => void;
  orderTeamTactic: () => void;
  orderSubstitution: (outUnitId: string, subUnitId: string) => void;
  setConditionalDefense: (hissatsuId: string | null, triggerRule?: ConditionalTriggerRule) => void;
  setPendingStance: (stance: TacticalStance) => void;
  setPendingFormation: (formation: FormationType) => void;
  undoLastOrder: () => void;
  removeOrderAt: (index: number) => void;
  clearOrders: () => void;
  commitPlan: () => Promise<void>;
  resumeFromHalftime: () => void;
}

function getDefaultGkConditional(match: MatchState, side: TeamSide = 'home'): ConditionalDefenseOrder | undefined {
  const gk = match.units.find((u) => u.side === side && u.role === 'GK' && !u.onBench);
  const firstH = gk?.hissatsus[0];
  if (!gk || !firstH) return undefined;
  return {
    defenderId: gk.id,
    hissatsuId: firstH.hissatsuId,
    triggerRule: 'HISSATSU_ONLY',
  };
}

function findInitialSelectedUnit(match: MatchState, side: TeamSide = 'home'): string | null {
  if (match.ball.carrierUnitId) {
    const carrier = match.units.find((u) => u.id === match.ball.carrierUnitId && u.side === side);
    if (carrier) return carrier.id;
  }
  const captain = match.units.find((u) => u.side === side && u.isCaptain && !u.onBench);
  return captain?.id ?? match.units.find((u) => u.side === side && !u.onBench)?.id ?? null;
}

function reindexOrders(orders: PlannedOrder[]): PlannedOrder[] {
  return orders.map((o, idx) => ({ ...o, orderIndex: (idx + 1) as 1 | 2 | 3 | 4 }));
}

function getSpeedFactor(mode: SpeedMode): number {
  if (mode === 'competitive') return 0.35;
  if (mode === 'fast') return 0.6;
  return 1.0;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, Math.max(80, ms)));
}

function bannerForEvent(ev: MatchEvent): ActiveBanner | null {
  switch (ev.kind) {
    case 'TEAM_TACTIC_ACTIVATED': {
      const tid = typeof ev.payload.tacticId === 'string' ? ev.payload.tacticId : '';
      const art =
        tid === 'armadilha_polar' || tid === 'espiral_mare'
          ? '/art/hissatsu/ice_wind.jpg'
          : '/art/hissatsu/fire_shot.jpg';
      return {
        title: 'TÁTICA ESPECIAL DE TIME!',
        subtitle: ev.summary,
        accent: '#fbbf24',
        artUrl: art,
        unitId: typeof ev.payload.captainId === 'string' ? ev.payload.captainId : undefined,
      };
    }
    case 'TIDE_EVENT':
      return {
        title: 'EVENTO DE MARÉ!',
        subtitle: ev.summary,
        accent: '#38bdf8',
      };
    case 'HISSATSU_CLASH': {
      const leftId =
        typeof ev.payload.shotHissatsuId === 'string'
          ? ev.payload.shotHissatsuId
          : typeof ev.payload.atkHissatsuId === 'string'
            ? ev.payload.atkHissatsuId
            : undefined;
      const rightId =
        typeof ev.payload.gkHissatsuId === 'string'
          ? ev.payload.gkHissatsuId
          : typeof ev.payload.defHissatsuId === 'string'
            ? ev.payload.defHissatsuId
            : undefined;
      const atkH = leftId ? HISSATSU_LIBRARY[leftId]?.name : 'ATAQUE';
      const defH = rightId ? HISSATSU_LIBRARY[rightId]?.name : 'DEFESA';
      return {
        title: 'SPLIT-SCREEN CLASH!',
        subtitle: ev.summary,
        accent: '#f43f5e',
        isClash: true,
        clashLeft: atkH ?? 'HISSATSU',
        clashRight: defH ?? 'HISSATSU',
        clashLeftArtUrl: getHissatsuArtUrl(leftId, 'fire', 'CH'),
        clashRightArtUrl: getHissatsuArtUrl(rightId, 'earth', 'GK'),
        clashLeftUnitId:
          typeof ev.payload.shooterId === 'string'
            ? ev.payload.shooterId
            : typeof ev.payload.attackerId === 'string'
              ? ev.payload.attackerId
              : undefined,
        clashRightUnitId:
          typeof ev.payload.gkId === 'string'
            ? ev.payload.gkId
            : typeof ev.payload.defenderId === 'string'
              ? ev.payload.defenderId
              : undefined,
      };
    }
    case 'HISSATSU_CUTIN': {
      const hid = typeof ev.payload.hissatsuId === 'string' ? ev.payload.hissatsuId : undefined;
      return {
        title: hid ? (HISSATSU_LIBRARY[hid]?.name ?? 'HISSATSU!') : 'HISSATSU!',
        subtitle: ev.summary,
        accent: '#38bdf8',
        unitId: typeof ev.payload.unitId === 'string' ? ev.payload.unitId : undefined,
        artUrl: getHissatsuArtUrl(hid),
      };
    }
    case 'CHAIN_SHOT_LINKED': {
      const h2 = typeof ev.payload.hissatsu2Id === 'string' ? ev.payload.hissatsu2Id : undefined;
      return {
        title: 'CHAIN SHOT CONECTADO!',
        subtitle: ev.summary,
        accent: '#facc15',
        unitId: typeof ev.payload.shooter2Id === 'string' ? ev.payload.shooter2Id : undefined,
        artUrl: getHissatsuArtUrl(h2, 'wind', 'CH'),
      };
    }
    case 'CRITICAL_TRIGGERED':
      return {
        title: 'ESTALO RELÂMPAGO!',
        subtitle: ev.summary,
        accent: '#fde047',
        unitId: typeof ev.payload.unitId === 'string' ? ev.payload.unitId : undefined,
      };
    case 'MIRACLE_SAVE':
      return {
        title: 'DEFESA MILAGROSA!',
        subtitle: ev.summary,
        accent: '#22d3ee',
        unitId: typeof ev.payload.gkId === 'string' ? ev.payload.gkId : undefined,
        artUrl: '/art/hissatsu/gk_guardian.jpg',
      };
    case 'GOAL_SCORED':
      return {
        title: 'GOOOOOL!',
        subtitle: ev.summary,
        accent: '#4ade80',
        unitId: typeof ev.payload.shooterId === 'string' ? ev.payload.shooterId : undefined,
      };
    case 'ORDER_CANCELLED_REFUND':
      return {
        title: 'PLANO QUEBRADO — REEMBOLSO 100%',
        subtitle: ev.summary,
        accent: '#a78bfa',
      };
    default:
      return null;
  }
}

const initialMatch = createMatchState({
  homeSchool: 'estrela',
  awaySchool: 'cascata',
  arenaId: 'escola_estrela',
  initialSpirit: 12,
});

function createInitialReplayLog(match: MatchState): ReplayLog {
  return {
    matchId: match.matchId,
    rulesetVersion: '3.1.0',
    arenaId: match.arenaId,
    homeTeamName: match.teams.home.displayName,
    awayTeamName: match.teams.away.displayName,
    rounds: [],
    finalScore: { home: 0, away: 0 },
  };
}

export const useGameStore = create<GameStore>((set, get) => ({
  screen:
    typeof window !== 'undefined' &&
    (window.location.pathname.startsWith('/admin') || window.location.hash === '#admin')
      ? 'admin'
      : typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('draft') === '1'
        ? 'draft'
        : 'setup',
  matchEngineMode: 'realtime',
  catalogVersion: 0,
  localSide: 'home',
  homeSchool: 'estrela',
  awaySchool: 'cascata',
  useCustomHome: false,
  customSquad: loadSavedCustomSquad(),
  miniCup: null,
  activePuzzle: null,
  puzzleResult: null,
  aiDifficulty: 'normal',
  aiVsAi: false,
  aiVsAiPaused: false,
  pvp: null,
  match: initialMatch,
  replayLog: createInitialReplayLog(initialMatch),
  arenaId: initialMatch.arenaId,
  selectedUnitId: findInitialSelectedUnit(initialMatch),
  actionMode: 'MOVE',
  selectedHissatsuId: null,
  useSprint: false,
  hoveredTile: null,

  plannedOrders: [],
  conditionalDefense: getDefaultGkConditional(initialMatch),
  pendingStance: undefined,
  pendingFormation: undefined,
  validationMessage: null,

  isResolving: false,
  speedMode: 'fast',
  colorblindMode: 'none',
  mobileRosterOpen: false,
  sfxMuted: false,
  bgmEnabled: false,
  tutorialStep: loadInitialTutorialStep(),
  currentSubphase: null,
  activeBanner: null,
  activeVfxEvent: null,
  vfxNonce: 0,
  revealedAwayPlan: null,
  liveHeadline: 'Planeje até 4 PA + 1 Ordem Condicional de GK e clique em TRAVAR PLANO!',
  eventHistory: ['Partida iniciada: Escola Estrela vs Colégio Cascata!'],

  openSetupScreen: () => {
    resolutionEpoch++;
    clearAiVsAiTimer();
    get().disconnectPvp();
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')) {
      window.history.replaceState(null, '', '/');
    }
    set({
      screen: 'setup',
      isResolving: false,
      aiVsAi: false,
      aiVsAiPaused: false,
      miniCup: null,
      activePuzzle: null,
      puzzleResult: null,
      localSide: 'home',
    });
  },
  openBuilderScreen: () => {
    clearAiVsAiTimer();
    get().disconnectPvp();
    set({ screen: 'builder', aiVsAi: false, aiVsAiPaused: false, activePuzzle: null, puzzleResult: null, localSide: 'home' });
  },
  openDraftScreen: () => {
    clearAiVsAiTimer();
    get().disconnectPvp();
    set({ screen: 'draft', aiVsAi: false, aiVsAiPaused: false, miniCup: null, activePuzzle: null, puzzleResult: null, localSide: 'home' });
  },
  openAdminScreen: () => {
    clearAiVsAiTimer();
    get().disconnectPvp();
    if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/admin')) {
      window.history.replaceState(null, '', '/admin');
    }
    set({ screen: 'admin', aiVsAi: false, aiVsAiPaused: false, miniCup: null, activePuzzle: null, puzzleResult: null, localSide: 'home' });
  },
  setMatchEngineMode: (matchEngineMode) => {
    clearAiVsAiTimer();
    set({ matchEngineMode });
  },
  bumpCatalogVersion: () => {
    set((s) => ({ catalogVersion: s.catalogVersion + 1 }));
  },
  startDraftMatch: (opts) => {
    const s = get();
    clearAiVsAiTimer();
    s.disconnectPvp();
    const isAiVsAi = Boolean(opts.aiVsAi);
    const nextArena = opts.arenaId ?? s.arenaId;
    const state = createMatchState({
      homeDraftIds: opts.homeDraftIds,
      awayDraftIds: opts.awayDraftIds,
      homeFormation: opts.homeFormation ?? '4-3-3',
      awayFormation: opts.awayFormation ?? '4-3-3',
      arenaId: nextArena,
      initialSpirit: 14,
    });
    bgm.setLayer('base');
    set({
      screen: 'match',
      localSide: 'home',
      aiVsAi: isAiVsAi,
      aiVsAiPaused: false,
      tutorialStep: isAiVsAi ? null : s.tutorialStep,
      miniCup: null,
      activePuzzle: null,
      puzzleResult: null,
      arenaId: nextArena,
      match: state,
      replayLog: createInitialReplayLog(state),
      selectedUnitId: findInitialSelectedUnit(state, 'home'),
      conditionalDefense: getDefaultGkConditional(state, 'home'),
      plannedOrders: [],
      pendingStance: undefined,
      pendingFormation: undefined,
      actionMode: 'MOVE',
      selectedHissatsuId: null,
      validationMessage: null,
      isResolving: false,
      currentSubphase: null,
      activeBanner: null,
      revealedAwayPlan: null,
      liveHeadline: isAiVsAi
        ? 'MODO ESPECTADOR (IA vs IA): Assistindo Draft 11v11!'
        : 'DRAFT 11v11 INICIADO! Planeje sua primeira rodada simultânea.',
      eventHistory: [isAiVsAi ? 'Partida IA vs IA (Draft 11v11) iniciada!' : 'Partida Draft Estelar 11v11 iniciada!'],
    });
    if (isAiVsAi && get().matchEngineMode === 'tactical') {
      aiVsAiTimer = setTimeout(() => {
        void get().runAiVsAiStep();
      }, 700);
    }
  },
  setAiDifficulty: (aiDifficulty) => set({ aiDifficulty }),
  toggleAiVsAiPaused: () => {
    const s = get();
    if (!s.aiVsAi) return;
    const nextPaused = !s.aiVsAiPaused;
    clearAiVsAiTimer();
    set({
      aiVsAiPaused: nextPaused,
      liveHeadline: nextPaused
        ? 'MODO ESPECTADOR PAUSADO — clique em Continuar para retomar IA vs IA.'
        : 'MODO ESPECTADOR (IA vs IA) retomado!',
    });
    if (!nextPaused && !s.isResolving && s.match.phase !== 'FINISHED') {
      aiVsAiTimer = setTimeout(() => {
        void get().runAiVsAiStep();
      }, 300);
    }
  },
  runAiVsAiStep: async () => {
    clearAiVsAiTimer();
    const state = get();
    if (!state.aiVsAi || state.aiVsAiPaused || state.screen !== 'match' || state.isResolving) {
      return;
    }
    if (state.match.phase === 'FINISHED') {
      return;
    }
    if (state.match.phase === 'HALFTIME') {
      state.resumeFromHalftime();
      aiVsAiTimer = setTimeout(() => {
        void get().runAiVsAiStep();
      }, 900);
      return;
    }

    set({ liveHeadline: `IA vs IA · Rodada ${state.match.roundNumber}: calculando planos dos dois times...` });
    try {
      const seed = `${state.match.matchId}_aivsai_r${state.match.roundNumber}_${Date.now()}`;
      const rng = createSeededRng(seed);
      const [homePlan, awayPlan] = await Promise.all([
        computeAiPlanAsync(state.match, 'home', `${seed}_h`, state.aiDifficulty),
        computeAiPlanAsync(state.match, 'away', `${seed}_a`, state.aiDifficulty),
      ]);

      const afterCalc = get();
      if (!afterCalc.aiVsAi || afterCalc.aiVsAiPaused || afterCalc.screen !== 'match') {
        return;
      }

      const result = resolveSimultaneousRound(afterCalc.match, homePlan, awayPlan, rng);
      await get().playResolutionResult(result);

      const afterPlay = get();
      if (
        afterPlay.aiVsAi &&
        !afterPlay.aiVsAiPaused &&
        afterPlay.screen === 'match' &&
        afterPlay.match.phase !== 'FINISHED'
      ) {
        const delayMs = afterPlay.speedMode === 'normal' ? 850 : 350;
        aiVsAiTimer = setTimeout(() => {
          void get().runAiVsAiStep();
        }, delayMs);
      }
    } catch (err) {
      console.error('[IA vs IA Error]', err);
      set({
        isResolving: false,
        aiVsAiPaused: true,
        validationMessage: err instanceof Error ? err.message : 'Erro na rodada IA vs IA (pausado).',
      });
    }
  },
  toggleBgm: () => {
    const enabled = bgm.toggle();
    set({ bgmEnabled: enabled });
  },
  advanceTutorial: () =>
    set((s) => {
      if (s.tutorialStep === null) return {};
      if (s.tutorialStep >= 2) {
        try {
          window.localStorage.setItem(TUTORIAL_STORAGE_KEY, '1');
        } catch {
          // ignore
        }
        return { tutorialStep: null };
      }
      return { tutorialStep: s.tutorialStep + 1 };
    }),
  dismissTutorial: () => {
    try {
      window.localStorage.setItem(TUTORIAL_STORAGE_KEY, '1');
    } catch {
      // ignore
    }
    set({ tutorialStep: null });
  },
  startPuzzle: (puzzleId) => {
    const puzzle = TACTICAL_PUZZLES.find((p) => p.id === puzzleId);
    if (!puzzle) return;
    get().disconnectPvp();
    const state = puzzle.buildState();
    bgm.setLayer('climax');
    set({
      screen: 'match',
      localSide: 'home',
      miniCup: null,
      activePuzzle: puzzle,
      puzzleResult: null,
      match: state,
      replayLog: createInitialReplayLog(state),
      arenaId: state.arenaId,
      selectedUnitId: findInitialSelectedUnit(state, 'home'),
      conditionalDefense: getDefaultGkConditional(state, 'home'),
      plannedOrders: [],
      actionMode: 'MOVE',
      selectedHissatsuId: null,
      validationMessage: null,
      isResolving: false,
      liveHeadline: `PUZZLE: ${puzzle.title} — ${puzzle.objective}`,
    });
  },

  disconnectPvp: () => {
    if (activePvpSocket) {
      activePvpSocket.close();
      activePvpSocket = null;
    }
    set({ pvp: null, localSide: 'home' });
  },

  connectPvpRoom: (rawCode, serverUrl = DEFAULT_PVP_WS_URL, opts) => {
    const roomCode = rawCode.trim().toUpperCase() || 'RAIO-42';
    clearAiVsAiTimer();
    get().disconnectPvp();
    const isDraftRoom = opts?.roomMode === 'draft' || Boolean(opts?.draftIds && opts.draftIds.length === 11);
    const roomMode: PvpRoomMode = isDraftRoom ? 'draft' : 'schools';

    set({
      screen: 'match',
      aiVsAi: false,
      aiVsAiPaused: false,
      miniCup: null,
      pvp: {
        roomCode,
        serverUrl,
        connected: false,
        opponentConnected: false,
        opponentReady: false,
        waitingForOpponent: false,
        lobbyOpen: true,
        isDraftRoom,
        roomMode,
        roomStage: 'LOBBY',
        draftSeed: roomCode,
        error: null,
      },
      liveHeadline: `Conectando à sala PvP ${roomCode} em ${serverUrl}...`,
    });

    const ws = new WebSocket(serverUrl);
    activePvpSocket = ws;

    ws.onopen = () => {
      const cur = get();
      sendPvpMessage({
        type: 'JOIN_ROOM',
        roomCode,
        displayName:
          opts?.displayName ||
          (isDraftRoom
            ? `Treinador ${roomCode}`
            : cur.useCustomHome
              ? cur.customSquad.displayName
              : SCHOOL_PRESETS[cur.homeSchool].displayName),
        schoolId: cur.homeSchool,
        customSquad: !isDraftRoom && cur.useCustomHome ? cur.customSquad : undefined,
        draftIds: opts?.draftIds,
        roomMode,
        arenaId: opts?.arenaId ?? cur.arenaId,
      });
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as ServerToClientMessage;
        if (msg.type === 'ROOM_STATE') {
          set((cur) => {
            const mySeat = msg.assignedSide === 'home' ? msg.homePlayer : msg.awayPlayer;
            const shouldShowDraft = msg.roomStage === 'DRAFTING' && !mySeat?.draftSubmitted;
            return {
              screen: shouldShowDraft ? 'draft' : 'match',
              localSide: msg.assignedSide,
              match: msg.state,
              arenaId: msg.state.arenaId,
              selectedUnitId: findInitialSelectedUnit(msg.state, msg.assignedSide),
              conditionalDefense: getDefaultGkConditional(msg.state, msg.assignedSide),
              plannedOrders: [],
              pvp: cur.pvp
                ? {
                    ...cur.pvp,
                    roomCode: msg.roomCode,
                    connected: true,
                    opponentConnected: msg.opponentConnected,
                    opponentReady: msg.opponentReady,
                    lobbyOpen: msg.lobbyOpen || (msg.roomStage === 'DRAFTING' && Boolean(mySeat?.draftSubmitted)),
                    isDraftRoom: msg.roomMode === 'draft',
                    roomMode: msg.roomMode,
                    roomStage: msg.roomStage,
                    draftSeed: msg.draftSeed,
                    homePlayer: msg.homePlayer,
                    awayPlayer: msg.awayPlayer,
                    waitingForOpponent: false,
                    error: null,
                  }
                : null,
              liveHeadline:
                msg.roomStage === 'DRAFTING'
                  ? `Draft PvP em andamento (Sala ${msg.roomCode})! Sorteie seus 14 atletas.`
                  : msg.lobbyOpen
                    ? msg.opponentConnected
                      ? `Sala ${msg.roomCode}: ambos conectados!`
                      : `Sala ${msg.roomCode} criada! Envie o link de convite e aguarde seu amigo entrar.`
                    : `Sala ${msg.roomCode} (${msg.assignedSide === 'home' ? 'Casa' : 'Visitante'}): partida em andamento! Planeje seus 4 PA.`,
            };
          });
        } else if (msg.type === 'OPPONENT_READY') {
          set((cur) => ({
            pvp: cur.pvp ? { ...cur.pvp, opponentReady: msg.ready } : null,
            liveHeadline: 'Oponente travou o plano! Trave o seu para revelar simultaneamente.',
          }));
        } else if (msg.type === 'ROUND_RESULT') {
          set((cur) => ({
            pvp: cur.pvp ? { ...cur.pvp, opponentReady: false, waitingForOpponent: false } : null,
          }));
          void get().playResolutionResult(msg.result);
        } else if (msg.type === 'ERROR') {
          set((cur) => ({
            validationMessage: msg.message,
            pvp: cur.pvp ? { ...cur.pvp, error: msg.message, waitingForOpponent: false } : null,
          }));
        }
      } catch {
        // Ignora pacotes malformados
      }
    };

    ws.onerror = () => {
      set((cur) => ({
        validationMessage: `Não foi possível conectar em ${serverUrl}. Inicie o servidor PvP (apps/server).`,
        pvp: cur.pvp
          ? { ...cur.pvp, connected: false, error: `Servidor PvP offline (${serverUrl})` }
          : null,
      }));
    };

    ws.onclose = () => {
      if (activePvpSocket === ws) activePvpSocket = null;
      set((cur) => (cur.pvp ? { pvp: { ...cur.pvp, connected: false } } : {}));
    };
  },

  startPvpDraft: () => {
    const s = get();
    if (!s.pvp || !s.pvp.connected) return;
    sendPvpMessage({ type: 'START_DRAFT' });
  },

  sendPvpDraftProgress: (pickedCount) => {
    const s = get();
    if (!s.pvp || !s.pvp.connected) return;
    sendPvpMessage({ type: 'DRAFT_PROGRESS', pickedCount });
  },

  submitPvpDraft: (draftIds, displayName) => {
    const s = get();
    if (!s.pvp || !s.pvp.connected) return;
    sendPvpMessage({ type: 'SUBMIT_DRAFT', draftIds, displayName });
    set({
      screen: 'match',
      liveHeadline: 'Seu Draft foi enviado! Aguardando o oponente concluir o Draft...',
    });
  },

  confirmPvpStart: () => {
    const s = get();
    if (!s.pvp || !s.pvp.connected) return;
    sendPvpMessage({ type: 'START_MATCH' });
    set({ liveHeadline: 'Você confirmou! Aguardando o oponente clicar em INICIAR PARTIDA...' });
  },

  setSetupSelection: (opts) =>
    set((s) => ({
      homeSchool: opts.homeSchool ?? s.homeSchool,
      awaySchool: opts.awaySchool ?? s.awaySchool,
      arenaId: opts.arenaId ?? s.arenaId,
      useCustomHome: opts.useCustomHome ?? s.useCustomHome,
    })),

  saveCustomSquad: (config) => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(CUSTOM_SQUAD_STORAGE_KEY, JSON.stringify(config));
      } catch {
        // Ignore storage quota errors
      }
    }
    set({ customSquad: config, useCustomHome: true });
  },

  startMiniCup: () => {
    const s = get();
    const pool = ALL_SCHOOL_IDS.filter((id) => s.useCustomHome || id !== s.homeSchool);
    const opponents: SchoolId[] = pool.slice(0, 3);
    const arenas: ArenaId[] = ['floresta_cachoeiras', 'praia_ondas', 'cratera_trovao'];
    const stageLabels = ['QUARTAS DE FINAL', 'SEMIFINAL', 'GRANDE FINAL'];
    const cup: MiniCupState = { stageIndex: 0, opponents, arenas, stageLabels };
    set({ miniCup: cup });
    get().startNewMatch({
      awaySchool: opponents[0],
      arenaId: arenas[0],
      keepCup: true,
    });
  },

  advanceMiniCup: () => {
    const s = get();
    if (!s.miniCup) return;
    const nextIdx = s.miniCup.stageIndex + 1;
    if (nextIdx >= s.miniCup.opponents.length) {
      set({ screen: 'setup', miniCup: null });
      return;
    }
    const nextCup: MiniCupState = { ...s.miniCup, stageIndex: nextIdx };
    set({ miniCup: nextCup });
    get().startNewMatch({
      awaySchool: nextCup.opponents[nextIdx],
      arenaId: nextCup.arenas[nextIdx],
      keepCup: true,
    });
  },

  startNewMatch: (opts) => {
    const s = get();
    clearAiVsAiTimer();
    const isAiVsAi = Boolean(opts?.aiVsAi);
    const homeSchool = opts?.homeSchool ?? s.homeSchool;
    const awaySchool = opts?.awaySchool ?? s.awaySchool;
    const useCustomHome = opts?.useCustomHome ?? s.useCustomHome;
    const chosenArena = opts?.arenaId ?? s.arenaId;
    const fresh = createMatchState({
      homeSchool,
      awaySchool,
      customHomeSquad: useCustomHome ? s.customSquad : undefined,
      arenaId: chosenArena,
      initialSpirit: 16,
      allowOvertime: Boolean(opts?.keepCup),
    });
    const homeLabel = useCustomHome ? s.customSquad.displayName : SCHOOL_PRESETS[homeSchool].displayName;
    set({
      screen: 'match',
      localSide: 'home',
      aiVsAi: isAiVsAi,
      aiVsAiPaused: false,
      tutorialStep: isAiVsAi ? null : s.tutorialStep,
      homeSchool,
      awaySchool,
      useCustomHome,
      miniCup: opts?.keepCup ? s.miniCup : null,
      activePuzzle: null,
      puzzleResult: null,
      pvp: null,
      match: fresh,
      replayLog: createInitialReplayLog(fresh),
      arenaId: chosenArena,
      selectedUnitId: findInitialSelectedUnit(fresh),
      actionMode: 'MOVE',
      selectedHissatsuId: null,
      useSprint: false,
      plannedOrders: [],
      conditionalDefense: getDefaultGkConditional(fresh),
      pendingStance: undefined,
      pendingFormation: undefined,
      validationMessage: null,
      isResolving: false,
      currentSubphase: null,
      activeBanner: null,
      activeVfxEvent: null,
      revealedAwayPlan: null,
      liveHeadline: isAiVsAi
        ? `MODO ESPECTADOR (IA vs IA): ${homeLabel} vs ${SCHOOL_PRESETS[awaySchool].displayName}!`
        : `${homeLabel} vs ${SCHOOL_PRESETS[awaySchool].displayName} — ${ARENA_META[chosenArena].name}!`,
      eventHistory: [
        isAiVsAi
          ? `Partida IA vs IA iniciada em ${ARENA_META[chosenArena].name}!`
          : `Partida iniciada em ${ARENA_META[chosenArena].name}!`,
      ],
    });
    if (isAiVsAi && get().matchEngineMode === 'tactical') {
      aiVsAiTimer = setTimeout(() => {
        void get().runAiVsAiStep();
      }, 700);
    }
  },

  selectUnit: (unitId) => {
    set({
      selectedUnitId: unitId,
      actionMode: 'MOVE',
      selectedHissatsuId: null,
      useSprint: false,
      validationMessage: null,
    });
  },

  setActionMode: (mode, hissatsuId = null) => {
    set({
      actionMode: mode,
      selectedHissatsuId: hissatsuId,
      validationMessage: null,
    });
  },

  toggleSprint: () => set((s) => ({ useSprint: !s.useSprint })),
  toggleSfx: () =>
    set((s) => {
      const next = !s.sfxMuted;
      sfx.muted = next;
      return { sfxMuted: next };
    }),
  setHoveredTile: (coord) => set({ hoveredTile: coord }),
  setSpeedMode: (speedMode) => set({ speedMode }),
  setColorblindMode: (colorblindMode) => set({ colorblindMode }),
  toggleMobileRoster: () => set((s) => ({ mobileRosterOpen: !s.mobileRosterOpen })),

  handleTileClick: (coord) => {
    const state = get();
    if (state.isResolving || state.match.phase === 'FINISHED' || state.match.phase === 'HALFTIME') {
      return;
    }

    const { match, localSide, selectedUnitId, actionMode, selectedHissatsuId, plannedOrders, useSprint } = state;
    const enemySide = getOppositeSide(localSide);

    const clickedHomeUnit = match.units.find(
      (u) => u.side === localSide && !u.onBench && sameCoord(u.coord, coord)
    );
    const clickedAwayUnit = match.units.find(
      (u) => u.side === enemySide && !u.onBench && sameCoord(u.coord, coord)
    );
    const selectedUnit = match.units.find(
      (u) => u.id === selectedUnitId && u.side === localSide && !u.onBench
    );

    // Se clicou em um aliado no modo MOVE (sem ser o mesmo selecionado), troca seleção
    if (clickedHomeUnit && actionMode === 'MOVE' && clickedHomeUnit.id !== selectedUnitId) {
      set({
        selectedUnitId: clickedHomeUnit.id,
        selectedHissatsuId: null,
        useSprint: false,
        validationMessage: null,
      });
      return;
    }

    if (!selectedUnit || !selectedUnit.coord) return;
    if (selectedUnit.statusEffects.includes('stunned')) {
      set({ validationMessage: `${selectedUnit.name} está Atordoado nesta rodada.` });
      return;
    }

    const existingIdx = plannedOrders.findIndex((o) => o.actorId === selectedUnit.id);
    if (existingIdx < 0 && plannedOrders.length >= MAX_PA_PER_ROUND) {
      set({ validationMessage: `Limite de ${MAX_PA_PER_ROUND} PA atingido! Desfaça uma ordem ou trave o plano.` });
      return;
    }

    const upsertOrder = (partial: Omit<PlannedOrder, 'orderIndex'>) => {
      const next = [...plannedOrders];
      if (existingIdx >= 0) {
        const prev = next[existingIdx]!;
        next[existingIdx] = {
          ...prev,
          ...partial,
          orderIndex: prev.orderIndex,
        };
      } else {
        next.push({
          ...partial,
          orderIndex: (next.length + 1) as 1 | 2 | 3 | 4,
        });
      }
      set({
        plannedOrders: reindexOrders(next),
        validationMessage: null,
      });
    };

    // Modo PASS / LOB / UTIL Hissatsu (aceita aliado OU ponto futuro (G)!)
    const hDef = selectedHissatsuId ? HISSATSU_LIBRARY[selectedHissatsuId] : undefined;
    if (actionMode === 'PASS' || actionMode === 'LOB' || (actionMode === 'HISSATSU' && hDef?.category === 'UTIL')) {
      const ghostOrderAtTile = plannedOrders.find((o) => sameCoord(o.moveTo, coord));
      const targetAllyId = ghostOrderAtTile?.actorId ?? clickedHomeUnit?.id;
      const origin = plannedOrders[existingIdx]?.moveTo ?? selectedUnit.coord;
      const maxRange = selectedHissatsuId === 'lancamento_torrente' ? 12 : actionMode === 'LOB' ? 11 : 8;
      if (manhattanDistance(origin, coord) > maxRange) {
        set({ validationMessage: `Alvo fora do alcance de ${actionMode} (máx ${maxRange} tiles).` });
        return;
      }

      upsertOrder({
        type: actionMode === 'HISSATSU' ? 'USE_HISSATSU' : actionMode,
        actorId: selectedUnit.id,
        moveTo: plannedOrders[existingIdx]?.moveTo,
        useSprint: plannedOrders[existingIdx]?.useSprint,
        targetCoord: coord,
        targetUnitId: targetAllyId,
        hissatsuId: actionMode === 'HISSATSU' ? selectedHissatsuId ?? undefined : undefined,
      });
      set({
        actionMode: 'MOVE',
        selectedHissatsuId: null,
        liveHeadline: `${selectedUnit.name}: ${actionMode === 'LOB' ? 'Lançamento' : 'Passe'} agendado para (${coord.x},${coord.y})${ghostOrderAtTile ? ' [Ponto Futuro (G)!]' : ''}.`,
      });
      return;
    }

    // Modo TACKLE / GO_AT / HISSATSU (DR ou BL)
    if (
      actionMode === 'TACKLE' ||
      actionMode === 'GO_AT' ||
      (actionMode === 'HISSATSU' && (hDef?.category === 'DR' || hDef?.category === 'BL'))
    ) {
      const blockedAllyTargets = plannedOrders
        .filter((o) => o.actorId !== selectedUnit.id && o.moveTo)
        .map((o) => o.moveTo!);

      // Passo Fantasma: teleporte de 2 tiles em linha reta
      if (hDef?.isTeleport) {
        const dx = Math.abs(coord.x - selectedUnit.coord.x);
        const dy = Math.abs(coord.y - selectedUnit.coord.y);
        if ((dx === 2 && dy === 0) || (dy === 2 && dx === 0)) {
          upsertOrder({
            type: 'USE_HISSATSU',
            actorId: selectedUnit.id,
            moveTo: coord,
            hissatsuId: selectedHissatsuId ?? undefined,
          });
          set({
            actionMode: 'MOVE',
            selectedHissatsuId: null,
            liveHeadline: `${selectedUnit.name}: Passo Fantasma para (${coord.x},${coord.y})!`,
          });
          return;
        }
        set({ validationMessage: 'Passo Fantasma exige exatamente 2 tiles em linha reta!' });
        return;
      }

      const reachable = computeReachableTiles(match, selectedUnit, { useSprint, blockedAllyTargets });
      const canReach = sameCoord(selectedUnit.coord, coord) || reachable.some((c) => sameCoord(c, coord));
      if (!canReach && (!clickedAwayUnit || manhattanDistance(selectedUnit.coord, coord) > selectedUnit.stats.mov + 2)) {
        set({ validationMessage: 'Tile fora do alcance para duelo/desarme.' });
        return;
      }

      const moveTarget =
        clickedAwayUnit && !reachable.some((c) => sameCoord(c, coord))
          ? reachable.sort((a, b) => manhattanDistance(a, coord) - manhattanDistance(b, coord))[0]
          : sameCoord(selectedUnit.coord, coord)
            ? undefined
            : coord;

      upsertOrder({
        type: actionMode === 'HISSATSU' ? 'USE_HISSATSU' : actionMode,
        actorId: selectedUnit.id,
        moveTo: moveTarget,
        useSprint,
        targetUnitId: clickedAwayUnit?.id,
        targetCoord: coord,
        hissatsuId: actionMode === 'HISSATSU' ? selectedHissatsuId ?? undefined : undefined,
      });
      set({
        actionMode: 'MOVE',
        selectedHissatsuId: null,
        liveHeadline: `${selectedUnit.name}: ${hDef ? hDef.name : actionMode} armado!`,
      });
      return;
    }

    // Modo CHAIN_SUPPORT
    if (actionMode === 'CHAIN_SUPPORT' && selectedHissatsuId) {
      const shooterOrder = plannedOrders.find(
        (o) =>
          o.actorId !== selectedUnit.id &&
          (o.type === 'SHOOT' ||
            (o.type === 'USE_HISSATSU' && o.hissatsuId && HISSATSU_LIBRARY[o.hissatsuId]?.category === 'CH'))
      );
      const reachable = computeReachableTiles(match, selectedUnit, { useSprint });
      const validMove = sameCoord(selectedUnit.coord, coord) || reachable.some((c) => sameCoord(c, coord));
      if (!validMove) {
        set({ validationMessage: 'Escolha um tile dentro do alcance para posicionar o Apoio de Corrente.' });
        return;
      }
      upsertOrder({
        type: 'CHAIN_SUPPORT',
        actorId: selectedUnit.id,
        moveTo: sameCoord(selectedUnit.coord, coord) ? undefined : coord,
        useSprint,
        hissatsuId: selectedHissatsuId,
        linkedShooterId: shooterOrder?.actorId,
      });
      set({
        actionMode: 'MOVE',
        selectedHissatsuId: null,
        liveHeadline: `${selectedUnit.name}: APOIO DE CORRENTE armado em (${coord.x},${coord.y})!`,
      });
      return;
    }

    // Modo MOVE padrão (cria/atualiza Fantasma (G))
    const blockedAllyTargets = plannedOrders
      .filter((o) => o.actorId !== selectedUnit.id && o.moveTo)
      .map((o) => o.moveTo!);
    const reachable = computeReachableTiles(match, selectedUnit, { useSprint, blockedAllyTargets });
    const isReachable = reachable.some((c) => sameCoord(c, coord));

    if (!isReachable) {
      set({ validationMessage: 'Tile fora do alcance de movimento deste atleta.' });
      return;
    }

    const sprintNeeded = manhattanDistance(selectedUnit.coord, coord) > selectedUnit.stats.mov;

    // Se clicou no tile onde está um rival portando a bola, agenda TACKLE automático!
    if (clickedAwayUnit && match.ball.carrierUnitId === clickedAwayUnit.id) {
      upsertOrder({
        type: 'TACKLE',
        actorId: selectedUnit.id,
        moveTo: coord,
        useSprint: useSprint || sprintNeeded,
        targetUnitId: clickedAwayUnit.id,
      });
      set({
        liveHeadline: `${selectedUnit.name}: Arrancada + Desarme em ${clickedAwayUnit.name}!`,
      });
      return;
    }

    upsertOrder({
      type: existingIdx >= 0 ? plannedOrders[existingIdx]!.type : 'MOVE',
      actorId: selectedUnit.id,
      moveTo: coord,
      useSprint: useSprint || sprintNeeded,
    });
    set({
      liveHeadline: `${selectedUnit.name} → Fantasma (G) em (${coord.x},${coord.y}). Você pode emendar Passe ou Chute agora!`,
    });
  },

  orderShootSelected: (hissatsuId) => {
    const state = get();
    if (state.isResolving) return;
    const unit = state.match.units.find(
      (u) => u.id === state.selectedUnitId && u.side === state.localSide && !u.onBench
    );
    if (!unit || !unit.coord) return;

    const existingIdx = state.plannedOrders.findIndex((o) => o.actorId === unit.id);
    if (existingIdx < 0 && state.plannedOrders.length >= MAX_PA_PER_ROUND) {
      set({ validationMessage: `Limite de ${MAX_PA_PER_ROUND} PA atingido!` });
      return;
    }

    const next = [...state.plannedOrders];
    const orderData: PlannedOrder = {
      orderIndex: (existingIdx >= 0 ? next[existingIdx]!.orderIndex : next.length + 1) as 1 | 2 | 3 | 4,
      type: hissatsuId ? 'USE_HISSATSU' : 'SHOOT',
      actorId: unit.id,
      moveTo: existingIdx >= 0 ? next[existingIdx]!.moveTo : undefined,
      useSprint: existingIdx >= 0 ? next[existingIdx]!.useSprint : undefined,
      targetCoord: getGoalCenter(getOppositeSide(state.localSide)),
      hissatsuId,
    };

    if (existingIdx >= 0) next[existingIdx] = orderData;
    else next.push(orderData);

    const hName = hissatsuId ? HISSATSU_LIBRARY[hissatsuId]?.name : 'Chute Comum';
    set({
      plannedOrders: reindexOrders(next),
      actionMode: 'MOVE',
      selectedHissatsuId: null,
      validationMessage: null,
      liveHeadline: `${unit.name} armou ${hName} ao gol na Subfase 4!`,
    });
  },

  orderHoldSelected: () => {
    const state = get();
    if (state.isResolving) return;
    const unit = state.match.units.find(
      (u) => u.id === state.selectedUnitId && u.side === state.localSide && !u.onBench
    );
    if (!unit) return;
    const existingIdx = state.plannedOrders.findIndex((o) => o.actorId === unit.id);
    if (existingIdx < 0 && state.plannedOrders.length >= MAX_PA_PER_ROUND) {
      set({ validationMessage: `Limite de ${MAX_PA_PER_ROUND} PA atingido!` });
      return;
    }
    const next = [...state.plannedOrders];
    const orderData: PlannedOrder = {
      orderIndex: (existingIdx >= 0 ? next[existingIdx]!.orderIndex : next.length + 1) as 1 | 2 | 3 | 4,
      type: 'HOLD',
      actorId: unit.id,
    };
    if (existingIdx >= 0) next[existingIdx] = orderData;
    else next.push(orderData);
    set({
      plannedOrders: reindexOrders(next),
      validationMessage: null,
      liveHeadline: `${unit.name}: SEGURAR (+2 Fôlego, +3 Espírito, +15% resistência).`,
    });
  },

  orderTeamTactic: () => {
    const state = get();
    const team = state.match.teams[state.localSide];
    const captain = state.match.units.find((u) => u.side === state.localSide && u.isCaptain && !u.onBench);
    if (!captain) return;
    if (team.teamTacticUsed) {
      set({ validationMessage: 'Tática Especial já utilizada nesta partida.' });
      return;
    }
    if (team.teamSpirit < TEAM_TACTIC_SPIRIT_COST) {
      set({ validationMessage: `Requer ${TEAM_TACTIC_SPIRIT_COST} de Espírito (atual: ${team.teamSpirit}).` });
      return;
    }

    const existingIdx = state.plannedOrders.findIndex((o) => o.actorId === captain.id);
    if (existingIdx < 0 && state.plannedOrders.length >= MAX_PA_PER_ROUND) {
      set({ validationMessage: 'Libere 1 PA para o Capitão ativar a Tática Especial.' });
      return;
    }

    const next = [...state.plannedOrders];
    const orderData: PlannedOrder = {
      orderIndex: (existingIdx >= 0 ? next[existingIdx]!.orderIndex : next.length + 1) as 1 | 2 | 3 | 4,
      type: 'USE_TEAM_TACTIC',
      actorId: captain.id,
      teamTacticId: team.teamTacticId,
    };
    if (existingIdx >= 0) next[existingIdx] = orderData;
    else next.push(orderData);

    set({
      plannedOrders: reindexOrders(next),
      validationMessage: null,
      liveHeadline: `${captain.name} preparou TÁTICA ESPECIAL: ${TEAM_TACTIC_META[team.teamTacticId].name}!`,
    });
  },

  orderSubstitution: (outUnitId, subUnitId) => {
    const state = get();
    const outUnit = state.match.units.find((u) => u.id === outUnitId && u.side === state.localSide && !u.onBench);
    const subUnit = state.match.units.find((u) => u.id === subUnitId && u.side === state.localSide && u.onBench);
    if (!outUnit || !subUnit) return;
    if (outUnit.role === 'GK') {
      set({ validationMessage: 'Não é possível substituir o goleiro titular por um jogador de linha.' });
      return;
    }
    if (state.match.teams[state.localSide].substitutionsLeft <= 0) {
      set({ validationMessage: 'Você já utilizou as 3 substituições.' });
      return;
    }

    // No Intervalo, substituição é imediata e grátis!
    if (state.match.phase === 'HALFTIME' && !state.pvp) {
      const cloned: MatchState = JSON.parse(JSON.stringify(state.match));
      const cOut = cloned.units.find((u) => u.id === outUnitId)!;
      const cIn = cloned.units.find((u) => u.id === subUnitId)!;
      const pos = cOut.coord;
      const slot = cOut.formationSlotIndex;
      cOut.onBench = true;
      cOut.coord = null;
      cOut.formationSlotIndex = -1;
      cIn.onBench = false;
      cIn.coord = pos;
      cIn.formationSlotIndex = slot;
      cIn.stamina = 8;
      cloned.teams[state.localSide].substitutionsLeft -= 1;
      set({
        match: cloned,
        selectedUnitId: cIn.id,
        liveHeadline: `Intervalo: ${cIn.name} entrou com 8/8 Fôlego no lugar de ${cOut.name}!`,
      });
      return;
    }

    const existingIdx = state.plannedOrders.findIndex((o) => o.actorId === outUnit.id);
    if (existingIdx < 0 && state.plannedOrders.length >= MAX_PA_PER_ROUND) {
      set({ validationMessage: 'Substituição durante a rodada custa 1 PA!' });
      return;
    }

    const next = [...state.plannedOrders];
    const orderData: PlannedOrder = {
      orderIndex: (existingIdx >= 0 ? next[existingIdx]!.orderIndex : next.length + 1) as 1 | 2 | 3 | 4,
      type: 'SUBSTITUTE',
      actorId: outUnit.id,
      benchInUnitId: subUnit.id,
    };
    if (existingIdx >= 0) next[existingIdx] = orderData;
    else next.push(orderData);
    set({
      plannedOrders: reindexOrders(next),
      validationMessage: null,
      liveHeadline: `Substituição agendada: entra ${subUnit.name} no lugar de ${outUnit.name} (Subfase 3).`,
    });
  },

  setConditionalDefense: (hissatsuId, triggerRule) => {
    const state = get();
    if (!hissatsuId) {
      set({ conditionalDefense: undefined });
      return;
    }
    const gk = state.match.units.find((u) => u.side === state.localSide && u.role === 'GK' && !u.onBench);
    if (!gk) return;
    set({
      conditionalDefense: {
        defenderId: gk.id,
        hissatsuId,
        triggerRule: triggerRule ?? state.conditionalDefense?.triggerRule ?? 'HISSATSU_ONLY',
      },
    });
  },

  setPendingStance: (stance) => {
    const state = get();
    if (state.match.phase === 'HALFTIME') {
      const cloned: MatchState = JSON.parse(JSON.stringify(state.match));
      cloned.teams.home.stance = stance;
      set({ match: cloned, pendingStance: undefined });
    } else {
      set({ pendingStance: stance });
    }
  },

  setPendingFormation: (formation) => {
    const state = get();
    if (state.match.phase === 'HALFTIME') {
      const cloned: MatchState = JSON.parse(JSON.stringify(state.match));
      cloned.teams.home.formation = formation;
      set({ match: cloned, pendingFormation: undefined });
    } else {
      set({ pendingFormation: formation });
    }
  },

  undoLastOrder: () =>
    set((s) => ({
      plannedOrders: reindexOrders(s.plannedOrders.slice(0, -1)),
      validationMessage: null,
    })),

  removeOrderAt: (index) =>
    set((s) => ({
      plannedOrders: reindexOrders(s.plannedOrders.filter((_, i) => i !== index)),
      validationMessage: null,
    })),

  clearOrders: () =>
    set({
      plannedOrders: [],
      actionMode: 'MOVE',
      selectedHissatsuId: null,
      validationMessage: null,
    }),

  playResolutionResult: async (result) => {
    const myEpoch = ++resolutionEpoch;
    const state = get();
    const factor = getSpeedFactor(state.speedMode);
    const oppSide = getOppositeSide(state.localSide);
    try {
      sfx.playEvent('PLANS_REVEALED');
      bgm.setLayer(
        result.previousState.roundNumber >= CLIMAX_START_ROUND || (result.previousState.overtimeRound ?? 0) > 0
          ? 'climax'
          : 'heroic'
      );

      set({
        isResolving: true,
        validationMessage: null,
        revealedAwayPlan: result.revealedPlans[oppSide],
        currentSubphase: 'REVEAL',
        activeVfxEvent: null,
        activeBanner: {
          title: `RODADA ${result.previousState.roundNumber} — REVELAÇÃO!`,
          subtitle: 'Planos simultâneos destravados em campo!',
          accent: '#fbbf24',
        },
        liveHeadline: `Revelação Simultânea: ${result.previousState.teams.home.shortTag} (${result.revealedPlans.home.orders.length} PA) vs ${result.previousState.teams.away.shortTag} (${result.revealedPlans.away.orders.length} PA)`,
      });

      await sleep(650 * factor);
      if (myEpoch !== resolutionEpoch) return;

      const newLogs: string[] = [];
      for (const ev of result.events) {
        if (myEpoch !== resolutionEpoch) return;
        if (ev.kind === 'PLANS_REVEALED') continue;
        newLogs.push(ev.summary);
        sfx.playEvent(ev.kind);
        if (ev.kind === 'HISSATSU_CUTIN' || ev.kind === 'HISSATSU_CLASH' || ev.kind === 'TEAM_TACTIC_ACTIVATED') {
          bgm.duck(950);
        }
        const banner = bannerForEvent(ev);
        const subphaseSnapshot = result.snapshots?.[ev.subphase];
        set((s) => ({
          currentSubphase: ev.subphase,
          activeBanner: banner,
          activeVfxEvent: ev,
          vfxNonce: s.vfxNonce + 1,
          liveHeadline: ev.summary,
          match: subphaseSnapshot ?? s.match,
        }));

        const waitMs = banner
          ? Math.min(1300, Math.max(550, ev.animationBudgetMs)) * factor
          : Math.min(480, Math.max(180, ev.animationBudgetMs * 0.7)) * factor;
        await sleep(waitMs);
      }

      if (myEpoch !== resolutionEpoch) return;

      const activePuzzle = get().activePuzzle;
      const puzzleResult = activePuzzle
        ? activePuzzle.checkVictory(result.previousState, result.nextState)
          ? 'won'
          : 'lost'
        : null;

      bgm.setLayer(
        result.nextState.roundNumber >= CLIMAX_START_ROUND || (result.nextState.overtimeRound ?? 0) > 0
          ? 'climax'
          : 'base'
      );

      set((s) => ({
        match: result.nextState,
        replayLog: {
          ...s.replayLog,
          rounds: [
            ...s.replayLog.rounds,
            {
              roundNumber: result.previousState.roundNumber,
              homePlan: result.revealedPlans.home,
              awayPlan: result.revealedPlans.away,
            },
          ],
          finalScore: {
            home: result.nextState.teams.home.score,
            away: result.nextState.teams.away.score,
          },
        },
        puzzleResult,
        isResolving: false,
        currentSubphase: null,
        activeBanner: null,
        activeVfxEvent: null,
        revealedAwayPlan: null,
        plannedOrders: [],
        pendingStance: undefined,
        pendingFormation: undefined,
        actionMode: 'MOVE',
        selectedHissatsuId: null,
        useSprint: false,
        selectedUnitId: findInitialSelectedUnit(result.nextState, s.localSide),
        conditionalDefense: s.conditionalDefense ?? getDefaultGkConditional(result.nextState, s.localSide),
        liveHeadline:
          puzzleResult === 'won'
            ? 'PUZZLE RESOLVIDO! Excelente leitura tática!'
            : puzzleResult === 'lost'
              ? 'Quase lá! Tente o puzzle novamente usando a dica.'
              : result.nextState.phase === 'FINISHED'
                ? `FIM DE JOGO! ${result.nextState.teams.home.score} x ${result.nextState.teams.away.score}`
                : result.nextState.phase === 'HALFTIME'
                  ? "INTERVALO (45')! Aproveite trocas grátis de Formação, Postura e Reservas."
                  : result.nextState.phase === 'CORNER_KICK'
                    ? 'ESCANTEIO CINEMATOGRÁFICO! Planeje a jogada ensaiada!'
                    : `Rodada ${result.nextState.roundNumber}/${result.nextState.maxRounds} pronta — planeje seus 4 PA!`,
        eventHistory: [...newLogs, ...s.eventHistory].slice(0, 30),
      }));
    } catch (err) {
      console.error('[playResolutionResult Error]', err);
      if (myEpoch === resolutionEpoch) {
        set({
          match: result.nextState,
          isResolving: false,
          currentSubphase: null,
          activeBanner: null,
          activeVfxEvent: null,
          revealedAwayPlan: null,
          validationMessage: err instanceof Error ? err.message : 'Erro ao reproduzir rodada; estado sincronizado.',
        });
      }
    }
  },

  commitPlan: async () => {
    const state = get();
    if (state.isResolving || state.match.phase === 'FINISHED' || state.match.phase === 'HALFTIME') {
      return;
    }

    const myPlan: RoundPlan = {
      roundNumber: state.match.roundNumber,
      side: state.localSide,
      orders: state.plannedOrders,
      conditionalDefense: state.conditionalDefense,
      newStance: state.pendingStance,
      newFormation: state.pendingFormation,
    };

    const check = validateRoundPlan(state.match, myPlan);
    if (!check.valid) {
      set({ validationMessage: check.errors[0] ?? 'Plano inválido.' });
      return;
    }

    sfx.playLockPlan();

    // Modo PvP: envia plano secreto ao servidor e aguarda ROUND_RESULT!
    if (state.pvp) {
      if (!state.pvp.connected) {
        set({ validationMessage: 'Desconectado do servidor PvP.' });
        return;
      }
      sendPvpMessage({ type: 'COMMIT_PLAN', plan: myPlan });
      set((s) => ({
        pvp: s.pvp ? { ...s.pvp, waitingForOpponent: true } : null,
        liveHeadline: 'Plano travado com sigilo! Aguardando o oponente travar o plano...',
      }));
      return;
    }

    const seed = `${state.match.matchId}_r${state.match.roundNumber}_${Date.now()}`;
    const rng = createSeededRng(seed);
    const awayPlan = state.activePuzzle
      ? state.activePuzzle.fixedAwayPlan(state.match)
      : await computeAiPlanAsync(state.match, 'away', seed, state.aiDifficulty);
    const result = resolveSimultaneousRound(state.match, myPlan, awayPlan, rng);
    await get().playResolutionResult(result);
  },

  resumeFromHalftime: () => {
    const state = get();
    if (state.match.phase !== 'HALFTIME') return;
    if (state.pvp) {
      sendPvpMessage({ type: 'RESUME_HALFTIME' });
      set({ liveHeadline: 'Aguardando oponente confirmar o início do 2º Tempo...' });
      return;
    }
    set({
      match: { ...state.match, phase: 'PLANNING' },
      selectedUnitId: findInitialSelectedUnit(state.match, state.localSide),
      liveHeadline: `2º Tempo iniciado no meio-campo! Rodada ${state.match.roundNumber}/${state.match.maxRounds}.`,
    });
  },
}));

export function getSelectedUnit(store: { match: MatchState; selectedUnitId: string | null }): PlayerUnit | undefined {
  if (!store.selectedUnitId) return undefined;
  return store.match.units.find((u) => u.id === store.selectedUnitId);
}
