import { Table, Avatar, Typography, Tag, Spin, Button, Modal } from "antd";
import {
  CheckCircleOutlined,
  SyncOutlined,
  ClockCircleOutlined,
  FileTextOutlined,
} from "@ant-design/icons";
import { useGetOldReportsQuery } from "../../store/services/report-service";

import { useState } from "react";
const { Title } = Typography;

const StatusTag = ({ type, title }) => {
  const statusToTag = {
    confirm: { icon: <CheckCircleOutlined />, color: "success" },
    processing: { icon: <SyncOutlined spin />, color: "processing" },
    saved: { icon: <ClockCircleOutlined />, color: "default" },
  };

  const tagData = statusToTag[type] || { icon: null, color: "default" };

  return (
    <Tag icon={tagData.icon} color={tagData.color}>
      {title}
    </Tag>
  );
};

const columns = [
  {
    title: "Тип документа",
    dataIndex: "type",
    key: "type",
  },
  {
    title: "Компания",
    dataIndex: "report",
    key: "report",
  },
  {
    title: "Дата отправки / принятия",
    dataIndex: "date",
    key: "date",
    width: "20%",
  },

  {
    title: "Статус",
    key: "status",
    dataIndex: "status",
    width: "10%",
  },
  // {
  //   title: "Действие",
  //   key: "action",
  //   dataIndex: "action",
  // },
];

const listingView = (report) => {
  const config = {
    title: `${report.company_name} : ${report.typedoc}`,
    content: (
      <>
      {Object.values(JSON.parse(report.doc.docs)).map((file, index) => (
        <><a href={`https://m.kse.kg/api/${file.file}`} target="_blank" key={index}>{file.title}</a><br/></>
      ))}
      </>
    ),
  };
  Modal.info(config)
}
function OldReports() {
  const {
    data: dataReports,
    isSuccess: isSuccessReports,
    isLoading: isLoadingReports,
  } = useGetOldReportsQuery();
  const reports =
    isSuccessReports &&
    dataReports.map((report) => ({
      key: report.id,
      // Первая колонка: иконка + тип документа ссылкой на документ
      type: (
        <Avatar.Group>
          <Avatar
            className="shape-avatar"
            shape="square"
            size={40}
            style={{
              backgroundColor: "#57b6c0",
            }}
            icon={<FileTextOutlined />}
          ></Avatar>
          <div className="avatar-info" title={report.typedoc}>
            {report.type == 1 ? (
              <Title
                level={5}
                type="link"
                style={{ color: "#1890ff", cursor: "pointer" }}
                onClick={() => listingView(report)}
              >
                {report.typedoc}
              </Title>
            ) : (
              <Title level={5}>
                <a
                  target="_blank"
                  rel="noreferrer"
                  href={`http://www.kse.kg/${
                    report.type == 2
                      ? `files/BusinessReports/${report.linkkse}`
                      : `ru/RussianAllNewsBlog/${report.linkkse}`
                  }`}
                >
                  {report.typedoc}
                </a>
              </Title>
            )}
          </div>
        </Avatar.Group>
      ),
      report: (
        <div className="report-company-cell" title={report.company_name}>
          {report.company_name}
        </div>
      ),
      date: (
        <>
          <div className="author-info">
            <p>
              {report.datesend} | {report.confirmdate}
            </p>
          </div>
        </>
      ),
      status: (
        <>
          <StatusTag type={"confirm"} title={"принят"} />
        </>
      ),
      // action: (
      //   <>
      //     <Button
      //       type="link"
      //       href={`http://www.kse.kg/${
      //         report.type == 2
      //           ? `files/BusinessReports/${report.linkkse}`
      //           : report.type == 1
      //           ? "ru/Listing"
      //           : `ru/RussianAllNewsBlog/${report.linkkse}`
      //       }`}
      //       target="_blank"
      //     >
      //       Посмотреть
      //     </Button>
      //   </>
      // ),
    }));
  return (
    <>
      {isLoadingReports ? (
        <div
          style={{ padding: "16px 25px" }}
          className="d-flex justify-content-center"
        >
          <Spin />
        </div>
      ) : (
          <Table
            columns={columns}
            dataSource={reports}
            className="ant-border-space"
            tableLayout="fixed"
          />
          
        
      )}
    </>
  );
}

export default OldReports;
