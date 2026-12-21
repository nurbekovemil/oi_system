// Общие для админки и публичного API признаки эмитента.
// Модуль без зависимостей от сервисов, чтобы не было циклических импортов.

// Принятый отчёт
export const ACCEPTED_STATUS_ID = 4;

// «Отчет листинговых компаний»
export const LISTING_REPORT_TYPE_ID = 2;

export const PROFILE_STATUSES = ['active', 'inactive', 'suspended', 'liquidated'];
// «Убрать из листинга»: эмитент не считается в листинге, даже с листинговыми отчётами
export const EXCLUDED_FROM_LISTING = 'excluded';
export const LISTING_CATEGORIES = ['A', 'B', 'C', 'temp_delisting', 'delisted', EXCLUDED_FROM_LISTING];

// Листинг и ЦРИ не хранятся, а следуют из принятых отчётов эмитента:
// листинговый отчёт — листинг, любые другие (2-1, существенные факты) — ЦРИ.
// Эмитент с любой категорией листинга тоже в листинге, даже без отчётов,
// кроме категории «Убрать из листинга».
// Выражения ссылаются на модель под именем "Company".
const acceptedReportsOf = (typeCondition: string) =>
  `EXISTS(SELECT 1 FROM reports WHERE reports."companyId" = "Company"."id" AND reports."statusId" = ${ACCEPTED_STATUS_ID} AND reports."typeId" ${typeCondition})`;

export const IS_LISTED_SQL = `(COALESCE("Company"."listing_category", '') <> '${EXCLUDED_FROM_LISTING}' AND (${acceptedReportsOf(`= ${LISTING_REPORT_TYPE_ID}`)} OR COALESCE("Company"."listing_category", '') <> ''))`;
export const IS_CRI_SQL = acceptedReportsOf(`<> ${LISTING_REPORT_TYPE_ID}`);

// Порядок категорий для сортировки: A, B, C, временный делистинг, делистинг,
// убран из листинга; без категории — в конце
export const LISTING_CATEGORY_RANK_SQL = `CASE "Company"."listing_category" ${LISTING_CATEGORIES.map(
  (value, index) => `WHEN '${value}' THEN ${index + 1}`,
).join(' ')} END`;
