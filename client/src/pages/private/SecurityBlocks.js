import { Link } from "react-router-dom";
import {
  Alert,
  Button,
  Card,
  Popconfirm,
  Table,
  Typography,
  message,
} from "antd";
import { ReloadOutlined, UnlockOutlined } from "@ant-design/icons";
import moment from "moment";
import {
  useGetSecurityBlocksQuery,
  useUnblockMutation,
} from "../../store/services/audit-service";

const { Title, Text } = Typography;

const untilText = (value) => {
  const date = moment(value);
  const minutes = Math.max(1, Math.ceil(date.diff(moment(), "seconds") / 60));
  return (
    <>
      <div>до {date.format("HH:mm:ss")}</div>
      <Text type="secondary" style={{ fontSize: 12 }}>
        ещё ~{minutes} мин.
      </Text>
    </>
  );
};

const UserCell = ({ user }) => (
  <>
    <Link to={`/dashboard/users/view/${user.id}`}>{user.login}</Link>
    {user.name && <div style={{ fontSize: 12 }}>{user.name}</div>}
    {user.companyName && (
      <Text type="secondary" style={{ fontSize: 12 }}>
        {user.companyName}
      </Text>
    )}
  </>
);

// Блокировки: учётки, где слишком много раз ввели неверный пароль.
// Администратор может снять блокировку досрочно. Лимиты запросов — на внешнем nginx-прокси.
function SecurityBlocks() {
  const { data, isFetching, refetch } = useGetSecurityBlocksQuery(undefined, {
    pollingInterval: 15000,
  });
  const [unblock, { isLoading }] = useUnblockMutation();

  const release = async (body, label) => {
    try {
      await unblock(body).unwrap();
      message.success(`Ограничение снято: ${label}`);
      refetch();
    } catch (error) {
      message.error(error?.data?.message || "Не удалось снять ограничение");
    }
  };

  const accountColumns = [
    {
      title: "Пользователь",
      key: "user",
      render: (_, row) => <UserCell user={row} />,
    },
    {
      title: "Неудачных попыток",
      dataIndex: "failedLoginAttempts",
      key: "failedLoginAttempts",
      width: 170,
    },
    {
      title: "Заблокирован",
      dataIndex: "lockedUntil",
      key: "lockedUntil",
      width: 150,
      render: untilText,
    },
    {
      title: "",
      key: "action",
      width: 150,
      render: (_, row) => (
        <Popconfirm
          title="Разблокировать учётную запись?"
          okText="Разблокировать"
          cancelText="Отмена"
          onConfirm={() => release({ type: "account", userId: row.id }, row.login)}
        >
          <Button size="small" icon={<UnlockOutlined />} loading={isLoading}>
            Разблокировать
          </Button>
        </Popconfirm>
      ),
    },
  ];

  return (
    <>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="Блокировка снимается сама по истечении времени. Снимайте досрочно, только если убедились, что это не подбор пароля: например, пользователь просто ошибся паролем."
      />
      <Card
        bordered={false}
        className="criclebox tablespace mb-24"
        title={<Title level={4}>Заблокированные учётные записи</Title>}
        extra={
          <Button icon={<ReloadOutlined />} onClick={refetch} loading={isFetching}>
            Обновить
          </Button>
        }
      >
        <Table
          rowKey="id"
          columns={accountColumns}
          dataSource={data?.lockedAccounts || []}
          loading={isFetching && !data}
          pagination={false}
          locale={{ emptyText: "Заблокированных учётных записей нет" }}
        />
      </Card>
    </>
  );
}

export default SecurityBlocks;
