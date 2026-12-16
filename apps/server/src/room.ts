import {
  type ArenaId,
  type ClientToServerMessage,
  type CustomSquadConfig,
  type MatchState,
  type PvpLobbyPlayer,
  type PvpRoomMode,
  type PvpRoomStage,
  type RoundPlan,
  type SchoolId,
  type ServerToClientMessage,
  type TeamSide,
  SCHOOL_PRESETS,
  createMatchState,
  createSeededRng,
  resolveSimultaneousRound,
  validateRoundPlan,
} from '@raio-tatico/shared-engine';

export interface PlayerSeat {
  clientId: string;
  side: TeamSide;
  displayName: string;
  schoolId: SchoolId;
  customSquad?: CustomSquadConfig;
  draftIds?: string[];
  draftProgress: number;
  readyToStart: boolean;
}

export interface OutgoingMessage {
  clientId: string;
  message: ServerToClientMessage;
}

/**
 * Sala Autoritativa de Turnos Simultâneos (transport-agnostic).
 * Compatível com Cloudflare Durable Objects / PartyServer e servidor Node local.
 * Garante Fog of War: o plano de um jogador NUNCA é enviado ao oponente antes de ambos travarem.
 */
export class MatchRoom {
  public readonly roomCode: string;
  public arenaId: ArenaId = 'escola_estrela';
  public roomMode: PvpRoomMode = 'schools';
  public roomStage: PvpRoomStage = 'LOBBY';
  public draftSeed: string;
  public state: MatchState;
  public seats: Partial<Record<TeamSide, PlayerSeat>> = {};
  public lobbyOpen = true;
  private committedPlans: Partial<Record<TeamSide, RoundPlan>> = {};
  private halftimeReady = new Set<TeamSide>();
  private rngSeedCounter = 1;

  constructor(roomCode: string, arenaId: ArenaId = 'escola_estrela') {
    this.roomCode = roomCode.toUpperCase();
    this.arenaId = arenaId;
    this.draftSeed = this.roomCode;
    this.state = createMatchState({
      matchId: `pvp_${this.roomCode}_${Date.now()}`,
      homeSchool: 'estrela',
      awaySchool: 'cascata',
      arenaId,
      initialSpirit: 16,
    });
  }

  public getSeatByClientId(clientId: string): PlayerSeat | undefined {
    if (this.seats.home?.clientId === clientId) return this.seats.home;
    if (this.seats.away?.clientId === clientId) return this.seats.away;
    return undefined;
  }

  public removeClient(clientId: string): OutgoingMessage[] {
    const seat = this.getSeatByClientId(clientId);
    if (!seat) return [];
    delete this.seats[seat.side];
    delete this.committedPlans[seat.side];
    this.halftimeReady.delete(seat.side);

    const otherSide: TeamSide = seat.side === 'home' ? 'away' : 'home';
    const other = this.seats[otherSide];
    if (!other) return [];
    if (this.state.roundNumber === 1 && Object.keys(this.committedPlans).length === 0) {
      this.lobbyOpen = true;
      other.readyToStart = false;
    }
    return this.broadcastRoomState();
  }

  public handleMessage(clientId: string, msg: ClientToServerMessage): OutgoingMessage[] {
    if (msg.type === 'JOIN_ROOM') {
      return this.handleJoin(clientId, msg);
    }

    const seat = this.getSeatByClientId(clientId);
    if (!seat) {
      return [{ clientId, message: { type: 'ERROR', message: 'Cliente não está sentado nesta sala.' } }];
    }

    if (msg.type === 'START_DRAFT') {
      if (this.roomMode !== 'draft') {
        this.roomMode = 'draft';
      }
      this.roomStage = 'DRAFTING';
      this.lobbyOpen = false;
      if (this.seats.home) {
        this.seats.home.draftIds = undefined;
        this.seats.home.draftProgress = 0;
        this.seats.home.readyToStart = false;
      }
      if (this.seats.away) {
        this.seats.away.draftIds = undefined;
        this.seats.away.draftProgress = 0;
        this.seats.away.readyToStart = false;
      }
      this.draftSeed = `${this.roomCode}-${this.rngSeedCounter++}`;
      return this.broadcastRoomState();
    }

    if (msg.type === 'DRAFT_PROGRESS') {
      seat.draftProgress = Math.max(0, Math.min(14, Math.round(msg.pickedCount)));
      return this.broadcastRoomState();
    }

    if (msg.type === 'SUBMIT_DRAFT') {
      if (!Array.isArray(msg.draftIds) || msg.draftIds.length !== 11) {
        return [{ clientId: seat.clientId, message: { type: 'ERROR', message: 'Elenco de Draft precisa de 11 titulares.' } }];
      }
      seat.draftIds = msg.draftIds;
      seat.draftProgress = 14;
      seat.readyToStart = false;
      if (msg.displayName) seat.displayName = msg.displayName;

      // Se ambos enviaram o Draft -> monta a partida e volta ao Lobby para clicarem em Iniciar!
      if (this.seats.home?.draftIds?.length === 11 && this.seats.away?.draftIds?.length === 11) {
        this.roomStage = 'LOBBY';
        this.lobbyOpen = true;
        this.rebuildMatch();
      }
      return this.broadcastRoomState();
    }

    if (msg.type === 'START_MATCH') {
      if (
        this.roomMode === 'draft' &&
        (this.seats.home?.draftIds?.length !== 11 || this.seats.away?.draftIds?.length !== 11)
      ) {
        return [
          {
            clientId: seat.clientId,
            message: { type: 'ERROR', message: 'Ambos os jogadores precisam concluir o Draft primeiro!' },
          },
        ];
      }
      seat.readyToStart = true;
      if (this.seats.home?.readyToStart && this.seats.away?.readyToStart) {
        this.roomStage = 'PLAYING';
        this.lobbyOpen = false;
      }
      return this.broadcastRoomState();
    }

    if (msg.type === 'COMMIT_PLAN') {
      if (this.lobbyOpen || this.roomStage !== 'PLAYING') {
        return [{ clientId: seat.clientId, message: { type: 'ERROR', message: 'Aguardando ambos os jogadores iniciarem a partida.' } }];
      }
      return this.handleCommit(seat, msg.plan);
    }

    if (msg.type === 'RESUME_HALFTIME') {
      if (this.state.phase !== 'HALFTIME') return [];
      this.halftimeReady.add(seat.side);
      if (this.halftimeReady.size >= 2 || !this.seats[seat.side === 'home' ? 'away' : 'home']) {
        this.halftimeReady.clear();
        this.state = { ...this.state, phase: 'PLANNING' };
        return this.broadcastRoomState();
      }
      return [];
    }

    if (msg.type === 'REMATCH') {
      this.roomStage = 'LOBBY';
      this.lobbyOpen = true;
      if (this.seats.home) this.seats.home.readyToStart = false;
      if (this.seats.away) this.seats.away.readyToStart = false;
      this.rebuildMatch();
      return this.broadcastRoomState();
    }

    return [];
  }

  private handleJoin(
    clientId: string,
    msg: Extract<ClientToServerMessage, { type: 'JOIN_ROOM' }>
  ): OutgoingMessage[] {
    let side: TeamSide | null = null;
    if (!this.seats.home || this.seats.home.clientId === clientId) {
      side = 'home';
    } else if (!this.seats.away || this.seats.away.clientId === clientId) {
      side = 'away';
    }

    if (!side) {
      return [{ clientId, message: { type: 'ERROR', message: 'Sala cheia (2/2 jogadores).' } }];
    }

    if (side === 'home' && msg.arenaId) {
      this.arenaId = msg.arenaId;
    }
    if (side === 'home' && msg.roomMode) {
      this.roomMode = msg.roomMode;
    } else if (msg.draftIds?.length === 11) {
      this.roomMode = 'draft';
    }

    const validDraftIds =
      Array.isArray(msg.draftIds) && msg.draftIds.length === 11 ? msg.draftIds : undefined;

    this.seats[side] = {
      clientId,
      side,
      displayName: msg.displayName || (side === 'home' ? 'Treinador Casa' : 'Treinador Visitante'),
      schoolId: msg.schoolId,
      customSquad: msg.customSquad,
      draftIds: validDraftIds,
      draftProgress: validDraftIds ? 14 : 0,
      readyToStart: false,
    };

    // Reinicia estado quando os jogadores se conectam antes da rodada 2
    if (this.state.roundNumber === 1 && Object.keys(this.committedPlans).length === 0) {
      this.roomStage = 'LOBBY';
      this.lobbyOpen = true;
      if (this.seats.home) this.seats.home.readyToStart = false;
      if (this.seats.away) this.seats.away.readyToStart = false;
      this.rebuildMatch();
    }

    return this.broadcastRoomState();
  }

  private rebuildMatch() {
    this.committedPlans = {};
    this.halftimeReady.clear();
    this.state = createMatchState({
      matchId: `pvp_${this.roomCode}_${Date.now()}`,
      homeSchool: this.seats.home?.schoolId ?? 'estrela',
      awaySchool: this.seats.away?.schoolId ?? 'cascata',
      customHomeSquad: this.seats.home?.customSquad,
      homeDraftIds: this.seats.home?.draftIds,
      awayDraftIds: this.seats.away?.draftIds,
      arenaId: this.arenaId,
      initialSpirit: 16,
    });
  }

  private handleCommit(seat: PlayerSeat, plan: RoundPlan): OutgoingMessage[] {
    if (this.state.phase !== 'PLANNING' && this.state.phase !== 'CORNER_KICK') {
      return [{ clientId: seat.clientId, message: { type: 'ERROR', message: 'Rodada não está em fase de planejamento.' } }];
    }

    const normalizedPlan: RoundPlan = {
      ...plan,
      side: seat.side,
      roundNumber: this.state.roundNumber,
    };

    const validation = validateRoundPlan(this.state, normalizedPlan);
    if (!validation.valid) {
      return [
        {
          clientId: seat.clientId,
          message: { type: 'ERROR', message: validation.errors[0] ?? 'Plano inválido.' },
        },
      ];
    }

    this.committedPlans[seat.side] = normalizedPlan;
    const otherSide: TeamSide = seat.side === 'home' ? 'away' : 'home';
    const otherSeat = this.seats[otherSide];

    // Se ambos os lados travaram -> resolve simultaneamente no servidor!
    if (this.committedPlans.home && this.committedPlans.away) {
      const rng = createSeededRng(`${this.roomCode}_r${this.state.roundNumber}_${this.rngSeedCounter++}`);
      const result = resolveSimultaneousRound(
        this.state,
        this.committedPlans.home,
        this.committedPlans.away,
        rng
      );
      this.state = result.nextState;
      this.committedPlans = {};

      const out: OutgoingMessage[] = [];
      if (this.seats.home) {
        out.push({ clientId: this.seats.home.clientId, message: { type: 'ROUND_RESULT', result } });
      }
      if (this.seats.away) {
        out.push({ clientId: this.seats.away.clientId, message: { type: 'ROUND_RESULT', result } });
      }
      return out;
    }

    // Fog of War: envia APENAS status OPPONENT_READY (zero vazamento de ordens!)
    if (otherSeat) {
      return [{ clientId: otherSeat.clientId, message: { type: 'OPPONENT_READY', ready: true } }];
    }
    return [];
  }

  private toLobbyPlayer(seat?: PlayerSeat): PvpLobbyPlayer | undefined {
    if (!seat) return undefined;
    const isDraft = this.roomMode === 'draft' || Boolean(seat.draftIds && seat.draftIds.length === 11);
    const draftSubmitted = Boolean(seat.draftIds && seat.draftIds.length === 11);
    const squadLabel = isDraft
      ? draftSubmitted
        ? 'Draft Super Onze ✓ (14/14)'
        : `Draftando... (${seat.draftProgress}/14)`
      : seat.customSquad
        ? seat.customSquad.displayName
        : SCHOOL_PRESETS[seat.schoolId]?.displayName ?? seat.schoolId;
    return {
      displayName: seat.displayName,
      isDraft,
      squadLabel,
      readyToStart: seat.readyToStart,
      draftSubmitted,
      draftProgress: seat.draftProgress,
    };
  }

  private broadcastRoomState(): OutgoingMessage[] {
    const out: OutgoingMessage[] = [];
    const homePlayer = this.toLobbyPlayer(this.seats.home);
    const awayPlayer = this.toLobbyPlayer(this.seats.away);
    for (const side of ['home', 'away'] as const) {
      const seat = this.seats[side];
      if (!seat) continue;
      const otherSide: TeamSide = side === 'home' ? 'away' : 'home';
      out.push({
        clientId: seat.clientId,
        message: {
          type: 'ROOM_STATE',
          roomCode: this.roomCode,
          roomMode: this.roomMode,
          roomStage: this.roomStage,
          draftSeed: this.draftSeed,
          assignedSide: side,
          opponentConnected: Boolean(this.seats[otherSide]),
          opponentReady: Boolean(this.committedPlans[otherSide]),
          lobbyOpen: this.lobbyOpen,
          homePlayer,
          awayPlayer,
          state: this.state,
        },
      });
    }
    return out;
  }
}
