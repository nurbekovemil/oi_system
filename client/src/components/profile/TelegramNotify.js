import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Popconfirm,
  Space,
  Spin,
  Typography,
  notification,
} from "antd";
import { SendOutlined, DisconnectOutlined } from "@ant-design/icons";
import moment from "moment";
import {
  useCreateTelegramLinkMutation,
  useGetTelegramStatusQuery,
  useSendTelegramTestMutation,
  useUnlinkTelegramMutation,
} from "../../store/services/telegram-service";

const { Title, Text, Paragraph } = Typography;

const errorText = (error, fallback) =>
  (typeof error?.data?.message === "string" && error.data.message) || fallback;

// Подключение уведомлений о новых документах в Telegram (ADMIN/MODERATOR).
// «Подключить» выдаёт одноразовую ссылку t.me/<бот>?start=<токен>; пока
// пользователь не нажмёт Start в боте, статус опрашивается раз в 3 секунды.
const TelegramNotify = ({ btnStyle }) => {
  const [pending, setPending] = useState(null); // { url, expires }

  const { data: status, isLoading } = useGetTelegramStatusQuery(undefined, {
    pollingInterval: pending ? 3000 : 0,
  });
  const [createLink, { isLoading: isCreating }] =
    useCreateTelegramLinkMutation();
  const [unlink, { isLoading: isUnlinking }] = useUnlinkTelegramMutation();
  const [sendTest, { isLoading: isTesting }] = useSendTelegramTestMutation();

  useEffect(() => {
    if (pending && status?.linked) {
      setPending(null);
      notification.success({ message: "Telegram подключён" });
    }
  }, [pending, status?.linked]);

  // Ссылка живёт 15 минут — после этого перестаём ждать.
  useEffect(() => {
    if (!pending) return;
    const ms = new Date(pending.expires).getTime() - Date.now();
    const timer = setTimeout(() => setPending(null), Math.max(ms, 0));
    return () => clearTimeout(timer);
  }, [pending]);

  const connectHandler = async () => {
    // Окно открываем сразу по клику, иначе браузер заблокирует всплывающее окно.
    const tab = window.open("", "_blank");
    try {
      const link = await createLink().unwrap();
      if (tab) tab.location.href = link.url;
      setPending(link);
    } catch (error) {
      if (tab) tab.close();
      notification.error({
        message: errorText(error, "Не удалось получить ссылку"),
      });
    }
  };

  const unlinkHandler = async () => {
    try {
      await unlink().unwrap();
      notification.success({ message: "Уведомления отключены" });
    } catch (error) {
      notification.error({ message: errorText(error, "Не удалось отключить") });
    }
  };

  const testHandler = async () => {
    try {
      await sendTest().unwrap();
      notification.success({ message: "Тестовое сообщение отправлено" });
    } catch (error) {
      notification.error({
        message: errorText(error, "Не удалось отправить сообщение"),
      });
    }
  };

  const renderBody = () => {
    if (isLoading) return <Spin />;
    if (!status?.enabled) {
      return (
        <Alert
          type="warning"
          showIcon
          message="Telegram-бот не настроен на сервере"
        />
      );
    }
    if (status.linked) {
      const who = status.username ? `@${status.username}` : status.firstName;
      return (
        <>
          <Paragraph>
            <Text type="success">Подключено</Text>
            {who && (
              <>
                : <Text strong>{who}</Text>
              </>
            )}
            {status.linkedAt && (
              <Text type="secondary">
                {" "}
                с {moment(status.linkedAt).format("DD.MM.YYYY")}
              </Text>
            )}
          </Paragraph>
          <Paragraph type="secondary">
            Сюда приходят уведомления о новых документах, отправленных
            эмитентами.
          </Paragraph>
          <Space wrap>
            <Button
              icon={<SendOutlined />}
              loading={isTesting}
              onClick={testHandler}
            >
              Проверить
            </Button>
            <Popconfirm
              title="Отключить уведомления в Telegram?"
              okText="Отключить"
              cancelText="Отмена"
              onConfirm={unlinkHandler}
            >
              <Button danger icon={<DisconnectOutlined />} loading={isUnlinking}>
                Отключить
              </Button>
            </Popconfirm>
          </Space>
        </>
      );
    }
    return (
      <>
        <Paragraph type="secondary">
          Получайте сообщение в Telegram, когда эмитент отправляет новый
          документ.
        </Paragraph>
        {pending && (
          <Alert
            style={{ marginBottom: 16 }}
            type="info"
            showIcon
            icon={<Spin size="small" />}
            message="Нажмите «Start» в открывшемся чате с ботом"
            description={
              <>
                Если Telegram не открылся,{" "}
                <a href={pending.url} target="_blank" rel="noreferrer">
                  перейдите по ссылке
                </a>
                . Ссылка действует 15 минут.
              </>
            }
          />
        )}
        <Button
          type="primary"
          icon={<SendOutlined />}
          loading={isCreating}
          onClick={connectHandler}
          style={btnStyle}
        >
          {pending ? "Получить новую ссылку" : "Подключить Telegram"}
        </Button>
      </>
    );
  };

  return (
    <Card
      bordered={false}
      className="criclebox"
      style={{ marginTop: 24 }}
      title={<Title level={5}>Уведомления в Telegram</Title>}
    >
      {renderBody()}
    </Card>
  );
};

export default TelegramNotify;
