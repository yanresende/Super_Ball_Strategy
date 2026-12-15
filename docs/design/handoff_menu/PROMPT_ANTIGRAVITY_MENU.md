# Tarefa: novo menu principal do Raio Tático (estilo Super Onze)

Contexto: monorepo Vite + React 19 + PixiJS v8 (apps/web), lógica em shared-engine.
**Não mude regras, engine nem backend.** Só a camada visual/UX do menu. Mantenha as rotas e funções que já existem e apenas reapresente.

## Arquivos
- `referencia_menu.dc.html`: protótipo do design aprovado (marcação, CSS e a lógica de estado no fim do arquivo). É um formato de protótipo com `{{buracos}}` e `<sc-for>`/`<sc-if>`, então **leia como referência**, não rode direto. Imagens `/_blob/...` são placeholders (artes de Hissatsu).
- `dados/colegios_arenas.json`: colégios (nome, sigla, formação, cor, lema, tática, craques), arenas (nome, tag, regra) e itens do menu. Use só como modelo de dados: ligue aos colégios e arenas reais do jogo.
- `assets/cenario_escola.png`: fundo pixel-art 1920x201 (`image-rendering: pixelated`).

## Estrutura da tela (1920x1080 de referência, escale com a janela)
1. **Fundo**: mar com ondas animadas (listras que deslizam), ilha com a escola ao fundo, gramado e dois atletas com a bola em pose de chute.
2. **Janela MENU** (esquerda, estilo JRPG, canto dourado triangular, fita inclinada no título): lista numerada com cursor ▶, item ativo com faixa dourada em degradê. Itens: 1 PARTIDA RÁPIDA, 2 MINI-COPA (3 jogos), 3 PUZZLES (3 desafios), 4 HISSATSU (28 técnicas), 5 PVP ONLINE (link/código), 6 MEU TIME (38/38). Teclas 1 a 6 e setas + Enter navegam.
3. **Painel da direita** troca conforme o item:
   - **Partida Rápida**: assistente de 3 passos com trilha no topo (1 Seu colégio, 2 Adversário, 3 Arena; passo ativo em destaque, concluídos marcados).
     Passos 1 e 2: grade de cartões de colégio (sigla, nome, formação, cor) + painel de detalhe (lema, tática, craques). No passo 2, o colégio já escolhido aparece bloqueado com selo SEU TIME e há seletor de dificuldade (Fácil/Normal/Difícil).
     Passo 3: cartões de arena com miniatura do terreno, nome, tag e regra no detalhe. Barra inferior com resumo ("Etapa 1 de 3" ou "SIG x SIG"), botões Voltar, Avançar e, no passo 3, **INICIAR PARTIDA** (ação de maior destaque). Mostrar um cartão "VS" com as duas siglas, cores, dificuldade e arena.
   - **Mini-Copa**: 3 jogos em sequência (PRÓXIMO, BLOQUEADO, FINAL) contra os outros colégios.
   - **Puzzles Táticos**: 3 desafios com etiqueta de nível (INICIANTE verde, INTERMEDIÁRIO dourado, AVANÇADO vermelho).
   - **Galeria de Hissatsu**: grade de 28 cartões com número, arte e nome.
   - **PvP Online**: link/código com botão "Copiar link" (feedback "Copiado!").
   - **Meu Time**: resumo do time customizado (38/38) com botão para usar na Partida Rápida (pula direto ao passo 2).
4. **Rodapé**: dica de teclas e versão.

## Visual
- Pixelify Sans (títulos e números) e Chakra Petch (texto de UI).
- Dourado `#ffd24a` para ação e foco, navy `#0b1536` e azul `#1a3a8a`→`#0a1640` nas janelas, borda branca `#f4f6ff`, vermelho da casa `#e8503a`, azul visitante `#2d62c8`.
- Estados: hover com fundo dourado translúcido, foco visível por teclado (contorno branco), item selecionado com degradê dourado. Contraste mínimo AA no texto.

## Regras de implementação
- Ligue o assistente ao estado real: colégio e adversário selecionáveis, arena, dificuldade; "INICIAR PARTIDA" dispara o fluxo que já existe.
- Mini-Copa, Puzzles, Galeria, PvP e Meu Time devem abrir as telas/funções atuais; onde ainda não existirem, deixe o painel com os dados reais e o botão desativado.
- Acessibilidade: tudo operável por teclado, `aria-current` no item ativo, rótulos nos botões.
- Faça em etapas e mostre captura após cada uma: (1) fundo + janela MENU, (2) painel Partida Rápida com os 3 passos, (3) demais painéis, (4) animações e polimento.
