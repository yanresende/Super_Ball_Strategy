import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DRAFT_CHARACTERS,
  ELEMENT_META,
  FLY_ARCHETYPE_META,
  HISSATSU_LIBRARY,
  computeDraftTeamBonds,
  createSeededRng,
  getTeamArchetype,
  type DraftCharacter,
  type DraftTier,
  type HissatsuCategory,
  type PositionRole,
} from '@raio-tatico/shared-engine';
import { getDraftCharPortrait, subscribeModularSprites } from '../match/chibiSprites';
import { STAGE_H, STAGE_W } from '../match/camera3d';
import { useGameStore } from '../store/gameStore';
import './draftScreen.css';

type DraftPos = 'GOL' | 'DEF' | 'MEI' | 'ATA';

// Cota justa fixa para ambos os lados: mesma quantidade exata de S/A/B/C, mas posições independentes!
const SHARED_TIER_QUOTA: Record<DraftTier, number> = { S: 4, A: 5, B: 4, C: 1 };

const TIER_COLOR: Record<DraftTier, [string, string]> = {
  S: ['#ffd24a', '#ff9d1a'],
  A: ['#c88aff', '#7a3ad8'],
  B: ['#5db3ff', '#2d62c8'],
  C: ['#a8d8b0', '#4a9a6a'],
};

const POS_FULL: Record<DraftPos | 'RES', string> = {
  GOL: 'Goleiro',
  DEF: 'Defensor',
  MEI: 'Meio-campo',
  ATA: 'Atacante',
  RES: 'Reserva (Qualquer)',
};

const ROLE_TO_POS: Record<PositionRole, DraftPos> = {
  GK: 'GOL',
  DF: 'DEF',
  MF: 'MEI',
  FW: 'ATA',
};

interface SlotDef {
  p: DraftPos | 'RES';
  x?: number;
  y?: number;
}

// Coordenadas ajustadas para caber com folga os botões finais na coluna direita
const SLOT_DEF: SlotDef[] = [
  { p: 'GOL', x: 182, y: 368 },
  { p: 'DEF', x: 22, y: 264 },
  { p: 'DEF', x: 130, y: 280 },
  { p: 'DEF', x: 238, y: 280 },
  { p: 'DEF', x: 346, y: 264 },
  { p: 'MEI', x: 62, y: 158 },
  { p: 'MEI', x: 182, y: 172 },
  { p: 'MEI', x: 302, y: 158 },
  { p: 'ATA', x: 62, y: 52 },
  { p: 'ATA', x: 182, y: 32 },
  { p: 'ATA', x: 302, y: 52 },
  { p: 'RES' },
  { p: 'RES' },
  { p: 'RES' },
];

const SKILL_TYPE_META: Record<HissatsuCategory, { label: string; color: string }> = {
  CH: { label: 'OFENSIVA', color: '#ff7a70' },
  BL: { label: 'DEFENSIVA', color: '#5db3ff' },
  GK: { label: 'DEFENSIVA', color: '#5db3ff' },
  DR: { label: 'DRIBLE', color: '#ffd24a' },
  UTIL: { label: 'PASSE', color: '#5be0a0' },
};

const SPLASH_URLS: Record<string, string> = {};

interface EnrichedDraftChar {
  raw: DraftCharacter;
  id: string;
  name: string;
  shortName: string;
  pos: DraftPos;
  tier: DraftTier;
  elemLabel: string;
  splashUrl: string | null;
  stats6: Array<{ key: string; label: string; value: number }>;
  geral: number;
  skills: Array<{ name: string; typeLabel: string; color: string; elem: string }>;
}

function statBarColor(v: number): string {
  if (v >= 85) return '#ffd24a';
  if (v >= 75) return '#5be0a0';
  if (v >= 65) return '#5db3ff';
  return '#8a96c0';
}

function statNumColor(v: number): string {
  if (v >= 85) return '#ffd24a';
  if (v >= 75) return '#5be0a0';
  if (v >= 65) return '#5db3ff';
  return '#aab4d6';
}

function enrichCharacter(c: DraftCharacter): EnrichedDraftChar {
  const pos = ROLE_TO_POS[c.role];
  const defStat = c.role === 'GK' ? c.stats.gol : c.stats.def;
  const velStat = c.vel ?? Math.min(96, Math.max(54, c.stats.mov * 20));
  const folStat = c.fol ?? 75;

  const stats6 = [
    { key: 'CHU', label: 'CHUTE', value: c.stats.chu },
    { key: 'DRI', label: 'DRIBLE', value: c.stats.dri },
    { key: 'PAS', label: 'PASSE', value: c.stats.pas },
    { key: 'DEF', label: c.role === 'GK' ? 'GOLEIRO' : 'DEFESA', value: defStat },
    { key: 'VEL', label: 'VELOC.', value: velStat },
    { key: 'FOL', label: 'FÔLEGO', value: folStat },
  ];
  const geral = c.ovr || Math.round(stats6.reduce((acc, s) => acc + s.value, 0) / 6);

  const skills = c.hissatsuIds.slice(0, 3).map((hid) => {
    const def = HISSATSU_LIBRARY[hid];
    const meta = def ? SKILL_TYPE_META[def.category] : SKILL_TYPE_META.CH;
    return {
      name: def?.name ?? hid,
      typeLabel: meta.label,
      color: meta.color,
      elem: def ? ELEMENT_META[def.element].label : ELEMENT_META[c.element].label,
    };
  });

  return {
    raw: c,
    id: c.id,
    name: c.name,
    shortName: c.shortName,
    pos,
    tier: c.tier,
    elemLabel: ELEMENT_META[c.element].label,
    splashUrl: (c.imageUrl && c.imageUrl.trim()) || SPLASH_URLS[c.id] || null,
    stats6,
    geral,
    skills,
  };
}

function shuffleWithRng<T>(items: T[], seed: string): T[] {
  const rng = createSeededRng(seed);
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Gera uma distribuição de Tiers para as 14 vagas com a MESMA cota total (4x S, 5x A, 4x B, 1x C),
 * mas com posições aleatórias e independentes por jogador (usando playerSalt) e ordem de sorteio não-cronológica!
 */
function generatePlayerDraftPlan(seed: string, playerSalt: string): {
  tierBySlot: DraftTier[];
  pickOrder: number[];
} {
  const fullSeed = `${seed}_${playerSalt}`;
  const bag: DraftTier[] = [
    ...Array<DraftTier>(SHARED_TIER_QUOTA.S).fill('S'),
    ...Array<DraftTier>(SHARED_TIER_QUOTA.A).fill('A'),
    ...Array<DraftTier>(SHARED_TIER_QUOTA.B).fill('B'),
    ...Array<DraftTier>(SHARED_TIER_QUOTA.C).fill('C'),
  ];
  const shuffledBag = shuffleWithRng(bag, `${fullSeed}_bag`);

  // Garante restrições reais do catálogo (GK nunca recebe Tier C; DEF recebe no máximo 1 Tier S)
  const tierBySlot: DraftTier[] = shuffledBag.slice();

  // 1) Se GOL (slot 0) caiu com C ou B, troca com algum slot de linha/RES que tenha A ou S
  if (tierBySlot[0] === 'C' || tierBySlot[0] === 'B') {
    const swapIdx = tierBySlot.findIndex((t, idx) => idx > 0 && (t === 'A' || t === 'S'));
    if (swapIdx > 0) {
      const tmp = tierBySlot[0]!;
      tierBySlot[0] = tierBySlot[swapIdx]!;
      tierBySlot[swapIdx] = tmp;
    }
  }

  // 2) Se DEF (slots 1..4) recebeu mais de 1 Tier S, troca excedente com ATA/MEI/RES que não seja S
  let defSCount = 0;
  for (let i = 1; i <= 4; i++) {
    if (tierBySlot[i] === 'S') {
      defSCount++;
      if (defSCount > 1) {
        const swapIdx = tierBySlot.findIndex((t, idx) => idx >= 5 && t !== 'S');
        if (swapIdx >= 5) {
          tierBySlot[i] = tierBySlot[swapIdx]!;
          tierBySlot[swapIdx] = 'S';
        }
      }
    }
  }

  // Ordem de sorteio totalmente aleatória (não cronológica!)
  const pickOrder = shuffleWithRng(
    Array.from({ length: 14 }, (_, i) => i),
    `${fullSeed}_order`
  );

  return { tierBySlot, pickOrder };
}

function rollPackForSlot(
  pool: EnrichedDraftChar[],
  slotPos: DraftPos | 'RES',
  tier: DraftTier,
  excludedIds: Set<string>,
  seed: string
): EnrichedDraftChar[] {
  const matchesPos = (c: EnrichedDraftChar) => slotPos === 'RES' || c.pos === slotPos;
  const available = pool.filter((c) => !excludedIds.has(c.id));

  const exact = shuffleWithRng(
    available.filter((c) => matchesPos(c) && c.tier === tier),
    `${seed}_exact`
  );
  const picked: EnrichedDraftChar[] = exact.slice(0, 3);
  const pickedIds = new Set(picked.map((c) => c.id));

  if (picked.length < 3) {
    const fallbackOrder: Record<DraftTier, DraftTier[]> = {
      S: ['A', 'B', 'C'],
      A: ['S', 'B', 'C'],
      B: ['A', 'C', 'S'],
      C: ['B', 'A', 'S'],
    };
    for (const fbTier of fallbackOrder[tier]) {
      if (picked.length >= 3) break;
      const more = shuffleWithRng(
        available.filter((c) => matchesPos(c) && c.tier === fbTier && !pickedIds.has(c.id)),
        `${seed}_fb_${fbTier}`
      );
      for (const m of more) {
        if (picked.length >= 3) break;
        picked.push(m);
        pickedIds.add(m.id);
      }
    }
  }

  return picked;
}

function makeRandomDraftCode(): string {
  return `SO-${Math.floor(1000 + Math.random() * 9000)}`;
}

function DraftArtImg({
  splashUrl,
  pixelUrl,
  baseClass = '',
  alt = '',
  onModeChange,
}: {
  splashUrl: string | null;
  pixelUrl: string;
  baseClass?: string;
  alt?: string;
  onModeChange?: (isSplash: boolean) => void;
}) {
  const [splashFailed, setSplashFailed] = useState(false);
  const [splashLoaded, setSplashLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const onModeChangeRef = useRef(onModeChange);
  onModeChangeRef.current = onModeChange;

  useEffect(() => {
    setSplashFailed(false);
    const el = imgRef.current;
    if (splashUrl && el && el.complete && el.naturalWidth > 0) {
      setSplashLoaded(true);
      onModeChangeRef.current?.(true);
    } else {
      setSplashLoaded(false);
      onModeChangeRef.current?.(false);
    }
  }, [splashUrl]);

  const canTrySplash = Boolean(splashUrl && !splashFailed);

  return (
    <>
      {!canTrySplash || !splashLoaded ? <img className={baseClass} src={pixelUrl} alt={alt} /> : null}
      {canTrySplash ? (
        <img
          ref={imgRef}
          className={`${baseClass} splash`}
          src={splashUrl!}
          alt={alt}
          referrerPolicy="no-referrer"
          style={splashLoaded ? undefined : { opacity: 0, position: 'absolute', pointerEvents: 'none' }}
          onLoad={() => {
            setSplashLoaded(true);
            onModeChangeRef.current?.(true);
          }}
          onError={() => {
            setSplashFailed(true);
            setSplashLoaded(false);
            onModeChangeRef.current?.(false);
          }}
        />
      ) : null}
    </>
  );
}

export function DraftScreen() {
  const arenaId = useGameStore((s) => s.arenaId);
  const localSide = useGameStore((s) => s.localSide);
  const pvp = useGameStore((s) => s.pvp);
  const openSetupScreen = useGameStore((s) => s.openSetupScreen);
  const startDraftMatch = useGameStore((s) => s.startDraftMatch);
  const connectPvpRoom = useGameStore((s) => s.connectPvpRoom);
  const sendPvpDraftProgress = useGameStore((s) => s.sendPvpDraftProgress);
  const submitPvpDraft = useGameStore((s) => s.submitPvpDraft);

  const isPvpDrafting = Boolean(pvp && pvp.connected && pvp.roomStage === 'DRAFTING');

  const catalogVersion = useGameStore((s) => s.catalogVersion);
  const pool = useMemo(() => DRAFT_CHARACTERS.map(enrichCharacter), [catalogVersion]);
  const byId = useMemo(() => Object.fromEntries(pool.map((c) => [c.id, c])), [pool]);

  const [draftSeed, setDraftSeed] = useState<string>(() => {
    if (pvp?.draftSeed) return pvp.draftSeed;
    if (typeof window !== 'undefined') {
      const fromUrl = new URLSearchParams(window.location.search).get('sala')?.trim().toUpperCase();
      if (fromUrl) return fromUrl;
    }
    return makeRandomDraftCode();
  });
  const [slots, setSlots] = useState<Array<string | null>>(() => Array(14).fill(null));
  const [rerollsLeft, setRerollsLeft] = useState<number>(3);
  const [packNonce, setPackNonce] = useState<number>(0);
  const [inspectId, setInspectId] = useState<string | null>(null);
  const [swapFromIdx, setSwapFromIdx] = useState<number | null>(null);
  const [note, setNote] = useState<string>('');
  const [hasActiveSplash, setHasActiveSplash] = useState<boolean>(false);

  // Roleta animada de sorteio de Tier a cada nova vaga
  const [rollingTier, setRollingTier] = useState<DraftTier | null>(null);

  // Sincroniza seed quando entra em Draft PvP pela sala
  useEffect(() => {
    if (isPvpDrafting && pvp?.draftSeed && pvp.draftSeed !== draftSeed) {
      setDraftSeed(pvp.draftSeed);
      setSlots(Array(14).fill(null));
      setRerollsLeft(3);
      setPackNonce(0);
      setInspectId(null);
      setNote('');
    }
  }, [isPvpDrafting, pvp?.draftSeed, draftSeed]);

  const [scale, setScale] = useState(1);
  useEffect(() => {
    const update = () => {
      setScale(Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H));
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const [, setModularTick] = useState(0);
  useEffect(() => subscribeModularSprites(() => setModularTick((t) => t + 1)), []);

  // Cada jogador recebe a MESMA quantidade de Tiers (4 S, 5 A, 4 B, 1 C), em posições e ordem aleatórias!
  const playerSalt = isPvpDrafting ? localSide : 'home';
  const { tierBySlot, pickOrder } = useMemo(
    () => generatePlayerDraftPlan(draftSeed, playerSalt),
    [draftSeed, playerSalt]
  );

  // Próximo slot livre seguindo a ordem aleatória pickOrder
  const currentStepIndex = useMemo(() => pickOrder.findIndex((slotIdx) => !slots[slotIdx]), [pickOrder, slots]);
  const activeSlotIdx = currentStepIndex >= 0 ? pickOrder[currentStepIndex]! : -1;
  const isFull = activeSlotIdx < 0;

  // Dispara animação curta da roleta de Tier ao abrir uma nova vaga
  useEffect(() => {
    if (isFull) {
      setRollingTier(null);
      return;
    }
    const seq: DraftTier[] = ['C', 'B', 'A', 'S', 'B', 'A'];
    let tick = 0;
    setRollingTier(seq[0]!);
    const iv = window.setInterval(() => {
      tick++;
      if (tick >= 6) {
        window.clearInterval(iv);
        setRollingTier(null);
      } else {
        setRollingTier(seq[tick % seq.length]!);
      }
    }, 65);
    return () => window.clearInterval(iv);
  }, [activeSlotIdx, packNonce, isFull]);

  const pickedSet = useMemo(() => new Set(slots.filter((id): id is string => Boolean(id))), [slots]);

  const remainingTiers = useMemo(() => {
    const rem: Record<DraftTier, number> = { S: 0, A: 0, B: 0, C: 0 };
    for (let i = 0; i < 14; i++) {
      if (!slots[i]) rem[tierBySlot[i]!]++;
    }
    return rem;
  }, [slots, tierBySlot]);

  const currentPack = useMemo(() => {
    if (isFull) return [];
    const slotPos = SLOT_DEF[activeSlotIdx]!.p;
    const slotTier = tierBySlot[activeSlotIdx]!;
    return rollPackForSlot(
      pool,
      slotPos,
      slotTier,
      pickedSet,
      `${draftSeed}_${playerSalt}_slot_${activeSlotIdx}_roll_${packNonce}`
    );
  }, [isFull, activeSlotIdx, tierBySlot, pool, pickedSet, draftSeed, playerSalt, packNonce]);

  const cur: EnrichedDraftChar = useMemo(() => {
    if (inspectId && byId[inspectId]) return byId[inspectId]!;
    if (currentPack[0]) return currentPack[0];
    const firstPicked = slots.find((id): id is string => Boolean(id));
    if (firstPicked && byId[firstPicked]) return byId[firstPicked]!;
    return pool[0]!;
  }, [inspectId, byId, currentPack, slots, pool]);

  const curInPack = currentPack.some((c) => c.id === cur.id);
  const curSlotIndex = slots.indexOf(cur.id);

  const handleSlotClick = useCallback(
    (idx: number) => {
      if (swapFromIdx !== null) {
        if (swapFromIdx === idx) {
          setSwapFromIdx(null);
          setNote('');
          return;
        }
        const next = slots.slice();
        const tmp = next[swapFromIdx] ?? null;
        next[swapFromIdx] = next[idx] ?? null;
        next[idx] = tmp;
        setSlots(next);
        setSwapFromIdx(null);
        setNote('Posição trocada com sucesso!');
        return;
      }
      const id = slots[idx];
      if (id) {
        setInspectId(id);
      }
    },
    [swapFromIdx, slots]
  );

  const pickFromPack = useCallback(
    (charId: string) => {
      if (isFull || rollingTier || slots.includes(charId)) return;
      const next = slots.slice();
      next[activeSlotIdx] = charId;
      setSlots(next);
      setInspectId(null);
      setSwapFromIdx(null);
      setNote('');
      if (isPvpDrafting) {
        const nextCount = next.filter(Boolean).length;
        sendPvpDraftProgress(nextCount);
      }
    },
    [isFull, rollingTier, slots, activeSlotIdx, isPvpDrafting, sendPvpDraftProgress]
  );

  const handleRerollPack = useCallback(() => {
    if (isFull || rerollsLeft <= 0) return;
    setRerollsLeft((r) => r - 1);
    setPackNonce((n) => n + 1);
    setInspectId(null);
    setNote('Novas 3 cartas sorteadas mantendo o mesmo Tier!');
  }, [isFull, rerollsLeft]);

  const handleNewDraft = useCallback(() => {
    if (isPvpDrafting) return;
    const nextSeed = makeRandomDraftCode();
    setDraftSeed(nextSeed);
    setSlots(Array(14).fill(null));
    setRerollsLeft(3);
    setPackNonce(0);
    setInspectId(null);
    setNote('');
  }, [isPvpDrafting]);

  const handleAutoComplete = useCallback(() => {
    const next = slots.slice();
    const used = new Set(next.filter((id): id is string => Boolean(id)));
    for (const slotIdx of pickOrder) {
      if (next[slotIdx]) continue;
      const pack = rollPackForSlot(
        pool,
        SLOT_DEF[slotIdx]!.p,
        tierBySlot[slotIdx]!,
        used,
        `${draftSeed}_${playerSalt}_auto_${slotIdx}_${packNonce}`
      );
      const best = pack.sort((a, b) => b.geral - a.geral)[0];
      if (best) {
        next[slotIdx] = best.id;
        used.add(best.id);
      }
    }
    setSlots(next);
    setInspectId(null);
    setNote('Elenco completo por sorteio!');
    if (isPvpDrafting) {
      sendPvpDraftProgress(14);
    }
  }, [slots, pickOrder, pool, tierBySlot, draftSeed, playerSalt, packNonce, isPvpDrafting, sendPvpDraftProgress]);

  const handleConfirmTeam = useCallback(
    (aiVsAi = false) => {
      if (slots.some((s) => !s)) return;
      const homeIds = slots.filter((id): id is string => Boolean(id));

      if (isPvpDrafting) {
        submitPvpDraft(homeIds);
        return;
      }

      // Rival recebe a MESMA quantidade de Tiers (4 S, 5 A, 4 B, 1 C), mas distribuídos em posições independentes!
      const awayPlan = generatePlayerDraftPlan(draftSeed, 'away');
      const usedByHome = new Set(slots.filter((id): id is string => Boolean(id)));
      const rivalUsed = new Set<string>();
      const rivalSlots: Array<string | null> = Array(14).fill(null);

      for (const slotIdx of awayPlan.pickOrder) {
        const slotPos = SLOT_DEF[slotIdx]!.p;
        const slotTier = awayPlan.tierBySlot[slotIdx]!;
        const combinedExclude = new Set<string>([...usedByHome, ...rivalUsed]);
        let pack = rollPackForSlot(pool, slotPos, slotTier, combinedExclude, `${draftSeed}_away_${slotIdx}`);
        if (pack.length === 0 || pack[0]!.tier !== slotTier) {
          pack = rollPackForSlot(pool, slotPos, slotTier, rivalUsed, `${draftSeed}_away_fb_${slotIdx}`);
        }
        const pick = pack[0];
        if (pick) {
          rivalSlots[slotIdx] = pick.id;
          rivalUsed.add(pick.id);
        }
      }

      const awayIds = rivalSlots.filter((id): id is string => Boolean(id));
      startDraftMatch({
        homeDraftIds: homeIds,
        awayDraftIds: awayIds,
        arenaId,
        homeFormation: '4-3-3',
        awayFormation: '4-3-3',
        aiVsAi,
      });
    },
    [slots, isPvpDrafting, submitPvpDraft, draftSeed, pool, startDraftMatch, arenaId]
  );

  const handleJoinPvpWithDraft = useCallback(() => {
    if (slots.some((s) => !s)) return;
    const homeIds = slots.slice(0, 11).filter((id): id is string => Boolean(id));
    if (isPvpDrafting) {
      submitPvpDraft(homeIds);
      return;
    }
    connectPvpRoom(draftSeed, undefined, {
      draftIds: homeIds,
      displayName: `Draft ${draftSeed}`,
      arenaId,
      roomMode: 'draft',
    });
  }, [slots, isPvpDrafting, submitPvpDraft, draftSeed, connectPvpRoom, arenaId]);

  // Atalhos de teclado: 1/2/3 selecionam carta, Enter recruta, R re-sorteia, Esc menu
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'Escape' && !isPvpDrafting) {
        e.preventDefault();
        openSetupScreen();
        return;
      }
      if (!isFull && !rollingTier && (e.key === '1' || e.key === '2' || e.key === '3')) {
        const card = currentPack[Number(e.key) - 1];
        if (card) {
          e.preventDefault();
          setInspectId(card.id);
        }
      } else if (!isFull && !rollingTier && e.key === 'Enter' && curInPack) {
        e.preventDefault();
        pickFromPack(cur.id);
      } else if (!isFull && !rollingTier && (e.key === 'r' || e.key === 'R')) {
        e.preventDefault();
        handleRerollPack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPvpDrafting, isFull, rollingTier, currentPack, curInPack, cur.id, pickFromPack, handleRerollPack, openSetupScreen]);

  const filledChars = slots.map((id) => (id ? byId[id] : null)).filter(Boolean) as EnrichedDraftChar[];
  const count = filledChars.length;
  const teamBondSummary = useMemo(
    () => computeDraftTeamBonds(filledChars.map((c) => c.raw)),
    [filledChars]
  );
  const teamArchetype = useMemo(
    () =>
      filledChars.length > 0
        ? getTeamArchetype(
            filledChars.map((c) => ({
              id: c.id,
              role: c.raw.role,
              stats: c.raw.stats,
            }))
          )
        : null,
    [filledChars]
  );
  const avgGeral = count ? Math.round(filledChars.reduce((sum, c) => sum + c.geral, 0) / count) : 0;
  const topStars = filledChars.filter((c) => c.tier === 'S' || c.tier === 'A').length;

  const curSpr = getDraftCharPortrait(cur.raw.catalogIndex, cur.pos === 'GOL', 'home', cur.tier === 'S', cur.id);
  const activeTier = !isFull ? tierBySlot[activeSlotIdx]! : 'S';
  const activePos = !isFull ? SLOT_DEF[activeSlotIdx]!.p : 'RES';
  const displayTier = rollingTier ?? activeTier;

  const opponentLobbySeat = pvp ? (localSide === 'home' ? pvp.awayPlayer : pvp.homePlayer) : undefined;

  return (
    <div className="dr-viewport">
      <div className="dr-app" style={{ transform: `scale(${scale})` }}>
        <div className="mn-sea" />
        <div className="mn-waves" />

        {/* TOPO */}
        <header className="mn-win dr-top">
          <div className="mn-wt">{isPvpDrafting ? `DRAFT PvP · SALA ${pvp?.roomCode}` : 'DRAFT POR SORTEIO'}</div>
          <div className="dr-rnd">
            <h1>MONTE SEU TIME</h1>
            <div className="sub">
              Cota justa: <b>4× S · 5× A · 4× B · 1× C</b> em posições e ordem aleatórias.
            </div>
          </div>

          <div className="dr-quota-bar">
            {(['S', 'A', 'B', 'C'] as DraftTier[]).map((t) => (
              <span
                key={t}
                className="dr-qpill"
                style={{
                  borderColor: TIER_COLOR[t][0],
                  opacity: remainingTiers[t] > 0 ? 1 : 0.35,
                }}
              >
                <b style={{ color: TIER_COLOR[t][0] }}>{t}</b>
                <em>restam {remainingTiers[t]}</em>
              </span>
            ))}
          </div>

          {isPvpDrafting && opponentLobbySeat ? (
            <div className="dr-pvp-live">
              <span>RIVAL:</span>
              <b>
                {opponentLobbySeat.draftSubmitted
                  ? '✓ Pronto (14/14)'
                  : `${opponentLobbySeat.draftProgress}/14`}
              </b>
            </div>
          ) : null}

          <div className="dr-sp" />
          {!isPvpDrafting ? (
            <button className="dr-chip" onClick={handleNewDraft}>
              🎲 Novo sorteio
            </button>
          ) : null}
          <button className="dr-chip" onClick={handleAutoComplete} disabled={isFull}>
            ⚡ Completar rápido
          </button>
          <button className="dr-chip" onClick={openSetupScreen}>
            ‹ Menu
          </button>
        </header>

        {/* ESQUERDA: ROLETA DE TIER + 3 CARTAS SORTEADAS */}
        <section className="mn-win dr-pool" aria-label="Sorteio da vaga atual">
          <div className="mn-wt">
            {isFull
              ? 'ELENCO COMPLETO · 14/14'
              : `ESCOLHA ${count + 1}/14 · ${POS_FULL[activePos].toUpperCase()}`}
          </div>

          {!isFull ? (
            <div className="dr-pack-wrap">
              {/* Banner da Roleta de Tier */}
              <div
                className={`dr-roulette-box ${rollingTier ? 'spinning' : 'landed'}`}
                style={{
                  borderColor: TIER_COLOR[displayTier][0],
                  boxShadow: rollingTier
                    ? `0 0 18px ${TIER_COLOR[displayTier][0]}55`
                    : `0 0 28px ${TIER_COLOR[displayTier][0]}77`,
                }}
              >
                <span
                  className="dr-roulette-badge"
                  style={{
                    background: `linear-gradient(180deg,${TIER_COLOR[displayTier][0]},${TIER_COLOR[displayTier][1]})`,
                    color: displayTier === 'S' || displayTier === 'C' ? '#1c1200' : '#fff',
                  }}
                >
                  TIER {displayTier}
                </span>
                <div className="dr-roulette-info">
                  <strong>
                    {rollingTier
                      ? '🎲 Sorteando o Tier da vaga...'
                      : `✨ Saiu TIER ${activeTier} para ${POS_FULL[activePos]}!`}
                  </strong>
                  <small>
                    {rollingTier
                      ? 'Aguarde o sorteio das 3 cartas...'
                      : 'Clique numa carta para ver a ficha ou clique em ESCOLHER'}
                  </small>
                </div>
              </div>

              {/* 3 Cartas Sorteadas */}
              <div className={`dr-pack-grid ${rollingTier ? 'dimmed' : ''}`}>
                {currentPack.map((c, idx) => {
                  const spr = getDraftCharPortrait(c.raw.catalogIndex, c.pos === 'GOL', 'home', c.tier === 'S', c.id);
                  const isSel = c.id === cur.id;
                  return (
                    <div
                      key={c.id}
                      className={`dr-cd dr-pack-cd ${isSel ? 'on' : ''}`}
                      style={{
                        ['--tc' as string]: TIER_COLOR[c.tier][0],
                        ['--tc2' as string]: TIER_COLOR[c.tier][1],
                      }}
                      onClick={() => setInspectId(c.id)}
                      onDoubleClick={() => pickFromPack(c.id)}
                    >
                      <span className="dr-tier">{c.tier}</span>
                      <span className="dr-cost">#{idx + 1}</span>
                      <div className="art">
                        <DraftArtImg splashUrl={c.splashUrl} pixelUrl={spr.pimg} />
                      </div>
                      <div className="info">
                        <div className="nm">{c.shortName}</div>
                        <div className="meta">
                          <span className="dr-pos">{c.pos}</span>
                          <span className="dr-ovr">{c.geral}</span>
                        </div>
                      </div>
                      <button
                        className="dr-pick-mini"
                        disabled={Boolean(rollingTier)}
                        onClick={(e) => {
                          e.stopPropagation();
                          pickFromPack(c.id);
                        }}
                      >
                        ESCOLHER
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="dr-pack-actions">
                <button
                  className="dr-chip"
                  style={{ width: '100%' }}
                  disabled={rerollsLeft <= 0 || Boolean(rollingTier)}
                  onClick={handleRerollPack}
                >
                  🔄 Trocar 3 cartas deste Tier ({rerollsLeft} restantes)
                </button>
              </div>
            </div>
          ) : (
            <div className="dr-pack-done">
              <div className="dr-pack-done-icon">⚡</div>
              <h2>Elenco 14/14 fechado!</h2>
              <p>
                {isPvpDrafting
                  ? 'Clique em ENVIAR ELENCO PvP à direita para ir ao Lobby e iniciar a partida contra seu amigo!'
                  : 'Ambos os times têm exatamente 4× S · 5× A · 4× B · 1× C em posições sorteadas.'}
              </p>
              {!isPvpDrafting ? (
                <button className="dr-chip" onClick={handleNewDraft}>
                  🎲 Sortear outro elenco
                </button>
              ) : null}
            </div>
          )}
        </section>

        {/* CENTRO: FICHA DO ATLETA */}
        <section
          className="mn-win dr-det"
          aria-label="Ficha do atleta"
          style={{
            ['--tc' as string]: TIER_COLOR[cur.tier][0],
            ['--tc2' as string]: TIER_COLOR[cur.tier][1],
          }}
        >
          <div className="mn-wt">FICHA DO ATLETA</div>
          <div className="dr-hero">
            <div className="dr-frame">
              <span className="dr-cb a" />
              <span className="dr-cb b" />
              <span className="dr-cb c" />
              <span className="dr-cb d" />
              <DraftArtImg
                splashUrl={cur.splashUrl}
                pixelUrl={curSpr.img}
                baseClass="big"
                alt={cur.name}
                onModeChange={setHasActiveSplash}
              />
              <span className="dr-fb">{hasActiveSplash ? 'SPLASH ART' : 'PIXEL ART'}</span>
              <span className="dr-bigtier">{cur.tier}</span>
              <div className="tag">
                {hasActiveSplash ? 'SPLASH ART VINCULADA' : 'ADICIONE IMAGEM NO PAINEL ADMIN'}
              </div>
            </div>

            <div className="dr-who">
              <h2>{cur.name}</h2>
              <div className="row">
                <span className="dr-tg t">TIER {cur.tier}</span>
                <span className="dr-tg">{POS_FULL[cur.pos]}</span>
                <span className="dr-tg">{cur.elemLabel}</span>
              </div>
              <div className="dr-ovrbox">
                <b>{cur.geral}</b>
                <span>GERAL</span>
              </div>
              <div className="dr-stats">
                {cur.stats6.map((st) => (
                  <div key={st.key} className="dr-sr">
                    <em>{st.label}</em>
                    <div className="dr-bar">
                      <i
                        style={{
                          ['--w' as string]: `${st.value}%`,
                          ['--c' as string]: statBarColor(st.value),
                        }}
                      />
                    </div>
                    <b style={{ color: statNumColor(st.value) }}>{st.value}</b>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="dr-sec">HABILIDADES</div>
          <div className="dr-sks">
            {cur.skills.map((sk, idx) => (
              <div key={`${cur.id}-sk-${idx}`} className="dr-sk" style={{ ['--c' as string]: sk.color }}>
                <i />
                <span>{sk.name}</span>
                <em>{sk.typeLabel}</em>
                <u>{sk.elem}</u>
              </div>
            ))}
          </div>

          <div className="dr-note" role="status">
            {note}
          </div>

          <div className="dr-act">
            {!isFull && curInPack ? (
              <button className="dr-go" disabled={Boolean(rollingTier)} onClick={() => pickFromPack(cur.id)}>
                ★ ESCOLHER {cur.shortName.toUpperCase()} ({POS_FULL[activePos].toUpperCase()})
              </button>
            ) : curSlotIndex >= 0 ? (
              <button
                className="dr-go"
                style={{
                  background:
                    swapFromIdx === curSlotIndex
                      ? 'linear-gradient(180deg,#ef4444,#b91c1c)'
                      : 'linear-gradient(180deg,#38bdf8,#0284c7)',
                  color: '#fff',
                }}
                onClick={() => {
                  if (swapFromIdx === curSlotIndex) {
                    setSwapFromIdx(null);
                    setNote('');
                  } else {
                    setSwapFromIdx(curSlotIndex);
                    setNote(`Clique em qualquer vaga no campo ou na reserva para trocar com ${cur.shortName}!`);
                  }
                }}
              >
                {swapFromIdx === curSlotIndex
                  ? '✕ CANCELAR TROCA'
                  : `⇄ TROCAR ${cur.shortName.toUpperCase()} DE VAGA (CAMPO ↔ RESERVA)`}
              </button>
            ) : (
              <button className="dr-go no" disabled>
                SELECIONE UMA CARTA SORTEADA À ESQUERDA
              </button>
            )}
          </div>
        </section>

        {/* DIREITA: SEU TIME · 4-3-3 + 3 RESERVAS + AÇÕES VISÍVEIS */}
        <aside className="mn-win dr-team" aria-label="Seu time 4-3-3">
          <div className="mn-wt">SEU TIME · 4-3-3</div>
          <div className="dr-pitch dr-pitch-compact">
            {SLOT_DEF.slice(0, 11).map((d, idx) => {
              const id = slots[idx];
              const p = id ? byId[id] : null;
              const isActive = idx === activeSlotIdx;
              const spr = p
                ? getDraftCharPortrait(p.raw.catalogIndex, p.pos === 'GOL', 'home', p.tier === 'S', p.id)
                : null;
              return (
                <button
                  key={`st-${idx}`}
                  className={`dr-slot ${p ? 'f' : ''} ${isActive || swapFromIdx !== null ? 'hl' : ''}`}
                  style={{
                    left: d.x,
                    top: d.y,
                    ...(p ? { ['--tc' as string]: TIER_COLOR[p.tier][0] } : {}),
                    ...(swapFromIdx === idx ? { boxShadow: '0 0 0 4px #38bdf8' } : {}),
                  }}
                  title={
                    swapFromIdx !== null
                      ? `Clique para trocar para esta vaga (${d.p})`
                      : p
                        ? `${p.name} (Tier ${p.tier} · OVR ${p.geral})`
                        : `Vaga ${d.p}`
                  }
                  onClick={() => handleSlotClick(idx)}
                >
                  <span className="c">
                    {p && spr ? (
                      <DraftArtImg splashUrl={p.splashUrl} pixelUrl={spr.pimg} />
                    ) : isActive ? (
                      '?'
                    ) : (
                      d.p
                    )}
                  </span>
                  {p ? <span className="tb">{p.tier}</span> : null}
                  <span className="n">{p ? p.shortName : isActive ? 'SORTEIO' : ''}</span>
                </button>
              );
            })}
          </div>

          <div className="dr-rl">RESERVAS</div>
          <div className="dr-res">
            {SLOT_DEF.slice(11).map((d, k) => {
              const idx = 11 + k;
              const id = slots[idx];
              const p = id ? byId[id] : null;
              const isActive = idx === activeSlotIdx;
              const spr = p
                ? getDraftCharPortrait(p.raw.catalogIndex, p.pos === 'GOL', 'home', p.tier === 'S', p.id)
                : null;
              return (
                <button
                  key={`res-${idx}`}
                  className={`dr-slot ${p ? 'f' : ''} ${isActive || swapFromIdx !== null ? 'hl' : ''}`}
                  style={{
                    ...(p ? { ['--tc' as string]: TIER_COLOR[p.tier][0] } : {}),
                    ...(swapFromIdx === idx ? { boxShadow: '0 0 0 4px #38bdf8' } : {}),
                  }}
                  title={
                    swapFromIdx !== null
                      ? `Clique para trocar para Reserva ${k + 1}`
                      : p
                        ? `${p.name} (Tier ${p.tier} · OVR ${p.geral})`
                        : `Reserva ${k + 1}`
                  }
                  onClick={() => handleSlotClick(idx)}
                >
                  <span className="c">
                    {p && spr ? (
                      <DraftArtImg splashUrl={p.splashUrl} pixelUrl={spr.pimg} />
                    ) : isActive ? (
                      '?'
                    ) : (
                      d.p
                    )}
                  </span>
                  {p ? <span className="tb">{p.tier}</span> : null}
                  <span className="n">{p ? p.shortName : isActive ? 'SORTEIO' : ''}</span>
                </button>
              );
            })}
          </div>

          <div className="dr-sum">
            <div>
              <span>GERAL</span>
              <b>{avgGeral || '—'}</b>
            </div>
            <div>
              <span>ESCALADOS</span>
              <b>{count}/14</b>
            </div>
            <div>
              <span>CRAQUES S/A</span>
              <b>{topStars}</b>
            </div>
          </div>

          {teamArchetype || teamBondSummary.bonds.length > 0 ? (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 6,
                marginTop: 6,
                padding: '6px 8px',
                borderRadius: 10,
                background: 'rgba(15, 23, 42, 0.72)',
                border: '1px solid rgba(250, 204, 21, 0.35)',
              }}
            >
              {teamArchetype ? (
                <span
                  title={FLY_ARCHETYPE_META[teamArchetype].summary}
                  style={{
                    fontSize: 11,
                    fontWeight: 900,
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: FLY_ARCHETYPE_META[teamArchetype].color,
                    color: '#0b1224',
                  }}
                >
                  {FLY_ARCHETYPE_META[teamArchetype].icon} {FLY_ARCHETYPE_META[teamArchetype].shortName}
                </span>
              ) : null}
              {teamBondSummary.bonds.length === 0 ? (
                <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 700 }}>
                  Junte 3+ da mesma escola ou duplas canônicas para Vínculos
                </span>
              ) : (
                teamBondSummary.bonds.map((b) => (
                  <span
                    key={b.id}
                    title={b.description}
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      padding: '2px 8px',
                      borderRadius: 999,
                      background: 'rgba(250, 204, 21, 0.18)',
                      border: `1px solid ${b.color}`,
                      color: '#fef08a',
                    }}
                  >
                    {b.icon} {b.name}
                  </span>
                ))
              )}
            </div>
          ) : null}

          <div className="dr-team-btns">
            {isPvpDrafting ? (
              <button
                className={`dr-go dr-fin ${isFull ? '' : 'no'}`}
                disabled={!isFull}
                onClick={() => handleConfirmTeam(false)}
              >
                {isFull ? '✓ ENVIAR TIME PARA SALA PvP ▶' : `FALTAM ${14 - count} ESCOLHAS`}
              </button>
            ) : (
              <>
                <button
                  className={`dr-go dr-fin ${isFull ? '' : 'no'}`}
                  disabled={!isFull}
                  onClick={() => handleConfirmTeam(false)}
                >
                  {isFull ? '★ JOGAR vs IA ▶' : `FALTAM ${14 - count} ESCOLHAS`}
                </button>
                <div className="dr-team-subbtns">
                  <button
                    className={`dr-subbtn pvp ${isFull ? '' : 'no'}`}
                    disabled={!isFull}
                    onClick={handleJoinPvpWithDraft}
                  >
                    🌐 JOGAR PvP
                  </button>
                  <button
                    className={`dr-subbtn ai ${isFull ? '' : 'no'}`}
                    disabled={!isFull}
                    onClick={() => handleConfirmTeam(true)}
                  >
                    👁 IA vs IA
                  </button>
                </div>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
