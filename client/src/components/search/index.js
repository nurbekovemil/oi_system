import React from "react";
import { Input, message } from "antd";
import { SearchOutlined, LoadingOutlined } from "@ant-design/icons";
import { useLazyGlobalSearchQuery } from "../../store/services/search-service";
import { useNavigate } from "react-router-dom";

// Поиск в шапке: ищет от 3 символов по Enter и открывает страницу результатов
const Search = () => {
  const navigate = useNavigate();
  const [globalSearch, { isFetching }] = useLazyGlobalSearchQuery();

  const handlerSearch = (event) => {
    const value = event.target.value.trim();
    if (value.length < 3) {
      message.info("Введите хотя бы 3 символа");
      return;
    }
    globalSearch(value)
      .unwrap()
      .then(() => navigate("/dashboard/search"))
      .catch(() => message.error("Не удалось выполнить поиск. Попробуйте ещё раз."));
  };

  return (
    <Input
      className="header-search"
      allowClear
      prefix={isFetching ? <LoadingOutlined /> : <SearchOutlined />}
      placeholder="Поиск по документам…"
      onPressEnter={handlerSearch}
    />
  );
};
export default Search;
