import { Card, Button, Typography } from "antd";
import { PlusOutlined } from "@ant-design/icons";
import { Link, useSearchParams } from "react-router-dom";
import NewReports from "../../../components/report/NewReports";
import OldReports from "../../../components/report/OldReports";
import { useGetReportsQuery } from "../../../store/services/report-service";

const { Title } = Typography;

// через класс или id не работает стили так как шаблон стили загружает динамически
const btnStyle = {
  background: "#57b6c0",
  borderColor: "#57b6c0",
};

const ACCEPTED_STATUS_ID = 4;
const TABS = ["processing", "accepted", "old"];

const formatCount = (data) =>
  data?.count != null ? data.count.toLocaleString("ru-RU") : null;

function Reports() {
  const [searchParams, setSearchParams] = useSearchParams();
  // Вкладка хранится в адресе, чтобы после просмотра документа вернуться на неё
  const activeTab = TABS.includes(searchParams.get("tab"))
    ? searchParams.get("tab")
    : "processing";

  const { data: processingData } = useGetReportsQuery({
    page: 1,
    limit: 1,
    excludeStatusId: ACCEPTED_STATUS_ID,
  });

  const onTabChange = (key) => {
    const next = new URLSearchParams(searchParams);
    next.set("tab", key);
    // страница и статус у каждой вкладки свои
    next.delete("page");
    next.delete("statusId");
    setSearchParams(next, { replace: true });
  };

  const renderTab = (label, count, accent) => (
    <span className="page-tab">
      {label}
      {count != null && (
        <span className={`page-tab-count${accent ? " is-accent" : ""}`}>
          {count}
        </span>
      )}
    </span>
  );

  const processingCount = formatCount(processingData);
  const tabList = [
    {
      key: "processing",
      tab: renderTab(
        "На обработке",
        processingCount,
        processingData?.count > 0
      ),
    },
    {
      key: "accepted",
      tab: renderTab("Принятые"),
    },
    {
      key: "old",
      tab: renderTab("Архив"),
    },
  ];

  const content = {
    processing: <NewReports key="processing" scope="processing" />,
    accepted: <NewReports key="accepted" scope="accepted" />,
    old: <OldReports />,
  };

  return (
    <div className="page">
      <div className="page-head">
        <Title level={2} className="page-title">
          Список документов
        </Title>
        <Link to="/dashboard/reports/types">
          <Button
            type="primary"
            size="large"
            icon={<PlusOutlined />}
            style={btnStyle}
          >
            Создать документ
          </Button>
        </Link>
      </div>
      <Card
        bordered={false}
        className="criclebox tablespace page-card mb-24"
        tabList={tabList}
        activeTabKey={activeTab}
        onTabChange={onTabChange}
      >
        <div className="table-responsive">{content[activeTab]}</div>
      </Card>
    </div>
  );
}

export default Reports;
