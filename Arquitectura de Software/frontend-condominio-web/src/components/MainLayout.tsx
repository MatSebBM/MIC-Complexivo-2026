import React, { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { AccountMenu } from './AccountMenu';
import { useTheme } from './ThemeSwitcher';
import type { RoleType } from '../types/auth';
import { moduleAccess } from '../config/moduleAccess';

interface NavItem {
  to: string;
  label: string;
  icon: string;
  allowedRoles: RoleType[];
  category: 'ADMINISTRACIÓN' | 'OPERACIONES' | 'GOBERNANZA' | 'RESIDENCIA';
}

type RailFilter = 'ALL' | NavItem['category'];

const categoryMeta: Record<NavItem['category'], { label: string; icon: string }> = {
  ADMINISTRACIÓN: { label: 'Administración', icon: 'pi-building' },
  OPERACIONES: { label: 'Operaciones', icon: 'pi-briefcase' },
  GOBERNANZA: { label: 'Gobernanza', icon: 'pi-sitemap' },
  RESIDENCIA: { label: 'Residencia', icon: 'pi-home' },
};

const roleDisplayLabels: Record<string, string> = {
  ADMIN: 'Administrador',
  PRESIDENTE: 'Presidente',
  SECRETARIO: 'Secretario',
  TESORERO: 'Tesorero',
  RESIDENTE: 'Residente',
  CLIENTE: 'Copropietario',
};

export const MainLayout: React.FC = () => {
  const { user, selectConjunto } = useAuth();
  const { isDark, setDarkMode } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [switchingConjunto, setSwitchingConjunto] = useState(false);
  const [railFilter, setRailFilter] = useState<RailFilter>('ALL');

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
      label: 'Patrimonio y Visitas',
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

  const displayedGroups =
    railFilter === 'ALL'
      ? groupedCategories
      : groupedCategories.filter((g) => g.category === railFilter);

  const canConfig = visibleNavItems.some((i) => i.to === '/configuracion');
  const canBackups = visibleNavItems.some((i) => i.to === '/backups');
  const quickAction = visibleNavItems.find((i) => i.to === '/finances')
    ?? visibleNavItems.find((i) => i.to === '/resident')
    ?? visibleNavItems[0];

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
  const primaryRole = user?.activeRole || user?.roles?.[0] || '';
  const roleLabel = roleDisplayLabels[primaryRole] || primaryRole || 'Usuario';
  const initials = (user?.username || 'U').slice(0, 2).toUpperCase();

  return (
    <div className="protected-shell">
      <aside className="protected-sidebar">
        {/* Riel izquierdo de iconos */}
        <div className="sidebar-rail">
          <Link
            to="/"
            className="sidebar-rail-brand"
            title="Gestión Condominal"
            aria-label="Gestión Condominal, inicio"
            onClick={() => setRailFilter('ALL')}
          >
            <i className="pi pi-sitemap" aria-hidden="true" />
          </Link>

          <div className="sidebar-rail-groups" role="group" aria-label="Filtrar módulos">
            <button
              type="button"
              className={`sidebar-rail-btn${railFilter === 'ALL' ? ' is-active' : ''}`}
              title="Todos los módulos"
              aria-label="Todos los módulos"
              aria-pressed={railFilter === 'ALL'}
              onClick={() => setRailFilter('ALL')}
            >
              <i className="pi pi-th-large" aria-hidden="true" />
            </button>
            {groupedCategories.map(({ category }) => {
              const meta = categoryMeta[category];
              const active = railFilter === category;
              return (
                <button
                  key={category}
                  type="button"
                  className={`sidebar-rail-btn${active ? ' is-active' : ''}`}
                  title={meta.label}
                  aria-label={meta.label}
                  aria-pressed={active}
                  onClick={() => setRailFilter((prev) => (prev === category ? 'ALL' : category))}
                >
                  <i className={`pi ${meta.icon}`} aria-hidden="true" />
                </button>
              );
            })}
          </div>

          <span className="sidebar-rail-divider" aria-hidden="true" />

          <div className="sidebar-rail-bottom">
            {canConfig && (
              <button
                type="button"
                className={`sidebar-rail-btn${location.pathname === '/configuracion' ? ' is-active' : ''}`}
                title="Configuración"
                aria-label="Ir a configuración"
                onClick={() => navigate('/configuracion')}
              >
                <i className="pi pi-cog" aria-hidden="true" />
              </button>
            )}
            {canBackups && (
              <button
                type="button"
                className={`sidebar-rail-btn${location.pathname === '/backups' ? ' is-active' : ''}`}
                title="Respaldos"
                aria-label="Ir a respaldos"
                onClick={() => navigate('/backups')}
              >
                <i className="pi pi-database" aria-hidden="true" />
              </button>
            )}

            <div className="sidebar-mode-pill" role="group" aria-label="Modo de brillo">
              <button
                type="button"
                className={`sidebar-mode-btn${!isDark ? ' is-active' : ''}`}
                title="Modo claro"
                aria-label="Modo claro"
                aria-pressed={!isDark}
                onClick={() => setDarkMode(false)}
              >
                <i className="pi pi-sun" aria-hidden="true" />
              </button>
              <button
                type="button"
                className={`sidebar-mode-btn${isDark ? ' is-active' : ''}`}
                title="Modo oscuro"
                aria-label="Modo oscuro"
                aria-pressed={isDark}
                onClick={() => setDarkMode(true)}
              >
                <i className="pi pi-moon" aria-hidden="true" />
              </button>
            </div>

            <span
              className="sidebar-rail-avatar"
              title={`${user?.username || 'Usuario'} · ${roleLabel}`}
              aria-hidden="true"
            >
              {initials}
            </span>
          </div>
        </div>

        {/* Panel derecho de navegación */}
        <div className="sidebar-drawer">
          {user?.conjuntos && user.conjuntos.length > 0 && (
            <div className="sidebar-conjunto-pill">
              <select
                id="active-conjunto-select"
                aria-label="Conjunto activo"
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
              <span className="sidebar-conjunto-pill-icon" aria-hidden="true">
                <i className="pi pi-angle-down" />
              </span>
            </div>
          )}

          <div className="protected-sidebar-nav">
            <nav className="role-panel-menu" aria-label="Menú principal">
              {displayedGroups.map(({ category, items }, idx) => (
                <div className="sidebar-nav-group" key={category}>
                  {idx > 0 && <hr className="sidebar-nav-divider" />}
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
                </div>
              ))}
            </nav>
          </div>

          <div className="sidebar-bottom-card">
            <div className="sidebar-bottom-card-text">
              <strong>Gestión Condominal</strong>
              <span>{roleLabel} · {user?.username}</span>
            </div>
            {quickAction && (
              <button
                type="button"
                className="sidebar-bottom-card-btn"
                onClick={() => navigate(quickAction.to)}
              >
                <i className={`pi ${quickAction.icon}`} aria-hidden="true" />
                {quickAction.to === '/finances' ? 'Ir a Finanzas' : quickAction.label}
              </button>
            )}
          </div>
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
