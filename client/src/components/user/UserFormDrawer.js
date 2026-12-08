import { useEffect, useRef } from "react";
import {
  Button,
  Col,
  Divider,
  Drawer,
  Form,
  Input,
  Row,
  Select,
  Space,
  Spin,
  Switch,
  Typography,
  message,
} from "antd";
import { BulbOutlined } from "@ant-design/icons";
import { useGetCompaniesForOptionQuery } from "../../store/services/company-service";
import { useGetAllRolesQuery } from "../../store/services/role-service";
import {
  useCreateUserMutation,
  useGetUserByIdQuery,
  useLazyCheckLoginQuery,
  useUpdateUserMutation,
} from "../../store/services/user-service";
import { filled, showTempPassword } from "./userUi";

const { Text } = Typography;

const randomFrom = (chars, length) =>
  Array.from(
    { length },
    () => chars[Math.floor(Math.random() * chars.length)]
  ).join("");
const generateLogin = () =>
  randomFrom("ABCDEFGHIJKLMNOPQRSTUVWXYZ", 8);
const generatePassword = () =>
  randomFrom(
    "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789_",
    12
  );

const filterOption = (input, option) =>
  (option?.label ?? "").toLowerCase().includes(input.toLowerCase());

const sectionTitle = (text) => (
  <Divider orientation="left" plain style={{ margin: "4px 0 12px" }}>
    <Text type="secondary" style={{ fontSize: 12 }}>
      {text}
    </Text>
  </Divider>
);

// Добавление и редактирование пользователя в выдвижной панели
// mode: "add" | "upd"; userId — для редактирования; companyId — компания по умолчанию
const UserFormDrawer = ({ open, mode, userId, companyId, onClose, onSaved }) => {
  const [form] = Form.useForm();
  const isAdd = mode === "add";
  const generated = Form.useWatch("generatePassword", form);

  const { data: companies, isLoading: companiesLoading } =
    useGetCompaniesForOptionQuery("", { skip: !open });
  const { data: roles } = useGetAllRolesQuery(undefined, { skip: !open });
  const { data: user, isFetching: userLoading } = useGetUserByIdQuery(userId, {
    skip: !open || isAdd || !userId,
  });
  const [checkLogin] = useLazyCheckLoginQuery();
  const [createUser, { isLoading: creating }] = useCreateUserMutation();
  const [updateUser, { isLoading: updating }] = useUpdateUserMutation();
  const loginCheck = useRef({ value: null, promise: null });

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    if (isAdd) {
      const userRole = roles?.find((r) => /пользоват|эмитент/i.test(r.label));
      form.setFieldsValue({
        companyId: companyId ? Number(companyId) : undefined,
        roleId: userRole?.value,
        generatePassword: true,
      });
    } else if (user) {
      form.setFieldsValue({
        companyId: user.companyId,
        roleId: user.roles?.[0]?.id,
        login: user.login,
        firstName: filled(user.firstName),
        lastName: filled(user.lastName),
        inn: filled(user.inn),
      });
    }
  }, [open, isAdd, user, roles, companyId, form]);

  // Логин проверяется на сервере; повторный запрос для того же значения не нужен
  const validateLogin = async (_, value) => {
    const login = String(value ?? "").trim();
    if (!login || !isAdd) return;
    if (!/^[A-Za-z0-9_.-]{3,50}$/.test(login)) {
      throw new Error("Латинские буквы, цифры, точка, дефис, подчёркивание — от 3 символов");
    }
    // Ждём паузу в наборе, чтобы не проверять каждую букву
    await new Promise((resolve) => setTimeout(resolve, 400));
    if (String(form.getFieldValue("login") ?? "").trim() !== login) return;
    if (loginCheck.current.value !== login) {
      loginCheck.current = {
        value: login,
        promise: checkLogin({ login }).unwrap(),
      };
    }
    const result = await loginCheck.current.promise.catch(() => null);
    if (result && !result.available) throw new Error("Этот логин уже занят");
  };

  const onFinish = async (values) => {
    const payload = {
      companyId: values.companyId,
      roleId: values.roleId,
      firstName: values.firstName?.trim(),
      lastName: values.lastName?.trim(),
      inn: values.inn?.trim(),
    };
    try {
      if (isAdd) {
        const result = await createUser({
          ...payload,
          login: values.login.trim(),
          ...(values.generatePassword ? {} : { password: values.password }),
        }).unwrap();
        if (result.password) {
          showTempPassword(result, { title: "Пользователь создан" });
        } else {
          message.success(`Пользователь ${values.login.trim()} создан`);
        }
        onSaved?.(result);
      } else {
        await updateUser({ ...payload, id: userId }).unwrap();
        message.success("Изменения сохранены");
        onSaved?.({ id: userId });
      }
    } catch (e) {
      // Ошибку показывает message-slice
    }
  };

  const generateButton = (field, generator) => (
    <Button
      icon={<BulbOutlined />}
      title="Сгенерировать"
      onClick={() => {
        form.setFieldsValue({ [field]: generator() });
        form.validateFields([field]).catch(() => {});
      }}
    />
  );

  return (
    <Drawer
      title={isAdd ? "Новый пользователь" : `Изменить ${user?.login || ""}`}
      open={open}
      onClose={onClose}
      width={Math.min(480, window.innerWidth)}
      destroyOnClose
      className="user-drawer"
      footer={
        <Space style={{ display: "flex", justifyContent: "flex-end" }}>
          <Button onClick={onClose}>Отмена</Button>
          <Button
            type="primary"
            style={{ background: "#57b6c0", borderColor: "#57b6c0" }}
            loading={creating || updating}
            onClick={() => form.submit()}
          >
            {isAdd ? "Создать" : "Сохранить"}
          </Button>
        </Space>
      }
    >
      <Spin spinning={!isAdd && userLoading}>
        <Form
          form={form}
          layout="vertical"
          requiredMark="optional"
          onFinish={onFinish}
          validateTrigger={["onChange", "onBlur"]}
        >
          {sectionTitle("Учётная запись")}
          <Form.Item
            name="companyId"
            label="Компания"
            rules={[{ required: true, message: "Выберите компанию" }]}
          >
            <Select
              showSearch
              placeholder="Начните вводить название"
              options={companies}
              loading={companiesLoading}
              filterOption={filterOption}
            />
          </Form.Item>
          <Form.Item
            name="roleId"
            label="Роль"
            rules={[{ required: true, message: "Выберите роль" }]}
          >
            <Select placeholder="Роль" options={roles} />
          </Form.Item>
          <Form.Item label="Логин" required={isAdd}>
            <Space.Compact style={{ width: "100%" }}>
              <Form.Item
                name="login"
                noStyle
                validateFirst
                rules={[
                  { required: isAdd, message: "Укажите логин", whitespace: true },
                  { validator: validateLogin },
                ]}
              >
                <Input
                  placeholder="AKMARAL"
                  disabled={!isAdd}
                  autoComplete="off"
                />
              </Form.Item>
              {isAdd && generateButton("login", generateLogin)}
            </Space.Compact>
          </Form.Item>
          {!isAdd && (
            <Text type="secondary" style={{ display: "block", marginTop: -16, marginBottom: 16, fontSize: 12 }}>
              Логин не меняется. Пароль сбрасывается в профиле пользователя.
            </Text>
          )}

          {isAdd && (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                <Form.Item name="generatePassword" valuePropName="checked" noStyle>
                  <Switch size="small" id="user-generate-password" />
                </Form.Item>
                <label htmlFor="user-generate-password">
                  Сгенерировать временный пароль
                </label>
              </div>
              {generated ? (
                <Text type="secondary" style={{ display: "block", marginBottom: 16, fontSize: 12 }}>
                  Пароль покажем один раз после создания. Пользователь сменит
                  его при первом входе.
                </Text>
              ) : (
                <Form.Item label="Пароль" required>
                  <Space.Compact style={{ width: "100%" }}>
                    <Form.Item
                      name="password"
                      noStyle
                      rules={[
                        { required: true, message: "Укажите пароль" },
                        { min: 8, message: "Не короче 8 символов" },
                      ]}
                    >
                      <Input placeholder="Не короче 8 символов" autoComplete="new-password" />
                    </Form.Item>
                    {generateButton("password", generatePassword)}
                  </Space.Compact>
                </Form.Item>
              )}
            </>
          )}

          {sectionTitle("Личные данные")}
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                name="lastName"
                label="Фамилия"
                rules={[{ required: true, message: "Укажите фамилию", whitespace: true }]}
              >
                <Input placeholder="Асанов" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="firstName"
                label="Имя"
                rules={[{ required: true, message: "Укажите имя", whitespace: true }]}
              >
                <Input placeholder="Бакыт" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            name="inn"
            label="ИНН"
            rules={[
              { required: true, message: "Укажите ИНН", whitespace: true },
              { pattern: /^\s*\d{14}\s*$/, message: "ИНН — 14 цифр" },
            ]}
          >
            <Input placeholder="14 цифр" inputMode="numeric" maxLength={14} />
          </Form.Item>
        </Form>
      </Spin>
    </Drawer>
  );
};

export default UserFormDrawer;
