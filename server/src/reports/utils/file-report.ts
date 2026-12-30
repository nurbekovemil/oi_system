import { HttpException, HttpStatus } from '@nestjs/common';
import { literal } from 'sequelize';
import { extensionOf } from 'src/files/files.service';

// «Приложение 2-1 (Файл)»: сотрудник биржи загружает готовый PDF/Word вместо
// заполнения таблиц. Отдельного типа в БД нет: это обычное «Приложение 2-1»
// (тип 1), поэтому и публикуется оно под этим названием. Отличие — в content:
// { period, year, publication_date, report_file: [файл] }.
export const FILE_REPORT_TYPE_ID = 1;
export const FILE_REPORT_LABEL = 'Приложение 2-1';
const FILE_REPORT_EXTENSIONS = ['pdf', 'doc', 'docx'];
const MIN_YEAR = 2000;

// Эти поля меняются только через загрузку файла сотрудником биржи,
// через обычное сохранение документа их задать нельзя
export const FILE_REPORT_FIELDS = ['report_file', 'publication_date'];

// Модель должна быть под именем "Report"
export const IS_FILE_REPORT_SQL = `COALESCE(json_typeof("Report"."content"->'report_file') = 'array', false)`;
export const isFileReportLiteral = () => literal(IS_FILE_REPORT_SQL);

export const isFileReport = (report: { content?: any } | null | undefined) =>
  Array.isArray(report?.content?.report_file);

// Ссылка на сам файл — для публичных API; у обычных отчётов null
export const fileReportUrl = (report: { content?: any }): string | null =>
  isFileReport(report) ? report.content.report_file[0]?.url ?? null : null;
export const fileReportUrlLiteral = () =>
  literal(`"Report"."content"->'report_file'->0->>'url'`);

const badRequest = (message: string) =>
  new HttpException(message, HttpStatus.BAD_REQUEST);

// Сегодняшняя дата в Бишкеке, YYYY-MM-DD
const today = () =>
  new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString().slice(0, 10);

const parsePublicationDate = (value: unknown) => {
  const text = String(value ?? '');
  const date = new Date(`${text}T00:00:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(text) ||
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== text // 2026-02-31
  ) {
    throw badRequest('Укажите дату публикации');
  }
  if (text > today()) {
    throw badRequest('Дата публикации не может быть в будущем');
  }
  return text;
};

export const parseFileReportFields = (body: any) => {
  const companyId = Number(body?.companyId);
  if (!Number.isInteger(companyId) || companyId <= 0) {
    throw badRequest('Выберите эмитента');
  }
  // 1–4 — квартал, 5 — годовой отчёт, как в шаблоне Приложения 2-1
  const period = Number(body?.period);
  if (!Number.isInteger(period) || period < 1 || period > 5) {
    throw badRequest('Выберите квартал');
  }
  const year = Number(body?.year);
  if (
    !Number.isInteger(year) ||
    year < MIN_YEAR ||
    year > Number(today().slice(0, 4))
  ) {
    throw badRequest('Выберите год');
  }
  return {
    companyId,
    fields: {
      period,
      year,
      publication_date: parsePublicationDate(body?.publicationDate),
    },
  };
};

export const assertFileReportExtension = (file) => {
  if (!FILE_REPORT_EXTENSIONS.includes(extensionOf(file?.originalname))) {
    throw new HttpException(
      'Загрузите файл PDF или Word (pdf, doc, docx)',
      HttpStatus.UNSUPPORTED_MEDIA_TYPE,
    );
  }
};

// Полдень по Бишкеку: день не «съезжает» при переводе в UTC
export const publicationDateOf = (report: { content?: any }) => {
  const value = report?.content?.publication_date;
  return isFileReport(report) && value
    ? new Date(`${value}T12:00:00+06:00`)
    : null;
};
