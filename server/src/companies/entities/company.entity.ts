import { Column, DataType, HasMany, Model, Table } from 'sequelize-typescript';
import { Report } from 'src/reports/entities/report.entity';
import { User } from 'src/users/entities/user.entity';

interface CompanyCreateAttrs {
  name: string;
  activity: string;
  phone_number: string;
  address: string;
  email: string;
  director: string;
  accounting: string;
  inn: string;
}

@Table({ tableName: 'companies' })
export class Company extends Model<Company, CompanyCreateAttrs> {
  @Column({
    type: DataType.INTEGER,
    unique: true,
    autoIncrement: true,
    primaryKey: true,
  })
  id: number;

  @Column({ type: DataType.STRING })
  name: string;

  @Column({ type: DataType.STRING })
  activity: string;

  @Column({ type: DataType.STRING })
  phone_number: string;

  @Column({ type: DataType.STRING })
  address: string;

  @Column({ type: DataType.STRING })
  email: string;

  @Column({ type: DataType.STRING })
  director: string;

  @Column({ type: DataType.STRING })
  accounting: string;

  @Column({ type: DataType.STRING })
  inn: string;

  @Column({ type: DataType.STRING })
  kod: string;

  @Column({ type: DataType.STRING })
  opforma: string;

  @Column({ type: DataType.STRING })
  position: string; // должность руководителя

  @Column({ type: DataType.STRING })
  industry: string; // отрасль

  @Column({ type: DataType.STRING })
  auditor: string;

  @Column({ type: DataType.STRING })
  registrar: string;

  @Column({ type: DataType.STRING })
  market_maker: string;

  // Статус профиля: active | inactive | suspended | liquidated
  @Column({ type: DataType.STRING })
  profile_status: string;

  // Категория листинга: A | B | C | temp_delisting | delisted | excluded (убрать из листинга)
  @Column({ type: DataType.STRING })
  listing_category: string;

  @Column({ type: DataType.DATEONLY })
  listing_date: string; // дата прохождения листинга

  @HasMany(() => User)
  users: User[];

  @HasMany(() => Report)
  reports: Report[];
}
