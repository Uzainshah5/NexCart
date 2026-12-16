import axios from 'axios';

let logoutHandler = null;
let setUserHandler = null;

export const injectAuthHandlers = (logout, setUser) => {
  logoutHandler = logout;
  setUserHandler = setUser;
};

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error.response?.status;
    const url = error.config?.url || '';
    const message = error.response?.data?.error || '';
    const isAuthRoute = url.includes('/auth/');
    const isExpiredTokenError = status === 403 && typeof message === 'string' && /invalid or expired token/i.test(message);
    const shouldForceLogout = !isAuthRoute && (status === 401 || isExpiredTokenError);

    if (shouldForceLogout) {
      try {
        if (logoutHandler) {
          await logoutHandler();
        }
      } catch (logoutError) {
        console.error('Logout during response intercept failed:', logoutError);
      }

      const pathname = window.location.pathname;
      const loginTarget = pathname.startsWith('/wholesaler') ? '/wholesaler/login' : pathname.startsWith('/admin') ? '/admin/login' : '/customer/login';
      if (pathname !== '/login' && pathname !== '/customer/login' && pathname !== '/wholesaler/login' && pathname !== '/admin/login') {
        window.location.href = loginTarget;
      }
    } else if (status === 403 && error.response?.data?.featureAccess) {
      try {
        if (setUserHandler) {
          setUserHandler(error.response.data.featureAccess, error.response.data.onboardingStatus);
        }
      } catch (e) {
        console.error('Failed to sync featureAccess from 403 error:', e);
      }
    }
    return Promise.reject(error);
  }
);

export default apiClient;
