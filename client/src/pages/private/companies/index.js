import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Avatar,
  Button,
  Card,
  Col,
  Dropdown,
  Form,
  Input,
  Modal,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import {
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  MoreOutlined,
  PlusOutlined,
  SearchOutlined,
  UserAddOutlined,
} from "@ant-design/icons";
import {
  useGetCompaniesQuery,
  useGetCompanyStatsQuery,
  useRemoveCompanyMutation,
} from "../../../store/services/company-service";
import { filled } from "../../../components/user/userUi";
import CompanyFormDrawer from "../../../components/company/CompanyFormDrawer";

const { Text } = Typography;

const BRAND = { background: "#57b6c0", borderColor: "#57b6c0" };
const FILTERS_STORAGE_KEY = "companiesListFilters";
const FILTER_KEYS = ["search", "link", "users"];

const LINK_OPTIONS = [
  { value: "oi", label: "Раскрытие информации (OI)" },
  { value: "listing", label: "Листинг" },
  { value: "none", label: "Без связи с сайтом" },
];
const USERS_OPTIONS = [
  { value: "with", label: "С пользователями" },
  { value: "without", label: "Без пользователей" },
];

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

const CompanyAvatar = ({ company }) => {
  const hash = [...String(company.name || company.id)].reduce(
    (acc, ch) => acc + ch.charCodeAt(0),
    0
  );
  const [bg, fg] = AVATAR_COLORS[hash % AVATAR_COLORS.length];
  return (
    <Avatar
      shape="square"
      size={36}
      style={{ background: bg, color: fg, fontWeight: 500, borderRadius: 10, flex: "none" }}
    >
      {companyInitials(company.name)}
    </Avatar>
  );
};

const parseId = (value) => {
  if (value == null || value === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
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
    if (value) sessionStorage.setItem(FILTERS_STORAGE_KEY, value);
    else sessionStorage.removeItem(FILTERS_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
};

const StatCard = ({ title, value, tone, active, onClick }) => (
  <button
    type="button"
    className={`users-stat${active ? " is-active" : ""}`}
    onClick={onClick}
  >
    <span className="users-stat-title">{title}</span>
    <span className={`users-stat-value${tone ? ` is-${tone}` : ""}`}>
      {value ?? "—"}
    </span>
  </button>
);

// Список компаний: счётчики, поиск по названию и ИНН, фильтры по связям и пользователям.
// drawer — открыть форму сразу (маршруты /dashboard/companies/add и /upd/:cid)
const Companies = ({ drawer: initialDrawer, onDrawerClose }) => {
  const navigate = useNavigate();
  const [deleteForm] = Form.useForm();
  const [searchParams, setSearchParams] = useSearchParams();
  const pageSize = parseId(searchParams.get("limit")) || 10;
  const currentPage = parseId(searchParams.get("page")) || 1;
  const search = searchParams.get("search") || "";
  const link = searchParams.get("link") || "";
  const users = searchParams.get("users") || "";
  const [searchInput, setSearchInput] = useState(search);
  const [drawer, setDrawer] = useState(initialDrawer || null);

  useEffect(() => {
    if (initialDrawer) setDrawer(initialDrawer);
  }, [initialDrawer?.mode, initialDrawer?.companyId]);

  const closeDrawer = () => {
    setDrawer(null);
    onDrawerClose?.();
  };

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

  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  const updateSearchParams = (patch) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([key, value]) => {
      if (value === undefined || value === null || value === "") next.delete(key);
      else next.set(key, String(value));
    });
    writeStoredFilters(next);
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput === search) return;
      updateSearchParams({ search: searchInput || undefined, page: 1 });
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const setFilters = (patch) => updateSearchParams({ ...patch, page: 1 });
  const hasFilters = FILTER_KEYS.some((key) => searchParams.get(key));

  const { data: stats } = useGetCompanyStatsQuery();
  const { data, isFetching } = useGetCompaniesQuery({
    page: currentPage,
    limit: pageSize,
    search: search || undefined,
    link: link || undefined,
    users: users || undefined,
  });
  const [removeCompany] = useRemoveCompanyMutation();

  const deleteCompany = (company) => {
    deleteForm.resetFields();
    Modal.confirm({
      width: 480,
      title: `Удалить ${company.name}?`,
      content: (
        <Space direction="vertical" style={{ width: "100%" }}>
          <Text>
            Будут удалены все данные компании, её пользователи
            {Number(company.usersCount) ? ` (${company.usersCount})` : ""} и
            документы{Number(company.reportsCount) ? ` (${company.reportsCount})` : ""}.
            Это нельзя отменить.
          </Text>
          <Form form={deleteForm}>
            <Form.Item name="confirmPassword" style={{ marginBottom: 0 }}>
              <Input.Password
                placeholder="Ваш пароль для подтверждения"
                autoComplete="current-password"
              />
            </Form.Item>
          </Form>
        </Space>
      ),
      okText: "Удалить",
      okButtonProps: { danger: true },
      cancelText: "Отмена",
      onOk: () =>
        removeCompany({
          companyId: company.id,
          confirmPassword: deleteForm.getFieldValue("confirmPassword"),
        })
          .unwrap()
          .catch(() => Promise.reject()),
    });
  };

  const menuFor = (company) => ({
    items: [
      { key: "view", icon: <EyeOutlined />, label: "Открыть" },
      { key: "upd", icon: <EditOutlined />, label: "Изменить" },
      { key: "addUser", icon: <UserAddOutlined />, label: "Добавить пользователя" },
      { type: "divider" },
      { key: "delete", icon: <DeleteOutlined />, label: "Удалить", danger: true },
    ],
    onClick: ({ key, domEvent }) => {
      domEvent.stopPropagation();
      if (key === "view") navigate(`/dashboard/companies/view/${company.id}`);
      if (key === "upd") setDrawer({ mode: "upd", companyId: company.id });
      if (key === "addUser") navigate(`/dashboard/users/add/${company.id}`);
      if (key === "delete") deleteCompany(company);
    },
  });

  const columns = [
    {
      title: "Компания",
      key: "company",
      render: (_, company) => (
        <div className="users-cell">
          <CompanyAvatar company={company} />
          <div style={{ minWidth: 0 }}>
            <Link
              to={`/dashboard/companies/view/${company.id}`}
              className="users-login companies-name"
              title={company.name}
            >
              {company.name}
            </Link>
            <Text type="secondary" className="users-sub companies-activity" title={company.activity}>
              {filled(company.activity) || "Вид деятельности не указан"}
            </Text>
          </div>
        </div>
      ),
    },
    {
      title: "ИНН",
      key: "inn",
      width: 160,
      render: (_, company) =>
        filled(company.inn) && !/^0+$/.test(company.inn) ? (
          <Text style={{ fontVariantNumeric: "tabular-nums" }}>{company.inn}</Text>
        ) : (
          <Text type="secondary">не указан</Text>
        ),
    },
    {
      title: "Пользователи",
      key: "usersCount",
      width: 120,
      align: "center",
      render: (_, company) =>
        Number(company.usersCount) ? (
          Number(company.usersCount)
        ) : (
          <Tooltip title="Добавить пользователя">
            <Button
              size="small"
              type="link"
              icon={<UserAddOutlined />}
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/dashboard/users/add/${company.id}`);
              }}
            >
              0
            </Button>
          </Tooltip>
        ),
    },
    {
      title: "Документы",
      key: "acceptedReportsCount",
      width: 110,
      align: "center",
      render: (_, company) => Number(company.acceptedReportsCount || 0),
    },
    {
      title: "На сайте биржи",
      key: "links",
      width: 170,
      render: (_, company) =>
        company.hasOi || company.hasListing ? (
          <Space size={4} wrap>
            {company.hasOi && (
              <Tooltip title="Связана с разделом раскрытия информации">
                <Tag color="cyan" style={{ marginRight: 0 }}>OI</Tag>
              </Tooltip>
            )}
            {company.hasListing && (
              <Tooltip title="Связана с листингом">
                <Tag color="geekblue" style={{ marginRight: 0 }}>Листинг</Tag>
              </Tooltip>
            )}
          </Space>
        ) : (
          <Text type="secondary">нет связи</Text>
        ),
    },
    {
      title: "",
      key: "actions",
      width: 56,
      align: "right",
      render: (_, company) => (
        <Dropdown menu={menuFor(company)} trigger={["click"]} placement="bottomRight">
          <Button
            type="text"
            icon={<MoreOutlined />}
            aria-label={`Действия: ${company.name}`}
            onClick={(e) => e.stopPropagation()}
          />
        </Dropdown>
      ),
    },
  ];

  return (
    <div className="users-page">
      <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
        <Col xs={12} md={6}>
          <StatCard
            title="Всего"
            value={stats?.total}
            active={!link && !users}
            onClick={() => setFilters({ link: undefined, users: undefined })}
          />
        </Col>
        <Col xs={12} md={6}>
          <StatCard
            title="Раскрытие информации (OI)"
            value={stats?.oi}
            active={link === "oi"}
            onClick={() => setFilters({ link: "oi", users: undefined })}
          />
        </Col>
        <Col xs={12} md={6}>
          <StatCard
            title="В листинге"
            value={stats?.listing}
            active={link === "listing"}
            onClick={() => setFilters({ link: "listing", users: undefined })}
          />
        </Col>
        <Col xs={12} md={6}>
          <StatCard
            title="Без пользователей"
            value={stats?.withoutUsers}
            tone={stats?.withoutUsers ? "warning" : undefined}
            active={users === "without"}
            onClick={() => setFilters({ users: "without", link: undefined })}
          />
        </Col>
      </Row>

      <Card
        bordered={false}
        className="criclebox tablespace mb-24"
        title="Компании"
        extra={
          <Button
            type="primary"
            icon={<PlusOutlined />}
            style={BRAND}
            onClick={() => setDrawer({ mode: "add" })}
          >
            Добавить
          </Button>
        }
      >
        <div className="users-toolbar">
          <Input
            placeholder="Название или ИНН"
            prefix={<SearchOutlined style={{ color: "#bfbfbf" }} />}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            allowClear
            className="users-search"
          />
          <Select
            value={link || undefined}
            placeholder="Связь с сайтом"
            allowClear
            options={LINK_OPTIONS}
            onChange={(value) => setFilters({ link: value })}
            style={{ width: 230 }}
          />
          <Select
            value={users || undefined}
            placeholder="Пользователи"
            allowClear
            options={USERS_OPTIONS}
            onChange={(value) => setFilters({ users: value })}
            style={{ width: 190 }}
          />
          {hasFilters && (
            <Button
              type="link"
              onClick={() =>
                setFilters({ search: undefined, link: undefined, users: undefined })
              }
            >
              Сбросить фильтры
            </Button>
          )}
        </div>
        <Table
          rowKey="id"
          className="users-table"
          columns={columns}
          dataSource={data?.rows || []}
          loading={isFetching}
          scroll={{ x: 900 }}
          onRow={(company) => ({
            onClick: () => navigate(`/dashboard/companies/view/${company.id}`),
          })}
          locale={{
            emptyText: hasFilters
              ? "Ничего не нашли. Попробуйте изменить фильтры."
              : "Компаний пока нет",
          }}
          pagination={{
            pageSize,
            total: data?.count,
            current: currentPage,
            pageSizeOptions: [10, 20, 50],
            showSizeChanger: true,
            showTotal: (total) => `Найдено: ${total}`,
            locale: { items_per_page: " на странице" },
            onChange: (page, limit) =>
              updateSearchParams({ page: limit !== pageSize ? 1 : page, limit }),
          }}
        />
      </Card>

      <CompanyFormDrawer
        open={Boolean(drawer)}
        mode={drawer?.mode}
        companyId={drawer?.companyId}
        onClose={closeDrawer}
        onSaved={(result, { addUser } = {}) => {
          const created = drawer?.mode === "add";
          closeDrawer();
          if (created && result?.id) {
            navigate(
              addUser
                ? `/dashboard/users/add/${result.id}`
                : `/dashboard/companies/view/${result.id}`
            );
          }
        }}
      />
    </div>
  );
};

export default Companies;
