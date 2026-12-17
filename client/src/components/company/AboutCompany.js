import React from "react";
import { Card, Col, Descriptions, Row, Space, Typography } from "antd";
import moment from "moment";
import { filled } from "../user/userUi";
import {
  CompanyDisclosureTags,
  ListingCategoryTag,
  ProfileStatusTag,
} from "./companyMeta";

const { Title, Text } = Typography;

const notSet = <Text type="secondary">не указано</Text>;
const orDash = (value) => filled(value) || notSet;
// ИНН из одних нулей — заглушка из старой базы
const innOrDash = (inn) => (filled(inn) && !/^0+$/.test(inn) ? inn : notSet);

const Section = ({ title, children }) => (
  <Col xs={24} lg={12}>
    <Card
      bordered={false}
      className="criclebox mb-24"
      title={<Title level={5} style={{ margin: 0 }}>{title}</Title>}
    >
      <Descriptions column={1} size="small" className="user-desc">
        {children}
      </Descriptions>
    </Card>
  </Col>
);

// Профиль эмитента в стиле карточки пользователя: каждый блок — отдельная карточка
const AboutCompany = ({ data }) => (
  <Row gutter={[24, 0]} className="user-cards">
    <Section title="Основные данные">
      <Descriptions.Item label="Название">{orDash(data.name)}</Descriptions.Item>
      <Descriptions.Item label="Правовая форма">{orDash(data.opforma)}</Descriptions.Item>
      <Descriptions.Item label="Код на бирже">{orDash(data.kod)}</Descriptions.Item>
      <Descriptions.Item label="ИНН">{innOrDash(data.inn)}</Descriptions.Item>
      <Descriptions.Item label="Вид деятельности">{orDash(data.activity)}</Descriptions.Item>
      <Descriptions.Item label="Отрасль">{orDash(data.industry)}</Descriptions.Item>
      <Descriptions.Item label="Статус профиля">
        {data.profile_status ? <ProfileStatusTag value={data.profile_status} /> : notSet}
      </Descriptions.Item>
    </Section>

    <Section title="Контакты и руководство">
      <Descriptions.Item label="Руководитель">{orDash(data.director)}</Descriptions.Item>
      <Descriptions.Item label="Должность">{orDash(data.position)}</Descriptions.Item>
      <Descriptions.Item label="Главный бухгалтер">{orDash(data.accounting)}</Descriptions.Item>
      <Descriptions.Item label="Телефон">{orDash(data.phone_number)}</Descriptions.Item>
      <Descriptions.Item label="Почта">{orDash(data.email)}</Descriptions.Item>
      <Descriptions.Item label="Адрес">{orDash(data.address)}</Descriptions.Item>
    </Section>

    <Section title="Листинг и раскрытие информации">
      <Descriptions.Item label="По отчётам">
        <Space size={6} wrap>
          <CompanyDisclosureTags company={data} empty={notSet} />
        </Space>
      </Descriptions.Item>
      <Descriptions.Item label="Категория листинга">
        {data.listing_category ? <ListingCategoryTag value={data.listing_category} /> : notSet}
      </Descriptions.Item>
      <Descriptions.Item label="Дата листинга">
        {data.listing_date ? moment(data.listing_date).format("DD.MM.YYYY") : notSet}
      </Descriptions.Item>
    </Section>

    <Section title="Участники рынка">
      <Descriptions.Item label="Аудитор">{orDash(data.auditor)}</Descriptions.Item>
      <Descriptions.Item label="Регистратор">{orDash(data.registrar)}</Descriptions.Item>
      <Descriptions.Item label="Маркет-мейкер">{orDash(data.market_maker)}</Descriptions.Item>
    </Section>
  </Row>
);

export default AboutCompany;
