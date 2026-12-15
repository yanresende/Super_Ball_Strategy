# Raio Tático: Liga Estelar

Jogo web de futebol tático **11v11 em Turnos Simultâneos** com técnicas especiais de elenco (**Hissatsu**), **4 Táticas Especiais de Time** e estilo visual **Pixel Art Diorama Modular** (`640x360`, tiles `24x24 px`).

## Documentação e Referências

- **GDD Definitivo (v3.1):** [`docs/GDD.md`](docs/GDD.md)
- **Prévia Interativa Compartilhável (3 Modelos de Turno):** [`docs/previa_turnos_compartilhavel.html`](docs/previa_turnos_compartilhavel.html)
- **Referência Visual Oficial (Estilo 1):** [`docs/assets/pixel_art_diorama_referencia.jpg`](docs/assets/pixel_art_diorama_referencia.jpg)

## Estrutura do Monorepo (Fase 1)

```text
Raio_Tatico/
├── docs/                    # GDD v3.1, prévia jogável e referência visual
├── packages/
│   └── shared-engine/       # Motor puro em TypeScript (regras 11v11, grid 16x9, 4 subfases, Vitest)
└── apps/
    ├── web/                 # Cliente navegador (Vite + React 19 + PixiJS v8 + Tailwind CSS)
    └── server/              # Backend multiplayer custo zero (Cloudflare Workers / PartyServer)
```

## Como Rodar Localmente

> **Dica:** abra esta pasta (`Raio_Tatico`) diretamente como workspace principal no seu editor antes de instalar e rodar.

```bash
# 1. Instalar dependências do monorepo
pnpm install

# 2. Rodar testes unitários do motor de regras (shared-engine)
pnpm --filter @raio-tatico/shared-engine test

# 3. Iniciar o cliente web (Vite + React + PixiJS v8)
pnpm --filter @raio-tatico/web dev
```

## Pilares Travados no GDD v3.1

- **Turnos Simultâneos:** 12 rodadas simultâneas (planejamento secreto de 40s, `3 PA` + `1 Ordem Defensiva Condicional`, revelação de 0,6s, 4 subfases determinísticas + Reembolso Justo).
- **11v11 em Grid `16x9`:** 10 linha + 1 GK + 3 reservas `SUB` (Cap de 38 pontos), 4 formações (`4-3-3`, `4-2-3-1`, `3-5-2`, `4-4-2`) com `FORMATION_SHIFT` 100% determinístico.
- **DNA Super Onze no Elenco:** 4 colégios completos (`56 atletas`), biblioteca de `28 Hissatsu` visíveis no elenco (sem baralho separado), `4 Táticas Especiais de Time`, matemática RPG `5%..95%` com **Crítico ("Estalo Relâmpago")** e **Defesa Milagrosa**.
- **Custo Zero na Web (`R$ 0/mês`):** Cloudflare Pages + Cloudflare Workers/Durable Objects (PartyServer Free Tier), PvP por link/código sem login obrigatório e times salvos em `localStorage` / código curto compartilhável.
