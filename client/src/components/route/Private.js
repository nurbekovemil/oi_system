import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useSelector } from "react-redux";
import { useEffect } from "react";
import Main from "../layout/Main";
import { useLazyCheckAuthQuery } from "../../store/services/auth-service";

const CHANGE_PASS_PATH = "/dashboard/change-pass";

const Private = () => {
  const { isAuthenticated, user } = useSelector((state) => state.auth);
  const { pathname } = useLocation();
  const hasToken = Boolean(localStorage.getItem("accessToken"));
  const [checkAuth, { isFetching, isUninitialized }] = useLazyCheckAuthQuery();

  useEffect(() => {
    if (!isAuthenticated && hasToken) {
      checkAuth();
    }
  }, [isAuthenticated, hasToken, checkAuth]);

  // Временный или устаревший пароль: сервер пускает только на смену пароля
  if (isAuthenticated && user?.changePass && pathname !== CHANGE_PASS_PATH) {
    return <Navigate to={CHANGE_PASS_PATH} replace />;
  }

  return (
    <>
      {isAuthenticated ? (
        <Main>
          <Outlet />
        </Main>
      ) : hasToken && (isFetching || isUninitialized) ? null : (
        <Navigate to="/" />
      )}
    </>
  );
};

export default Private;
