// Правила ограничения частоты запросов.
// Каждое подходящее правило считается отдельно; запрос отклоняется, если превышено любое.
// key: по какому признаку считаем — ip, пользователь (или ip для анонимов) либо поле тела запроса.
export interface RateLimitRule {
  name: string;
  methods?: string[];
  pattern: RegExp;
  limit: number;
  windowSec: number;
  key: 'ip' | 'user' | { body: string };
  // Только для запросов с таким Content-Type (например, загрузка файлов)
  contentType?: RegExp;
  message?: string;
}

const MUTATIONS = ['POST', 'PUT', 'PATCH', 'DELETE'];
const LOGIN_PATHS =
  /^\/auth\/(login|rutoken|token\/login|token\/challenge|cloud-eds-confirm)$/;

export const RATE_LIMIT_RULES: RateLimitRule[] = [
  // Общий предел на любой запрос с одного IP
  { name: 'global', pattern: /.*/, limit: 600, windowSec: 60, key: 'ip' },

  // Подбор пароля / ПИН-кода с одного IP (блокировка учётки защищает конкретного пользователя,
  // а этот предел — от перебора многих логинов)
  {
    name: 'login',
    methods: ['POST'],
    pattern: LOGIN_PATHS,
    limit: 10,
    windowSec: 60,
    key: 'ip',
    message: 'Слишком много попыток входа',
  },
  { name: 'login-hour', methods: ['POST'], pattern: LOGIN_PATHS, limit: 60, windowSec: 3600, key: 'ip', message: 'Слишком много попыток входа' },
  { name: 'refresh', methods: ['GET'], pattern: /^\/auth\/refresh$/, limit: 30, windowSec: 60, key: 'ip' },

  // ПИН-код уходит на почту человеку: не даём засыпать его письмами
  { name: 'cloud-pin-ip', methods: ['POST'], pattern: /^\/auth\/cloud-eds-pin$/, limit: 5, windowSec: 600, key: 'ip', message: 'Слишком много запросов ПИН-кода' },
  { name: 'cloud-pin-inn', methods: ['POST'], pattern: /^\/auth\/cloud-eds-pin$/, limit: 5, windowSec: 3600, key: { body: 'user_inn' }, message: 'Слишком много запросов ПИН-кода для этого ИНН' },
  { name: 'sign-pin', methods: ['POST'], pattern: /^\/eds\/pin\/send$/, limit: 5, windowSec: 600, key: 'user', message: 'Слишком много запросов ПИН-кода' },

  { name: 'change-password', methods: ['PUT'], pattern: /^\/auth\/change-password$/, limit: 10, windowSec: 900, key: 'user' },
  { name: 'reset-password', methods: ['POST'], pattern: /^\/users\/\d+\/reset-password$/, limit: 20, windowSec: 3600, key: 'user' },
  { name: 'sign-errors', methods: ['POST'], pattern: /^\/eds\/logs$/, limit: 30, windowSec: 60, key: 'user' },

  // Любые изменения данных одним пользователем (автосохранение формы укладывается с запасом)
  { name: 'mutations', methods: MUTATIONS, pattern: /.*/, limit: 180, windowSec: 60, key: 'user' },
  // Загрузка файлов
  { name: 'uploads', methods: ['PUT'], pattern: /^\/reports$/, contentType: /multipart\/form-data/i, limit: 60, windowSec: 600, key: 'user' },

  // Публичное API и поиск — тяжёлые запросы к БД
  { name: 'public', pattern: /^\/(public|oi-kse)\//, limit: 120, windowSec: 60, key: 'ip' },
  { name: 'search', methods: ['GET'], pattern: /^\/search/, limit: 60, windowSec: 60, key: 'user' },
];
