import mark from "../../assets/images/oi_logo.png";

// Зима: с 1 декабря по конец февраля
const isWinter = (date = new Date()) => [11, 0, 1].includes(date.getMonth());

// Новогодний колпак: надет на верхний край блока с полосами,
// длинный кончик с помпоном свисает вдоль левого края.
// Координаты — в системе знака 512×512, всё, что за её пределами, видно (overflow).
const WinterHat = () => (
  <svg
    className="winter-hat"
    viewBox="0 0 512 512"
    aria-hidden="true"
    focusable="false"
  >
    {/* Отворот параллелен верхнему краю блока с полосами (наклон 40°),
        стоит над его серединой (141, 118) с зазором ~38;
        138,138 — центр отворота */}
    <g transform="translate(95 63) rotate(5) scale(0.82) translate(-138 -138)">
      <path
        d="M286 -10 C180 -70 20 -90 -50 -50 C-120 -10 -150 150 -140 300 C-110 280 -90 220 -70 160 C-50 220 -20 260 -10 286 Z"
        fill="#D93A3A"
      />
      <path
        d="M-10 286 C-20 260 -50 220 -70 160 C-90 220 -110 280 -140 300 C-150 150 -120 -10 -50 -50 L138 138 Z"
        fill="#B82D2D"
      />
      <rect
        x="-97"
        y="101"
        width="470"
        height="74"
        rx="37"
        fill="#fff"
        stroke="#B82D2D"
        strokeWidth="10"
        transform="rotate(-45 138 138)"
      />
      <circle cx="-140" cy="305" r="44" fill="#fff" />
    </g>
  </svg>
);

// Снежинки в фирменной плашке: позиция, размер, скорость и задержка
// разные у каждой, но постоянные, чтобы снег не «прыгал» при перерисовке
const FLAKES = Array.from({ length: 16 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  size: 2 + ((i * 7) % 3),
  duration: 4 + ((i * 13) % 5),
  delay: -((i * 29) % 9),
  drift: ((i % 2 ? 1 : -1) * (4 + (i % 4) * 3)),
}));

// Падающий снег за логотипом и названием; только зимой
export const BrandSnow = () =>
  isWinter() ? (
    <span className="brand-snow" aria-hidden="true">
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="brand-snowflake"
          style={{
            left: `${f.left}%`,
            width: f.size,
            height: f.size,
            animationDuration: `${f.duration}s`,
            animationDelay: `${f.delay}s`,
            "--drift": `${f.drift}px`,
          }}
        />
      ))}
    </span>
  ) : null;

// Знак биржи в фирменной плашке; зимой — в колпаке.
// Колпак рисуется поверх картинки и не меняет её размеров.
const BrandMark = () => (
  <span className="brand-mark">
    <img src={mark} alt="" />
    {isWinter() && <WinterHat />}
  </span>
);

export default BrandMark;
