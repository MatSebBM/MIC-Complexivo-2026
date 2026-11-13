import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MainLayout } from './components/MainLayout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LoginView } from './views/LoginView';
import { OccupanciesView } from './views/OccupanciesView';
import { ResidentView } from './views/ResidentView';
import { UnitsView } from './views/UnitsView';
import { VehiclesView } from './views/VehiclesView';
import { FinancesView } from './views/FinancesView';
import { IncidentsView } from './views/IncidentsView';
import { AmenitiesView } from './views/AmenitiesView';
import { UsersManagementView } from './views/UsersManagementView';
import { BackupsView } from './views/BackupsView';
import { ConfiguracionView } from './views/ConfiguracionView';

// Redirección inteligente al iniciar sesión según el rol activo del usuario (RF-82)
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

  if (
    userRoles.includes('TESORERO') &&
    !userRoles.includes('ADMIN') &&
    !userRoles.includes('PRESIDENTE')
  ) {
    return <Navigate to="/finances" replace />;
  }

  if (userRoles.includes('OPERADOR')) {
    return <Navigate to="/incidents" replace />;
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

              <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO']} />}>
                <Route path="/configuracion" element={<ConfiguracionView />} />
              </Route>
              {/* Módulos de Administración y Junta Directiva */}
              <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'PRESIDENTE', 'SECRETARIO']} />}>
                <Route path="/units" element={<UnitsView />} />
                <Route path="/users" element={<UsersManagementView />} />
              </Route>

              {/* Módulos de Respaldos y Manifiestos */}
              <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'PRESIDENTE']} />}>
                <Route path="/backups" element={<BackupsView />} />
              </Route>

              {/* Módulo Financiero */}
              <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'PRESIDENTE', 'TESORERO']} />}>
                <Route path="/finances" element={<FinancesView />} />
              </Route>

              {/* Módulos de Operador de Garita, Junta y Administrador */}
              <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'PRESIDENTE', 'SECRETARIO', 'OPERADOR']} />}>
                <Route path="/incidents" element={<IncidentsView />} />
                <Route path="/amenities" element={<AmenitiesView />} />
                <Route path="/occupancies" element={<OccupanciesView />} />
                <Route path="/vehicles" element={<VehiclesView />} />
              </Route>

              {/* Portal de Copropietarios y Residentes */}
              <Route element={<ProtectedRoute allowedRoles={['RESIDENTE', 'CLIENTE', 'ADMIN']} />}>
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
