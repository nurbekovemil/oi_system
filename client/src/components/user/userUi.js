import { Avatar, Modal, Tag, Tooltip, Typography, message } from "antd";
import moment from "moment";

// Общие элементы раздела «Пользователи»: аватар, статус, роль, окна паролей

const AVATAR_COLORS = [
  ["#e8f6f7", "#2f8f9a"],
  ["#eeedfe", "#3c3489"],
  ["#faece7", "#712b13"],
  ["#eaf3de", "#27500a"],
  ["#fbeaf0", "#72243e"],
  ["#e6f1fb", "#0c447c"],
  ["#faeeda", "#633806"],
];

// В базе вместо пустых значений часто стоит «-»
export const filled = (value) => {
  const text = String(value ?? "").trim();
  return text && !/^[-–—]+$/.test(text) ? text : "";
};

export const fullName = (user) =>
  [filled(user?.lastName), filled(user?.firstName)].filter(Boolean).join(" ");

export const initials = (user) => {
  const name = fullName(user);
  const source = name || user?.login || "?";
  const parts = source.split(/\s+/).filter(Boolean);
  const letters =
    parts.length > 1 ? parts[0][0] + parts[1][0] : source.slice(0, 2);
  return letters.toUpperCase();
};

export const UserAvatar = ({ user, size = 34 }) => {
  const key = String(user?.login || user?.id || "");
  const hash = [...key].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const [bg, fg] = AVATAR_COLORS[hash % AVATAR_COLORS.length];
  return (
    <Avatar
      size={size}
      style={{
        background: bg,
        color: fg,
        fontWeight: 500,
        fontSize: Math.round(size * 0.38),
        flex: "none",
      }}
    >
      {initials(user)}
    </Avatar>
  );
};

export const STATUS_OPTIONS = [
  { value: "active", label: "Активен" },
  { value: "locked", label: "Заблокирован" },
  { value: "temp", label: "Временный пароль" },
  { value: "expired", label: "Пароль устарел" },
  { value: "change", label: "Нужно сменить пароль" },
];

const STATUS_META = {
  active: { color: "success", label: "Активен" },
  locked: { color: "error", label: "Заблокирован" },
  temp: {
    color: "gold",
    label: "Временный пароль",
    hint: "Пользователь должен сменить пароль при следующем входе",
  },
  expired: {
    color: "orange",
    label: "Пароль устарел",
    hint: "Система попросит сменить пароль при следующем входе",
  },
};

export const StatusTag = ({ user }) => {
  const meta = STATUS_META[user?.status];
  if (!meta) return null;
  const label =
    user.status === "locked" && user.lockedUntil
      ? `Заблокирован до ${moment(user.lockedUntil).format("HH:mm")}`
      : meta.label;
  const tag = (
    <Tag color={meta.color} style={{ marginRight: 0 }}>
      {label}
    </Tag>
  );
  return meta.hint ? <Tooltip title={meta.hint}>{tag}</Tooltip> : tag;
};

export const ROLE_OPTIONS = [
  { value: "ADMIN", label: "Администратор" },
  { value: "MODERATOR", label: "Модератор" },
  { value: "USER", label: "Пользователь" },
];

const ROLE_COLORS = { ADMIN: "cyan", MODERATOR: "geekblue" };

export const RoleTag = ({ role }) => {
  if (!role) return null;
  const label =
    ROLE_OPTIONS.find((r) => r.value === role.title)?.label ||
    role.description ||
    role.title;
  return (
    <Tag color={ROLE_COLORS[role.title]} style={{ marginRight: 0 }}>
      {label}
    </Tag>
  );
};

// Окно с одноразовым паролем: показывается администратору один раз
export const showTempPassword = (
  { login, password, expiresAt },
  { title = "Пароль сброшен", onClose } = {}
) => {
  const text = `Логин: ${login}\nВременный пароль: ${password}`;
  Modal.success({
    width: 480,
    title,
    content: (
      <>
        <p>
          Передайте пользователю временный пароль. При входе система попросит
          сменить его на собственный.
        </p>
        <p>
          Логин: <Typography.Text strong>{login}</Typography.Text>
          <br />
          Временный пароль:{" "}
          <Typography.Text strong code copyable={{ text: password }}>
            {password}
          </Typography.Text>
        </p>
        {expiresAt && (
          <Typography.Text type="secondary">
            Действует до {new Date(expiresAt).toLocaleString("ru-RU")}. Пароль
            больше не будет показан.
          </Typography.Text>
        )}
      </>
    ),
    okText: "Скопировать и закрыть",
    onOk: () => {
      navigator.clipboard
        ?.writeText(text)
        .then(() => message.success("Скопировано"))
        .catch(() => {});
      onClose?.();
    },
  });
};

// Подтверждение и сброс пароля
export const confirmResetPassword = (user, resetUserPass) =>
  Modal.confirm({
    title: `Сбросить пароль ${user.login}?`,
    content:
      "Будет создан одноразовый пароль, текущий перестанет действовать, а пользователь выйдет из системы на всех устройствах.",
    okText: "Сбросить",
    cancelText: "Отмена",
    okButtonProps: { danger: true },
    onOk: async () => {
      try {
        const result = await resetUserPass({ userId: user.id }).unwrap();
        showTempPassword(result);
      } catch (e) {
        // Ошибку показывает message-slice
      }
    },
  });

export const confirmUnlock = (user, unlockUser) =>
  Modal.confirm({
    title: `Разблокировать ${user.login}?`,
    content:
      "Счётчик неудачных попыток входа обнулится, и пользователь сможет войти сразу.",
    okText: "Разблокировать",
    cancelText: "Отмена",
    onOk: async () => {
      try {
        await unlockUser(user.id).unwrap();
        message.success(`Учётная запись ${user.login} разблокирована`);
      } catch (e) {
        // Ошибку показывает message-slice
      }
    },
  });
