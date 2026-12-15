import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { GoogleLogin } from '@react-oauth/google';
import { useAuth } from '../context/AuthContext';
import { ThemeSwitcher } from '../components/ThemeSwitcher';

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
        setErrorMsg('No se pudo conectar. Inténtalo nuevamente.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="login-page">
      <div className="login-theme-bar">
        <ThemeSwitcher />
      </div>

      <section className="panel login-panel" aria-labelledby="login-heading">
        <div className="brand-row">
          <span className="brand-emblem" aria-hidden="true">
            <i className="pi pi-sitemap" />
          </span>
          <div>
            <span className="brand">Gestión Condominal</span>
            <span className="brand-subtitle">Sistema de Administración de Conjuntos</span>
          </div>
        </div>

        <h1 id="login-heading">Iniciar sesión</h1>
        <p style={{ marginTop: '.4rem', marginBottom: '1rem' }}>
          Ingresa con tu cuenta institucional o credenciales asignadas.
        </p>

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
          <label htmlFor="login-user">Usuario o correo electrónico</label>
          <div className="input-with-icon">
            <i className="pi pi-user" aria-hidden="true" />
            <input
              id="login-user"
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Tu usuario o correo"
              autoComplete="username"
            />
          </div>

          <label htmlFor="login-password">Contraseña</label>
          <div className="input-with-icon">
            <i className="pi pi-lock" aria-hidden="true" />
            <input
              id="login-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              autoComplete="current-password"
            />
          </div>

          <button type="submit" disabled={isSubmitting} className="button primary session-button">
            {isSubmitting ? (
              <>
                <span className="isoj-spinner sm" aria-hidden="true" />
                <span>Iniciando sesión…</span>
              </>
            ) : (
              <>
                <i className="pi pi-sign-in" aria-hidden="true" />
                <span>Iniciar sesión</span>
              </>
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
      </section>
    </main>
  );
};
