import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import type { RoleType } from '../types/auth';

interface ProtectedRouteProps {
  allowedRoles?: RoleType[];
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ allowedRoles }) => {
  const { user, isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && allowedRoles.length > 0) {
    const currentRoles = user.activeRole ? [user.activeRole, ...user.roles] : user.roles;
    const hasPermission = currentRoles.some((role) => allowedRoles.includes(role));
    if (!hasPermission) {
      return (
        <div className="flex flex-col items-center justify-center min-h-screen bg-slate-100 p-6 text-center">
          <div className="bg-white p-8 rounded-2xl shadow-lg max-w-md w-full border border-red-200">
            <i className="bi bi-shield-lock-fill text-danger fs-1 mb-4" aria-hidden="true"></i>
            <h1 className="text-2xl font-bold text-slate-800 mb-2">Acceso Denegado</h1>
            <p className="text-slate-600 mb-6">
              Tu rol actual (<span className="font-semibold">{user.roles.join(', ')}</span>) no tiene permisos para acceder a este módulo.
            </p>
            <a
              href="/"
              className="inline-block bg-indigo-600 text-white px-6 py-2 rounded-lg font-medium hover:bg-indigo-700 transition"
            >
              Volver al Inicio
            </a>
          </div>
        </div>
      );
    }
  }

  return <Outlet />;
};

