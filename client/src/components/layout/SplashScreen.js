import { useEffect, useLayoutEffect, useRef, useState } from "react";
import mark from "../../assets/images/oi_logo.png";

const WORDS = ["Центр", "раскрытия", "информации"];

// Тайминги (мс от загрузки заставки)
const SHOW_MS = 1800; // буквы появились — начинаем уход
const FLY_MS = 700; // знак летит в левый верхний угол
const REVEAL_DELAY_MS = FLY_MS + 60; // круг открывается, когда знак уже на месте
const REVEAL_MS = 1400; // каждый круг расширяется за это время
const SECOND_CIRCLE_DELAY_MS = 220; // второй круг идёт следом за первым

// Момент, когда круг начинает открывать страницу (для анимаций страницы входа)
export const SPLASH_REVEAL_AT_MS = SHOW_MS + REVEAL_DELAY_MS;

// Логотип, на место которого прилетит знак: панель входа или боковое меню
const TARGETS = [
  ".auth-aside-brand img",
  ".auth-mobile-brand img",
  ".sidenav-brand img",
];

const findTarget = () => {
  for (const selector of TARGETS) {
    for (const el of document.querySelectorAll(selector)) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && rect.top < window.innerHeight) {
        const style = window.getComputedStyle(el);
        return {
          rect,
          padding: style.padding,
          background: style.backgroundColor,
          radius: style.borderRadius,
          filter: style.filter,
        };
      }
    }
  }
  // Логотипа нет (например, на телефоне): левый верхний угол, знак затем тает
  return {
    orphan: true,
    rect: { left: 24, top: 24, width: 36, height: 36 },
    padding: "0px",
    background: "transparent",
    radius: "0px",
    filter: "brightness(0) invert(1)",
  };
};

// Плавный разгон и плавное торможение без рывка в середине
const easeInOut = (t) => -(Math.cos(Math.PI * t) - 1) / 2;

// Заставка при каждой загрузке страницы: буквы появляются по одной, затем знак
// улетает в левый верхний угол на место логотипа, а заставка исчезает
// расширяющимся кругом, открывая страницу
const SplashScreen = () => {
  const [phase, setPhase] = useState("show"); // show → fly → reveal → gone
  const [markStyle, setMarkStyle] = useState(null);
  const slotRef = useRef(null);
  const bgRef = useRef(null);
  const waveRef = useRef(null);
  // Без круга и полёта знака — просто растворяемся: при сниженной анимации
  // и на публичной странице отчёта (там нет логотипа, куда лететь знаку)
  const reduceMotion = useRef(
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ||
      window.location.pathname.startsWith("/report/")
  );

  // Знак стоит над «слотом» в разметке заставки, но не внутри слоя с кругом,
  // чтобы круг его не вырезал
  useLayoutEffect(() => {
    const place = () => {
      const rect = slotRef.current?.getBoundingClientRect();
      if (!rect) return;
      setMarkStyle((prev) =>
        prev?.flying
          ? prev
          : { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
      );
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, []);

  useEffect(() => {
    const timers = [];
    let frame;
    const later = (ms, fn) => timers.push(window.setTimeout(fn, ms));

    if (reduceMotion.current) {
      later(SHOW_MS, () => setPhase("fade"));
      later(SHOW_MS + 500, () => setPhase("gone"));
      return () => timers.forEach(window.clearTimeout);
    }

    later(SHOW_MS, () => {
      const target = findTarget();
      const { rect } = target;
      setPhase("fly");
      setMarkStyle({
        flying: true,
        orphan: target.orphan,
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        padding: target.padding,
        background: target.background,
        borderRadius: target.radius,
        filter: target.filter,
      });

      // Круг растёт из центра логотипа до самого дальнего угла экрана
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxRadius =
        Math.hypot(Math.max(cx, window.innerWidth - cx), Math.max(cy, window.innerHeight - cy));

      later(REVEAL_DELAY_MS, () => {
        setPhase("reveal");
        // Градиент волны расходится из логотипа вместе с кругами
        if (waveRef.current) {
          waveRef.current.style.setProperty("--cx", `${cx}px`);
          waveRef.current.style.setProperty("--cy", `${cy}px`);
        }
        const start = performance.now();
        // Круг с чётким краем: прозрачно внутри, слой виден снаружи
        const cut = (el, r) => {
          if (!el) return;
          const mask = `radial-gradient(circle at ${cx}px ${cy}px, transparent ${r}px, #000 ${r + 0.5}px)`;
          el.style.webkitMaskImage = mask;
          el.style.maskImage = mask;
        };
        const radius = (elapsed) =>
          easeInOut(Math.min(Math.max(elapsed / REVEAL_MS, 0), 1)) * maxRadius;
        // Два круга: первый открывает светлую волну, второй следом — страницу
        const step = (now) => {
          const elapsed = now - start;
          cut(bgRef.current, radius(elapsed));
          cut(waveRef.current, radius(elapsed - SECOND_CIRCLE_DELAY_MS));
          if (elapsed < REVEAL_MS + SECOND_CIRCLE_DELAY_MS) {
            frame = requestAnimationFrame(step);
          } else setPhase("gone");
        };
        frame = requestAnimationFrame(step);
      });
    });

    return () => {
      timers.forEach(window.clearTimeout);
      cancelAnimationFrame(frame);
    };
  }, []);

  if (phase === "gone") return null;

  let index = 0;
  return (
    <div
      className={`splash-screen is-${phase}${markStyle?.orphan ? " is-orphan" : ""}`}
      aria-hidden="true"
    >
      <div className="splash-wave" ref={waveRef} />
      <div className="splash-bg" ref={bgRef}>
        <div className="splash-mark-slot" ref={slotRef} />
        <div className="splash-title">
          {WORDS.map((word) => (
            <span className="splash-word" key={word}>
              {word.split("").map((char) => {
                const delay = 0.2 + index++ * 0.025;
                return (
                  <span
                    key={`${char}-${index}`}
                    className="splash-letter"
                    style={{ animationDelay: `${delay}s` }}
                  >
                    {char}
                  </span>
                );
              })}
            </span>
          ))}
        </div>
      </div>
      {markStyle && (
        <img
          src={mark}
          alt=""
          className="splash-mark"
          style={{
            left: markStyle.left,
            top: markStyle.top,
            width: markStyle.width,
            height: markStyle.height,
            ...(markStyle.flying
              ? {
                  padding: markStyle.padding,
                  background: markStyle.background,
                  borderRadius: markStyle.borderRadius,
                  filter: markStyle.filter,
                  transitionDuration: `${FLY_MS}ms`,
                }
              : null),
          }}
        />
      )}
    </div>
  );
};

export default SplashScreen;
