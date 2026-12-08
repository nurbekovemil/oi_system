import { api } from "../api";

const authApi = api.injectEndpoints({
  endpoints: (builder) => ({
    login: builder.mutation({
      query: (data) => ({
        url: "auth/login",
        method: "POST",
        body: data,
      }),
      invalidatesTags: ["Reports"],
    }),
    checkAuth: builder.query({
      query: () => ({
        url: "auth/refresh",
        method: "GET",
      }),
      providesTags: ["getMe"],
    }),
    logout: builder.query({
      query: () => ({
        url: "auth/logout",
        method: "GET",
      }),
    }),
    rutoken: builder.mutation({
      query: (data) => ({
        url: "auth/rutoken",
        method: "POST",
        body: data
      }),
    }),
    cloudEdsSendPinCode: builder.mutation({
      query: (data) => ({
        url: "auth/cloud-eds-pin",
        method: "POST",
        body: data
      }),
    }),
    cloudEdsConfirmPinCode: builder.mutation({
      query: (data) => ({
        url: "auth/cloud-eds-confirm",
        method: "POST",
        body: data
      }),
    }),
    getTokenChallenge: builder.mutation({
      query: () => ({
        url: "auth/token/challenge",
        method: "POST",
      }),
    }),
    loginToken: builder.mutation({
      query: (data) => ({
        url: "auth/token/login",
        method: "POST",
        body: data,
      }),
    }),
    // Смена своего пароля; в ответ приходит новая сессия
    changePassword: builder.mutation({
      query: (data) => ({
        url: "auth/change-password",
        method: "PUT",
        body: data,
      }),
    }),
  }),
});

export default authApi;
export const {
  useLoginMutation,
  useLazyCheckAuthQuery,
  useLazyLogoutQuery,
  useRutokenMutation,
  useCloudEdsSendPinCodeMutation,
  useCloudEdsConfirmPinCodeMutation,
  useGetTokenChallengeMutation,
  useLoginTokenMutation,
  useChangePasswordMutation,
} = authApi;
