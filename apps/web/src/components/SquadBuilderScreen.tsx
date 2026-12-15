import { useMemo, useState } from 'react';
import {
  ALL_PLAYER_TEMPLATES,
  ELEMENT_META,
  FORMATION_ANCHORS,
  SCHOOL_PRESETS,
  TEAM_CAP_BUDGET,
  TEAM_TACTIC_META,
  computeSquadCapCost,
  decodeSquadCode,
  encodeSquadCode,
  type CustomSquadConfig,
  type FormationType,
  type PositionRole,
  type SchoolId,
  type TacticalStance,
  type TeamTacticId,
} from '@raio-tatico/shared-engine';
import { useGameStore } from '../store/gameStore';

const FORMATIONS: FormationType[] = ['4-3-3', '4-2-3-1', '3-5-2', '4-4-2'];
const STANCES: Array<{ id: TacticalStance; label: string }> = [
  { id: 'possession', label: 'Posse e Controle' },
  { id: 'high_press', label: 'Pressão Alta' },
  { id: 'low_block', label: 'Retranca' },
  { id: 'counter', label: 'Contra-Ataque' },
];
const TACTICS: TeamTacticId[] = [
  'formacao_relampago',
  'espiral_mare',
  'armadilha_polar',
  'tempestade_pressao',
];

export function SquadBuilderScreen() {
  const savedSquad = useGameStore((s) => s.customSquad);
  const saveCustomSquad = useGameStore((s) => s.saveCustomSquad);
  const openSetupScreen = useGameStore((s) => s.openSetupScreen);
  const startNewMatch = useGameStore((s) => s.startNewMatch);

  const [draft, setDraft] = useState<CustomSquadConfig>(() => ({
    ...savedSquad,
    unitCatalogIndexes: [...savedSquad.unitCatalogIndexes],
  }));
  const [activeSlot, setActiveSlot] = useState<number>(9); // Slot 9 = centroavante por padrão
  const [roleFilter, setRoleFilter] = useState<'ALL' | PositionRole>('ALL');
  const [schoolFilter, setSchoolFilter] = useState<'ALL' | SchoolId>('ALL');
  const [importText, setImportText] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const totalCap = computeSquadCapCost(draft.unitCatalogIndexes);
  const overCap = totalCap > TEAM_CAP_BUDGET;
  const squadCode = useMemo(() => encodeSquadCode(draft), [draft]);
  const usedSet = useMemo(() => new Set(draft.unitCatalogIndexes), [draft.unitCatalogIndexes]);

  const filteredPool = useMemo(() => {
    return ALL_PLAYER_TEMPLATES.filter((p) => {
      if (activeSlot === 0 && p.role !== 'GK') return false;
      if (activeSlot > 0 && activeSlot < 11 && p.role === 'GK') return false;
      if (roleFilter !== 'ALL' && p.role !== roleFilter) return false;
      if (schoolFilter !== 'ALL' && p.schoolId !== schoolFilter) return false;
      return true;
    });
  }, [activeSlot, roleFilter, schoolFilter]);

  const assignPlayerToSlot = (catalogIndex: number) => {
    if (usedSet.has(catalogIndex)) {
      setFeedback('Este atleta já está no seu elenco de 14 jogadores.');
      return;
    }
    const next = [...draft.unitCatalogIndexes];
    next[activeSlot] = catalogIndex;
    const newCap = computeSquadCapCost(next);
    setDraft({ ...draft, unitCatalogIndexes: next });
    setFeedback(
      newCap > TEAM_CAP_BUDGET
        ? `Atenção: orçamento em ${newCap}/${TEAM_CAP_BUDGET} pts! Reduza antes de salvar.`
        : null
    );
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(squadCode);
      setFeedback(`Código ${squadCode} copiado para a área de transferência!`);
    } catch {
      setFeedback(`Código pronto: ${squadCode}`);
    }
  };

  const handleImportCode = () => {
    const res = decodeSquadCode(importText, draft.displayName);
    if (!res.ok) {
      setFeedback(res.error);
      return;
    }
    setDraft(res.config);
    setImportText('');
    setFeedback('Elenco importado com sucesso!');
  };

  const handleSaveAndPlay = () => {
    if (overCap) {
      setFeedback(`Excedeu o Cap de ${TEAM_CAP_BUDGET} pontos!`);
      return;
    }
    saveCustomSquad(draft);
    startNewMatch({ useCustomHome: true });
  };

  const handleSaveAndBack = () => {
    if (overCap) {
      setFeedback(`Excedeu o Cap de ${TEAM_CAP_BUDGET} pontos!`);
      return;
    }
    saveCustomSquad(draft);
    openSetupScreen();
  };

  const anchors = FORMATION_ANCHORS[draft.formation];

  return (
    <div className="setup-screen">
      <div className="setup-container" style={{ maxWidth: 1180 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 900, color: '#fbbf24' }}>
              🛠️ MONTADOR CUSTOMIZADO (CAP {TEAM_CAP_BUDGET} PTS)
            </h1>
            <div style={{ fontSize: 11, color: '#94a3b8' }}>
              Escolha 11 titulares (1 GK + 10 linha) e 3 reservas SUB entre os 56 atletas. Salvo automaticamente no navegador.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" onClick={openSetupScreen}>
              Voltar
            </button>
            <button className="btn" disabled={overCap} onClick={handleSaveAndBack}>
              Salvar Elenco
            </button>
            <button className="btn-commit" disabled={overCap} onClick={handleSaveAndPlay}>
              ⚡ SALVAR & JOGAR
            </button>
          </div>
        </div>

        <div className="builder-grid">
          {/* Coluna Esquerda: 14 slots do elenco */}
          <div className="dock-card" style={{ gap: 8 }}>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input
                className="select-mini"
                style={{ flex: 1 }}
                value={draft.displayName}
                maxLength={24}
                onChange={(e) => setDraft({ ...draft, displayName: e.target.value })}
                placeholder="Nome do Time"
              />
              <span
                className="round-badge"
                style={{
                  background: overCap ? '#991b1b' : '#14532d',
                  color: '#fff',
                  borderColor: overCap ? '#f87171' : '#4ade80',
                }}
              >
                CAP: {totalCap}/{TEAM_CAP_BUDGET}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 4 }}>
              <select
                className="select-mini"
                value={draft.formation}
                onChange={(e) => setDraft({ ...draft, formation: e.target.value as FormationType })}
              >
                {FORMATIONS.map((f) => (
                  <option key={f} value={f}>
                    Formação {f}
                  </option>
                ))}
              </select>
              <select
                className="select-mini"
                value={draft.stance}
                onChange={(e) => setDraft({ ...draft, stance: e.target.value as TacticalStance })}
              >
                {STANCES.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.label}
                  </option>
                ))}
              </select>
              <select
                className="select-mini"
                value={draft.teamTacticId}
                onChange={(e) => setDraft({ ...draft, teamTacticId: e.target.value as TeamTacticId })}
              >
                {TACTICS.map((tid) => (
                  <option key={tid} value={tid}>
                    {TEAM_TACTIC_META[tid].name}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ fontSize: 10, fontWeight: 800, color: '#fbbf24' }}>
              CLIQUE EM UM SLOT PARA SUBSTITUIR O ATLETA:
            </div>

            <div className="roster-list" style={{ maxHeight: 330, overflowY: 'auto' }}>
              {draft.unitCatalogIndexes.map((catIdx, slotIdx) => {
                const tpl = ALL_PLAYER_TEMPLATES.find((p) => p.catalogIndex === catIdx)!;
                const slotLabel = slotIdx < 11 ? anchors[slotIdx]?.label ?? tpl.positionLabel : `SUB${slotIdx - 10}`;
                return (
                  <div
                    key={slotIdx}
                    className={`roster-row ${activeSlot === slotIdx ? 'selected' : ''}`}
                    style={{ gridTemplateColumns: '34px 1fr 20px 38px 32px' }}
                    onClick={() => setActiveSlot(slotIdx)}
                  >
                    <span className="pos-chip" style={slotIdx >= 11 ? { background: '#312e81' } : undefined}>
                      {slotLabel}
                    </span>
                    <span className="unit-name-wrap">
                      {tpl.name}
                      <span style={{ fontSize: 9, color: '#94a3b8' }}>({SCHOOL_PRESETS[tpl.schoolId].shortTag})</span>
                    </span>
                    <span className="elem-pill" style={{ background: ELEMENT_META[tpl.element].color }}>
                      {ELEMENT_META[tpl.element].short}
                    </span>
                    <span style={{ fontSize: 9, color: '#cbd5e1', textAlign: 'right' }}>
                      {tpl.role === 'GK' ? `G${tpl.stats.gol}` : `C${tpl.stats.chu}`}
                    </span>
                    <span style={{ fontSize: 10, fontWeight: 900, color: '#fbbf24', textAlign: 'right' }}>
                      {tpl.capCost}p
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Código Compartilhável RT1 */}
            <div style={{ borderTop: '1px solid #263861', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 5 }}>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <code style={{ flex: 1, fontSize: 11, background: '#090f1d', padding: '4px 8px', borderRadius: 5, color: '#38bdf8' }}>
                  {squadCode}
                </code>
                <button className="btn" onClick={() => void handleCopyCode()}>
                  Copiar Código
                </button>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  className="select-mini"
                  style={{ flex: 1 }}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder="Colar código RT1-... para importar"
                />
                <button className="btn" onClick={handleImportCode} disabled={!importText.trim()}>
                  Importar
                </button>
              </div>
              {feedback ? <div style={{ fontSize: 10, color: overCap ? '#f87171' : '#4ade80' }}>{feedback}</div> : null}
            </div>
          </div>

          {/* Coluna Direita: Pool dos 56 Atletas */}
          <div className="dock-card" style={{ gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 900, color: '#38bdf8' }}>
                CATÁLOGO OFICIAL ({filteredPool.length} disponíveis para {activeSlot === 0 ? 'GK' : activeSlot < 11 ? `Titular #${activeSlot}` : `SUB ${activeSlot - 10}`})
              </span>
              <div style={{ display: 'flex', gap: 4 }}>
                {(['ALL', 'FW', 'MF', 'DF', 'GK'] as const).map((r) => (
                  <button
                    key={r}
                    className={`btn ${roleFilter === r ? 'active' : ''}`}
                    style={{ padding: '3px 7px', fontSize: 10 }}
                    onClick={() => setRoleFilter(r)}
                  >
                    {r === 'ALL' ? 'Todos' : r}
                  </button>
                ))}
                <select
                  className="select-mini"
                  value={schoolFilter}
                  onChange={(e) => setSchoolFilter(e.target.value as 'ALL' | SchoolId)}
                >
                  <option value="ALL">Todos Colégios</option>
                  <option value="estrela">Escola Estrela</option>
                  <option value="cascata">Colégio Cascata</option>
                  <option value="pico_branco">Pico Branco</option>
                  <option value="trovao">Academia Trovão</option>
                </select>
              </div>
            </div>

            <div className="builder-pool-grid">
              {filteredPool.map((p) => {
                const inSquad = usedSet.has(p.catalogIndex);
                return (
                  <button
                    key={p.catalogIndex}
                    className={`setup-card ${inSquad ? 'selected' : ''}`}
                    style={{
                      padding: 7,
                      opacity: inSquad ? 0.55 : 1,
                      borderLeft: `3px solid ${ELEMENT_META[p.element].color}`,
                    }}
                    disabled={inSquad}
                    onClick={() => assignPlayerToSlot(p.catalogIndex)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 900 }}>
                      <span>
                        {p.name} <span style={{ fontSize: 9, color: '#94a3b8' }}>({p.positionLabel})</span>
                      </span>
                      <span style={{ color: '#fbbf24' }}>{p.capCost} pts</span>
                    </div>
                    <div style={{ fontSize: 9, color: '#cbd5e1' }}>
                      CHU {p.stats.chu} • DRI {p.stats.dri} • PAS {p.stats.pas} • DEF {p.stats.def} • GOL {p.stats.gol} • MOV {p.stats.mov}
                    </div>
                    <div style={{ fontSize: 9, color: '#64748b' }}>
                      {SCHOOL_PRESETS[p.schoolId].displayName} {inSquad ? '• No Elenco' : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
