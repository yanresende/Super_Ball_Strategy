import type { MatchState, RoundPlan } from './types';
import { createMatchState, refreshStatusEffects } from './match';

export interface TacticalPuzzle {
  id: string;
  title: string;
  difficulty: 'Iniciante' | 'Intermediário' | 'Avançado';
  description: string;
  objective: string;
  hint: string;
  buildState: () => MatchState;
  fixedAwayPlan: (state: MatchState) => RoundPlan;
  checkVictory: (before: MatchState, after: MatchState) => boolean;
}

export const TACTICAL_PUZZLES: TacticalPuzzle[] = [
  {
    id: 'puzzle_lead_pass',
    title: '1. Passe no Ponto Futuro (+5%)',
    difficulty: 'Iniciante',
    description:
      'Rodada 12/12, 0x0! Lia tem a bola no meio-campo e Kael pode invadir a entrada da área para finalizar com Furacão Carmesim.',
    objective: 'Marque o gol da vitória em 1 única rodada simultânea.',
    hint: 'PA 1: Mova Kael para (12,4) e arme Furacão Carmesim. PA 2: Com Lia, use Passe [2] clicando no Fantasma (G) de Kael em (12,4)!',
    buildState: () => {
      const s = createMatchState({
        matchId: 'puzzle_1',
        homeSchool: 'estrela',
        awaySchool: 'cascata',
        arenaId: 'escola_estrela',
        initialSpirit: 22,
      });
      s.roundNumber = 12;
      s.matchMinute = 82;
      s.half = 2;

      const lia = s.units.find((u) => u.templateId === 'estrela_lia')!;
      const kael = s.units.find((u) => u.templateId === 'estrela_kael')!;
      lia.coord = { x: 8, y: 4 };
      kael.coord = { x: 10, y: 4 };
      // Afasta marcadores da linha de passe
      for (const u of s.units) {
        if (u.side === 'away' && u.role !== 'GK' && u.coord && u.coord.x >= 8 && u.coord.y >= 3 && u.coord.y <= 5) {
          u.coord = { x: 11, y: u.coord.y <= 4 ? 1 : 7 };
        }
      }
      s.ball.carrierUnitId = lia.id;
      s.ball.coord = { ...lia.coord };
      refreshStatusEffects(s);
      return s;
    },
    fixedAwayPlan: () => ({ roundNumber: 12, side: 'away', orders: [] }),
    checkVictory: (before, after) => after.teams.home.score > before.teams.home.score,
  },
  {
    id: 'puzzle_chain_shot',
    title: '2. Corrente Relâmpago (Chain Shot)',
    difficulty: 'Intermediário',
    description:
      'O goleiro Otto (Terra) está com Mão/Geleira pronta contra Kael (Fogo). Emende o chute de Kael com a Bicicleta Relâmpago (Vento > Terra) da Tina!',
    objective: 'Marque um gol superando o goleiro Terra usando Chain Shot.',
    hint: 'PA 1: Kael usa Furacão Carmesim. PA 2: Selecione Tina em (12,4) e clique em Bicicleta Relâmpago (Apoio de Corrente) para mudar o elemento para Vento +50%!',
    buildState: () => {
      const s = createMatchState({
        matchId: 'puzzle_2',
        homeSchool: 'estrela',
        awaySchool: 'pico_branco',
        arenaId: 'pico_branco',
        initialSpirit: 28,
      });
      s.roundNumber = 11;
      s.matchMinute = 75;
      s.half = 2;

      const kael = s.units.find((u) => u.templateId === 'estrela_kael')!;
      const tina = s.units.find((u) => u.templateId === 'estrela_tina')!;
      kael.coord = { x: 10, y: 4 };
      tina.coord = { x: 12, y: 4 };
      for (const u of s.units) {
        if (u.side === 'away' && u.role !== 'GK' && u.coord && u.coord.x >= 10 && u.coord.y >= 3 && u.coord.y <= 5) {
          u.coord = { x: 12, y: 1 };
        }
      }
      s.ball.carrierUnitId = kael.id;
      s.ball.coord = { ...kael.coord };
      refreshStatusEffects(s);
      return s;
    },
    fixedAwayPlan: (state) => {
      const otto = state.units.find((u) => u.side === 'away' && u.role === 'GK')!;
      return {
        roundNumber: 11,
        side: 'away',
        orders: [],
        conditionalDefense: {
          defenderId: otto.id,
          hissatsuId: 'punho_guardiao',
          triggerRule: 'ANY_SHOT',
        },
      };
    },
    checkVictory: (before, after) => after.teams.home.score > before.teams.home.score,
  },
  {
    id: 'puzzle_crater_tactic',
    title: '3. Tempestade na Cratera',
    difficulty: 'Avançado',
    description:
      'Você comanda a Academia Trovão na Cratera do Trovão (0x0, Rodada 12). Dante está a 1 passo do Núcleo de Energia (12,2) com Espírito cheio!',
    objective: 'Marque o gol decisivo aproveitando o bônus do Núcleo de Energia (+15% Fogo).',
    hint: 'Mova Dante para o Núcleo (12,2) com Rui ao lado (<= 2 tiles) e dispare Trovão Vulcânico (Co-op) ou Chute Faísca!',
    buildState: () => {
      const s = createMatchState({
        matchId: 'puzzle_3',
        homeSchool: 'trovao',
        awaySchool: 'cascata',
        arenaId: 'cratera_trovao',
        initialSpirit: 28,
      });
      s.roundNumber = 12;
      s.matchMinute = 85;
      s.half = 2;

      const dante = s.units.find((u) => u.templateId === 'trovao_dante')!;
      const rui = s.units.find((u) => u.templateId === 'trovao_rui')!;
      dante.coord = { x: 11, y: 2 };
      rui.coord = { x: 11, y: 3 };
      for (const u of s.units) {
        if (u.side === 'away' && u.role !== 'GK' && u.coord && u.coord.x >= 10 && u.coord.y <= 4) {
          u.coord = { x: 12, y: 7 };
        }
      }
      s.ball.carrierUnitId = dante.id;
      s.ball.coord = { ...dante.coord };
      refreshStatusEffects(s);
      return s;
    },
    fixedAwayPlan: () => ({ roundNumber: 12, side: 'away', orders: [] }),
    checkVictory: (before, after) => after.teams.home.score > before.teams.home.score,
  },
];
