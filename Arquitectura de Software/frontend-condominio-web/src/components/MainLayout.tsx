import React, { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ChangePasswordModal } from './ChangePasswordModal';
import type { RoleType } from '../types/auth';

interface NavItem {
  to: string;
  label: string;
  icon: string;
  allowedRoles: RoleType[];
  category: 'ADMINISTRACIÓN' | 'OPERACIONES' | 'RESIDENCIA';
}

export const MainLayout: React.FC = () => {
  const { user, logout, selectConjunto } = useAuth();
  const location = useLocation();
  const [switchingConjunto, setSwitchingConjunto] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);

  const allNavItems: NavItem[] = [
    { to: '/configuracion', label: 'Configuración', icon: 'bi-gear', allowedRoles: ['ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO'], category: 'ADMINISTRACIÓN' },
    {
      to: '/units',
      label: 'Viviendas e Inmuebles',
      icon: 'bi-houses',
      allowedRoles: ['ADMIN', 'PRESIDENTE', 'SECRETARIO'],
      category: 'ADMINISTRACIÓN',
    },
    {
      to: '/users',
      label: 'Usuarios & Roles',
      icon: 'bi-people-fill',
      allowedRoles: ['ADMIN', 'PRESIDENTE', 'SECRETARIO'],
      category: 'ADMINISTRACIÓN',
    },
    {
      to: '/finances',
      label: 'Finanzas & Alícuotas',
      icon: 'bi-cash-coin',
      allowedRoles: ['ADMIN', 'PRESIDENTE', 'TESORERO'],
      category: 'ADMINISTRACIÓN',
    },
    {
      to: '/backups',
      label: 'Respaldos del Conjunto',
      icon: 'bi-database-fill-down',
      allowedRoles: ['ADMIN', 'PRESIDENTE'],
      category: 'ADMINISTRACIÓN',
    },
    {
      to: '/incidents',
      label: 'Gestión de Incidencias',
      icon: 'bi-tools',
      allowedRoles: ['ADMIN', 'PRESIDENTE', 'SECRETARIO', 'OPERADOR'],
      category: 'OPERACIONES',
    },
    {
      to: '/amenities',
      label: 'Áreas Comunes & Reservas',
      icon: 'bi-calendar2-check',
      allowedRoles: ['ADMIN', 'PRESIDENTE', 'SECRETARIO', 'OPERADOR'],
      category: 'OPERACIONES',
    },
    {
      to: '/occupancies',
      label: 'Control de Ocupación',
      icon: 'bi-person-badge',
      allowedRoles: ['ADMIN', 'SECRETARIO', 'OPERADOR'],
      category: 'OPERACIONES',
    },
    {
      to: '/vehicles',
      label: 'Censo Vehicular & Garita',
      icon: 'bi-car-front',
      allowedRoles: ['ADMIN', 'SECRETARIO', 'OPERADOR'],
      category: 'OPERACIONES',
    },
    {
      to: '/resident',
      label: 'Mi Residencia & Vivienda',
      icon: 'bi-house-heart',
      allowedRoles: ['RESIDENTE', 'CLIENTE'],
      category: 'RESIDENCIA',
    },
  ];

  const visibleNavItems = allNavItems.filter((item) => {
    if (!user) return false;
    const userRoles = user.activeRole ? [user.activeRole, ...user.roles] : user.roles;
    return userRoles.some((role) => item.allowedRoles.includes(role));
  });

  const getRoleDisplayName = (roles: string[], activeRole?: string | null) => {
    const primary = activeRole || roles[0];
    switch (primary) {
      case 'ADMIN':
        return 'Administrador';
      case 'PRESIDENTE':
        return 'Presidente';
      case 'SECRETARIO':
        return 'Secretario';
      case 'TESORERO':
        return 'Tesorero';
      case 'RESIDENTE':
      case 'CLIENTE':
        return 'Copropietario / Residente';
      case 'OPERADOR':
        return 'Operador Garita';
      default:
        return primary || 'Usuario';
    }
  };

  const getRoleBadgeClass = (roles: string[], activeRole?: string | null) => {
    const primary = activeRole || roles[0];
    switch (primary) {
      case 'ADMIN':
        return 'bg-primary';
      case 'PRESIDENTE':
        return 'bg-danger';
      case 'SECRETARIO':
        return 'bg-warning text-dark';
      case 'TESORERO':
        return 'bg-info text-dark';
      case 'RESIDENTE':
      case 'CLIENTE':
        return 'bg-success';
      default:
        return 'bg-secondary';
    }
  };

  const handleConjuntoChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newConjuntoId = parseInt(e.target.value, 10);
    if (!newConjuntoId || newConjuntoId === user?.activeConjunto?.id) return;
    try {
      setSwitchingConjunto(true);
      await selectConjunto(newConjuntoId);
    } catch {
      alert('Error al cambiar de conjunto habitacional.');
    } finally {
      setSwitchingConjunto(false);
    }
  };

  const currentItem = allNavItems.find((item) => item.to === location.pathname);

  return (
    <div className="d-flex min-vh-100 flex-column flex-md-row">
      {/* Sidebar estilo Bootstrap Admin Pro */}
      <aside
        className="d-flex flex-column flex-shrink-0 p-3 text-white bg-dark border-end border-secondary border-opacity-25 shadow"
        style={{ width: '100%', maxWidth: '280px', backgroundColor: '#0f172a' }}
      >
        {/* Brand Header */}
        <div className="d-flex align-items-center pb-3 mb-3 border-bottom border-secondary border-opacity-25 gap-2">
          <div className="bg-primary bg-opacity-25 p-2 rounded-3 text-primary d-flex align-items-center justify-content-center">
            <i className="bi bi-buildings-fill fs-4"></i>
          </div>
          <div>
            <span className="fs-6 fw-bold text-white d-block lh-1">Condominio Pro</span>
            <small className="text-secondary" style={{ fontSize: '0.72rem' }}>
              Gestión Residencial Integral
            </small>
          </div>
        </div>

        {/* Selector de Conjunto Habitacional Activo (RF-82 Multitenancy) */}
        {user?.conjuntos && user.conjuntos.length > 0 && (
          <div className="mb-3 p-2 rounded-2 bg-secondary bg-opacity-10 border border-secondary border-opacity-25">
            <label className="d-block text-white-50 small mb-1" style={{ fontSize: '0.70rem' }}>
              <i className="bi bi-geo-alt-fill me-1 text-warning"></i>
              CONJUNTO ACTIVO:
            </label>
            <select
              className="form-select form-select-sm bg-dark text-white border-secondary"
              value={user.activeConjunto?.id || ''}
              onChange={handleConjuntoChange}
              disabled={switchingConjunto}
              style={{ fontSize: '0.78rem' }}
            >
              {user.conjuntos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre} ({c.codigo})
                </option>
              ))}
            </select>
            {switchingConjunto && (
              <small className="text-info d-block mt-1" style={{ fontSize: '0.65rem' }}>
                <i className="bi bi-arrow-repeat spinner-border spinner-border-sm me-1"></i>
                Cambiando conjunto...
              </small>
            )}
          </div>
        )}

        {/* Menú de Navegación con Iconos de Bootstrap */}
        <div className="flex-grow-1 overflow-auto">
          <ul className="nav nav-pills flex-column gap-1">
            {visibleNavItems.map((item) => (
              <li className="nav-item" key={item.to}>
                <NavLink
                  to={item.to}
                  className={({ isActive }) =>
                    `nav-link d-flex align-items-center py-2 px-3 rounded-3 transition-all ${
                      isActive
                        ? 'active bg-primary text-white shadow-sm fw-semibold'
                        : 'text-white-50 hover-bg-secondary hover-text-white'
                    }`
                  }
                >
                  <i className={`bi ${item.icon} me-2.5 fs-5`}></i>
                  <span className="small">{item.label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </div>

        {/* Perfil del Usuario y Salida */}
        <div className="border-top border-secondary border-opacity-25 pt-3 mt-auto">
          <div className="d-flex align-items-center gap-2 mb-2 p-2 rounded-2 bg-secondary bg-opacity-10">
            <div
              className="bg-primary text-white rounded-circle d-flex align-items-center justify-content-center fw-bold"
              style={{ width: '36px', height: '36px', fontSize: '0.85rem' }}
            >
              {user?.username?.substring(0, 2).toUpperCase() || 'US'}
            </div>
            <div className="overflow-hidden flex-grow-1">
              <span className="d-block text-truncate small fw-bold text-white">
                {user?.username}
              </span>
              <span
                className={`badge ${getRoleBadgeClass(user?.roles || [], user?.activeRole)} mt-0.5`}
                style={{ fontSize: '0.65rem' }}
              >
                <i className="bi bi-shield-lock-fill me-1"></i>
                {getRoleDisplayName(user?.roles || [], user?.activeRole)}
              </span>
            </div>
          </div>
          <button
            onClick={() => setChangePasswordOpen(true)}
            className="btn btn-outline-light btn-sm w-100 d-flex align-items-center justify-content-center gap-1.5 mb-2"
            type="button"
          >
            <i className="bi bi-key-fill text-warning"></i>
            <span>Cambiar Contraseña</span>
          </button>
          <button
            onClick={() => logout()}
            className="btn btn-outline-danger btn-sm w-100 d-flex align-items-center justify-content-center gap-1.5"
            type="button"
          >
            <i className="bi bi-box-arrow-right"></i>
            <span>Cerrar Sesión</span>
          </button>
        </div>
      </aside>

      {/* Contenido Principal */}
      <div className="d-flex flex-column flex-grow-1 min-vw-0 bg-light">
        {/* Barra Superior */}
        <header className="navbar navbar-expand navbar-light bg-white border-bottom px-4 py-2.5 shadow-xs sticky-top">
          <div className="container-fluid p-0 d-flex justify-content-between align-items-center">
            {/* Breadcrumb / Título */}
            <div className="d-flex align-items-center gap-2">
              <span className="text-secondary small">
                <i className="bi bi-house-door me-1"></i> Panel
              </span>
              <span className="text-muted small">/</span>
              <span className="fw-semibold text-dark small">
                {currentItem ? currentItem.label : 'Inicio'}
              </span>
              {user?.activeConjunto && (
                <span className="badge bg-secondary bg-opacity-10 text-dark border ms-2 small">
                  <i className="bi bi-building me-1 text-primary"></i>
                  {user.activeConjunto.nombre}
                </span>
              )}
            </div>

            {/* Estado del Sistema */}
            <div className="d-flex align-items-center gap-3">
              <span className="badge bg-light text-success border border-success-subtle py-1.5 px-2.5 d-flex align-items-center gap-1.5 small">
                <i className="bi bi-check-circle-fill text-success"></i>
                <span>Kong Gateway Activo</span>
              </span>
              <span className="text-secondary small d-none d-md-inline">
                <i className="bi bi-person-circle me-1"></i>
                <strong>{user?.username}</strong>
              </span>
            </div>
          </div>
        </header>

        {/* Vista del Módulo */}
        <main className="p-4 flex-grow-1">
          <div className="container-fluid p-0">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Modal Seguro de Cambio de Contraseña (RF-83) */}
      <ChangePasswordModal
        isOpen={changePasswordOpen}
        onClose={() => setChangePasswordOpen(false)}
      />
    </div>
  );
};
