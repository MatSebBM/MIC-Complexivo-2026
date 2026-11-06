import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MainLayout } from './components/MainLayout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LoginView } from './views/LoginView';
import { OccupanciesView } from './views/OccupanciesView';
import { ResidentView } from './views/ResidentView';
import { UnitsView } from './views/UnitsView';
import { VehiclesView } from './views/VehiclesView';

// Redirección inteligente al iniciar sesión según el rol del usuario
const RoleBasedRedirect: React.FC = () => {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;

  if (user.roles.includes('OPERADOR')) {
    return <Navigate to="/vehicles" replace />;
  }

  if (user.roles.includes('CLIENTE') && !user.roles.includes('ADMIN')) {
    return <Navigate to="/resident" replace />;
  }

  return <Navigate to="/units" replace />;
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

              {/* Módulo exclusivo de Administrador */}
              <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
                <Route path="/units" element={<UnitsView />} />
              </Route>

              {/* Módulos de Operador de Garita y Administrador */}
              <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'OPERADOR']} />}>
                <Route path="/occupancies" element={<OccupanciesView />} />
                <Route path="/vehicles" element={<VehiclesView />} />
              </Route>

              {/* Portal de Copropietarios y Residentes */}
              <Route element={<ProtectedRoute allowedRoles={['CLIENTE', 'ADMIN']} />}>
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
