import {
  type AiDifficulty,
  type MatchState,
  type RoundPlan,
  type TeamSide,
  createSeededRng,
  generateAiRoundPlan,
} from '@raio-tatico/shared-engine';
import type { AiWorkerRequest, AiWorkerResponse } from './aiWorker';

let workerInstance: Worker | null = null;
let reqCounter = 1;
const pending = new Map<number, (plan: RoundPlan) => void>();

function getWorker(): Worker | null {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') return null;
  if (!workerInstance) {
    try {
      workerInstance = new Worker(new URL('./aiWorker.ts', import.meta.url), { type: 'module' });
      workerInstance.onmessage = (e: MessageEvent<AiWorkerResponse>) => {
        const cb = pending.get(e.data.id);
        if (cb) {
          pending.delete(e.data.id);
          cb(e.data.plan);
        }
      };
      workerInstance.onerror = () => {
        workerInstance = null;
      };
    } catch {
      return null;
    }
  }
  return workerInstance;
}

export function computeAiPlanAsync(
  state: MatchState,
  side: TeamSide,
  seed: string,
  difficulty: AiDifficulty
): Promise<RoundPlan> {
  const worker = getWorker();
  if (!worker) {
    return Promise.resolve(generateAiRoundPlan(state, side, createSeededRng(seed), difficulty));
  }
  return new Promise((resolve) => {
    const id = reqCounter++;
    const timeout = window.setTimeout(() => {
      if (pending.has(id)) {
        pending.delete(id);
        resolve(generateAiRoundPlan(state, side, createSeededRng(seed), difficulty));
      }
    }, 300);

    pending.set(id, (plan) => {
      window.clearTimeout(timeout);
      resolve(plan);
    });

    const msg: AiWorkerRequest = { id, state, side, seed, difficulty };
    worker.postMessage(msg);
  });
}
