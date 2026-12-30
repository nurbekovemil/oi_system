// «Приложение 2-1 (Файл)»: готовый PDF/Word, загруженный админом или модератором.
// Та же логика на сервере: server/src/reports/utils/file-report.ts
export const FILE_REPORT_TITLE = "Приложение 2-1 (Файл)";
export const FILE_REPORT_PATH = "/dashboard/reports/file";
export const FILE_REPORT_EXTENSIONS = ["pdf", "doc", "docx"];

const SENT_STATUS_ID = 2;

export const isFileReport = (content) => Array.isArray(content?.report_file);

export const isStaffUser = (user) =>
  Boolean(
    user?.roles?.some((role) => ["ADMIN", "MODERATOR"].includes(role.title))
  );

// Действия в списке документов. Эмитент файловый отчёт только смотрит;
// до публикации его не отклоняют (возвращать некому), а меняют или удаляют.
export const getAvailableActions = (actions, report, roleTitle) => {
  const statusId = report.status.id;
  if (!report.is_file) {
    return actions.filter(
      (action) =>
        action.status.includes(statusId) && action.roles.includes(roleTitle)
    );
  }
  if (roleTitle === "USER") {
    return actions.filter(
      (action) => action.key === "receipt" && action.status.includes(statusId)
    );
  }
  return actions.filter((action) => {
    if (!action.roles.includes(roleTitle)) return false;
    if (statusId === SENT_STATUS_ID) {
      if (action.key === "back") return false;
      if (action.key === "remove") return true;
    }
    return action.status.includes(statusId);
  });
};
