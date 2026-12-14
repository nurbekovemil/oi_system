import { api } from "../api";

const userApi = api.injectEndpoints({
  endpoints: (builder) => ({
    createUser: builder.mutation({
      query: (data) => ({
        url: "users",
        method: "POST",
        body: data,
      }),
      invalidatesTags: ["Users"],
    }),
    updateUser: builder.mutation({
      query: (data) => ({
        url: "users",
        method: "PUT",
        body: data,
      }),
      invalidatesTags: ["Users"],
    }),
    // Свой профиль (доступно любой роли)
    updateProfile: builder.mutation({
      query: (data) => ({
        url: "users/profile",
        method: "PUT",
        body: data,
      }),
      invalidatesTags: ["Users"],
    }),
    getUsers: builder.query({
      query: ({ page, limit, search, companyId, role, status }) => {
        const params = new URLSearchParams({ page, limit });
        if (search) params.set("search", search);
        if (companyId) params.set("companyId", companyId);
        if (role) params.set("role", role);
        if (status) params.set("status", status);
        return `users?${params.toString()}`;
      },
      providesTags: ["Users"],
    }),
    // Счётчики над списком: всего, админов, заблокировано, нужна смена пароля
    getUserStats: builder.query({
      query: () => "users/stats",
      providesTags: ["Users"],
    }),
    checkLogin: builder.query({
      query: ({ login, exceptId }) => ({
        url: "users/check-login",
        params: exceptId ? { login, exceptId } : { login },
      }),
      keepUnusedDataFor: 0,
    }),
    unlockUser: builder.mutation({
      query: (userId) => ({ url: `users/${userId}/unlock`, method: "POST" }),
      invalidatesTags: ["Users"],
    }),
    // Сброс пароля: сервер возвращает одноразовый пароль, который показывается один раз
    resetUserPass: builder.mutation({
      query: ({ userId }) => ({
        url: `users/${userId}/reset-password`,
        method: "POST",
      }),
      invalidatesTags: ["Users"],
    }),
    getUserById: builder.query({
      query: (id) => `users/${id}`,
      providesTags: ["Users"],
    }),
    getUserTemplate: builder.query({
      query: (form_type) => `users/temp/${form_type}`,
    }),
  }),
});

export default userApi;
export const {
  useGetUserTemplateQuery,
  useCreateUserMutation,
  useUpdateUserMutation,
  useGetUsersQuery,
  useLazyGetUserByIdQuery,
  useResetUserPassMutation,
  useGetUserByIdQuery,
  useGetUserStatsQuery,
  useLazyCheckLoginQuery,
  useUnlockUserMutation,
  useUpdateProfileMutation,
} = userApi;
