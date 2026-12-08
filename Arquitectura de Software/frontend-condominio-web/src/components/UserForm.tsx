import React, { useState } from 'react';
import { apiClient } from '../api/client';
import type { RoleType } from '../types/auth';

export interface UsuarioEditable {
  id: string;
  nombres: string;
  apellidos: string;
  fechaNacimiento: string;
  username: string;
  email: string;
  telefono?: string;
}

interface Props {
  usuario?: UsuarioEditable;
  onClose: () => void;
  onSaved: () => void;
}

type Campos = {
  cedula: string;
  nombres: string;
  apellidos: string;
  fechaNacimiento: string;
  username: string;
  email: string;
  telefono: string;
  password: string;
  roleName: RoleType;
};

const vacio: Campos = {
  cedula: '',
  nombres: '',
  apellidos: '',
  fechaNacimiento: '',
  username: '',
  email: '',
  telefono: '',
  password: '',
  roleName: 'RESIDENTE',
};

export function UserForm({ usuario, onClose, onSaved }: Props) {
  const [campos, setCampos] = useState<Campos>(
    usuario
      ? {
          ...vacio,
          ...usuario,
          telefono: usuario.telefono ?? '',
          fechaNacimiento: usuario.fechaNacimiento?.slice(0, 10) ?? '',
        }
      : vacio,
  );
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  const cambiar = (key: keyof Campos, value: string) => setCampos((prev) => ({ ...prev, [key]: value }));

  const guardar = async (event: React.FormEvent) => {
    event.preventDefault();
    setGuardando(true);
    setError('');
    try {
      if (usuario) {
        const { nombres, apellidos, fechaNacimiento, username, email, telefono } = campos;
        await apiClient.patch(`/users/${usuario.id}`, {
          nombres,
          apellidos,
          fechaNacimiento,
          username,
          email,
          telefono,
        });
      } else {
        await apiClient.post('/users', campos);
      }
      onSaved();
    } catch {
      setError('No fue posible guardar el usuario. Verifique los datos y que no estén registrados.');
    } finally {
      setGuardando(false);
    }
  };

  const field = (
    key: keyof Campos,
    label: string,
    type = 'text',
    extras: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <label className="crud-field">
      {label}
      <input
        type={type}
        value={campos[key]}
        onChange={(e) => cambiar(key, e.target.value)}
        required
        {...extras}
      />
    </label>
  );

  return (
    <>
      <div className="backdrop" onClick={() => !guardando && onClose()} />
      <div
        className="dialog-positioner"
        role="dialog"
        aria-modal="true"
        aria-label={usuario ? 'Editar usuario' : 'Crear usuario'}
      >
        <form className="dialog wide" onSubmit={guardar}>
          <div className="dialog-header">
            <h2 className="dialog-title">
              <i className={`pi ${usuario ? 'pi-user-edit' : 'pi-user-plus'}`} aria-hidden="true" />
              {usuario ? 'Editar usuario' : 'Crear usuario'}
            </h2>
            <button
              type="button"
              className="button icon-button"
              aria-label="Cerrar"
              onClick={onClose}
              disabled={guardando}
            >
              <i className="pi pi-times" aria-hidden="true" />
            </button>
          </div>

          {error && (
            <div className="alert-banner danger" role="alert">
              <i className="pi pi-exclamation-triangle" aria-hidden="true" />
              <span className="alert-body">{error}</span>
            </div>
          )}

          <div className="form-grid-2">
            {!usuario && field('cedula', 'Cédula', 'text', { pattern: '[0-9]{10}', maxLength: 10 })}
            {field('nombres', 'Nombres', 'text', { minLength: 2, maxLength: 100 })}
            {field('apellidos', 'Apellidos', 'text', { minLength: 2, maxLength: 100 })}
            {field('fechaNacimiento', 'Fecha de nacimiento', 'date')}
            {field('username', 'Usuario', 'text', { minLength: 4, maxLength: 50, pattern: '[a-z0-9._-]+' })}
            {field('email', 'Correo', 'email', { maxLength: 150 })}
            {field('telefono', 'Teléfono', 'tel', { pattern: '[0-9]{10}', maxLength: 10 })}
            {!usuario && (
              <>
                {field('password', 'Contraseña inicial', 'password', {
                  minLength: 12,
                  maxLength: 128,
                  autoComplete: 'new-password',
                })}
                <label className="crud-field">
                  Rol inicial
                  <select value={campos.roleName} onChange={(e) => cambiar('roleName', e.target.value)}>
                    <option value="RESIDENTE">Residente</option>
                    <option value="ADMIN">Administrador</option>
                    <option value="PRESIDENTE">Presidente</option>
                    <option value="SECRETARIO">Secretario</option>
                    <option value="TESORERO">Tesorero</option>
                  </select>
                </label>
              </>
            )}
          </div>

          <div className="actions">
            <button type="button" className="button session-button" onClick={onClose} disabled={guardando}>
              <i className="pi pi-times" aria-hidden="true" />
              Cancelar
            </button>
            <button type="submit" className="button primary session-button" disabled={guardando}>
              <i className="pi pi-save" aria-hidden="true" />
              {guardando ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </>
  );
}
