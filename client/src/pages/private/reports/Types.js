import { useEffect, useMemo, useState } from "react";
import { Card, Typography, Input, Spin, Empty } from "antd";
import { useNavigate } from "react-router-dom";
import {
  FileTextOutlined,
  NotificationOutlined,
  SearchOutlined,
  RightOutlined,
  LoadingOutlined,
} from "@ant-design/icons";
import {
  useGetReportTypesQuery,
  useCreateReportMutation,
} from "../../../store/services/report-service";

const { Title } = Typography;

// Иконка группы: первая группа — отчёты, остальные — существенные факты
const groupIcon = (index) =>
  index === 0 ? <FileTextOutlined /> : <NotificationOutlined />;

const ReportTypes = () => {
  const navigate = useNavigate();
  const [reportType, setReportType] = useState(null);
  const [search, setSearch] = useState("");
  const {
    data: dataReportTypes,
    isSuccess: isSuccessReportTypes,
    isLoading: isLoadingReportTypes,
  } = useGetReportTypesQuery();
  const [
    createReport,
    {
      data: dataCreateReport,
      isSuccess: isSuccessCreateReport,
      isLoading: isCreating,
      isError: isCreateError,
    },
  ] = useCreateReportMutation();

  // Один клик — один черновик: пока создаётся, остальные карточки заблокированы
  const selectType = (typeId, tempId) => {
    if (isCreating || reportType) return;
    setReportType({ typeId, tempId });
    createReport({ typeId, statusId: 1 });
  };

  useEffect(() => {
    if (isSuccessCreateReport && reportType) {
      navigate(
        `/dashboard/reports/add/${reportType.typeId}/${reportType.tempId}/${dataCreateReport}`
      );
    }
  }, [isSuccessCreateReport]);

  useEffect(() => {
    if (isCreateError) setReportType(null);
  }, [isCreateError]);

  const groups = useMemo(() => {
    if (!isSuccessReportTypes) return [];
    const q = search.trim().toLowerCase();
    return dataReportTypes
      .map((group, index) => ({
        ...group,
        index,
        types: q
          ? (group.types || []).filter((t) =>
              t.title?.toLowerCase().includes(q)
            )
          : group.types || [],
      }))
      .filter((group) => group.types.length > 0);
  }, [dataReportTypes, isSuccessReportTypes, search]);

  const busy = isCreating || !!reportType;

  return (
    <Card
      bordered={false}
      className="criclebox mb-24 doc-types"
      title={<Title level={4}>Выберите тип документа</Title>}
    >
      <div className="doc-types__body">
        <Input
          allowClear
          size="large"
          prefix={<SearchOutlined />}
          placeholder="Поиск по названию"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="doc-types__search"
        />

        {isLoadingReportTypes && (
          <div className="doc-types__loading">
            <Spin />
          </div>
        )}

        {isSuccessReportTypes && groups.length === 0 && (
          <Empty description="Ничего не найдено" />
        )}

        {groups.map((group) => (
          <section key={group.id ?? group.index} className="doc-types__group">
            <div className="doc-types__group-title">
              {group.title}
              <span className="doc-types__count">{group.types.length}</span>
            </div>
            <div className="doc-types__grid">
              {group.types.map((item) => {
                const isPending = reportType?.typeId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`doc-type-card${
                      isPending ? " is-pending" : ""
                    }`}
                    disabled={busy && !isPending}
                    onClick={() => selectType(item.id, item.tempId)}
                  >
                    <span className="doc-type-card__icon">
                      {groupIcon(group.index)}
                    </span>
                    <span className="doc-type-card__title">{item.title}</span>
                    <span className="doc-type-card__arrow">
                      {isPending ? "Создаётся" : "Выбрать"}
                      {isPending ? <LoadingOutlined /> : <RightOutlined />}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </Card>
  );
};

export default ReportTypes;
