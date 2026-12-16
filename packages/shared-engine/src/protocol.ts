import type {
  ArenaId,
  MatchState,
  RoundPlan,
  RoundResolutionResult,
  SchoolId,
  TeamSide,
} from './types';
import type { CustomSquadConfig } from './squadCode';

export type PvpRoomMode = 'schools' | 'draft';
export type PvpRoomStage = 'LOBBY' | 'DRAFTING' | 'PLAYING';

export interface PvpLobbyPlayer {
  displayName: string;
  isDraft: boolean;
  squadLabel: string;
  readyToStart: boolean;
  draftSubmitted: boolean;
  draftProgress: number; // 0..14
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
      roomMode?: PvpRoomMode;
    }
  | {
      type: 'START_DRAFT';
    }
  | {
      type: 'DRAFT_PROGRESS';
      pickedCount: number;
    }
  | {
      type: 'SUBMIT_DRAFT';
      draftIds: string[];
      displayName?: string;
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
      roomMode: PvpRoomMode;
      roomStage: PvpRoomStage;
      draftSeed: string;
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
