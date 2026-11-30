import {
  Row,
  Col,
  Card,
  Form,
  Typography,
  Button,
  Space,
  Spin,
  Table,
  Avatar,
  Divider,
} from "antd";
import { useParams, useNavigate, Link } from "react-router-dom";
import {
  EditOutlined,
  FileTextOutlined,
  PrinterOutlined,
  SafetyCertificateOutlined,
} from "@ant-design/icons";
import { useEffect, useState, Fragment, useRef } from "react";
import {
  useGetReportTemplateQuery,
  useGetReportByIdQuery,
  useGetReportTypeByIdQuery,
  useLazyGetReportsQuery,
} from "../../../store/services/report-service";
import public_logo from "../../../assets/images/public_view_logo.png";
import kseMark from "../../../assets/images/oi_logo.png";
import ViewField from "../../../components/report/ViewField";
import { useSheetPagination } from "../../../hooks/useSheetPagination";
import { useReactToPrint } from "react-to-print";
const btnStyle = {
  background: "#57b6c0",
  borderColor: "#57b6c0",
};

const { Meta } = Card;
const { Title, Text } = Typography;
const currentYear = new Date().getFullYear();
const CopyrightText = (
  <Title
    level={5}
    type="secondary"
    style={{ padding: "16px", textAlign: "center" }}
  >
    Центр раскрытия информации ЗАО "Кыргызская фондовая биржа" © {currentYear}
  </Title>
);
const ReportPublicView = () => {
  const navigate = useNavigate();
  const { reportType, tempId, reportId } = useParams();
  const formType = "view";
  const [template, setTemplate] = useState([]);
  // Форма - Для добавление или обновление
  const [form] = Form.useForm();

  const {
    data: dataReportTemplate,
    isSuccess: isSuccessReportTemplate,
    isLoading: isLoadingReportTemplate,
  } = useGetReportTemplateQuery(tempId);

  const { data: dataReportById, isSuccess: isSuccessGetReportById } =
    useGetReportByIdQuery(reportId);

  const { data: dataReportType, isSuccess: isSuccessGetReportType } =
    useGetReportTypeByIdQuery(reportType);

  const onViewTableHandler = (inputArray) => {
    if (inputArray) {
      return inputArray.map((inputObject) => {
        const outputObject = {};
        for (const key in inputObject) {
          const numericKey = parseInt(key.match(/\d+/)[0]);
          outputObject[numericKey] = inputObject[key];
        }
        return outputObject;
      });
    }
  };
  // set data and other_file to main template
  const setTemplateAndOtherFileFields = () => {
    if (!template.length) {
      const temp = JSON.parse(JSON.stringify(dataReportTemplate.template));
      setTemplate(temp);
      const content = dataReportById.content;
      form.setFieldsValue(content);
    }
    if (reportType == 2 && template.length && isSuccessGetReportById) {
      const data = dataReportById.content;
      const addFieldTemplate = [...template];
      for (const prop in data) {
        if (prop.slice(0, 10) == "other_file") {
          const newField = {
            field: prop,
            element: "file",
            label: data[prop].length > 0 ? data[prop][0].label : "",
            delete: true,
          };
          addFieldTemplate[2].lists.push(newField);
        }
      }
      setTemplate(addFieldTemplate);
    }
  };

  useEffect(() => {
    if (isSuccessGetReportById && isSuccessReportTemplate) {
      setTemplateAndOtherFileFields();
    }
  }, [isSuccessReportTemplate, isSuccessGetReportById, template.length]);

  const printContentRef = useRef();
  const printHandler = useReactToPrint({
    bodyClass: "print-report",
    content: () => printContentRef.current,
    documentTitle: `Центр раскрытия информации - ${dataReportType?.title}`,
    // Лист A4: поля задаёт сама страница, у .report-view при печати их нет
    pageStyle: "@page { size: A4; margin: 15mm 18mm; }",
  });

  // input/select идут по два в ряд — левая или правая колонка пары
  const isHalf = (element) => ["input", "select"].includes(element);
  const halfSide = (i) => {
    let n = 0;
    while (i - 1 - n >= 0 && isHalf(template[i - 1 - n]?.element)) n++;
    return n % 2 === 0 ? "rv-half-left" : "rv-half-right";
  };

  // На экране длинный отчёт делится на листы A4
  useSheetPagination(
    printContentRef,
    isSuccessGetReportById && template.length > 0,
    [template, dataReportById]
  );
  if (reportType == 2) {
    return false;
  }

  return (
    <Row justify="center">
      <Col span={20}>
        <Card
          bordered={false}
          className="criclebox content-ant-public"
          style={{ marginBottom: "0", marginTop: "22px", boxShadow: "none" }}
        >
          <Row align={"middle"} justify="space-between" gutter={[16, 12]}>
            <Col flex="none">
              <div className="public_logo">
                <a href="https://www.kse.kg/ru" target="_blank">
                  <img src={public_logo}></img>
                </a>
              </div>
            </Col>
            <Col flex="auto" style={{ display: "flex", justifyContent: "flex-end" }}>
              <Space size={"small"} wrap split={<Divider type="vertical" />}>
                <Button
                  type="link"
                  href="https://www.kse.kg/ru"
                  target="_blank"
                >
                  Главная
                </Button>
                <Button
                  type="link"
                  href="https://www.kse.kg/ru/PublicInfo"
                  target="_blank"
                >
                  Центр раскрытия информации
                </Button>
                <Button
                  type="primary"
                  style={{ ...btnStyle }}
                  onClick={printHandler}
                  icon={<PrinterOutlined />}
                >
                  Печать
                </Button>
              </Space>
            </Col>
          </Row>
        </Card>
      </Col>
      <Col span={20} className="public-report">
        <Card bordered={false} className="criclebox report-view-card">
          <div ref={printContentRef} className="report-sheet report-view">
            <header className="rv-header">
              <div className="rv-brand">
                <img src={kseMark} alt="" />
                <div className="rv-brand-text">
                  <div className="rv-brand-name">Кыргызская фондовая биржа</div>
                  <div className="rv-brand-sub">Центр раскрытия информации</div>
                </div>
              </div>
              <div className="rv-heading">
                <h1 className="rv-title">{dataReportType?.title}</h1>
                <div className="rv-company">{dataReportById?.company?.name}</div>
              </div>
            </header>
            <Form.Provider>
              <Form
                layout="vertical"
                className="row-col"
                name="basicForm"
                form={form}
              >
                <Row>
                  {isLoadingReportTemplate && (
                    <Col span={24} className="d-flex justify-content-center">
                      <Spin />
                    </Col>
                  )}
                  {isSuccessReportTemplate &&
                    isSuccessGetReportById &&
                    template.map(
                      (
                        { label, element, field, headers, lists, options, type, level },
                        i
                      ) => (
                        <Col
                          className={`px-2${
                            isHalf(element) ? ` ${halfSide(i)}` : ""
                          }`}
                          xs={{ span: 24 }}
                          sm={{ span: 24 }}
                          md={{ span: isHalf(element) ? 12 : 24 }}
                          lg={{ span: isHalf(element) ? 12 : 24 }}
                          key={`${field}-${i}`}
                        >
                          {element === "title" && (
                            <Title
                              type={type}
                              level={level}
                              style={{ paddingTop: "10px" }}
                            >
                              {label}
                            </Title>
                          )}
                          {element === "text" && (
                            <Space direction="vertical">
                              <Text>{label}</Text>
                            </Space>
                          )}
                          {element === "select" && (
                            <ViewField
                              label={label}
                              value={
                                options.filter(
                                  (item) =>
                                    item.value == form.getFieldValue(field)
                                )[0]?.label
                              }
                            />
                          )}
                          {element === "input" && (
                            <ViewField
                              label={label}
                              value={form.getFieldValue(field)}
                            />
                          )}
                          {element === "dynamic_textarea" && (
                            <ViewField value={form.getFieldValue(field)} />
                          )}
                          {element === "list" && (
                            <Table
                              className="custom-table"
                              columns={headers.map((h, i) => ({
                                title: h.title,
                                dataIndex: i + 1,
                                ellipsis: { showTitle: false },
                              }))}
                              locale={{ emptyText: "Пусто" }}
                              dataSource={onViewTableHandler(
                                form.getFieldValue(field)
                              )}
                              bordered
                              pagination={false}
                            />
                          )}
                          {element === "rows" && (
                            <>
                              <Row gutter={16} align="middle">
                                {headers.map((head, i) => (
                                  <Col span={head.span} key={`${field}-${i}`}>
                                    <div>{head.title}</div>
                                  </Col>
                                ))}
                              </Row>
                              <Row style={{ border: "1px solid #f0f0f0" }}>
                                {lists.map((list, i) => (
                                  <Col
                                    span={list.span}
                                    offset={
                                      (list.element === "title" && 2) ||
                                      (list.offset && list.offset)
                                    }
                                    style={{ border: "0.5px solid #f0f0f0" }}
                                    key={`${list.field}-${i}`}
                                  >
                                    {list.element === "input" &&
                                      list.disabled && (
                                        <Form.Item>
                                          <Text>{list.value}</Text>
                                        </Form.Item>
                                      )}
                                    {list.element === "input" &&
                                      !list.disabled && (
                                        <Form.Item
                                          name={list.field}
                                          initialValue={list.value}
                                        >
                                          <Text>
                                            {form.getFieldValue(list.field)}
                                          </Text>
                                        </Form.Item>
                                      )}
                                    {list.element === "title" && (
                                      <Form.Item>
                                        <Text strong>{list.value}</Text>
                                      </Form.Item>
                                    )}
                                    {list.element === "text" && (
                                      <Form.Item>
                                        <Text>{list.value}</Text>
                                      </Form.Item>
                                    )}
                                  </Col>
                                ))}
                              </Row>
                            </>
                          )}
                          {element === "textarea" &&
                            (field != "audit_report" ||
                              form.getFieldValue("period") == 5) && (
                              <ViewField
                                label={label}
                                value={form.getFieldValue(field)}
                              />
                            )}
                          {element === "list_group" && (
                            <div className="lg-list">
                              {lists.map((list) => (
                                <div className="lg-row" key={list.field}>
                                  <div className="lg-label">
                                    <div className="lg-label__title">
                                      {list.label}
                                    </div>
                                  </div>
                                  <div className="lg-actions">
                                    {list.element === "form" && (
                                      <Button
                                        type="link"
                                        icon={<EditOutlined />}
                                      >
                                        Отчет
                                      </Button>
                                    )}
                                    {list.element === "file" &&
                                      form.getFieldValue(list.field)?.[0] && (
                                        <Button
                                          type="link"
                                          icon={<FileTextOutlined />}
                                          href={
                                            form.getFieldValue(list.field)[0]
                                              .url
                                          }
                                          target="_blank"
                                        >
                                          {
                                            form.getFieldValue(list.field)[0]
                                              .name
                                          }
                                        </Button>
                                      )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </Col>
                      )
                    )}
                </Row>
              </Form>
            </Form.Provider>
          </div>
        </Card>
        {CopyrightText}
      </Col>
    </Row>
  );
};

export default ReportPublicView;
