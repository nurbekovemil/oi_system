import { useEffect, useState } from "react";
import { Button, Dropdown, Badge, Tooltip, Empty } from "antd";
import moment from "moment";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  ArrowLeftOutlined,
  BellOutlined,
  FileTextOutlined,
  DownOutlined,
  LogoutOutlined,
  MenuOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { useLazyLogoutQuery } from "../../store/services/auth-service";
import { useGetReportsQuery } from "../../store/services/report-service";
import { resetTokenSession } from "../../features/auth/tokenHardware";
import Search from "../search";

// Колокольчик: модератору — сколько ждёт проверки (статус 2),
// компании — сколько документов отклонено и ждёт исправления (статус 3)
const SENT_STATUS_ID = 2;
const REJECTED_STATUS_ID = 3;
const NOTICE_LIMIT = 5;

function Header({ onPress }) {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  const { user } = useSelector((state) => state.auth);
  const [logout] = useLazyLogoutQuery();
  const navigate = useNavigate();

  const isAdmin = user.roles.some((role) =>
    ["ADMIN", "MODERATOR"].includes(role.title)
  );
  const noticeStatusId = isAdmin ? SENT_STATUS_ID : REJECTED_STATUS_ID;
  const { data: noticeData } = useGetReportsQuery({
    page: 1,
    limit: NOTICE_LIMIT,
    statusId: noticeStatusId,
  });
  const noticeCount = noticeData?.count || 0;
  const noticeRows = noticeData?.rows || [];
  const noticeTitle = isAdmin ? "Ждут проверки" : "Отклонены — нужно исправить";
  const [noticeOpen, setNoticeOpen] = useState(false);

  const openNotice = (path) => {
    setNoticeOpen(false);
    navigate(path);
  };

  // Выпадающий список: последние документы + ссылка на вкладку «На обработке»
  const noticePanel = (
    <div className="notice-panel">
      <div className="notice-panel-head">
        <span>{noticeTitle}</span>
        {noticeCount > 0 && <span className="notice-panel-count">{noticeCount}</span>}
      </div>
      {noticeRows.length === 0 ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={isAdmin ? "Новых документов нет" : "Отклонённых документов нет"}
        />
      ) : (
        <div className="notice-panel-list">
          {noticeRows.map((report) => (
            <button
              type="button"
              key={report.id}
              className="notice-item"
              onClick={() =>
                openNotice(
                  `/dashboard/reports/view/${report.type.id}/${report.type.tempId}/${report.id}`
                )
              }
            >
              <span className="notice-item-icon">
                <FileTextOutlined />
              </span>
              <span className="notice-item-body">
                <span className="notice-item-title">{report.type.title}</span>
                <span className="notice-item-meta">{report.company?.name}</span>
              </span>
              <span className="notice-item-time">
                {moment(report.updatedAt).fromNow()}
              </span>
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        className="notice-panel-all"
        onClick={() =>
          openNotice(
            `/dashboard/reports?tab=processing${isAdmin ? "" : `&statusId=${REJECTED_STATUS_ID}`}`
          )
        }
      >
        Все документы на обработке
      </button>
    </div>
  );

  const displayName = user.firstName || user.lastName || user.login || "";
  const initials = displayName.trim().charAt(0).toUpperCase() || "?";

  const logoutHandler = () => {
    logout();
    localStorage.removeItem("accessToken");
    resetTokenSession();
  };

  const userMenu = {
    items: [
      { key: "profile", icon: <UserOutlined />, label: "Профиль" },
      { type: "divider" },
      { key: "logout", icon: <LogoutOutlined />, label: "Выйти", danger: true },
    ],
    onClick: ({ key }) => {
      if (key === "profile") navigate("/dashboard/profile");
      if (key === "logout") logoutHandler();
    },
  };

  return (
    <div className="app-header">
      <Button
        type="text"
        className="app-header-toggler"
        icon={<MenuOutlined />}
        onClick={() => onPress()}
        aria-label="Меню"
      />
      <Tooltip title="Назад">
        <Button
          type="text"
          className="app-header-icon-btn"
          icon={<ArrowLeftOutlined />}
          onClick={() => navigate(-1)}
          aria-label="Назад"
        />
      </Tooltip>
      <div className="app-header-search">
        <Search />
      </div>
      <div className="app-header-right">
        <Dropdown
          open={noticeOpen}
          onOpenChange={setNoticeOpen}
          trigger={["click"]}
          placement="bottomRight"
          dropdownRender={() => noticePanel}
        >
          <Badge count={noticeCount} size="small" offset={[-6, 6]}>
            <Button
              type="text"
              className="app-header-icon-btn"
              icon={<BellOutlined />}
              aria-label={`${noticeTitle}: ${noticeCount}`}
            />
          </Badge>
        </Dropdown>
        <Dropdown menu={userMenu} trigger={["click"]} placement="bottomRight">
          <button type="button" className="app-header-user">
            <span className="app-header-avatar">{initials}</span>
            <span className="app-header-name">{displayName}</span>
            <DownOutlined className="app-header-caret" />
          </button>
        </Dropdown>
      </div>
    </div>
  );
}

export default Header;
