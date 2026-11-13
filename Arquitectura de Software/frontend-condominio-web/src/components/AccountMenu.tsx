import { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ChangePasswordModal } from './ChangePasswordModal';

const roles: Record<string, string> = { ADMIN: 'Administrador', PRESIDENTE: 'Presidente', SECRETARIO: 'Secretario', TESORERO: 'Tesorero', RESIDENTE: 'Residente', CLIENTE: 'Residente', OPERADOR: 'Operador' };

async function resizePhoto(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) throw new Error('Selecciona una imagen JPEG, PNG o WebP de hasta 5 MB.');
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No se pudo procesar la imagen.');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const result = canvas.toDataURL('image/jpeg', 0.72);
    if (result.length > 85000) throw new Error('La imagen es demasiado grande.');
    return result;
  } finally { bitmap.close(); }
}

export function AccountMenu() {
  const { user, logout } = useAuth();
  const [photo, setPhoto] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  const [password, setPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { let active = true; setPhoto(null); if (user) apiClient.get<{photo: string | null}>('/auth/photo').then(({data}) => { if (active) setPhoto(data.photo); }).catch(() => { if (active) setError('No se pudo cargar tu foto de perfil.'); }); return () => { active = false; }; }, [user?.userId, user?.username]);
  useEffect(() => {
    if (!settings) return;
    const previous = document.activeElement as HTMLElement | null;
    const input = document.getElementById('profile-photo');
    input?.focus();
    const handleKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !busy) setSettings(false); };
    document.addEventListener('keydown', handleKey);
    return () => { document.removeEventListener('keydown', handleKey); previous?.focus(); };
  }, [settings, busy]);
  const save = async () => { if (!preview) return; setBusy(true); setError(''); try { await apiClient.put('/auth/photo', {photo: preview}); setPhoto(preview); setPreview(null); setSettings(false); } catch { setError('No se pudo guardar la foto. Inténtalo nuevamente.'); } finally { setBusy(false); } };
  const role = user?.activeRole || user?.roles?.[0] || '';
  return <>
    <details className="account-menu">
      <summary aria-label="Menú de cuenta" className="account-trigger">
        {photo ? <img src={photo} className="account-avatar" alt="" /> : <span className="account-avatar account-initials">{user?.username?.slice(0, 2).toUpperCase() || 'US'}</span>}
        <span className="account-identity"><strong>{user?.username}</strong><small>{roles[role] || role || 'Usuario'}</small></span><i className="bi bi-chevron-down" aria-hidden="true" />
      </summary>
      <div className="account-dropdown">
        <button type="button" onClick={(e) => { e.currentTarget.closest('details')?.removeAttribute('open'); setPreview(null); setSettings(true); }}><i className="bi bi-gear" /> Configuración de cuenta</button>
        <button type="button" onClick={(e) => { e.currentTarget.closest('details')?.removeAttribute('open'); setPassword(true); }}><i className="bi bi-key" /> Cambiar contraseña</button>
        <button type="button" onClick={() => void logout()}><i className="bi bi-box-arrow-right" /> Cerrar sesión</button>
      </div>
    </details>
    {settings && <div className="modal show d-block account-overlay" role="dialog" aria-modal="true" aria-labelledby="account-title"><div className="modal-dialog modal-dialog-centered"><div className="modal-content"><div className="modal-header"><h2 id="account-title" className="modal-title h5">Configuración de cuenta</h2><button className="btn-close" aria-label="Cerrar" onClick={() => setSettings(false)} disabled={busy}/></div><div className="modal-body"><p className="text-secondary">Actualiza tu foto de perfil.</p><div className="d-flex align-items-center gap-3 mb-3">{(preview || photo) ? <img src={preview || photo || ''} className="account-preview" alt="Vista previa de la foto" /> : <span className="account-preview account-initials">{user?.username?.slice(0,2).toUpperCase()}</span>}<div><strong>{user?.username}</strong><div className="text-secondary">{roles[role] || role}</div></div></div><label htmlFor="profile-photo" className="form-label">Seleccionar foto</label><input id="profile-photo" type="file" accept="image/jpeg,image/png,image/webp" className="form-control" onChange={async e => { const file = e.target.files?.[0]; if (!file) return; setError(''); try { setPreview(await resizePhoto(file)); } catch { setPreview(null); setError('Selecciona una imagen válida JPEG, PNG o WebP de hasta 5 MB.'); } }} /><small className="text-secondary">JPEG, PNG o WebP; máximo 5 MB.</small>{error && <div className="alert alert-danger mt-3" role="alert">{error}</div>}</div><div className="modal-footer"><button className="btn btn-outline-secondary" onClick={() => setSettings(false)} disabled={busy}>Cancelar</button><button className="btn btn-primary" onClick={() => void save()} disabled={!preview || busy}>{busy ? 'Guardando…' : 'Guardar foto'}</button></div></div></div></div>}
    {password && <ChangePasswordModal isOpen onClose={() => setPassword(false)} />}
  </>;
}

