import React, { useEffect } from "react";
import { Alert, Button, Modal, Typography } from "antd";
import {
  LockOutlined,
  LogoutOutlined,
  SafetyCertificateOutlined,
} from "@ant-design/icons";
import ChangeUserPass from "../../components/profile/ChangeUserPass";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { useLazyLogoutQuery } from "../../store/services/auth-service";
import { logout as logoutAction } from "../../store/slices/auth-slice";
import { resetTokenSession } from "../../features/auth/tokenHardware";

const { Title, Text } = Typography;

const btnStyle = {
  background: "#57b6c0",
  borderColor: "#57b6c0",
};

const reasonText = (user) =>
  user?.changePassReason === "expired"
    ? `Пароль нужно менять каждые ${
        user?.passwordMaxAgeDays || 30
      } дней. Срок действия вашего пароля истёк — придумайте новый, чтобы продолжить работу.`
    : "Вы вошли с временным паролем. Чтобы продолжить работу, придумайте собственный пароль. В поле «Текущий пароль» введите временный пароль.";

const securityTips = (days) => [
  "Не используйте личные данные и пароли от других сайтов.",
  "Никому не сообщайте пароль — биржа его не запрашивает.",
  `Пароль нужно менять каждые ${days} дней.`,
];

// Обязательная смена пароля: пока пароль не сменён, остальные страницы недоступны,
// поэтому окно нельзя закрыть — только сменить пароль или выйти
const ChangeDefaultPass = () => {
  const { user } = useSelector((state) => state.auth);
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [logout] = useLazyLogoutQuery();

  useEffect(() => {
    if (!user?.changePass) {
      navigate("/dashboard/reports");
    }
  }, [user]);

  const logoutHandler = () => {
    logout();
    dispatch(logoutAction());
    resetTokenSession();
  };

  return (
    <Modal
      open={Boolean(user?.changePass)}
      closable={false}
      maskClosable={false}
      keyboard={false}
      centered
      width={520}
      title={
        <Title level={5} style={{ margin: 0 }}>
          <LockOutlined style={{ color: "#57b6c0", marginRight: 8 }} />
          Придумайте новый пароль
        </Title>
      }
      footer={
        <Button type="link" icon={<LogoutOutlined />} onClick={logoutHandler}>
          Выйти из системы
        </Button>
      }
    >
      <Alert
        type={user?.changePassReason === "expired" ? "warning" : "info"}
        showIcon
        message={reasonText(user)}
        style={{ marginBottom: 16 }}
      />

      <ChangeUserPass bare btnStyle={btnStyle} />

      <div
        style={{
          marginTop: 20,
          padding: "12px 16px",
          background: "#f6fbfc",
          border: "1px solid #d6eef1",
          borderRadius: 8,
        }}
      >
        <Text strong>
          <SafetyCertificateOutlined
            style={{ color: "#57b6c0", marginRight: 8 }}
          />
          Рекомендации по безопасности
        </Text>
        <ul style={{ margin: "8px 0 0", paddingLeft: 20 }}>
          {securityTips(user?.passwordMaxAgeDays || 30).map((tip) => (
            <li key={tip} style={{ marginBottom: 4 }}>
              <Text type="secondary" style={{ fontSize: 13 }}>
                {tip}
              </Text>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
};
export default ChangeDefaultPass;
