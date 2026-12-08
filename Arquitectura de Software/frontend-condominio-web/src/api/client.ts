import axios from 'axios';

// La URL base apunta al gateway de servicios
const API_GATEWAY_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';

// Token JWT almacenado en memoria viva (mitiga XSS y envenenamiento de almacenamiento)
let inMemoryToken: string | null = null;

export const setAuthToken = (token: string | null) => {
  inMemoryToken = token;
  if (token) {
    sessionStorage.setItem('has_session', 'true');
  } else {
    sessionStorage.removeItem('has_session');
  }
};

export const getAuthToken = (): string | null => {
  return inMemoryToken;
};

export const apiClient = axios.create({
  baseURL: API_GATEWAY_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10000,
});

// Interceptor para inyectar Bearer token automáticamente
apiClient.interceptors.request.use(
  (config) => {
    if (inMemoryToken) {
      config.headers.Authorization = `Bearer ${inMemoryToken}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Interceptor para capturar expiración o revocación
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && !error.config?.url?.includes('/auth/change-password')) {
      // Sesión expirada o token revocado
      setAuthToken(null);
      if (window.location.pathname !== '/login') {
        window.location.href = '/login?expired=true';
      }
    }
    return Promise.reject(error);
  }
);

