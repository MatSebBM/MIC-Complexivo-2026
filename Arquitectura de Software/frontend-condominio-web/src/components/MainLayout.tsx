import React, { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { AccountMenu } from './AccountMenu';
import { ThemeSwitcher } from './ThemeSwitcher';
import type { RoleType } from '../types/auth';
import { moduleAccess } from '../config/moduleAccess';

interface NavItem {
  to: string;
  label: string;
  icon: string;
  allowedRoles: RoleType[];
  category: 'ADMINISTRACIÓN' | 'OPERACIONES' | 'GOBERNANZA' | 'RESIDENCIA';
}

const categoryMeta: Record<NavItem['category'], { label: string; icon: string }> = {
  ADMINISTRACIÓN: { label: 'Administración', icon: 'pi-th-large' },
  OPERACIONES: { label: 'Operaciones', icon: 'pi-briefcase' },
  GOBERNANZA: { label: 'Gobernanza', icon: 'pi-sitemap' },
  RESIDENCIA: { label: 'Residencia', icon: 'pi-home' },
};

export const MainLayout: React.FC = () => {
  const { user, selectConjunto } = useAuth();
  const location = useLocation();
  const [switchingConjunto, setSwitchingConjunto] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const allNavItems: NavItem[] = [
    {
      to: '/dashboard',
      label: 'Mapa del conjunto',
      icon: 'pi-map',
      allowedRoles: moduleAccess.dashboard.roles,
      category: 'ADMINISTRACIÓN',
    },
    {
      to: '/configuracion',
      label: 'Configuración',
      icon: 'pi-cog',
      allowedRoles: moduleAccess.configuracion.roles,
      category: 'ADMINISTRACIÓN',
    },
    {
      to: '/units',
      label: 'Viviendas e Inmuebles',
      icon: 'pi-building',
      allowedRoles: moduleAccess.units.roles,
      category: 'ADMINISTRACIÓN',
    },
    {
      to: '/users',
      label: 'Usuarios & Roles',
      icon: 'pi-users',
      allowedRoles: moduleAccess.users.roles,
      category: 'ADMINISTRACIÓN',
    },
    {
      to: '/property-extras',
      label: 'Anexos y Visitas',
      icon: 'pi-key',
      allowedRoles: moduleAccess.propertyExtras.roles,
      category: 'ADMINISTRACIÓN',
    },
    {
      to: '/backups',
      label: 'Respaldos',
      icon: 'pi-database',
      allowedRoles: moduleAccess.backups.roles,
      category: 'ADMINISTRACIÓN',
    },
    {
      to: '/finances',
      label: 'Finanzas y Egresos',
      icon: 'pi-wallet',
      allowedRoles: moduleAccess.finances.roles,
      category: 'OPERACIONES',
    },
    {
      to: '/areas-comunes',
      label: 'Áreas Comunes y Reservas',
      icon: 'pi-calendar',
      allowedRoles: moduleAccess.amenities.roles,
      category: 'OPERACIONES',
    },
    {
      to: '/mantenimiento',
      label: 'Mantenimiento e Inventario',
      icon: 'pi-wrench',
      allowedRoles: moduleAccess.maintenance.roles,
      category: 'OPERACIONES',
    },
    {
      to: '/multas',
      label: 'Multas y Sanciones',
      icon: 'pi-exclamation-circle',
      allowedRoles: moduleAccess.multas.roles,
      category: 'OPERACIONES',
    },
    {
      to: '/sugerencias',
      label: 'Sugerencias y Quejas',
      icon: 'pi-comments',
      allowedRoles: moduleAccess.sugerencias.roles,
      category: 'OPERACIONES',
    },
    {
      to: '/occupancies',
      label: 'Control de Ocupación',
      icon: 'pi-id-card',
      allowedRoles: moduleAccess.occupancies.roles,
      category: 'OPERACIONES',
    },
    {
      to: '/vehicles',
      label: 'Censo Vehicular & Garita',
      icon: 'pi-car',
      allowedRoles: moduleAccess.vehicles.roles,
      category: 'OPERACIONES',
    },
    {
      to: '/asambleas',
      label: 'Asambleas Generales',
      icon: 'pi-megaphone',
      allowedRoles: moduleAccess.asambleas.roles,
      category: 'GOBERNANZA',
    },
    {
      to: '/directorio',
      label: 'Directorio y Administración',
      icon: 'pi-sitemap',
      allowedRoles: moduleAccess.directorio.roles,
      category: 'GOBERNANZA',
    },
    {
      to: '/resident',
      label: 'Mi Residencia & Vivienda',
      icon: 'pi-home',
      allowedRoles: moduleAccess.resident.roles,
      category: 'RESIDENCIA',
    },
  ];

  const visibleNavItems = allNavItems.filter((item) => {
    if (!user) return false;
    const userRoles = user.activeRole ? [user.activeRole, ...user.roles] : user.roles;
    return userRoles.some((role) => item.allowedRoles.includes(role));
  });

  const groupedCategories = (['ADMINISTRACIÓN', 'OPERACIONES', 'GOBERNANZA', 'RESIDENCIA'] as const)
    .map((category) => ({
      category,
      items: visibleNavItems.filter((item) => item.category === category),
    }))
    .filter((group) => group.items.length > 0);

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
    <div className="protected-shell">
      <aside className="protected-sidebar">
        <Link to="/" className="protected-brand" aria-label="Gestión Condominal, inicio">
          <span className="protected-brand-icon">
            <i className="pi pi-sitemap" aria-hidden="true" />
          </span>
          <span className="protected-brand-text">
            <strong>Gestión Condominal</strong>
            <small>Administración residencial</small>
          </span>
        </Link>

        {user?.conjuntos && user.conjuntos.length > 0 && (
          <div className="sidebar-conjunto-box">
            <label htmlFor="active-conjunto-select" className="sidebar-conjunto-label">
              <i className="pi pi-map-marker" aria-hidden="true" />
              Conjunto activo
            </label>
            <div className="sidebar-conjunto-select">
              <select
                id="active-conjunto-select"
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
              <i className="pi pi-angle-down" aria-hidden="true" />
            </div>
            {switchingConjunto && (
              <small style={{ display: 'block', marginTop: '.3rem', fontSize: '.72rem', color: 'var(--sidebar-muted)' }}>
                Cambiando conjunto…
              </small>
            )}
          </div>
        )}

        <div className="protected-sidebar-nav">
          <nav className="role-panel-menu" aria-label="Menú principal">
            {groupedCategories.map(({ category, items }) => {
              const isOpen = !collapsed[category];
              const meta = categoryMeta[category];
              return (
                <div className="panel-menu-group" key={category}>
                  <button
                    type="button"
                    className="panel-menu-root"
                    aria-expanded={isOpen}
                    onClick={() =>
                      setCollapsed((prev) => ({ ...prev, [category]: !prev[category] }))
                    }
                  >
                    <i className={`pi ${meta.icon}`} aria-hidden="true" />
                    <span>{meta.label}</span>
                    <i className="pi pi-angle-down panel-menu-chevron" aria-hidden="true" />
                  </button>
                  {isOpen && (
                    <ul className="panel-menu-list">
                      {items.map((item) => (
                        <li key={item.to}>
                          <NavLink
                            to={item.to}
                            className="panel-menu-entry"
                            aria-current={location.pathname === item.to ? 'page' : undefined}
                          >
                            <i className={`pi ${item.icon}`} aria-hidden="true" />
                            <span>{item.label}</span>
                          </NavLink>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        <div className="protected-sidebar-footer">
          <ThemeSwitcher />
        </div>
      </aside>

      <div className="protected-body">
        <header className="protected-topbar">
          <div className="protected-location">
            <i className="pi pi-th-large" aria-hidden="true" />
            <span>Espacio de trabajo</span>
            <strong>{currentItem ? currentItem.label : 'Inicio'}</strong>
            {user?.activeConjunto && (
              <span className="status-badge primary" style={{ marginInlineStart: '.35rem' }}>
                <i className="pi pi-building" aria-hidden="true" />
                {user.activeConjunto.nombre}
              </span>
            )}
          </div>
          <div className="protected-account">
            <AccountMenu />
          </div>
        </header>

        <main className="protected-main">
          <Outlet key={user?.activeConjunto?.id ?? 'sin-conjunto'} />
        </main>
      </div>
    </div>
  );
};
