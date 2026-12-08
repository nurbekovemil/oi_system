import { SaveOutlined } from "@ant-design/icons";
import { Card, Col, Input, Row, Typography, Form, Button } from "antd";
import React from "react";
import { useChangePasswordMutation } from "../../store/services/auth-service";
import { useLocation } from "react-router-dom";

const { Title, Text } = Typography;

// Требования совпадают с серверными (server/src/auth/password-policy.ts)
const passwordRules = [
  { required: true, message: "Введите новый пароль" },
  { min: 8, message: "Пароль должен содержать не менее 8 символов" },
  { max: 128, message: "Пароль должен быть не длиннее 128 символов" },
  {
    pattern: /^\S+$/,
    message: "Пароль не должен содержать пробелы",
  },
  {
    validator: (_, value) =>
      !value || (/[A-Za-zА-Яа-яЁё]/.test(value) && /\d/.test(value))
        ? Promise.resolve()
        : Promise.reject(new Error("Пароль должен содержать буквы и цифры")),
  },
];

// bare — только форма, без карточки (для модального окна)
const ChangeUserPass = ({ btnStyle, title, description, onSuccess, bare }) => {
  let { pathname } = useLocation();
  const [accessForm] = Form.useForm();
  const cols =
    bare || pathname == "/dashboard/profile"
      ? { span: 24 }
      : { span: 8, xs: 24, sm: 24, md: 8, lg: 8, xxl: 8 };
  const [changePassword, { isLoading }] = useChangePasswordMutation();
  const updateAccessHandler = async ({ currentPassword, newPassword }) => {
    try {
      await changePassword({ currentPassword, newPassword }).unwrap();
      accessForm.resetFields();
      onSuccess?.();
    } catch (e) {
      // Сообщение об ошибке показывает message-slice
    }
  };
  const form = (
      <Form
        layout="vertical"
        className="row-col"
        onFinish={updateAccessHandler}
        form={accessForm}
        autoComplete="off"
      >
        <Row justify={"end"} gutter={16}>
          {description && (
            <Col span={24} style={{ marginBottom: "10px" }}>
              <Text type="secondary">{description}</Text>
            </Col>
          )}
          <Col {...cols}>
            <Form.Item
              name="currentPassword"
              label="Текущий пароль"
              rules={[{ required: true, message: "Введите текущий пароль" }]}
            >
              <Input.Password
                placeholder="Текущий пароль"
                autoComplete="current-password"
              />
            </Form.Item>
          </Col>
          <Col {...cols}>
            <Form.Item
              name="newPassword"
              label="Новый пароль"
              rules={passwordRules}
              hasFeedback
            >
              <Input.Password
                placeholder="Не менее 8 символов, буквы и цифры"
                autoComplete="new-password"
              />
            </Form.Item>
          </Col>
          <Col {...cols}>
            <Form.Item
              name="repeatPassword"
              label="Повторите новый пароль"
              dependencies={["newPassword"]}
              hasFeedback
              rules={[
                { required: true, message: "Повторите новый пароль" },
                ({ getFieldValue }) => ({
                  validator: (_, value) =>
                    !value || getFieldValue("newPassword") === value
                      ? Promise.resolve()
                      : Promise.reject(new Error("Пароли не совпадают")),
                }),
              ]}
            >
              <Input.Password
                placeholder="Новый пароль ещё раз"
                autoComplete="new-password"
              />
            </Form.Item>
          </Col>
          <Col span={bare ? 24 : undefined}>
            <Form.Item style={bare ? { marginBottom: 0 } : undefined}>
              <Button
                type="primary"
                htmlType="submit"
                loading={isLoading}
                icon={<SaveOutlined />}
                block={bare}
                style={{
                  ...btnStyle,
                }}
              >
                {bare ? "Сохранить новый пароль" : "Сохранить"}
              </Button>
            </Form.Item>
          </Col>
        </Row>
      </Form>
  );

  if (bare) return form;
  return (
    <Card
      bordered={false}
      className="criclebox"
      title={<Title level={5}>{title || "Сменить пароль"}</Title>}
    >
      {form}
    </Card>
  );
};

export default ChangeUserPass;
