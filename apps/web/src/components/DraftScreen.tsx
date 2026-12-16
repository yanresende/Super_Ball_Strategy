import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DRAFT_CHARACTERS,
  ELEMENT_META,
  HISSATSU_LIBRARY,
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
type PosFilter = 'TODOS' | DraftPos;

const BUDGET = 150;
const TIER_COST: Record<DraftTier, number> = { S: 24, A: 16, B: 10, C: 6 };
const TIER_COLOR: Record<DraftTier, [string, string]> = {
  S: ['#ffd24a', '#ff9d1a'],
  A: ['#c88aff', '#7a3ad8'],
  B: ['#5db3ff', '#2d62c8'],
  C: ['#a8d8b0', '#4a9a6a'],
};
const TIER_RANK: Record<DraftTier, number> = { S: 0, A: 1, B: 2, C: 3 };

const POS_FULL: Record<DraftPos, string> = {
  GOL: 'Goleiro',
  DEF: 'Defensor',
  MEI: 'Meio-campo',
  ATA: 'Atacante',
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

// Mapa opcional de splash arts transparentes (~768x1024). Quando preenchido, carrega com lazy-load e faz fallback para pixel art.
const SPLASH_URLS: Record<string, string> = {};

interface EnrichedDraftChar {
  raw: DraftCharacter;
  id: string;
  name: string;
  shortName: string;
  pos: DraftPos;
  tier: DraftTier;
  cost: number;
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
  const velStat = c.vel ?? Math.min(96, Math.max(54, c.stats.mov * 20 + (c.tier === 'S' ? 14 : c.tier === 'A' ? 10 : 6)));
  const folStat = c.fol ?? Math.min(95, Math.max(60, 62 + (c.tier === 'S' ? 24 : c.tier === 'A' ? 18 : c.tier === 'B' ? 12 : 6) + (c.catalogIndex % 7)));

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
    cost: TIER_COST[c.tier],
    elemLabel: ELEMENT_META[c.element].label,
    splashUrl: (c.imageUrl && c.imageUrl.trim()) || SPLASH_URLS[c.id] || null,
    stats6,
    geral,
    skills,
  };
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
      {(!canTrySplash || !splashLoaded) ? <img className={baseClass} src={pixelUrl} alt={alt} /> : null}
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

  const catalogVersion = useGameStore((s) => s.catalogVersion);
  const pool = useMemo(() => DRAFT_CHARACTERS.map(enrichCharacter), [catalogVersion]);
  const byId = useMemo(() => Object.fromEntries(pool.map((c) => [c.id, c])), [pool]);

  const [selId, setSelId] = useState<string>(() => byId['shuuya-gouenji']?.id ?? pool[0]!.id);
  const [posFilter, setPosFilter] = useState<PosFilter>('TODOS');
  const [tierFilter, setTierFilter] = useState<DraftTier | null>(null);
  const [slots, setSlots] = useState<Array<string | null>>(() => Array(14).fill(null));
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

  const usedPoints = useMemo(
    () => slots.reduce((sum, id) => sum + (id ? (byId[id]?.cost ?? 0) : 0), 0),
    [slots, byId]
  );

  const filteredList = useMemo(
    () =>
      pool
        .filter((c) => (posFilter === 'TODOS' || c.pos === posFilter) && (!tierFilter || c.tier === tierFilter))
        .sort((a, b) => TIER_RANK[a.tier] - TIER_RANK[b.tier] || b.geral - a.geral),
    [pool, posFilter, tierFilter]
  );

  const cur = byId[selId] ?? filteredList[0] ?? pool[0]!;
  const curSlotIndex = slots.indexOf(cur.id);

  const canAfford = useCallback(
    (c: EnrichedDraftChar, currentSlots: Array<string | null>) => {
      const u = currentSlots.reduce((sum, id) => sum + (id ? (byId[id]?.cost ?? 0) : 0), 0);
      return u + c.cost <= BUDGET;
    },
    [byId]
  );

  const findFreeSlot = useCallback((c: EnrichedDraftChar, currentSlots: Array<string | null>) => {
    let idx = SLOT_DEF.findIndex((d, k) => d.p === c.pos && !currentSlots[k]);
    if (idx < 0) idx = SLOT_DEF.findIndex((d, k) => d.p === 'RES' && !currentSlots[k]);
    return idx;
  }, []);

  const recruit = useCallback(
    (id: string, targetSlotIndex?: number) => {
      const c = byId[id];
      if (!c || slots.includes(id)) return;
      const idx =
        targetSlotIndex !== undefined &&
        !slots[targetSlotIndex] &&
        (SLOT_DEF[targetSlotIndex]!.p === c.pos || SLOT_DEF[targetSlotIndex]!.p === 'RES')
          ? targetSlotIndex
          : findFreeSlot(c, slots);
      if (idx < 0) {
        setNote(`Sem vaga para ${POS_FULL[c.pos]} e reservas cheias.`);
        return;
      }
      if (!canAfford(c, slots)) {
        setNote('Pontos insuficientes. Remova alguém ou escolha um tier menor.');
        return;
      }
      const next = slots.slice();
      next[idx] = id;
      setSlots(next);
      setNote('');
    },
    [byId, slots, findFreeSlot, canAfford]
  );

  const removeSlot = useCallback(
    (idx: number) => {
      const next = slots.slice();
      next[idx] = null;
      setSlots(next);
      setNote('');
    },
    [slots]
  );

  const handleAutoComplete = useCallback(() => {
    const next = slots.slice();
    for (let i = 0; i < SLOT_DEF.length; i++) {
      if (next[i]) continue;
      const left = next.filter((v, k) => !v && k >= i).length;
      const used = next.reduce((sum, id) => sum + (id ? (byId[id]?.cost ?? 0) : 0), 0);
      const cap = Math.ceil((BUDGET - used) / Math.max(1, left)) + 3;
      const free = pool.filter(
        (c) =>
          !next.includes(c.id) &&
          (SLOT_DEF[i]!.p === 'RES' || c.pos === SLOT_DEF[i]!.p) &&
          used + c.cost <= BUDGET
      );
      const ok = free.filter((c) => c.cost <= cap).sort((a, b) => b.geral - a.geral);
      const pick = ok[0] ?? free.sort((a, b) => a.cost - b.cost || b.geral - a.geral)[0];
      if (pick) next[i] = pick.id;
    }
    setSlots(next);
    setNote('');
  }, [slots, byId, pool]);

  const handleClear = useCallback(() => {
    setSlots(Array(14).fill(null));
    setNote('');
  }, []);

  const handleConfirmTeam = useCallback(
    (aiVsAi = false) => {
      const filledCount = slots.filter(Boolean).length;
      if (filledCount < 14) return;
      const homeIds = slots.slice(0, 11).filter((id): id is string => Boolean(id));

      // Monta um rival equilibrado dentro do mesmo orçamento (150 pts) usando o pool restante
      const usedByHome = new Set(slots.filter((id): id is string => Boolean(id)));
      const rivalSlots: Array<string | null> = Array(14).fill(null);
      for (let i = 0; i < SLOT_DEF.length; i++) {
        const left = 14 - i;
        const used = rivalSlots.reduce((sum, id) => sum + (id ? (byId[id]?.cost ?? 0) : 0), 0);
        const cap = Math.ceil((BUDGET - used) / left) + 3;
        const free = pool.filter(
          (c) =>
            !usedByHome.has(c.id) &&
            !rivalSlots.includes(c.id) &&
            (SLOT_DEF[i]!.p === 'RES' || c.pos === SLOT_DEF[i]!.p) &&
            used + c.cost <= BUDGET
        );
        const ok = free.filter((c) => c.cost <= cap).sort((a, b) => b.geral - a.geral);
        const pick = ok[0] ?? free.sort((a, b) => a.cost - b.cost || b.geral - a.geral)[0];
        if (pick) rivalSlots[i] = pick.id;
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
    [slots, byId, pool, startDraftMatch, arenaId]
  );

  // Navegação por teclado (setas nas cartas, Enter recruta/remove, 1–5 filtros, Esc menu)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        openSetupScreen();
        return;
      }
      const posKeys: PosFilter[] = ['TODOS', 'GOL', 'DEF', 'MEI', 'ATA'];
      if (e.key >= '1' && e.key <= '5') {
        e.preventDefault();
        setPosFilter(posKeys[Number(e.key) - 1]!);
        return;
      }
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) && filteredList.length > 0) {
        e.preventDefault();
        const idx = filteredList.findIndex((c) => c.id === cur.id);
        const curIdx = idx < 0 ? 0 : idx;
        const delta =
          e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' ? 3 : -3;
        const nextIdx = Math.max(0, Math.min(filteredList.length - 1, curIdx + delta));
        setSelId(filteredList[nextIdx]!.id);
        setNote('');
        return;
      }
      if (e.key === 'Enter' && target?.tagName !== 'BUTTON') {
        e.preventDefault();
        if (curSlotIndex >= 0) removeSlot(curSlotIndex);
        else recruit(cur.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [filteredList, cur.id, curSlotIndex, recruit, removeSlot, openSetupScreen]);

  const draftedTeam = useMemo(
    () => slots.filter((id): id is string => Boolean(id)).map((id) => byId[id]!).filter(Boolean),
    [slots, byId]
  );
  const count = draftedTeam.length;
  const avgGeral = count
    ? Math.round(draftedTeam.reduce((sum, c) => sum + c.geral, 0) / count)
    : 0;
  const topStars = draftedTeam.filter((c) => c.tier === 'S' || c.tier === 'A').length;
  const isFull = count === 14;

  const curSpr = getDraftCharPortrait(cur.raw.catalogIndex, cur.pos === 'GOL', 'home', cur.tier === 'S', cur.id);
  const canRecruitCur = curSlotIndex < 0 && canAfford(cur, slots) && findFreeSlot(cur, slots) >= 0;

  return (
    <div className="dr-viewport">
      <div className="dr-app" style={{ transform: `scale(${scale})` }}>
        <div className="mn-sea" />
        <div className="mn-waves" />

        {/* TOPO */}
        <header className="mn-win dr-top">
          <div className="mn-wt">DRAFT</div>
          <div className="dr-rnd">
            <h1>MONTE SEU TIME</h1>
            <div className="sub">Escolha 14 atletas dentro do orçamento. Tier maior custa mais pontos.</div>
          </div>
          <div className="dr-pts">
            <div className="lbl">
              <span>PONTOS DE DRAFT</span>
              <b>
                {usedPoints} / {BUDGET}
              </b>
            </div>
            <div className={`dr-pbar ${usedPoints > BUDGET * 0.9 ? 'warn' : ''}`}>
              <i style={{ width: `${Math.min(100, (usedPoints / BUDGET) * 100).toFixed(1)}%` }} />
            </div>
          </div>
          <div className="dr-sp" />
          <button className="dr-chip" onClick={handleAutoComplete}>
            Completar automático
          </button>
          <button className="dr-chip" onClick={handleClear}>
            Limpar time
          </button>
          <button className="dr-chip" onClick={openSetupScreen}>
            ‹ Menu
          </button>
        </header>

        {/* ESQUERDA: ELENCO DISPONÍVEL */}
        <section className="mn-win dr-pool" aria-label="Elenco disponível">
          <div className="mn-wt">ELENCO DISPONÍVEL · {filteredList.length}</div>
          <div className="dr-frow">
            <span className="dr-ftl">POSIÇÃO</span>
            {(['TODOS', 'GOL', 'DEF', 'MEI', 'ATA'] as PosFilter[]).map((p) => (
              <button
                key={p}
                className={`dr-ft ${posFilter === p ? 'on' : ''}`}
                aria-pressed={posFilter === p}
                onClick={() => setPosFilter(p)}
              >
                {p}
              </button>
            ))}
          </div>
          <div className="dr-frow">
            <span className="dr-ftl">TIER</span>
            {(['S', 'A', 'B', 'C'] as DraftTier[]).map((t) => (
              <button
                key={t}
                className={`dr-ft dr-tfs ${tierFilter === t ? 'on' : ''}`}
                aria-pressed={tierFilter === t}
                onClick={() => setTierFilter((prev) => (prev === t ? null : t))}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="dr-grid">
            {filteredList.map((c) => {
              const got = slots.includes(c.id);
              const cant = !got && !canAfford(c, slots);
              const spr = getDraftCharPortrait(c.raw.catalogIndex, c.pos === 'GOL', 'home', c.tier === 'S', c.id);
              return (
                <button
                  key={c.id}
                  className={`dr-cd ${cur.id === c.id ? 'on' : ''} ${got ? 'got' : ''} ${cant ? 'cant' : ''}`}
                  style={{
                    ['--tc' as string]: TIER_COLOR[c.tier][0],
                    ['--tc2' as string]: TIER_COLOR[c.tier][1],
                  }}
                  aria-pressed={cur.id === c.id}
                  onClick={() => {
                    setSelId(c.id);
                    setNote('');
                  }}
                >
                  <span className="dr-tier">{c.tier}</span>
                  <span className="dr-cost">{c.cost}</span>
                  <div className="art">
                    <DraftArtImg splashUrl={c.splashUrl} pixelUrl={spr.pimg} />
                  </div>
                  {got ? <span className="dr-ck">NO TIME</span> : null}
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
                onModeChange={setHasActiveSplash}
              />
              <span className="dr-fb">
                {hasActiveSplash ? 'SPLASH ART' : 'PIXEL ART (SEM SPLASH)'}
              </span>
              <span className="dr-bigtier">{cur.tier}</span>
              <div className="tag">
                {hasActiveSplash
                  ? 'SPLASH ART VINCULADA'
                  : 'SEM SPLASH · ESPAÇO PARA PNG TRANSPARENTE ~768×1024'}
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
            {curSlotIndex >= 0 ? (
              <button className="dr-go rm" onClick={() => removeSlot(curSlotIndex)}>
                REMOVER DO TIME
              </button>
            ) : (
              <button
                className={`dr-go ${canRecruitCur ? '' : 'no'}`}
                onClick={() => recruit(cur.id)}
              >
                RECRUTAR · {cur.cost} PTS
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
              const hl = !p && d.p === cur.pos && curSlotIndex < 0;
              const spr = p
                ? getDraftCharPortrait(p.raw.catalogIndex, p.pos === 'GOL', 'home', p.tier === 'S', p.id)
                : null;
              return (
                <button
                  key={`st-${idx}`}
                  className={`dr-slot ${p ? 'f' : ''} ${hl ? 'hl' : ''}`}
                  style={{
                    left: d.x,
                    top: d.y,
                    ...(p ? { ['--tc' as string]: TIER_COLOR[p.tier][0] } : {}),
                  }}
                  aria-label={p ? `${p.name} (${d.p})` : `Vaga ${d.p} vazia`}
                  onClick={() => {
                    if (p) {
                      setSelId(p.id);
                      setNote('');
                    } else if (curSlotIndex < 0) {
                      recruit(cur.id, idx);
                    }
                  }}
                >
                  <span className="c">
                    {p && spr ? (
                      <DraftArtImg splashUrl={p.splashUrl} pixelUrl={spr.pimg} />
                    ) : (
                      d.p
                    )}
                  </span>
                  {p ? <span className="tb">{p.tier}</span> : null}
                  <span className="n">{p ? p.shortName : ''}</span>
                </button>
              );
            })}
          </div>

          <div className="dr-rl">RESERVAS</div>
          <div className="dr-res">
            {SLOT_DEF.slice(11).map((d, offset) => {
              const idx = 11 + offset;
              const id = slots[idx];
              const p = id ? byId[id] : null;
              const hl = !p && curSlotIndex < 0;
              const spr = p
                ? getDraftCharPortrait(p.raw.catalogIndex, p.pos === 'GOL', 'home', p.tier === 'S', p.id)
                : null;
              return (
                <button
                  key={`res-${idx}`}
                  className={`dr-slot ${p ? 'f' : ''} ${hl ? 'hl' : ''}`}
                  style={p ? { ['--tc' as string]: TIER_COLOR[p.tier][0] } : undefined}
                  aria-label={p ? `Reserva ${p.name}` : `Vaga reserva ${offset + 1} vazia`}
                  onClick={() => {
                    if (p) {
                      setSelId(p.id);
                      setNote('');
                    } else if (curSlotIndex < 0) {
                      recruit(cur.id, idx);
                    }
                  }}
                >
                  <span className="c">
                    {p && spr ? (
                      <DraftArtImg splashUrl={p.splashUrl} pixelUrl={spr.pimg} />
                    ) : (
                      d.p
                    )}
                  </span>
                  {p ? <span className="tb">{p.tier}</span> : null}
                  <span className="n">{p ? p.shortName : ''}</span>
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
            {isFull ? 'CONFIRMAR TIME ▶' : `FALTAM ${14 - count} ATLETAS`}
          </button>
          {isFull ? (
            <button
              className="dr-go"
              style={{ marginTop: 6, background: 'linear-gradient(180deg,#2b427a,#1a2a54)', color: '#ffd24a' }}
              onClick={() => handleConfirmTeam(true)}
            >
              👁 ASSISTIR IA vs IA
            </button>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
