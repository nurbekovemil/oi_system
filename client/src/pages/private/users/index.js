import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Button,
  Card,
  Col,
  Dropdown,
  Input,
  Row,
  Select,
  Table,
  Typography,
} from "antd";
import {
  EditOutlined,
  EyeOutlined,
  KeyOutlined,
  MoreOutlined,
  PlusOutlined,
  SearchOutlined,
  UnlockOutlined,
} from "@ant-design/icons";
import {
  useGetUserStatsQuery,
  useGetUsersQuery,
  useResetUserPassMutation,
  useUnlockUserMutation,
} from "../../../store/services/user-service";
import UserFormDrawer from "../../../components/user/UserFormDrawer";
import {
  ROLE_OPTIONS,
  RoleTag,
  STATUS_OPTIONS,
  StatusTag,
  UserAvatar,
  confirmResetPassword,
  confirmUnlock,
  fullName,
} from "../../../components/user/userUi";

const { Text } = Typography;

const BRAND = { background: "#57b6c0", borderColor: "#57b6c0" };
const FILTERS_STORAGE_KEY = "usersListFilters";
const FILTER_KEYS = ["search", "role", "status"];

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

// Список пользователей: счётчики, поиск, фильтры по роли и статусу.
// drawer — открыть форму сразу (маршруты /dashboard/users/add и /upd/:id)
function Users({ drawer: initialDrawer, onDrawerClose }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const pageSize = parseId(searchParams.get("limit")) || 10;
  const currentPage = parseId(searchParams.get("page")) || 1;
  const search = searchParams.get("search") || "";
  const role = searchParams.get("role") || "";
  const status = searchParams.get("status") || "";
  const [searchInput, setSearchInput] = useState(search);
  const [drawer, setDrawer] = useState(initialDrawer || null);

  useEffect(() => {
    if (initialDrawer) setDrawer(initialDrawer);
  }, [initialDrawer?.mode, initialDrawer?.userId, initialDrawer?.companyId]);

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

  const { data: stats } = useGetUserStatsQuery();
  const { data, isFetching } = useGetUsersQuery({
    page: currentPage,
    limit: pageSize,
    search: search || undefined,
    role: role || undefined,
    status: status || undefined,
  });
  const [resetUserPass] = useResetUserPassMutation();
  const [unlockUser] = useUnlockUserMutation();

  const closeDrawer = () => {
    setDrawer(null);
    onDrawerClose?.();
  };

  const menuFor = (user) => ({
    items: [
      { key: "view", icon: <EyeOutlined />, label: "Открыть профиль" },
      { key: "upd", icon: <EditOutlined />, label: "Изменить" },
      { key: "reset", icon: <KeyOutlined />, label: "Сбросить пароль" },
      ...(user.status === "locked"
        ? [{ key: "unlock", icon: <UnlockOutlined />, label: "Разблокировать" }]
        : []),
    ],
    onClick: ({ key, domEvent }) => {
      domEvent.stopPropagation();
      if (key === "view") navigate(`/dashboard/users/view/${user.id}`);
      if (key === "upd") setDrawer({ mode: "upd", userId: user.id });
      if (key === "reset") confirmResetPassword(user, resetUserPass);
      if (key === "unlock") confirmUnlock(user, unlockUser);
    },
  });

  const columns = [
    {
      title: "Пользователь",
      key: "user",
      render: (_, user) => (
        <div className="users-cell">
          <UserAvatar user={user} />
          <div style={{ minWidth: 0 }}>
            <Link to={`/dashboard/users/view/${user.id}`} className="users-login">
              {user.login}
            </Link>
            <Text type="secondary" className="users-sub">
              {fullName(user) || "ФИО не указано"}
            </Text>
          </div>
        </div>
      ),
    },
    {
      title: "Эмитент",
      key: "company",
      render: (_, user) =>
        user.company ? (
          <Link
            to={`/dashboard/companies/view/${user.company.id}`}
            className="users-company"
            title={user.company.name}
            onClick={(e) => e.stopPropagation()}
          >
            {user.company.name}
          </Link>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: "Роль",
      key: "role",
      width: 140,
      render: (_, user) => <RoleTag role={user.roles?.[0]} />,
    },
    {
      title: "Статус",
      key: "status",
      width: 200,
      render: (_, user) => <StatusTag user={user} />,
    },
    {
      title: "",
      key: "actions",
      width: 56,
      align: "right",
      render: (_, user) => (
        <Dropdown menu={menuFor(user)} trigger={["click"]} placement="bottomRight">
          <Button
            type="text"
            icon={<MoreOutlined />}
            aria-label={`Действия: ${user.login}`}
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
            active={!role && !status}
            onClick={() => setFilters({ role: undefined, status: undefined })}
          />
        </Col>
        <Col xs={12} md={6}>
          <StatCard
            title="Администраторов"
            value={stats?.admins}
            active={role === "ADMIN"}
            onClick={() => setFilters({ role: "ADMIN", status: undefined })}
          />
        </Col>
        <Col xs={12} md={6}>
          <StatCard
            title="Заблокировано"
            value={stats?.locked}
            tone={stats?.locked ? "danger" : undefined}
            active={status === "locked"}
            onClick={() => setFilters({ status: "locked", role: undefined })}
          />
        </Col>
        <Col xs={12} md={6}>
          <StatCard
            title="Нужно сменить пароль"
            value={stats?.mustChange}
            tone={stats?.mustChange ? "warning" : undefined}
            active={status === "change"}
            onClick={() => setFilters({ status: "change", role: undefined })}
          />
        </Col>
      </Row>

      <Card
        bordered={false}
        className="criclebox tablespace mb-24"
      >
        <div className="users-toolbar">
          <Typography.Title level={5} className="users-toolbar-title">
            Пользователи
          </Typography.Title>
          <Input
            placeholder="Логин, ФИО, ИНН или эмитент"
            prefix={<SearchOutlined style={{ color: "#bfbfbf" }} />}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            allowClear
            className="users-search"
          />
          <Select
            value={role || undefined}
            placeholder="Все роли"
            allowClear
            options={ROLE_OPTIONS}
            onChange={(value) => setFilters({ role: value })}
            style={{ width: 170 }}
          />
          <Select
            value={status || undefined}
            placeholder="Любой статус"
            allowClear
            options={STATUS_OPTIONS}
            onChange={(value) => setFilters({ status: value })}
            style={{ width: 190 }}
          />
          {hasFilters && (
            <Button
              type="link"
              onClick={() =>
                setFilters({ search: undefined, role: undefined, status: undefined })
              }
            >
              Сбросить фильтры
            </Button>
          )}
          <Button
            type="primary"
            icon={<PlusOutlined />}
            style={BRAND}
            className="users-toolbar-add"
            onClick={() => setDrawer({ mode: "add" })}
          >
            Добавить
          </Button>
        </div>
        <Table
          rowKey="id"
          className="users-table"
          columns={columns}
          dataSource={data?.rows || []}
          loading={isFetching}
          scroll={{ x: 820 }}
          onRow={(user) => ({
            onClick: () => navigate(`/dashboard/users/view/${user.id}`),
          })}
          locale={{
            emptyText: hasFilters
              ? "Никого не нашли. Попробуйте изменить фильтры."
              : "Пользователей пока нет",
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

      <UserFormDrawer
        open={Boolean(drawer)}
        mode={drawer?.mode}
        userId={drawer?.userId}
        companyId={drawer?.companyId}
        onClose={closeDrawer}
        onSaved={(result) => {
          const created = drawer?.mode === "add";
          closeDrawer();
          if (created && result?.id && !result.password) {
            navigate(`/dashboard/users/view/${result.id}`);
          }
        }}
      />
    </div>
  );
}

export default Users;
