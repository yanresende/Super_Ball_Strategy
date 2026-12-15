import type {
  ArenaId,
  MatchState,
  RoundPlan,
  RoundResolutionResult,
  SchoolId,
  TeamSide,
} from './types';
import type { CustomSquadConfig } from './squadCode';

export type ClientToServerMessage =
  | {
      type: 'JOIN_ROOM';
      roomCode: string;
      displayName: string;
      schoolId: SchoolId;
      customSquad?: CustomSquadConfig;
      arenaId?: ArenaId;
    }
  | {
      type: 'COMMIT_PLAN';
      plan: RoundPlan;
    }
  | {
      type: 'RESUME_HALFTIME';
    }
  | {
      type: 'REMATCH';
    };

export type ServerToClientMessage =
  | {
      type: 'ROOM_STATE';
      roomCode: string;
      assignedSide: TeamSide;
      opponentConnected: boolean;
      opponentReady: boolean;
      state: MatchState;
    }
  | {
      type: 'OPPONENT_READY';
      ready: boolean;
    }
  | {
      type: 'ROUND_RESULT';
      result: RoundResolutionResult;
    }
  | {
      type: 'ERROR';
      message: string;
    };
