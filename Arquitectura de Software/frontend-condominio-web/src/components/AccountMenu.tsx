import { useEffect, useRef, useState } from 'react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ChangePasswordModal } from './ChangePasswordModal';

const roles: Record<string, string> = {
  ADMIN: 'Administrador',
  PRESIDENTE: 'Presidente',
  SECRETARIO: 'Secretario',
  TESORERO: 'Tesorero',
  RESIDENTE: 'Residente',
  CLIENTE: 'Residente',
  OPERADOR: 'Operador',
};

async function resizePhoto(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    throw new Error('Selecciona una imagen JPEG, PNG o WebP de hasta 5 MB.');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No se pudo procesar la imagen.');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const result = canvas.toDataURL('image/jpeg', 0.72);
    if (result.length > 85000) throw new Error('La imagen es demasiado grande.');
    return result;
  } finally {
    bitmap.close();
  }
}

export function AccountMenu() {
  const { user, logout } = useAuth();
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  const [password, setPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setPhoto(null);
    if (user) {
      apiClient
        .get<{ photo: string | null }>('/auth/photo')
        .then(({ data }) => {
          if (active) setPhoto(data.photo);
        })
        .catch(() => {
          if (active) setError('No se pudo cargar tu foto de perfil.');
        });
    }
    return () => {
      active = false;
    };
  }, [user?.userId, user?.username]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (detailsRef.current?.open && !detailsRef.current.contains(event.target as Node)) {
        detailsRef.current.removeAttribute('open');
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    if (!settings) return;
    const previous = document.activeElement as HTMLElement | null;
    const input = document.getElementById('profile-photo');
    input?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) setSettings(false);
    };
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
      previous?.focus();
    };
  }, [settings, busy]);

  const save = async () => {
    if (!preview) return;
    setBusy(true);
    setError('');
    try {
      await apiClient.put('/auth/photo', { photo: preview });
      setPhoto(preview);
      setPreview(null);
      setSettings(false);
    } catch {
      setError('No se pudo guardar la foto. Inténtalo nuevamente.');
    } finally {
      setBusy(false);
    }
  };

  const role = user?.activeRole || user?.roles?.[0] || '';
  const roleLabel = roles[role] || role || 'Usuario';

  return (
    <>
      <details ref={detailsRef} className="account-menu">
        <summary aria-label={`Opciones de cuenta de ${user?.username ?? ''}`} className="protected-identity">
          {photo ? (
            <img src={photo} className="account-avatar" alt="" />
          ) : (
            <span className="account-avatar account-initials">
              {user?.username?.slice(0, 2).toUpperCase() || 'US'}
            </span>
          )}
          <span>
            {user?.username}
            {roleLabel ? ` · ${roleLabel}` : ''}
          </span>
          <i className="pi pi-angle-down" aria-hidden="true" />
        </summary>
        <div className="account-menu-popup">
          <div className="account-menu-list" role="menu" aria-label="Opciones de cuenta">
            <button
              type="button"
              className="account-menu-item"
              onClick={() => {
                detailsRef.current?.removeAttribute('open');
                setPreview(null);
                setError('');
                setSettings(true);
              }}
            >
              <i className="pi pi-user-edit" aria-hidden="true" />
              Configuración de cuenta
            </button>
            <button
              type="button"
              className="account-menu-item"
              onClick={() => {
                detailsRef.current?.removeAttribute('open');
                setPassword(true);
              }}
            >
              <i className="pi pi-key" aria-hidden="true" />
              Cambiar contraseña
            </button>
            <button
              type="button"
              className="account-menu-item danger-item"
              onClick={() => void logout()}
            >
              <i className="pi pi-sign-out" aria-hidden="true" />
              Cerrar sesión
            </button>
          </div>
        </div>
      </details>

      {settings && (
        <>
          <div className="backdrop" onClick={() => !busy && setSettings(false)} />
          <div className="dialog-positioner" role="dialog" aria-modal="true" aria-labelledby="account-title">
            <div className="dialog">
              <div className="dialog-header">
                <h2 id="account-title" className="dialog-title">
                  <i className="pi pi-user" aria-hidden="true" />
                  Configuración de cuenta
                </h2>
                <button
                  type="button"
                  className="button icon-button"
                  aria-label="Cerrar"
                  onClick={() => setSettings(false)}
                  disabled={busy}
                >
                  <i className="pi pi-times" aria-hidden="true" />
                </button>
              </div>
              <p>Actualiza tu foto de perfil.</p>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
                {preview || photo ? (
                  <img
                    src={preview || photo || ''}
                    className="account-preview"
                    alt="Vista previa de la foto"
                  />
                ) : (
                  <span className="account-preview account-initials">
                    {user?.username?.slice(0, 2).toUpperCase()}
                  </span>
                )}
                <div>
                  <strong>{user?.username}</strong>
                  <div style={{ color: 'var(--muted)', fontSize: '.875rem' }}>{roleLabel}</div>
                </div>
              </div>
              <div className="profile-dropzone">
                <label htmlFor="profile-photo" className="crud-field" style={{ width: '100%' }}>
                  Seleccionar foto
                  <input
                    id="profile-photo"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setError('');
                      try {
                        setPreview(await resizePhoto(file));
                      } catch {
                        setPreview(null);
                        setError('Selecciona una imagen válida JPEG, PNG o WebP de hasta 5 MB.');
                      }
                    }}
                  />
                </label>
                <small>JPEG, PNG o WebP; máximo 5 MB.</small>
              </div>
              {error && (
                <div className="alert-banner danger" role="alert" style={{ marginTop: '.85rem', marginBottom: 0 }}>
                  <i className="pi pi-exclamation-triangle" aria-hidden="true" />
                  <span className="alert-body">{error}</span>
                </div>
              )}
              <div className="actions">
                <button
                  type="button"
                  className="button session-button"
                  onClick={() => setSettings(false)}
                  disabled={busy}
                >
                  <i className="pi pi-times" aria-hidden="true" />
                  Cancelar
                </button>
                <button
                  type="button"
                  className="button primary session-button"
                  onClick={() => void save()}
                  disabled={!preview || busy}
                >
                  <i className="pi pi-save" aria-hidden="true" />
                  {busy ? 'Guardando…' : 'Guardar foto'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {password && <ChangePasswordModal isOpen onClose={() => setPassword(false)} />}
    </>
  );
}
