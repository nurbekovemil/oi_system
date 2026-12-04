import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { Company } from 'src/companies/entities/company.entity';
import { User } from 'src/users/entities/user.entity';

export interface SignLogCreateAttrs {
  userId?: number;
  companyId?: number;
  reportId?: number;
  tokenKind?: string;
  source: 'client' | 'server';
  stage?: string;
  message: string;
  errorCode?: string;
  status?: number;
  cert?: object;
  device?: object;
  details?: object;
  userAgent?: string;
  ip?: string;
}

// Неудачные попытки подписи: что выбрал пользователь (токен, сертификат),
// на каком шаге упало и с какой ошибкой. Нужно админу, чтобы разбирать
// обращения «не могу подписать» без доступа к компьютеру пользователя.
@Table({ tableName: 'sign_logs', updatedAt: false })
export class SignLog extends Model<SignLog, SignLogCreateAttrs> {
  @Column({
    type: DataType.INTEGER,
    unique: true,
    autoIncrement: true,
    primaryKey: true,
  })
  id: number;

  @ForeignKey(() => User)
  @Column({ type: DataType.INTEGER })
  userId: number;

  @ForeignKey(() => Company)
  @Column({ type: DataType.INTEGER })
  companyId: number;

  @Column({ type: DataType.INTEGER })
  reportId: number;

  // cloud | rutoken | jacarta | enotoken
  @Column({ type: DataType.STRING })
  tokenKind: string;

  // client — ошибка плагина/токена в браузере, server — отказ сервера
  @Column({ type: DataType.STRING })
  source: string;

  // plugin | devices | certs | login | sign | server …
  @Column({ type: DataType.STRING })
  stage: string;

  @Column({ type: DataType.TEXT })
  message: string;

  @Column({ type: DataType.STRING })
  errorCode: string;

  @Column({ type: DataType.INTEGER })
  status: number;

  @Column({ type: DataType.JSON })
  cert: object;

  @Column({ type: DataType.JSON })
  device: object;

  @Column({ type: DataType.JSON })
  details: object;

  @Column({ type: DataType.TEXT })
  userAgent: string;

  @Column({ type: DataType.STRING })
  ip: string;

  @BelongsTo(() => User)
  user: User;

  @BelongsTo(() => Company)
  company: Company;
}
