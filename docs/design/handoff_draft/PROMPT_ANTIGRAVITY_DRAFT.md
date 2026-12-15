# Tarefa: tela de Draft (escolha de atletas) do Raio Tático

Contexto: monorepo Vite + React 19 + PixiJS v8 (apps/web), lógica em shared-engine.
**Não mude regras, engine nem backend.** Implemente só a tela e a camada de estado do draft. Se o jogo ainda não tem draft, crie o estado no front-end com a interface abaixo, pronto para ligar ao backend depois.

## Arquivos
- `referencia_draft.dc.html`: protótipo aprovado e jogável. É um formato de protótipo com `{{buracos}}`, `<sc-for>` e `<sc-if>`, então **leia como referência** de layout, CSS e lógica (classe `Component` no fim do arquivo). Não rode direto.
- `dados/regras_draft.json`: orçamento, vagas, tiers (custo e cores) e stats.
- `dados/elenco_exemplo.json`: 24 atletas de amostra (stats e tiers são fictícios, só para o design). Use os atletas reais do jogo.

## Estrutura da tela (1920x1080 de referência, escale com a janela)
1. **Topo**: título "MONTE SEU TIME", barra de PONTOS DE DRAFT (usados / total; muda para vermelho acima de 90%), botões "Completar automático" e "Limpar time".
2. **Elenco (esquerda)**: filtros de posição (TODOS, GOL, DEF, MEI, ATA) e de tier (S, A, B, C; clicar de novo limpa). Grade de 3 colunas com rolagem, ordenada por tier e depois por geral. Cada carta: selo de tier, custo em pontos, arte, nome, posição, geral. Estados: selecionada (contorno branco e dourado), já no time (apagada, "NO TIME"), sem pontos (custo em vermelho).
3. **Ficha do atleta (centro)**: moldura grande da arte com tier em destaque, nome, etiquetas (tier, posição, elemento), geral grande, 6 stats em barras (cor por faixa), 3 habilidades com tipo (Ofensiva vermelho, Defensiva azul, Drible dourado, Passe verde). Botão principal: "RECRUTAR · N PTS" (desativado se sem vaga ou sem pontos, com mensagem explicando) ou "REMOVER DO TIME".
4. **Seu time (direita)**: campo 4-3-3 com 11 vagas + 3 reservas. Vagas da posição do atleta selecionado pulsam em dourado. Clicar numa vaga vazia recruta o selecionado; clicar numa vaga cheia seleciona aquele atleta. Resumo: geral médio, escalados X/14, craques S/A. Botão CONFIRMAR TIME só ativa com 14 escalados.

## Arte do personagem (regra importante)
Cada atleta pode ter `splashUrl`. **Se tiver, mostre a splash art; se não tiver, mostre o pixel art dele.**
- Splash: PNG transparente, personagem centralizado, ~1024 px de altura. Na ficha: `object-fit: contain`, alinhada embaixo. Na carta: `contain`. No círculo do time: `cover` com foco no rosto (`object-position` ~30% 22%).
- Fallback: o sprite pixel art (`image-rendering: pixelated`). Mostre na ficha a etiqueta "PIXEL ART (SEM SPLASH)" e, quando houver splash, "SPLASH ART VINCULADA".
- Carregue a splash com lazy-load e use o pixel art enquanto carrega ou se falhar.

## Lógica (igual ao protótipo)
- Recrutar: coloca na primeira vaga livre da posição do atleta; se não houver, na primeira reserva livre; se não houver, avisa "Sem vaga para <posição> e reservas cheias". Se o custo estourar o orçamento, avisa "Pontos insuficientes".
- Completar automático: preenche as vagas vazias na ordem (goleiro, defesa, meio, ataque, reservas), escolhendo o maior geral cujo custo caiba num teto por vaga (`ceil((orçamento - usado) / vagas restantes) + 3`); se nada couber, o mais barato possível. Nunca estoura o orçamento.
- Geral = média arredondada dos 6 stats. Os valores de orçamento, custos e stats vêm do jogo, não do protótipo.

## Visual
Pixelify Sans (títulos e números), Chakra Petch (UI). Dourado `#ffd24a` para ação e foco, navy `#0b1536` e azul `#1a3a8a`→`#0a1640` nas janelas, borda branca `#f4f6ff`. Janelas JRPG com canto dourado triangular e fita inclinada no título (mesmo padrão do menu e da tela de partida). Cores dos tiers em `regras_draft.json`. Foco visível por teclado, contraste mínimo AA.

## Entrega em etapas (mostre uma captura de tela ao fim de cada uma)
1. Estrutura da tela + elenco com filtros e cartas.
2. Ficha do atleta com stats, habilidades e arte (splash e fallback).
3. Time em campo, orçamento, recrutar e remover.
4. Completar automático, confirmação, teclado e polimento.
