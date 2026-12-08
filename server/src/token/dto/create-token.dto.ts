export type AuthMethod = 'password' | 'rutoken' | 'token' | 'cloud-eds';

export class CreateTokenDto {
  userId: number;
  companyId: number;
  roles: any[];
  // Каким способом пользователь вошёл: ежемесячная смена пароля касается только 'password'
  authMethod?: AuthMethod;
  // Пароль нужно сменить: до смены доступны только эндпоинты смены пароля
  pwdChange?: 'temporary' | 'expired' | null;
}
