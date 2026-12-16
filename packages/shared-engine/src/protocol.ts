import type {
  ArenaId,
  MatchState,
  RoundPlan,
  RoundResolutionResult,
  SchoolId,
  TeamSide,
} from './types';
import type { CustomSquadConfig } from './squadCode';

export interface PvpLobbyPlayer {
  displayName: string;
  isDraft: boolean;
  squadLabel: string;
  readyToStart: boolean;
}

export type ClientToServerMessage =
  | {
      type: 'JOIN_ROOM';
      roomCode: string;
      displayName: string;
      schoolId: SchoolId;
      customSquad?: CustomSquadConfig;
      draftIds?: string[];
      arenaId?: ArenaId;
    }
  | {
      type: 'START_MATCH';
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
      lobbyOpen: boolean;
      homePlayer?: PvpLobbyPlayer;
      awayPlayer?: PvpLobbyPlayer;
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
