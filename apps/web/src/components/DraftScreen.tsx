import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DRAFT_CHARACTERS,
  ELEMENT_META,
  HISSATSU_LIBRARY,
  createSeededRng,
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

const SLOT_DEF: SlotDef[] = [
  { p: 'GOL', x: 182, y: 420 },
  { p: 'DEF', x: 22, y: 304 },
  { p: 'DEF', x: 130, y: 322 },
  { p: 'DEF', x: 238, y: 322 },
  { p: 'DEF', x: 346, y: 304 },
  { p: 'MEI', x: 62, y: 184 },
  { p: 'MEI', x: 182, y: 200 },
  { p: 'MEI', x: 302, y: 184 },
  { p: 'ATA', x: 62, y: 62 },
  { p: 'ATA', x: 182, y: 40 },
  { p: 'ATA', x: 302, y: 62 },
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
 * Gera a sequência de Tiers para as 14 vagas usando uma seed determinística.
 * No PvP, ambos os jogadores usando a mesma seed recebem EXATAMENTE o mesmo Tier
 * em cada uma das 14 vagas (4x S, 5x A, 4x B, 1x C ou 3x S, 6x A, 4x B, 1x C),
 * mas com sorteios aleatórios de personagens daquele Tier!
 */
function generateMirrorTierSchedule(seed: string): DraftTier[] {
  const rng = createSeededRng(`schedule_${seed}`);
  const schedule: DraftTier[] = Array(14).fill('B');

  // 1) Goleiro (slot 0): 40% Tier S (Endou/Rococo), 60% Tier A
  const gkIsS = rng.next() < 0.4;
  schedule[0] = gkIsS ? 'S' : 'A';

  // 2) Defensores (slots 1..4): 1 A, 2 B, 1 C (ou 2 A, 1 B, 1 C)
  const defTiers: DraftTier[] =
    rng.next() < 0.55 ? ['A', 'A', 'B', 'B'] : ['A', 'B', 'B', 'C'];
  const defShuffled = shuffleWithRng(defTiers, `${seed}_def`);
  for (let i = 0; i < 4; i++) schedule[1 + i] = defShuffled[i]!;

  // 3) Meias (slots 5..7): sempre 1 Tier S + 1 Tier A + 1 Tier B
  const mfShuffled = shuffleWithRng<DraftTier>(['S', 'A', 'B'], `${seed}_mf`);
  for (let i = 0; i < 3; i++) schedule[5 + i] = mfShuffled[i]!;

  // 4) Atacantes (slots 8..10): 2 Tier S + 1 Tier A (ou 1 S + 2 A se GK já veio S)
  const fwTiers: DraftTier[] = gkIsS ? ['S', 'S', 'A'] : ['S', 'S', 'A'];
  const fwShuffled = shuffleWithRng(fwTiers, `${seed}_fw`);
  for (let i = 0; i < 3; i++) schedule[8 + i] = fwShuffled[i]!;

  // 5) Reservas (slots 11..13): 1 Tier S ou A + 1 Tier B + 1 Tier C
  const resTiers: DraftTier[] = gkIsS ? ['A', 'B', 'C'] : ['S', 'A', 'B'];
  const resShuffled = shuffleWithRng(resTiers, `${seed}_res`);
  for (let i = 0; i < 3; i++) schedule[11 + i] = resShuffled[i]!;

  return schedule;
}

/**
 * Sorteia 3 opções aleatórias do Tier e Posição exatos da vaga (sem repetir atletas já escalados).
 * Caso haja menos de 3 atletas restantes naquela combinação exata, completa com o Tier mais próximo da mesma posição.
 */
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
  const openSetupScreen = useGameStore((s) => s.openSetupScreen);
  const startDraftMatch = useGameStore((s) => s.startDraftMatch);
  const connectPvpRoom = useGameStore((s) => s.connectPvpRoom);

  const catalogVersion = useGameStore((s) => s.catalogVersion);
  const pool = useMemo(() => DRAFT_CHARACTERS.map(enrichCharacter), [catalogVersion]);
  const byId = useMemo(() => Object.fromEntries(pool.map((c) => [c.id, c])), [pool]);

  const [draftSeed, setDraftSeed] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const fromUrl = new URLSearchParams(window.location.search).get('sala')?.trim().toUpperCase();
      if (fromUrl) return fromUrl;
    }
    return makeRandomDraftCode();
  });
  const [seedInput, setSeedInput] = useState<string>(() => draftSeed);
  const [slots, setSlots] = useState<Array<string | null>>(() => Array(14).fill(null));
  const [rerollsLeft, setRerollsLeft] = useState<number>(3);
  const [packNonce, setPackNonce] = useState<number>(0);
  const [inspectId, setInspectId] = useState<string | null>(null);
  const [note, setNote] = useState<string>('');
  const [hasActiveSplash, setHasActiveSplash] = useState<boolean>(false);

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

  // Cronograma de Tiers espelhado (mesmo Tier em cada vaga para Casa e Visitante / PvP!)
  const tierSchedule = useMemo(() => generateMirrorTierSchedule(draftSeed), [draftSeed]);

  const tierSummary = useMemo(() => {
    const counts: Record<DraftTier, number> = { S: 0, A: 0, B: 0, C: 0 };
    for (const t of tierSchedule) counts[t]++;
    return counts;
  }, [tierSchedule]);

  const activeSlotIdx = useMemo(() => slots.findIndex((s) => !s), [slots]);
  const isFull = activeSlotIdx < 0;

  const pickedSet = useMemo(() => new Set(slots.filter((id): id is string => Boolean(id))), [slots]);

  // Pacote atual de 3 cartas sorteadas para a vaga ativa
  const currentPack = useMemo(() => {
    if (isFull) return [];
    const slotPos = SLOT_DEF[activeSlotIdx]!.p;
    const slotTier = tierSchedule[activeSlotIdx]!;
    return rollPackForSlot(
      pool,
      slotPos,
      slotTier,
      pickedSet,
      `${draftSeed}_slot_${activeSlotIdx}_roll_${packNonce}`
    );
  }, [isFull, activeSlotIdx, tierSchedule, pool, pickedSet, draftSeed, packNonce]);

  const cur: EnrichedDraftChar = useMemo(() => {
    if (inspectId && byId[inspectId]) return byId[inspectId]!;
    if (currentPack[0]) return currentPack[0];
    const firstPicked = slots.find((id): id is string => Boolean(id));
    if (firstPicked && byId[firstPicked]) return byId[firstPicked]!;
    return pool[0]!;
  }, [inspectId, byId, currentPack, slots, pool]);

  const curInPack = currentPack.some((c) => c.id === cur.id);
  const curSlotIndex = slots.indexOf(cur.id);

  const pickFromPack = useCallback(
    (charId: string) => {
      if (isFull || slots.includes(charId)) return;
      const next = slots.slice();
      next[activeSlotIdx] = charId;
      setSlots(next);
      setInspectId(null);
      setNote('');
    },
    [isFull, slots, activeSlotIdx]
  );

  const handleRerollPack = useCallback(() => {
    if (isFull || rerollsLeft <= 0) return;
    setRerollsLeft((r) => r - 1);
    setPackNonce((n) => n + 1);
    setInspectId(null);
    setNote('Pacote re-sorteado mantendo o mesmo Tier!');
  }, [isFull, rerollsLeft]);

  const handleNewDraft = useCallback((customSeed?: string) => {
    const nextSeed = (customSeed ?? makeRandomDraftCode()).trim().toUpperCase() || makeRandomDraftCode();
    setDraftSeed(nextSeed);
    setSeedInput(nextSeed);
    setSlots(Array(14).fill(null));
    setRerollsLeft(3);
    setPackNonce(0);
    setInspectId(null);
    setNote('');
  }, []);

  const handleAutoComplete = useCallback(() => {
    const next = slots.slice();
    const used = new Set(next.filter((id): id is string => Boolean(id)));
    for (let i = 0; i < SLOT_DEF.length; i++) {
      if (next[i]) continue;
      const pack = rollPackForSlot(
        pool,
        SLOT_DEF[i]!.p,
        tierSchedule[i]!,
        used,
        `${draftSeed}_auto_${i}_${packNonce}`
      );
      const best = pack.sort((a, b) => b.geral - a.geral)[0];
      if (best) {
        next[i] = best.id;
        used.add(best.id);
      }
    }
    setSlots(next);
    setInspectId(null);
    setNote('Elenco completo por sorteio espelhado!');
  }, [slots, pool, tierSchedule, draftSeed, packNonce]);

  const handleConfirmTeam = useCallback(
    (aiVsAi = false) => {
      if (slots.some((s) => !s)) return;
      const homeIds = slots.slice(0, 11).filter((id): id is string => Boolean(id));

      // Rival recebe EXATAMENTE os mesmos Tiers em cada uma das 14 vagas (personagens aleatórios daquele Tier!)
      const usedByHome = new Set(slots.filter((id): id is string => Boolean(id)));
      const rivalUsed = new Set<string>();
      const rivalSlots: Array<string | null> = Array(14).fill(null);

      for (let i = 0; i < SLOT_DEF.length; i++) {
        const slotPos = SLOT_DEF[i]!.p;
        const slotTier = tierSchedule[i]!;
        // Primeiro tenta sortear sem repetir atletas do jogador da casa (mais variedade)
        const combinedExclude = new Set<string>([...usedByHome, ...rivalUsed]);
        let pack = rollPackForSlot(pool, slotPos, slotTier, combinedExclude, `${draftSeed}_away_${i}`);
        if (pack.length === 0 || pack[0]!.tier !== slotTier) {
          // Se o Tier exato (ex: GK S ou DF S) tiver poucos atletas, permite espelhar do pool sem repetir no time rival
          pack = rollPackForSlot(pool, slotPos, slotTier, rivalUsed, `${draftSeed}_away_mirror_${i}`);
        }
        const pick = pack[0];
        if (pick) {
          rivalSlots[i] = pick.id;
          rivalUsed.add(pick.id);
        }
      }

      const awayIds = rivalSlots.slice(0, 11).filter((id): id is string => Boolean(id));
      startDraftMatch({
        homeDraftIds: homeIds,
        awayDraftIds: awayIds,
        arenaId,
        homeFormation: '4-3-3',
        awayFormation: '4-3-3',
        aiVsAi,
      });
    },
    [slots, tierSchedule, pool, draftSeed, startDraftMatch, arenaId]
  );

  const handleJoinPvpWithDraft = useCallback(() => {
    if (slots.some((s) => !s)) return;
    const homeIds = slots.slice(0, 11).filter((id): id is string => Boolean(id));
    connectPvpRoom(draftSeed, undefined, {
      draftIds: homeIds,
      displayName: `Draft ${draftSeed}`,
      arenaId,
    });
  }, [slots, draftSeed, connectPvpRoom, arenaId]);

  // Atalhos de teclado: 1/2/3 escolhem carta do pacote, R re-sorteia, Esc volta ao menu
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        openSetupScreen();
        return;
      }
      if (!isFull && (e.key === '1' || e.key === '2' || e.key === '3')) {
        const idx = Number(e.key) - 1;
        const card = currentPack[idx];
        if (card) {
          e.preventDefault();
          setInspectId(card.id);
        }
      } else if (!isFull && e.key === 'Enter' && curInPack) {
        e.preventDefault();
        pickFromPack(cur.id);
      } else if (!isFull && (e.key === 'r' || e.key === 'R')) {
        e.preventDefault();
        handleRerollPack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFull, currentPack, curInPack, cur.id, pickFromPack, handleRerollPack, openSetupScreen]);

  const filledChars = slots.map((id) => (id ? byId[id] : null)).filter(Boolean) as EnrichedDraftChar[];
  const count = filledChars.length;
  const avgGeral = count ? Math.round(filledChars.reduce((sum, c) => sum + c.geral, 0) / count) : 0;
  const topStars = filledChars.filter((c) => c.tier === 'S' || c.tier === 'A').length;

  const curSpr = getDraftCharPortrait(cur.raw.catalogIndex, cur.pos === 'GOL', 'home', cur.tier === 'S', cur.id);
  const activeTier = !isFull ? tierSchedule[activeSlotIdx]! : 'S';
  const activePos = !isFull ? SLOT_DEF[activeSlotIdx]!.p : 'RES';

  return (
    <div className="dr-viewport">
      <div className="dr-app" style={{ transform: `scale(${scale})` }}>
        <div className="mn-sea" />
        <div className="mn-waves" />

        {/* TOPO */}
        <header className="mn-win dr-top">
          <div className="mn-wt">DRAFT POR SORTEIO</div>
          <div className="dr-rnd">
            <h1>MONTE SEU TIME</h1>
            <div className="sub">
              Tiers espelhados (PvP justo):{' '}
              <b>
                {tierSummary.S}× S · {tierSummary.A}× A · {tierSummary.B}× B · {tierSummary.C}× C
              </b>{' '}
              — escolha 1 entre 3 sorteados por vaga.
            </div>
          </div>
          <div className="dr-seed-box">
            <label htmlFor="dr-seed-inp">SEED PvP</label>
            <input
              id="dr-seed-inp"
              className="dr-seed-inp"
              value={seedInput}
              onChange={(e) => setSeedInput(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleNewDraft(seedInput);
              }}
              maxLength={12}
              title="Use a mesma Seed no PvP para ambos receberem os mesmos Tiers por vaga"
            />
            <button className="dr-ft on" onClick={() => handleNewDraft(seedInput)}>
              Usar
            </button>
          </div>
          <div className="dr-sp" />
          <button className="dr-chip" onClick={() => handleNewDraft()}>
            🎲 Novo sorteio
          </button>
          <button className="dr-chip" onClick={handleAutoComplete} disabled={isFull}>
            ⚡ Completar rápido
          </button>
          <button className="dr-chip" onClick={openSetupScreen}>
            ‹ Menu
          </button>
        </header>

        {/* ESQUERDA: PACOTE DA VAGA ATUAL (3 CARTAS SORTEADAS) */}
        <section className="mn-win dr-pool" aria-label="Pacote sorteado da vaga">
          <div className="mn-wt">
            {isFull
              ? 'ELENCO COMPLETO · 14/14'
              : `VAGA ${activeSlotIdx + 1}/14 · ${POS_FULL[activePos].toUpperCase()} · TIER ${activeTier}`}
          </div>

          {!isFull ? (
            <div className="dr-pack-wrap">
              <div className="dr-pack-head">
                <span
                  className="dr-pack-tier"
                  style={{
                    background: `linear-gradient(180deg,${TIER_COLOR[activeTier][0]},${TIER_COLOR[activeTier][1]})`,
                    color: activeTier === 'S' || activeTier === 'C' ? '#1c1200' : '#fff',
                  }}
                >
                  TIER {activeTier}
                </span>
                <div>
                  <strong>Escolha 1 entre 3 sorteados</strong>
                  <small>Posição: {POS_FULL[activePos]} · Clique para ver ficha ou 2× para recrutar</small>
                </div>
              </div>

              <div className="dr-pack-grid">
                {currentPack.map((c, idx) => {
                  const spr = getDraftCharPortrait(c.raw.catalogIndex, c.pos === 'GOL', 'home', c.tier === 'S', c.id);
                  const isSel = c.id === cur.id;
                  return (
                    <button
                      key={c.id}
                      className={`dr-cd dr-pack-cd ${isSel ? 'on' : ''}`}
                      style={{
                        ['--tc' as string]: TIER_COLOR[c.tier][0],
                        ['--tc2' as string]: TIER_COLOR[c.tier][1],
                      }}
                      aria-pressed={isSel}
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
                    </button>
                  );
                })}
              </div>

              <div className="dr-pack-actions">
                <button
                  className="dr-chip"
                  style={{ width: '100%' }}
                  disabled={rerollsLeft <= 0}
                  onClick={handleRerollPack}
                >
                  🔄 Trocar 3 cartas do Tier {activeTier} ({rerollsLeft} restantes)
                </button>
              </div>

              <div className="dr-schedule-strip">
                <div className="dr-schedule-title">CRONOGRAMA ESPELHADO (14 VAGAS)</div>
                <div className="dr-schedule-pills">
                  {tierSchedule.map((t, idx) => {
                    const done = Boolean(slots[idx]);
                    const isCur = idx === activeSlotIdx;
                    return (
                      <span
                        key={idx}
                        className={`dr-sch-pill t-${t} ${done ? 'done' : ''} ${isCur ? 'cur' : ''}`}
                        title={`Vaga ${idx + 1}: ${SLOT_DEF[idx]!.p} (Tier ${t})`}
                      >
                        <small>{SLOT_DEF[idx]!.p}</small>
                        <b>{t}</b>
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="dr-pack-done">
              <div className="dr-pack-done-icon">⚡</div>
              <h2>Time 14/14 fechado!</h2>
              <p>
                Seu rival receberá exatamente a mesma distribuição de Tiers (
                <b>
                  {tierSummary.S}× S · {tierSummary.A}× A · {tierSummary.B}× B · {tierSummary.C}× C
                </b>
                ) com personagens aleatórios de Super Onze.
              </p>
              <p style={{ fontSize: 14, color: '#9ab0e0' }}>
                Clique em qualquer jogador no campo à direita para revisar os atributos ou inicie a partida!
              </p>
              <button className="dr-chip" onClick={() => handleNewDraft()}>
                🎲 Sortear outro time
              </button>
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
              <span className="dr-fb">{hasActiveSplash ? 'SPLASH ART' : 'PIXEL ART (SEM SPLASH)'}</span>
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
              <button className="dr-go" onClick={() => pickFromPack(cur.id)}>
                ★ ESCOLHER {cur.shortName.toUpperCase()} (VAGA {activeSlotIdx + 1}/14)
              </button>
            ) : curSlotIndex >= 0 ? (
              <button className="dr-go no" disabled>
                ✓ ESCALADO NA VAGA {curSlotIndex + 1} ({SLOT_DEF[curSlotIndex]!.p})
              </button>
            ) : (
              <button className="dr-go no" disabled>
                SELECIONE UMA CARTA DO PACOTE À ESQUERDA
              </button>
            )}
          </div>
        </section>

        {/* DIREITA: SEU TIME · 4-3-3 + 3 RESERVAS */}
        <aside className="mn-win dr-team" aria-label="Seu time 4-3-3">
          <div className="mn-wt">SEU TIME · 4-3-3</div>
          <div className="dr-pitch">
            {SLOT_DEF.slice(0, 11).map((d, idx) => {
              const id = slots[idx];
              const p = id ? byId[id] : null;
              const slotTier = tierSchedule[idx]!;
              const spr = p
                ? getDraftCharPortrait(p.raw.catalogIndex, p.pos === 'GOL', 'home', p.tier === 'S', p.id)
                : null;
              const isActive = idx === activeSlotIdx;
              return (
                <button
                  key={`st-${idx}`}
                  className={`dr-slot ${p ? 'f' : ''} ${isActive ? 'hl' : ''}`}
                  style={{
                    left: d.x,
                    top: d.y,
                    ['--tc' as string]: TIER_COLOR[p ? p.tier : slotTier][0],
                  }}
                  title={
                    p
                      ? `${p.name} (Tier ${p.tier} · OVR ${p.geral})`
                      : `Vaga ${idx + 1}: ${d.p} · Tier ${slotTier}`
                  }
                  onClick={() => {
                    if (p) setInspectId(p.id);
                  }}
                >
                  <span className="c">
                    {p && spr ? (
                      <DraftArtImg splashUrl={p.splashUrl} pixelUrl={spr.pimg} />
                    ) : (
                      d.p
                    )}
                  </span>
                  <span className="tb">{p ? p.tier : slotTier}</span>
                  <span className="n">{p ? p.shortName : `T-${slotTier}`}</span>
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
              const slotTier = tierSchedule[idx]!;
              const spr = p
                ? getDraftCharPortrait(p.raw.catalogIndex, p.pos === 'GOL', 'home', p.tier === 'S', p.id)
                : null;
              const isActive = idx === activeSlotIdx;
              return (
                <button
                  key={`res-${idx}`}
                  className={`dr-slot ${p ? 'f' : ''} ${isActive ? 'hl' : ''}`}
                  style={{ ['--tc' as string]: TIER_COLOR[p ? p.tier : slotTier][0] }}
                  title={
                    p
                      ? `${p.name} (Tier ${p.tier} · OVR ${p.geral})`
                      : `Reserva ${k + 1} · Tier ${slotTier}`
                  }
                  onClick={() => {
                    if (p) setInspectId(p.id);
                  }}
                >
                  <span className="c">
                    {p && spr ? (
                      <DraftArtImg splashUrl={p.splashUrl} pixelUrl={spr.pimg} />
                    ) : (
                      d.p
                    )}
                  </span>
                  <span className="tb">{p ? p.tier : slotTier}</span>
                  <span className="n">{p ? p.shortName : `T-${slotTier}`}</span>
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

          <button
            className={`dr-go dr-fin ${isFull ? '' : 'no'}`}
            disabled={!isFull}
            onClick={() => handleConfirmTeam(false)}
          >
            {isFull ? 'CONFIRMAR TIME (vs IA) ▶' : `FALTAM ${14 - count} ESCOLHAS`}
          </button>
          {isFull ? (
            <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
              <button
                className="dr-go"
                style={{
                  flex: 1,
                  height: 44,
                  fontSize: 13,
                  background: 'linear-gradient(180deg,#22c55e,#15803d)',
                  color: '#fff',
                }}
                onClick={handleJoinPvpWithDraft}
              >
                🌐 PvP ({draftSeed})
              </button>
              <button
                className="dr-go"
                style={{
                  flex: 1,
                  height: 44,
                  fontSize: 13,
                  background: 'linear-gradient(180deg,#2b427a,#1a2a54)',
                  color: '#ffd24a',
                }}
                onClick={() => handleConfirmTeam(true)}
              >
                👁 IA vs IA
              </button>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
