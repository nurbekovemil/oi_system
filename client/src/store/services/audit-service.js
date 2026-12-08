import { api } from "../api";

// Журнал действий (только ADMIN / MODERATOR)
const auditApi = api.injectEndpoints({
  endpoints: (builder) => ({
    getAuditLogs: builder.query({
      query: ({ page = 1, limit = 20, ...params }) => ({
        url: `audit/${page}/${limit}`,
        params,
      }),
      keepUnusedDataFor: 0,
    }),
    getAuditSummary: builder.query({
      query: (days = 7) => ({ url: "audit/summary", params: { days } }),
      keepUnusedDataFor: 0,
    }),
    // Блокировки (только ADMIN): учётки, заблокированные после неудачных входов
    getSecurityBlocks: builder.query({
      query: () => "security/blocks",
      keepUnusedDataFor: 0,
    }),
    unblock: builder.mutation({
      query: (body) => ({ url: "security/unblock", method: "POST", body }),
    }),
  }),
});

export default auditApi;
export const {
  useGetAuditLogsQuery,
  useGetAuditSummaryQuery,
  useGetSecurityBlocksQuery,
  useUnblockMutation,
} = auditApi;
