import { useEffect, useState } from "react";
import CompanyFormDrawer from "../../../components/company/CompanyFormDrawer";
import {
  Card,
  Col,
  Row,
  Typography,
  Button,
  Table,
  Avatar,
  Space,
  Tooltip,
  Modal,
  Form,
  Input,
  Select,
  Popconfirm,
  message,
} from "antd";
import { useParams, Link } from "react-router-dom";
import {
  EditOutlined,
  FormOutlined,
  PlusOutlined,
  DeleteOutlined,
  FileTextOutlined,
  UserOutlined,
} from "@ant-design/icons";

import {
  useGetCompanyByIdQuery,
  useGetCompanyOiKseLinksQuery,
  useCreateCompanyOiKseLinkMutation,
  useUpdateCompanyOiKseLinkMutation,
  useRemoveCompanyOiKseLinkMutation,
} from "../../../store/services/company-service";
import { useGetReportsQuery } from "../../../store/services/report-service";
import { useGetUsersQuery } from "../../../store/services/user-service";
import AboutCompany from "../../../components/company/AboutCompany";
import {
  CompanyAvatar,
  CompanyDisclosureTags,
  ListingCategoryTag,
  ProfileStatusTag,
} from "../../../components/company/companyMeta";
import { filled } from "../../../components/user/userUi";
const { Title, Text } = Typography;

const usersColumns = [
  {
    title: "Логин пользователя",
    dataIndex: "login",
    key: "login",
  },
];

const reportsColumns = [
  {
    title: "Документ",
    dataIndex: "report",
    key: "report",
  },
  {
    title: "Статус",
    dataIndex: "status",
    key: "status",
    width: "30%",
  },
];

const linksColumns = [
  {
    title: "Тип связки",
    dataIndex: "type",
    key: "type",
    width: "30%",
  },
  {
    title: "ID OI",
    dataIndex: "oi_company_id",
    key: "oi_company_id",
    width: "35%",
  },
  {
    title: "ID KSE",
    dataIndex: "kse_company_id",
    key: "kse_company_id",
    width: "25%",
  },
  {
    title: "Действие",
    dataIndex: "action",
    key: "action",
    width: "20%",
  },
];

const CompanyView = () => {
  const { id } = useParams();
  const { data, isSuccess } = useGetCompanyByIdQuery(id);
  const { data: companyLinksData } = useGetCompanyOiKseLinksQuery(id);
  const [createCompanyOiKseLink] = useCreateCompanyOiKseLinkMutation();
  const [updateCompanyOiKseLink] = useUpdateCompanyOiKseLinkMutation();
  const [removeCompanyOiKseLink] = useRemoveCompanyOiKseLinkMutation();
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [editingLink, setEditingLink] = useState(null);
  const [linkForm] = Form.useForm();
  const { data: usersData } = useGetUsersQuery({
    page: 1,
    limit: 100,
    companyId: id,
  });
  // Отчёты листаются постранично на сервере
  const [reportsPage, setReportsPage] = useState({ current: 1, pageSize: 10 });
  const { data: reportsData, isFetching: reportsLoading } = useGetReportsQuery({
    page: reportsPage.current,
    limit: reportsPage.pageSize,
    companyId: id,
  });
  useEffect(() => {
    setReportsPage((page) => ({ ...page, current: 1 }));
  }, [id]);

  const users =
    usersData?.rows?.map((user) => ({
      key: user.id,
      login: (
        <Avatar.Group>
          <Avatar
            className="shape-avatar"
            shape="square"
            size={32}
            icon={<UserOutlined />}
            style={{ backgroundColor: "#57b6c0" }}
          />
          <div className="avatar-info">
            <Link to={`/dashboard/users/view/${user.id}`}>{user.login}</Link>
          </div>
        </Avatar.Group>
      ),
    })) || [];

  const reports =
    reportsData?.rows?.map((report) => ({
      key: report.id,
      report: (
        <Avatar.Group>
          <Avatar
            className="shape-avatar"
            shape="square"
            size={32}
            style={{ backgroundColor: "#57b6c0" }}
            icon={<FileTextOutlined />}
          />
          <div className="avatar-info">
            <Tooltip title={report.type.title} placement="right">
              <Link
                to={`/dashboard/reports/view/${report.type.id}/${report.type.tempId}/${report.id}`}
              >
                {report.type.title}
              </Link>
            </Tooltip>
          </div>
        </Avatar.Group>
      ),
      status: report.status?.title || "-",
    })) || [];
  const onCreateLink = () => {
    setEditingLink(null);
    linkForm.resetFields();
    setIsLinkModalOpen(true);
  };

  const onEditLink = (item) => {
    setEditingLink(item);
    linkForm.setFieldsValue({
      type: item.type,
      kse_company_id: item.kse_company_id,
    });
    setIsLinkModalOpen(true);
  };

  const onDeleteLink = async (linkId) => {
    try {
      await removeCompanyOiKseLink({
        companyId: Number(id),
        linkId,
      }).unwrap();
      message.success("Связка удалена");
    } catch (e) {
      message.error(e?.data?.message || "Ошибка удаления связки");
    }
  };

  const onSaveLink = async () => {
    try {
      const values = await linkForm.validateFields();
      const payload = {
        companyId: Number(id),
        kse_company_id: Number(values.kse_company_id),
        type: values.type,
      };
      if (editingLink?.id) {
        await updateCompanyOiKseLink({
          ...payload,
          linkId: editingLink.id,
        }).unwrap();
        message.success("Связка обновлена");
      } else {
        await createCompanyOiKseLink(payload).unwrap();
        message.success("Связка добавлена");
      }
      setIsLinkModalOpen(false);
      setEditingLink(null);
      linkForm.resetFields();
    } catch (e) {
      if (e?.errorFields) return;
      message.error(e?.data?.message || "Ошибка сохранения связки");
    }
  };

  const cardTitle = (text, count) => (
    <Title level={5} style={{ margin: 0 }}>
      {text}
      <Text type="secondary" style={{ fontWeight: 400, marginLeft: 8 }}>
        {count || 0}
      </Text>
    </Title>
  );

  const usersCard = (
    <Card
      bordered={false}
      className="criclebox tablespace mb-24"
      title={cardTitle("Пользователи", usersData?.count)}
    >
        <Table
          columns={usersColumns}
          dataSource={users}
          className="ant-border-space"
          locale={{ emptyText: "Пусто" }}
          pagination={false}
        />
    </Card>
  );

  const reportsCard = (
    <Card
      bordered={false}
      className="criclebox tablespace mb-24"
      title={cardTitle("Отчеты", reportsData?.count)}
    >
        <Table
          columns={reportsColumns}
          dataSource={reports}
          className="ant-border-space"
          locale={{ emptyText: "Пусто" }}
          loading={reportsLoading}
          pagination={{
            current: reportsPage.current,
            pageSize: reportsPage.pageSize,
            total: reportsData?.count || 0,
            hideOnSinglePage: true,
            showSizeChanger: true,
            pageSizeOptions: [10, 20, 50],
            size: "small",
            locale: { items_per_page: " на странице" },
            onChange: (current, pageSize) =>
              setReportsPage({
                current: pageSize !== reportsPage.pageSize ? 1 : current,
                pageSize,
              }),
          }}
        />
    </Card>
  );

  const linksCard = (
    <Card
      bordered={false}
      className="criclebox tablespace mb-24"
      title={cardTitle("Связка OI/KSE", companyLinksData?.length)}
      extra={
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={onCreateLink}
          style={{ background: "#57b6c0", borderColor: "#57b6c0" }}
        >
          Добавить
        </Button>
      }
    >
        <Table
          columns={linksColumns}
          dataSource={(companyLinksData || []).map((item) => ({
            key: item.id,
            type: item.type === "listing" ? "Listing" : "OI",
            oi_company_id: item.oi_company_id,
            kse_company_id: item.kse_company_id,
            action: (
              <Space>
                <Button
                  type="primary"
                  icon={<FormOutlined />}
                  style={{ background: "#ffa940", borderColor: "#ffa940" }}
                  onClick={() => onEditLink(item)}
                >
                  Изменить
                </Button>
                <Popconfirm
                  title="Удалить связку?"
                  okText="Удалить"
                  cancelText="Отмена"
                  onConfirm={() => onDeleteLink(item.id)}
                >
                  <Button danger icon={<DeleteOutlined />}>
                    Удалить
                  </Button>
                </Popconfirm>
              </Space>
            ),
          }))}
          className="ant-border-space"
          locale={{ emptyText: "Пусто" }}
          pagination={false}
        />
        <Modal
          title={editingLink ? "Изменить связку" : "Добавить связку"}
          open={isLinkModalOpen}
          onOk={onSaveLink}
          onCancel={() => {
            setIsLinkModalOpen(false);
            setEditingLink(null);
            linkForm.resetFields();
          }}
          okText="Сохранить"
          cancelText="Отмена"
        >
          <Form form={linkForm} layout="vertical">
            <Form.Item
              label="Тип связки"
              name="type"
              rules={[{ required: true, message: "Выберите тип" }]}
            >
              <Select
                options={[
                  { value: "oi", label: "OI" },
                  { value: "listing", label: "Listing" },
                ]}
                placeholder="Выберите тип"
              />
            </Form.Item>
            <Form.Item
              label="ID эмитента (внешняя KSE)"
              name="kse_company_id"
              rules={[{ required: true, message: "Введите ID" }]}
            >
              <Input placeholder="Например: 173" />
            </Form.Item>
          </Form>
        </Modal>
    </Card>
  );
  const [editing, setEditing] = useState(false);
  return (
    <>
      {isSuccess && (
        <Card bordered={false} className="criclebox mb-24">
          <div className="user-head">
            <CompanyAvatar company={data} size={56} />
            <div className="user-head-info">
              <Title level={4} style={{ margin: 0 }}>
                {data.name}
              </Title>
              <Text type="secondary">
                {[
                  filled(data.activity),
                  filled(data.kod),
                  filled(data.inn) && !/^0+$/.test(data.inn) ? `ИНН ${data.inn}` : "",
                ]
                  .filter(Boolean)
                  .join(" · ") || "Вид деятельности не указан"}
              </Text>
              <Space size={6} style={{ marginTop: 6 }} wrap>
                {data.profile_status && <ProfileStatusTag value={data.profile_status} />}
                <CompanyDisclosureTags company={data} />
                {data.listing_category && (
                  <ListingCategoryTag value={data.listing_category} />
                )}
              </Space>
            </div>
            <Space wrap className="user-head-actions">
              <Button
                type="primary"
                icon={<EditOutlined />}
                style={{ background: "#57b6c0", borderColor: "#57b6c0" }}
                onClick={() => setEditing(true)}
              >
                Изменить
              </Button>
            </Space>
          </div>
        </Card>
      )}
      {isSuccess && (
        <>
          <AboutCompany data={data} />
          <Row gutter={[24, 0]} className="user-cards">
            <Col xs={24} lg={12}>
              {usersCard}
            </Col>
            <Col xs={24} lg={12}>
              {reportsCard}
            </Col>
          </Row>
          {linksCard}
        </>
      )}
      {isSuccess && (
        <CompanyFormDrawer
          open={editing}
          mode="upd"
          companyId={data.id}
          onClose={() => setEditing(false)}
          onSaved={() => setEditing(false)}
        />
      )}
    </>
  );
};

export default CompanyView;
