import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MainLayout } from './components/MainLayout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LoginView } from './views/LoginView';
import { OccupanciesView } from './views/OccupanciesView';
import { ResidentView } from './views/ResidentView';
import { UnitsView } from './views/UnitsView';
import { VehiclesView } from './views/VehiclesView';
import { UsersManagementView } from './views/UsersManagementView';
import { ConfiguracionView } from './views/ConfiguracionView';
import { BackupsView } from './views/BackupsView';
import { PropertyExtrasView } from './views/PropertyExtrasView';
import { FinancesView } from './views/FinancesView';
import { AmenitiesView } from './views/AmenitiesView';
import { MaintenanceInventoryView } from './views/MaintenanceInventoryView';
import { MultasView } from './views/MultasView';
import { SugerenciasView } from './views/SugerenciasView';
import { AsambleasView } from './views/AsambleasView';
import { DirectorioView } from './views/DirectorioView';
import { moduleAccess } from './config/moduleAccess';
import { ConjuntoDashboardView } from './views/ConjuntoDashboardView';

// Redirección inteligente al iniciar sesión según el rol activo del usuario
const RoleBasedRedirect: React.FC = () => {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;

  const userRoles = user.activeRole ? [user.activeRole, ...user.roles] : user.roles;

  if (
    userRoles.includes('RESIDENTE') &&
    !userRoles.includes('ADMIN') &&
    !userRoles.includes('PRESIDENTE')
  ) {
    return <Navigate to="/resident" replace />;
  }

  return <Navigate to="/configuracion" replace />;
};

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Ruta pública */}
          <Route path="/login" element={<LoginView />} />

          {/* Rutas protegidas por autenticación y RBAC */}
          <Route element={<ProtectedRoute />}>
            <Route element={<MainLayout />}>
              <Route path="/" element={<RoleBasedRedirect />} />

              <Route element={<ProtectedRoute allowedRoles={moduleAccess.dashboard.roles} />}>
                <Route path="/dashboard" element={<ConjuntoDashboardView />} />
              </Route>

              <Route element={<ProtectedRoute allowedRoles={moduleAccess.configuracion.roles} />}>
                <Route path="/configuracion" element={<ConfiguracionView />} />
              </Route>
              {/* Módulos de Administración y Junta Directiva */}
              <Route element={<ProtectedRoute allowedRoles={moduleAccess.units.roles} />}>
                <Route path="/units" element={<UnitsView />} />
                <Route path="/users" element={<UsersManagementView />} />
              </Route>

              <Route element={<ProtectedRoute allowedRoles={moduleAccess.backups.roles} />}>
                <Route path="/backups" element={<BackupsView />} />
                <Route path="/property-extras" element={<PropertyExtrasView />} />
              </Route>

              <Route element={<ProtectedRoute allowedRoles={moduleAccess.finances.roles} />}>
                <Route path="/finances" element={<FinancesView />} />
              </Route>

              <Route element={<ProtectedRoute allowedRoles={moduleAccess.occupancies.roles} />}>
                <Route path="/occupancies" element={<OccupanciesView />} />
                <Route path="/vehicles" element={<VehiclesView />} />
              </Route>

              {/* Sprint 3: Áreas Comunes, Mantenimiento e Inventario, Multas y Sugerencias */}
              <Route element={<ProtectedRoute allowedRoles={moduleAccess.amenities.roles} />}>
                <Route path="/areas-comunes" element={<AmenitiesView />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={moduleAccess.maintenance.roles} />}>
                <Route path="/mantenimiento" element={<MaintenanceInventoryView />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={moduleAccess.multas.roles} />}>
                <Route path="/multas" element={<MultasView />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={moduleAccess.sugerencias.roles} />}>
                <Route path="/sugerencias" element={<SugerenciasView />} />
              </Route>

              {/* Sprint 4: Gobernanza (Asambleas y Directorio) */}
              <Route element={<ProtectedRoute allowedRoles={moduleAccess.asambleas.roles} />}>
                <Route path="/asambleas" element={<AsambleasView />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={moduleAccess.directorio.roles} />}>
                <Route path="/directorio" element={<DirectorioView />} />
              </Route>

              {/* Portal de Copropietarios y Residentes */}
              <Route element={<ProtectedRoute allowedRoles={moduleAccess.resident.roles} />}>
                <Route path="/resident" element={<ResidentView />} />
              </Route>
            </Route>
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
