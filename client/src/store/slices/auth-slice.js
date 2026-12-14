import { createSlice } from "@reduxjs/toolkit";
import authApi from "../services/auth-service";
import userApi from "../services/user-service";

const initialState = {
  isAuthenticated: false,
  user: null,
};

const setCredentials = (state, action) => {
  localStorage.setItem("accessToken", action.payload.tokens.accessToken);
  state.isAuthenticated = true;
  state.user = action.payload.user;
};

const logoutHandler = (state, action) => {
  localStorage.removeItem("accessToken");
  state.isAuthenticated = false;
  state.user = null;
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    logout: logoutHandler,
  },
  extraReducers: (builder) => {
    builder.addMatcher(authApi.endpoints.login.matchFulfilled, setCredentials);
    builder.addMatcher(authApi.endpoints.rutoken.matchFulfilled, setCredentials);
    builder.addMatcher(authApi.endpoints.loginToken.matchFulfilled, setCredentials);
    builder.addMatcher(authApi.endpoints.cloudEdsConfirmPinCode.matchFulfilled, setCredentials);
    builder.addMatcher(authApi.endpoints.checkAuth.matchFulfilled, setCredentials);
    builder.addMatcher(authApi.endpoints.changePassword.matchFulfilled, setCredentials);
    builder.addMatcher(authApi.endpoints.logout.matchFulfilled, logoutHandler);
    // Профиль сохранён — обновляем данные пользователя без перезагрузки
    builder.addMatcher(userApi.endpoints.updateProfile.matchFulfilled, (state, action) => {
      if (state.user) state.user = { ...state.user, ...action.payload };
    });
  },
});
export const { logout } = authSlice.actions;

export default authSlice.reducer;
