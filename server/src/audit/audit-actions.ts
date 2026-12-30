// Описание изменяющих запросов для журнала действий.
// entity — тип объекта, id — откуда взять его номер (из тела, параметров пути или ответа).
type IdSource = (ctx: {
  body: any;
  params: string[];
  response: any;
}) => unknown;

interface ActionRule {
  method: string;
  pattern: RegExp;
  category: string;
  action: string | ((ctx: { body: any; hasFile: boolean }) => string);
  entity?: string;
  id?: IdSource;
}

const fromBody = (...keys: string[]): IdSource => ({ body }) =>
  keys.map((key) => body?.[key]).find((v) => v != null && v !== '');
const fromParam = (index = 0): IdSource => ({ params }) => params[index];
// Число Nest отправляет строкой («6751»), объект — как есть
const fromResponse: IdSource = ({ response }) =>
  typeof response === 'number' || typeof response === 'string'
    ? response
    : response?.id;

const RULES: ActionRule[] = [
  // Безопасность
  { method: 'POST', pattern: /^\/security\/unblock$/, category: 'security', action: 'Снятие блокировки' },

  // Вход и учётная запись
  { method: 'POST', pattern: /^\/auth\/login$/, category: 'auth', action: 'Вход по логину и паролю' },
  { method: 'POST', pattern: /^\/auth\/rutoken$/, category: 'auth', action: 'Вход через Рутокен' },
  { method: 'POST', pattern: /^\/auth\/token\/challenge$/, category: 'auth', action: 'Подготовка входа по токену' },
  { method: 'POST', pattern: /^\/auth\/token\/login$/, category: 'auth', action: 'Вход через JaCarta / EnoToken' },
  { method: 'POST', pattern: /^\/auth\/cloud-eds-pin$/, category: 'auth', action: 'Запрос ПИН-кода для входа (облачная ЭЦП)' },
  { method: 'POST', pattern: /^\/auth\/cloud-eds-confirm$/, category: 'auth', action: 'Вход через облачную ЭЦП' },
  { method: 'PUT', pattern: /^\/auth\/change-password$/, category: 'auth', action: 'Смена пароля' },

  // Пользователи
  { method: 'POST', pattern: /^\/users$/, category: 'users', action: 'Создание пользователя', entity: 'user', id: fromResponse },
  { method: 'PUT', pattern: /^\/users\/profile$/, category: 'users', action: 'Изменение своего профиля', entity: 'user', id: fromResponse },
  { method: 'PUT', pattern: /^\/companies\/profile$/, category: 'companies', action: 'Изменение своего эмитента из профиля', entity: 'company', id: fromResponse },
  { method: 'PUT', pattern: /^\/users$/, category: 'users', action: 'Изменение пользователя', entity: 'user', id: fromBody('id') },
  { method: 'POST', pattern: /^\/users\/delete$/, category: 'users', action: 'Удаление пользователя', entity: 'user', id: fromBody('id') },
  { method: 'POST', pattern: /^\/users\/(\d+)\/unlock$/, category: 'users', action: 'Разблокировка пользователя', entity: 'user', id: fromParam() },
  { method: 'POST', pattern: /^\/users\/(\d+)\/reset-password$/, category: 'users', action: 'Сброс пароля пользователя', entity: 'user', id: fromParam() },

  // Компании
  { method: 'POST', pattern: /^\/companies$/, category: 'companies', action: 'Создание эмитента', entity: 'company', id: fromResponse },
  { method: 'PUT', pattern: /^\/companies$/, category: 'companies', action: 'Изменение эмитента', entity: 'company', id: fromBody('id', 'companyId') },
  { method: 'POST', pattern: /^\/companies\/delete$/, category: 'companies', action: 'Удаление эмитента', entity: 'company', id: fromBody('companyId', 'id') },
  { method: 'POST', pattern: /^\/companies\/(\d+)\/oi-kse$/, category: 'companies', action: 'Добавление связи с сайтом KSE', entity: 'company', id: fromParam() },
  { method: 'PUT', pattern: /^\/companies\/(\d+)\/oi-kse\/\d+$/, category: 'companies', action: 'Изменение связи с сайтом KSE', entity: 'company', id: fromParam() },
  { method: 'DELETE', pattern: /^\/companies\/(\d+)\/oi-kse\/\d+$/, category: 'companies', action: 'Удаление связи с сайтом KSE', entity: 'company', id: fromParam() },

  // Документы
  { method: 'POST', pattern: /^\/reports$/, category: 'reports', action: 'Создание документа', entity: 'report', id: fromResponse },
  {
    method: 'PUT',
    pattern: /^\/reports$/,
    category: 'reports',
    action: ({ hasFile }) => (hasFile ? 'Загрузка файла в документ' : 'Изменение документа'),
    entity: 'report',
    id: fromBody('reportId'),
  },
  { method: 'POST', pattern: /^\/reports\/file-report$/, category: 'reports', action: 'Загрузка Приложения 2-1 (Файл)', entity: 'report', id: fromResponse },
  { method: 'PUT', pattern: /^\/reports\/file-report\/(\d+)$/, category: 'reports', action: 'Изменение Приложения 2-1 (Файл)', entity: 'report', id: fromParam() },
  { method: 'POST', pattern: /^\/reports\/file\/remove$/, category: 'reports', action: 'Удаление файла из документа', entity: 'report', id: fromBody('reportId') },
  { method: 'PUT', pattern: /^\/reports\/reject$/, category: 'reports', action: 'Отклонение / отзыв документа', entity: 'report', id: fromBody('id') },
  { method: 'POST', pattern: /^\/reports\/send$/, category: 'reports', action: 'Отправка документа на проверку', entity: 'report', id: fromBody('id') },
  { method: 'PUT', pattern: /^\/reports\/company$/, category: 'reports', action: 'Смена эмитента документа', entity: 'report', id: fromBody('reportId') },
  { method: 'POST', pattern: /^\/reports\/remove$/, category: 'reports', action: 'Удаление документа', entity: 'report', id: fromBody('reportId') },

  // Подпись
  { method: 'POST', pattern: /^\/eds\/pin\/send$/, category: 'eds', action: 'Запрос ПИН-кода для подписи' },
  { method: 'POST', pattern: /^\/eds\/pin\/confirm$/, category: 'eds', action: 'Подпись облачной ЭЦП', entity: 'report', id: fromBody('reportId') },
  { method: 'POST', pattern: /^\/eds\/rutoken\/sign$/, category: 'eds', action: 'Подпись Рутокеном', entity: 'report', id: fromBody('reportId') },
  { method: 'POST', pattern: /^\/eds\/token\/sign$/, category: 'eds', action: 'Подпись токеном (JaCarta / EnoToken)', entity: 'report', id: fromBody('reportId') },
  { method: 'POST', pattern: /^\/eds\/logs$/, category: 'eds', action: 'Ошибка подписи в браузере', entity: 'report', id: fromBody('reportId') },

  // Telegram
  { method: 'POST', pattern: /^\/telegram\/link$/, category: 'telegram', action: 'Подключение уведомлений Telegram' },
  { method: 'DELETE', pattern: /^\/telegram\/link$/, category: 'telegram', action: 'Отключение уведомлений Telegram' },
  { method: 'POST', pattern: /^\/telegram\/test$/, category: 'telegram', action: 'Тестовое уведомление Telegram' },
];

export const AUDIT_CATEGORIES = [
  'auth',
  'users',
  'companies',
  'reports',
  'eds',
  'telegram',
  'security',
  'other',
];

export function describeRequest(
  method: string,
  path: string,
  body: any,
  hasFile: boolean,
  response: any,
) {
  for (const rule of RULES) {
    if (rule.method !== method) continue;
    const match = rule.pattern.exec(path);
    if (!match) continue;
    const rawId = rule.id?.({ body, params: match.slice(1), response });
    const entityId = Number(rawId);
    return {
      category: rule.category,
      action:
        typeof rule.action === 'function'
          ? rule.action({ body, hasFile })
          : rule.action,
      entityType: rule.entity,
      entityId:
        Number.isInteger(entityId) && entityId > 0 ? entityId : undefined,
    };
  }
  return { category: 'other', action: `${method} ${path}` };
}
