import { Avatar, Space, Tag, Tooltip } from "antd";

// Справочники компании: статус профиля, категории листинга, отрасли.
// Значения совпадают с проверкой на сервере (companies.service.ts).

export const PROFILE_STATUSES = [
  { value: "active", label: "Активный", color: "green" },
  { value: "inactive", label: "Неактивный", color: "default" },
  { value: "suspended", label: "Приостановлен", color: "orange" },
  { value: "liquidated", label: "Ликвидирован", color: "red" },
];

export const LISTING_CATEGORIES = [
  { value: "A", label: "Категория A", short: "A", color: "green" },
  { value: "B", label: "Категория B", short: "B", color: "blue" },
  { value: "C", label: "Категория C", short: "C", color: "geekblue" },
  { value: "temp_delisting", label: "Временный делистинг", short: "Врем. делистинг", color: "orange" },
  { value: "delisted", label: "Делистинг", short: "Делистинг", color: "red" },
  // Эмитент с этой категорией не считается в листинге, даже с листинговыми отчётами
  { value: "excluded", label: "Убрать из листинга", short: "Убран из листинга", color: "default" },
];

export const INDUSTRIES = [
  "Банковская деятельность",
  "Микрофинансирование",
  "Страхование",
  "Финансовые услуги",
  "Энергетика",
  "Горнодобывающая промышленность",
  "Промышленность",
  "Строительство",
  "Сельское хозяйство",
  "Торговля",
  "Транспорт и логистика",
  "Телекоммуникации",
  "Недвижимость",
  "Туризм и гостиничный бизнес",
].map((value) => ({ value }));

const find = (list, value) => list.find((item) => item.value === value);

export const profileStatusLabel = (value) => find(PROFILE_STATUSES, value)?.label;
export const listingCategoryLabel = (value) => find(LISTING_CATEGORIES, value)?.label;

export const ProfileStatusTag = ({ value }) => {
  const status = find(PROFILE_STATUSES, value);
  return status ? (
    <Tag color={status.color} style={{ marginRight: 0 }}>
      {status.label}
    </Tag>
  ) : null;
};

// ЦРИ и листинг сервер вычисляет по принятым отчётам компании
export const CompanyDisclosureTags = ({ company, empty = null }) => {
  if (!company?.is_cri && !company?.is_listed) return empty;
  return (
    <Space size={6} wrap>
      {company.is_cri && (
        <Tooltip title="Сдаёт отчёты раскрытия информации">
          <Tag color="cyan" style={{ marginRight: 0 }}>ЦРИ</Tag>
        </Tooltip>
      )}
      {company.is_listed && (
        <Tooltip title="Сдаёт листинговые отчёты">
          <Tag color="gold" style={{ marginRight: 0 }}>Листинг</Tag>
        </Tooltip>
      )}
    </Space>
  );
};

export const ListingCategoryTag =({ value, short }) => {
  const category = find(LISTING_CATEGORIES, value);
  return category ? (
    <Tag color={category.color} style={{ marginRight: 0 }}>
      {short ? category.short : category.label}
    </Tag>
  ) : null;
};

// Аватар компании: инициалы на цветной плашке (цвет стабилен для названия)
const AVATAR_COLORS = [
  ["#e8f6f7", "#2f8f9a"],
  ["#eeedfe", "#3c3489"],
  ["#faece7", "#712b13"],
  ["#eaf3de", "#27500a"],
  ["#fbeaf0", "#72243e"],
  ["#e6f1fb", "#0c447c"],
  ["#faeeda", "#633806"],
];
const LEGAL_FORMS =
  /^(оао|зао|осоо|ооо|ао|пао|мфк|мкк|мфо|ип|кб|оао\s*мфк|зао\s*мфк)$/i;

// Инициалы компании без организационно-правовой формы и кавычек
const companyInitials = (name) => {
  const words = String(name || "")
    .replace(/["«»“”„']/g, " ")
    .split(/\s+/)
    .filter((w) => w && !LEGAL_FORMS.test(w) && /[A-Za-zА-Яа-яЁё0-9]/.test(w));
  const letters = words.slice(0, 2).map((w) => w[0]).join("");
  return (letters || "?").toUpperCase();
};

export const CompanyAvatar = ({ company, size = 36 }) => {
  const hash = [...String(company.name || company.id)].reduce(
    (acc, ch) => acc + ch.charCodeAt(0),
    0
  );
  const [bg, fg] = AVATAR_COLORS[hash % AVATAR_COLORS.length];
  return (
    <Avatar
      shape="square"
      size={size}
      style={{ background: bg, color: fg, fontWeight: 500, borderRadius: size > 40 ? 14 : 10, flex: "none", fontSize: size > 40 ? 20 : undefined }}
    >
      {companyInitials(company.name)}
    </Avatar>
  );
};
