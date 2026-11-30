// Значения по умолчанию из шаблона (например «Сальдо на» в Приложении 2-1):
// редактируемые input с заданным value. Сами по себе не считаются заполненными данными.
// Та же логика на клиенте: client/src/utils/reportContent.js
export function collectTemplateDefaults(
  node: any,
  defaults: Record<string, string> = {},
): Record<string, string> {
  if (Array.isArray(node)) {
    node.forEach((item) => collectTemplateDefaults(item, defaults));
  } else if (node && typeof node === 'object') {
    if (node.element === 'input' && !node.disabled && node.field && node.value) {
      defaults[node.field] = node.value;
    }
    Object.values(node).forEach((value) => {
      if (value && typeof value === 'object') {
        collectTemplateDefaults(value, defaults);
      }
    });
  }
  return defaults;
}

function isFilledValue(value: any): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.trim() !== '';
  if (Array.isArray(value)) return value.some(isFilledValue);
  if (typeof value === 'object') return Object.values(value).some(isFilledValue);
  return true;
}

// Есть ли в данных хоть одно значение, введённое пользователем
export function hasFilledValues(
  data: any,
  defaults: Record<string, string> = {},
): boolean {
  if (!data || typeof data !== 'object') return false;
  return Object.entries(data).some(
    ([key, value]) =>
      isFilledValue(value) &&
      !(
        typeof value === 'string' &&
        value.trim() === String(defaults[key] ?? '').trim()
      ),
  );
}
