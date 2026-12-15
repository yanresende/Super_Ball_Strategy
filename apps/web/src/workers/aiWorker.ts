import {
  type AiDifficulty,
  type MatchState,
  type RoundPlan,
  type TeamSide,
  createSeededRng,
  generateAiRoundPlan,
} from '@raio-tatico/shared-engine';

export interface AiWorkerRequest {
  id: number;
  state: MatchState;
  side: TeamSide;
  seed: string;
  difficulty: AiDifficulty;
}

export interface AiWorkerResponse {
  id: number;
  plan: RoundPlan;
}

self.onmessage = (event: MessageEvent<AiWorkerRequest>) => {
  const { id, state, side, seed, difficulty } = event.data;
  const plan = generateAiRoundPlan(state, side, createSeededRng(seed), difficulty);
  const response: AiWorkerResponse = { id, plan };
  self.postMessage(response);
};
