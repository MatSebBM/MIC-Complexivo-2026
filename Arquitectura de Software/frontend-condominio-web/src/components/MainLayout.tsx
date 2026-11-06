import React from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import type { RoleType } from '../types/auth';

interface NavItem {
  to: string;
  label: string;
  allowedRoles: RoleType[];
}

export const MainLayout: React.FC = () => {
  const { user, logout } = useAuth();

  const allNavItems: NavItem[] = [
    {
      to: '/units',
      label: 'Viviendas e Inmuebles',
      allowedRoles: ['ADMIN'],
    },
    {
      to: '/finances',
      label: 'Finanzas & Alícuotas',
      allowedRoles: ['ADMIN'],
    },
    {
      to: '/incidents',
      label: 'Gestión de Incidencias',
      allowedRoles: ['ADMIN', 'OPERADOR'],
    },
    {
      to: '/amenities',
      label: 'Áreas Comunes & Reservas',
      allowedRoles: ['ADMIN', 'OPERADOR'],
    },
    {
      to: '/occupancies',
      label: 'Control de Ocupación',
      allowedRoles: ['ADMIN', 'OPERADOR'],
    },
    {
      to: '/vehicles',
      label: 'Censo Vehicular & Garita',
      allowedRoles: ['ADMIN', 'OPERADOR'],
    },
    {
      to: '/resident',
      label: 'Mi Residencia & Vivienda',
      allowedRoles: ['CLIENTE'],
    },
  ];

  const visibleNavItems = allNavItems.filter((item) =>
    user?.roles.some((role) => item.allowedRoles.includes(role))
  );

  const getRoleDisplayName = (roles: string[]) => {
    if (roles.includes('ADMIN')) return 'Administrador';
    if (roles.includes('OPERADOR')) return 'Operador';
    return 'Residente';
  };

  const getRoleBadgeClass = (roles: string[]) => {
    if (roles.includes('ADMIN')) return 'bg-dark';
    if (roles.includes('OPERADOR')) return 'bg-primary';
    return 'bg-success';
  };

  return (
    <div className="d-flex min-vh-100 flex-column flex-md-row">
      {/* Sidebar estilo Bootstrap Admin */}
      <aside
        className="d-flex flex-column flex-shrink-0 p-3 text-white bg-dark"
        style={{ width: '100%', maxWidth: '280px' }}
      >
        <div className="border-bottom pb-3 mb-3">
          <span className="fs-5 fw-bold text-white d-block">Gestión Condominal</span>
          <small className="text-secondary">Panel Multi-Rol & Microservicios</small>
        </div>

        {/* Menú de navegación */}
        <ul className="nav nav-pills flex-column mb-auto gap-1">
          {visibleNavItems.map((item) => (
            <li className="nav-item" key={item.to}>
              <NavLink
                to={item.to}
                className={({ isActive }) =>
                  `nav-link ${isActive ? 'active bg-primary' : 'text-white'}`
                }
              >
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>

        {/* Perfil del Usuario y Botón de Salir */}
        <div className="border-top pt-3 mt-auto">
          <div className="mb-2">
            <span className="d-block small text-light fw-bold">{user?.username}</span>
            <span className={`badge ${getRoleBadgeClass(user?.roles || [])} mt-1`}>
              {getRoleDisplayName(user?.roles || [])}
            </span>
          </div>
          <button
            onClick={() => logout()}
            className="btn btn-outline-danger btn-sm w-100"
            type="button"
          >
            Cerrar Sesión
          </button>
        </div>
      </aside>

      {/* Área Principal de Contenido */}
      <div className="d-flex flex-column flex-grow-1 min-vw-0 bg-light">
        {/* Barra Superior */}
        <header className="navbar navbar-expand navbar-light bg-white border-bottom px-4 py-2.5 shadow-sm">
          <div className="container-fluid p-0">
            <div className="navbar-brand mb-0 h6 text-secondary small fw-semibold text-uppercase">
              Sistema de Administración Residencial
            </div>
            <div className="d-flex align-items-center">
              <span className="text-muted small">
                Usuario activo:{' '}
                <strong className="text-dark">{user?.username}</strong>
              </span>
            </div>
          </div>
        </header>

        {/* Contenido de la Ruta */}
        <main className="p-4 flex-grow-1">
          <div className="container-fluid p-0">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};
