import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Card,
  Col,
  Descriptions,
  Input,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from "antd";
import { SearchOutlined } from "@ant-design/icons";
import moment from "moment";
import { useGetSignLogsQuery } from "../../store/services/eds-service";
import SignLogStats from "../../components/eds/SignLogStats";

const { Title, Text } = Typography;

const TOKEN_LABELS = {
  cloud: "Облачное ЭЦП",
  rutoken: "Рутокен",
  jacarta: "JaCarta",
  enotoken: "EnoToken",
};

const STAGE_LABELS = {
  plugin: "Плагин",
  devices: "Поиск токена",
  certs: "Сертификаты",
  report: "Загрузка отчёта",
  login: "Ввод PIN",
  sign: "Подпись на токене",
  server: "Проверка на сервере",
  "pin-send": "Отправка PIN (облако)",
};

const tokenOptions = [
  { value: "", label: "Все типы" },
  ...Object.entries(TOKEN_LABELS).map(([value, label]) => ({ value, label })),
];

const sourceOptions = [
  { value: "", label: "Браузер и сервер" },
  { value: "client", label: "Браузер (токен, плагин)" },
  { value: "server", label: "Сервер (отказ)" },
];

const pick = (obj, keys) =>
  keys.map((key) => obj?.[key]).find((v) => v != null && v !== "");

const certOwner = (cert) =>
  pick(cert, ["commonName", "surname", "subjectName"]) || "—";

const certPin = (cert) => pick(cert, ["INN", "personIdnp", "inn"]);

const deviceTitle = (device) => {
  if (!device) return "—";
  const model = pick(device, ["model", "label", "device_type", "devicetype"]);
  const serial = pick(device, ["serial"]);
  return [model, serial && `№ ${serial}`].filter(Boolean).join(", ") || "—";
};

const userName = (user) =>
  [user?.lastName, user?.firstName].filter(Boolean).join(" ");

const Json = ({ value }) =>
  value ? (
    <pre
      style={{
        maxHeight: 260,
        overflow: "auto",
        margin: 0,
        fontSize: 12,
        background: "#fafafa",
        padding: 8,
        whiteSpace: "pre-wrap",
        wordBreak: "break-all",
      }}
    >
      {JSON.stringify(value, null, 2)}
    </pre>
  ) : (
    <Text type="secondary">нет данных</Text>
  );

const Details = ({ log }) => {
  const cert = log.cert || {};
  const device = log.device || {};
  return (
    <Space direction="vertical" style={{ width: "100%" }}>
      <Descriptions size="small" bordered column={2}>
        <Descriptions.Item label="Пользователь">
          {log.user ? (
            <Link to={`/dashboard/users/view/${log.user.id}`}>
              {log.user.login}
            </Link>
          ) : (
            "—"
          )}
          {userName(log.user) && ` (${userName(log.user)})`}
        </Descriptions.Item>
        <Descriptions.Item label="ПИН в профиле">
          {log.user?.inn || "не указан"}
        </Descriptions.Item>
        <Descriptions.Item label="Владелец сертификата">
          {certOwner(cert)}
        </Descriptions.Item>
        <Descriptions.Item label="ПИН в сертификате">
          {certPin(cert) || "—"}
        </Descriptions.Item>
        <Descriptions.Item label="Организация в сертификате">
          {pick(cert, ["organizationName", "organization"]) || "—"}
        </Descriptions.Item>
        <Descriptions.Item label="Издатель / срок">
          {[
            typeof cert.issuer === "string" ? cert.issuer : null,
            cert.validNotAfter &&
              `до ${moment(cert.validNotAfter).format("DD.MM.YYYY")}`,
          ]
            .filter(Boolean)
            .join(", ") || "—"}
        </Descriptions.Item>
        <Descriptions.Item label="Токен">
          {deviceTitle(device)}
        </Descriptions.Item>
        <Descriptions.Item label="Плагин / ПО">
          {pick(device, ["pluginVersion", "software"]) || "—"}
        </Descriptions.Item>
        <Descriptions.Item label="Код ошибки">
          {log.errorCode || log.status || "—"}
        </Descriptions.Item>
        <Descriptions.Item label="IP">{log.ip || "—"}</Descriptions.Item>
        <Descriptions.Item label="Браузер" span={2}>
          <Text style={{ fontSize: 12 }}>{log.userAgent || "—"}</Text>
        </Descriptions.Item>
      </Descriptions>
      <Row gutter={8}>
        <Col span={8}>
          <Text strong>Сертификат</Text>
          <Json value={log.cert} />
        </Col>
        <Col span={8}>
          <Text strong>Устройство</Text>
          <Json value={log.device} />
        </Col>
        <Col span={8}>
          <Text strong>Подробности</Text>
          <Json value={log.details} />
        </Col>
      </Row>
    </Space>
  );
};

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
    width: "17%",
    render: (_, log) => (
      <>
        <div>{log.user?.login || "—"}</div>
        <Text type="secondary" style={{ fontSize: 12 }}>
          {log.company?.name}
        </Text>
      </>
    ),
  },
  {
    title: "Тип / токен",
    key: "token",
    width: "14%",
    render: (_, log) => (
      <>
        <Tag color="blue">
          {TOKEN_LABELS[log.tokenKind] || log.tokenKind || "—"}
        </Tag>
        <div style={{ fontSize: 12 }}>{deviceTitle(log.device)}</div>
      </>
    ),
  },
  {
    title: "Сертификат",
    key: "cert",
    width: "15%",
    render: (_, log) => certOwner(log.cert),
  },
  {
    title: "Этап",
    key: "stage",
    width: 150,
    render: (_, log) => (
      <>
        <Tag color={log.source === "server" ? "volcano" : "gold"}>
          {log.source === "server" ? "сервер" : "браузер"}
        </Tag>
        <div style={{ fontSize: 12 }}>
          {STAGE_LABELS[log.stage] || log.stage}
        </div>
      </>
    ),
  },
  {
    title: "Ошибка",
    dataIndex: "message",
    key: "message",
  },
];

function SignLogs() {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [tokenKind, setTokenKind] = useState("");
  const [source, setSource] = useState("");
  const [days, setDays] = useState(30);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const { data, isFetching } = useGetSignLogsQuery({
    page,
    limit,
    search: search || undefined,
    tokenKind: tokenKind || undefined,
    source: source || undefined,
  });

  return (
    <>
      <SignLogStats
        days={days}
        onDaysChange={setDays}
        tokenLabels={TOKEN_LABELS}
        stageLabels={STAGE_LABELS}
        onPickMessage={(message) => setSearchInput(message.slice(0, 100))}
      />
      <Card
        bordered={false}
        className="criclebox tablespace mb-24"
        title={<Title level={4}>Ошибки подписи</Title>}
      >
        <Space wrap style={{ padding: "16px 24px 8px" }}>
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Логин, фамилия, компания, текст ошибки"
            style={{ width: 320 }}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          <Select
            style={{ width: 160 }}
            value={tokenKind}
            options={tokenOptions}
            onChange={(value) => {
              setTokenKind(value);
              setPage(1);
            }}
          />
          <Select
            style={{ width: 210 }}
            value={source}
            options={sourceOptions}
            onChange={(value) => {
              setSource(value);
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
            onChange: (nextPage, nextLimit) => {
              setPage(nextLimit !== limit ? 1 : nextPage);
              setLimit(nextLimit);
            },
          }}
        />
      </Card>
    </>
  );
}

export default SignLogs;
