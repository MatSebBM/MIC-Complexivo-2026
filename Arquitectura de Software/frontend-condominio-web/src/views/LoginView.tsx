import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { GoogleLogin } from '@react-oauth/google';
import { useAuth } from '../context/AuthContext';

export const LoginView: React.FC = () => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { login, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const isExpired = new URLSearchParams(location.search).get('expired') === 'true';

  const handleGoogleSuccess = async (credentialResponse: any) => {
    if (!credentialResponse.credential) {
      setErrorMsg('No se recibió la credencial de autenticación de Google.');
      return;
    }
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      await loginWithGoogle(credentialResponse.credential);
      navigate('/');
    } catch (err: any) {
      if (err.response?.status === 403) {
        setErrorMsg(
          err.response.data?.message ||
            'Acceso denegado: Tu cuenta de Google no se encuentra registrada como copropietario o personal del condominio.',
        );
      } else if (err.response?.status === 429) {
        setErrorMsg('Demasiados intentos. Espera unos momentos antes de reintentar.');
      } else {
        setErrorMsg(
          err.response?.data?.message ||
            'Error al autenticar con Google. Por favor intenta con tu usuario y contraseña.',
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleError = () => {
    setErrorMsg('No se pudo completar la autenticación con Google.');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      await login(identifier, password);
      navigate('/');
    } catch (err: any) {
      if (err.response?.status === 429) {
        setErrorMsg('Demasiados intentos. Bloqueado temporalmente por seguridad.');
      } else if (err.response?.status === 401 || err.response?.status === 400) {
        setErrorMsg('Credenciales inválidas. Revisa tu usuario y contraseña.');
      } else {
        setErrorMsg('Error de conexión con el API Gateway o servicio de usuarios.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickFill = (user: string, pass: string) => {
    setIdentifier(user);
    setPassword(pass);
    setErrorMsg(null);
  };

  return (
    <div className="bg-light min-vh-100 d-flex align-items-center py-5">
      <div className="container">
        <div className="row justify-content-center">
          <div className="col-12 col-sm-10 col-md-8 col-lg-5 col-xl-4">
            <div className="card shadow-sm border">
              <div className="card-body p-4 p-md-5">
                {/* Encabezado */}
                <div className="text-center mb-4">
                  <h4 className="fw-bold text-dark mb-1">Gestión Condominal</h4>
                  <p className="text-muted small mb-0">Sistema de Administración de Conjuntos</p>
                </div>

                {isExpired && (
                  <div className="alert alert-warning py-2 small mb-3" role="alert">
                    Tu sesión expiró. Por favor ingresa nuevamente.
                  </div>
                )}

                {errorMsg && (
                  <div className="alert alert-danger py-2 small mb-3" role="alert">
                    {errorMsg}
                  </div>
                )}

                {/* Google OAuth 2.0 */}
                <div className="d-flex justify-content-center my-3">
                  <GoogleLogin
                    onSuccess={handleGoogleSuccess}
                    onError={handleGoogleError}
                    shape="rectangular"
                    size="large"
                    width="100%"
                    theme="outline"
                    text="continue_with"
                  />
                </div>

                <div className="position-relative text-center my-4">
                  <hr className="text-muted opacity-25" />
                  <span className="position-absolute top-50 start-50 translate-middle bg-white px-3 text-muted small">
                    o con credenciales
                  </span>
                </div>

                {/* Formulario Estándar Bootstrap */}
                <form onSubmit={handleSubmit}>
                  <div className="mb-3">
                    <label className="form-label small fw-semibold text-secondary mb-1">
                      Usuario o Correo
                    </label>
                    <input
                      type="text"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Ej. jperez o jperez@example.com"
                      className="form-control"
                      autoComplete="username"
                    />
                  </div>

                  <div className="mb-4">
                    <label className="form-label small fw-semibold text-secondary mb-1">
                      Contraseña
                    </label>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="form-control"
                      autoComplete="current-password"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="btn btn-primary w-100 py-2 fw-semibold"
                  >
                    {isSubmitting ? 'Iniciando sesión...' : 'Iniciar Sesión'}
                  </button>
                </form>
              </div>

              {/* Roles de Prueba Rápidos para Evaluación */}
              <div className="card-footer bg-light p-3 border-top">
                <p className="text-center text-muted small fw-bold text-uppercase mb-2">
                  Accesos por Rol
                </p>
                <div className="row g-2">
                  <div className="col-6">
                    <button
                      type="button"
                      onClick={() => handleQuickFill('jperez', 'ClaveSegura2026!')}
                      className="btn btn-outline-dark btn-sm w-100 text-start"
                    >
                      <div className="fw-bold">Administrador</div>
                      <small className="text-muted d-block">jperez</small>
                    </button>
                  </div>
                  <div className="col-6">
                    <button
                      type="button"
                      onClick={() => handleQuickFill('amendoza', 'ClaveSegura2026!')}
                      className="btn btn-outline-primary btn-sm w-100 text-start"
                    >
                      <div className="fw-bold">Operador</div>
                      <small className="text-muted d-block">amendoza (Garita)</small>
                    </button>
                  </div>
                  <div className="col-6">
                    <button
                      type="button"
                      onClick={() => handleQuickFill('mgomez', 'ClaveSegura2026!')}
                      className="btn btn-outline-success btn-sm w-100 text-start"
                    >
                      <div className="fw-bold">Dueño de Casa</div>
                      <small className="text-muted d-block">mgomez (Propietario)</small>
                    </button>
                  </div>
                  <div className="col-6">
                    <button
                      type="button"
                      onClick={() => handleQuickFill('lcastro', 'ClaveSegura2026!')}
                      className="btn btn-outline-secondary btn-sm w-100 text-start"
                    >
                      <div className="fw-bold">Arrendatario</div>
                      <small className="text-muted d-block">lcastro (Inquilino)</small>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
