import {
  BelongsTo,
  BelongsToMany,
  Column,
  DataType,
  ForeignKey,
  HasMany,
  Model,
  Table,
} from 'sequelize-typescript';

import { Company } from 'src/companies/entities/company.entity';
import { Report } from 'src/reports/entities/report.entity';
import { RoleUsers } from 'src/roles/entities/role-users.entity';
import { Roles } from 'src/roles/entities/role.entity';

interface UserCreateAttrs {
  login: string;
  password: string;
  companyId: number;
  firstName: string;
  lastName: string;
  inn: string;
  mustChangePassword?: boolean;
  passwordChangedAt?: Date;
}

@Table({ tableName: 'users' })
export class User extends Model<User, UserCreateAttrs> {
  @Column({
    type: DataType.INTEGER,
    unique: true,
    autoIncrement: true,
    primaryKey: true,
  })
  id: number;

  @Column({ type: DataType.STRING, unique: true })
  login: string;

  @Column({ type: DataType.STRING })
  password: string;

  @ForeignKey(() => Company)
  @Column({ type: DataType.INTEGER })
  companyId: number;

  @Column({ type: DataType.STRING })
  firstName: string;

  @Column({ type: DataType.STRING })
  lastName: string;

  @Column({ type: DataType.STRING })
  inn: string;

  // Подряд идущие неудачные попытки входа (сбрасывается при успешном входе)
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 })
  failedLoginAttempts: number;

  // До какого момента учётная запись временно заблокирована
  @Column({ type: DataType.DATE, allowNull: true })
  lockedUntil: Date | null;

  // Когда пароль был задан в последний раз (для ежемесячной смены)
  @Column({ type: DataType.DATE, allowNull: true, defaultValue: DataType.NOW })
  passwordChangedAt: Date | null;

  // Пароль временный (выдан администратором) — его нужно сменить при входе
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false })
  mustChangePassword: boolean;

  @HasMany(() => Report)
  reports: Report[];

  @BelongsTo(() => Company)
  company: Company;

  @BelongsToMany(() => Roles, () => RoleUsers)
  roles: Roles[];
}
