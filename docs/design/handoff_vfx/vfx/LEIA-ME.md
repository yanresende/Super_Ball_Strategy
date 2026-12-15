# Efeitos de habilidade (base)

`vfx_presets.js` exporta `buildEffect(id, S, T, {slow})`, sem dependência de framework.
S = origem (x,y), T = alvo (x,y) em pixels do palco.

Devolve `{ els, bolts, dur, shake, hit, banner }`:
- `els`: camadas com kind (orb, ring, shard, streak, bar, crescent, leaf, flash, rays, fist, conf), x, y, w, h, delay, dur, ease, pop, c1, c2 e vars (dx, dy, xm, ym, sx0, sy0, sx1, sy1, r0, r1, o0, om, o1).
- `bolts`: polilinhas de raio com delay.
- `shake` / `hit`: tremor de tela e reação do alvo.

Ids: fogo, meteoro, vento, tornado, terra, madeira, raio, gelo, agua, guardiao, gol, impacto.

No PixiJS: cada camada vira um Sprite/Graphics; faça tween de posição (x0 -> xm -> dx), escala (sx0 -> sx1), rotação (r0 -> r1) e alpha (o0 -> om -> o1) depois de `delay`, durante `dur`. Se `pop` for verdadeiro, chega ao estado final em 22% do tempo, segura e some no fim. Referência visual: board "Laboratório de efeitos" no canvas.
