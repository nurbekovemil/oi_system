import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { User } from 'src/users/entities/user.entity';

export interface TelegramSubscriptionCreateAttrs {
  userId: number;
  linkToken?: string;
  linkTokenExpires?: Date;
}

// Подписка сотрудника (ADMIN/MODERATOR) на уведомления в Telegram.
// Строка создаётся, когда пользователь нажимает «Подключить» в ЛК: получает
// одноразовый linkToken и открывает бота по ссылке t.me/<bot>?start=<token>.
// Бот по токену находит строку и записывает chatId. chatId = null — не подключён.
@Table({ tableName: 'telegram_subscriptions' })
export class TelegramSubscription extends Model<
  TelegramSubscription,
  TelegramSubscriptionCreateAttrs
> {
  @Column({
    type: DataType.INTEGER,
    unique: true,
    autoIncrement: true,
    primaryKey: true,
  })
  id: number;

  @ForeignKey(() => User)
  @Column({ type: DataType.INTEGER, unique: true, allowNull: false })
  userId: number;

  // ID чата Telegram. Храним строкой: значения выходят за пределы INTEGER.
  @Column({ type: DataType.STRING })
  chatId: string;

  @Column({ type: DataType.STRING })
  username: string;

  @Column({ type: DataType.STRING })
  firstName: string;

  @Column({ type: DataType.DATE })
  linkedAt: Date;

  @Column({ type: DataType.STRING, unique: true })
  linkToken: string;

  @Column({ type: DataType.DATE })
  linkTokenExpires: Date;

  @BelongsTo(() => User)
  user: User;
}
