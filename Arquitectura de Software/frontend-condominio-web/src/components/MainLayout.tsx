import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { AccountMenu } from './AccountMenu';
import { useTheme } from './ThemeSwitcher';
import type { RoleType } from '../types/auth';
import { moduleAccess } from '../config/moduleAccess';
import logoImg from '../../img/Imagen1.png';

interface NavSubItem {
  to: string;
  label: string;
  icon: string;
}

interface NavItem {
  to: string;
  label: string;
  icon: string;
  allowedRoles: RoleType[];
  category: 'ADMINISTRACIÓN' | 'OPERACIONES' | 'RESIDENCIA';
  children?: NavSubItem[];
}

type NavCategory = NavItem['category'];

const categoryMeta: Record<NavCategory, { label: string; icon: string }> = {
  ADMINISTRACIÓN: { label: 'Administración', icon: 'pi-building' },
  OPERACIONES: { label: 'Operaciones', icon: 'pi-briefcase' },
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
  const [switchingConjunto, setSwitchingConjunto] = useState(false);
  const [activeCategory, setActiveCategory] = useState<NavCategory | null>(null);
  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({ '/finances': true });
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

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
      label: 'Finanzas',
      icon: 'pi-wallet',
      allowedRoles: moduleAccess.finances.roles,
      category: 'OPERACIONES',
      children: [
        { to: '/finances/ingresos', label: 'Ingresos', icon: 'pi-arrow-down-left' },
        { to: '/finances/egresos', label: 'Egresos', icon: 'pi-arrow-up-right' },
        { to: '/finances/consultas', label: 'Consultas', icon: 'pi-chart-bar' },
      ],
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

  const groupedCategories = (['ADMINISTRACIÓN', 'OPERACIONES', 'RESIDENCIA'] as const)
    .map((category) => ({
      category,
      items: visibleNavItems.filter((item) => item.category === category),
    }))
    .filter((group) => group.items.length > 0);

  const currentItem = allNavItems.find(
    (item) => item.to === location.pathname || item.children?.some((child) => child.to === location.pathname),
  );
  const currentSubItem = currentItem?.children?.find((child) => child.to === location.pathname);

  useEffect(() => {
    if (currentItem) {
      setActiveCategory(currentItem.category);
      if (currentItem.children) {
        setOpenMenus((prev) => ({ ...prev, [currentItem.to]: true }));
      }
    }
  }, [currentItem?.category, currentItem?.to]);

  const resolvedCategory: NavCategory | null =
    activeCategory && groupedCategories.some((g) => g.category === activeCategory)
      ? activeCategory
      : groupedCategories[0]?.category ?? null;

  const activeGroup = groupedCategories.find((g) => g.category === resolvedCategory) ?? null;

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

  const primaryRole = user?.activeRole || user?.roles?.[0] || '';
  const roleLabel = roleDisplayLabels[primaryRole] || primaryRole || 'Usuario';

  return (
    <div className={`protected-shell${sidebarCollapsed ? ' is-sidebar-collapsed' : ''}`}>
      <aside className="protected-sidebar">
        {/* Riel izquierdo de iconos */}
        <div className="sidebar-rail">
          <Link
            to="/"
            className="sidebar-rail-brand"
            title="Gestión Condominal"
            aria-label="Gestión Condominal, inicio"
          >
            <img src={logoImg} alt="Gestión Condominal" className="sidebar-rail-brand-img" />
          </Link>

          <div className="sidebar-rail-groups" role="tablist" aria-label="Secciones del sistema">
            {groupedCategories.map(({ category }) => {
              const meta = categoryMeta[category];
              const active = resolvedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  className={`sidebar-rail-btn${active ? ' is-active' : ''}`}
                  title={meta.label}
                  aria-label={meta.label}
                  aria-selected={active}
                  onClick={() => {
                    setActiveCategory(category);
                    setSidebarCollapsed(false);
                  }}
                >
                  <i className={`pi ${meta.icon}`} aria-hidden="true" />
                </button>
              );
            })}
          </div>

          <span className="sidebar-rail-divider" aria-hidden="true" />

          <div className="sidebar-rail-bottom">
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
              {activeGroup && (
                <div className="sidebar-nav-group" key={activeGroup.category}>
                  <div className="sidebar-section-heading">{categoryMeta[activeGroup.category].label}</div>
                  <ul className="panel-menu-list">
                    {activeGroup.items.map((item) => {
                      if (item.children && item.children.length > 0) {
                        const isOpen = !!openMenus[item.to];
                        const hasActiveChild = item.children.some((child) => child.to === location.pathname);
                        return (
                          <li key={item.to}>
                            <button
                              type="button"
                              className={`panel-menu-entry panel-menu-parent${hasActiveChild ? ' has-active-child' : ''}`}
                              aria-expanded={isOpen}
                              onClick={() =>
                                setOpenMenus((prev) => ({ ...prev, [item.to]: !prev[item.to] }))
                              }
                            >
                              <span className="panel-menu-entry-label">
                                <i className={`pi ${item.icon}`} aria-hidden="true" />
                                <span>{item.label}</span>
                              </span>
                              <i
                                className={`pi ${isOpen ? 'pi-chevron-down' : 'pi-chevron-right'} panel-menu-chevron`}
                                aria-hidden="true"
                              />
                            </button>
                            {isOpen && (
                              <ul className="panel-submenu-list">
                                {item.children.map((child) => (
                                  <li key={child.to}>
                                    <NavLink
                                      to={child.to}
                                      className="panel-menu-entry panel-submenu-entry"
                                      aria-current={location.pathname === child.to ? 'page' : undefined}
                                    >
                                      <i className={`pi ${child.icon}`} aria-hidden="true" />
                                      <span>{child.label}</span>
                                    </NavLink>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </li>
                        );
                      }
                      return (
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
                      );
                    })}
                  </ul>
                </div>
              )}
            </nav>
          </div>

          <div className="sidebar-bottom-card">
            <div className="sidebar-bottom-card-text">
              <strong>Gestión Condominal</strong>
              <span>{roleLabel}</span>
            </div>
          </div>
        </div>
      </aside>

      <div className="protected-body">
        <header className="protected-topbar">
          <div className="protected-location">
            <button
              type="button"
              className="button icon-button sidebar-toggle-btn"
              onClick={() => setSidebarCollapsed((prev) => !prev)}
              title={sidebarCollapsed ? 'Expandir menú' : 'Colapsar menú'}
              aria-label={sidebarCollapsed ? 'Expandir menú lateral' : 'Colapsar menú lateral'}
              aria-expanded={!sidebarCollapsed}
            >
              <i className={`pi ${sidebarCollapsed ? 'pi-bars' : 'pi-angle-double-left'}`} aria-hidden="true" />
            </button>
            {currentSubItem ? (
              <>
                <span>{currentItem?.label}</span>
                <strong>{currentSubItem.label}</strong>
              </>
            ) : (
              <strong>{currentItem ? currentItem.label : 'Inicio'}</strong>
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
