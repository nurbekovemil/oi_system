import {
  Card,
  Col,
  Empty,
  Row,
  Segmented,
  Spin,
  Statistic,
  Typography,
} from "antd";
import ReactApexChart from "react-apexcharts";
import moment from "moment";
import { useGetSignLogStatsQuery } from "../../store/services/eds-service";

const { Text } = Typography;

const ACCENT = "#57b6c0";
const TOKEN_COLORS = {
  cloud: "#8c8c8c",
  rutoken: "#e8684a",
  jacarta: "#5b8ff9",
  enotoken: "#9270ca",
};

const toNumber = (value) => Number(value) || 0;

const barOptions = (labels, colors) => ({
  chart: { toolbar: { show: false }, fontFamily: "inherit" },
  plotOptions: {
    bar: {
      horizontal: true,
      borderRadius: 3,
      barHeight: "60%",
      distributed: !!colors,
    },
  },
  colors: colors || [ACCENT],
  legend: { show: false },
  dataLabels: { enabled: true, style: { fontSize: "12px" } },
  xaxis: { categories: labels, labels: { formatter: (v) => Math.round(v) } },
  yaxis: { labels: { maxWidth: 160 } },
  grid: { borderColor: "#f0f0f0" },
  tooltip: { y: { formatter: (v) => `${v} ошиб.` } },
});

function SignLogStats({
  days,
  onDaysChange,
  tokenLabels,
  stageLabels,
  onPickMessage,
}) {
  const { data, isFetching } = useGetSignLogStatsQuery(days);

  const byToken = data?.byToken || [];
  const byStage = data?.byStage || [];
  const byDay = data?.byDay || [];
  const top = data?.topMessages || [];
  const serverCount = toNumber(
    (data?.bySource || []).find((row) => row.source === "server")?.count,
  );
  const topToken = byToken[0];

  const tokenLabelsList = byToken.map(
    (r) => tokenLabels[r.tokenKind] || r.tokenKind || "—",
  );
  const stageLabelsList = byStage.map(
    (r) => stageLabels[r.stage] || r.stage || "—",
  );

  return (
    <Card
      bordered={false}
      className="criclebox mb-24"
      title="Сводка ошибок"
      extra={
        <Segmented
          value={days}
          onChange={onDaysChange}
          options={[
            { label: "7 дней", value: 7 },
            { label: "30 дней", value: 30 },
            { label: "90 дней", value: 90 },
          ]}
        />
      }
    >
      <Spin spinning={isFetching}>
        {!data?.total ? (
          <Empty description="За этот период ошибок подписи нет" />
        ) : (
          <>
            <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
              <Col xs={12} md={6}>
                <Statistic title="Всего ошибок" value={data.total} />
              </Col>
              <Col xs={12} md={6}>
                <Statistic title="Пользователей затронуто" value={data.users} />
              </Col>
              <Col xs={12} md={6}>
                <Statistic
                  title="Чаще всего"
                  value={tokenLabels[topToken?.tokenKind] || "—"}
                  suffix={
                    topToken ? (
                      <Text type="secondary">({topToken.count})</Text>
                    ) : null
                  }
                />
              </Col>
              <Col xs={12} md={6}>
                <Statistic
                  title="Отказов сервера"
                  value={serverCount}
                  suffix={<Text type="secondary">/ {data.total}</Text>}
                />
              </Col>
            </Row>

            <Row gutter={[16, 16]}>
              <Col xs={24} lg={8}>
                <Text strong>По типу токена</Text>
                <ReactApexChart
                  type="bar"
                  height={Math.max(140, byToken.length * 42)}
                  series={[
                    {
                      name: "Ошибки",
                      data: byToken.map((r) => toNumber(r.count)),
                    },
                  ]}
                  options={barOptions(
                    tokenLabelsList,
                    byToken.map((r) => TOKEN_COLORS[r.tokenKind] || ACCENT),
                  )}
                />
              </Col>
              <Col xs={24} lg={8}>
                <Text strong>На каком этапе</Text>
                <ReactApexChart
                  type="bar"
                  height={Math.max(140, byStage.length * 36)}
                  series={[
                    {
                      name: "Ошибки",
                      data: byStage.map((r) => toNumber(r.count)),
                    },
                  ]}
                  options={barOptions(stageLabelsList)}
                />
              </Col>
              <Col xs={24} lg={8}>
                <Text strong>По дням</Text>
                <ReactApexChart
                  type="area"
                  height={200}
                  series={[
                    {
                      name: "Ошибки",
                      data: byDay.map((r) => [
                        moment(r.day).valueOf(),
                        toNumber(r.count),
                      ]),
                    },
                  ]}
                  options={{
                    chart: {
                      toolbar: { show: false },
                      zoom: { enabled: false },
                      fontFamily: "inherit",
                    },
                    colors: [ACCENT],
                    stroke: { curve: "smooth", width: 2 },
                    fill: {
                      type: "gradient",
                      gradient: { opacityFrom: 0.35, opacityTo: 0.05 },
                    },
                    dataLabels: { enabled: false },
                    markers: { size: byDay.length < 3 ? 4 : 0 },
                    xaxis: {
                      type: "datetime",
                      labels: { datetimeUTC: false, format: "dd.MM" },
                    },
                    yaxis: {
                      min: 0,
                      forceNiceScale: true,
                      labels: { formatter: (v) => Math.round(v) },
                    },
                    grid: { borderColor: "#f0f0f0" },
                    tooltip: { x: { format: "dd.MM.yyyy" } },
                  }}
                />
              </Col>
            </Row>

            <div style={{ marginTop: 16 }}>
              <Text strong>Самые частые ошибки</Text>{" "}
              <Text type="secondary">
                (нажмите, чтобы отфильтровать список)
              </Text>
              {top.map((row) => {
                const share = Math.round(
                  (toNumber(row.count) / data.total) * 100,
                );
                return (
                  <div
                    key={row.message}
                    onClick={() => onPickMessage(row.message)}
                    style={{ cursor: "pointer", marginTop: 8 }}
                    title="Показать эти ошибки"
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 12,
                      }}
                    >
                      <Text ellipsis style={{ maxWidth: "85%" }}>
                        {row.message}
                      </Text>
                      <Text strong>{row.count}</Text>
                    </div>
                    <div
                      style={{
                        height: 6,
                        background: "#f0f0f0",
                        borderRadius: 3,
                      }}
                    >
                      <div
                        style={{
                          width: `${Math.max(share, 2)}%`,
                          height: "100%",
                          background: ACCENT,
                          borderRadius: 3,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </Spin>
    </Card>
  );
}

export default SignLogStats;
