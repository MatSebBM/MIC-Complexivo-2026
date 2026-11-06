import {
  Building,
  Car,
  FileCheck2,
  Home,
  LayoutDashboard,
  LogOut,
  Shield,
  UserCircle,
} from 'lucide-react';
import React from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import type { RoleType } from '../types/auth';

interface NavItem {
  to: string;
  label: string;
  icon: any;
  allowedRoles: RoleType[];
}

export const MainLayout: React.FC = () => {
  const { user, logout } = useAuth();

  const allNavItems: NavItem[] = [
    {
      to: '/units',
      label: 'Viviendas e Inmuebles',
      icon: Building,
      allowedRoles: ['ADMIN'],
    },
    {
      to: '/occupancies',
      label: 'Control de Ocupación',
      icon: FileCheck2,
      allowedRoles: ['ADMIN', 'OPERADOR'],
    },
    {
      to: '/vehicles',
      label: 'Censo Vehicular & Garita',
      icon: Car,
      allowedRoles: ['ADMIN', 'OPERADOR'],
    },
    {
      to: '/resident',
      label: 'Mi Residencia & Vivienda',
      icon: Home,
      allowedRoles: ['CLIENTE'],
    },
  ];

  const visibleNavItems = allNavItems.filter((item) =>
    user?.roles.some((role) => item.allowedRoles.includes(role))
  );

  const getRoleBadgeColor = (roles: string[]) => {
    if (roles.includes('ADMIN')) return 'bg-purple-100 text-purple-700 border-purple-200';
    if (roles.includes('OPERADOR')) return 'bg-blue-100 text-blue-700 border-blue-200';
    return 'bg-emerald-100 text-emerald-700 border-emerald-200';
  };

  const getRoleDisplayName = (roles: string[]) => {
    if (roles.includes('ADMIN')) return 'Administrador';
    if (roles.includes('OPERADOR')) return 'Operador';
    return 'Residente';
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside className="w-full md:w-72 bg-slate-900 text-white flex flex-col justify-between shrink-0">
        <div>
          {/* Logo / Header */}
          <div className="p-6 border-b border-slate-800 flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-indigo-600 flex items-center justify-center text-white font-bold shadow-lg shadow-indigo-500/30">
              <LayoutDashboard className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-bold text-base leading-tight">Gestión Condominal</h2>
              <span className="text-xs text-slate-400">Panel de Administración</span>
            </div>
          </div>

          {/* Nav Items */}
          <nav className="p-4 space-y-1.5">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition ${
                      isActive
                        ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800'
                    }`
                  }
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* User profile & Logout */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/40">
          <div className="flex items-center gap-3 mb-3">
            <div className="h-10 w-10 rounded-full bg-slate-800 flex items-center justify-center text-slate-300">
              <UserCircle className="h-6 w-6" />
            </div>
            <div className="overflow-hidden">
              <p className="text-sm font-semibold truncate text-slate-200">{user?.username}</p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${getRoleBadgeColor(
                    user?.roles || []
                  )}`}
                >
                  {getRoleDisplayName(user?.roles || [])}
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={() => logout()}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold text-red-400 hover:text-red-300 hover:bg-red-500/10 transition cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Cerrar Sesión</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-3 text-sm font-medium text-slate-700">
            <Shield className="h-4 w-4 text-indigo-600 shrink-0" />
            <span className="hidden sm:inline">Gestión Condominal:</span>
            <span className={`text-[11px] font-bold px-3 py-1 rounded-full border tracking-wide uppercase ${getRoleBadgeColor(user?.roles || [])}`}>
              {user?.roles.includes('ADMIN') ? 'Panel de Administración General' : user?.roles.includes('OPERADOR') ? 'Puesto de Guardia / Garita' : 'Portal del Residente'}
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>Usuario: <strong className="text-slate-800 font-semibold">{user?.username}</strong></span>
          </div>
        </header>

        <div className="p-6 md:p-8 flex-1">
          <Outlet />
        </div>
      </main>
    </div>
  );
};

