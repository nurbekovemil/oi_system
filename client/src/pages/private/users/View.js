import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  Button,
  Card,
  Col,
  Descriptions,
  Empty,
  List,
  Result,
  Row,
  Skeleton,
  Space,
  Tag,
  Typography,
} from "antd";
import {
  EditOutlined,
  KeyOutlined,
  UnlockOutlined,
} from "@ant-design/icons";
import moment from "moment";
import {
  useGetUserByIdQuery,
  useResetUserPassMutation,
  useUnlockUserMutation,
} from "../../../store/services/user-service";
import { useGetCompanyByIdQuery } from "../../../store/services/company-service";
import { useGetAuditLogsQuery } from "../../../store/services/audit-service";
import UserFormDrawer from "../../../components/user/UserFormDrawer";
import {
  RoleTag,
  StatusTag,
  UserAvatar,
  confirmResetPassword,
  confirmUnlock,
  filled,
  fullName,
} from "../../../components/user/userUi";

const { Title, Text } = Typography;

const STAFF = ["ADMIN", "MODERATOR"];

const orDash = (value) =>
  filled(value) || <Text type="secondary">не указано</Text>;

const RecentActions = ({ userId }) => {
  const { data, isFetching } = useGetAuditLogsQuery({
    page: 1,
    limit: 6,
    userId,
  });
  return (
    <Card
      bordered={false}
      className="criclebox mb-24"
      title={<Title level={5} style={{ margin: 0 }}>Последние действия</Title>}
      extra={<Link to="/dashboard/journal">Весь журнал</Link>}
    >
      {isFetching && !data ? (
        <Skeleton active paragraph={{ rows: 3 }} title={false} />
      ) : data?.rows?.length ? (
        <List
          size="small"
          dataSource={data.rows}
          renderItem={(log) => (
            <List.Item
              extra={
                <Text type="secondary" style={{ fontSize: 12, whiteSpace: "nowrap" }}>
                  {moment(log.createdAt).format("DD.MM.YYYY HH:mm")}
                </Text>
              }
            >
              <Space size={8} wrap>
                <span>{log.action}</span>
                {!log.success && <Tag color="error">отказ</Tag>}
              </Space>
            </List.Item>
          )}
        />
      ) : (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="Действий пока нет"
        />
      )}
    </Card>
  );
};

// Профиль пользователя: данные, состояние безопасности и быстрые действия
const UserView = () => {
  const { id } = useParams();
  const { user: me } = useSelector((state) => state.auth);
  const isStaff = me?.roles?.some((role) => STAFF.includes(role.title));
  const [editing, setEditing] = useState(false);

  const { data: user, isLoading, isError } = useGetUserByIdQuery(id);
  const { data: company } = useGetCompanyByIdQuery(user?.companyId, {
    skip: !user?.companyId,
  });
  const [resetUserPass, { isLoading: resetting }] = useResetUserPassMutation();
  const [unlockUser, { isLoading: unlocking }] = useUnlockUserMutation();

  if (isLoading) {
    return (
      <Card bordered={false} className="criclebox mb-24">
        <Skeleton avatar active paragraph={{ rows: 4 }} />
      </Card>
    );
  }
  if (isError || !user) {
    return (
      <Result
        status="404"
        title="Пользователь не найден"
        extra={
          <Link to="/dashboard/users">
            <Button>К списку пользователей</Button>
          </Link>
        }
      />
    );
  }

  const name = fullName(user);
  const passwordDate = user.passwordChangedAt && moment(user.passwordChangedAt);
  const locked = user.status === "locked";

  return (
    <div className="user-profile">
      <Card bordered={false} className="criclebox mb-24">
        <div className="user-head">
          <UserAvatar user={user} size={56} />
          <div className="user-head-info">
            <Title level={4} style={{ margin: 0 }}>
              {name || user.login}
            </Title>
            <Text type="secondary">
              {user.login}
              {company && (
                <>
                  {" · "}
                  <Link to={`/dashboard/companies/view/${company.id}`}>
                    {company.name}
                  </Link>
                </>
              )}
            </Text>
            <Space size={6} style={{ marginTop: 6 }} wrap>
              <RoleTag role={user.roles?.[0]} />
              <StatusTag user={user} />
            </Space>
          </div>
          {isStaff && (
            <Space wrap className="user-head-actions">
              {locked && (
                <Button
                  icon={<UnlockOutlined />}
                  loading={unlocking}
                  onClick={() => confirmUnlock(user, unlockUser)}
                >
                  Разблокировать
                </Button>
              )}
              <Button
                icon={<KeyOutlined />}
                loading={resetting}
                onClick={() => confirmResetPassword(user, resetUserPass)}
              >
                Сбросить пароль
              </Button>
              <Button
                type="primary"
                icon={<EditOutlined />}
                style={{ background: "#57b6c0", borderColor: "#57b6c0" }}
                onClick={() => setEditing(true)}
              >
                Изменить
              </Button>
            </Space>
          )}
        </div>
      </Card>

      <Row gutter={[24, 0]} className="user-cards">
        <Col xs={24} lg={isStaff ? 12 : 24}>
          <Card
            bordered={false}
            className="criclebox mb-24"
            title={<Title level={5} style={{ margin: 0 }}>Личные данные</Title>}
          >
            <Descriptions column={1} size="small" className="user-desc">
              <Descriptions.Item label="Фамилия">{orDash(user.lastName)}</Descriptions.Item>
              <Descriptions.Item label="Имя">{orDash(user.firstName)}</Descriptions.Item>
              <Descriptions.Item label="ИНН">{orDash(user.inn)}</Descriptions.Item>
              <Descriptions.Item label="Компания">
                {company ? (
                  <Link to={`/dashboard/companies/view/${company.id}`}>{company.name}</Link>
                ) : (
                  orDash(null)
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Логин">{user.login}</Descriptions.Item>
            </Descriptions>
          </Card>
        </Col>
        {isStaff && (
          <Col xs={24} lg={12}>
            <Card
              bordered={false}
              className="criclebox mb-24"
              title={<Title level={5} style={{ margin: 0 }}>Безопасность</Title>}
            >
              <Descriptions column={1} size="small" className="user-desc">
                <Descriptions.Item label="Статус">
                  <StatusTag user={user} />
                </Descriptions.Item>
                <Descriptions.Item label="Пароль сменён">
                  {passwordDate ? (
                    <>
                      {passwordDate.format("DD.MM.YYYY")}{" "}
                      <Text type="secondary" style={{ marginLeft: 4 }}>
                        ({passwordDate.fromNow()})
                      </Text>
                    </>
                  ) : (
                    orDash(null)
                  )}
                </Descriptions.Item>
                <Descriptions.Item label="Временный пароль">
                  {user.mustChangePassword ? "да, нужно сменить при входе" : "нет"}
                </Descriptions.Item>
                <Descriptions.Item label="Неудачных входов подряд">
                  {user.failedLoginAttempts ?? 0}
                </Descriptions.Item>
                {locked && (
                  <Descriptions.Item label="Заблокирован до">
                    <Text type="danger">
                      {moment(user.lockedUntil).format("DD.MM.YYYY HH:mm")}
                    </Text>
                  </Descriptions.Item>
                )}
              </Descriptions>
            </Card>
          </Col>
        )}
      </Row>

      {isStaff && <RecentActions userId={user.id} />}

      {isStaff && (
        <UserFormDrawer
          open={editing}
          mode="upd"
          userId={user.id}
          onClose={() => setEditing(false)}
          onSaved={() => setEditing(false)}
        />
      )}
    </div>
  );
};

export default UserView;
