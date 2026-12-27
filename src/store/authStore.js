import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { authApi } from '../api/services';
import { disablePush } from '../lib/push';

// "تذكرني" مش معلّم: الجلسة بتخلص لما يتسكّر المتصفح.
// كوكي الجلسة (بدون تاريخ انتهاء) بينمسح مع إغلاق المتصفح وبيضل مشترك بين التبويبات
const SESSION_COOKIE = 'session-alive=1';
try {
  if (localStorage.getItem('remember-me') === '0' && !document.cookie.split('; ').includes(SESSION_COOKIE)) {
    localStorage.removeItem('token');
    localStorage.removeItem('auth-store');
  }
} catch {}

const useAuthStore = create(
  persist(
    (set, get) => ({
      token:       null,
      employee:    null,
      permissions: {},
      limited:     false, // أخصائي: تحديث وحالة بس، وبدون معلومات الأوبريشن

      login: async (credentials, remember = true) => {
        const { data } = await authApi.login(credentials);
        localStorage.setItem('token', data.data.token);
        localStorage.setItem('remember-me', remember ? '1' : '0');
        document.cookie = `${SESSION_COOKIE}; path=/; SameSite=Lax`;
        set({
          token:       data.data.token,
          employee:    data.data.employee,
          permissions: data.data.permissions,
          limited:     !!data.data.limited,
        });
        return data;
      },

      logout: async () => {
        await disablePush();
        try { await authApi.logout(); } catch {}
        localStorage.removeItem('token');
        set({ token: null, employee: null, permissions: {}, limited: false });
      },

      refreshMe: async () => {
        const { data } = await authApi.me();
        set({
          employee:    data.data.employee,
          permissions: data.data.permissions,
          limited:     !!data.data.limited,
        });
      },

can: (page, action = 'view') => {
  const perms = get().permissions;
  if (!perms || typeof perms !== 'object') return false;
  // الأخصائي المحدود بيشوف العقار من طلبه بس (السيرفر مانعها كمان)
  if (get().limited && ['properties', 'owners', 'publishing'].includes(page)) return false;
  return perms?.[page]?.[action] === true;
},
      isAdmin: () => {
        const perms = get().permissions;
        return Object.values(perms).every(p => p.view && p.add && p.edit && p.delete);
      },
    }),
    {
      name: 'auth-store',
      partialize: (state) => ({
        token:       state.token,
        employee:    state.employee,
        permissions: state.permissions,
        limited:     state.limited,
      }),
    }
  )
);

export default useAuthStore;