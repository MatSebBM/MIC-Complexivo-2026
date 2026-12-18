import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { GoogleLogin } from '@react-oauth/google';
import { useAuth } from '../context/AuthContext';
import { ThemeSwitcher } from '../components/ThemeSwitcher';
import logoImg from '../../img/Imagen1.png';

export const LoginView: React.FC = () => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
        setErrorMsg('No se pudo conectar. Inténtalo nuevamente.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="login-page login-split">
      <div className="login-theme-bar">
        <ThemeSwitcher />
      </div>

      <aside className="login-brand-pane" aria-label="Identidad del sistema">
        <div className="login-brand-card">
          <img src={logoImg} alt="Gestión Condominal" className="login-brand-logo" />
          <div className="login-brand-copy">
            <span className="brand">Gestión Condominal</span>
            <span className="brand-subtitle">Sistema de Administración de Conjuntos Habitacionales</span>
          </div>
        </div>
      </aside>

      <section className="login-form-pane" aria-labelledby="login-heading">
        <div className="login-form-shell">
          <div className="login-form-header">
            <h1 id="login-heading">Ingresa a Gestión Condominal</h1>
            <p className="login-form-subtitle">
              Con tu <strong>usuario y contraseña</strong> asignados
            </p>
          </div>

          {isExpired && (
            <div className="alert-banner warning" role="alert">
              <i className="pi pi-exclamation-triangle" aria-hidden="true" />
              <span className="alert-body">Tu sesión expiró. Por favor ingresa nuevamente.</span>
            </div>
          )}

          {errorMsg && (
            <div className="alert-banner danger" role="alert">
              <i className="pi pi-times-circle" aria-hidden="true" />
              <span className="alert-body">{errorMsg}</span>
            </div>
          )}

          <form className="login-form" onSubmit={handleSubmit}>
            <div className="login-field-group">
              <label className="sr-only" htmlFor="login-user">
                Usuario o correo electrónico
              </label>
              <input
                id="login-user"
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Usuario o correo electrónico"
                autoComplete="username"
              />
            </div>

            <div className="login-field-group login-password-group">
              <label className="sr-only" htmlFor="login-password">
                Contraseña
              </label>
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Contraseña"
                autoComplete="current-password"
              />
              <button
                type="button"
                className="login-password-toggle"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                title={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
              >
                <i className={`pi ${showPassword ? 'pi-eye' : 'pi-eye-slash'}`} aria-hidden="true" />
              </button>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="button primary session-button login-submit-pill"
            >
              {isSubmitting ? (
                <>
                  <span className="isoj-spinner sm" aria-hidden="true" />
                  <span>Ingresando…</span>
                </>
              ) : (
                <span>Ingresar</span>
              )}
            </button>
          </form>

          <div className="login-divider" aria-hidden="true">
            <span>o</span>
          </div>

          <div className="google-login-wrap">
            <GoogleLogin
              onSuccess={handleGoogleSuccess}
              onError={handleGoogleError}
              shape="rectangular"
              size="large"
              width="100%"
              theme="outline"
              text="signin_with"
            />
          </div>
        </div>
      </section>
    </main>
  );
};
