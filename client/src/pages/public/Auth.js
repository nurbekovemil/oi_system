import { useState } from "react";
import { Typography } from "antd";
import {
  CloudOutlined,
  KeyOutlined,
  LockOutlined,
  SafetyCertificateOutlined,
  UsbOutlined,
} from "@ant-design/icons";

import mark from "../../assets/images/oi_logo.png";
import BrandMark, { BrandSnow } from "../../components/layout/BrandMark";
import SignIn from "../../components/auth/SignIn";
import Rutoken from "../../components/auth/Rutoken";
import TokenLoginForm from "../../components/auth/TokenLoginForm";
import Eds from "../../components/auth/Eds";
import { SPLASH_REVEAL_AT_MS } from "../../components/layout/SplashScreen";

const { Title, Text } = Typography;
const currentYear = new Date().getFullYear();

// Знак на панели выезжает, когда заставка (SplashScreen) открывает страницу кругом;
// если страница открыта позже (например, после выхода) — почти без задержки.
// Карточка входа появляется, когда круг заставки уже начал открывать страницу
const enterDelay = () =>
  Math.max(SPLASH_REVEAL_AT_MS + 500 - performance.now(), 0) / 1000;
const markDelay = () =>
  `${Math.max(SPLASH_REVEAL_AT_MS + 300 - performance.now(), 150) / 1000}s`;

const methods = [
  { key: "login", icon: <LockOutlined />, label: "Логин", content: <SignIn /> },
  { key: "rutoken", icon: <UsbOutlined />, label: "РуТокен", content: <Rutoken /> },
  {
    key: "jacarta",
    icon: <SafetyCertificateOutlined />,
    label: "JaCarta",
    content: <TokenLoginForm kind="jacarta" />,
  },
  {
    key: "enotoken",
    icon: <KeyOutlined />,
    label: "EnoToken",
    content: <TokenLoginForm kind="enotoken" />,
  },
  { key: "eds", icon: <CloudOutlined />, label: "Облачная ЭЦП", content: <Eds /> },
];

// Страница входа: слева — о системе, справа — форма со способами входа
const Auth = () => {
  const [activeTab, setActiveTab] = useState("login");
  // Считаем один раз: при смене вкладки анимация не должна перезапускаться
  const [markAnimationDelay] = useState(markDelay);
  const [cardDelay] = useState(enterDelay);
  // Поля появляются после карточки; при смене способа входа — сразу
  const [fieldsDelay, setFieldsDelay] = useState(() => cardDelay + 0.35);
  const active = methods.find((m) => m.key === activeTab) || methods[0];

  return (
    <div className="auth-page">
      <aside className="auth-aside">
        <div className="auth-aside-brand">
          <BrandSnow />
          <BrandMark />
          <span>Центр раскрытия информации</span>
        </div>

        <div className="auth-aside-content">
          <h1 className="auth-aside-title">
            Раскрытие информации эмитентов
          </h1>
          <div className="auth-aside-accent" />
          <p className="auth-aside-text">
            Подготовка, подписание ЭЦП и публикация отчётов
            на Кыргызской фондовой бирже.
          </p>
        </div>

        <img
          src={mark}
          alt=""
          className="auth-aside-mark"
          aria-hidden="true"
          style={{ animationDelay: markAnimationDelay }}
        />

        <div className="auth-aside-footer">
          ЗАО «Кыргызская фондовая биржа» © {currentYear}
        </div>
      </aside>

      <main className="auth-main">
        {/* На телефоне фон страницы — как панель слева, со знаком в углу */}
        <img
          src={mark}
          alt=""
          className="auth-main-mark"
          aria-hidden="true"
          style={{ animationDelay: markAnimationDelay }}
        />
        <div className="auth-form-wrap">
          {/* На телефоне панели слева нет — показываем её фирменную плашку */}
          <div className="auth-mobile-brand">
            <BrandSnow />
            <BrandMark />
            <span>Центр раскрытия информации</span>
          </div>
          <div className="auth-card" style={{ "--enter-delay": `${cardDelay}s` }}>
            <Title level={3} className="auth-form-title">
              Вход
            </Title>
            <Text className="auth-form-subtitle">Выберите способ входа</Text>

            <div className="auth-methods" role="tablist">
              {methods.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  role="tab"
                  aria-selected={m.key === activeTab}
                  className={`auth-method${m.key === activeTab ? " is-active" : ""}`}
                  onClick={() => {
                    setActiveTab(m.key);
                    setFieldsDelay(0);
                  }}
                >
                  {m.icon}
                  <span>{m.label}</span>
                </button>
              ))}
            </div>

            <div
              className="auth-login-card auth-form-body"
              key={active.key}
              style={{ "--enter-delay": `${fieldsDelay}s` }}
            >
              {active.content}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Auth;
