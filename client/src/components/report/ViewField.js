import { formatDisplayValue, isNumericDisplay } from "../../utils/formatDisplayValue";

// Строка «подпись — значение» для просмотра отчёта.
// Без label значение занимает всю ширину (dynamic_textarea после заголовка).
const ViewField = ({ label, value }) => {
  const text = formatDisplayValue(value);
  const empty = text === "";
  const numeric = !empty && isNumericDisplay(text);

  return (
    <div className={`rv-field${label ? "" : " rv-field--full"}`}>
      {label && <div className="rv-label">{label}</div>}
      <div
        className={`rv-value${numeric ? " rv-value--num" : ""}${
          empty ? " rv-value--empty" : ""
        }`}
      >
        {empty ? "—" : text}
      </div>
    </div>
  );
};

export default ViewField;
