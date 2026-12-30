import {
  Table,
  Avatar,
  Button,
  Typography,
  Spin,
  Space,
  Tooltip,
  Popover,
  Modal,
  Select,
  DatePicker,
  Row,
  Col,
  Dropdown,
} from "antd";
import {
  FormOutlined,
  DeleteOutlined,
  SafetyOutlined,
  FileTextOutlined,
  CloseOutlined,
  SendOutlined,
  AuditOutlined,
  SafetyCertificateOutlined,
  CheckOutlined,
  ExclamationCircleOutlined,
  MoreOutlined,
  GlobalOutlined,
} from "@ant-design/icons";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  useGetReportsQuery,
  useGetReportStatusesQuery,
  useGetReportTypesQuery,
  useRejectReportMutation,
  useRemoveReportMutation,
  useSendReportMutation,
} from "../../store/services/report-service";
import { useGetCompaniesForOptionQuery } from "../../store/services/company-service";
import { StatusTag } from "./StatusTag";
import { formatReportPeriod } from "../../utils/formatDisplayValue";
import { FILE_REPORT_PATH, getAvailableActions } from "../../utils/fileReport";
import moment from "moment";
import { useEffect, useMemo } from "react";
import EdsCert from "../eds/EdsCert";
import { useSelector } from "react-redux";
// import { isRejected } from "@reduxjs/toolkit";
const { Title, Text } = Typography;
const { confirm } = Modal;
const { RangePicker } = DatePicker;

const pageSizeOptions = [5, 10, 15, 20, 30];
const ACCEPTED_STATUS_ID = 4;
// Группа типов «Существенные факты»
const FACTS_GROUP_ID = 2;
// Отчёты (группа 1) с публичной страницей: Приложение 2-1 и листинговый отчёт
const REPORTS_GROUP_ID = 1;
const PUBLIC_REPORT_TEMP_IDS = [1, 2];

// Публичная страница есть у принятых сущфактов, Приложения 2-1 и листинга
const hasPublicPage = (report) => {
  if (report.status.id !== ACCEPTED_STATUS_ID) return false;
  const groupId = Number(report.type.groupId);
  return (
    groupId === FACTS_GROUP_ID ||
    (groupId === REPORTS_GROUP_ID &&
      PUBLIC_REPORT_TEMP_IDS.includes(Number(report.type.tempId)))
  );
};
const FILTERS_STORAGE_KEY = "reportsListFilters";

const parseId = (value) => {
  if (value == null || value === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

const getFiltersFromSearchParams = (searchParams) => {
  const dateFrom = searchParams.get("dateFrom");
  const dateTo = searchParams.get("dateTo");
  const period =
    dateFrom && dateTo
      ? [moment(dateFrom, "YYYY-MM-DD"), moment(dateTo, "YYYY-MM-DD")]
      : null;

  return {
    companyId: parseId(searchParams.get("companyId")),
    typeId: parseId(searchParams.get("typeId")),
    statusId: parseId(searchParams.get("statusId")),
    period,
  };
};

const readStoredFilters = () => {
  try {
    const raw = sessionStorage.getItem(FILTERS_STORAGE_KEY);
    return raw ? new URLSearchParams(raw) : null;
  } catch {
    return null;
  }
};

const writeStoredFilters = (params) => {
  try {
    const value = params.toString();
    if (value) {
      sessionStorage.setItem(FILTERS_STORAGE_KEY, value);
    } else {
      sessionStorage.removeItem(FILTERS_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
};

const columns = [
  {
    // Тип документа и компания — в одной колонке, двумя строками
    title: "Документ",
    dataIndex: "type",
    key: "type",
  },
  {
    // Отчётный период — только у Приложения 2-1 и листинговых отчётов
    title: "Период",
    dataIndex: "period",
    key: "period",
    width: 140,
  },
  {
    title: "Дата отправки/принятия",
    dataIndex: "date",
    key: "date",
    width: 200,
  },

  {
    title: "Статус",
    key: "status",
    dataIndex: "status",
    width: 140,
  },
  {
    title: "ЭЦП",
    dataIndex: "eds",
    key: "eds",
    width: 72,
  },
  {
    title: "Действие",
    key: "action",
    dataIndex: "action",
    // «Квитанция» + публичная версия + «⋯» вместе с отступами ячейки — иначе появляется горизонтальный скролл
    width: 300,
    align: "right",
  },
];

const items = [
  {
    key: "send",
    label: "Отправить",
    icon: <SendOutlined />,
    description: "Отправить документ",
    color: "#57b6c0",
    status: [5],
    roles: ["USER"],
  },
  {
    key: "sign",
    label: "Подписать",
    icon: <SafetyOutlined />,
    description: "Подписать документ",
    color: "#40a9ff",
    status: [1, 3],
    roles: ["USER"],
  },
  {
    key: "upd",
    label: "Изменить",
    icon: <FormOutlined />,
    description: "Изменить документ",
    color: "#ffa940",
    status: [1, 3],
    roles: ["USER"],
  },
  {
    key: "confirm",
    label: "Принять",
    icon: <CheckOutlined />,
    description: "Принять документа",
    color: "#57b6c0",
    status: [2],
    roles: ["ADMIN", "MODERATOR"],
  },

  {
    key: "receipt",
    label: "Квитанция",
    icon: <AuditOutlined />,
    description: "Посмотреть квитанцию",
    color: "#bfbfbf",
    status: [4],
    roles: ["USER", "ADMIN", "MODERATOR"],
  },
  {
    key: "remove",
    label: "Удалить",
    icon: <DeleteOutlined />,
    description: "Удалить документ",
    color: "#ff4d4f",
    status: [1, 3, 5],
    roles: ["USER", "ADMIN"],
  },
  // Изменить после подтверждение
  {
    key: "upd",
    label: "Изменить",
    icon: <FormOutlined />,
    description: "Изменить документ",
    color: "#ffa940",
    status: [2,4],
    roles: ["ADMIN","MODERATOR"],
  },
  {
    key: "back",
    label: "Отклонить",
    icon: <CloseOutlined />,
    description: "Отменить отправку документа",
    color: "#f50",
    status: [2, 5],
    roles: ["USER", "ADMIN", "MODERATOR"],
  },
  {
    key: "back",
    label: "Отозвать принятие",
    icon: <CloseOutlined />,
    description: "Отменить документ",
    color: "#f50",
    status: [4],
    roles: ["ADMIN","MODERATOR"],
  },
  // // Удалить после подтверждение
  // {
  //   key: "remove",
  //   label: "Удалить",
  //   icon: <DeleteOutlined />,
  //   description: "Удалить документ",
  //   color: "#ff4d4f",
  //   status: [4],
  //   roles: ["ADMIN"],
  // },
];

// Кнопкой показываем первое доступное действие в этом порядке,
// остальные уходят в меню «⋯»
const PRIMARY_ACTION_ORDER = ["confirm", "send", "sign", "receipt", "upd"];
const DANGER_ACTIONS = ["remove", "back"];

const getReportActions = (report, roleTitle) => {
  const available = getAvailableActions(items, report, roleTitle);
  const primaryKey = PRIMARY_ACTION_ORDER.find((key) =>
    available.some((action) => action.key === key)
  );
  const primary = available.find((action) => action.key === primaryKey);
  const rest = available.filter((action) => action !== primary);
  return { primary, rest };
};

// scope: "processing" — всё, что ещё не принято; "accepted" — только принятые
function NewReports({ scope = "processing" }) {
  const isAccepted = scope === "accepted";
  const [searchParams, setSearchParams] = useSearchParams();
  const pageSize = parseId(searchParams.get("limit")) || 10;
  const currentPage = parseId(searchParams.get("page")) || 1;
  const filters = useMemo(
    () => getFiltersFromSearchParams(searchParams),
    [searchParams]
  );
  const { user } = useSelector((state) => state.auth);
  const isAdmin = ["ADMIN", "MODERATOR"].includes(user.roles[0].title);
  const navigate = useNavigate();
  const { data: companies = [] } = useGetCompaniesForOptionQuery();
  const { data: reportTypes = [] } = useGetReportTypesQuery();
  const { data: reportStatuses = [] } = useGetReportStatusesQuery();

  useEffect(() => {
    if ([...searchParams.keys()].length > 0) {
      writeStoredFilters(searchParams);
      return;
    }

    const stored = readStoredFilters();
    if (stored && [...stored.keys()].length > 0) {
      setSearchParams(stored, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // Фильтр статуса работает только на вкладке «На обработке»
  const processingStatusId =
    filters.statusId && filters.statusId !== ACCEPTED_STATUS_ID
      ? filters.statusId
      : undefined;

  const dateFrom = filters.period?.[0]
    ? filters.period[0].format("YYYY-MM-DD")
    : undefined;
  const dateTo = filters.period?.[1]
    ? filters.period[1].format("YYYY-MM-DD")
    : undefined;

  const {
    data: dataReports,
    isSuccess: isSuccessReports,
    isLoading: isLoadingReports,
    isFetching,
  } = useGetReportsQuery({
    page: currentPage,
    limit: pageSize,
    companyId: filters.companyId,
    typeId: filters.typeId,
    statusId: isAccepted ? ACCEPTED_STATUS_ID : processingStatusId,
    excludeStatusId:
      !isAccepted && !processingStatusId ? ACCEPTED_STATUS_ID : undefined,
    dateFrom,
    dateTo,
  });
  const statuses = useMemo(
    () =>
      Array.isArray(reportStatuses)
        ? reportStatuses
        : reportStatuses?.rows || [],
    [reportStatuses]
  );

  const [sendReport, {}] = useSendReportMutation();
  const [removeReport, {}] = useRemoveReportMutation();
  const [rejectReport, {}] = useRejectReportMutation();

  const updateSearchParams = (patch) => {
    const next = new URLSearchParams(searchParams);

    Object.entries(patch).forEach(([key, value]) => {
      if (
        value === undefined ||
        value === null ||
        value === "" ||
        (Array.isArray(value) && value.length === 0)
      ) {
        next.delete(key);
      } else {
        next.set(key, String(value));
      }
    });

    writeStoredFilters(next);
    setSearchParams(next, { replace: true });
  };

  const getReportsHandler = (page, limit) => {
    updateSearchParams({ page, limit });
  };

  const onFilterChange = (key, value) => {
    if (key === "period") {
      updateSearchParams({
        page: 1,
        dateFrom: value?.[0] ? value[0].format("YYYY-MM-DD") : undefined,
        dateTo: value?.[1] ? value[1].format("YYYY-MM-DD") : undefined,
      });
      return;
    }

    updateSearchParams({
      page: 1,
      [key]: value,
    });
  };

  const signReport = (id) => {
    navigate(`/dashboard/eds/${id}`);
  };

  const updateReport = (id, reportType, tempId) =>
    navigate(`/dashboard/reports/upd/${reportType}/${tempId}/${id}`);

  const deleteReport = (reportId) => {
    confirm({
      width: 500,
      title: "Вы уверены, что хотите удалить документ?",
      icon: <ExclamationCircleOutlined />,
      okText: "Удалить",
      okButtonProps: {
        type: "primary",
        danger: true,
      },
      cancelText: "Отмена",
      onOk() {
        removeReport({ reportId });
      },
    });
  };

  const backReport = (reportId, statusId, isFile) => {
    const isConfirmed = statusId === 4;
    confirm({
      width: 500,
      title: isConfirmed
        ? "Отозвать принятие документа?"
        : "Отклонить документ?",
      icon: <ExclamationCircleOutlined />,
      content: isConfirmed
        ? isFile
          ? "Документ будет снят с публикации и вернётся на обработку."
          : "Документ уже принят. После отзыва он вернётся эмитенту."
        : "Документ вернётся на доработку.",
      okText: isConfirmed ? "Отозвать" : "Отклонить",
      okButtonProps: { type: "primary", danger: true },
      cancelText: "Отмена",
      onOk() {
        rejectReport({ id: reportId });
      },
    });
  };

  const onAction = (
    key,
    id,
    reportType,
    tempId,
    receiptId,
    statusId,
    isFile
  ) => {
    if (key === "upd") {
      if (isFile) navigate(`${FILE_REPORT_PATH}/${id}`);
      else updateReport(id, reportType, tempId);
    }
    if (key === "sign") {
      signReport(id);
    }
    if (key === "send") {
      sendReport({ id });
    }
    if (key === "confirm") {
      signReport(id);
    }
    if (key === "remove") {
      deleteReport(id);
    }
    if (key === "receipt") {
      navigate(`/dashboard/receipt/${receiptId}`);
    }
    if (key === "back") {
      backReport(id, statusId, isFile);
    }
  };
  // Одна строка таблицы — используется и в общем списке, и в очереди на проверку
  const toTableRow = (report) => ({
      key: report.id,
      // Первая колонка: иконка + тип документа ссылкой на просмотр
      type: (
        <Avatar.Group>
          <Avatar
            className="shape-avatar"
            shape="square"
            size={40}
            style={{
              backgroundColor: "#57b6c0",
            }}
            icon={<FileTextOutlined />}
          />
          <div className="avatar-info">
            {/* Текст обрезается по ширине колонки (CSS), полное название — в подсказке */}
            <Tooltip
              placement="topLeft"
              title={`${report.company.name} — ${report.type.title}`}
            >
              <div className="avatar-info-text">
                {/* Компания — ссылка на отчёт */}
                <Title level={5} type="link">
                  <Link
                    to={`/dashboard/reports/view/${report.type.id}/${report.type.tempId}/${report.id}`}
                  >
                    {report.company.name}
                  </Link>
                </Title>
                <div className="report-type-line">{report.type.title}</div>
              </div>
            </Tooltip>
          </div>
        </Avatar.Group>
      ),
      period: (
        <span className="report-period-cell">
          {formatReportPeriod(report) || "—"}
        </span>
      ),
      date: (
        <>
          <div className="author-info">
            <p>
              {report.status.id == 1 || report.status.id == 5 ? (
                moment(report.updatedAt).fromNow()
              ) : (
                <>
                  {report?.send_date != null && (
                    <Tooltip title="Дата отправки">
                      <Text>{report.send_date && report.send_date}</Text>
                    </Tooltip>
                  )}
                  {report?.confirm_date != null && (
                    <Tooltip title="Дата принятия">
                      <Text>
                          {" | "}{report.confirm_date && report.confirm_date}
                      </Text>
                    </Tooltip>
                  )}
                </>
              )}
            </p>
          </div>
        </>
      ),
      status: (
        <>
          <StatusTag type={report.status.type} title={report.status.title} />
        </>
      ),
      eds:
        report.eds.length > 0 ? (
          <Popover
            content={
              <EdsCert
                data={report.eds[0]?.cert}
                type={report.eds[0]?.typeId}
              />
            }
          >
            <Avatar
              size={30}
              style={{
                backgroundColor: "#40a9ff",
                cursor: "pointer",
              }}
              icon={<SafetyCertificateOutlined />}
            />
          </Popover>
        ) : (
          <Avatar size={30} icon={<SafetyCertificateOutlined />} />
        ),
      action: (() => {
        const { primary, rest } = getReportActions(
          report,
          user.roles[0].title
        );
        const run = (key) =>
          onAction(
            key,
            report.id,
            report.type.id,
            report.type.tempId,
            report?.receipt?.id,
            report.status.id,
            report.is_file
          );
        const isBrand = primary && ["confirm", "send"].includes(primary.key);
        return (
          <Space size={8}>
            {primary && (
              <Button
                type={isBrand ? "primary" : "default"}
                icon={primary.icon}
                style={
                  isBrand
                    ? { background: "#57b6c0", borderColor: "#57b6c0" }
                    : undefined
                }
                onClick={() => run(primary.key)}
              >
                {primary.label}
              </Button>
            )}
            {/* Принятый сущфакт, Приложение 2-1 или листинг: публичная страница */}
            {hasPublicPage(report) && (
                <Tooltip title="Публичная версия">
                  {/* Обычная кнопка, не ссылка: <a> ломает размеры
                      и центровку иконки. report-more-btn — квадратная
                      кнопка-иконка без отступа у svg, как «⋯» */}
                  <Button
                    className="report-more-btn"
                    icon={<GlobalOutlined />}
                    aria-label="Публичная версия"
                    onClick={() =>
                      window.open(
                        `/report/${report.type.id}/${report.type.tempId}/${report.id}`,
                        "_blank",
                        "noopener,noreferrer"
                      )
                    }
                  />
                </Tooltip>
              )}
            {rest.length > 0 && (
              <Dropdown
                trigger={["click"]}
                placement="bottomRight"
                menu={{
                  items: rest.map((action, i) => ({
                    key: `${action.key}:${i}`,
                    label: action.label,
                    icon: action.icon,
                    danger: DANGER_ACTIONS.includes(action.key),
                  })),
                  onClick: ({ key }) => run(key.split(":")[0]),
                }}
              >
                <Button
                  className="report-more-btn"
                  icon={<MoreOutlined />}
                  aria-label="Другие действия"
                />
              </Dropdown>
            )}
          </Space>
        );
      })(),
    });
  const reports = isSuccessReports && dataReports?.rows.map(toTableRow);

  // Статусы для фильтра на вкладке «На обработке». Модератору приходят только
  // отправленные — фильтр из одного пункта не нужен, поэтому прячем его.
  const statusOptions = isAccepted
    ? []
    : statuses.filter(
        (status) =>
          status.id !== ACCEPTED_STATUS_ID && (!isAdmin || status.id === 2)
      );
  const showStatusFilter = statusOptions.length > 1;
  const filterCount = 2 + (isAdmin ? 1 : 0) + (showStatusFilter ? 1 : 0);
  const filterSpan = 24 / filterCount;

  const emptyText = isAccepted
    ? "Принятых документов нет"
    : isAdmin
    ? "Новых документов на проверку нет"
    : "Документов на обработке нет";

  return (
    <>
      <Row gutter={[16, 16]} className="reports-filters">
        {isAdmin && (
          <Col xs={24} sm={12} lg={filterSpan}>
            <Text className="reports-filter-label">Эмитент</Text>
            <Select
              style={{ width: "100%" }}
              showSearch
              placeholder="Эмитент"
              className={filters.companyId ? "filter-active" : undefined}
  value={filters.companyId ?? null}
              optionFilterProp="label"
              options={[
                { value: null, label: "Все" },
                ...companies.map((company) => ({
                  value: company.value ?? company.id,
                  label: company.label ?? company.name,
                })),
              ]}
              onChange={(value) =>
                onFilterChange("companyId", value || undefined)
              }
            />
          </Col>
        )}
        <Col xs={24} sm={12} lg={filterSpan}>
          <Text className="reports-filter-label">Тип документа</Text>
          <Select
            style={{ width: "100%" }}
            showSearch
            placeholder="Тип отчета"
            className={filters.typeId ? "filter-active" : undefined}
            value={filters.typeId ?? null}
            optionFilterProp="label"
            options={[
              { value: null, label: "Все" },
              ...reportTypes.flatMap((group) =>
                (group.types || []).map((type) => ({
                  value: type.id,
                  label: type.title,
                }))
              ),
            ]}
            onChange={(value) => onFilterChange("typeId", value || undefined)}
          />
        </Col>
        <Col xs={24} sm={12} lg={filterSpan}>
          <Text className="reports-filter-label">Период</Text>
          <RangePicker
            style={{ width: "100%" }}
            value={filters.period}
            format="DD-MM-YYYY"
            placeholder={["С", "По"]}
            onChange={(value) => onFilterChange("period", value)}
          />
        </Col>
        {showStatusFilter && (
          <Col xs={24} sm={12} lg={filterSpan}>
            <Text className="reports-filter-label">Статус</Text>
            <Select
              style={{ width: "100%" }}
              showSearch
              placeholder="Статус"
              className={processingStatusId ? "filter-active" : undefined}
              value={processingStatusId ?? null}
              optionFilterProp="label"
              options={[
                { value: null, label: "Все" },
                ...statusOptions.map((status) => ({
                  value: status.id,
                  label: status.title,
                })),
              ]}
              onChange={(value) =>
                onFilterChange("statusId", value || undefined)
              }
            />
          </Col>
        )}
      </Row>
      {isLoadingReports || isFetching ? (
        <div
          style={{ padding: "16px 25px" }}
          className="d-flex justify-content-center"
        >
          <Spin />
        </div>
      ) : (
        <Table
          columns={columns}
          dataSource={reports}
          className="ant-border-space reports-table"
          tableLayout="fixed"
          locale={{
            emptyText,
          }}
          pagination={{
            pageSize,
            total: dataReports?.count,
            pageSizeOptions,
            current: currentPage,
            locale: {
              items_per_page: "/ стр.",
            },
            position: "bottomRight",
            onChange: (page, pageSize) => getReportsHandler(page, pageSize),
          }}
        />
      )}
    </>
  );
}

export default NewReports;
