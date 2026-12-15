import {
  type ArenaId,
  type ClientToServerMessage,
  type CustomSquadConfig,
  type MatchState,
  type RoundPlan,
  type SchoolId,
  type ServerToClientMessage,
  type TeamSide,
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
  public state: MatchState;
  public seats: Partial<Record<TeamSide, PlayerSeat>> = {};
  private committedPlans: Partial<Record<TeamSide, RoundPlan>> = {};
  private halftimeReady = new Set<TeamSide>();
  private rngSeedCounter = 1;

  constructor(roomCode: string, arenaId: ArenaId = 'escola_estrela') {
    this.roomCode = roomCode.toUpperCase();
    this.arenaId = arenaId;
    this.state = createMatchState({
      matchId: `pvp_${this.roomCode}_${Date.now()}`,
      homeSchool: 'estrela',
      awaySchool: 'cascata',
      arenaId,
      initialSpirit: 12,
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
    return [
      {
        clientId: other.clientId,
        message: {
          type: 'ROOM_STATE',
          roomCode: this.roomCode,
          assignedSide: otherSide,
          opponentConnected: false,
          opponentReady: false,
          state: this.state,
        },
      },
    ];
  }

  public handleMessage(clientId: string, msg: ClientToServerMessage): OutgoingMessage[] {
    if (msg.type === 'JOIN_ROOM') {
      return this.handleJoin(clientId, msg);
    }

    const seat = this.getSeatByClientId(clientId);
    if (!seat) {
      return [{ clientId, message: { type: 'ERROR', message: 'Cliente não está sentado nesta sala.' } }];
    }

    if (msg.type === 'COMMIT_PLAN') {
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

    this.seats[side] = {
      clientId,
      side,
      displayName: msg.displayName || (side === 'home' ? 'Treinador Casa' : 'Treinador Visitante'),
      schoolId: msg.schoolId,
      customSquad: msg.customSquad,
    };

    // Reinicia estado quando os jogadores se conectam antes da rodada 2
    if (this.state.roundNumber === 1 && Object.keys(this.committedPlans).length === 0) {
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
      arenaId: this.arenaId,
      initialSpirit: 12,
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

  private broadcastRoomState(): OutgoingMessage[] {
    const out: OutgoingMessage[] = [];
    for (const side of ['home', 'away'] as const) {
      const seat = this.seats[side];
      if (!seat) continue;
      const otherSide: TeamSide = side === 'home' ? 'away' : 'home';
      out.push({
        clientId: seat.clientId,
        message: {
          type: 'ROOM_STATE',
          roomCode: this.roomCode,
          assignedSide: side,
          opponentConnected: Boolean(this.seats[otherSide]),
          opponentReady: Boolean(this.committedPlans[otherSide]),
          state: this.state,
        },
      });
    }
    return out;
  }
}
