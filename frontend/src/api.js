import axios from 'axios';

const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3001/api'
});
// Attach JWT token to every request automatically
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

const public_auth_paths = [ '/auth/login', '/auth/register', '/auth/forgot-password', '/auth/reset-password' ];

// If token expires, redirect to login
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const isPublicAuthRequest = public_auth_paths.includes(error.config?.url);
    if (error.response?.status === 401 && !isPublicAuthRequest) {
      localStorage.clear();
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);
export default api;