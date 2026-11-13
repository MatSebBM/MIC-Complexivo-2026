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
        'Contraseña actualizada exitosamente. Sus sesiones anteriores han sido invalidadas. Redirigiendo al inicio de sesión...'
      );

      setTimeout(() => {
        logout();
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
    <div
      className="modal show d-block"
      tabIndex={-1}
      style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
    >
      <div className="modal-dialog modal-dialog-centered">
        <div className="modal-content shadow border-0">
          <form onSubmit={handleSubmit}>
            {/* Modal Header */}
            <div className="modal-header bg-dark text-white">
              <h5 className="modal-title h6 fw-bold d-flex align-items-center gap-2">
                <i className="bi bi-shield-lock-fill text-warning"></i>
                Cambio Seguro de Contraseña (RF-83)
              </h5>
              <button
                type="button"
                className="btn-close btn-close-white"
                onClick={onClose}
                disabled={submitting || !!successMessage}
              ></button>
            </div>

            {/* Modal Body */}
            <div className="modal-body p-4">
              {errorMessage && (
                <div className="alert alert-danger d-flex align-items-center gap-2 small mb-3">
                  <i className="bi bi-exclamation-triangle-fill fs-5"></i>
                  <div>{errorMessage}</div>
                </div>
              )}

              {successMessage && (
                <div className="alert alert-success d-flex align-items-center gap-2 small mb-3">
                  <i className="bi bi-check-circle-fill fs-5"></i>
                  <div>{successMessage}</div>
                </div>
              )}

              <p className="text-secondary small mb-3">
                Para garantizar la seguridad de su cuenta, ingrese su contraseña actual y defina una nueva clave con hash criptográfico Argon2.
              </p>

              <div className="mb-3">
                <label className="form-label small fw-semibold text-dark">
                  Contraseña Actual:
                </label>
                <div className="input-group input-group-sm">
                  <span className="input-group-text bg-light">
                    <i className="bi bi-key"></i>
                  </span>
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    className="form-control"
                    required
                    placeholder="Ingrese su contraseña actual"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    disabled={submitting || !!successMessage}
                  />
                </div>
              </div>

              <div className="mb-3">
                <label className="form-label small fw-semibold text-dark">
                  Nueva Contraseña:
                </label>
                <div className="input-group input-group-sm">
                  <span className="input-group-text bg-light">
                    <i className="bi bi-lock"></i>
                  </span>
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    className="form-control"
                    required
                    minLength={8}
                    placeholder="Mínimo 8 caracteres"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    disabled={submitting || !!successMessage}
                  />
                </div>
              </div>

              <div className="mb-3">
                <label className="form-label small fw-semibold text-dark">
                  Confirmar Nueva Contraseña:
                </label>
                <div className="input-group input-group-sm">
                  <span className="input-group-text bg-light">
                    <i className="bi bi-lock-fill"></i>
                  </span>
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    className="form-control"
                    required
                    minLength={8}
                    placeholder="Repita la nueva contraseña"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    disabled={submitting || !!successMessage}
                  />
                </div>
              </div>

              <div className="form-check form-switch small mb-3">
                <input
                  className="form-check-input"
                  type="checkbox"
                  id="showPasswordCheck"
                  checked={showPasswords}
                  onChange={(e) => setShowPasswords(e.target.checked)}
                />
                <label className="form-check-label text-muted" htmlFor="showPasswordCheck">
                  Mostrar contraseñas en texto visible
                </label>
              </div>

              <div className="bg-light p-2.5 rounded-2 border small text-muted">
                <i className="bi bi-info-circle text-primary me-1"></i>
                <strong>Nota sobre cuentas federadas:</strong> Las cuentas vinculadas exclusivamente mediante Google OAuth 2.0 que no posean clave local deben solicitar su asignación mediante el administrador.
              </div>
            </div>

            {/* Modal Footer */}
            <div className="modal-footer bg-light p-3">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onClose}
                disabled={submitting || !!successMessage}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-sm d-flex align-items-center gap-1.5"
                disabled={submitting || !!successMessage}
              >
                {submitting && (
                  <div className="spinner-border spinner-border-sm" role="status"></div>
                )}
                <i className="bi bi-shield-check"></i>
                <span>Actualizar Contraseña</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

