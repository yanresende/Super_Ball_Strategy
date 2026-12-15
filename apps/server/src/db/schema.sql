-- Schema PostgreSQL para Railway (Super Ball Strategy / Raio Tático)
-- Executado automaticamente na inicialização do servidor (idempotente)

CREATE TABLE IF NOT EXISTS characters (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  tier TEXT NOT NULL CHECK (tier IN ('S', 'A', 'B', 'C')),
  positions JSONB NOT NULL DEFAULT '[]'::jsonb,
  teams JSONB NOT NULL DEFAULT '[]'::jsonb,
  groups JSONB NOT NULL DEFAULT '[]'::jsonb,
  element TEXT NOT NULL DEFAULT 'fire',
  chu INTEGER NOT NULL CHECK (chu BETWEEN 1 AND 100),
  dri INTEGER NOT NULL CHECK (dri BETWEEN 1 AND 100),
  def INTEGER NOT NULL CHECK (def BETWEEN 1 AND 100),
  pas INTEGER NOT NULL CHECK (pas BETWEEN 1 AND 100),
  vel INTEGER NOT NULL CHECK (vel BETWEEN 1 AND 100),
  fol INTEGER NOT NULL CHECK (fol BETWEEN 1 AND 100),
  ovr INTEGER NOT NULL CHECK (ovr BETWEEN 1 AND 100),
  skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  image_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_characters_tier ON characters (tier);
CREATE INDEX IF NOT EXISTS idx_characters_active ON characters (is_active);

CREATE TABLE IF NOT EXISTS skills (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  types JSONB NOT NULL DEFAULT '[]'::jsonb,
  element TEXT NOT NULL DEFAULT 'Neutro',
  category TEXT NOT NULL DEFAULT 'CH',
  tier TEXT NOT NULL DEFAULT 'quick',
  spirit_cost INTEGER NOT NULL DEFAULT 8,
  stamina_cost INTEGER NOT NULL DEFAULT 1,
  power_bonus INTEGER NOT NULL DEFAULT 24,
  cooldown_turns INTEGER NOT NULL DEFAULT 1,
  phase TEXT NOT NULL DEFAULT 'finalizacao',
  effect JSONB NOT NULL DEFAULT '{}'::jsonb,
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_skills_category ON skills (category);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id BIGSERIAL PRIMARY KEY,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_created_at ON admin_audit_logs (created_at DESC);
