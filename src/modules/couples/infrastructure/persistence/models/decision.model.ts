import { DataTypes, Model, type Sequelize } from 'sequelize';

export interface DecisionIdeaRow {
  id: string;
  homeId: string;
  userId: string;
  title: string;
  revealedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export class DecisionIdeaModel extends Model<DecisionIdeaRow> {
  declare id: string;
  declare homeId: string;
  declare userId: string;
  declare title: string;
  declare revealedAt: Date | null;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export interface DecisionStateRow {
  homeId: string;
  pendingKind: string | null;
  pendingByUserId: string | null;
  accepted: boolean;
  lastWinnerIdeaId: string | null;
  spinRound: number;
  createdAt: Date;
  updatedAt: Date;
}

export class DecisionStateModel extends Model<DecisionStateRow> {
  declare homeId: string;
  declare pendingKind: string | null;
  declare pendingByUserId: string | null;
  declare accepted: boolean;
  declare lastWinnerIdeaId: string | null;
  declare spinRound: number;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export interface DecisionSpinEventRow {
  id: string;
  homeId: string;
  spinRound: number;
  winnerIdeaId: string;
  winnerUserId: string;
  winnerTitle: string;
  spunByUserId: string;
  settledAt: Date;
  createdAt: Date;
  options: Array<{ ideaId: string; userId: string; title: string }>;
}

export class DecisionSpinEventModel extends Model<DecisionSpinEventRow> {
  declare id: string;
  declare homeId: string;
  declare spinRound: number;
  declare winnerIdeaId: string;
  declare winnerUserId: string;
  declare winnerTitle: string;
  declare spunByUserId: string;
  declare settledAt: Date;
  declare createdAt: Date;
  declare options: Array<{ ideaId: string; userId: string; title: string }>;
}

export function initDecisionModels(sequelize: Sequelize): void {
  DecisionIdeaModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4, allowNull: false },
      homeId: { type: DataTypes.UUID, allowNull: false, field: 'home_id' },
      userId: { type: DataTypes.UUID, allowNull: false, field: 'user_id' },
      title: { type: DataTypes.STRING(200), allowNull: false },
      revealedAt: { type: DataTypes.DATE, allowNull: true, field: 'revealed_at' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'decision_ideas', modelName: 'DecisionIdea', underscored: true },
  );
  DecisionStateModel.init(
    {
      homeId: { type: DataTypes.UUID, primaryKey: true, allowNull: false, field: 'home_id' },
      pendingKind: { type: DataTypes.STRING(16), allowNull: true, field: 'pending_kind' },
      pendingByUserId: { type: DataTypes.UUID, allowNull: true, field: 'pending_by_user_id' },
      accepted: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      lastWinnerIdeaId: { type: DataTypes.UUID, allowNull: true, field: 'last_winner_idea_id' },
      spinRound: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'spin_round' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'decision_states', modelName: 'DecisionState', underscored: true },
  );
  DecisionSpinEventModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      homeId: { type: DataTypes.UUID, allowNull: false, field: 'home_id' },
      spinRound: { type: DataTypes.INTEGER, allowNull: false, field: 'spin_round' },
      winnerIdeaId: { type: DataTypes.UUID, allowNull: false, field: 'winner_idea_id' },
      winnerUserId: { type: DataTypes.UUID, allowNull: false, field: 'winner_user_id' },
      winnerTitle: { type: DataTypes.STRING(200), allowNull: false, field: 'winner_title' },
      spunByUserId: { type: DataTypes.UUID, allowNull: false, field: 'spun_by_user_id' },
      settledAt: { type: DataTypes.DATE, allowNull: false, field: 'settled_at' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      options: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    },
    {
      sequelize,
      tableName: 'decision_spin_events',
      modelName: 'DecisionSpinEvent',
      underscored: true,
      updatedAt: false,
    },
  );
}
