import { Button } from "antd";
import { FileTextOutlined } from "@ant-design/icons";
import moment from "moment";
import ViewField from "./ViewField";
import { formatFileLabel } from "../../utils/formatDisplayValue";

// Просмотр Приложения 2-1, загруженного файлом: период, дата публикации, файл
const FileReportView = ({ content }) => {
  const { period, year, publication_date, report_file } = content;
  const file = report_file?.[0];
  const isPdf = file?.mimetype === "application/pdf";

  return (
    <div className="file-report">
      <div className="file-report__grid">
        <ViewField
          label="Период отчета"
          value={period == 5 ? "Годовой отчет" : `${period} квартал`}
        />
        <ViewField label="Год" value={year} />
        <ViewField
          label="Дата публикации"
          value={moment(publication_date, "YYYY-MM-DD").format("DD.MM.YYYY")}
        />
      </div>
      {file && (
        <>
          <Button
            type="link"
            className="file-report__link"
            icon={<FileTextOutlined />}
            href={file.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {formatFileLabel(file.name)}
          </Button>
          {/* Word браузер не показывает — для него только ссылка */}
          {isPdf && (
            <iframe
              className="file-report__preview"
              src={file.url}
              title="Приложение 2-1"
            />
          )}
        </>
      )}
    </div>
  );
};

export default FileReportView;
