# Tarefa: reimplementar a tela de partida do Raio Tático (Opção C)

Contexto: o jogo é um monorepo Vite + React 19 + PixiJS v8 (apps/web), com a lógica em shared-engine.
**Não mude regras, engine nem backend.** Mude só a camada visual/UX da fase de planejamento.

Arquivos desta pasta:
- `referencia_opcao_c.html`: protótipo completo e jogável do design aprovado. Abra no navegador e use como referência visual e de comportamento. O código dele (HTML, CSS e JS) tem as fórmulas e as constantes.
- `assets/cenario_escola.png`: fundo pixel-art (escola com o logo da equipe, banco com torcedores, arquibancada, árvores). 1920x201, usar com `image-rendering: pixelated`.
- `assets/gerar_cenario.py`: script que gerou o fundo (opcional).

## O que implementar
1. **Câmera inclinada do campo.** Grade 16x9 num plano 1400x720 com `perspective(2000px) rotateX(40deg)`. Atletas ficam em pé: projete o centro da casa com
   `s = P/(P - y'*sin a)`, `x = OX + x'*s`, `y = OY + y'*cos a*s`, com x' e y' relativos ao centro do plano. Escale o sprite por `s` e use `z-index = y` para ordenar a profundidade.
2. **Ilha e cenário.** Mar com ondas, areia, gramado listrado, penhasco com cachoeira na frente e o fundo `cenario_escola.png` atrás do campo.
3. **Gols em 3D.** Caixa com abertura voltada para o campo, traves brancas, travessão, rede nas quatro faces e sombra no chão. Calcule os 8 vértices em coordenadas do plano (largura ±108, altura 106, profundidade 78) e projete com a mesma câmera (função `P3` no protótipo).
4. **Sprites dos atletas.** Chibi 32x47 px, pose de espera, contorno suave (cor escura da vizinha), sombreado à direita e abaixo. Estilos de cabelo: espetado, liso, longo, ondulado, rabo de cavalo e topete. Time da casa: vermelho com detalhes dourados; visitante: azul; goleiro: verde com luvas amarelas. O protótipo gera por código (`makeSprite`), mas o ideal é trocar por sprite sheets desenhados no mesmo formato.
5. **Fluxo de interação.** Tocar num atleta seu seleciona e abre a janela COMANDOS (lista numerada com cursor ▶): 1 Mover, 2 Passar, 3 Chutar (mostra a %), 4 Hissatsu ▸, 5 Defender ▸, 6 Segurar. Ao passar o mouse num comando, o campo mostra a prévia (casas alcançáveis, linha de passe, bolha "CHUTE 64%"). Clicar fora fecha o menu.
6. **Hissatsu com cut-in.** Ao passar o mouse numa técnica, mostrar a faixa diagonal estilo anime com a arte, o retrato do atleta, nome, poder e custos. Também mostrar na fase de resolução "Chutes".
7. **HUD.** Placar com os dois banners e "FASE TÁTICA · RODADA n/12". Faixas de retratos nas laterais (seu time clicável, rivais apagados). Janelas inferiores: Comandos, Atleta (retrato, atributos, fôlego), Plano Secreto (3 PA, Espírito, botão ★ TRAVAR). Tática/postura/formação abrem num popover sob demanda.
8. **Cores e fontes.** Pixelify Sans (títulos e números) e Chakra Petch (UI). Dourado #ffd24a para ações, navy #0b1536 para janelas, vermelho #e8503a (casa) e azul #2d62c8 (visitante).

## Regras
- Ligue tudo ao estado real do jogo (atletas, ordens, Espírito, timer). O protótipo usa dados fictícios.
- Mantenha atalhos de teclado, acessibilidade e o que já existe na tela atual.
- Faça em etapas, rode o jogo e mostre uma captura de tela após cada etapa: (1) campo em perspectiva + cenário, (2) sprites, (3) janelas e menu, (4) cut-in e polimento.
