import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  computeCharacterOvr,
  type CatalogCharacterRecord,
  type CatalogSkillRecord,
  type DraftTier,
  type ElementType,
  type HissatsuCategory,
  type HissatsuDefinition,
} from '@raio-tatico/shared-engine';
import {
  deleteAdminCharacter,
  deleteAdminSkill,
  fetchAdminAuditLogs,
  fetchAdminCharacters,
  fetchAdminSkills,
  fetchServerHealth,
  getSavedAdminToken,
  getSavedApiBase,
  importMarkdownToServer,
  saveAdminCharacter,
  saveAdminSkill,
  setSavedAdminToken,
  setSavedApiBase,
  syncCatalogFromServer,
  verifyAdminAccess,
  type AuditLogEntry,
  type ServerHealthResponse,
} from '../api/catalogClient';
import { useGameStore } from '../store/gameStore';
import './adminPanel.css';

type AdminTab = 'characters' | 'skills' | 'import' | 'audit';

interface CharacterFormState {
  isEdit: boolean;
  id: string;
  name: string;
  shortName: string;
  tier: DraftTier;
  positionsText: string;
  teamsText: string;
  groupsText: string;
  element: ElementType;
  chu: number;
  dri: number;
  def: number;
  pas: number;
  vel: number;
  fol: number;
  skills: string[];
  imageUrl: string;
  isActive: boolean;
}

interface SkillFormState {
  isEdit: boolean;
  id: string;
  name: string;
  typesText: string;
  element: string;
  category: HissatsuCategory;
  tier: HissatsuDefinition['tier'];
  spiritCost: number;
  staminaCost: number;
  powerBonus: number;
  cooldownTurns: number;
  description: string;
}

const EMPTY_CHAR_FORM: CharacterFormState = {
  isEdit: false,
  id: '',
  name: '',
  shortName: '',
  tier: 'A',
  positionsText: 'Atacante',
  teamsText: '',
  groupsText: 'Escola Raimon (Time Clássico e Caravana Relâmpago)',
  element: 'fire',
  chu: 82,
  dri: 78,
  def: 60,
  pas: 74,
  vel: 82,
  fol: 80,
  skills: [],
  imageUrl: '',
  isActive: true,
};

const EMPTY_SKILL_FORM: SkillFormState = {
  isEdit: false,
  id: '',
  name: '',
  typesText: 'Ofensiva',
  element: 'Fogo',
  category: 'CH',
  tier: 'advanced',
  spiritCost: 10,
  staminaCost: 1,
  powerBonus: 34,
  cooldownTurns: 1,
  description: '',
};

export function AdminPanelScreen() {
  const openSetupScreen = useGameStore((s) => s.openSetupScreen);
  const bumpCatalogVersion = useGameStore((s) => s.bumpCatalogVersion);

  const [apiBase, setApiBase] = useState<string>(() => getSavedApiBase());
  const [tokenInput, setTokenInput] = useState<string>(() => getSavedAdminToken() || 'superonze-admin');
  const [activeToken, setActiveToken] = useState<string>(() => getSavedAdminToken());
  const [authenticated, setAuthenticated] = useState(false);
  const [health, setHealth] = useState<ServerHealthResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error' | 'info'; text: string } | null>(null);

  const [tab, setTab] = useState<AdminTab>('characters');
  const [characters, setCharacters] = useState<CatalogCharacterRecord[]>([]);
  const [skills, setSkills] = useState<CatalogSkillRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  // Filtros de Personagens
  const [charQuery, setCharQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<'ALL' | DraftTier>('ALL');
  const [posFilter, setPosFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

  // Filtros de Habilidades
  const [skillQuery, setSkillQuery] = useState('');
  const [catFilter, setCatFilter] = useState<'ALL' | HissatsuCategory>('ALL');

  // Modais
  const [charModal, setCharModal] = useState<CharacterFormState | null>(null);
  const [imgPreviewErr, setImgPreviewErr] = useState(false);
  const [skillPickerQuery, setSkillPickerQuery] = useState('');
  const [skillModal, setSkillModal] = useState<SkillFormState | null>(null);

  // Importador Markdown
  const [markdownDraft, setMarkdownDraft] = useState('');
  const [replaceAllOnImport, setReplaceAllOnImport] = useState(false);

  const skillNameById = useMemo(() => new Map(skills.map((s) => [s.id, s.name])), [skills]);

  const refreshHealth = useCallback(
    async (baseOverride?: string) => {
      try {
        const h = await fetchServerHealth(baseOverride ?? apiBase);
        setHealth(h);
        return h;
      } catch (err) {
        setHealth(null);
        setNotice({
          kind: 'error',
          text: `Servidor indisponível (${err instanceof Error ? err.message : 'erro de conexão'}). Rode "pnpm dev:server" localmente ou configure a URL do Railway.`,
        });
        return null;
      }
    },
    [apiBase]
  );

  const loadAllAdminData = useCallback(
    async (token: string, baseOverride?: string) => {
      setLoading(true);
      try {
        const [chars, sks, logs, h] = await Promise.all([
          fetchAdminCharacters(token, baseOverride ?? apiBase),
          fetchAdminSkills(token, baseOverride ?? apiBase),
          fetchAdminAuditLogs(token, baseOverride ?? apiBase),
          fetchServerHealth(baseOverride ?? apiBase),
        ]);
        setCharacters(chars);
        setSkills(sks);
        setAuditLogs(logs);
        setHealth(h);
      } catch (err) {
        setNotice({
          kind: 'error',
          text: err instanceof Error ? err.message : 'Falha ao carregar dados do banco.',
        });
      } finally {
        setLoading(false);
      }
    },
    [apiBase]
  );

  useEffect(() => {
    void (async () => {
      await refreshHealth();
      if (activeToken) {
        try {
          await verifyAdminAccess(activeToken, apiBase);
          setAuthenticated(true);
          await loadAllAdminData(activeToken, apiBase);
        } catch {
          setAuthenticated(false);
        }
      }
    })();
  }, [activeToken, apiBase, loadAllAdminData, refreshHealth]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setLoading(true);
    try {
      setSavedApiBase(apiBase);
      const res = await verifyAdminAccess(tokenInput, apiBase);
      if (res.ok) {
        setSavedAdminToken(tokenInput);
        setActiveToken(tokenInput);
        setAuthenticated(true);
        await loadAllAdminData(tokenInput, apiBase);
        setNotice({
          kind: 'success',
          text: `Conectado ao banco (${res.db.driver === 'postgres' ? 'PostgreSQL Railway' : 'JSON Local'}) com ${res.db.charactersCount} personagens.`,
        });
      }
    } catch (err) {
      setAuthenticated(false);
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Falha na autenticação.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    setSavedAdminToken('');
    setActiveToken('');
    setAuthenticated(false);
    setNotice({ kind: 'info', text: 'Sessão administrativa encerrada.' });
  };

  const handleSyncToGame = async () => {
    const res = await syncCatalogFromServer(apiBase);
    if (res.synced) {
      bumpCatalogVersion();
      setNotice({
        kind: 'success',
        text: `Catálogo sincronizado com o jogo: ${res.charactersCount} personagens e ${res.skillsCount} habilidades ativos.`,
      });
    } else {
      setNotice({ kind: 'error', text: 'Não foi possível sincronizar o catálogo com o servidor.' });
    }
  };

  const filteredCharacters = useMemo(() => {
    const q = charQuery.trim().toLowerCase();
    return characters.filter((c) => {
      if (tierFilter !== 'ALL' && c.tier !== tierFilter) return false;
      if (statusFilter === 'ACTIVE' && !c.isActive) return false;
      if (statusFilter === 'INACTIVE' && c.isActive) return false;
      if (posFilter !== 'ALL') {
        const joined = c.positions.join(' ').toLowerCase();
        if (!joined.includes(posFilter.toLowerCase())) return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        c.teams.some((t) => t.toLowerCase().includes(q)) ||
        c.groups.some((g) => g.toLowerCase().includes(q)) ||
        c.skills.some((sid) => sid.toLowerCase().includes(q) || (skillNameById.get(sid) || '').toLowerCase().includes(q))
      );
    });
  }, [characters, charQuery, tierFilter, posFilter, statusFilter, skillNameById]);

  const filteredSkills = useMemo(() => {
    const q = skillQuery.trim().toLowerCase();
    return skills.filter((s) => {
      if (catFilter !== 'ALL' && s.category !== catFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        s.element.toLowerCase().includes(q) ||
        s.types.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [skills, skillQuery, catFilter]);

  const openEditCharacter = (c: CatalogCharacterRecord) => {
    setSkillPickerQuery('');
    setImgPreviewErr(false);
    setCharModal({
      isEdit: true,
      id: c.id,
      name: c.name,
      shortName: c.shortName,
      tier: c.tier,
      positionsText: c.positions.join(', '),
      teamsText: c.teams.join(', '),
      groupsText: c.groups.join(', '),
      element: c.element,
      chu: c.chu,
      dri: c.dri,
      def: c.def,
      pas: c.pas,
      vel: c.vel,
      fol: c.fol,
      skills: [...c.skills],
      imageUrl: c.imageUrl || '',
      isActive: c.isActive,
    });
  };

  const handleSaveCharacter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!charModal || !activeToken) return;
    setLoading(true);
    try {
      const positions = charModal.positionsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const teams = charModal.teamsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const groups = charModal.groupsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const saved = await saveAdminCharacter(
        activeToken,
        {
          id: charModal.id.trim() || undefined,
          name: charModal.name.trim(),
          shortName: charModal.shortName.trim() || undefined,
          tier: charModal.tier,
          positions: positions.length > 0 ? positions : ['Meio-campo'],
          teams,
          groups: groups.length > 0 ? groups : ['Liga Estelar'],
          element: charModal.element,
          chu: charModal.chu,
          dri: charModal.dri,
          def: charModal.def,
          pas: charModal.pas,
          vel: charModal.vel,
          fol: charModal.fol,
          skills: charModal.skills,
          imageUrl: charModal.imageUrl.trim() || null,
          isActive: charModal.isActive,
        },
        charModal.isEdit,
        apiBase
      );

      setCharModal(null);
      await loadAllAdminData(activeToken, apiBase);
      await syncCatalogFromServer(apiBase);
      bumpCatalogVersion();
      setNotice({ kind: 'success', text: `Personagem "${saved.name}" salvo no banco com sucesso!` });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Erro ao salvar personagem.' });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleCharacterActive = async (c: CatalogCharacterRecord) => {
    if (!activeToken) return;
    try {
      await saveAdminCharacter(activeToken, { id: c.id, name: c.name, isActive: !c.isActive }, true, apiBase);
      await loadAllAdminData(activeToken, apiBase);
      await syncCatalogFromServer(apiBase);
      bumpCatalogVersion();
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Erro ao alternar status.' });
    }
  };

  const handleDeleteCharacter = async (c: CatalogCharacterRecord) => {
    if (!activeToken) return;
    if (!window.confirm(`Remover definitivamente "${c.name}" do banco de dados?`)) return;
    setLoading(true);
    try {
      await deleteAdminCharacter(activeToken, c.id, apiBase);
      await loadAllAdminData(activeToken, apiBase);
      await syncCatalogFromServer(apiBase);
      bumpCatalogVersion();
      setNotice({ kind: 'success', text: `Personagem "${c.name}" removido.` });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Erro ao remover personagem.' });
    } finally {
      setLoading(false);
    }
  };

  const openEditSkill = (s: CatalogSkillRecord) => {
    setSkillModal({
      isEdit: true,
      id: s.id,
      name: s.name,
      typesText: s.types.join(', '),
      element: s.element,
      category: s.category,
      tier: s.tier,
      spiritCost: s.spiritCost,
      staminaCost: s.staminaCost,
      powerBonus: s.powerBonus,
      cooldownTurns: s.cooldownTurns,
      description: s.description,
    });
  };

  const handleSaveSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skillModal || !activeToken) return;
    setLoading(true);
    try {
      const types = skillModal.typesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const saved = await saveAdminSkill(
        activeToken,
        {
          id: skillModal.id.trim() || undefined,
          name: skillModal.name.trim(),
          types: types.length > 0 ? types : ['Ofensiva'],
          element: skillModal.element.trim() || 'Neutro',
          category: skillModal.category,
          tier: skillModal.tier,
          spiritCost: skillModal.spiritCost,
          staminaCost: skillModal.staminaCost,
          powerBonus: skillModal.powerBonus,
          cooldownTurns: skillModal.cooldownTurns,
          description: skillModal.description.trim(),
        },
        skillModal.isEdit,
        apiBase
      );
      setSkillModal(null);
      await loadAllAdminData(activeToken, apiBase);
      await syncCatalogFromServer(apiBase);
      bumpCatalogVersion();
      setNotice({ kind: 'success', text: `Habilidade "${saved.name}" salva no banco!` });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Erro ao salvar habilidade.' });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSkill = async (s: CatalogSkillRecord) => {
    if (!activeToken) return;
    if (!window.confirm(`Remover habilidade "${s.name}" do banco de dados?`)) return;
    setLoading(true);
    try {
      await deleteAdminSkill(activeToken, s.id, apiBase);
      await loadAllAdminData(activeToken, apiBase);
      await syncCatalogFromServer(apiBase);
      bumpCatalogVersion();
      setNotice({ kind: 'success', text: `Habilidade "${s.name}" removida.` });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Erro ao remover habilidade.' });
    } finally {
      setLoading(false);
    }
  };

  const handleImportMarkdown = async (useOfficialBundled: boolean) => {
    if (!activeToken) return;
    if (!useOfficialBundled && !markdownDraft.trim()) {
      setNotice({ kind: 'error', text: 'Cole ou carregue o conteúdo do arquivo Markdown antes de importar.' });
      return;
    }
    if (
      replaceAllOnImport &&
      !window.confirm('ATENÇÃO: "Substituir tudo" apaga registros antigos antes de importar. Deseja continuar?')
    ) {
      return;
    }

    setLoading(true);
    try {
      const res = await importMarkdownToServer(
        activeToken,
        {
          markdown: useOfficialBundled ? undefined : markdownDraft,
          replaceAll: replaceAllOnImport,
        },
        apiBase
      );
      await loadAllAdminData(activeToken, apiBase);
      await syncCatalogFromServer(apiBase);
      bumpCatalogVersion();
      setNotice({
        kind: 'success',
        text: `Importação concluída (${res.result.source}): ${res.result.charactersUpserted} personagens e ${res.result.skillsUpserted} habilidades gravados no banco.`,
      });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Erro na importação.' });
    } finally {
      setLoading(false);
    }
  };

  const handleUploadMdFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setMarkdownDraft(text);
    setNotice({ kind: 'info', text: `Arquivo "${file.name}" carregado (${text.length} caracteres). Clique em Importar.` });
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), characters, skills }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `super_onze_catalog_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const previewOvr = useMemo(() => {
    if (!charModal) return 0;
    const positions = charModal.positionsText.split(',').map((s) => s.trim()).filter(Boolean);
    return computeCharacterOvr(positions.length ? positions : ['Meio-campo'], {
      chu: charModal.chu,
      dri: charModal.dri,
      def: charModal.def,
      pas: charModal.pas,
      vel: charModal.vel,
      fol: charModal.fol,
    });
  }, [charModal]);

  return (
    <div className="adm-root">
      <header className="adm-topbar">
        <div className="adm-brand">
          <button className="adm-btn sm" onClick={openSetupScreen}>
            ← Voltar ao Jogo
          </button>
          <div>
            <h1>PAINEL ADMIN · SUPER ONZE</h1>
            <small>Catálogo de Personagens, Hissatsu &amp; Banco PostgreSQL (Railway)</small>
          </div>
        </div>

        <div className="adm-status-pills">
          {health ? (
            <>
              <span className={`adm-pill ${health.db.driver === 'postgres' ? 'ok' : 'warn'}`}>
                BD: {health.db.driver === 'postgres' ? 'PostgreSQL (Railway)' : 'JSON Local (Dev)'}
              </span>
              <span className="adm-pill">
                {health.db.activeCharactersCount}/{health.db.charactersCount} Personagens
              </span>
              <span className="adm-pill">{health.db.skillsCount} Habilidades</span>
            </>
          ) : (
            <span className="adm-pill err">Servidor Offline</span>
          )}
        </div>

        <div className="adm-actions">
          {authenticated && (
            <>
              <button className="adm-btn sm" onClick={handleSyncToGame} disabled={loading}>
                Sincronizar Jogo
              </button>
              <button className="adm-btn sm" onClick={handleLogout}>
                Sair
              </button>
            </>
          )}
        </div>
      </header>

      <main className="adm-container">
        {notice && (
          <div className={`adm-banner ${notice.kind}`}>
            <span>{notice.text}</span>
            <button className="adm-btn sm" onClick={() => setNotice(null)}>
              ✕
            </button>
          </div>
        )}

        {!authenticated ? (
          <form className="adm-auth-card" onSubmit={handleLogin}>
            <h2>Acesso Administrativo</h2>
            <p>
              Conecte-se ao servidor backend para gerenciar os 100 personagens de Super Onze, editar atributos/tiers,
              cadastrar habilidades e sincronizar o banco PostgreSQL no Railway.
            </p>

            <div className="adm-field">
              <label htmlFor="adm-api-base">URL da API (deixe vazio para mesma origem / proxy local)</label>
              <input
                id="adm-api-base"
                className="adm-input"
                placeholder="Ex: https://seu-app.up.railway.app ou vazio"
                value={apiBase}
                onChange={(e) => setApiBase(e.target.value)}
              />
            </div>

            <div className="adm-field">
              <label htmlFor="adm-token">ADMIN_TOKEN</label>
              <input
                id="adm-token"
                type="password"
                className="adm-input"
                placeholder="Token configurado no Railway (dev: superonze-admin)"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                required
              />
            </div>

            {health?.adminAuth?.usingDefaultDevToken && (
              <div className="adm-banner info">
                <span>Modo desenvolvimento detectado: o token padrão local é <strong>superonze-admin</strong>.</span>
              </div>
            )}

            <button type="submit" className="adm-btn primary" style={{ width: '100%' }} disabled={loading}>
              {loading ? 'Verificando...' : 'Entrar no Painel Admin'}
            </button>
          </form>
        ) : (
          <>
            {/* KPIs */}
            {health && (
              <section className="adm-stats-grid">
                <div className="adm-kpi">
                  <small>Total Personagens</small>
                  <strong>{health.db.charactersCount}</strong>
                </div>
                <div className="adm-kpi">
                  <small>Tier S (Lendários)</small>
                  <strong style={{ color: '#ffd24a' }}>{health.db.tierCounts.S}</strong>
                </div>
                <div className="adm-kpi">
                  <small>Tier A (Seleção)</small>
                  <strong style={{ color: '#c084fc' }}>{health.db.tierCounts.A}</strong>
                </div>
                <div className="adm-kpi">
                  <small>Tier B (Nacional)</small>
                  <strong style={{ color: '#60a5fa' }}>{health.db.tierCounts.B}</strong>
                </div>
                <div className="adm-kpi">
                  <small>Tier C (Regional)</small>
                  <strong style={{ color: '#86efac' }}>{health.db.tierCounts.C}</strong>
                </div>
                <div className="adm-kpi">
                  <small>Habilidades Hissatsu</small>
                  <strong>{health.db.skillsCount}</strong>
                </div>
              </section>
            )}

            {/* Tabs */}
            <nav className="adm-tabs">
              <button
                className={`adm-tab ${tab === 'characters' ? 'active' : ''}`}
                onClick={() => setTab('characters')}
              >
                Personagens ({characters.length})
              </button>
              <button
                className={`adm-tab ${tab === 'skills' ? 'active' : ''}`}
                onClick={() => setTab('skills')}
              >
                Habilidades ({skills.length})
              </button>
              <button
                className={`adm-tab ${tab === 'import' ? 'active' : ''}`}
                onClick={() => setTab('import')}
              >
                Importar Markdown &amp; Seed
              </button>
              <button
                className={`adm-tab ${tab === 'audit' ? 'active' : ''}`}
                onClick={() => setTab('audit')}
              >
                Auditoria &amp; Railway ({auditLogs.length})
              </button>
            </nav>

            {/* TAB 1: PERSONAGENS */}
            {tab === 'characters' && (
              <section>
                <div className="adm-toolbar">
                  <input
                    className="adm-input"
                    placeholder="Buscar por nome, time, grupo ou habilidade..."
                    value={charQuery}
                    onChange={(e) => setCharQuery(e.target.value)}
                  />
                  <select
                    className="adm-select"
                    value={tierFilter}
                    onChange={(e) => setTierFilter(e.target.value as 'ALL' | DraftTier)}
                  >
                    <option value="ALL">Todos os Tiers</option>
                    <option value="S">Tier S</option>
                    <option value="A">Tier A</option>
                    <option value="B">Tier B</option>
                    <option value="C">Tier C</option>
                  </select>
                  <select className="adm-select" value={posFilter} onChange={(e) => setPosFilter(e.target.value)}>
                    <option value="ALL">Todas as Posições</option>
                    <option value="Goleiro">Goleiro</option>
                    <option value="Zagueiro">Zagueiro</option>
                    <option value="Lateral">Lateral</option>
                    <option value="Meio">Meio-campo</option>
                    <option value="Atacante">Atacante</option>
                  </select>
                  <select
                    className="adm-select"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
                  >
                    <option value="ALL">Ativos e Inativos</option>
                    <option value="ACTIVE">Somente Ativos</option>
                    <option value="INACTIVE">Somente Inativos</option>
                  </select>
                  <button
                    className="adm-btn primary"
                    style={{ marginLeft: 'auto' }}
                    onClick={() => {
                      setSkillPickerQuery('');
                      setCharModal({ ...EMPTY_CHAR_FORM });
                    }}
                  >
                    + Novo Personagem
                  </button>
                </div>

                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th>Tier</th>
                        <th>Personagem / Time</th>
                        <th>Posição</th>
                        <th>OVR</th>
                        <th>CHU</th>
                        <th>DRI</th>
                        <th>DEF</th>
                        <th>PAS</th>
                        <th>VEL</th>
                        <th>FOL</th>
                        <th>Habilidades</th>
                        <th>Status</th>
                        <th>Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredCharacters.map((c) => (
                        <tr key={c.id} style={{ opacity: c.isActive ? 1 : 0.55 }}>
                          <td>
                            <span className={`adm-tier ${c.tier}`}>{c.tier}</span>
                          </td>
                          <td>
                            <div style={{ fontWeight: 700, color: '#f8fafc' }}>{c.name}</div>
                            <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                              {[...c.teams, ...c.groups].slice(0, 2).join(' · ') || c.id}
                            </div>
                          </td>
                          <td>{c.positions.join(' / ')}</td>
                          <td className="adm-stat-num high">{c.ovr}</td>
                          <td className={`adm-stat-num ${c.chu >= 90 ? 'high' : ''}`}>{c.chu}</td>
                          <td className={`adm-stat-num ${c.dri >= 90 ? 'high' : ''}`}>{c.dri}</td>
                          <td className={`adm-stat-num ${c.def >= 90 ? 'high' : ''}`}>{c.def}</td>
                          <td className={`adm-stat-num ${c.pas >= 90 ? 'high' : ''}`}>{c.pas}</td>
                          <td className={`adm-stat-num ${c.vel >= 90 ? 'high' : ''}`}>{c.vel}</td>
                          <td className={`adm-stat-num ${c.fol >= 90 ? 'high' : ''}`}>{c.fol}</td>
                          <td>
                            <div className="adm-chips">
                              {c.skills.slice(0, 3).map((sid) => (
                                <span key={sid} className="adm-chip">
                                  {skillNameById.get(sid) || sid}
                                </span>
                              ))}
                              {c.skills.length > 3 && <span className="adm-chip">+{c.skills.length - 3}</span>}
                            </div>
                          </td>
                          <td>
                            <button
                              className="adm-btn sm"
                              onClick={() => handleToggleCharacterActive(c)}
                              title="Alternar visibilidade no Draft"
                            >
                              {c.isActive ? 'Ativo' : 'Oculto'}
                            </button>
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button className="adm-btn sm" onClick={() => openEditCharacter(c)}>
                                Editar
                              </button>
                              <button className="adm-btn sm danger" onClick={() => handleDeleteCharacter(c)}>
                                Excluir
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {filteredCharacters.length === 0 && (
                        <tr>
                          <td colSpan={13} style={{ textAlign: 'center', padding: 28, color: '#94a3b8' }}>
                            Nenhum personagem encontrado com os filtros atuais.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* TAB 2: HABILIDADES */}
            {tab === 'skills' && (
              <section>
                <div className="adm-toolbar">
                  <input
                    className="adm-input"
                    placeholder="Buscar habilidade por nome, elemento ou tipo..."
                    value={skillQuery}
                    onChange={(e) => setSkillQuery(e.target.value)}
                  />
                  <select
                    className="adm-select"
                    value={catFilter}
                    onChange={(e) => setCatFilter(e.target.value as 'ALL' | HissatsuCategory)}
                  >
                    <option value="ALL">Todas as Categorias</option>
                    <option value="CH">Chute (CH)</option>
                    <option value="DR">Drible (DR)</option>
                    <option value="BL">Defesa (BL)</option>
                    <option value="GK">Goleiro (GK)</option>
                    <option value="UTIL">Passe / Tática (UTIL)</option>
                  </select>
                  <button
                    className="adm-btn primary"
                    style={{ marginLeft: 'auto' }}
                    onClick={() => setSkillModal({ ...EMPTY_SKILL_FORM })}
                  >
                    + Nova Habilidade
                  </button>
                </div>

                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th>Habilidade</th>
                        <th>Tipos</th>
                        <th>Cat.</th>
                        <th>Elemento</th>
                        <th>Poder</th>
                        <th>Espírito</th>
                        <th>CD</th>
                        <th>Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredSkills.map((s) => (
                        <tr key={s.id}>
                          <td>
                            <div style={{ fontWeight: 700, color: '#f8fafc' }}>{s.name}</div>
                            <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>{s.id}</div>
                          </td>
                          <td>
                            <div className="adm-chips">
                              {s.types.map((t) => (
                                <span key={t} className="adm-chip">
                                  {t}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td>{s.category}</td>
                          <td>{s.element}</td>
                          <td className="adm-stat-num high">+{s.powerBonus}</td>
                          <td className="adm-stat-num">{s.spiritCost}</td>
                          <td className="adm-stat-num">{s.cooldownTurns}t</td>
                          <td>
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button className="adm-btn sm" onClick={() => openEditSkill(s)}>
                                Editar
                              </button>
                              <button className="adm-btn sm danger" onClick={() => handleDeleteSkill(s)}>
                                Excluir
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* TAB 3: IMPORTAR MARKDOWN */}
            {tab === 'import' && (
              <section>
                <div className="adm-card">
                  <h3>Sincronizar Lista Oficial de Super Onze (.md)</h3>
                  <p>
                    Importe diretamente o arquivo <code>docs/lista_completa_de_personagens_de_super_onze.md</code> já
                    embutido no servidor (100 personagens com Tiers S/A/B/C, CHU/DRI/DEF/PAS/VEL/FOL e 246 habilidades)
                    ou envie uma versão atualizada abaixo.
                  </p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                    <button
                      className="adm-btn primary"
                      disabled={loading}
                      onClick={() => handleImportMarkdown(true)}
                    >
                      Reimportar Lista Oficial (Super Onze .md)
                    </button>
                    <button className="adm-btn" onClick={handleExportJson}>
                      Exportar Backup JSON
                    </button>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.85rem' }}>
                      <input
                        type="checkbox"
                        checked={replaceAllOnImport}
                        onChange={(e) => setReplaceAllOnImport(e.target.checked)}
                      />
                      Substituir tudo (apaga registros antigos antes de importar)
                    </label>
                  </div>
                </div>

                <div className="adm-card">
                  <h3>Upload ou Colagem de Markdown Personalizado</h3>
                  <div className="adm-field">
                    <label htmlFor="md-file-upload">Carregar arquivo .md</label>
                    <input id="md-file-upload" type="file" accept=".md,.txt" onChange={handleUploadMdFile} />
                  </div>
                  <div className="adm-field">
                    <label htmlFor="md-textarea">Conteúdo Markdown (tabelas no padrão Super Onze)</label>
                    <textarea
                      id="md-textarea"
                      className="adm-textarea"
                      rows={10}
                      placeholder="Cole aqui o conteúdo de lista_completa_de_personagens_de_super_onze.md..."
                      value={markdownDraft}
                      onChange={(e) => setMarkdownDraft(e.target.value)}
                    />
                  </div>
                  <button
                    className="adm-btn primary"
                    disabled={loading || !markdownDraft.trim()}
                    onClick={() => handleImportMarkdown(false)}
                  >
                    Importar Markdown Colado para o Banco
                  </button>
                </div>
              </section>
            )}

            {/* TAB 4: AUDITORIA & RAILWAY */}
            {tab === 'audit' && (
              <section>
                <div className="adm-card">
                  <h3>Guia Rápido de Deploy no Railway</h3>
                  <p>
                    O repositório já inclui <code>railway.json</code> configurado para construir o monorepo e servir o
                    Jogo + Painel Admin + API REST + PvP WebSocket em um único serviço com PostgreSQL automático.
                  </p>
                  <pre className="adm-code">{`1. Crie um projeto no Railway e conecte este repositório GitHub.
2. Adicione um serviço "PostgreSQL" no mesmo projeto (injeta DATABASE_URL).
3. Nas variáveis do serviço Web/Server, configure:
   - DATABASE_URL = \${{Postgres.DATABASE_URL}}
   - ADMIN_TOKEN  = <sua-senha-forte-admin>
4. O servidor cria as tabelas automaticamente e executa o seed dos 100 personagens
   de lista_completa_de_personagens_de_super_onze.md na primeira inicialização!
5. Acesse https://<seu-dominio>.up.railway.app/admin`}</pre>
                </div>

                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th>Data / Hora</th>
                        <th>Ação</th>
                        <th>Entidade</th>
                        <th>Resumo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditLogs.map((log) => (
                        <tr key={log.id}>
                          <td style={{ whiteSpace: 'nowrap', color: '#94a3b8' }}>
                            {new Date(log.createdAt).toLocaleString('pt-BR')}
                          </td>
                          <td>
                            <span className="adm-chip">{log.action}</span>
                          </td>
                          <td>
                            {log.entityType} / <code>{log.entityId}</code>
                          </td>
                          <td>{log.summary}</td>
                        </tr>
                      ))}
                      {auditLogs.length === 0 && (
                        <tr>
                          <td colSpan={4} style={{ textAlign: 'center', padding: 24, color: '#94a3b8' }}>
                            Nenhuma alteração registrada ainda.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )}
      </main>

      {/* MODAL PERSONAGEM */}
      {charModal && (
        <div className="adm-modal-backdrop" onClick={() => setCharModal(null)}>
          <form className="adm-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSaveCharacter}>
            <div className="adm-modal-head">
              <h3>{charModal.isEdit ? `Editar ${charModal.name}` : 'Novo Personagem'}</h3>
              <button type="button" className="adm-btn sm" onClick={() => setCharModal(null)}>
                ✕
              </button>
            </div>

            <div className="adm-form-grid">
              <div className="adm-field">
                <label>Nome Completo *</label>
                <input
                  className="adm-input"
                  value={charModal.name}
                  onChange={(e) => setCharModal({ ...charModal, name: e.target.value })}
                  required
                />
              </div>
              <div className="adm-field">
                <label>Nome Curto (HUD)</label>
                <input
                  className="adm-input"
                  value={charModal.shortName}
                  onChange={(e) => setCharModal({ ...charModal, shortName: e.target.value })}
                  placeholder="Auto se vazio"
                />
              </div>
              <div className="adm-field">
                <label>Tier</label>
                <select
                  className="adm-select"
                  value={charModal.tier}
                  onChange={(e) => setCharModal({ ...charModal, tier: e.target.value as DraftTier })}
                >
                  <option value="S">S — Elite Mundial / Lendário</option>
                  <option value="A">A — Titular de Seleção / Grande Rival</option>
                  <option value="B">B — Nível Nacional</option>
                  <option value="C">C — Reserva / Nível Regional</option>
                </select>
              </div>
              <div className="adm-field">
                <label>Elemento</label>
                <select
                  className="adm-select"
                  value={charModal.element}
                  onChange={(e) => setCharModal({ ...charModal, element: e.target.value as ElementType })}
                >
                  <option value="fire">Fogo (fire)</option>
                  <option value="wind">Vento (wind)</option>
                  <option value="wood">Bosque (wood)</option>
                  <option value="earth">Terra (earth)</option>
                </select>
              </div>
              <div className="adm-field">
                <label>Posições (separadas por vírgula)</label>
                <input
                  className="adm-input"
                  value={charModal.positionsText}
                  onChange={(e) => setCharModal({ ...charModal, positionsText: e.target.value })}
                  placeholder="Ex: Atacante / Zagueiro"
                />
              </div>
              <div className="adm-field">
                <label>Times (separados por vírgula)</label>
                <input
                  className="adm-input"
                  value={charModal.teamsText}
                  onChange={(e) => setCharModal({ ...charModal, teamsText: e.target.value })}
                  placeholder="Ex: Orpheus (Itália)"
                />
              </div>
              <div className="adm-field">
                <label>Grupos / Arcos (separados por vírgula)</label>
                <input
                  className="adm-input"
                  value={charModal.groupsText}
                  onChange={(e) => setCharModal({ ...charModal, groupsText: e.target.value })}
                />
              </div>
              <div className="adm-field">
                <label>URL Direta da Imagem (.png, .jpg, .webp)</label>
                <input
                  className="adm-input"
                  value={charModal.imageUrl}
                  onChange={(e) => {
                    setImgPreviewErr(false);
                    setCharModal({ ...charModal, imageUrl: e.target.value });
                  }}
                  placeholder="https://.../personagem.png"
                />
                {charModal.imageUrl.trim() && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6 }}>
                    {!imgPreviewErr ? (
                      <img
                        src={charModal.imageUrl.trim()}
                        alt="Prévia"
                        referrerPolicy="no-referrer"
                        onError={() => setImgPreviewErr(true)}
                        style={{
                          width: 48,
                          height: 48,
                          objectFit: 'contain',
                          borderRadius: 6,
                          background: '#0b1120',
                          border: '1px solid rgba(74, 222, 128, 0.45)',
                        }}
                      />
                    ) : (
                      <span style={{ fontSize: '0.76rem', color: '#fca5a5' }}>
                        Link inválido para imagem! Clique com o botão direito na imagem → &quot;Copiar endereço da
                        imagem&quot; (deve terminar em .png, .jpg ou .webp).
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
              <strong style={{ fontSize: '0.85rem', color: '#ffd24a' }}>Atributos (1 a 100) · OVR calculado: {previewOvr}</strong>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.84rem' }}>
                <input
                  type="checkbox"
                  checked={charModal.isActive}
                  onChange={(e) => setCharModal({ ...charModal, isActive: e.target.checked })}
                />
                Personagem ativo no jogo
              </label>
            </div>

            <div className="adm-stats-editor">
              {(
                [
                  ['chu', 'CHU (Chute)'],
                  ['dri', 'DRI (Drible)'],
                  ['def', 'DEF (Defesa)'],
                  ['pas', 'PAS (Passe)'],
                  ['vel', 'VEL (Velocidade)'],
                  ['fol', 'FOL (Fôlego)'],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="adm-stat-slider">
                  <header>
                    <span>{label}</span>
                    <span>{charModal[key]}</span>
                  </header>
                  <input
                    type="range"
                    min={1}
                    max={100}
                    value={charModal[key]}
                    onChange={(e) => setCharModal({ ...charModal, [key]: Number(e.target.value) })}
                  />
                </div>
              ))}
            </div>

            <div className="adm-field">
              <label>Habilidades Principais ({charModal.skills.length} selecionadas)</label>
              <input
                className="adm-input"
                placeholder="Filtrar habilidades disponíveis..."
                value={skillPickerQuery}
                onChange={(e) => setSkillPickerQuery(e.target.value)}
                style={{ marginBottom: 6 }}
              />
              <div className="adm-skill-picker">
                {skills
                  .filter(
                    (s) =>
                      !skillPickerQuery.trim() ||
                      s.name.toLowerCase().includes(skillPickerQuery.toLowerCase()) ||
                      s.id.includes(skillPickerQuery.toLowerCase())
                  )
                  .slice(0, 60)
                  .map((s) => {
                    const selected = charModal.skills.includes(s.id);
                    return (
                      <label key={s.id} className={`adm-skill-opt ${selected ? 'selected' : ''}`}>
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => {
                            const next = selected
                              ? charModal.skills.filter((id) => id !== s.id)
                              : [...charModal.skills, s.id];
                            setCharModal({ ...charModal, skills: next });
                          }}
                        />
                        <span>{s.name}</span>
                      </label>
                    );
                  })}
              </div>
            </div>

            <div className="adm-modal-foot">
              <button type="button" className="adm-btn" onClick={() => setCharModal(null)}>
                Cancelar
              </button>
              <button type="submit" className="adm-btn primary" disabled={loading}>
                {loading ? 'Salvando...' : 'Salvar Personagem'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL HABILIDADE */}
      {skillModal && (
        <div className="adm-modal-backdrop" onClick={() => setSkillModal(null)}>
          <form className="adm-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSaveSkill}>
            <div className="adm-modal-head">
              <h3>{skillModal.isEdit ? `Editar ${skillModal.name}` : 'Nova Habilidade (Hissatsu)'}</h3>
              <button type="button" className="adm-btn sm" onClick={() => setSkillModal(null)}>
                ✕
              </button>
            </div>

            <div className="adm-form-grid">
              <div className="adm-field">
                <label>Nome da Habilidade *</label>
                <input
                  className="adm-input"
                  value={skillModal.name}
                  onChange={(e) => setSkillModal({ ...skillModal, name: e.target.value })}
                  required
                />
              </div>
              <div className="adm-field">
                <label>Tipos (separados por vírgula)</label>
                <input
                  className="adm-input"
                  value={skillModal.typesText}
                  onChange={(e) => setSkillModal({ ...skillModal, typesText: e.target.value })}
                  placeholder="Ofensiva, Defensiva, Drible, Passe"
                />
              </div>
              <div className="adm-field">
                <label>Categoria no Motor</label>
                <select
                  className="adm-select"
                  value={skillModal.category}
                  onChange={(e) => setSkillModal({ ...skillModal, category: e.target.value as HissatsuCategory })}
                >
                  <option value="CH">CH — Chute / Ofensiva</option>
                  <option value="DR">DR — Drible</option>
                  <option value="BL">BL — Bloqueio / Defesa</option>
                  <option value="GK">GK — Goleiro</option>
                  <option value="UTIL">UTIL — Passe / Tática</option>
                </select>
              </div>
              <div className="adm-field">
                <label>Nível (Tier da Técnica)</label>
                <select
                  className="adm-select"
                  value={skillModal.tier}
                  onChange={(e) =>
                    setSkillModal({ ...skillModal, tier: e.target.value as HissatsuDefinition['tier'] })
                  }
                >
                  <option value="quick">Quick</option>
                  <option value="advanced">Advanced</option>
                  <option value="ultimate">Ultimate</option>
                </select>
              </div>
              <div className="adm-field">
                <label>Elemento</label>
                <input
                  className="adm-input"
                  value={skillModal.element}
                  onChange={(e) => setSkillModal({ ...skillModal, element: e.target.value })}
                />
              </div>
              <div className="adm-field">
                <label>Bônus de Poder</label>
                <input
                  type="number"
                  className="adm-input"
                  min={0}
                  max={120}
                  value={skillModal.powerBonus}
                  onChange={(e) => setSkillModal({ ...skillModal, powerBonus: Number(e.target.value) })}
                />
              </div>
              <div className="adm-field">
                <label>Custo de Espírito</label>
                <input
                  type="number"
                  className="adm-input"
                  min={0}
                  max={40}
                  value={skillModal.spiritCost}
                  onChange={(e) => setSkillModal({ ...skillModal, spiritCost: Number(e.target.value) })}
                />
              </div>
              <div className="adm-field">
                <label>Cooldown (Turnos)</label>
                <input
                  type="number"
                  className="adm-input"
                  min={0}
                  max={5}
                  value={skillModal.cooldownTurns}
                  onChange={(e) => setSkillModal({ ...skillModal, cooldownTurns: Number(e.target.value) })}
                />
              </div>
            </div>

            <div className="adm-field">
              <label>Descrição</label>
              <textarea
                className="adm-textarea"
                rows={3}
                value={skillModal.description}
                onChange={(e) => setSkillModal({ ...skillModal, description: e.target.value })}
              />
            </div>

            <div className="adm-modal-foot">
              <button type="button" className="adm-btn" onClick={() => setSkillModal(null)}>
                Cancelar
              </button>
              <button type="submit" className="adm-btn primary" disabled={loading}>
                {loading ? 'Salvando...' : 'Salvar Habilidade'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
