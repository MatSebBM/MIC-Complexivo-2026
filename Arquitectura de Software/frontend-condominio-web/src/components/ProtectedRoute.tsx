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
      <main className="login-page">
        <div className="loading-state">
          <div className="isoj-spinner" role="status" aria-label="Cargando sesión" />
          <span>Cargando espacio de trabajo…</span>
        </div>
      </main>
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
        <main className="login-page">
          <section className="panel" style={{ textAlign: 'center', borderTop: '.25rem solid var(--danger)' }}>
            <div
              style={{
                display: 'inline-grid',
                placeItems: 'center',
                width: '3.25rem',
                height: '3.25rem',
                borderRadius: '1rem',
                background: 'var(--danger-soft)',
                color: 'var(--danger)',
                fontSize: '1.5rem',
                marginBottom: '.9rem',
              }}
            >
              <i className="pi pi-lock" aria-hidden="true" />
            </div>
            <h1 style={{ fontSize: '1.6rem', marginBottom: '.5rem' }}>Acceso denegado</h1>
            <p style={{ marginBottom: '1.35rem' }}>
              Tu rol actual (<strong>{user.roles.join(', ')}</strong>) no tiene permisos para acceder a este módulo.
            </p>
            <a href="/" className="button primary session-button">
              <i className="pi pi-home" aria-hidden="true" />
              Volver al inicio
            </a>
          </section>
        </main>
      );
    }
  }

  return <Outlet />;
};
