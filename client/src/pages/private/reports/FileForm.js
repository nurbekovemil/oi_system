import { useEffect } from "react";
import {
  Button,
  Card,
  Col,
  DatePicker,
  Form,
  Row,
  Select,
  Space,
  Spin,
  Typography,
  Upload,
} from "antd";
import { SaveOutlined, UploadOutlined } from "@ant-design/icons";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import moment from "moment";
import { useGetCompaniesForOptionQuery } from "../../../store/services/company-service";
import {
  useGetReportByIdQuery,
  useSaveFileReportMutation,
} from "../../../store/services/report-service";
import {
  FILE_REPORT_EXTENSIONS,
  FILE_REPORT_TITLE,
  isFileReport,
  isStaffUser,
} from "../../../utils/fileReport";
import { formatFileLabel } from "../../../utils/formatDisplayValue";

const { Title } = Typography;

// через класс или id не работает стили так как шаблон стили загружает динамически
const btnStyle = {
  background: "#57b6c0",
  borderColor: "#57b6c0",
};

const ACCEPTED_STATUS_ID = 4;
const MAX_FILE_MB = 20;

const periodOptions = [
  { value: 1, label: "1 квартал" },
  { value: 2, label: "2 квартал" },
  { value: 3, label: "3 квартал" },
  { value: 4, label: "4 квартал" },
  { value: 5, label: "Годовой отчет" },
];

const yearOptions = () => {
  const current = new Date().getFullYear();
  return Array.from({ length: current - 2000 + 1 }, (_, i) => ({
    value: current - i,
    label: String(current - i),
  }));
};

const validateFile = (_, fileList) => {
  const file = fileList?.[0];
  if (!file) return Promise.resolve();
  const ext = file.name.split(".").pop().toLowerCase();
  if (!FILE_REPORT_EXTENSIONS.includes(ext)) {
    return Promise.reject(new Error("Загрузите файл PDF или Word"));
  }
  if (file.size > MAX_FILE_MB * 1024 * 1024) {
    return Promise.reject(
      new Error(`Файл не должен превышать ${MAX_FILE_MB} МБ`)
    );
  }
  return Promise.resolve();
};

// «Приложение 2-1 (Файл)»: загрузка и изменение, только админ и модератор
const FileReportForm = () => {
  const { reportId } = useParams();
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const { user } = useSelector((state) => state.auth);
  const isStaff = isStaffUser(user);

  const { data: companies } = useGetCompaniesForOptionQuery(undefined, {
    skip: !isStaff,
  });
  const { data: report, isFetching } = useGetReportByIdQuery(reportId, {
    skip: !isStaff || !reportId,
    refetchOnMountOrArgChange: true,
  });
  const [saveFileReport, { isLoading: isSaving }] = useSaveFileReportMutation();

  useEffect(() => {
    if (!report || !isFileReport(report.content)) return;
    const { period, year, publication_date } = report.content;
    form.setFieldsValue({
      companyId: report.companyId,
      period,
      year,
      publicationDate: moment(publication_date, "YYYY-MM-DD"),
    });
  }, [report, form]);

  if (!isStaff || (report && !isFileReport(report.content))) {
    return <Navigate to="/dashboard/reports" replace />;
  }

  const currentFile = report?.content?.report_file?.[0];
  const isAccepted = report?.statusId === ACCEPTED_STATUS_ID;

  const onFinish = async ({ companyId, period, year, publicationDate, file }) => {
    const body = new FormData();
    body.append("companyId", companyId);
    body.append("period", period);
    body.append("year", year);
    body.append("publicationDate", publicationDate.format("YYYY-MM-DD"));
    if (file?.[0]) body.append("file", file[0].originFileObj);
    try {
      const { id } = await saveFileReport({ reportId, body }).unwrap();
      // Публикация — подписью сотрудника биржи, тогда же создаётся квитанция
      navigate(isAccepted ? "/dashboard/reports" : `/dashboard/eds/${id}`);
    } catch {
      // ошибку показывает message-slice
    }
  };

  return (
    <Card
      bordered={false}
      className="criclebox mb-24"
      title={<Title level={4}>{FILE_REPORT_TITLE}</Title>}
    >
      <Spin spinning={isFetching}>
        <Form
          form={form}
          layout="vertical"
          className="file-report-form"
          onFinish={onFinish}
          initialValues={{ publicationDate: moment() }}
        >
          <Row gutter={16}>
            <Col span={24}>
              <Form.Item
                name="companyId"
                label="Эмитент"
                rules={[{ required: true, message: "Выберите эмитента" }]}
              >
                <Select
                  showSearch
                  placeholder="Выберите из списка"
                  options={companies}
                  optionFilterProp="label"
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item
                name="publicationDate"
                label="Дата публикации"
                rules={[{ required: true, message: "Укажите дату публикации" }]}
              >
                <DatePicker
                  style={{ width: "100%" }}
                  format="DD.MM.YYYY"
                  disabledDate={(date) => date && date > moment().endOf("day")}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item
                name="period"
                label="Квартал"
                rules={[{ required: true, message: "Выберите квартал" }]}
              >
                <Select placeholder="Выберите квартал" options={periodOptions} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item
                name="year"
                label="Год"
                rules={[{ required: true, message: "Выберите год" }]}
              >
                <Select
                  showSearch
                  placeholder="Выберите год"
                  options={yearOptions()}
                  optionFilterProp="label"
                />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item
                name="file"
                label="Файл (PDF или Word)"
                valuePropName="fileList"
                getValueFromEvent={(e) => e?.fileList ?? []}
                extra={
                  currentFile && (
                    <>
                      Сейчас:{" "}
                      <a
                        href={currentFile.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {formatFileLabel(currentFile.name)}
                      </a>
                      . Новый файл заменит его.
                    </>
                  )
                }
                rules={[
                  { required: !reportId, message: "Прикрепите файл" },
                  { validator: validateFile },
                ]}
              >
                <Upload
                  maxCount={1}
                  accept=".pdf,.doc,.docx"
                  beforeUpload={() => false}
                >
                  <Button icon={<UploadOutlined />}>Выбрать файл</Button>
                </Upload>
              </Form.Item>
            </Col>
          </Row>
          <Space>
            <Button onClick={() => navigate("/dashboard/reports")}>Назад</Button>
            <Button
              type="primary"
              htmlType="submit"
              icon={<SaveOutlined />}
              loading={isSaving}
              style={btnStyle}
            >
              {isAccepted ? "Сохранить" : "Сохранить и подписать"}
            </Button>
          </Space>
        </Form>
      </Spin>
    </Card>
  );
};

export default FileReportForm;
