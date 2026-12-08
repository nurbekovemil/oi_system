import { Menu } from "antd";
import { Link, useLocation } from "react-router-dom";
import {
  DashboardOutlined,
  TeamOutlined,
  FileTextOutlined,
  IdcardOutlined,
  BankOutlined,
  ReadOutlined,
  FileProtectOutlined,
  HistoryOutlined,
} from "@ant-design/icons";
import logo from "../../assets/images/oi_logo.png";
import { useSelector } from "react-redux";
import BrandMark, { BrandSnow } from "./BrandMark";

const menuList = [
  {
    path: "/dashboard/profile",
    label: "Профиль",
    icon: <IdcardOutlined />,
    role: ["ADMIN", "USER", "MODERATOR"],
  },
  {
    path: "/dashboard",
    label: "Панель управления",
    icon: <DashboardOutlined />,
    role: ["ADMIN", "MODERATOR"],
  },
  {
    path: "/dashboard/reports",
    label: "Документы",
    icon: <FileTextOutlined />,
    role: ["ADMIN", "USER", "MODERATOR"],
  },
  {
    path: "/dashboard/users",
    label: "Пользователи",
    icon: <TeamOutlined />,
    role: ["ADMIN", "MODERATOR"],
  },
  {
    path: "/dashboard/companies",
    label: "Компании",
    icon: <BankOutlined />,
    role: ["ADMIN", "MODERATOR"],
  },
  {
    path: "/dashboard/journal",
    label: "Журнал действий",
    icon: <HistoryOutlined />,
    role: ["ADMIN", "MODERATOR"],
  },
  {
    path: "/dashboard/user-guide",
    label: "Руководство",
    icon: <ReadOutlined />,
    role: ["ADMIN", "USER", "MODERATOR"],
  },
  {
    path: "/dashboard/regulations",
    label: "Нормативные акты",
    icon: <FileProtectOutlined />,
    role: ["ADMIN", "USER", "MODERATOR"],
  },
];

// Пункт активен и на вложенных страницах: /dashboard/reports/view/... → «Документы».
// «/dashboard» совпадает только точно, иначе он был бы активен везде.
const isActivePath = (pathname, path) =>
  path === "/dashboard"
    ? pathname === path || pathname === `${path}/`
    : pathname === path || pathname.startsWith(`${path}/`);

function Sidenav() {
  const { pathname } = useLocation();
  const { user } = useSelector((state) => state.auth);

  const allowed = menuList.filter((menuItem) =>
    user.roles.some((userRole) => menuItem.role.includes(userRole.title))
  );
  const selected = allowed.find((m) => isActivePath(pathname, m.path));

  const menu = allowed.map((m) => ({
    key: m.path,
    label: (
      <Link to={m.path} className="sidenav-link">
        <span className="sidenav-icon">{m.icon}</span>
        <span className="sidenav-label">{m.label}</span>
      </Link>
    ),
  }));

  return (
    <div className="sidenav">
      <Link to="/dashboard/reports" className="sidenav-brand">
        <BrandSnow />
        <BrandMark />
        <span>Центр раскрытия информации</span>
      </Link>

      <Menu
        mode="inline"
        items={menu}
        selectedKeys={selected ? [selected.path] : []}
        className="sidenav-menu"
      />

      <img src={logo} alt="" className="sidenav-mark" aria-hidden="true" />
    </div>
  );
}

export default Sidenav;
