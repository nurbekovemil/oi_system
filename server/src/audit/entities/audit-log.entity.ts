import { Column, DataType, Model, Table } from 'sequelize-typescript';

export interface AuditLogCreateAttrs {
  userId?: number;
  companyId?: number;
  login?: string;
  userName?: string;
  companyName?: string;
  roles?: string;
  method: string;
  path: string;
  category: string;
  action: string;
  entityType?: string;
  entityId?: number;
  statusCode: number;
  success: boolean;
  error?: string;
  durationMs?: number;
  body?: object;
  ip?: string;
  userAgent?: string;
}

// Журнал действий: каждый изменяющий запрос (POST, PUT, PATCH, DELETE) —
// кто, когда, что сделал и чем закончилось. Данные пользователя и компании
// сохраняются копией, чтобы запись оставалась понятной и после их удаления.
@Table({
  tableName: 'audit_logs',
  updatedAt: false,
  indexes: [
    { fields: ['createdAt'] },
    { fields: ['userId'] },
    { fields: ['companyId'] },
    { fields: ['category'] },
  ],
})
export class AuditLog extends Model<AuditLog, AuditLogCreateAttrs> {
  @Column({
    type: DataType.INTEGER,
    unique: true,
    autoIncrement: true,
    primaryKey: true,
  })
  id: number;

  @Column({ type: DataType.INTEGER })
  userId: number;

  @Column({ type: DataType.INTEGER })
  companyId: number;

  // Логин пользователя (для неудачного входа — введённый логин)
  @Column({ type: DataType.STRING })
  login: string;

  @Column({ type: DataType.STRING })
  userName: string;

  @Column({ type: DataType.STRING(500) })
  companyName: string;

  @Column({ type: DataType.STRING })
  roles: string;

  @Column({ type: DataType.STRING(10) })
  method: string;

  @Column({ type: DataType.STRING(500) })
  path: string;

  // auth | users | companies | reports | eds | telegram | other
  @Column({ type: DataType.STRING(30) })
  category: string;

  // Действие человеческим языком: «Вход по логину и паролю», «Удаление документа»…
  @Column({ type: DataType.STRING })
  action: string;

  // Над чем выполнено действие: report | user | company | file
  @Column({ type: DataType.STRING(30) })
  entityType: string;

  @Column({ type: DataType.INTEGER })
  entityId: number;

  @Column({ type: DataType.INTEGER })
  statusCode: number;

  @Column({ type: DataType.BOOLEAN })
  success: boolean;

  @Column({ type: DataType.TEXT })
  error: string;

  @Column({ type: DataType.INTEGER })
  durationMs: number;

  // Тело запроса без паролей, ПИН-кодов, подписей и токенов
  @Column({ type: DataType.JSON })
  body: object;

  @Column({ type: DataType.STRING(100) })
  ip: string;

  @Column({ type: DataType.TEXT })
  userAgent: string;
}
