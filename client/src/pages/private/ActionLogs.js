import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  Card,
  Col,
  DatePicker,
  Descriptions,
  Input,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import { SearchOutlined } from "@ant-design/icons";
import moment from "moment";
import {
  useGetAuditLogsQuery,
  useGetAuditSummaryQuery,
} from "../../store/services/audit-service";
import SignLogs from "./SignLogs";
import SecurityBlocks from "./SecurityBlocks";

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;

const CATEGORY_LABELS = {
  auth: "Вход и пароль",
  users: "Пользователи",
  companies: "Компании",
  reports: "Документы",
  eds: "Подпись ЭЦП",
  telegram: "Telegram",
  security: "Безопасность",
  other: "Прочее",
};

const CATEGORY_COLORS = {
  auth: "geekblue",
  users: "purple",
  companies: "cyan",
  reports: "blue",
  eds: "gold",
  telegram: "green",
  security: "red",
  other: "default",
};

const METHOD_COLORS = {
  POST: "green",
  PUT: "orange",
  PATCH: "orange",
  DELETE: "red",
};

const categoryOptions = [
  { value: "", label: "Все разделы" },
  ...Object.entries(CATEGORY_LABELS).map(([value, label]) => ({
    value,
    label,
  })),
];

const resultOptions = [
  { value: "", label: "Любой результат" },
  { value: "success", label: "Успешно" },
  { value: "error", label: "Ошибка / отказ" },
];

const statusText = (code) => {
  if (code < 400) return "Успешно";
  if (code === 401) return "Не авторизован";
  if (code === 403) return "Нет доступа";
  if (code === 404) return "Не найдено";
  if (code === 413) return "Слишком большой файл";
  if (code === 415) return "Недопустимый файл";
  if (code === 429) return "Заблокирован";
  if (code >= 500) return "Ошибка сервера";
  return "Отказ";
};

// Ссылка на объект действия
const EntityLink = ({ log }) => {
  if (!log.entityId) return <Text type="secondary">—</Text>;
  if (log.entityType === "user") {
    return (
      <Link to={`/dashboard/users/view/${log.entityId}`}>
        Пользователь #{log.entityId}
      </Link>
    );
  }
  if (log.entityType === "company") {
    return (
      <Link to={`/dashboard/companies/view/${log.entityId}`}>
        Компания #{log.entityId}
      </Link>
    );
  }
  if (log.entityType === "report") return <>Документ #{log.entityId}</>;
  return <>#{log.entityId}</>;
};

const Details = ({ log }) => (
  <Space direction="vertical" style={{ width: "100%" }}>
    <Descriptions size="small" bordered column={2}>
      <Descriptions.Item label="Запрос">
        <Text code>
          {log.method} {log.path}
        </Text>
      </Descriptions.Item>
      <Descriptions.Item label="Код ответа">
        {log.statusCode} · {log.durationMs ?? "—"} мс
      </Descriptions.Item>
      <Descriptions.Item label="Пользователь">
        {log.userId ? (
          <Link to={`/dashboard/users/view/${log.userId}`}>
            {log.login || `#${log.userId}`}
          </Link>
        ) : (
          log.login || "—"
        )}
        {log.userName && ` (${log.userName})`}
      </Descriptions.Item>
      <Descriptions.Item label="Роль">{log.roles || "—"}</Descriptions.Item>
      <Descriptions.Item label="Компания">
        {log.companyName || "—"}
      </Descriptions.Item>
      <Descriptions.Item label="IP">{log.ip || "—"}</Descriptions.Item>
      {log.error && (
        <Descriptions.Item label="Ошибка" span={2}>
          <Text type="danger">{log.error}</Text>
        </Descriptions.Item>
      )}
      <Descriptions.Item label="Браузер" span={2}>
        <Text style={{ fontSize: 12 }}>{log.userAgent || "—"}</Text>
      </Descriptions.Item>
    </Descriptions>
    <div>
      <Text strong>Переданные данные</Text>
      <Text type="secondary" style={{ fontSize: 12, marginLeft: 8 }}>
        пароли, ПИН-коды, подписи и токены не сохраняются
      </Text>
      {log.body ? (
        <pre
          style={{
            maxHeight: 260,
            overflow: "auto",
            margin: "6px 0 0",
            fontSize: 12,
            background: "#fafafa",
            padding: 8,
            whiteSpace: "pre-wrap",
            wordBreak: "break-all",
          }}
        >
          {JSON.stringify(log.body, null, 2)}
        </pre>
      ) : (
        <div>
          <Text type="secondary">нет данных</Text>
        </div>
      )}
    </div>
  </Space>
);

const columns = [
  {
    title: "Дата",
    dataIndex: "createdAt",
    key: "createdAt",
    width: 105,
    render: (value) => (
      <>
        <div>{moment(value).format("DD.MM.YYYY")}</div>
        <Text type="secondary" style={{ fontSize: 12 }}>
          {moment(value).format("HH:mm:ss")}
        </Text>
      </>
    ),
  },
  {
    title: "Пользователь",
    key: "user",
    width: "20%",
    render: (_, log) => (
      <>
        <div>{log.login || <Text type="secondary">аноним</Text>}</div>
        <Text type="secondary" style={{ fontSize: 12 }}>
          {log.companyName}
        </Text>
      </>
    ),
  },
  {
    title: "Действие",
    key: "action",
    render: (_, log) => (
      <>
        <div>{log.action}</div>
        <Space size={4} style={{ marginTop: 2 }}>
          <Tag color={CATEGORY_COLORS[log.category]}>
            {CATEGORY_LABELS[log.category] || log.category}
          </Tag>
          <Tag color={METHOD_COLORS[log.method]}>{log.method}</Tag>
        </Space>
      </>
    ),
  },
  {
    title: "Объект",
    key: "entity",
    width: 150,
    render: (_, log) => <EntityLink log={log} />,
  },
  {
    title: "Результат",
    key: "result",
    width: "22%",
    render: (_, log) => (
      <>
        <Tag color={log.success ? "success" : "error"}>
          {statusText(log.statusCode)}
        </Tag>
        {log.error && (
          <Tooltip title={log.error}>
            <div
              style={{
                fontSize: 12,
                color: "#8c8c8c",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {log.error}
            </div>
          </Tooltip>
        )}
      </>
    ),
  },
  {
    title: "IP",
    dataIndex: "ip",
    key: "ip",
    width: 130,
    render: (ip) => <Text style={{ fontSize: 12 }}>{ip || "—"}</Text>,
  },
];

const SummaryCard = ({ title, value, danger, onClick }) => (
  <Card
    bordered={false}
    className="criclebox"
    hoverable={Boolean(onClick)}
    onClick={onClick}
    bodyStyle={{ padding: 16 }}
  >
    <Statistic
      title={title}
      value={value ?? "—"}
      valueStyle={danger && value ? { color: "#cf1322" } : undefined}
    />
  </Card>
);

const AuditTable = () => {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [result, setResult] = useState("");
  const [range, setRange] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const { data: summary } = useGetAuditSummaryQuery(7);
  const { data, isFetching } = useGetAuditLogsQuery({
    page,
    limit,
    search: search || undefined,
    category: category || undefined,
    result: result || undefined,
    dateFrom: range?.[0]?.clone().startOf("day").toISOString(),
    dateTo: range?.[1]?.clone().endOf("day").toISOString(),
  });

  const applyFilter = (nextCategory, nextResult) => {
    setCategory(nextCategory);
    setResult(nextResult);
    setPage(1);
  };

  return (
    <>
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={12} md={6}>
          <SummaryCard
            title="Действий за 7 дней"
            value={summary?.total}
            onClick={() => applyFilter("", "")}
          />
        </Col>
        <Col xs={12} md={6}>
          <SummaryCard title="Активных пользователей" value={summary?.users} />
        </Col>
        <Col xs={12} md={6}>
          <SummaryCard
            title="Ошибок и отказов"
            value={summary?.errors}
            danger
            onClick={() => applyFilter("", "error")}
          />
        </Col>
        <Col xs={12} md={6}>
          <SummaryCard
            title="Неудачных входов"
            value={summary?.failedLogins}
            danger
            onClick={() => applyFilter("auth", "error")}
          />
        </Col>
      </Row>
      <Card
        bordered={false}
        className="criclebox tablespace mb-24"
        title={<Title level={4}>Действия пользователей</Title>}
      >
        <Space wrap style={{ padding: "16px 24px 8px" }}>
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Логин, ФИО, компания, действие, IP"
            style={{ width: 300 }}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          <Select
            style={{ width: 170 }}
            value={category}
            options={categoryOptions}
            onChange={(value) => applyFilter(value, result)}
          />
          <Select
            style={{ width: 180 }}
            value={result}
            options={resultOptions}
            onChange={(value) => applyFilter(category, value)}
          />
          <RangePicker
            value={range}
            format="DD.MM.YYYY"
            placeholder={["С даты", "По дату"]}
            onChange={(value) => {
              setRange(value);
              setPage(1);
            }}
          />
        </Space>
        <Table
          className="sign-logs-table"
          tableLayout="fixed"
          rowKey="id"
          columns={columns}
          dataSource={data?.rows || []}
          loading={isFetching}
          expandable={{ expandedRowRender: (log) => <Details log={log} /> }}
          pagination={{
            current: page,
            pageSize: limit,
            total: data?.count || 0,
            showSizeChanger: true,
            pageSizeOptions: [10, 20, 50, 100],
            showTotal: (total) => `Всего: ${total}`,
            onChange: (nextPage, nextLimit) => {
              setPage(nextLimit !== limit ? 1 : nextPage);
              setLimit(nextLimit);
            },
          }}
        />
      </Card>
    </>
  );
};

// Журнал действий: все изменения в системе, ошибки подписи ЭЦП
// и (для администратора) текущие блокировки с возможностью снять их
function ActionLogs() {
  const { user } = useSelector((state) => state.auth);
  const isAdmin = user?.roles?.some((role) => role.title === "ADMIN");
  return (
    <Tabs
      defaultActiveKey="actions"
      destroyInactiveTabPane
      items={[
        { key: "actions", label: "Действия пользователей", children: <AuditTable /> },
        { key: "sign", label: "Ошибки подписи", children: <SignLogs /> },
        ...(isAdmin
          ? [{ key: "blocks", label: "Блокировки", children: <SecurityBlocks /> }]
          : []),
      ]}
    />
  );
}

export default ActionLogs;
