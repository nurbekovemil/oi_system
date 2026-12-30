import {
  Row,
  Col,
  Card,
  Form,
  Input,
  Typography,
  Button,
  Upload,
  Space,
  Select,
  Spin,
  Table,
  Popover,
  Modal,
  Radio,
  List,
  notification,
} from "antd";
import { useParams, useNavigate } from "react-router-dom";
import {
  SaveOutlined,
  PlusOutlined,
  MinusCircleOutlined,
  UploadOutlined,
  EditOutlined,
  CopyOutlined,
  FileTextOutlined,
  SafetyCertificateOutlined,
  PrinterOutlined,
  SyncOutlined,
  CheckCircleOutlined,
  ExclamationCircleOutlined,
} from "@ant-design/icons";
import { useEffect, useState, Fragment, useRef } from "react";
import {
  useGetReportTemplateQuery,
  useUpdateReportMutation,
  useGetReportByIdQuery,
  useRemoveReportFileMutation,
  useGetReportTypeByIdQuery,
  useLazyGetReportByGroupTypeQuery,
  useUpdateReportCompanyIdMutation,
} from "../../../store/services/report-service";

import ListingModalForm from "../../../components/report/ListingModalForm";
import ViewField from "../../../components/report/ViewField";
import FileReportView from "../../../components/report/FileReportView";
import { FILE_REPORT_PATH, isFileReport } from "../../../utils/fileReport";
import kseMark from "../../../assets/images/oi_logo.png";
import {
  formatDisplayDate,
  formatFileLabel,
} from "../../../utils/formatDisplayValue";
import { useSheetPagination } from "../../../hooks/useSheetPagination";
import EdsCert from "../../../components/eds/EdsCert";
import { useSelector } from "react-redux";
import { useGetCompaniesForOptionQuery, useLazyGetCompanyByIdQuery } from "../../../store/services/company-service";
import { useReactToPrint } from "react-to-print";
import { collectTemplateDefaults, hasFilledValues } from "../../../utils/reportContent";

// через класс или id не работает стили так как шаблон стили загружает динамически
const btnStyle = {
  background: "#57b6c0",
  borderColor: "#57b6c0",
};
const { Title, Text, Paragraph } = Typography;
const { TextArea } = Input;
const uploadFileSize = 40 * 1024 * 1024; // 40 мб

const ReportForm = () => {
  const [loadedReport, setLoadedReport] = useState();
  const navigate = useNavigate();
  const { formType, reportType, tempId, reportId } = useParams();
  const [template, setTemplate] = useState([]);

  // Форма - Для добавление или обновление
  const [form] = Form.useForm();
  const { confirm } = Modal;

  const [listingTemplate, setListingTemplate] = useState({
    listing_prospectus: false,
    attachment_2_1: false,
  });
  const [listingField, setListingField] = useState("");

  const { user } = useSelector((state) => state.auth);
  const isAdmin = user?.roles.some((role) =>
    ['ADMIN', 'MODERATOR'].includes(role.title),
  );
  const { data: dataReportTemplate, isSuccess: isSuccessReportTemplate, isLoading: isLoadingReportTemplate } = useGetReportTemplateQuery(tempId);

  const [getCompanyById, {}] = useLazyGetCompanyByIdQuery();
  const [updateCompanyById, {}] = useUpdateReportCompanyIdMutation();
  const { data: optionCompanies } = useGetCompaniesForOptionQuery("");

  const [getReportByGroupType, { data: reportGroupData, isSuccess: isSuccessReportGroupData }] = useLazyGetReportByGroupTypeQuery();

  const { data: dataReportById, isSuccess: isSuccessGetReportById } = useGetReportByIdQuery(reportId);

  // Приложение 2-1, загруженное файлом: таблиц нет, меняется в своей форме
  const isFile = isFileReport(dataReportById?.content);
  // Дата отправки у него — выбранная дата публикации
  const sendDate = isFile
    ? dataReportById.content.publication_date
    : dataReportById?.send_date;
  useEffect(() => {
    if (isFile && formType !== "view") {
      navigate(`${FILE_REPORT_PATH}/${reportId}`, { replace: true });
    }
  }, [isFile, formType, reportId]);

  const { cert: edsData, typeId: edsType } = dataReportById?.eds.length > 0 && dataReportById?.eds[0];

  const { data: dataReportType } = useGetReportTypeByIdQuery(reportType);

  const [updateReport, {}] = useUpdateReportMutation();

  const [removeReportFile, {}] = useRemoveReportFileMutation();

  const addListingField = () => {
    if (listingField.trim() !== "") {
      let length = Object.keys(form.getFieldsValue()).length;
      let field = `other_file_${length}`;
      const addField = [...template];
      const newField = {
        field,
        element: "file",
        label: listingField,
        delete: true,
      };
      addField[2].lists.push(newField);
      setTemplate(addField);
    }
  };
  const deleteListingField = (field, itemToRemove) => {
    const fileName = form.getFieldValue(itemToRemove);
    if (fileName && fileName.length > 0) {
      deleteRemoveFile(fileName[0]);
    }
    const newTemp = template.map((item) => {
      if (item.field === field) {
        const updatedLists = item.lists.filter(
          (item) => item.field !== itemToRemove
        );
        updateReportFieldHandler({ [itemToRemove]: 'deleted' });
        return { ...item, lists: updatedLists };
      }
      return item;
    });
    form.setFieldsValue({ [itemToRemove]: 'deleted' });
    setTemplate(newTemp);
  };
  const toggleListingReportModal = (field, flag) => {
    setListingTemplate((prevState) => ({
      ...prevState,
      [field]: flag,
    }));
  };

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
  const setTemplateAndOtherFileFields = async () => {
    const content = dataReportById.content;
    form.setFieldsValue(content);

    if (!template.length) {
      const temp = JSON.parse(JSON.stringify(dataReportTemplate.template));
      setTemplate(temp);
    }
    if (reportType == 2 && template.length && isSuccessGetReportById) {
      const addFieldTemplate = [...template];
      for (const prop in content) {
        if (prop.slice(0, 10) == "other_file") {
          const newField = {
            field: prop,
            element: "file",
            label: content[prop].length > 0 ? content[prop][0].label : "",
            delete: true,
          };
          addFieldTemplate[2].lists.push(newField);
        }
      }
      setTemplate(addFieldTemplate);
    }
  };

  const isFileObject = (obj) => {
    let file = obj[0]?.originFileObj;
    return file instanceof File || file instanceof Blob;
  };
  const uploadReportFileHandler = async (file, field) => {
    if (file.size > uploadFileSize) {
      return notification.error({ message: "Файл не должен превышать 40 мб" });
    }
    const { label } = template[2].lists.filter(
      (item) => item.field === field
    )[0];
    const formData = new FormData();
    formData.append("file", file);
    formData.append("reportId", reportId);
    formData.append("content", JSON.stringify({ field, label }));
    // after upload file rename from server generated name for example: c9020844-f6a2-4657-8dec-dca254fab141.pdf
    const result = await saveReport(
      formData,
      `Не удалось загрузить файл «${label}»`
    );
    if (!result) {
      // убираем файл из списка, чтобы не казалось, что он загружен
      form.setFieldsValue({ [field]: [] });
      return;
    }
    // set object with new name
    form.setFieldsValue({ [field]: result.content[field] });
  };
  const deleteRemoveFile = ({ name }) => {
    removeReportFile({ reportId, name });
  };

  // Статус сохранения: idle | saving | saved | error
  const [saveState, setSaveState] = useState({ status: "idle" });
  const inFlightRef = useRef(0);
  const saveReport = async (payload, errorMessage) => {
    inFlightRef.current += 1;
    setSaveState({ status: "saving" });
    try {
      const result = await updateReport(payload).unwrap();
      inFlightRef.current -= 1;
      if (!inFlightRef.current) {
        // не скрываем ошибку параллельного запроса успешным ответом
        setSaveState((prev) =>
          prev.status === "error" ? prev : { status: "saved", time: new Date() }
        );
      }
      return result;
    } catch (error) {
      inFlightRef.current -= 1;
      setSaveState({ status: "error" });
      notification.error({
        message: errorMessage,
        description:
          error?.data?.message || "Проверьте соединение и попробуйте ещё раз",
      });
      return null;
    }
  };
  const updateReportFieldHandler = (content) =>
    saveReport({ reportId, content }, "Не удалось сохранить изменения");
  // Копим все изменённые поля до срабатывания debounce, иначе при быстром
  // переходе между полями сохранялось только последнее изменённое поле
  const pendingFieldsRef = useRef(new Set());
  const debounceTimerRef = useRef();
  const flushPendingFields = () => {
    const allvalues = form.getFieldsValue(true);
    const newContent = {};
    pendingFieldsRef.current.forEach((prop) => {
      const value = allvalues[prop];
      if (Array.isArray(value) && isFileObject(value)) {
        uploadReportFileHandler(value[0].originFileObj, prop);
      } else {
        newContent[prop] = value;
      }
    });
    pendingFieldsRef.current.clear();
    if (Object.keys(newContent).length) {
      updateReportFieldHandler(newContent);
    }
  };
  const updateField = (content) => {
    Object.keys(content).forEach((prop) => pendingFieldsRef.current.add(prop));
    setSaveState({ status: "saving" });
    clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(flushPendingFields, 1000);
  };
  const setDataFromLastReport = (value) => {
    const current = form.getFieldValue("attachment_2_1") || {};
    // Полная замена: поля, которых нет в выбранном отчёте, очищаем,
    // иначе сервер (mergeObjects) оставил бы старые значения
    const cleared = Object.fromEntries(
      Object.keys(current).map((key) => [key, ""])
    );
    const replacement = { ...cleared, ...value.attachment_2_1 };
    form.setFieldsValue({ attachment_2_1: replacement });
    updateReportFieldHandler({ attachment_2_1: replacement });
  };
  const loadReportFromTemplate = () => {
    const defaults = collectTemplateDefaults(template);
    const hasCurrentData = hasFilledValues(
      form.getFieldValue("attachment_2_1"),
      defaults
    );
    // Выбор только запоминаем, применяем по кнопке «Сохранить»
    let selected = null;
    const modal = confirm({
      title: "Выберите документ",
      width: 700,
      icon: "",
      content: (
        <>
          {hasCurrentData && (
            <Paragraph type="warning">
              Текущие данные Приложения 2-1 будут заменены данными выбранного
              отчета.
            </Paragraph>
          )}
          {isSuccessReportGroupData && (
            <Radio.Group
              onChange={(e) => {
                selected = e.target.value;
                modal.update({ okButtonProps: { disabled: false } });
              }}
            >
              <Space direction="vertical">
                {reportGroupData.map((report) => {
                  // у новых/пустых отчётов content может быть null
                  const content = report.content || {};
                  const isEmpty = !hasFilledValues(
                    content.attachment_2_1,
                    defaults
                  );
                  return (
                    <Radio
                      value={content}
                      key={report.id}
                      disabled={isEmpty}
                    >
                      {!content.listing_period || !content.listing_year
                        ? "Период не указан"
                        : content.listing_period < 5
                        ? `${content.listing_period} квартал ${content.listing_year}`
                        : `Годовой отчет ${content.listing_year}`}{" "}
                      {report.type.title} {report.confirm_date}
                      {isEmpty && " (Приложение 2-1 не заполнено)"}
                    </Radio>
                  );
                })}
              </Space>
            </Radio.Group>
          )}
        </>
      ),
      okText: "Сохранить",
      okButtonProps: { disabled: true },
      cancelText: "Отмена",
      onOk() {
        if (selected) setDataFromLastReport(selected);
      },
    });
  };
  const normFile = (e) => {
    if (Array.isArray(e)) {
      return e;
    }
    return e?.fileList;
  };
  const checkFileSize = ({ file }) => {
    if (file.size > uploadFileSize) {
      return (file.status = "error");
    } else {
      return (file.status = "uploading");
    }
  };
  const setCompanyFields = async () => {
    const company = await getCompanyById(user.companyId);
    const {
      name: issuer_data_full_name,
      opforma: issuer_data_org_legal,
      activity: issuer_data_main_activity,
      address: issuer_data_legal_info,
    } = company.data;

    const companyData = {
      issuer_data_full_name,
      issuer_data_org_legal,
      issuer_data_legal_info,
      issuer_data_main_activity,
    };
    // Приложения 2-1 данные компании
    if (reportType == 1) {
      form.setFieldsValue(companyData);
      updateReportFieldHandler(companyData);
    }
  };
  const setCompanyIdForReport = async (companyId) => {
    await updateCompanyById({reportId, companyId})
  }
  useEffect(() => {
    getReportByGroupType({ type: reportType, reportId });

    // Листинговый отчет (reportType 2): данные компании в Приложение 2-1
    // не подставляем — пользователь заполняет поля сам
    if (formType == "add" && reportType == 1) {
      setCompanyFields();
    }
  }, []);
  useEffect(() => {
    if (isSuccessGetReportById && isSuccessReportTemplate) {
      setTemplateAndOtherFileFields();
    }
  }, [isSuccessReportTemplate, isSuccessGetReportById, template.length]);

  const back = async () => {
    try {
      if(reportType == 1 || reportType == 2) {
        await form.validateFields();
      }
      navigate("/dashboard/reports");
    } catch (errorInfo) {
      notification.error({message: 'Не все обязательные поля заполнены'})
    }
    
  };

  const printContentRef = useRef();
  const printHandler = useReactToPrint({
    bodyClass: "print-report",
    content: () => printContentRef.current,
    documentTitle: `Центр раскрытия информации - ${dataReportType?.title}`,
    // Лист A4: поля задаёт сама страница, у .report-view при печати их нет
    pageStyle: "@page { size: A4; margin: 15mm 18mm; }",
  });

  // input/select идут по два в ряд. Для просмотра нужно знать, левая это
  // колонка пары или правая, чтобы дать отступ между ними
  const isHalf = (element) => ["input", "select"].includes(element);
  const halfSide = (i) => {
    let n = 0;
    while (i - 1 - n >= 0 && isHalf(template[i - 1 - n]?.element)) n++;
    return n % 2 === 0 ? "rv-half-left" : "rv-half-right";
  };

  // На экране длинный отчёт делится на листы A4
  useSheetPagination(
    printContentRef,
    formType === "view" && !isFile && isSuccessGetReportById && template.length > 0,
    [template, dataReportById]
  );

  return (
    <Card
      bordered={false}
      className="criclebox mb-24 report-view-card"
      title={
        <div className="rv-pagebar">
          <div className="rv-pagebar-title">{dataReportType?.title}</div>
          <div className="rv-pagebar-meta">
            {dataReportById?.company?.name && (
              <span>{dataReportById.company.name}</span>
            )}
            {sendDate && (
              <span>Отправлен {formatDisplayDate(sendDate)}</span>
            )}
            {dataReportById?.confirm_date && (
              <span>Принят {formatDisplayDate(dataReportById.confirm_date)}</span>
            )}
          </div>
        </div>
      }
      extra={
        formType == "view" && (
          <Button
            type="primary"
            style={{ ...btnStyle }}
            onClick={printHandler}
            icon={<PrinterOutlined />}
          >
            Печать
          </Button>
        )
      }
    >
      <div
        ref={printContentRef}
        className={`report-sheet${formType === "view" ? " report-view" : ""}${
          // Приложение 2-1 (tempId 1) — длинное, с таблицами: шрифты мельче
          formType === "view" && tempId == 1 ? " report-view--compact" : ""
        }`}
      >
        {formType === "view" && (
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
        )}
        {isFile && <FileReportView content={dataReportById.content} />}
        {!isFile && (
        <Form.Provider>
          <Form
            layout="vertical"
            className="row-col"
            name="basicForm"
            form={form}
            onValuesChange={updateField}
          >
            <Row>
              {
               isAdmin && dataReportById?.statusId == 2 &&
                <Col span={24} className="px-2">
                  <Form.Item
                    name=""
                    label="Выберите эмитента"
                    rules={[
                      {
                        required: true,
                        message: "Выберите из списка",
                      },
                    ]}
                  >
                    <Select
                      showSearch
                      placeholder="Выберите из списка"
                      className="header-search"
                      options={optionCompanies}
                      optionFilterProp="children"
                      filterOption={(input, opt) =>
                        (opt?.label ?? "").includes(input)
                      }
                      filterSort={(optA, optB) =>
                        (optA?.label ?? "")
                          .toLowerCase()
                          .localeCompare((optB?.label ?? "").toLowerCase())
                      }
                      onChange={setCompanyIdForReport}
                    />
                  </Form.Item>
                </Col>
              }
              {isLoadingReportTemplate && (
                <Col span={24} className="d-flex justify-content-center">
                  <Spin />
                </Col>
              )}
              {isSuccessReportTemplate &&
                isSuccessGetReportById &&
                template.map(
                  (
                    {
                      label,
                      element,
                      field,
                      headers,
                      lists,
                      options,
                      type,
                      level,
                      required,
                    },
                    i
                  ) => (
                    <Col
                      className={`px-2${
                        formType === "view" && isHalf(element)
                          ? ` ${halfSide(i)}`
                          : ""
                      }`}
                      xs={{
                        span: 24,
                      }}
                      sm={{
                        span: 24,
                      }}
                      md={{
                        span: isHalf(element) ? 12 : 24,
                      }}
                      lg={{
                        span: isHalf(element) ? 12 : 24,
                      }}
                      key={`${field}-${i}`}
                    >
                      {element === "title" && (
                        <Title
                          type={type}
                          level={level}
                          style={formType === "view" && { paddingTop: "10px" }}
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
                        <>
                          {formType === "view" ? (
                            <ViewField
                              label={label}
                              value={
                                options.filter(
                                  (item) =>
                                    item.value == form.getFieldValue(field)
                                )[0]?.label
                              }
                            />
                          ) : (
                            <Form.Item
                              name={field}
                              label={label}
                              hasFeedback
                              rules={[
                                {
                                  required: required,
                                  message: `${label} обязательно`,
                                },
                              ]}
                            >
                              <Select
                                showSearch
                                placeholder={`${label} из списка`}
                                className="header-search"
                                options={options}
                                optionFilterProp="children"
                                filterOption={(input, opt) =>
                                  (opt?.label ?? "").includes(input)
                                }
                                filterSort={(optA, optB) =>
                                  (optA?.label ?? "")
                                    .toLowerCase()
                                    .localeCompare(
                                      (optB?.label ?? "").toLowerCase()
                                    )
                                }
                              />
                            </Form.Item>
                          )}
                        </>
                      )}
                      {element === "input" && (
                        <>
                          {formType === "view" ? (
                            <ViewField
                              label={label}
                              value={form.getFieldValue(field)}
                            />
                          ) : (
                            <Form.Item
                              label={label}
                              name={field}
                              rules={[
                                {
                                  required: required,
                                  message: `${label} обязательно`,
                                  whitespace: true,
                                },
                              ]}
                              style={{
                                marginBottom: "0px",
                              }}
                            >
                              <Input placeholder="Введите данные" />
                            </Form.Item>
                          )}
                        </>
                      )}
                      {element === "dynamic_textarea" && (
                        <>
                          {formType === "view" ? (
                            <ViewField value={form.getFieldValue(field)} />
                          ) : (
                            <>
                              <Form.Item
                                name={field}
                                rules={[
                                  {
                                    required: required,
                                    message: `${label} обязательно`,
                                    whitespace: true,
                                  },
                                ]}
                                style={{
                                  marginBottom: "0px",
                                }}
                              >
                                <TextArea rows={5} placeholder="Введите данные" />
                              </Form.Item>
                            </>
                          )}
                        </>
                      )}
                      {element === "list" && (
                        <>
                          {formType === "view" ? (
                            <Table
                              className="custom-table"
                              columns={headers.map((h, i) => ({
                                title: h.title,
                                dataIndex: i + 1,
                                ellipsis: {
                                  showTitle: false,
                                },
                              }))}
                              locale={{
                                emptyText: "Пусто",
                              }}
                              dataSource={onViewTableHandler(
                                form.getFieldValue(field)
                              )}
                              bordered
                              pagination={false}
                            />
                          ) : (
                            <Form.List name={field}>
                              {(fields, { add, remove }) => (
                                <>
                                  <Row gutter={16} align="middle">
                                    {headers.map((head, i) => (
                                      <Col
                                        span={head.span}
                                        key={`${field}-${i}`}
                                      >
                                        <div>{head.title}</div>
                                      </Col>
                                    ))}
                                  </Row>

                                  {fields.map(({ key, name, ...restField }) => (
                                    <Row gutter={16} key={key}>
                                      {lists.map((list) => (
                                        <Col span={list.span} key={list.field}>
                                          <Form.Item
                                            {...restField}
                                            name={[name, list.field]}
                                          >
                                            <Input placeholder="Введите данные" />
                                          </Form.Item>
                                        </Col>
                                      ))}
                                      <Col span={1}>
                                        <Form.Item>
                                          <MinusCircleOutlined
                                            color="primary"
                                            onClick={() => remove(name)}
                                          />
                                        </Form.Item>
                                      </Col>
                                    </Row>
                                  ))}

                                  <Form.Item>
                                    <Button
                                      type="dashed"
                                      style={{
                                        color: "#1890ff",
                                      }}
                                      onClick={() => add()}
                                      block
                                      icon={<PlusOutlined />}
                                    >
                                      Добавить поле для ввода данных
                                    </Button>
                                  </Form.Item>
                                </>
                              )}
                            </Form.List>
                          )}
                        </>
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
                          <Row
                            gutter={formType != "view" && 16}
                            style={
                              formType == "view" && {
                                border: "1px solid #f0f0f0",
                              }
                            }
                          >
                            {lists.map((list, i) => (
                              <Col
                                span={list.span}
                                offset={
                                  (list.element === "title" && 2) ||
                                  (list.offset && list.offset)
                                }
                                style={
                                  formType == "view" && {
                                    border: "0.5px solid #f0f0f0",
                                  }
                                }
                                key={`${list.field}-${i}`}
                              >
                                {list.element === "input" && list.disabled && (
                                  <Form.Item>
                                    {formType === "view" ? (
                                      <Text>{list.value}</Text>
                                    ) : (
                                      // Нередактируемые подписи (коды, статьи) —
                                      // текстом с переносом, чтобы не обрезались
                                      <div className="rv-static">
                                        {list.value}
                                      </div>
                                    )}
                                  </Form.Item>
                                )}
                                {list.element === "input" && !list.disabled && (
                                  <Form.Item
                                    name={list.field}
                                    initialValue={list.value}
                                    rules={[
                                      {
                                        required: list.required,
                                        message: 'Поле обязательно'
                                      },
                                    ]}
                                  >
                                    {formType === "view" ? (
                                      <Text>
                                        {form.getFieldValue(list.field)}
                                      </Text>
                                    ) : (
                                      <Input placeholder="Введите данные" /> 
                                    )}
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
                        formType === "view" &&
                        (field != "audit_report" ||
                          form.getFieldValue("period") == 5) && (
                          <ViewField
                            label={label}
                            value={form.getFieldValue(field)}
                          />
                        )}
                      {element === "textarea" &&
                        formType !== "view" &&
                        field != "audit_report" && (
                        <Form.Item
                          label={<Title level={5}>{label}</Title>}
                          name={field}
                          rules={[
                            {
                              required: required,
                              message: `${label} обязательно`,
                              whitespace: true,
                            },
                          ]}
                          style={{
                            marginBottom: "0px",
                          }}
                        >
                          <TextArea rows={3} placeholder="Введите данные" />
                        </Form.Item>
                      )}
                      {element === "textarea" &&
                        formType !== "view" &&
                        form.getFieldValue("period") == 5 &&
                        field == "audit_report" && (
                          <Form.Item
                            label={<Title level={5}>{label}</Title>}
                            name={field}
                            rules={[
                              {
                                required: required,
                                message: `${label} обязательно`,
                                whitespace: true,
                              },
                            ]}
                          >
                            {formType === "view" ? (
                              <Text style={{ whiteSpace: "pre-wrap" }}>
                                {form.getFieldValue(field)}
                              </Text>
                            ) : (
                              <TextArea rows={3} placeholder="Введите данные" />
                            )}
                          </Form.Item>
                        )}
                      {element === "list_group" && (
                        <div className="lg-list">
                          {lists.map((list) => (
                            <div className="lg-row" key={list.field}>
                              <div className="lg-label">
                                <div className="lg-label__title">
                                  {list.label}
                                </div>
                                {list.note && (
                                  <div className="lg-label__note">
                                    {list.note}
                                  </div>
                                )}
                              </div>
                              <div className="lg-actions">
                                {list.element === "form" && (
                                  <Space align="start">
                                    <Form.Item
                                      name={list.field}
                                      shouldUpdate={(prevValues, curValues) =>
                                        curValues[list.field]
                                      }
                                    >
                                      <>
                                        <Button
                                          type={formType === "view" && "link"}
                                          icon={<EditOutlined />}
                                          style={{
                                            width: "155px",
                                            textAlign: "start",
                                          }}
                                          onClick={() =>
                                            toggleListingReportModal(
                                              list.field,
                                              true
                                            )
                                          }
                                        >
                                          {formType === "view"
                                            ? "Отчет"
                                            : "Заполнить"}
                                        </Button>

                                        <ListingModalForm
                                          open={listingTemplate[list.field]}
                                          name={list.field}
                                          label={list.label}
                                          onCancel={() =>
                                            toggleListingReportModal(
                                              list.field,
                                              false
                                            )
                                          }
                                          template={list.template}
                                          reportId={reportId}
                                          formType={formType}
                                          parentForm={form}
                                          onSave={updateReportFieldHandler}
                                        />
                                      </>
                                    </Form.Item>
                                    {formType != "view" && (
                                      <Button
                                        icon={<CopyOutlined />}
                                        style={{
                                          width: "200px",
                                          textAlign: "start",
                                        }}
                                        onClick={loadReportFromTemplate}
                                      >
                                        Загрузить из шаблона
                                      </Button>
                                    )}
                                  </Space>
                                )}
                                {list.element === "file" && (
                                  <>
                                    {formType === "view" ? (
                                      <Space align="start">
                                        {form.getFieldValue(list.field) && (
                                          <Button
                                            type="link"
                                            icon={<FileTextOutlined />}
                                            style={{
                                              width: "155px",
                                              textAlign: "start",
                                            }}
                                            href={
                                              form.getFieldValue(list.field)[0]
                                                ?.url
                                            }
                                            target="_blank"
                                            title={
                                              form.getFieldValue(list.field)[0]
                                                ?.name
                                            }
                                          >
                                            {formatFileLabel(
                                              form.getFieldValue(list.field)[0]
                                                ?.name
                                            )}
                                          </Button>
                                        )}
                                      </Space>
                                    ) : (
                                      <Space align="start">
                                        <Form.Item
                                          name={list.field}
                                          valuePropName="fileList"
                                          getValueFromEvent={normFile}
                                          style={{
                                            display: "flex",
                                            flexDirection: "column",
                                          }}
                                        >
                                          <Upload
                                            name={list.field}
                                            maxCount={1}
                                            listType="picture"
                                            onRemove={deleteRemoveFile}
                                            customRequest={({
                                              file,
                                              onSuccess,
                                            }) => onSuccess("ok")}
                                            onChange={checkFileSize}
                                            accept=".pdf, .doc, .docx"
                                          >
                                            <Button
                                              icon={<UploadOutlined />}
                                              style={{
                                                width: "155px",
                                                textAlign: "start",
                                              }}
                                            >
                                              Загрузить файл
                                            </Button>
                                          </Upload>
                                        </Form.Item>

                                        {list.delete && (
                                          <Button
                                            icon={<MinusCircleOutlined />}
                                            type=""
                                            style={{
                                              width: "155px",
                                              textAlign: "start",
                                            }}
                                            onClick={() =>
                                              deleteListingField(
                                                field,
                                                list.field
                                              )
                                            }
                                            danger
                                          >
                                            Удалить поле
                                          </Button>
                                        )}
                                      </Space>
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                          ))}
                          {formType != "view" && (
                            <div className="lg-row lg-row--add">
                              <div className="lg-label">
                                <Input
                                  placeholder="Введите название"
                                  onChange={(e) =>
                                    setListingField(e.target.value)
                                  }
                                />
                              </div>
                              <div className="lg-actions">
                                <Button
                                  icon={<PlusOutlined />}
                                  style={{
                                    width: "155px",
                                    textAlign: "start",
                                  }}
                                  onClick={addListingField}
                                >
                                  Добавить поле
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </Col>
                  )
                )}
            </Row>

            <Row justify="space-between" align="middle" className="form-footer">
              <Col className="px-2">
                {edsData && (
                  <Popover
                    placement="topLeft"
                    content={<EdsCert data={edsData} type={edsType} />}
                  >
                    <Button type="dashed" icon={<SafetyCertificateOutlined />}>
                      Подписан ЭЦП: {edsData.commonName}
                    </Button>
                  </Popover>
                )}
              </Col>
              {formType != "view" && (
                <Col className="px-2">
                  <Space>
                    {saveState.status === "saving" && (
                      <Text type="secondary">
                        <SyncOutlined spin /> Сохранение…
                      </Text>
                    )}
                    {saveState.status === "saved" && (
                      <Text type="secondary">
                        <CheckCircleOutlined /> Сохранено в{" "}
                        {saveState.time.toLocaleTimeString("ru-RU", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </Text>
                    )}
                    {saveState.status === "error" && (
                      <Text type="danger">
                        <ExclamationCircleOutlined /> Ошибка сохранения
                      </Text>
                    )}
                    <Button onClick={back}>Назад</Button>
                    <Button
                      type="primary"
                      icon={<SaveOutlined />}
                      style={{
                        ...btnStyle,
                      }}
                      onClick={back}
                    >
                      {formType === "add" ? "Сохранить" : "Обновить"}
                    </Button>
                  </Space>
                </Col>
              )}
            </Row>
          </Form>
        </Form.Provider>
        )}
      </div>
    </Card>
  );
};

export default ReportForm;
