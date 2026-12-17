import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Button,
  Card,
  Dropdown,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Table,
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
  useRemoveCompanyMutation,
} from "../../../store/services/company-service";
import { filled } from "../../../components/user/userUi";
import CompanyFormDrawer from "../../../components/company/CompanyFormDrawer";
import moment from "moment";
import {
  CompanyAvatar,
  CompanyDisclosureTags,
  LISTING_CATEGORIES,
  ListingCategoryTag,
  PROFILE_STATUSES,
  ProfileStatusTag,
} from "../../../components/company/companyMeta";

const { Text } = Typography;

const BRAND = { background: "#57b6c0", borderColor: "#57b6c0" };
const FILTERS_STORAGE_KEY = "companiesListFilters";
const FILTER_KEYS = ["search", "users", "listing", "cri", "status"];

const USERS_OPTIONS = [
  { value: "with", label: "С пользователями" },
  { value: "without", label: "Без пользователей" },
];
const LISTING_OPTIONS = [
  { value: "listed", label: "В листинге" },
  { value: "not_listed", label: "Не в листинге" },
  ...LISTING_CATEGORIES.map(({ value, label }) => ({ value, label })),
];
const CRI_OPTIONS = [
  { value: "yes", label: "ЦРИ" },
  { value: "no", label: "Без ЦРИ" },
];
const STATUS_OPTIONS = PROFILE_STATUSES.map(({ value, label }) => ({ value, label }));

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

// Список компаний: поиск по названию и ИНН, фильтры по связям и пользователям.
// drawer — открыть форму сразу (маршруты /dashboard/companies/add и /upd/:cid)
const Companies = ({ drawer: initialDrawer, onDrawerClose }) => {
  const navigate = useNavigate();
  const [deleteForm] = Form.useForm();
  const [searchParams, setSearchParams] = useSearchParams();
  const pageSize = parseId(searchParams.get("limit")) || 10;
  const currentPage = parseId(searchParams.get("page")) || 1;
  const search = searchParams.get("search") || "";
  const users = searchParams.get("users") || "";
  const listing = searchParams.get("listing") || "";
  const cri = searchParams.get("cri") || "";
  const status = searchParams.get("status") || "";
  const sort = searchParams.get("sort") || "name";
  const order = searchParams.get("order") === "desc" ? "desc" : "asc";
  // Состояние стрелки сортировки в заголовке колонки
  const sortOrderFor = (key) =>
    sort === key ? (order === "desc" ? "descend" : "ascend") : null;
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
  const setSort = (field, direction) =>
    updateSearchParams({
      sort: field && field !== "name" ? field : undefined,
      order: direction === "desc" ? "desc" : undefined,
      page: 1,
    });
  const hasFilters = FILTER_KEYS.some((key) => searchParams.get(key));

  const { data, isFetching } = useGetCompaniesQuery({
    page: currentPage,
    limit: pageSize,
    search: search || undefined,
    users: users || undefined,
    listing: listing || undefined,
    cri: cri || undefined,
    status: status || undefined,
    sort: sort !== "name" ? sort : undefined,
    order: order === "desc" ? order : undefined,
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
            Будут удалены все данные эмитента, его пользователи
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
      title: "Эмитент",
      key: "name",
      sorter: true,
      sortOrder: sortOrderFor("name"),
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
      sorter: true,
      sortOrder: sortOrderFor("inn"),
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
      width: 130,
      sorter: true,
      sortOrder: sortOrderFor("usersCount"),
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
      width: 120,
      align: "center",
      sorter: true,
      sortOrder: sortOrderFor("acceptedReportsCount"),
      render: (_, company) => Number(company.acceptedReportsCount || 0),
    },
    {
      title: "Отрасль",
      key: "industry",
      width: 180,
      ellipsis: true,
      sorter: true,
      sortOrder: sortOrderFor("industry"),
      render: (_, company) =>
        filled(company.industry) || <Text type="secondary">—</Text>,
    },
    {
      title: "Статус",
      key: "profile_status",
      width: 140,
      sorter: true,
      sortOrder: sortOrderFor("profile_status"),
      render: (_, company) =>
        company.profile_status ? (
          <ProfileStatusTag value={company.profile_status} />
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: "ЦРИ / Листинг",
      key: "listing_category",
      width: 170,
      sorter: true,
      sortOrder: sortOrderFor("listing_category"),
      render: (_, company) =>
        company.is_listed || company.is_cri || company.listing_category ? (
          <Space size={6} wrap>
            <CompanyDisclosureTags company={company} />
            {company.listing_category && (
              <ListingCategoryTag value={company.listing_category} short />
            )}
          </Space>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: "Дата листинга",
      key: "listing_date",
      width: 150,
      sorter: true,
      sortOrder: sortOrderFor("listing_date"),
      render: (_, company) =>
        company.listing_date ? (
          moment(company.listing_date).format("DD.MM.YYYY")
        ) : (
          <Text type="secondary">—</Text>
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
      <Card
        bordered={false}
        className="criclebox tablespace mb-24"
      >
        <div className="users-toolbar">
          <Typography.Title level={5} className="users-toolbar-title">
            Эмитенты
          </Typography.Title>
          <Input
            placeholder="Название или ИНН"
            prefix={<SearchOutlined style={{ color: "#bfbfbf" }} />}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            allowClear
            className="users-search"
          />
          <Select
            value={users || undefined}
            placeholder="Пользователи"
            allowClear
            options={USERS_OPTIONS}
            onChange={(value) => setFilters({ users: value })}
            style={{ width: 190 }}
          />
          <Select
            value={listing || undefined}
            placeholder="Листинг"
            allowClear
            options={LISTING_OPTIONS}
            onChange={(value) => setFilters({ listing: value })}
            style={{ width: 200 }}
          />
          <Select
            value={cri || undefined}
            placeholder="ЦРИ"
            allowClear
            options={CRI_OPTIONS}
            onChange={(value) => setFilters({ cri: value })}
            style={{ width: 120 }}
          />
          <Select
            value={status || undefined}
            placeholder="Статус профиля"
            allowClear
            options={STATUS_OPTIONS}
            onChange={(value) => setFilters({ status: value })}
            style={{ width: 170 }}
          />
          {hasFilters && (
            <Button
              type="link"
              onClick={() =>
                setFilters({
                  search: undefined,
                  users: undefined,
                  listing: undefined,
                  cri: undefined,
                  status: undefined,
                })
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
          scroll={{ x: 1350 }}
          showSorterTooltip={false}
          onChange={(_, __, sorter, { action }) => {
            if (action !== "sort") return;
            // Третий клик по заголовку снимает сортировку — возвращаемся к названию
            if (!sorter.order) setSort("name", "asc");
            else setSort(sorter.columnKey, sorter.order === "descend" ? "desc" : "asc");
          }}
          onRow={(company) => ({
            onClick: () => navigate(`/dashboard/companies/view/${company.id}`),
          })}
          locale={{
            emptyText: hasFilters
              ? "Ничего не нашли. Попробуйте изменить фильтры."
              : "Эмитентов пока нет",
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
