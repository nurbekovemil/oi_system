import { api } from "../api";

const edsApi = api.injectEndpoints({
  endpoints: (builder) => ({
    sendPinCode: builder.mutation({
      query: () => ({
        url: "eds/pin/send",
        method: "POST",
      }),
      invalidatesTags: [""],
    }),
    confirmPinCode: builder.mutation({
      query: (data) => ({
        url: "eds/pin/confirm",
        method: "POST",
        body: data,
      }),
      invalidatesTags: ["Reports", "ReportById"],
    }),
    signRutoken: builder.mutation({
      query: (data) => ({
        url: "eds/rutoken/sign",
        method: "POST",
        body: data,
      }),
      invalidatesTags: ["Reports", "ReportById"],
    }),
    signToken: builder.mutation({
      query: (data) => ({
        url: "eds/token/sign",
        method: "POST",
        body: data,
      }),
      invalidatesTags: ["Reports", "ReportById"],
    }),
    logSignError: builder.mutation({
      query: (data) => ({
        url: "eds/logs",
        method: "POST",
        body: data,
      }),
    }),
    getSignLogs: builder.query({
      query: ({ page = 1, limit = 20, ...params }) => ({
        url: `eds/logs/${page}/${limit}`,
        params,
      }),
      keepUnusedDataFor: 0,
    }),
    getSignLogStats: builder.query({
      query: (days = 30) => ({ url: "eds/logs/stats", params: { days } }),
      keepUnusedDataFor: 0,
    }),
  }),
});

export default edsApi;
export const {
  useSendPinCodeMutation,
  useConfirmPinCodeMutation,
  useSignRutokenMutation,
  useSignTokenMutation,
  useLogSignErrorMutation,
  useGetSignLogsQuery,
  useGetSignLogStatsQuery,
} = edsApi;
