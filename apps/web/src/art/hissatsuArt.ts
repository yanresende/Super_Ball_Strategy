import { HISSATSU_LIBRARY, type ElementType, type HissatsuCategory } from '@raio-tatico/shared-engine';

const SPECIFIC_HISSATSU_ART: Record<string, string> = {
  // Fogo Tornado
  chute_faisca: '/art/hissatsu/fire_shot.jpg',
  arrancada_flamejante: '/art/hissatsu/fire_shot.jpg',
  pressao_ardente: '/art/hissatsu/fire_shot.jpg',
  furacao_carmesim: '/art/hissatsu/fire_shot.jpg',

  // Meteoro / Trovão Cósmico
  chute_meteoro: '/art/hissatsu/meteor_thunder.jpg',
  trovao_vulcanico: '/art/hissatsu/meteor_thunder.jpg',
  passe_relampago: '/art/hissatsu/meteor_thunder.jpg',

  // Onda da Maré / Água
  lancamento_torrente: '/art/hissatsu/ocean_wave.jpg',
  mare_gemea: '/art/hissatsu/ocean_wave.jpg',
  vortice_mares: '/art/hissatsu/ocean_wave.jpg',

  // Vento / Fantasma / Bicicleta
  chute_rajada: '/art/hissatsu/wind_phantom.jpg',
  bicicleta_relampago: '/art/hissatsu/wind_phantom.jpg',
  passo_fantasma: '/art/hissatsu/wind_phantom.jpg',
  vento_cortante: '/art/hissatsu/wind_phantom.jpg',

  // Nevasca / Gelo
  lanca_gelo: '/art/hissatsu/ice_wind.jpg',
  nevasca_eterna: '/art/hissatsu/ice_wind.jpg',

  // Mão Dourada Gigante (GK)
  punho_guardiao: '/art/hissatsu/golden_hand.jpg',
  mao_vulcanica: '/art/hissatsu/golden_hand.jpg',
  explosao_defensiva: '/art/hissatsu/golden_hand.jpg',

  // Guardião Gigante Titã (GK Suprema)
  mao_sismica: '/art/hissatsu/gk_guardian.jpg',
  geleira_absoluta: '/art/hissatsu/gk_guardian.jpg',

  // Bosque / Basalto / Terra
  investida_trator: '/art/hissatsu/wood_earth.jpg',
  muralha_basalto: '/art/hissatsu/wood_earth.jpg',
  canhao_raizes: '/art/hissatsu/wood_earth.jpg',
  danca_folhas: '/art/hissatsu/wood_earth.jpg',
  raio_cortante: '/art/hissatsu/wood_earth.jpg',
  escudo_vitorias_regias: '/art/hissatsu/wood_earth.jpg',
  impacto_sismico: '/art/hissatsu/wood_earth.jpg',
};

export function getHissatsuArtUrl(
  hissatsuId?: string,
  fallbackElement?: ElementType,
  fallbackCategory?: HissatsuCategory
): string {
  if (hissatsuId && SPECIFIC_HISSATSU_ART[hissatsuId]) {
    return SPECIFIC_HISSATSU_ART[hissatsuId]!;
  }
  const def = hissatsuId ? HISSATSU_LIBRARY[hissatsuId] : undefined;
  const cat = def?.category ?? fallbackCategory;
  const el = def?.element ?? fallbackElement;

  if (cat === 'GK') return '/art/hissatsu/gk_guardian.jpg';
  if (el === 'fire') return '/art/hissatsu/fire_shot.jpg';
  if (el === 'wind') return '/art/hissatsu/wind_phantom.jpg';
  return '/art/hissatsu/wood_earth.jpg';
}
