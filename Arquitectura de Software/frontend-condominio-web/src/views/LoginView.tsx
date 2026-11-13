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
            <div className="card shadow-lg border-0 rounded-4 overflow-hidden">
              <div className="card-body p-4 p-md-5">
                {/* Encabezado con Icono Bootstrap */}
                <div className="text-center mb-4">
                  <div className="bg-primary bg-opacity-10 text-primary p-3 rounded-circle d-inline-flex mb-3 shadow-xs">
                    <i className="bi bi-buildings-fill fs-1 text-primary"></i>
                  </div>
                  <h4 className="fw-bold text-dark mb-1">Gestión Condominal</h4>
                  <p className="text-secondary small mb-0">Sistema de Administración de Conjuntos</p>
                </div>

                {isExpired && (
                  <div className="alert alert-warning py-2.5 px-3 small mb-3 d-flex align-items-center gap-2 border-0 shadow-xs" role="alert">
                    <i className="bi bi-exclamation-triangle-fill text-warning fs-5"></i>
                    <span>Tu sesión expiró. Por favor ingresa nuevamente.</span>
                  </div>
                )}

                {errorMsg && (
                  <div className="alert alert-danger py-2.5 px-3 small mb-3 d-flex align-items-center gap-2 border-0 shadow-xs" role="alert">
                    <i className="bi bi-shield-x text-danger fs-5"></i>
                    <span>{errorMsg}</span>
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
                  <span className="position-absolute top-50 start-50 translate-middle bg-white px-3 text-muted small fw-medium">
                    o con credenciales
                  </span>
                </div>

                {/* Formulario Estándar Bootstrap con Input Groups e Iconos */}
                <form onSubmit={handleSubmit}>
                  <div className="mb-3">
                    <label className="form-label small fw-semibold text-secondary mb-1">
                      Usuario o Correo
                    </label>
                    <div className="input-group">
                      <span className="input-group-text bg-light border-end-0 text-secondary">
                        <i className="bi bi-person"></i>
                      </span>
                      <input
                        type="text"
                        required
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="Ej. msbm919@gmail.com o mgomez"
                        className="form-control border-start-0"
                        autoComplete="username"
                      />
                    </div>
                  </div>

                  <div className="mb-4">
                    <label className="form-label small fw-semibold text-secondary mb-1">
                      Contraseña
                    </label>
                    <div className="input-group">
                      <span className="input-group-text bg-light border-end-0 text-secondary">
                        <i className="bi bi-lock"></i>
                      </span>
                      <input
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••••••"
                        className="form-control border-start-0"
                        autoComplete="current-password"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="btn btn-primary w-100 py-2.5 fw-semibold d-flex align-items-center justify-content-center gap-2 shadow-sm"
                  >
                    {isSubmitting ? (
                      <>
                        <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>
                        <span>Verificando...</span>
                      </>
                    ) : (
                      <>
                        <i className="bi bi-box-arrow-in-right fs-5"></i>
                        <span>Iniciar Sesión</span>
                      </>
                    )}
                  </button>
                </form>
              </div>

              {/* Perfiles Oficiales del Sprint 1 (RF-82) con Iconos Bootstrap */}
              <div className="card-footer bg-light p-3.5 border-top">
                <p className="text-center text-secondary small fw-bold text-uppercase mb-2.5 d-flex align-items-center justify-content-center gap-1.5" style={{ fontSize: '0.72rem' }}>
                  <i className="bi bi-person-badge"></i>
                  <span>Acceso Rápido por Perfil (Sprint 1 - RF-82)</span>
                </p>
                <div className="row g-2">
                  <div className="col-12">
                    <button
                      type="button"
                      onClick={() => handleQuickFill('msbm919@gmail.com', 'ClaveSegura2026!')}
                      className="btn btn-outline-primary btn-sm w-100 text-start p-2 rounded-2"
                    >
                      <div className="d-flex align-items-center justify-content-between">
                        <div className="fw-bold small d-flex align-items-center gap-1 text-primary">
                          <i className="bi bi-shield-lock-fill"></i>
                          <span>Administrador</span>
                        </div>
                        <span className="badge bg-primary">ADMIN</span>
                      </div>
                      <small className="text-muted d-block" style={{ fontSize: '0.70rem' }}>msbm919@gmail.com</small>
                    </button>
                  </div>
                  <div className="col-6">
                    <button
                      type="button"
                      onClick={() => handleQuickFill('mgomez', 'ClaveSegura2026!')}
                      className="btn btn-outline-danger btn-sm w-100 text-start p-2 rounded-2"
                    >
                      <div className="fw-bold small d-flex align-items-center gap-1 text-danger">
                        <i className="bi bi-person-workspace"></i>
                        <span>Presidente</span>
                      </div>
                      <small className="text-muted d-block" style={{ fontSize: '0.70rem' }}>mgomez</small>
                    </button>
                  </div>
                  <div className="col-6">
                    <button
                      type="button"
                      onClick={() => handleQuickFill('cvega', 'ClaveSegura2026!')}
                      className="btn btn-outline-warning btn-sm w-100 text-start p-2 rounded-2 text-dark"
                    >
                      <div className="fw-bold small d-flex align-items-center gap-1 text-dark">
                        <i className="bi bi-journal-text"></i>
                        <span>Secretario</span>
                      </div>
                      <small className="text-muted d-block" style={{ fontSize: '0.70rem' }}>cvega</small>
                    </button>
                  </div>
                  <div className="col-6">
                    <button
                      type="button"
                      onClick={() => handleQuickFill('amendoza', 'ClaveSegura2026!')}
                      className="btn btn-outline-info btn-sm w-100 text-start p-2 rounded-2 text-dark"
                    >
                      <div className="fw-bold small d-flex align-items-center gap-1 text-dark">
                        <i className="bi bi-cash-stack"></i>
                        <span>Tesorero</span>
                      </div>
                      <small className="text-muted d-block" style={{ fontSize: '0.70rem' }}>amendoza</small>
                    </button>
                  </div>
                  <div className="col-6">
                    <button
                      type="button"
                      onClick={() => handleQuickFill('lcastro', 'ClaveSegura2026!')}
                      className="btn btn-outline-success btn-sm w-100 text-start p-2 rounded-2"
                    >
                      <div className="fw-bold small d-flex align-items-center gap-1 text-success">
                        <i className="bi bi-house-door-fill"></i>
                        <span>Residente</span>
                      </div>
                      <small className="text-muted d-block" style={{ fontSize: '0.70rem' }}>lcastro</small>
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
