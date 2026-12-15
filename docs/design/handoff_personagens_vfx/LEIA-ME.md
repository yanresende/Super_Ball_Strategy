# Raio Tático: personagens, habilidades e efeitos (handoff)

## Conteúdo
- `dados/personagens.json`: 100 personagens únicos (repetidos entre times foram mesclados, ex.: Genda, Sakuma, Kidou).
  Campos: `id`, `nome`, `posicoes[]`, `times[]`, `grupos[]`, `habilidades[]` (ids).
- `dados/habilidades.json`: 246 habilidades. Campos: `id`, `nome`, `tipos[]` (Ofensiva/Defensiva/Drible/Passe), `fase`, `elemento`, `usadaPor[]` (ids de personagem) e `efeito`.
- `vfx/vfx_skills.js`: `buildSkill(efeito, S, T, {slow})` gera as camadas do efeito. Sem dependência de framework.
- `vfx/vfx_presets.js`: 12 efeitos base antigos (`buildEffect`), opcionais.

## Como o efeito é descrito
`efeito = { arq, v, pal, n?, mix?, exec? }`
- `arq`: arquétipo (chute, meteoro, feixe, corte, nova, pilares, investida, passe, defesa, goleiro, besta, escuro, vortice, relampago, tatica, asas)
- `v`: variação do arquétipo; `pal`: paleta de elemento (objeto `PAL`)
- `n`: quantidade (ex.: pinguins); `mix`: efeitos extras com atraso `at` (ms)
- `exec: "T"`: o defensor é quem se desloca (carrinho etc.)

## Convenção de posições
- Ofensiva, Drible, Passe: `S` = quem executa, `T` = alvo/goleiro.
- Defensiva: `S` = atacante (origem da bola), `T` = defensor que usa a habilidade.

## Retorno de buildSkill
`{ els, bolts, dur, shake:{at,ms}, hit, banner, swapped }`
- `els[]`: camadas com `kind`, `x,y,w,h`, `delay`, `dur`, `ease`, `pop`, `vars`, `c1,c2`, `blend`, `z`, e opcionais `txt` (glyph) e `who` (ghost).
- kinds: orb, ring, streak, shard, crescent, leaf, bar, rays, flash, conf, hex, hand, ghost, glyph.
- `vars`: dx,dy (destino), xm,ym (ponto médio, faz arco), sx0/sy0 e sx1/sy1 (escala), r0/r1 (rotação), o0/om/o1 (opacidade). Tween do início ao destino; `pop:true` aparece, fica e some.
- `bolts[]`: raios em polilinha (pts, delay, col, w).
- `shake`: tremor de câmera. `hit`: instante da reação do alvo (se `swapped`, reage o atacante).

## PixiJS
Cada camada vira um Sprite/Graphics com tween (gsap ou ticker): posição, escala, rotação, alpha, com delay. `blend:true` = `BLEND_MODES.ADD`. `ghost` = cópia do sprite do jogador (`who: "S"|"T"`). `glyph` = emoji como placeholder: troque por sprite de criatura. `bolts` = Graphics com linhas que piscam. Efeitos não alteram regra de jogo, só visual.

## Limites honestos
Os 246 efeitos são variações de 16 arquétipos com cor e parâmetros, não 246 animações únicas. Habilidades icônicas têm combinação própria (Matador de Dragões, Big Bang, Pinguim Imperial 1/2/3...). O mapeamento é editável em `habilidades.json`.
