import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MainLayout } from './components/MainLayout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { LoginView } from './views/LoginView';
import { OccupanciesView } from './views/OccupanciesView';
import { UnitsView } from './views/UnitsView';
import { VehiclesView } from './views/VehiclesView';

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
              <Route path="/" element={<Navigate to="/units" replace />} />
              <Route path="/units" element={<UnitsView />} />
              <Route path="/occupancies" element={<OccupanciesView />} />
              <Route path="/vehicles" element={<VehiclesView />} />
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
