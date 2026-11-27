import React, { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { AccountMenu } from './AccountMenu';
import type { RoleType } from '../types/auth';
import { moduleAccess } from '../config/moduleAccess';

interface NavItem {
  to: string;
  label: string;
  icon: string;
  allowedRoles: RoleType[];
  category: 'ADMINISTRACIÓN' | 'OPERACIONES' | 'RESIDENCIA';
}

export const MainLayout: React.FC = () => {
  const { user, selectConjunto } = useAuth();
  const location = useLocation();
  const [switchingConjunto, setSwitchingConjunto] = useState(false);

  const allNavItems: NavItem[] = [
    { to: '/dashboard', label: 'Mapa del conjunto', icon: 'bi-map', allowedRoles: moduleAccess.dashboard.roles, category: 'ADMINISTRACIÓN' },
    { to: '/configuracion', label: 'Configuración', icon: 'bi-gear', allowedRoles: moduleAccess.configuracion.roles, category: 'ADMINISTRACIÓN' },
    {
      to: '/units',
      label: 'Viviendas e Inmuebles',
      icon: 'bi-houses',
      allowedRoles: moduleAccess.units.roles,
      category: 'ADMINISTRACIÓN',
    },
    {
      to: '/users',
      label: 'Usuarios & Roles',
      icon: 'bi-people-fill',
      allowedRoles: moduleAccess.users.roles,
      category: 'ADMINISTRACIÓN',
    },
    {
      to: '/backups',
      label: 'Respaldos',
      icon: 'bi-database-fill-down',
      allowedRoles: moduleAccess.backups.roles,
      category: 'ADMINISTRACIÓN',
    },
    {
      to: '/finances',
      label: 'Finanzas y Egresos',
      icon: 'bi-wallet2',
      allowedRoles: moduleAccess.finances.roles,
      category: 'OPERACIONES',
    },
    {
      to: '/property-extras',
      label: 'Anexos y Visitas',
      icon: 'bi-p-square-fill',
      allowedRoles: moduleAccess.propertyExtras.roles,
      category: 'ADMINISTRACIÓN',
    },
    {
      to: '/occupancies',
      label: 'Control de Ocupación',
      icon: 'bi-person-badge',
      allowedRoles: moduleAccess.occupancies.roles,
      category: 'OPERACIONES',
    },
    {
      to: '/vehicles',
      label: 'Censo Vehicular & Garita',
      icon: 'bi-car-front',
      allowedRoles: moduleAccess.vehicles.roles,
      category: 'OPERACIONES',
    },
    {
      to: '/resident',
      label: 'Mi Residencia & Vivienda',
      icon: 'bi-house-heart',
      allowedRoles: moduleAccess.resident.roles,
      category: 'RESIDENCIA',
    },
  ];

  const visibleNavItems = allNavItems.filter((item) => {
    if (!user) return false;
    const userRoles = user.activeRole ? [user.activeRole, ...user.roles] : user.roles;
    return userRoles.some((role) => item.allowedRoles.includes(role));
  });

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
            <span className="fs-6 fw-bold text-white d-block lh-1">Gestión Condominal</span>
            <small className="text-secondary" style={{ fontSize: '0.72rem' }}>
              Administración residencial
            </small>
          </div>
        </div>

        {/* Selector de conjunto habitacional activo */}
        {user?.conjuntos && user.conjuntos.length > 0 && (
          <div className="mb-3 p-2 rounded-2 bg-secondary bg-opacity-10 border border-secondary border-opacity-25">
            <label className="d-block text-white-50 small mb-1" >
              <i className="bi bi-geo-alt-fill me-1 text-warning"></i>
              CONJUNTO ACTIVO:
            </label>
            <select
              className="form-select form-select-sm bg-dark text-white border-secondary"
              value={user.activeConjunto?.id || ''}
              onChange={handleConjuntoChange}
              disabled={switchingConjunto}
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
                  <span>{item.label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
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

            <AccountMenu />
          </div>
        </header>

        {/* Vista del Módulo */}
        <main className="p-2 flex-grow-1">
          <div className="container-fluid p-0">
            <Outlet key={user?.activeConjunto?.id ?? 'sin-conjunto'} />
          </div>
        </main>
      </div>


    </div>
  );
};
