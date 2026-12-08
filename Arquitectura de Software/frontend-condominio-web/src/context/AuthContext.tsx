import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiClient, setAuthToken } from '../api/client';
import type { LoginResponse, RoleType, UserProfile } from '../types/auth';

interface AuthContextType {
  user: UserProfile | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  loginWithGoogle: (credential: string) => Promise<void>;
  logout: () => Promise<void>;
  hasRole: (roles: RoleType[]) => boolean;
  selectConjunto: (conjuntoId: number) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(() => {
    const saved = localStorage.getItem('user_profile');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // No se confía en el perfil almacenado: se revalida la pertenencia al restaurar.
  useEffect(() => {
    const savedToken = sessionStorage.getItem('app_jwt');
    if (!savedToken) {
      setUser(null);
      localStorage.removeItem('user_profile');
      setIsLoading(false);
      return;
    }
    setAuthToken(savedToken);
    apiClient.get<UserProfile>('/auth/me').then(({ data }) => {
      setToken(savedToken);
      setUser(data);
      localStorage.setItem('user_profile', JSON.stringify(data));
    }).catch(() => {
      setToken(null);
      setUser(null);
      setAuthToken(null);
      sessionStorage.removeItem('app_jwt');
      localStorage.removeItem('user_profile');
    }).finally(() => setIsLoading(false));
  }, []);

  const login = async (identifier: string, password: string) => {
    setIsLoading(true);
    try {
      const { data } = await apiClient.post<LoginResponse>('/auth/login', {
        identifier,
        password,
      });

      setToken(data.accessToken);
      setAuthToken(data.accessToken);
      setUser(data.user);

      // Guardar perfil y token en memoria de pestaña (sessionStorage)
      sessionStorage.setItem('app_jwt', data.accessToken);
      localStorage.setItem('user_profile', JSON.stringify(data.user));
    } finally {
      setIsLoading(false);
    }
  };

  const loginWithGoogle = async (credential: string) => {
    setIsLoading(true);
    try {
      const { data } = await apiClient.post<LoginResponse>('/auth/google', {
        credential,
      });

      setToken(data.accessToken);
      setAuthToken(data.accessToken);
      setUser(data.user);

      sessionStorage.setItem('app_jwt', data.accessToken);
      localStorage.setItem('user_profile', JSON.stringify(data.user));
    } finally {
      setIsLoading(false);
    }
  };

  const selectConjunto = async (conjuntoId: number) => {
    setIsLoading(true);
    try {
      const { data } = await apiClient.post<LoginResponse>('/auth/select-conjunto', {
        conjuntoId,
      });

      setToken(data.accessToken);
      setAuthToken(data.accessToken);
      setUser(data.user);

      sessionStorage.setItem('app_jwt', data.accessToken);
      localStorage.setItem('user_profile', JSON.stringify(data.user));
    } finally {
      setIsLoading(false);
    }
  };

  const refreshProfile = async () => {
    try {
      const { data } = await apiClient.get<any>('/auth/me');
      if (data) {
        setUser((prev) => {
          if (!prev) return null;
          const updated: UserProfile = {
            ...prev,
            activeConjunto: data.activeConjunto,
            activeRole: data.activeRole,
            roles: data.roles || prev.roles,
            conjuntos: data.conjuntos || prev.conjuntos,
          };
          localStorage.setItem('user_profile', JSON.stringify(updated));
          return updated;
        });
      }
    } catch {
      // Ignorar si falla la sincronización de fondo
    }
  };

  const logout = async () => {
    try {
      if (token) {
        // Notificar a ms-users para invalidar token_version
        await apiClient.post('/auth/logout');
      }
    } catch {
      // Ignorar error si el token ya expiró
    } finally {
      setToken(null);
      setUser(null);
      setAuthToken(null);
      sessionStorage.removeItem('app_jwt');
      localStorage.removeItem('user_profile');
      window.location.href = '/login';
    }
  };

  const hasRole = (allowedRoles: RoleType[]): boolean => {
    if (!user) return false;
    if (user.activeRole && allowedRoles.includes(user.activeRole)) return true;
    return user.roles.some((role) => allowedRoles.includes(role));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!token && !!user,
        isLoading,
        login,
        loginWithGoogle,
        logout,
        hasRole,
        selectConjunto,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe ser usado dentro de un AuthProvider');
  }
  return context;
};
