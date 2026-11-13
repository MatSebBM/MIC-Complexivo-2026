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

              <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
                <Route path="/backups" element={<BackupsView />} />
                <Route path="/property-extras" element={<PropertyExtrasView />} />
              </Route>

              <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'PRESIDENTE', 'SECRETARIO']} />}>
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
