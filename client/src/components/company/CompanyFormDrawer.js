import { useEffect, useState } from "react";
import {
  AutoComplete,
  Button,
  Checkbox,
  Col,
  Divider,
  Drawer,
  Form,
  Input,
  Row,
  Space,
  Spin,
  Typography,
  message,
} from "antd";
import {
  useCreateCompanyMutation,
  useGetCompanyByIdQuery,
  useUpdateCompanyMutation,
} from "../../store/services/company-service";
import { filled } from "../user/userUi";

const { Text } = Typography;

const FIELDS = [
  "name",
  "opforma",
  "kod",
  "inn",
  "activity",
  "phone_number",
  "email",
  "address",
  "director",
  "position",
  "accounting",
];

const LEGAL_FORMS = [
  "Открытое акционерное общество",
  "Закрытое акционерное общество",
  "Общество с ограниченной ответственностью",
  "Акционерное общество",
  "Государственное предприятие",
].map((value) => ({ value }));

const POSITIONS = [
  "Председатель правления",
  "Генеральный директор",
  "Директор",
  "Президент",
].map((value) => ({ value }));

const autoFilter = (input, option) =>
  option.value.toLowerCase().includes(input.toLowerCase());

const sectionTitle = (text) => (
  <Divider orientation="left" plain style={{ margin: "4px 0 12px" }}>
    <Text type="secondary" style={{ fontSize: 12 }}>
      {text}
    </Text>
  </Divider>
);

// Добавление и редактирование компании в выдвижной панели
// mode: "add" | "upd"; companyId — для редактирования
const CompanyFormDrawer = ({ open, mode, companyId, onClose, onSaved }) => {
  const [form] = Form.useForm();
  const isAdd = mode === "add";
  const [addUser, setAddUser] = useState(false);

  const { data: company, isFetching } = useGetCompanyByIdQuery(companyId, {
    skip: !open || isAdd || !companyId,
  });
  const [createCompany, { isLoading: creating }] = useCreateCompanyMutation();
  const [updateCompany, { isLoading: updating }] = useUpdateCompanyMutation();

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    setAddUser(false);
    if (!isAdd && company) {
      const values = {};
      FIELDS.forEach((field) => {
        const value = filled(company[field]);
        // ИНН из одних нулей — заглушка, показываем пустое поле
        values[field] = field === "inn" && /^0+$/.test(value) ? "" : value;
      });
      form.setFieldsValue(values);
    }
  }, [open, isAdd, company, form]);

  const onFinish = async (values) => {
    const payload = {};
    FIELDS.forEach((field) => {
      payload[field] = String(values[field] ?? "").trim();
    });
    try {
      if (isAdd) {
        const result = await createCompany(payload).unwrap();
        message.success(`Компания ${payload.name} добавлена`);
        onSaved?.(result, { addUser });
      } else {
        await updateCompany({ ...payload, id: companyId }).unwrap();
        message.success("Изменения сохранены");
        onSaved?.({ id: companyId }, {});
      }
    } catch (e) {
      // Ошибку показывает message-slice
    }
  };

  return (
    <Drawer
      title={isAdd ? "Новая компания" : "Изменить компанию"}
      open={open}
      onClose={onClose}
      width={Math.min(560, window.innerWidth)}
      destroyOnClose
      footer={
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {isAdd && (
            <Checkbox
              checked={addUser}
              onChange={(e) => setAddUser(e.target.checked)}
            >
              Сразу добавить пользователя
            </Checkbox>
          )}
          <Space style={{ marginLeft: "auto" }}>
            <Button onClick={onClose}>Отмена</Button>
            <Button
              type="primary"
              style={{ background: "#57b6c0", borderColor: "#57b6c0" }}
              loading={creating || updating}
              onClick={() => form.submit()}
            >
              {isAdd ? "Добавить" : "Сохранить"}
            </Button>
          </Space>
        </div>
      }
    >
      <Spin spinning={!isAdd && isFetching}>
        <Form
          form={form}
          layout="vertical"
          requiredMark="optional"
          onFinish={onFinish}
        >
          {sectionTitle("Основное")}
          <Form.Item
            name="name"
            label="Название"
            rules={[{ required: true, message: "Укажите название", whitespace: true }]}
          >
            <Input placeholder='ОАО "Ак-Марал"' />
          </Form.Item>
          <Row gutter={12}>
            <Col xs={24} sm={14}>
              <Form.Item name="opforma" label="Организационно-правовая форма">
                <AutoComplete
                  options={LEGAL_FORMS}
                  filterOption={autoFilter}
                  placeholder="Выберите или введите"
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={10}>
              <Form.Item
                name="kod"
                label="Код на бирже"
                tooltip="Код компании в системе торгов, например KSE00000"
              >
                <Input placeholder="AKMARAL" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col xs={24} sm={10}>
              <Form.Item
                name="inn"
                label="ИНН"
                rules={[{ pattern: /^\s*\d{14}\s*$/, message: "ИНН — 14 цифр" }]}
              >
                <Input placeholder="14 цифр" inputMode="numeric" maxLength={14} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={14}>
              <Form.Item name="activity" label="Вид деятельности">
                <Input placeholder="Деятельность на рынке ценных бумаг" />
              </Form.Item>
            </Col>
          </Row>

          {sectionTitle("Контакты")}
          <Row gutter={12}>
            <Col xs={24} sm={10}>
              <Form.Item name="phone_number" label="Телефон">
                <Input placeholder="+996 312 311 484" inputMode="tel" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={14}>
              <Form.Item
                name="email"
                label="Почта"
                rules={[{ type: "email", message: "Проверьте адрес почты" }]}
              >
                <Input placeholder="office@company.kg" inputMode="email" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="address" label="Адрес">
            <Input placeholder="г. Бишкек, ул. Московская, 172" />
          </Form.Item>

          {sectionTitle("Руководство")}
          <Row gutter={12}>
            <Col xs={24} sm={14}>
              <Form.Item name="director" label="Руководитель">
                <Input placeholder="Фамилия И.О." />
              </Form.Item>
            </Col>
            <Col xs={24} sm={10}>
              <Form.Item name="position" label="Должность">
                <AutoComplete
                  options={POSITIONS}
                  filterOption={autoFilter}
                  placeholder="Директор"
                />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="accounting" label="Главный бухгалтер">
            <Input placeholder="Фамилия И.О." />
          </Form.Item>
        </Form>
      </Spin>
    </Drawer>
  );
};

export default CompanyFormDrawer;
