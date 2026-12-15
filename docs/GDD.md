# Game Design Document (GDD v3.1 Definitivo): Raio Tático: Liga Estelar

**Gênero:** Futebol Tático **11v11 em Turnos Simultâneos** com Técnicas Especiais de Elenco (Tactical Sports RPG / PvP Web)  
**Modelo de Turno Travado:** **Turnos Simultâneos** (**12 Rodadas Simultâneas**, Planejamento Secreto de `40s` -> Revelação `0,6s` -> Subfase 0,5 Tática de Time -> Resolução em **4 Subfases Determinísticas** + Reembolso Justo)  
**Formato Travado:** **11v11 em Grid `16x9`** (10 linha + 1 GK + 3 reservas `SUB` = 14 atletas por time, **Cap de 38 pontos**, `3 PA` + `1 Ordem Defensiva Condicional` com 3 gatilhos, 4 Formações + `FORMATION_SHIFT` determinístico)  
**Estilo Visual Travado:** **Estilo 1: Pixel Art Diorama Modular** (`640x360`, tiles `24x24 px`, sprites `24x28 px`, Paper-Doll + Shader WebGL LUT)  
**Ambientação:** Torneio Escolar / Juvenil (4 Colégios Completos, **56 Atletas Únicos**, **Biblioteca de 28 Hissatsu** + **4 Táticas Especiais de Time**)  
**Plataforma e Custo:** **Web Nativo** em Monorepo TypeScript (**Custo Zero R\$ 0/mês** no v1, PvP por Link sem download e sem login obrigatório)  
**Status do Documento:** **Versão 3.1 Definitiva e Pronta para Implementação (Com Manual Completo de Regras Profundas e Casos de Borda)**

---

## Sumário

- [Resumo Executivo: Especificação Fechada v3.1](#resumo-executivo-especificacao-fechada-v31)
- [Parte 1: Visão Geral, Turnos Simultâneos 11v11, Sistemas e Elencos](#parte-1-visao-geral-turnos-simultaneos-11v11-sistemas-e-elencos)
  - [1. Visão Geral e Conceito Central](#1-visao-geral-e-conceito-central)
  - [2. Estrutura 11v11, Grid 16x9, 12 Rodadas e Formações Táticas](#2-estrutura-11v11-grid-16x9-12-rodadas-e-formacoes-taticas)
  - [3. Loop Definitivo: Turnos Simultâneos em 4 Subfases + Fair Refund](#3-loop-definitivo-turnos-simultaneos-em-4-subfases--fair-refund)
  - [4. Ações Básicas, Atalhos 11v11, Estados e Posturas](#4-acoes-basicas-atalhos-11v11-estados-e-posturas)
  - [5. DNA Super Onze: Elementos, Recursos e Biblioteca de 28 Hissatsu](#5-dna-super-onze-elementos-recursos-e-biblioteca-de-28-hissatsu)
  - [6. Matemática de Resolução: RPG Clássico no Grid 16x9](#6-matematica-de-resolucao-rpg-classico-no-grid-16x9)
  - [7. Os 4 Colégios Completos 11v11 (56 Atletas no Cap de 38 Pontos)](#7-os-4-colegios-completos-11v11-56-atletas-no-cap-de-38-pontos)
  - [8. Arenas Temáticas e Terrenos Interativos (Grid 16x9)](#8-arenas-tematicas-e-terrenos-interativos-grid-16x9)
  - [9. Escopo Enxuto de Modos de Jogo (v1 Pessoal / Amigos na Web)](#9-escopo-enxuto-de-modos-de-jogo-v1-pessoal--amigos-na-web)
- [Parte 1B: Manual de Regras Profundas e Casos de Borda (11v11 Simultâneo)](#parte-1b-manual-de-regras-profundas-e-casos-de-borda-11v11-simultaneo)
  - [10. Os 5 Blocos Mecânicos Críticos (Implementação Sem Ambiguidade)](#10-os-5-blocos-mecanicos-criticos-implementacao-sem-ambiguidade)
- [Parte 2: Direção de Arte Travada (Estilo 1), UX/UI Simultânea, Hissatsu e Áudio](#parte-2-direcao-de-arte-travada-estilo-1-uxui-simultanea-hissatsu-e-audio)
  - [11. Direção de Arte Oficial: Pixel Art Diorama Modular](#11-direcao-de-arte-oficial-pixel-art-diorama-modular)
  - [12. Espetáculo de Hissatsu, Crítico e Defesa Milagrosa](#12-espetaculo-de-hissatsu-critico-e-defesa-milagrosa)
  - [13. Arquitetura de Interface (HUD 11v11) e UX de Planejamento Simultâneo](#13-arquitetura-de-interface-hud-11v11-e-ux-de-planejamento-simultaneo)
  - [14. Direção Sonora e Escopo de Arte Modular para 56 Atletas](#14-direcao-sonora-e-escopo-de-arte-modular-para-56-atletas)
- [Parte 3: Arquitetura Técnica Custo Zero, Rede Simultânea e Roadmap](#parte-3-arquitetura-tecnica-custo-zero-rede-simultanea-e-roadmap)
  - [15. Análise Decisiva: Navegador (Web) vs. Outras Opções](#15-analise-decisiva-navegador-web-vs-outras-opcoes)
  - [16. Stack Tecnológica Definitiva e IA Simultânea 11v11 em Web Worker](#16-stack-tecnologica-definitiva-e-ia-simultanea-11v11-em-web-worker)
  - [17. Protocolo de Rede de Turnos Simultâneos (`COMMIT_PLAN` -> `ROUND_RESULT`)](#17-protocolo-de-rede-de-turnos-simultaneos-commit_plan---round_result)
  - [18. Modelo de Dados Definitivo v3.1 (TypeScript)](#18-modelo-de-dados-definitivo-v31-typescript)
  - [19. Custos Reais (R\$ 0/mês), Roadmap Solo Dev (12 Semanas) e Expansões Futuras](#19-custos-reais-r-0mes-roadmap-solo-dev-12-semanas-e-expansoes-futuras)
- [Apêndice: Tabela Mestre de Parâmetros Fechados (v3.1)](#apendice-tabela-mestre-de-parametros-fechados-v31)

---

<a id="resumo-executivo-especificacao-fechada-v31"></a>
## Resumo Executivo: Especificação Fechada v3.1

Com todas as decisões travadas e os **5 blocos de regras profundas (Parte 1B)** especificados sem ambiguidade, **Raio Tático: Liga Estelar** está 100% pronto para entrar direto na codificação da Fase 1:

1. **Turnos Simultâneos 11v11 sem Tempo Morto:** **12 Rodadas Simultâneas** (2x6 rodadas, timer de `40s`, Intervalo `20s`, Clímax Rodadas `10..12`, partidas de **8 a 12 minutos**). Cada treinador planeja secretamente `3 PA` (`[1]/[2]/[3]` com Fantasmas de Posição Futura `(G)`) + `1 Ordem Defensiva Condicional` (com 3 regras de disparo para jogo mental puro). Revelação em `0,6s`, **Subfase 0,5** para Táticas Especiais de Time, e **4 Subfases Determinísticas** com **Reembolso Justo (`ORDER_CANCELLED_REFUND`)**.
2. **Manual de Casos de Borda Fechado (v3.1):** algoritmo tick a tick de colisões (`Caso A1/A2`, `Caso B` cruzamento de frente, `Caso C` aliados), Passe no Ponto Futuro (`+5%` Sincronia de Corrida), ausência de impedimento com trava anti-banheirinha **`Isolado` (`-15%`)**, tabela determinística de âncoras do **`FORMATION_SHIFT`** com preview de mini-setas cinza, **Bola Solta (`LooseBallState`)**, **Escanteio Cinematográfico (`CORNER_KICK`)** em 1 rodada, **4 Táticas Especiais de Time** (1 por colégio), **`APOIO DE CORRENTE` (`CHAIN_SUPPORT`)** simultâneo e **Posicionamento de Goleiro na Grande Área `3x5`** (Cobertura de Canto `+/-10%` + Sair do Gol/Líbero `+/-15%`).
3. **Estilo 1 Travado + Web Nativo Custo Zero (R\$ 0/mês):** **Pixel Art Diorama Modular** (`640x360`, tiles `24x24`, sprites `24x28`, Paper-Doll + Shader LUT `< 2 MB`, `< 5` draw calls) em Monorepo TS (`packages/shared-engine` + PixiJS v8 + React 19 + Cloudflare Pages + PartyServer Durable Objects), IA simultânea 11v11 em Web Worker (`< 150 ms`), zero login obrigatório e Roadmap de **12 semanas**.

---

<a id="parte-1-visao-geral-turnos-simultaneos-11v11-sistemas-e-elencos"></a>
# Parte 1: Visão Geral, Turnos Simultâneos 11v11, Sistemas e Elencos

<a id="1-visao-geral-e-conceito-central"></a>
## 1. Visão Geral e Conceito Central

### 1.1 High Concept (Conceito em Uma Frase)
Um jogo de futebol tático **11v11 em Turnos Simultâneos** com visual **Pixel Art Diorama Modular**, jogável diretamente no navegador por link com amigos, onde colégios rivais se enfrentam em um grid `16x9` unindo formações reais de futebol, leitura mental de planejamento secreto e a emoção shonen de técnicas especiais elementais (Hissatsu), táticas coletivas, críticos explosivos e defesas milagrosas.

### 1.2 Inspiração, Nomes Provisórios e Pilares de Design
- **Referências com identidade 100% original:** absorve de *Football Tactics: Dare to Dream* e *Football Tactics & Glory* a transparência tática em grid, o ritmo de `3 PA` com formações e arenas diorama; eleva com o DNA escolar de *Super Onze* (protagonismo 100% no elenco sem baralho separado, 2 a 3 Hissatsu por atleta, Táticas Especiais de Time, `Chain Shots` e `Co-op`) e a adrenalina de **Turnos Simultâneos**.
- **Nomes Provisórios:** **Opção A (Recomendada): Raio Tático: Liga Estelar** | Opção B: *Grid Eleven: Copa Relâmpago* | Opção C: *Chute Astral: Futebol Tático*.
- **5 Pilares:** (1) 11v11 Simultâneo sem tempo morto (8 a 12 min), (2) Leitura mental + transparência de elenco (zero baralho oculto), (3) Emoção RPG clássica (`5%` a `95%`, Estalo Relâmpago e Defesa Milagrosa), (4) Escopo balanceável por 1 dev solo (Cap 38, Biblioteca de 28 Hissatsu, Paper-Doll + LUT), (5) Web-First custo zero R\$ 0/mês para amigos.

---

<a id="2-estrutura-11v11-grid-16x9-12-rodadas-e-formacoes-taticas"></a>
## 2. Estrutura 11v11, Grid 16x9, 12 Rodadas e Formações Táticas

### 2.1 Anatomia do Grid `16x9` (11v11 + 3 `SUB`)

```text
   Colunas (X):  0  1  2  3  4  5  6  7 | 8  9 10 11 12 13 14 15
               +--+--+--+--+--+--+--+--+|+--+--+--+--+--+--+--+--+
   Y = 0       | .| .| .| .| .| .| .| .|| .| .| .| .| .| .| .| .| Linha Lateral Superior
               +--+--+--+--+--+--+--+--+|+--+--+--+--+--+--+--+--+
   Y = 1       | .| .| .| .| .| .| .| .|| .| .| .| .| .| .| .| .| Corredor Lateral
               +--+--+--+--+--+--+--+--+|+--+--+--+--+--+--+--+--+
   Y = 2       | A| A| A| .| .| .| .| .|| .| .| .| .| .| B| B| B| Grande Área (Topo)
               +--+--+--+--+--+--+--+--+|+--+--+--+--+--+--+--+--+
   Y = 3  [GOL]| A| A| A| .| .| .| .| .|| .| .| .| .| .| B| B| B|[GOL] Trave Superior
               +--+--+--+--+--+--+--+--+|+--+--+--+--+--+--+--+--+
   Y = 4  [GOL]|GK| A| A| .| .| .| .| C|| C| .| .| .| .| B| B|GK|[GOL] Eixo Central
               +--+--+--+--+--+--+--+--+|+--+--+--+--+--+--+--+--+
   Y = 5  [GOL]| A| A| A| .| .| .| .| .|| .| .| .| .| .| B| B| B|[GOL] Trave Inferior
               +--+--+--+--+--+--+--+--+|+--+--+--+--+--+--+--+--+
   Y = 6       | A| A| A| .| .| .| .| .|| .| .| .| .| .| B| B| B| Grande Área (Base)
               +--+--+--+--+--+--+--+--+|+--+--+--+--+--+--+--+--+
   Y = 7       | .| .| .| .| .| .| .| .|| .| .| .| .| .| .| .| .| Corredor Lateral
               +--+--+--+--+--+--+--+--+|+--+--+--+--+--+--+--+--+
   Y = 8       | .| .| .| .| .| .| .| .|| .| .| .| .| .| .| .| .| Linha Lateral Inferior
               +--+--+--+--+--+--+--+--+|+--+--+--+--+--+--+--+--+
```

- **Geometria:** `16x9` (144 tiles, eixo central `Y=4`), Grande Área `3x5` (`X=0..2` e `X=13..15`, `Y=2..6`), Boca do Gol `3 tiles` (`Y=3..5`).
- **Elenco e Reservas (`SUB`):** 11 titulares (10 linha + 1 GK) + **3 `SUB`** entrando com `8/8` Fôlego (grátis no Intervalo; `1 PA` na rodada).

### 2.2 Duração e Formações (12 Rodadas Simultâneas)

| Parâmetro | Definição Oficial (v3.1) |
| :--- | :--- |
| **Total de Rodadas** | **12 Rodadas Simultâneas** (1º Tempo: Rodadas 1 a 6 / 2º Tempo: Rodadas 7 a 12; 36 PA por time) |
| **Orçamento por Rodada** | **`3 PA`** em até 3 atletas distintos + **`1 Ordem Defensiva Condicional`** (GK ou Bloqueador) |
| **Relógio Narrativo** | `0'` a `90'` (`7,5'`/rodada; **Clímax nas Rodadas 10 a 12**, de `75'` a `90'`) |
| **Cronômetro PvP** | **40 segundos** de planejamento simultâneo + **20 segundos** de Intervalo (Rodada 6 -> 7: `+3 Fôlego`, troca grátis de Formação/Postura/`SUB`) |
| **Duração Alvo (11v11)** | **8 a 12 minutos** por partida |
| **Desempate (Opcional / Mini-Copa)** | **Gol de Ouro** (até 3 Rodadas Simultâneas extras) -> **Pênaltis Táticos Simultâneos** (3 cobranças) |
| **4 Formações Oficiais** | **`4-3-3`** (*Escola Estrela*), **`4-2-3-1`** (*Colégio Cascata*), **`3-5-2`** (*Pico Branco*), **`4-4-2`** (*Academia Trovão*) + `FORMATION_SHIFT` determinístico (ver [Bloco 2](#bloco-2-regras-100-deterministicas-do-formation_shift)) |

---

<a id="3-loop-definitivo-turnos-simultaneos-em-4-subfases--fair-refund"></a>
## 3. Loop Definitivo: Turnos Simultâneos em 4 Subfases + Fair Refund

```text
[PLANEJAMENTO SECRETO 40s] -> Ambos travam plano (3 PA + 1 Ordem Condicional GK/BL)
            |
            v
[SUBFASE 0: REVELAÇÃO SIMULTÂNEA (0,6s)] -> Setas Time A e Time B aparecem juntas!
[SUBFASE 0,5: TÁTICA ESPECIAL DE TIME (1,4s, se ativada pelo Capitão por 18 Esp + 1 PA)]
            |
            v
[SUBFASE 1: MOVIMENTOS TICK A TICK, PATH_COLLISION E FORMATION_SHIFT]
            |
            v
[SUBFASE 2: DUELOS 1v1, DISPUTAS DE BOLA SOLTA, DRIBLES E DESARMES (DR / BL)]
            |
            v
[SUBFASE 3: PASSES (INCLUSIVE PONTO FUTURO), LOBS E SUBSTITUIÇÕES (SUB)]
            |
            v
[SUBFASE 4: FINALIZAÇÕES, CHAIN SHOTS (APOIO DE CORRENTE) E DUELO DE GOLEIRO]
```

### 3.1 Reembolso Justo (`ORDER_CANCELLED_REFUND` / Fair Refund)

| Situação na Resolução | O Que Acontece em Campo | Reembolso de Recursos |
| :--- | :--- | :--- |
| **Portador desarmado na Subfase 2 antes de passar/chutar** | Ordem futura cancelada (`PLANO QUEBRADO!`). | **100% do Espírito e Fôlego** do Hissatsu não disparado devolvidos (Arrancada já percorrida não é estornada). |
| **Passe para ponto futuro vazio** (receptor travado/atordoado) | Bola viaja até `(x, y)` e vira **Bola Solta (`LooseBallState`)**. | Hissatsu de chute/Chain do receptor bloqueado recebe **100% de reembolso**. |
| **Ordem Defensiva Condicional (GK/BL) não acionada** | Condição (`ANY_SHOT`, `HISSATSU_ONLY`, `DANGEROUS_THREAT`) não ocorreu. | **Custo zero** (Espírito e Fôlego reservados permanecem intactos). |
| **`APOIO DE CORRENTE` frustrado** | Atleta 1 desarmado ou bloqueado antes de Atleta 2. | **100% de reembolso** de Espírito e Fôlego no Atleta 2. |

### 3.2 Exemplo Prático Completo de 1 Rodada Simultânea
**Cenário:** **Rodada 10/12 (Clímax! +3% Crítico)**, placar `1 x 1`. *Escola Estrela* (bola com Lia) vs. *Colégio Cascata*.
- **Plano Estrela:** `PA 1` **Lia** avança até `(8,4)` e passa para o **ponto futuro `(11,4)`**; `PA 2` **Kael** corre 2 tiles até `(11,4)` (ganhando `+5%` *Sincronia de Corrida*!) e agenda **Furacão Carmesim**; `PA 3` **Vito** fecha Marina; *Condicional:* **GK Bruno** arma *Punho do Guardião* (`HISSATSU_ONLY`).
- **Plano Cascata:** `PA 1` **Beto** usa Arrancada até `(8,4)` com **Tackle** em Lia; `PA 2` **Rafa** fecha `(12,4)`; `PA 3` **Marina** corre para contra-ataque; *Condicional:* **GK Léo** arma **Vórtice das Marés** (`DANGEROUS_THREAT`).
- **Resolução:** na **Subfase 1**, Beto encontra Lia gerando `PATH_COLLISION` enquanto Kael chega a `(11,4)` e os 8 livres fazem `FORMATION_SHIFT`. Na **Subfase 2**, Lia vence Beto (deixando-o Atordoado). Na **Subfase 3**, Lia conecta o passe no ponto futuro `(11,4)`. Na **Subfase 4**, Kael dispara *Furacão Carmesim* (empurrando Rafa!), aciona automaticamente a Ordem Condicional de GK Léo em **Split-Screen Clash** (`47%` base com `15%` de *Estalo Relâmpago*!), e a ordem de Bruno é reembolsada a **custo zero**.

---

<a id="4-acoes-basicas-atalhos-11v11-estados-e-posturas"></a>
## 4. Ações Básicas, Atalhos 11v11, Estados e Posturas

| Ação | Atalho | Custo (Fôlego) | Subfase | Regra Oficial no Grid `16x9` |
| :--- | :---: | :---: | :---: | :--- |
| **Mover / Arrancada** | Clique / Enter | 0 / 1 bloco | Subfase 1 | Até `MOV` (`2..4` tiles) ou `+1 tile` em Arrancada (borda amarela). |
| **Chutar (`SHOOT`)** | `1` | 0 blocos (comum) | Subfase 4 | Estimativa `5%..95%` + taxa de Crítico; sofre distância e bloqueadores. |
| **Passar (`PASS`)** | `2` a `5` (Top-4) ou clique | 0 blocos | Subfase 3 | Até **6 tiles** (precisão 90%), inclusive para **ponto futuro `(G)`**. Gera **+2 Espírito**. |
| **Lançar (`LOB`)** | `6` ou clique | 1 bloco | Subfase 3 | Arco até **8 tiles** (ignora poças/linha; 75%, `-15%` marcado). Habilita Voleios. Gera **+2 Espírito**. |
| **Enfrentar / Desarmar** | `7` | 1 bloco | Subfase 2 | `GO AT` (`DRI` vs. `DEF`) ou `TACKLE` (`DEF` vs. `DRI`). Vitória atordoa rival e gera **+4 Espírito**. |
| **Hissatsu / Apoio Chain** | `H` (ou clique na carta) | 1 a 3 blocos | Subfase 2, 3 ou 4 | Ativa técnica própria ou `APOIO DE CORRENTE` (`CHAIN_SUPPORT` na Subfase 4). |
| **Tática Especial de Time** | Botão Capitão (`T`) | 1 PA Cap. + 18 Esp | Subfase 0,5 | 1x/partida: altera as regras da rodada para todo o time (ver [Bloco 4](#bloco-4-taticas-especiais-de-time-e-chain-shot-simultaneo)). |
| **Substituir (`SUB`)** | Clique carta `SUB` | 0 blocos | Subfase 3 | Entra 1 dos 3 reservas com **8/8 Fôlego** (grátis no Intervalo; `1 PA` na rodada). |
| **Segurar (`HOLD`)** | `0` | Recupera +2 | Subfase 2 | Recupera **+2 Fôlego**, gera **+3 Espírito** e concede **+15% resistência contra Desarme**. |

- **Estados Táticos:** **Livre (`L`)**, **Sob Pressão (`P`)** (`-12%` Passe/Lob, `-10%` Chute comum), **Atordoado (`A`)** (sem pressão, interceptação, bloqueio ou `FORMATION_SHIFT` por 1 rodada), **Exausto (`E`)** (`0..1` Fôlego: `-1 MOV`, `-15% PE`) e **Isolado (`I`)** (trava anti-banheirinha na área rival sem aliado a `<= 4` tiles: `-15%` domínio e chute).
- **4 Posturas Táticas:** **Pressão Alta** (`+15%` Desarme no ataque, `+1` interceptação; Arrancada 2 Fôlego; shift `+1X`), **Retranca** (`+15%` Bloqueio, `+10%` GK na própria metade; `LOB -1` tile; shift `-1X`), **Contra-Ataque** (pós-roubada: `+1` mov grátis e `+10%` `LOB`; `-10%` passes recuados; pontas `+1X`, defesa `-1X`) e **Posse e Controle** (`+10%` passe e `+3` Espírito; `-10%` chute `> 6` tiles; shift compacta no `Y` da bola).

---

<a id="5-dna-super-onze-elementos-recursos-e-biblioteca-de-28-hissatsu"></a>
## 5. DNA Super Onze: Elementos, Recursos e Biblioteca de 28 Hissatsu

- **Ciclo Elemental:** `Fogo > Bosque > Vento > Terra > Fogo` (`x 1,20` vantagem / `x 0,80` desvantagem; STAB `x 1,10` e `+4%` Crítico).
- **Recursos (Sem Baralho Separado):** **Fôlego** (`0..8` blocos/atleta) e **Espírito do Time** (`0..30`: `+2` passe / `+3` Posse, `+3` `HOLD` / Bola Solta / chute, `+4` drible/desarme/interceptação/defesa, `+5` Defesa Milagrosa, `+6` sofrer gol).
- **Biblioteca Oficial de 28 Hissatsu (16 Compartilhadas + 12 Exclusivas):**

**A. 16 Técnicas Compartilhadas:**

| # | Técnica | Cat. | Elem. | Esp. / Fôl. | Recarga | Efeito Oficial no Grid `16x9` |
| :-: | :--- | :-: | :-: | :---: | :---: | :--- |
| **1** | **Chute Faísca** | `CH` | Fogo | 11 / 2 | 1r | +38 de Poder de Chute. |
| **2** | **Arrancada Flamejante** | `DR` | Fogo | 9 / 2 | 1r | +30 em drible e avança +1 tile extra na vitória. |
| **3** | **Passe Relâmpago** | `DR/Util` | Fogo | 8 / 1 | 1r | Passe/Lob que ignora interceptação simples e gera +2 Espírito extra. |
| **4** | **Pressão Ardente** | `BL` | Fogo | 10 / 2 | 1r | +38 em desarme ou -30% no Poder de chute na linha. |
| **5** | **Chute Rajada** | `CH` | Vento | 11 / 2 | 1r | +36 de Poder de Chute; ignora penalidade de areia. |
| **6** | **Bicicleta Relâmpago** *(Chain)* | `CH` | Vento | 15 / 2 | 2r | +60 após `LOB` ou como 2ª etapa de `CHAIN SHOT` (+50% bônus). |
| **7** | **Passo Fantasma** | `DR` | Vento | 9 / 2 | 1r | Teletransporta 2 tiles em linha reta na Subfase 1/2, atravessando 1 rival/terreno sem duelo. |
| **8** | **Vento Cortante** | `BL` | Vento | 9 / 2 | 1r | +34 em desarme/interceptação ou -30% no chute na trajetória. |
| **9** | **Investida Trator** | `DR` | Terra | 12 / 3 | 2r | +40 em duelo; avança 2 tiles em linha reta atordoando rivais na rota. |
| **10** | **Muralha de Basalto** | `BL` | Terra | 10 / 2 | 1r | Bloqueio em 3 tiles transversais: -40% no chute (bloqueia Chain Shot) ou +40 em desarme. |
| **11** | **Punho do Guardião** | `GK` | Terra | 12 / 2 | 1r | +50 de Poder de Defesa; anula rebote. |
| **12** | **Canhão de Raízes** | `CH` | Bosque | 14 / 2 | 2r | +50 de Poder; se defendido sem Hissatsu de GK, drena +2 Fôlego do GK. |
| **13** | **Dança das Folhas** | `DR` | Bosque | 9 / 2 | 1r | +35 em drible 1v1 e permite emendar 1 Passe Rasteiro gratuito na Subfase 3 (0 PA). |
| **14** | **Raio Cortante** | `BL` | Bosque | 12 / 2 | 2r | Intercepta Passe/`LOB` na Subfase 3 a até 2 tiles laterais com +1 tile de avanço. |
| **15** | **Escudo de Vitórias-Régias** | `GK` | Bosque | 11 / 2 | 1r | +46 de Poder de Defesa; defesa limpa com +2 Espírito. |
| **16** | **Mão Vulcânica** | `GK` | Fogo | 12 / 2 | 1r | +50 de Poder de Defesa; ignora Exaustão no lance. |

**B. 12 Técnicas Assinatura e Supremas Exclusivas (3 por Colégio):**

| # | Técnica Exclusiva | Colégio / Dono | Cat. | Elem. | Esp. / Fôl. | Limite / Efeito no Grid `16x9` |
| :-: | :--- | :--- | :-: | :-: | :---: | :--- |
| **17** | **Furacão Carmesim** | Estrela (*Kael*) | `CH` | Fogo | 12 / 2 | Recarga 2r: +45 Poder, -50% pen. distância, empurra 1 bloqueador comum para o lado. |
| **18** | **Chute Meteoro** *(Co-op)* | Estrela (*Kael*) | `CH` | Fogo | 24 / 3 | 1x/tempo: exige aliado a 2 tiles; +70 Poder, parábola (ignora bloqueios, +15% vs GK adiantado). |
| **19** | **Mão Sísmica** *(Suprema)* | Estrela (*Bruno*) | `GK` | Terra | 22 / 3 | 1x/tempo: +72 Poder de Defesa, anula rebote e concede +3 Espírito. |
| **20** | **Lançamento Torrente** | Cascata (*Marina*) | `DR/Util` | Vento | 9 / 1 | Recarga 1r: `LOB` de até 9 tiles com +25% precisão ignorando marcação no receptor. |
| **21** | **Maré Gêmea** *(Co-op)* | Cascata (*Marina*) | `CH` | Vento | 24 / 3 | 1x/tempo: exige aliado a 2 tiles; +68 Poder (+15% em poça/água ou contra GK adiantado). |
| **22** | **Vórtice das Marés** | Cascata (*Léo*) | `GK` | Vento | 18 / 3 | Recarga 2r: +60 Poder de Defesa; ao defender, dispara `LOB` automático de 8 tiles. |
| **23** | **Lança de Gelo** | Pico Branco (*Yuri/Clara*) | `CH` | Vento | 14 / 2 | Recarga 2r: +52 Poder; ignora 50% da redução de bloqueadores na linha. |
| **24** | **Nevasca Eterna** *(Suprema)* | Pico Branco (*Yuri*) | `CH` | Vento | 25 / 3 | 1x/tempo: +74 Poder; atordoa defensores adjacentes à boca do gol em rebote. |
| **25** | **Geleira Absoluta** *(Suprema)* | Pico Branco (*Otto*) | `GK` | Terra | 23 / 3 | 1x/tempo: +72 Poder de Defesa; anula rebote e atordoa atacante adjacente à área. |
| **26** | **Trovão Vulcânico** *(Co-op)* | Trovão (*Dante*) | `CH` | Fogo | 26 / 3 | 1x/tempo: exige aliado a 2 tiles; +76 Poder, parábola (+15% vs GK adiantado), drena 2 Fôlego do GK. |
| **27** | **Impacto Sísmico** *(Suprema)* | Trovão (*Tarik*) | `BL` | Terra | 16 / 3 | Recarga 2r: +55 em desarme ou -55% em chute na linha, atordoando o atacante. |
| **28** | **Explosão Defensiva** *(Suprema)* | Trovão (*Max*) | `GK` | Fogo | 22 / 3 | 1x/tempo: +70 Poder de Defesa; empurra atacantes na Grande Área 2 tiles para trás. |

---

<a id="6-matematica-de-resolucao-rpg-classico-no-grid-16x9"></a>
## 6. Matemática de Resolução: RPG Clássico no Grid 16x9

```text
PE_Base    = AtributoBase + BonusHissatsu
PE_Final   = (PE_Base * MultElemento * MultAfinidade * MultFolego * MultTerreno * MultPostura * MultPosicao)
             - PenalidadeDistancia - PenalidadePressao
Diff       = PE_Atacante - PE_Defensor
ChanceBase = arredondar( clamp(50 + (Diff * 0,9), 5, 95) )
```

- **Modificadores-chave (`16x9`):** `PenalidadeDistancia = -3` por tile Manhattan acima de `3 tiles`; `MultPosicao` incorpora **Sincronia de Corrida (`+5%`)**, **Isolado (`-15%`)** e **Posicionamento do GK** (Cobertura de Canto `+/-10%` e Sair do Gol `+/-15%`).
- **Crítico ("Estalo Relâmpago"):** `8%` comum, `12%` Hissatsu STAB, `+3%` nas **Rodadas 10 a 12** (até `15%`), multiplicando `PE_Final` por **`1,30`** (`+30% PE`).
- **Defesa Milagrosa:** barrar chute de `75%..95%` (vencendo a rolagem ou via **Crítico Defensivo 10%** do GK com `>= 2` Fôlego) anula rebote e dá `+2` Fôlego no GK + `+5` Espírito. Rolagem 100% honesta no servidor.

---

<a id="7-os-4-colegios-completos-11v11-56-atletas-no-cap-de-38-pontos"></a>
## 7. Os 4 Colégios Completos 11v11 (56 Atletas no Cap de 38 Pontos)

### 7.1 Escola Estrela (`4-3-3` | Cap `38 pts` | Tática: **Formação Relâmpago**)
- **Cores:** Vermelho Escarlate e Dourado | **Arena:** *Campo da Escola Estrela* | **Postura:** *Posse e Controle* | **Lema:** *"Nenhuma estrela brilha sozinha!"*

| # | Atleta | Pos. | Elem. | Custo | `CHU/DRI/PAS/DEF/GOL/MOV` | Técnicas Hissatsu Próprias |
| :-: | :--- | :---: | :---: | :---: | :--- | :--- |
| 1 | **Kael** *(Cap.)* | ATA | Fogo | **4** | `82 / 68 / 58 / 40 / 25 / 3` | Arrancada Flamejante, **Furacão Carmesim**, **Chute Meteoro** |
| 2 | **Tina** | PE | Vento | **3** | `66 / 76 / 64 / 42 / 22 / 4` | Passo Fantasma, Bicicleta Relâmpago |
| 3 | **Rico** | PD | Bosque | **2** | `64 / 66 / 58 / 36 / 20 / 4` | Dança das Folhas, Canhão de Raízes |
| 4 | **Lia** | MEI | Bosque | **3** | `62 / 70 / 80 / 54 / 24 / 3` | Dança das Folhas, Canhão de Raízes |
| 5 | **Vito** | VOL | Fogo | **3** | `56 / 60 / 70 / 72 / 25 / 3` | Passe Relâmpago, Pressão Ardente |
| 6 | **Tom** | MC | Vento | **2** | `54 / 62 / 70 / 56 / 22 / 3` | Passo Fantasma, Chute Rajada |
| 7 | **Gael** | ZAG | Terra | **3** | `42 / 50 / 56 / 80 / 30 / 2` | Muralha de Basalto, Investida Trator |
| 8 | **Saulo** | ZAG | Bosque | **3** | `40 / 48 / 58 / 76 / 26 / 2` | Raio Cortante, Muralha de Basalto |
| 9 | **Mel** | LE | Vento | **3** | `48 / 66 / 68 / 66 / 22 / 4` | Passo Fantasma, Vento Cortante |
| 10 | **Cadu** | LD | Terra | **2** | `44 / 54 / 62 / 68 / 22 / 3` | Investida Trator, Pressão Ardente |
| 11 | **Bruno** *(GK)* | GK | Terra | **4** | `25 / 35 / 62 / 50 / 82 / 2` | Punho do Guardião, **Mão Sísmica** |
| 12 | **Davi** *(SUB)* | PE | Vento | **2** | `60 / 68 / 58 / 36 / 20 / 4` | Passo Fantasma, Chute Rajada |
| 13 | **Nina** *(SUB)* | VOL | Bosque | **2** | `44 / 52 / 62 / 68 / 24 / 3` | Raio Cortante, Dança das Folhas |
| 14 | **Lucca** *(SUB)* | ATA | Fogo | **2** | `68 / 58 / 50 / 34 / 20 / 3` | Arrancada Flamejante, Chute Faísca |

### 7.2 Colégio Cascata (`4-2-3-1` | Cap `38 pts` | Tática: **Espiral da Maré**)
- **Cores:** Azul Turquesa e Branco | **Arena:** *Floresta das Cachoeiras* | **Postura:** *Posse e Controle* | **Lema:** *"Flua como a água, domine o ritmo!"*

| # | Atleta | Pos. | Elem. | Custo | `CHU/DRI/PAS/DEF/GOL/MOV` | Técnicas Hissatsu Próprias |
| :-: | :--- | :---: | :---: | :---: | :--- | :--- |
| 1 | **Caio** | ATA | Bosque | **3** | `76 / 64 / 58 / 40 / 22 / 3` | Dança das Folhas, Canhão de Raízes |
| 2 | **Marina** *(Cap.)* | MEI | Vento | **4** | `70 / 76 / 86 / 56 / 24 / 3` | **Lançamento Torrente**, Bicicleta Relâmpago, **Maré Gêmea** |
| 3 | **Sora** | PE | Vento | **3** | `62 / 74 / 68 / 44 / 20 / 4` | Passo Fantasma, Chute Rajada |
| 4 | **Kauan** | PD | Bosque | **2** | `60 / 66 / 64 / 42 / 20 / 3` | Dança das Folhas, Canhão de Raízes |
| 5 | **Beto** | VOL | Bosque | **3** | `52 / 58 / 72 / 74 / 25 / 3` | Dança das Folhas, Raio Cortante |
| 6 | **Nando** | VOL | Terra | **2** | `46 / 52 / 66 / 70 / 24 / 3` | Muralha de Basalto, Passe Relâmpago |
| 7 | **Rafa** | ZAG | Terra | **3** | `40 / 48 / 60 / 78 / 28 / 2` | Muralha de Basalto, Investida Trator |
| 8 | **Yago** | ZAG | Bosque | **3** | `42 / 46 / 58 / 76 / 26 / 2` | Raio Cortante, Muralha de Basalto |
| 9 | **Lina** | LE | Vento | **3** | `46 / 64 / 70 / 66 / 22 / 4` | Passo Fantasma, Vento Cortante |
| 10 | **Pietro** | LD | Vento | **2** | `44 / 58 / 64 / 66 / 22 / 3` | Vento Cortante, Passe Relâmpago |
| 11 | **Léo** *(GK)* | GK | Bosque | **4** | `24 / 36 / 68 / 48 / 80 / 2` | Escudo de Vitórias-Régias, **Vórtice das Marés** |
| 12 | **Téo** *(SUB)* | ATA | Fogo | **2** | `68 / 58 / 50 / 36 / 20 / 3` | Arrancada Flamejante, Chute Faísca |
| 13 | **Maya** *(SUB)* | MEI | Vento | **2** | `50 / 64 / 68 / 50 / 22 / 3` | Passo Fantasma, Vento Cortante |
| 14 | **Guto** *(SUB)* | ZAG | Terra | **2** | `38 / 44 / 54 / 72 / 26 / 2` | Muralha de Basalto, Pressão Ardente |

### 7.3 Instituto Pico Branco (`3-5-2` | Cap `38 pts` | Tática: **Armadilha Polar**)
- **Cores:** Branco Gelo, Prata e Azul Marinho | **Arena:** *Arena Glacial do Pico Branco* | **Postura:** *Contra-Ataque* | **Lema:** *"Frieza absoluta, precisão letal."*

| # | Atleta | Pos. | Elem. | Custo | `CHU/DRI/PAS/DEF/GOL/MOV` | Técnicas Hissatsu Próprias |
| :-: | :--- | :---: | :---: | :---: | :--- | :--- |
| 1 | **Yuri** *(Cap.)* | ATA | Vento | **4** | `80 / 82 / 66 / 44 / 22 / 4` | Passo Fantasma, **Lança de Gelo**, **Nevasca Eterna** |
| 2 | **Clara** | ATA | Vento | **4** | `80 / 70 / 64 / 40 / 20 / 3` | Chute Rajada, Bicicleta Relâmpago, **Lança de Gelo** |
| 3 | **Igor** | MEI | Bosque | **3** | `56 / 68 / 80 / 58 / 24 / 3` | Dança das Folhas, Canhão de Raízes |
| 4 | **Luka** | VOL | Terra | **3** | `50 / 56 / 66 / 76 / 26 / 3` | Muralha de Basalto, Investida Trator |
| 5 | **Noel** | MC | Vento | **2** | `52 / 62 / 70 / 54 / 22 / 3` | Vento Cortante, Chute Rajada |
| 6 | **Aline** | AE | Vento | **2** | `54 / 66 / 64 / 52 / 20 / 4` | Passo Fantasma, Vento Cortante |
| 7 | **Sandro** | AD | Bosque | **2** | `50 / 60 / 66 / 58 / 22 / 4` | Dança das Folhas, Raio Cortante |
| 8 | **Hana** | ZAG | Vento | **3** | `38 / 52 / 62 / 78 / 28 / 2` | Vento Cortante, Muralha de Basalto |
| 9 | **Viktor** | ZAG | Terra | **3** | `40 / 46 / 56 / 78 / 28 / 2` | Muralha de Basalto, Investida Trator |
| 10 | **Fábio** | ZAG | Bosque | **2** | `38 / 46 / 56 / 70 / 24 / 2` | Raio Cortante, Muralha de Basalto |
| 11 | **Otto** *(GK)* | GK | Terra | **4** | `22 / 32 / 60 / 52 / 83 / 2` | Punho do Guardião, **Geleira Absoluta** |
| 12 | **Enzo** *(SUB)* | AE | Fogo | **2** | `64 / 68 / 54 / 36 / 20 / 4` | Arrancada Flamejante, Chute Faísca |
| 13 | **Bia** *(SUB)* | ZAG | Bosque | **2** | `40 / 48 / 58 / 70 / 24 / 2` | Raio Cortante, Muralha de Basalto |
| 14 | **Milo** *(SUB)* | MC | Vento | **2** | `52 / 60 / 68 / 52 / 22 / 3` | Passo Fantasma, Vento Cortante |

### 7.4 Academia Trovão (`4-4-2` | Cap `38 pts` | Tática: **Tempestade de Pressão**)
- **Cores:** Roxo Escuro e Amarelo Elétrico | **Arena:** *Cratera do Trovão* | **Postura:** *Pressão Alta* | **Lema:** *"Quebre a defesa com um único raio!"*

| # | Atleta | Pos. | Elem. | Custo | `CHU/DRI/PAS/DEF/GOL/MOV` | Técnicas Hissatsu Próprias |
| :-: | :--- | :---: | :---: | :---: | :--- | :--- |
| 1 | **Dante** *(Cap.)* | ATA | Fogo | **4** | `86 / 72 / 56 / 42 / 22 / 3` | Arrancada Flamejante, Chute Faísca, **Trovão Vulcânico** |
| 2 | **Rui** | ATA | Fogo | **3** | `72 / 76 / 60 / 40 / 20 / 4` | Arrancada Flamejante, Chute Faísca |
| 3 | **Zara** | ME | Vento | **3** | `60 / 72 / 78 / 50 / 22 / 3` | Passo Fantasma, Bicicleta Relâmpago |
| 4 | **Tarik** | VOL | Terra | **4** | `60 / 62 / 68 / 82 / 28 / 3` | Muralha de Basalto, Investida Trator, **Impacto Sísmico** |
| 5 | **Júlio** | MC | Fogo | **2** | `56 / 60 / 66 / 58 / 22 / 3` | Passe Relâmpago, Pressão Ardente |
| 6 | **Vega** | MD | Vento | **2** | `58 / 66 / 64 / 48 / 20 / 4` | Passo Fantasma, Chute Rajada |
| 7 | **Breno** | ZAG | Terra | **3** | `44 / 46 / 54 / 80 / 28 / 2` | Muralha de Basalto, Pressão Ardente |
| 8 | **Dário** | ZAG | Fogo | **3** | `42 / 48 / 56 / 76 / 26 / 2` | Pressão Ardente, Muralha de Basalto |
| 9 | **Ciro** | LE | Terra | **2** | `44 / 52 / 60 / 68 / 24 / 3` | Investida Trator, Muralha de Basalto |
| 10 | **Tais** | LD | Bosque | **2** | `46 / 58 / 64 / 66 / 22 / 3` | Raio Cortante, Dança das Folhas |
| 11 | **Max** *(GK)* | GK | Fogo | **4** | `28 / 34 / 58 / 48 / 81 / 2` | Mão Vulcânica, **Explosão Defensiva** |
| 12 | **Nico** *(SUB)* | VOL | Bosque | **2** | `48 / 56 / 64 / 66 / 22 / 3` | Raio Cortante, Dança das Folhas |
| 13 | **Kira** *(SUB)* | ATA | Vento | **2** | `66 / 64 / 52 / 36 / 20 / 3` | Passo Fantasma, Chute Rajada |
| 14 | **Rex** *(SUB)* | ZAG | Terra | **2** | `40 / 44 / 52 / 72 / 26 / 2` | Muralha de Basalto, Investida Trator |

---

<a id="8-arenas-tematicas-e-terrenos-interativos-grid-16x9"></a>
## 8. Arenas Temáticas e Terrenos Interativos (Grid 16x9)

| # | Arena (Diorama) | Tiles Especiais e Coordenadas no Grid `16x9` | Fase |
| :-: | :--- | :--- | :---: |
| **1** | **Campo da Escola Estrela** | **100% Gramado Normal.** Vestiário tradicional, arquibancadas e cachoeira na borda sul. | MVP (Fase 2) |
| **2** | **Floresta das Cachoeiras** | **Poças d'Água (`X=5..6, Y=2..3` e `X=9..10, Y=5..6`):** +1 mov para entrar; Passes Rasteiros `-25%`; `LOB` ignora; Hissatsu **Bosque/Vento** `+10%`. | MVP (Fase 2) |
| **3** | **Praia das Ondas** | **Areia Fofa (`Y=0`, `Y=8`):** `-1 MOV`, `+15%` Chutes Aéreos/Bicicletas. **Evento de Maré (Rodadas 4, 8 e 11):** `Y=8` vira **Areia Firme** (`+10%` passe rasteiro, mov normal) por 2 rodadas. | v1 Completo (Fase 3) |
| **4** | **Arena Glacial do Pico Branco** | **Placas de Gelo (`X=5..10, Y=2..6`):** deslize `+1 tile` grátis; Passes Rasteiros `+2 tiles`; Desarmes `-10%` (quem erra fica Atordoado). | v1 Completo (Fase 3) |
| **5** | **Cratera do Trovão** | **Núcleos de Energia (`(3,2)`, `(3,6)`, `(12,2)`, `(12,6)`):** terminar ação no Núcleo dá `+3 Espírito` e `+15%` Hissatsu **Fogo/Vento** ao custo de `-1 Fôlego`. | v1 Completo (Fase 3) |

---

<a id="9-escopo-enxuto-de-modos-de-jogo-v1-pessoal--amigos-na-web"></a>
## 9. Escopo Enxuto de Modos de Jogo (v1 Pessoal / Amigos na Web)

- **Os 3 Modos Oficiais do v1 (Custo Zero, Sem Login):** (1) **PvP por Link / Código de Sala** (`raiotatico.pages.dev/sala/RAIO-42`), (2) **Solo vs. IA (Partida Rápida + Mini-Copa Escolar de 3 jogos, ~30 a 35 min)**, (3) **Montador Customizado (Cap 38 pts, 14 atletas, escolha de Formação e Tática Especial do Capitão, salvo em `localStorage` e compartilhável por código de ~18 chars/URL)**.
- **Expansões Futuras Opcionais:** Liga Ranqueada Glicko-2, Copa de 8 amigos, Puzzles de 1 Rodada, Modo Assíncrono (24h/rodada), Contas na Nuvem e empacotamento Steam/Mobile.

---

<a id="parte-1b-manual-de-regras-profundas-e-casos-de-borda-11v11-simultaneo"></a>
# Parte 1B: Manual de Regras Profundas e Casos de Borda (11v11 Simultâneo)

<a id="10-os-5-blocos-mecanicos-criticos-implementacao-sem-ambiguidade"></a>
## 10. Os 5 Blocos Mecânicos Críticos (Implementação Sem Ambiguidade)

Esta seção fecha **todos os casos de borda** do motor 11v11 simultâneo para implementação direta e determinística em `packages/shared-engine`.

### Bloco 1: Colisões, Passe no Ponto Futuro e Impedimento

#### 10.1 Resolução Exata de Colisão (Algoritmo Tick a Tick da Subfase 1)
Para que nenhum atleta atravesse rivais no meio do caminho, a **Subfase 1** executa em **ticks discretos de 1 tile por passo** (`t = 1` até o maior alcance da rodada). Em cada tick `t`, os atletas com passos pendentes seguem a prioridade determinística `compareMovePriority`: **(1) Maior `MOV` efetivo** (já somando Arrancada/Tática) -> **(2) Posse de bola** (portador primeiro, depois aliados do time com posse) -> **(3) Paridade da rodada** (`ímpar = Home`, `par = Away`) -> **(4) Menor `catalogIndex` (`0..55`)**.

| Caso | Cenário no Tick `t` | Resolução Determinística no Motor |
| :--- | :--- | :--- |
| **Caso A1: Rivais no mesmo tile (com bola)** | Portador e marcador disputam `(x, y)` no tick `t` (ou portador tenta entrar onde rival já parou). | Portador vai até o ponto de contato (ou para 1 tile antes), ambos encerram movimento e o motor agenda **`PATH_COLLISION`** (duelo automático na **Subfase 2**). |
| **Caso A2: Rivais no mesmo tile (sem bola)** | Dois adversários sem bola disputam `(x, y)` no tick `t`. | Maior prioridade ocupa `(x, y)`; menor prioridade **recua 1 tile** para `t - 1` e encerra movimento (sem duelo e sem Fôlego extra). |
| **Caso B: Cruzamento de Frente (`A: P1->P2`, `B: P2->P1`)** | Dois atletas tentam trocar de casa em direções opostas no mesmo tick `t`. | **Rivais com bola:** troca bloqueada; ambos param em `P1` e `P2` (adjacentes) e disparam **`PATH_COLLISION`** na Subfase 2! **Rivais sem bola:** bloqueio mútuo sem duelo. **Aliados:** permuta permitida livremente. |
| **Caso C: Dois Aliados no mesmo tile alvo** | Conflito de destino entre colegas (inclusive via `FORMATION_SHIFT`). | Prioridade estrita: **`PA 1 > PA 2 > PA 3 > FORMATION_SHIFT`**. O cliente bloqueia sobreposição no planejamento; em conflito dinâmico, menor prioridade recua para o último tile livre (ou tile livre adjacente mais próximo da âncora). |

*Exceção de Teleporte (**Passo Fantasma**):* ignora ocupação no tile intermediário (`t = 1`), atravessando 1 rival/terreno sem `PATH_COLLISION` se o destino (`t = 2`) estiver livre; se o destino estiver ocupado por rival, para no tile anterior e gera `PATH_COLLISION`.

#### 10.2 Passe no Ponto Futuro (*Lead Pass*) e Ausência de Impedimento
- **4 Desfechos do Passe no Ponto Futuro (Subfase 3):**
  1. **Sincronia Perfeita:** receptor chega a `(x, y)` livre e não Atordoado. Se correu **`>= 2` tiles** na Subfase 1, recebe **Sincronia de Corrida (`+5%` precisão de domínio e `+5%` PE se chutar na Subfase 4)**.
  2. **Leitura Mental do Defensor:** se um rival ocupou exatamente `(x, y)`, intercepta automaticamente (`INTERCEPTADO!`, `+4 Espírito`). Se um rival cruzou a **linha reta de um Passe Rasteiro**, dispara teste de interceptação (`PAS` vs. `DEF + 10`). `LOB` passa por cima (exceto *Raio Cortante* ou GK saindo do gol).
  3. **Receptor Travado/Atordoado (`(x, y)` vazio):** bola cai como **Bola Solta (`LooseBallState`)** e eventual Hissatsu de chute do receptor recebe **Fair Refund**.
  4. **Passador Desarmado na Subfase 2:** passe cancelado (`PLANO QUEBRADO!`), com **100% de reembolso** de Hissatsu utilitário e do chute planejado do receptor.
- **Impedimento e Trava Anti-Banheirinha (`Isolado`):** **NÃO existe impedimento** (evitando anulações frustrantes com `FORMATION_SHIFT`). Para evitar "banheirinha" sem apoio, qualquer atacante na faixa final rival (`X >= 13` Home / `X <= 2` Away) **sem nenhum aliado a até `4 tiles` Manhattan** fica **`Isolado`**: **`-15%` no domínio de Passe/`LOB`** e **`-15%` no PE de Chute**.

---

<a id="bloco-2-regras-100-deterministicas-do-formation_shift"></a>
### Bloco 2: Regras 100% Determinísticas do `FORMATION_SHIFT`

Os até 8 atletas não comandados movem-se com **previsibilidade matemática total** (e exibem **mini-setas cinza discretas de 1 tile** já durante os `40s` de planejamento no HUD!).

- **3 Zonas de Bola no Eixo `X`** (perspectiva Home atacando `0 -> 15`; Away espelha `15 - X`):
  - **Zona `DEF` (`X = 0..4`):** `zoneOffsetX = -2`
  - **Zona `MID` (`X = 5..10`):** `zoneOffsetX = 0` (âncoras base abaixo)
  - **Zona `ATK` (`X = 11..15`):** `zoneOffsetX = +2`

| Formação | Linha Defensiva `(X, Y)` | Linha Média `(X, Y)` | Linha Ofensiva `(X, Y)` |
| :--- | :--- | :--- | :--- |
| **`4-3-3`** *(Estrela)* | `LE (4,1)`, `ZAG1 (3,3)`, `ZAG2 (3,5)`, `LD (4,7)` | `VOL (6,4)`, `MEI (8,3)`, `MC (7,6)` | `PE (10,1)`, `ATA (11,4)`, `PD (10,7)` |
| **`4-2-3-1`** *(Cascata)* | `LE (4,1)`, `ZAG1 (3,3)`, `ZAG2 (3,5)`, `LD (4,7)` | `VOL1 (6,3)`, `VOL2 (6,5)`, `PE (9,1)`, `MEI (9,4)`, `PD (9,7)` | `ATA (11,4)` |
| **`3-5-2`** *(Pico Branco)* | `ZAG1 (3,2)`, `ZAG2 (3,4)`, `ZAG3 (3,6)` | `AE (7,1)`, `VOL (6,4)`, `MEI (8,3)`, `MC (8,5)`, `AD (7,7)` | `ATA1 (11,3)`, `ATA2 (11,5)` |
| **`4-4-2`** *(Trovão)* | `LE (4,1)`, `ZAG1 (3,3)`, `ZAG2 (3,5)`, `LD (4,7)` | `ME (8,1)`, `VOL (6,3)`, `MC (7,5)`, `MD (8,7)` | `ATA1 (11,3)`, `ATA2 (11,5)` |

- **Algoritmo do Passo Único (`computeFormationShift`):**
  1. `targetX = anchorX_MID + zoneOffsetX` + ajuste da Postura (`HIGH_PRESS`: `+1X` todos; `LOW_BLOCK`: `-1X` todos; `COUNTER`: `+1X` atacantes/pontas/alas e `-1X` zagueiros/volantes; `POSSESSION`: `targetY += sign(ballY - targetY)`). Aplicar `clamp(targetX, 1, 14)` e `clamp(targetY, 0, 8)`.
  2. Com `dx = targetX - unit.x` e `dy = targetY - unit.y`: se `|dx| >= |dy|`, tenta 1º passo em `X` e 2º em `Y` (senão inverte).
  3. **Travas de segurança:** só aceita tile livre (sem atleta ou destino de PA manual), sem atravessar rival, sem entrar em terreno punitivo (`puddle`, `energy_core`, `soft_sand` vindo de grama) e sem zagueiros/volantes invadirem a Grande Área rival. Se ambos os candidatos falharem, permanece parado.

---

### Bloco 3: Bola Solta, Rebotes, Escanteios e Bolas Paradas

- **Estado de Bola Solta (`LooseBallState`):** surge em Rebote de GK (`35%` em defesa comum contra chute `>= 45%`), Passe no Ponto Futuro Vazio ou Desvio sem Controle. Na rodada seguinte, o tile pulsa em dourado: se **1 atleta** chega na Subfase 1, pega a posse e pode executar Passe/Chute planejado; se **2 rivais** chegam ao mesmo tempo, dispara na Subfase 2 uma **Disputa de Bola Solta** usando `PE_BolaSolta = max(DRI, DEF) + (MOV * 5) + BonusHissatsu(DR/BL)` na curva `5%..95%` (vencedor leva a posse + **`+3 Espírito`**, derrotado recua 1 tile).
- **Escanteio Cinematográfico (`phase = 'CORNER_KICK'`):** acionado quando chute forte (`Hissatsu` ou `PE >= 110`) é defendido no limite (20% sem anulação) ou bloqueado na área sem posse limpa. Resolvido em **1 única Rodada de Jogada Ensaiada**: cobrador (maior `PAS`) no vértice `(15,0)/(15,8)` ou `(0,0)/(0,8)`, **3 atacantes vs. 3 defensores + GK** posicionados simetricamente na Grande Área `3x5`; ataque planeja `LOB` + cabeceio/voleio/`Chain Shot` aéreo enquanto defesa marca pontos futuros ou manda o GK **Sair do Gol**!
- **Bolas Paradas sem Perder Ritmo:** **Tiro de Meta** entrega direto ao GK na Grande Área na rodada seguinte; **Lateral** (`Y=0`/`Y=8`) repõe instantaneamente no atleta mais próximo na borda; **sem faltas nem cartões** (errar entrada agressiva pune com estado **Atordoado**).

---

<a id="bloco-4-taticas-especiais-de-time-e-chain-shot-simultaneo"></a>
### Bloco 4: Táticas Especiais de Time e `Chain Shot` Simultâneo

#### 10.3 As 4 Táticas Especiais de Time (*Hissatsu Tactics*)
**1 uso por partida**, custo **`18 Espírito` + `1 PA` do Capitão** (em campo e não Atordoado), disparando na **Subfase 0,5** (`1,4s` após a Revelação). No Montador Customizado, herda a Tática do Capitão escalado (ou escolhe 1 das 4 se não levar capitão oficial):

| Colégio / Capitão | Nome da Tática Especial | Efeito Imediato na Rodada Simultânea | Counterplay Tático |
| :--- | :--- | :--- | :--- |
| **Escola Estrela** *(Kael)* | **Formação Relâmpago** | Atacantes e meias aliados ganham **`+2 MOV`** na Subfase 1 e **ignoram `PATH_COLLISION`**. | Postura `Retranca`, Ordem Condicional no GK ou responder com *Armadilha Polar* / *Tempestade de Pressão*. |
| **Colégio Cascata** *(Marina)* | **Espiral da Maré** | Onda varre `X=4..11`, **empurrando rivais 1 tile para trás** e **anulando `FORMATION_SHIFT` inimigo**, abrindo corredores para `LOB`. | Pontas nas bordas (`Y=0/8`), *Passo Fantasma* ou punir o gasto de 18 Espírito na rodada seguinte. |
| **Instituto Pico Branco** *(Yuri)* | **Armadilha Polar** | Congela `X=6..9` na rodada: **Passes Rasteiros** rivais cruzando a faixa sofrem **`-35%`** e rivais que entram **deslizam +1 tile descontrolado**. Aliados imunes. | `LOB` por cima, ataque pelas pontas ou Hissatsu de Fogo / *Investida Trator*. |
| **Academia Trovão** *(Dante)* | **Tempestade de Pressão** | Defensores e volantes aliados ganham **`+25%` em Duelos (`TACKLE`/`BL`) e Interceptações**; rivais adjacentes ao fim da Subfase 1 perdem **`-1 Fôlego`**. | Passes rápidos sem contato, `HOLD` ou contra-ataque quando o rival zerar Espírito. |

#### 10.4 `Chain Shot` Simultâneo (`APOIO DE CORRENTE` / `CHAIN_SUPPORT`)
- **Planejamento (`PA 1` + `PA 2`):** **Atleta 1** agenda Hissatsu `CH`; **Atleta 2** (na rota ou indo para tile futuro na rota) agenda **`APOIO DE CORRENTE` (`CHAIN_SUPPORT`)** vinculado ao seu Hissatsu `CH`. O HUD desenha uma **trajetória dourada quebrada em 2 segmentos** (`Atleta 1 -> Fantasma (G) Atleta 2 -> Gol`) já mostrando o novo elemento e `%`.
- **Execução (Subfase 4):** se Atleta 1 dispara sem ser bloqueado antes de Atleta 2 e Atleta 2 chega sem estar Atordoado (`>= 2` Fôlego), o `CHAIN SHOT` emenda automaticamente (`+4 Espírito`, `+2 Fôlego` no 2º chutador; muda ângulo, assume elemento do 2º chute e soma **`+35%` ou `+50%` PE**). Se Atleta 1 for frustrado antes, Atleta 2 recebe **Fair Refund 100%**.

---

### Bloco 5: Goleiro, Grande Área `3x5` e Jogo Mental da Ordem Condicional

#### 10.5 Posicionamento do GK na Grande Área (`3x5`)

| Posição / Ação do GK (`1 PA`) | Coordenadas | Vantagem Tática | Risco / Counterplay |
| :--- | :--- | :--- | :--- |
| **Cobertura de Canto (Topo / Centro / Base)** | `X=0` / `X=15` em `Y=3, 4 ou 5` | Alinhado ao eixo `Y` do chute (`|shotY - gkY| <= 1`): **`+10%` Poder de Defesa**. | Chute invertido ou `Chain Shot` fora do eixo (`|shotY - gkY| >= 2`): **`-10%` Poder de Defesa**. |
| **Sair do Gol (Goleiro-Líbero)** | Avança para `X=2` / `X=13` (`Y=3..5`) | **`+15%` interceptação aérea** de `LOB`/Escanteios + **`+15%` defesa contra chutes curtos (`<= 3 tiles`)**. | Vulnerável a cobertura! Chutes `>= 5 tiles` ou em parábola (*Chute Meteoro*, *Maré Gêmea*, *Trovão Vulcânico*) ganham **`+15%` PE**! |

*(Sem ordem manual na rodada seguinte, o GK recua automaticamente 1 tile por rodada rumo a `(0,4)` / `(15,4)` no `FORMATION_SHIFT`.)*

#### 10.6 As 3 Condições de Disparo (`ConditionalTriggerRule`) da Ordem Condicional

| Regra (`ConditionalTriggerRule`) | Rótulo no HUD | Quando Dispara | Jogo Mental e Blefe no PvP |
| :--- | :--- | :--- | :--- |
| **`ANY_SHOT`** | **Qualquer Chute** | Diante de **qualquer** chute ao gol (comum ou Hissatsu). | Segurança total nos minutos finais, mas pode ser iscado por um **chute comum barato de longe** para queimar Espírito/recarga do GK! |
| **`HISSATSU_ONLY`** | **Só Contra Hissatsu** | Ignora chutes comuns; só dispara contra **Hissatsu `CH` ou `Chain Shot`**. | Imune a iscas baratas e guarda Espírito, mas arrisca tomar gol de chute comum de perto ou *Estalo Relâmpago*! |
| **`DANGEROUS_THREAT`** | **Ameaça Perigosa** | **GK:** chute com **vantagem elemental sobre o GK** OU **chance `>= 55%`**. **Bloqueador:** Hissatsu `DR` ou Chute na sua linha. | Equilíbrio inteligente, mas o atacante pode driblar o gatilho chutando com `45%..54%` (apostando no Crítico) ou trocando o elemento no `Chain Shot`! |

---

<a id="parte-2-direcao-de-arte-travada-estilo-1-uxui-simultanea-hissatsu-e-audio"></a>
# Parte 2: Direção de Arte Travada (Estilo 1), UX/UI Simultânea, Hissatsu e Áudio

<a id="11-direcao-de-arte-oficial-pixel-art-diorama-modular"></a>
## 11. Direção de Arte Oficial: Pixel Art Diorama Modular

> **Decisão Visual Definitiva (Estilo 1):** **Pixel Art Diorama Modular (Paper-Doll `24x28 px` + Shader WebGL LUT)**, unindo a ilha flutuante tática de *Football Tactics: Dare to Dream* às silhuetas, auras elementais e drama escolar de *Super Onze*.

![Referência Visual Oficial: Pixel Art Diorama Modular](assets/pixel_art_diorama_referencia.jpg)

- **Resolução e Orçamento:** **`640x360`** (16:9 exato, *integer scaling* 2x/3x/4x/6x; fallback *sharp-bilinear*), **tiles `24x24 px`** (`16x9 = 384x216 px` + `1 tile` lateral de redes = `432 px` centrais), **`104 px` por painel lateral** (Lista Compacta de 11 Linhas, `~16 px`/linha), sprites **`24x28 px`** (`4 px` de overflow de cabeça via `Y-Sort`), bola `7x7` a `8x8 px` com sombra projetada.
- **Acessibilidade e 4 Elementos (Cor + Forma + Partícula):** Uniforme 2 automático, padrões geométricos, base circular vs. losangular, 3 presets de daltonismo (Protanopia, Deuteranopia, Tritanopia): **Fogo** (`#E63946` / Chama), **Bosque** (`#2A9D8F` / Folha), **Vento** (`#00B4D8` / Espiral), **Terra** (`#D97706` / Losango).

---

<a id="12-espetaculo-de-hissatsu-critico-e-defesa-milagrosa"></a>
## 12. Espetáculo de Hissatsu, Crítico e Defesa Milagrosa

- **Timeline Normal (~2,2s):** Antecipação (`0,25s`, zoom `1.45x` + letterbox) -> Cut-In `96x48 px` + Callout (`0,80s`) -> Execução no Grid (`0,60s`) -> Hit-Stop `70..110 ms` + Screen-Shake + Knockback + Marca no piso por 2 rodadas (`0,20s`) -> Retorno (`0,40s`).
- **Momentos Especiais:** **Subfase 0,5 Tática de Time** (`1,4s` vinheta de campo), **Split-Screen Clash** (`0,9s` diagonal + `0,35s` faíscas), **Chain Shot** (`0,40s` Mini Cut-In), **CRÍTICO ("ESTALO RELÂMPAGO!")** (flash dourado + raios zig-zag + `+40ms` Hit-Stop + banner), **DEFESA MILAGROSA!** (micro câmera lenta `0,35s` a 40% + halo branco-ciano nas luvas).
- **Modos de Velocidade (`V`):** `Normal (~2,2s)`, `Rápido (~0,85s)` e `Competitivo (~0,50s)`, sempre com cronômetro da rodada seguinte pausado via `animationBudgetMs`.

---

<a id="13-arquitetura-de-interface-hud-11v11-e-ux-de-planejamento-simultaneo"></a>
## 13. Arquitetura de Interface (HUD 11v11) e UX de Planejamento Simultâneo

#### Estado A: Modo Planejamento Secreto (`RODADA 9/12`, Fantasmas `(G)`, Mini-Setas de Shift, Slot GK Condicional e `TRAVAR PLANO`)
```text
+--------------------------------------------------------------------------------------+
| RODADA 9/12 | [E] ESCOLA ESTRELA 1-0 COLEGIO CASCATA [C] | 68' | PA:●●● |4-3-3|[28s] |
+-------------+---------------------------------------------------+--------------------+
| POSSE/CONTR |       [Vestiario] [Arq. Torcida] [Tec] [Arv]      | POSSE [4-2-3-1]    |
|-------------| +--+--+--+--+--+--+--+--+--+--+--+--+--+--+--+--+ |--------------------|
|AT KAEL [F]■■< | .| .| .| .| .| .| .| .| .| .| .| .| .| .| .| .| |AT CAIO [B]■■■■■■□□ |
|PE TINA [V]■■| | .| .| .| .| .| A| .| .| .| B| .| .| .| .| .| .| |ME MARIN[V]■■■■■□□□ |
|PD RICO [B]■■| | .| .| A| .| .| .| .|[2]==>(G)| .| B| .| .| .| .| |PE SORA [V]■■■■■■□□ |
|ME LIA  [B]■■| | G| .| .| .| A| .| .| A*| .| B| .| .| .| .| .| G| |PD KAUAN[B]■■■■■□□□ |
|VO VITO [F]■■| | O| .| A| .| .| .| .|  \[1]| o| .| B| .| .| .| O| |VO BETO [B]■■■■■■□□ |
|MC TOM  [V]■■| | L| .| .| .| A| .| .| .|==>(G)*==>[3]GOL! | .| L| |VO NANDO[T]■■■■□□□□ |
|ZG GAEL [T]■■| | .| .| A| .| .| .| A| .| .| .| .| B| .| .| B| .| |ZG RAFA [T]■■■■■■□□ |
|ZG SAUL [B]■■| | .| .| .| .| .| A| .| .| .| B| .| .| .| .| .| .| |ZG YAGO [B]■■■■■□□□ |
|LE MEL  [V]■■| | .| .| .| .| .| .| .| .| .| .| .| .| .| .| .| .| |LE LINA [V]■■■■■■□□ |
|LD CADU [T]■■| +==+==+==+==+==+==+==+==+==+==+==+==+==+==+==+==+ |LD PIET [V]■■■■■□□□ |
|GK BRUN [T]🛡| |~~~~~~~~~~ BORDA DIORAMA / CACHOEIRA ~~~~~~~~~~| |GK LEO  [B]■■■■■■□□ |
|-------------| +-----------------------------------------------+ |--------------------|
| [F>B>V>T>F] | +------+ +----------+ +----------+ +----------+  | [DEF. CONDICIONAL] |
|             | | 32x32| | ARRANCADA| | FURACAO  | | CHUTE    |  | 🛡 BRUNO: PUNHO    |
| [SUB1] DAVI | | KAEL | | FLAMEJ.  | | CARMESIM | | METEORO  |  | [SO HISSATSU] (0)  |
| [SUB2] NINA | | [F]  | | [DR] 9/2 | | [CH] 12/2| | [CO] 24/3|  | [T] FORM. RELAMP.  |
| [SUB3] LUCC | | 6/8  | | PRONTA   | | ARMADA[3]| | FALTA ESP|  | ESPIRITO: 16/30    |
|             | +------+ +----------+ +----------+ +----------+  | ■■■■■■■■■■■□□□□□□□ |
+-------------+--------------------------------------------------+--------------------+
| [DESFAZER] [F: FORMACAO] [P: POSTURA] | [★ TRAVAR PLANO (3/3 PA) ★] | Rival: Pronto! |
+--------------------------------------------------------------------------------------+
```

#### Estado B: Preview Contextual (`A PARTIR DAQUI:`) e Estado C: Banner das 4 Subfases
- **Menu `A PARTIR DAQUI:`:** `1` Chutar, `2` a `5` Top-4 passes livres (incluindo destinos futuros `(FUT)` sobre fantasmas `(G)`), `6` Lob, `7` Enfrentar/Desarmar, `H` Hissatsu / `APOIO DE CORRENTE` (trajetória dourada quebrada), `T` Tática Especial do Capitão, `0` Segurar. Os demais atletas sem PA mostram **mini-setas cinza discretas** do `FORMATION_SHIFT`.
- **Revelação (`0,6s`) e Banner Progressivo:** `[1. MOVIMENTO] > [2. DUELOS] > [3. PASSES] > [4. CHUTES]`, com carimbos `INTERCEPTADO!` / `PLANO QUEBRADO! (+Espírito devolvido)` e anel dourado pulsante na `Bola Solta`.
- **Mobile/Tablet (`< 960 CSS px`):** Paisagem recomendada, hitboxes `>= 44x44 CSS px`, Gaveta Deslizável `ELENCO (11)` liberando 100% da largura para o campo `16x9`.

---

<a id="14-direcao-sonora-e-escopo-de-arte-modular-para-56-atletas"></a>
## 14. Direção Sonora e Escopo de Arte Modular para 56 Atletas

- **Áudio:** 16-bit Chiptune + Anime Sports Rock/Synth em **3 stems sincronizados** (*Base* no planejamento, *Heroica* na Revelação/ataques, *Clímax* Rodadas 10 a 12) + ducking `-8dB` + 24 SFX com variação de pitch `+/- 5%` (incluindo `WHOOSH-CLACK!` na Revelação, Tática Especial de Time, escudo quebrando + chime de reembolso, `FORMATION_SHIFT`, Crítico e Defesa Milagrosa). OGG/Opus + fallback M4A/AAC, desbloqueio no clique inicial.
- **Produção Solo (`< 2 MB`):** 2 corpos base (`24x28 px`, ~28f) + 18 cabelos + 8 acessórios + Shader WebGL LUT (gerando os **56 atletas**), 12 retratos de Craques/GKs + 6 bases modulares, 4 kits VFX (para as 28 Hissatsu + 4 Táticas de Time) e 2 arenas MVP -> 5 arenas na Fase 3.

---

<a id="parte-3-arquitetura-tecnica-custo-zero-rede-simultanea-e-roadmap"></a>
# Parte 3: Arquitetura Técnica Custo Zero, Rede Simultânea e Roadmap

<a id="15-analise-decisiva-navegador-web-vs-outras-opcoes"></a>
## 15. Análise Decisiva: Navegador (Web) vs. Outras Opções

**Sim: Web Nativo em TypeScript é a melhor escolha técnica, prática e financeira.** Convite PvP por link em 2s sem download/login, protocolo simultâneo ultraleve (`< 150 KB`/jogador por partida), motor único `packages/shared-engine` rodando no cliente e servidor, PixiJS v8 com `< 5` draw calls a 60 FPS até em celulares e custo **R\$ 0/mês** no Cloudflare Pages + Workers/Durable Objects (superando Godot 4, Unity e GameMaker para PvP instantâneo no navegador).

---

<a id="16-stack-tecnologica-definitiva-e-ia-simultanea-11v11-em-web-worker"></a>
## 16. Stack Tecnológica Definitiva e IA Simultânea 11v11 em Web Worker

- **Monorepo TS:** `packages/shared-engine` (regras puras testadas com **Vitest**: `getPlannedPreview`, `computeFormationShift`, `validateSquad`, `validateRoundPlan`, `resolveSimultaneousRound`) + `apps/web` (Vite + **PixiJS v8** + **React 19** + Tailwind + Zustand + GSAP + Howler.js) + `apps/server` (**Cloudflare Workers + Durable Objects PartyServer**; alternativa portável: Colyseus).
- **IA Simultânea 11v11 em Web Worker (`< 150 ms`):** executa em paralelo na fase `PLANNING` com **poda de zona ativa** (4 a 5 atletas relevantes), coordena 3 PA (incluindo passe no ponto futuro e `CHAIN_SUPPORT`) + 1 Ordem Condicional de GK/Bloqueio + Tática Especial no momento decisivo, travando seu plano secretamente como um humano.
- **Persistência Sem Login:** `localStorage`/`IndexedDB` + código compacto de time (~18 caracteres Base64url, 12 bytes cobrindo 14 índices `0..55` + formação + Tática do Capitão, validado no Cap 38).

---

<a id="17-protocolo-de-rede-de-turnos-simultaneos-commit_plan---round_result"></a>
## 17. Protocolo de Rede de Turnos Simultâneos (`COMMIT_PLAN` -> `ROUND_RESULT`)

```mermaid
sequenceDiagram
    participant H as "Cliente Home (Escola Estrela)"
    participant S as "Servidor Autoritativo (PartyServer + shared-engine)"
    participant A as "Cliente Away (Colégio Cascata)"

    Note over H,A: phase = PLANNING ou CORNER_KICK (Cronômetro simultâneo de 40s)
    H->>H: Monta RoundPlan (3 PA + 1 Condicional + Tática opcional) com preview de Shift
    A->>A: Monta RoundPlan (3 PA + 1 Condicional + Tática opcional) com preview de Shift

    H->>S: WS: COMMIT_PLAN (RoundPlan Home)
    Note over S: Valida Zod + validateRoundPlan() -> guarda em serverOnly.committedPlans.home
    S->>A: WS: OPPONENT_READY (apenas status "Oponente pronto!", ZERO vazamento)

    A->>S: WS: COMMIT_PLAN (RoundPlan Away)
    Note over S: phase = RESOLVING -> resolveSimultaneousRound(state, homePlan, awayPlan, rng)
    Note over S: 0.5 Tática -> 1. Mov/Tick/Shift -> 2. Duelos/Bola Solta -> 3. Passes/SUB -> 4. Chutes/Chain/GK

    par Broadcast simultâneo do resultado completo
        S->>H: WS: ROUND_RESULT (revealedPlans, events[] por subfase com animationBudgetMs, nextState)
        S->>A: WS: ROUND_RESULT (revealedPlans, events[] por subfase com animationBudgetMs, nextState)
    end

    par Reprodução sincronizada
        H->>H: Revelação 0,6s -> Tática -> Subfases 1..4 (Clashes, Crítico, Milagre, Reembolsos)
        A->>A: Revelação 0,6s -> Tática -> Subfases 1..4 (Clashes, Crítico, Milagre, Reembolsos)
    end

    H-->>S: WS: ANIM_COMPLETE (teto: totalAnimBudgetMs + 1000ms)
    A-->>S: WS: ANIM_COMPLETE (teto: totalAnimBudgetMs + 1000ms)
    Note over S: Inicia Rodada N+1 (timer de 40s)
```

---

<a id="18-modelo-de-dados-definitivo-v31-typescript"></a>
## 18. Modelo de Dados Definitivo v3.1 (TypeScript)

```typescript
// --- Tipos Fundamentais (v3.1 Definitiva: 11v11 + Turnos Simultâneos + 5 Blocos) ---

export type TeamSide = 'home' | 'away';
export type FormationType = '4-3-3' | '4-4-2' | '3-5-2' | '4-2-3-1';
export type ElementType = 'fire' | 'wood' | 'wind' | 'earth';
export type TerrainType = 'grass' | 'puddle' | 'soft_sand' | 'firm_sand' | 'ice' | 'energy_core';
export type TacticalStance = 'high_press' | 'low_block' | 'counter' | 'possession';
export type HissatsuCategory = 'CH' | 'DR' | 'BL' | 'GK';
export type PositionRole = 'GK' | 'DF' | 'MF' | 'FW';
export type UnitStatus = 'free' | 'pressured' | 'stunned' | 'exhausted' | 'isolated';

export type TeamTacticId =
  | 'LIGHTNING_FORMATION' // Escola Estrela: +2 MOV e ignora PATH_COLLISION
  | 'TIDAL_SPIRAL'        // Colégio Cascata: empurra meio-campo rival e anula shift
  | 'POLAR_TRAP'          // Instituto Pico Branco: congela X=6..9 (-35% passe + deslize)
  | 'PRESSURE_STORM';     // Academia Trovão: +25% duelos/interceptações e -1 Fôlego rival

export type ConditionalTriggerRule =
  | 'ANY_SHOT'            // Dispara contra qualquer chute (risco de isca)
  | 'HISSATSU_ONLY'       // Só contra Hissatsu CH ou Chain Shot
  | 'DANGEROUS_THREAT';   // Vantagem elemental sobre GK ou chance >= 55% (ou DR/CH no BL)

export type ResolutionSubphase =
  | 'REVEAL'
  | 'TEAM_TACTIC'         // Subfase 0,5: Tática Especial de Time (1,4s)
  | 'MOVEMENT_AND_SHIFT'  // Subfase 1: Movimentos tick a tick, PATH_COLLISION e FORMATION_SHIFT
  | 'DUELS_AND_CLASHES'   // Subfase 2: Duelos 1v1, Bola Solta, Hissatsu DR/BL
  | 'PASSES_AND_SUBS'     // Subfase 3: Passes (inclusive ponto futuro), Lobs e SUB
  | 'SHOTS_AND_GK';       // Subfase 4: Finalizações, Chain Shots e Ordem Condicional GK

export interface GridCoord {
  x: number; // 0..15 (grid 16x9)
  y: number; // 0..8  (eixo central Y=4, boca do gol Y=3..5)
}

export interface LooseBallState {
  pos: GridCoord;
  fromEvent: 'REBOUND' | 'EMPTY_LEAD_PASS' | 'DEFLECTION';
}

export interface Tile {
  x: number;
  y: number;
  terrain: TerrainType;
  isPenaltyBox?: TeamSide; // 3x5 por lado: X=0..2 / X=13..15, Y=2..6
  isGoalTile?: TeamSide;   // Y=3..5 nas linhas de fundo
  tempDecal?: { kind: TerrainType | 'scorch' | 'crater'; remainingRounds: number };
}

export interface VisualProfile {
  bodyId: 'standard' | 'keeper';
  hairId: string;
  accessoryId?: string;
  paletteLutId: string;
  portraitId: string;
}

export interface PlayerHissatsu {
  id: string;              // Biblioteca oficial de 28 Hissatsu
  name: string;
  tier: 'base' | 'advanced' | 'ultimate';
  category: HissatsuCategory;
  element: ElementType;
  powerBonus: number;
  staminaCost: number;
  spiritCost: number;
  maxUsesPerMatch?: number;
  usesRemaining?: number;
  cooldownRounds: number;
  cooldownRemaining: number;
  supportsChainShot?: boolean;
  requiresPartner?: boolean;
  isLobParabola?: boolean; // +15% PE contra GK adiantado (Sair do Gol)
}

export interface PlayerUnit {
  id: string;
  catalogIndex: number;    // 0..55 (56 atletas; 6 bits)
  schoolId: 'estrela' | 'cascata' | 'pico_branco' | 'trovao';
  name: string;
  shortName: string;
  capCost: 2 | 3 | 4;      // Soma dos 14 atletas <= 38 pontos
  side: TeamSide;
  role: PositionRole;
  formationSlotIndex: number; // 0..10 (âncora determinística do FORMATION_SHIFT)
  element: ElementType;
  coord: GridCoord | null;
  onBench: boolean;
  stamina: number;         // 0..8 blocos
  maxStamina: 8;
  spentStaminaLastRound: boolean;
  stats: { chu: number; dri: number; pas: number; def: number; gol: number; mov: 2 | 3 | 4 };
  passiveId?: string;
  hissatsus: PlayerHissatsu[];
  visualProfile: VisualProfile;
  status: UnitStatus;
}

// --- Planejamento Simultâneo (3 PA + 1 Ordem Condicional + Tática) ---

export type OrderActionType =
  | 'MOVE'
  | 'SPRINT'
  | 'PASS'
  | 'LOB'
  | 'GO_AT'
  | 'TACKLE'
  | 'SHOOT'
  | 'HOLD'
  | 'USE_HISSATSU'
  | 'CHAIN_SUPPORT'        // Apoio de Corrente de Chute na Subfase 4
  | 'USE_TEAM_TACTIC'      // Capitão ativa Tática Especial (18 Esp + 1 PA)
  | 'SUBSTITUTE';

export interface PlannedOrder {
  orderIndex: 1 | 2 | 3;
  actorId: string;
  moveTo?: GridCoord;      // Gera fantasma (G) na Subfase 1
  useSprint?: boolean;
  actionType: OrderActionType;
  targetTile?: GridCoord;  // Passe no ponto futuro ou destino de interceptação
  targetUnitId?: string;
  hissatsuId?: string;
  linkedShooterId?: string; // Usado em CHAIN_SUPPORT apontando o Atleta 1
  partnerUnitId?: string;   // Usado em Co-op (aliado a até 2 tiles)
  benchInUnitId?: string;
}

export interface ConditionalDefenseOrder {
  defenderId: string;       // GK ou Bloqueador
  hissatsuId: string;
  triggerRule: ConditionalTriggerRule; // ANY_SHOT | HISSATSU_ONLY | DANGEROUS_THREAT
}

export interface RoundPlan {
  roundNumber: number;      // 1..12
  side: TeamSide;
  orders: PlannedOrder[];   // 0 a 3 ordens (3 PA)
  conditionalDefense?: ConditionalDefenseOrder;
  newStance?: TacticalStance;
  newFormation?: FormationType;
}

export interface DuelOutcome {
  displayedChancePct: number; // 5..95
  critChancePct: number;      // 8..15
  roll: number;               // 1..100
  success: boolean;
  isCritical: boolean;        // "Estalo Relâmpago" (+30% PE)
  isMiracleSave: boolean;     // "Defesa Milagrosa" do GK
  effectivePowerAttacker: number;
  effectivePowerDefender: number;
}

export interface MatchEvent {
  seq: number;
  subphase: ResolutionSubphase;
  animationBudgetMs: number;
  kind:
    | 'PLANS_REVEALED'
    | 'TEAM_TACTIC_ACTIVATED' // Subfase 0,5 (vinheta 1,4s)
    | 'UNIT_MOVED'
    | 'PATH_COLLISION'
    | 'FORMATION_SHIFT'       // 250ms em lote
    | 'LOOSE_BALL_CONTEST'    // Disputa de Bola Solta (Subfase 2)
    | 'CORNER_SETUP'          // Posicionamento instantâneo de Escanteio
    | 'TERRAIN_TRIGGERED'
    | 'TIDE_EVENT'
    | 'HISSATSU_CUTIN'
    | 'HISSATSU_CLASH'
    | 'CHAIN_SHOT_LINKED'
    | 'ORDER_CANCELLED_REFUND'
    | 'CRITICAL_TRIGGERED'
    | 'MIRACLE_SAVE'
    | 'KNOCKBACK_UNIT'
    | 'REBOUND_TRIGGERED'
    | 'TERRAIN_DECAL'
    | 'DUEL_RESOLVED'
    | 'BALL_TRAJECTORY'
    | 'GOAL_SCORED'
    | 'SAVE_MADE'
    | 'SUBSTITUTION_DONE'
    | 'ROUND_ENDED';
  payload: Record<string, unknown>;
}

export interface TeamMatchState {
  side: TeamSide;
  displayName: string;
  schoolBadgeId: string;
  score: number;
  formation: FormationType;
  stance: TacticalStance;
  teamSpirit: number;         // 0..30
  maxTeamSpirit: 30;
  substitutionsLeft: number;  // 0..3
  teamTacticId: TeamTacticId;
  teamTacticUsed: boolean;    // 1x por partida
  hasCommittedPlan: boolean;
}

export interface MatchState {
  matchId: string;
  rulesetVersion: string;     // "3.1.0"
  arenaId: 'escola_estrela' | 'floresta_cachoeiras' | 'praia_ondas' | 'pico_branco' | 'cratera_trovao';
  gridWidth: 16;
  gridHeight: 9;
  tiles: Tile[];
  units: PlayerUnit[];        // 28 unidades (14 por time)
  ball: {
    coord: GridCoord;
    carrierUnitId: string | null;
    isAerial: boolean;
    looseBall: LooseBallState | null;
  };
  teams: Record<TeamSide, TeamMatchState>;
  roundNumber: number;        // 1..12
  maxRounds: 12;
  half: 1 | 2;
  maxActionPointsPerRound: 3;
  planningDeadlineTs: number | null;
  phase:
    | 'WAITING'
    | 'KICKOFF'
    | 'PLANNING'
    | 'CORNER_KICK'           // Rodada de Escanteio Cinematográfico (1 rodada)
    | 'RESOLVING'
    | 'HALFTIME'
    | 'OVERTIME'
    | 'PENALTIES'
    | 'FINISHED';
  winner: TeamSide | 'draw' | null;
  serverOnly?: {
    committedPlans: Partial<Record<TeamSide, RoundPlan>>;
  };
}

export interface ReplayLog {
  matchId: string;
  rulesetVersion: string;
  arenaId: MatchState['arenaId'];
  seed: string;
  initialSquads: {
    home: { displayName: string; formation: FormationType; teamTacticId: TeamTacticId; unitCatalogIndexes: number[] };
    away: { displayName: string; formation: FormationType; teamTacticId: TeamTacticId; unitCatalogIndexes: number[] };
  };
  rounds: Array<{ roundNumber: number; homePlan: RoundPlan; awayPlan: RoundPlan }>;
  finalScore: { home: number; away: number };
}
```

---

<a id="19-custos-reais-r-0mes-roadmap-solo-dev-12-semanas-e-expansoes-futuras"></a>
## 19. Custos Reais (R\$ 0/mês), Roadmap Solo Dev (12 Semanas) e Expansões Futuras

- **Custo Mensal Real no v1:** **R\$ 0/mês (US\$ 0/mês)** usando Cloudflare Pages + Cloudflare Workers/Durable Objects (PartyServer Free Tier) + `localStorage`/código compacto (~18 chars). Em escala opcional até ~500 CCU: US\$ 6 a US\$ 70/mês.

```mermaid
flowchart LR
    F1["Fase 1: Motor Simultâneo 11v11 + PixiJS Diorama (Sem. 1-4)"] --> F2["Fase 2: 4 Colégios + Táticas + PvP Link (Sem. 5-8)"]
    F2 --> F3["Fase 3: 5 Arenas + Montador + Mini-Copa + Deploy (Sem. 9-12)"]
```

1. **Fase 1 (Sem. 1 a 4):** Monorepo + `shared-engine` completo (12 Rodadas Simultâneas, `16x9`, tick a tick + `PATH_COLLISION`, `FORMATION_SHIFT` determinístico, Bola Solta, `CORNER_KICK`, Fair Refund, RPG `5%..95%` + Crítico/Milagre) + PixiJS v8 Diorama (`640x360`, tiles `24x24`, fantasmas `(G)`, mini-setas de shift) + 2 colégios + IA simultânea em Web Worker (`< 150 ms`).
2. **Fase 2 (Sem. 5 a 8):** Fábrica Paper-Doll + Shader LUT (`< 2 MB`, 56 atletas) + 28 Hissatsu + **4 Táticas Especiais de Time** + `CHAIN_SUPPORT` + 2 arenas MVP + coreografia cinematográfica + servidor **PartyServer** Free Tier (R\$ 0/mês) com PvP por link, Fog of War e reconexão 60s.
3. **Fase 3 (Sem. 9 a 12):** 5 arenas `16x9` completas + Montador Customizado (Cap 38, código ~18 chars) + Mini-Copa Escolar (3 jogos) + trilha dinâmica (3 stems + 24 SFX) + daltonismo + drawer mobile + deploy Cloudflare Pages.
- **Expansões Futuras Opcionais:** Contas Supabase, Ranking Glicko-2, Copas de 8 amigos, Modo Assíncrono (24h/rodada) e empacotamento Steam (Tauri/Electron) / Mobile (PWA/Capacitor).

---

<a id="apendice-tabela-mestre-de-parametros-fechados-v31"></a>
## Apêndice: Tabela Mestre de Parâmetros Fechados (v3.1)

| Parâmetro | Especificação Oficial Fechada (v3.1) |
| :--- | :--- |
| **Nome Provisório** | **Raio Tático: Liga Estelar** (alternativas: *Grid Eleven: Copa Relâmpago*, *Chute Astral: Futebol Tático*) |
| **Modelo de Turno Travado** | **Turnos Simultâneos** (`40s` Planejamento -> `0,6s` Revelação -> Subfase 0,5 Tática -> **4 Subfases Determinísticas** + Fair Refund) |
| **Duração e Rodadas** | **12 Rodadas Simultâneas** (2x6, Intervalo `20s`, Clímax Rodadas `10..12`, partida de **8 a 12 min**) |
| **Ações por Rodada** | **`3 PA`** (`[1]/[2]/[3]` com Fantasmas `(G)` + `CHAIN_SUPPORT`) + **`1 Ordem Defensiva Condicional`** (`ANY_SHOT`, `HISSATSU_ONLY`, `DANGEROUS_THREAT`) |
| **Formato, Grid e Regras Profundas** | **11v11 + 3 `SUB`** (`14 atletas`, **Cap 38**) em **`16x9`**; Colisão tick a tick; Passe Futuro (`+5%` Sincronia); sem impedimento/faltas (`Isolado -15%`); `FORMATION_SHIFT` por 3 zonas + preview cinza; **Bola Solta** e **Escanteio Cinematográfico** (`CORNER_KICK`) |
| **Goleiro e Grande Área (`3x5`)** | Cobertura de Canto (`+/-10%` por eixo `Y`) + **Sair do Gol / Líbero** (`+15%` aéreo/curto `<=3` tiles vs. `-15%` / `+15%` rival em `>=5` tiles ou parábola) |
| **Estilo Visual Travado** | **Estilo 1: Pixel Art Diorama Modular** (`640x360`, tiles `24x24`, sprites `24x28`, Paper-Doll + Shader LUT `< 2 MB`, `< 5` draw calls) |
| **Elencos, Hissatsu e Táticas** | **4 Colégios (56 atletas)** + **28 Hissatsu** no elenco (ZERO baralho) + **4 Táticas Especiais de Time** (1x/partida, `18 Esp + 1 PA Cap.`) |
| **Elementos e Matemática RPG** | `Fogo > Bosque > Vento > Terra > Fogo`; **`5%..95%`** (`50 + Diff * 0,9`) + **Estalo Relâmpago** (`8%..15%`, `+30% PE`) + **Defesa Milagrosa** |
| **Stack e Custo (v1)** | Web Nativo TS (`shared-engine` + PixiJS v8 + React 19 + Cloudflare Pages + PartyServer + IA Web Worker `< 150 ms`) = **R\$ 0/mês**, Roadmap **12 semanas** |
