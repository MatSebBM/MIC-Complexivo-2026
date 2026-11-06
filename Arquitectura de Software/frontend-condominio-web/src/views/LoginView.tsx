import { AlertCircle, Building2, KeyRound, Loader2, ShieldCheck, User } from 'lucide-react';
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
            'Acceso denegado: Tu cuenta de Google no se encuentra registrada como copropietario o personal del condominio. Contacta a la administración.',
        );
      } else if (err.response?.status === 429) {
        setErrorMsg('Demasiados intentos. Espera unos momentos antes de reintentar.');
      } else {
        setErrorMsg(
          err.response?.data?.message ||
            'Error al autenticar con Google. Por favor intenta nuevamente o utiliza tus credenciales.',
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleError = () => {
    setErrorMsg('No se pudo completar la autenticación con Google o se cerró la ventana.');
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
        setErrorMsg('Error de conexión con el API Gateway o servicio de autenticación.');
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
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-3xl shadow-2xl p-8 border border-slate-100">
        <div className="flex flex-col items-center mb-6">
          <div className="h-14 w-14 rounded-2xl bg-indigo-600 flex items-center justify-center text-white mb-3 shadow-lg shadow-indigo-200">
            <Building2 className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-bold text-slate-800">Gestión Condominal</h1>
          <p className="text-sm text-slate-500 mt-1">Portal de Copropietarios y Residentes</p>
        </div>

        {isExpired && (
          <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-2 text-amber-800 text-sm">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Tu sesión expiró o fue cerrada. Por favor ingresa nuevamente.</span>
          </div>
        )}

        {errorMsg && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-red-700 text-sm">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Google OAuth 2.0 Sign In */}
        <div className="mb-6 flex flex-col items-center">
          <div className="w-full flex justify-center">
            <GoogleLogin
              onSuccess={handleGoogleSuccess}
              onError={handleGoogleError}
              shape="pill"
              size="large"
              width="360"
              theme="outline"
              text="continue_with"
            />
          </div>

          <div className="relative w-full my-5">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-white px-3 text-slate-400 font-medium tracking-wider">
                o ingresa con tu usuario
              </span>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
              Usuario, Cédula o Correo
            </label>
            <div className="relative">
              <User className="absolute left-3.5 top-3 h-5 w-5 text-slate-400" />
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Ej. jperez o jperez@example.com"
                className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
              Contraseña
            </label>
            <div className="relative">
              <KeyRound className="absolute left-3.5 top-3 h-5 w-5 text-slate-400" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-3 rounded-xl transition shadow-lg shadow-indigo-100 flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>Autenticando...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="h-5 w-5" />
                <span>Iniciar Sesión</span>
              </>
            )}
          </button>
        </form>

        {/* Cuentas de Prueba para Defensa / Evaluación */}
        <div className="mt-8 pt-6 border-t border-slate-100">
          <p className="text-xs text-slate-400 text-center uppercase tracking-wider font-semibold mb-3">
            Roles del Condominio (Haz clic para autocompletar)
          </p>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => handleQuickFill('jperez', 'ClaveSegura2026!')}
              className="py-2 px-2.5 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-xl border border-slate-200 font-medium text-left transition cursor-pointer flex flex-col"
            >
              <span className="font-bold text-slate-900">Administrador</span>
              <span className="text-[10px] text-slate-400">Gestión Integral</span>
            </button>
            <button
              type="button"
              onClick={() => handleQuickFill('amendoza', 'ClaveSegura2026!')}
              className="py-2 px-2.5 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-xl border border-slate-200 font-medium text-left transition cursor-pointer flex flex-col"
            >
              <span className="font-bold text-slate-900">Operador</span>
              <span className="text-[10px] text-slate-400">Garita & Seguridad</span>
            </button>
            <button
              type="button"
              onClick={() => handleQuickFill('mgomez', 'ClaveSegura2026!')}
              className="py-2 px-2.5 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-xl border border-slate-200 font-medium text-left transition cursor-pointer flex flex-col"
            >
              <span className="font-bold text-indigo-700">Residente (Dueño)</span>
              <span className="text-[10px] text-slate-400">Escrituras & Arriendos</span>
            </button>
            <button
              type="button"
              onClick={() => handleQuickFill('lcastro', 'ClaveSegura2026!')}
              className="py-2 px-2.5 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-xl border border-slate-200 font-medium text-left transition cursor-pointer flex flex-col"
            >
              <span className="font-bold text-emerald-700">Residente (Inquilino)</span>
              <span className="text-[10px] text-slate-400">Alícuotas & Garita</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

