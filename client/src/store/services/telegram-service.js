import { api } from "../api";

const telegramApi = api.injectEndpoints({
  endpoints: (builder) => ({
    getTelegramStatus: builder.query({
      query: () => "telegram/me",
      providesTags: ["Telegram"],
      keepUnusedDataFor: 0,
    }),
    createTelegramLink: builder.mutation({
      query: () => ({ url: "telegram/link", method: "POST" }),
    }),
    unlinkTelegram: builder.mutation({
      query: () => ({ url: "telegram/link", method: "DELETE" }),
      invalidatesTags: ["Telegram"],
    }),
    sendTelegramTest: builder.mutation({
      query: () => ({ url: "telegram/test", method: "POST" }),
    }),
  }),
});

export default telegramApi;
export const {
  useGetTelegramStatusQuery,
  useCreateTelegramLinkMutation,
  useUnlinkTelegramMutation,
  useSendTelegramTestMutation,
} = telegramApi;
