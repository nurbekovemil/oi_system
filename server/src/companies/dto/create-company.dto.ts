export class CreateCompanyDto {
  readonly id?: number;
  readonly name: string; // название компании
  readonly activity: string; // деятельность компании
  readonly phone_number: string; // номер телефона
  readonly address: string; // адрес компании
  readonly email: string; // почта
  readonly director: string; // директор
  readonly accounting: string; // бухгалтерия
  readonly inn: string; // ПИН
  readonly opforma?: string;
  readonly kod?: string;
  readonly position?: string; // должность руководителя
  readonly industry?: string; // отрасль
  readonly auditor?: string;
  readonly registrar?: string;
  readonly market_maker?: string;
  readonly profile_status?: string;
  readonly listing_category?: string;
  readonly listing_date?: string | null; // YYYY-MM-DD
}
