// Приводит введённые вручную суммы к единому виду только для отображения:
// "1125000,00" и "1 116000 ,00" -> "1 125 000,00" / "1 116 000,00".
// Целые числа без дробной части (годы, номера, ИНН, ОКПО) не трогаем,
// чтобы не превратить "2024" в "2 024".
const MONEY_RE = /^-?\d[\d\s ]*\s*[.,]\s*\d{1,4}$/;

export const formatDisplayValue = (value) => {
  if (value === null || value === undefined) return "";
  const raw = String(value).trim();
  if (!MONEY_RE.test(raw)) return raw;

  const compact = raw.replace(/[\s ]/g, "");
  const [intPart, fracPart] = compact.split(/[.,]/);
  const negative = intPart.startsWith("-");
  const digits = negative ? intPart.slice(1) : intPart;
  // Ведущий ноль у многозначного числа — скорее код, чем сумма
  if (digits.length > 1 && digits.startsWith("0")) return raw;

  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${negative ? "-" : ""}${grouped},${fracPart}`;
};

export const isNumericDisplay = (value) =>
  /^-?[\d \s]+(,\d+)?$/.test(String(value ?? "").trim());


// "2026-08-27T04:52:53.905Z" -> "27.08.2026" (по местному времени)
export const formatDisplayDate = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};


// Подпись ссылки на вложенный файл: имена файлов на сервере — длинные UUID,
// поэтому показываем только тип: "a1b2….PDF" -> "Файл PDF"
export const formatFileLabel = (name) => {
  const ext = String(name || "").split(".").pop();
  return ext && ext !== name ? `Файл ${ext.toUpperCase()}` : "Файл";
};


// Период отчёта для списка: только Приложение 2-1 (tempId 1) и листинговый
// отчёт (tempId 2) группы 1. period 5 — годовой, 1–4 — квартал.
export const formatReportPeriod = (report) => {
  const type = report?.type;
  if (type?.groupId != 1 || ![1, 2].includes(Number(type?.tempId))) return "";
  const { period, year } = report;
  if (!period && !year) return "";
  if (!period) return `${year} год`;
  const name = period == 5 ? "Годовой" : `${period} квартал`;
  return year ? `${name} ${year}` : name;
};
