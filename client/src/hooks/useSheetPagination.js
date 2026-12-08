import { useEffect } from "react";

// Делит длинный лист отчёта (.report-view) на страницы A4 только на экране.
// Блоки, которые не помещаются на текущую страницу, сдвигаются на следующую,
// между страницами рисуется серый промежуток. Для печати всё это скрыто CSS —
// там страницы делит сам браузер по @page.
//
// Блоки: колонки формы (поля, заголовки, таблицы). Слишком высокие блоки
// делятся дальше: таблица antd — по строкам, сетка «rows» — по линиям.

const MM = 96 / 25.4; // px в 1 мм
const PAGE_H = 297 * MM;
const GAP = 28; // промежуток между листами, px
// Если при переносе блока целиком на странице остаётся больше этой доли
// свободного места, блок (таблица, сетка) делится по строкам
const MAX_EMPTY_SHARE = 0.25;
const MOBILE_QUERY = "(max-width: 860px)";

const PUSH_ATTR = "data-pg-push";

const reset = (sheet) => {
  sheet
    .querySelectorAll(".pg-spacer, .pg-gap, .pg-num")
    .forEach((el) => el.remove());
  sheet.querySelectorAll(`[${PUSH_ATTR}]`).forEach((el) => {
    el.style.marginTop = "";
    el.removeAttribute(PUSH_ATTR);
  });
  sheet.style.minHeight = "";
};

const topOf = (el, sheetTop) => el.getBoundingClientRect().top - sheetTop;

const isHeading = (col) => {
  const first = col.firstElementChild;
  if (!first) return false;
  return (
    first.matches("h1, h2, h3, h4, h5, .ant-space") &&
    col.getBoundingClientRect().height < 120
  );
};

// Линии сетки «rows»: колонки с одинаковым верхом
const gridLines = (grid) => {
  const lines = [];
  let current = null;
  let currentTop = null;
  [...grid.children].forEach((col) => {
    const t = Math.round(col.getBoundingClientRect().top);
    if (current && Math.abs(t - currentTop) < 2) {
      current.push(col);
    } else {
      current = [col];
      currentTop = t;
      lines.push(current);
    }
  });
  return lines.map((cols) => ({ kind: "line", els: cols }));
};

// Делит блок на строки: таблица antd — по <tr>, сетка «rows» — по линиям,
// список документов листингового отчёта — по строкам списка.
// null, если делить нечего
const split = (col) => {
  const rows = col.querySelectorAll(".ant-table-tbody > tr");
  if (rows.length) {
    return [...rows].map((tr) => ({ kind: "tr", els: [tr] }));
  }
  const listRows = col.querySelectorAll(".lg-list > .lg-row");
  if (listRows.length) {
    return [...listRows].map((row) => ({ kind: "block", els: [row] }));
  }
  const grids = [...col.children].filter((c) => c.classList.contains("ant-row"));
  if (grids.length) {
    // Шапка сетки + линии основной сетки
    const [head, ...rest] = grids;
    const units = [{ kind: "block", els: [head], heading: true }];
    rest.forEach((g) => units.push(...gridLines(g)));
    return units;
  }
  return null;
};

// Высокие блоки сразу делятся, остальные остаются целыми
const expand = (col, maxH) => {
  if (col.getBoundingClientRect().height > maxH) {
    const parts = split(col);
    if (parts) return parts;
  }
  return [{ kind: "block", els: [col], heading: isHeading(col) }];
};

const push = (unit, px) => {
  if (unit.kind === "tr") {
    const tr = unit.els[0];
    const spacer = document.createElement("tr");
    spacer.className = "pg-spacer";
    const td = document.createElement("td");
    // Ровно столько колонок, сколько в строке: лишние колонки (colSpan=100)
    // в таблице с table-layout: fixed сжимают настоящие до нескольких px
    td.colSpan = [...tr.cells].reduce((n, c) => n + (c.colSpan || 1), 0) || 1;
    td.style.cssText = `height:${px}px;padding:0;border:0;background:#fff`;
    spacer.appendChild(td);
    tr.parentNode.insertBefore(spacer, tr);
    return;
  }
  if (unit.kind === "line") {
    // Белая вставка на всю ширину сетки: переносит линию и закрывает рамку
    // сетки, чтобы её вертикальные линии не тянулись через разрыв листа
    const first = unit.els[0];
    const spacer = document.createElement("div");
    spacer.className = "pg-spacer";
    spacer.style.cssText =
      `flex:0 0 calc(100% + 2px);max-width:none;height:${px}px;` +
      "margin:0 -1px;background:#fff;position:relative;z-index:1";
    first.parentNode.insertBefore(spacer, first);
    return;
  }
  unit.els.forEach((el) => {
    const prev = parseFloat(el.style.marginTop) || 0;
    el.style.marginTop = `${prev + px}px`;
    el.setAttribute(PUSH_ATTR, "");
  });
};

const paginate = (sheet) => {
  reset(sheet);
  if (window.matchMedia(MOBILE_QUERY).matches) return;

  const cs = getComputedStyle(sheet);
  const padTop = parseFloat(cs.paddingTop);
  const padBottom = parseFloat(cs.paddingBottom);
  const contentH = PAGE_H - padTop - padBottom;
  const step = PAGE_H + GAP;

  const form = sheet.querySelector("form");
  if (!form) return;
  const blocks = [];
  [...form.children].forEach((row, i, all) => {
    // Основная сетка формы — по колонкам; нижняя строка (ЭЦП) — целиком
    if (i === 0 && all.length > 1) blocks.push(...row.children);
    else blocks.push(row);
  });
  // Колонки, стоящие в одном ряду (поля по два), переносятся вместе
  const units = [];
  let rowTop = null;
  blocks.forEach((b) => {
    const t = Math.round(b.getBoundingClientRect().top);
    const last = units[units.length - 1];
    if (last && last.kind === "block" && rowTop !== null && Math.abs(t - rowTop) < 2) {
      last.els.push(b);
      last.heading = false;
      return;
    }
    rowTop = t;
    units.push(...expand(b, contentH));
  });

  for (let i = 0; i < units.length; i++) {
    const unit = units[i];
    const sheetTop = sheet.getBoundingClientRect().top;
    const els = unit.els;
    const top = Math.min(...els.map((el) => topOf(el, sheetTop)));
    const bottom = Math.max(
      ...els.map((el) => topOf(el, sheetTop) + el.getBoundingClientRect().height)
    );
    if (bottom - top <= 0) continue;

    const page = Math.floor(top / step);
    const limit = page * step + PAGE_H - padBottom;
    const nextStart = (page + 1) * step + padTop;
    // Блок уже начинается с верха страницы, либо больше страницы — не двигаем
    const atPageTop = top <= page * step + padTop + 1;
    if (bottom <= limit || atPageTop || bottom - top > contentH) continue;

    // Перенос целиком оставит много пустого места — делим блок по строкам
    if (unit.kind === "block" && (limit - top) / contentH > MAX_EMPTY_SHARE) {
      const parts = split(unit.els[0]);
      if (parts && parts.length > 1) {
        units.splice(i, 1, ...parts);
        i--;
        continue;
      }
    }

    // Заголовок не оставляем последним на странице: переносим вместе с блоком
    const prev = units[i - 1];
    if (prev && prev.heading) {
      const prevTop = Math.min(...prev.els.map((el) => topOf(el, sheetTop)));
      if (prevTop > page * step + padTop + 1 && Math.floor(prevTop / step) === page) {
        push(prev, nextStart - prevTop);
        continue;
      }
    }
    push(unit, nextStart - top);
  }

  // Число страниц и промежутки между ними
  const sheetTop = sheet.getBoundingClientRect().top;
  const contentBottom =
    topOf(form, sheetTop) + form.getBoundingClientRect().height + padBottom;
  const pages = Math.max(1, Math.ceil((contentBottom + GAP) / step));
  sheet.style.minHeight = `${pages * PAGE_H + (pages - 1) * GAP}px`;

  for (let p = 0; p < pages; p++) {
    if (pages > 1) {
      const num = document.createElement("div");
      num.className = "pg-num";
      num.textContent = `${p + 1} / ${pages}`;
      num.style.top = `${p * step + PAGE_H - padBottom / 2 - 8}px`;
      sheet.appendChild(num);
    }
    if (p < pages - 1) {
      const gap = document.createElement("div");
      gap.className = "pg-gap";
      gap.style.top = `${p * step + PAGE_H}px`;
      gap.style.height = `${GAP}px`;
      sheet.appendChild(gap);
    }
  }
};

export const useSheetPagination = (sheetRef, enabled, deps = []) => {
  useEffect(() => {
    const sheet = sheetRef.current;
    if (!enabled || !sheet) return undefined;

    let frame = 0;
    let lastKey = "";
    let alive = true;
    const form = sheet.querySelector("form");
    // Ключ — ширина листа и высота формы. Высоту самого листа брать нельзя:
    // paginate фиксирует её через minHeight по числу страниц, и если
    // содержимое подрастёт (догрузились шрифты, иконки), лист не изменится,
    // пересчёта не будет, а строка уедет в промежуток между листами.
    const sizeKey = () =>
      `${sheet.offsetWidth}x${form ? form.offsetHeight : sheet.offsetHeight}`;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        paginate(sheet);
        lastKey = sizeKey();
      });
    };

    // Пересчёт при изменении содержимого или ширины. Собственные правки
    // записаны в lastKey, поэтому повторный вызов ничего не меняет.
    const observer = new ResizeObserver(() => {
      if (sizeKey() !== lastKey) schedule();
    });
    observer.observe(sheet);
    if (form) observer.observe(form);
    schedule();
    // Шрифты могут догрузиться позже и поменять высоту строк
    document.fonts?.ready.then(() => {
      if (alive) schedule();
    });

    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      reset(sheet);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);
};
