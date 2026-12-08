import React, { useState } from 'react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';

interface ChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { logout } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (newPassword.length < 8) {
      setErrorMessage('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage('La confirmación de la nueva contraseña no coincide.');
      return;
    }

    if (currentPassword === newPassword) {
      setErrorMessage('La nueva contraseña debe ser diferente a la contraseña actual.');
      return;
    }

    try {
      setSubmitting(true);
      await apiClient.post('/auth/change-password', {
        currentPassword,
        newPassword,
        confirmPassword,
      });

      setSuccessMessage(
        'Contraseña actualizada exitosamente. Sus sesiones anteriores han sido invalidadas. Redirigiendo al inicio de sesión...',
      );

      setTimeout(() => {
        void logout();
      }, 2500);
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        'Error al cambiar la contraseña. Verifique que su contraseña actual sea correcta.';
      setErrorMessage(typeof msg === 'string' ? msg : JSON.stringify(msg));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="backdrop" onClick={() => !submitting && !successMessage && onClose()} />
      <div
        className="dialog-positioner"
        role="dialog"
        aria-modal="true"
        aria-labelledby="change-password-title"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !submitting && !successMessage) onClose();
        }}
      >
        <div className="dialog">
          <form onSubmit={handleSubmit}>
            <div className="dialog-header">
              <h2 id="change-password-title" className="dialog-title">
                <i className="pi pi-shield" aria-hidden="true" />
                Cambiar contraseña
              </h2>
              <button
                type="button"
                className="button icon-button"
                aria-label="Cerrar"
                onClick={onClose}
                disabled={submitting || !!successMessage}
              >
                <i className="pi pi-times" aria-hidden="true" />
              </button>
            </div>

            {errorMessage && (
              <div className="alert-banner danger" role="alert">
                <i className="pi pi-exclamation-triangle" aria-hidden="true" />
                <span className="alert-body">{errorMessage}</span>
              </div>
            )}

            {successMessage && (
              <div className="alert-banner success" role="status">
                <i className="pi pi-check-circle" aria-hidden="true" />
                <span className="alert-body">{successMessage}</span>
              </div>
            )}

            <p style={{ fontSize: '.875rem', marginBottom: '1rem' }}>
              Ingresa tu contraseña actual y define una nueva clave para proteger tu cuenta.
            </p>

            <div className="form-grid">
              <label className="crud-field">
                Contraseña actual
                <input
                  type={showPasswords ? 'text' : 'password'}
                  required
                  autoFocus
                  placeholder="Ingrese su contraseña actual"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  disabled={submitting || !!successMessage}
                />
              </label>

              <label className="crud-field">
                Nueva contraseña
                <input
                  type={showPasswords ? 'text' : 'password'}
                  required
                  minLength={8}
                  placeholder="Mínimo 8 caracteres"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={submitting || !!successMessage}
                />
              </label>

              <label className="crud-field">
                Confirmar nueva contraseña
                <input
                  type={showPasswords ? 'text' : 'password'}
                  required
                  minLength={8}
                  placeholder="Repita la nueva contraseña"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={submitting || !!successMessage}
                />
              </label>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  id="showPasswordCheck"
                  checked={showPasswords}
                  onChange={(e) => setShowPasswords(e.target.checked)}
                />
                Mostrar contraseñas en texto visible
              </label>
            </div>

            <div className="actions">
              <button
                type="button"
                className="button session-button"
                onClick={onClose}
                disabled={submitting || !!successMessage}
              >
                <i className="pi pi-times" aria-hidden="true" />
                Cancelar
              </button>
              <button
                type="submit"
                className="button primary session-button"
                disabled={submitting || !!successMessage}
              >
                <i className="pi pi-check" aria-hidden="true" />
                {submitting ? 'Actualizando…' : 'Actualizar contraseña'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
};
