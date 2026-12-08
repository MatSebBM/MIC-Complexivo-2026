import React, { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { RoleType } from '../types/auth';
import { UserForm } from '../components/UserForm';
import { TableFilters, TablePagination, useTableControls } from '../components/TableControls';

interface ConjuntoUserRole {
  id: string;
  asignacionId: string;
  username: string;
  email: string;
  nombres: string;
  apellidos: string;
  cedula: string;
  telefono?: string;
  fechaNacimiento: string;
  estado: boolean;
  rol: RoleType;
  asignacionEstado: boolean;
  fechaAsignacion: string;
  asignadoPor?: string;
  fechaBaja?: string;
  motivoBaja?: string;
}

export const UsersManagementView: React.FC = () => {
  const { user } = useAuth();
  const [users, setUsers] = useState<ConjuntoUserRole[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [roleFilter, setRoleFilter] = useState<string>('TODOS');
  const [feedbackMessage, setFeedbackMessage] = useState<{
    type: 'success' | 'danger';
    text: string;
  } | null>(null);

  const [assignModalOpen, setAssignModalOpen] = useState<boolean>(false);
  const [revokeModalOpen, setRevokeModalOpen] = useState<boolean>(false);
  const [deactivateModalOpen, setDeactivateModalOpen] = useState<boolean>(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<ConjuntoUserRole | undefined>();
  const esAdmin = user?.roles.includes('ADMIN') ?? false;

  const [selectedUser, setSelectedUser] = useState<ConjuntoUserRole | null>(null);
  const [assignRoleName, setAssignRoleName] = useState<RoleType>('RESIDENTE');
  const [actionMotivo, setActionMotivo] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const activeConjuntoId = user?.activeConjunto?.id;

  const fetchUsers = useCallback(async () => {
    try {
      if (!activeConjuntoId) throw new Error('No hay conjunto activo');
      setLoading(true);
      const { data } = await apiClient.get<ConjuntoUserRole[]>(`/users/conjunto/${activeConjuntoId}`);
      setUsers(data);
    } catch {
      setFeedbackMessage({
        type: 'danger',
        text: 'Error al cargar el listado de usuarios del conjunto activo.',
      });
    } finally {
      setLoading(false);
    }
  }, [activeConjuntoId]);

  useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  const roleFiltered = users.filter((u) => roleFilter === 'TODOS' || u.rol === roleFilter);

  const table = useTableControls(
    roleFiltered,
    useCallback(
      (u: ConjuntoUserRole) => `${u.username} ${u.email} ${u.nombres} ${u.apellidos} ${u.cedula || ''} ${u.rol}`,
      [],
    ),
    10,
  );

  const handleAssignRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    try {
      setSubmitting(true);
      await apiClient.post(`/users/${selectedUser.id}/roles/assign`, {
        roleName: assignRoleName,
        conjuntoId: activeConjuntoId,
      });
      setFeedbackMessage({
        type: 'success',
        text: `Rol ${assignRoleName} asignado correctamente a ${selectedUser.username}.`,
      });
      setAssignModalOpen(false);
      void fetchUsers();
    } catch {
      setFeedbackMessage({
        type: 'danger',
        text: 'Error al asignar el perfil. Verifique los permisos administrativos.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevokeRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    if (!actionMotivo.trim()) {
      alert('El motivo de baja es obligatorio.');
      return;
    }
    try {
      setSubmitting(true);
      await apiClient.post(`/users/${selectedUser.id}/roles/revoke`, {
        roleName: selectedUser.rol,
        conjuntoId: activeConjuntoId,
        motivo: actionMotivo.trim(),
      });
      setFeedbackMessage({
        type: 'success',
        text: `Rol ${selectedUser.rol} revocado con registro histórico.`,
      });
      setRevokeModalOpen(false);
      setActionMotivo('');
      void fetchUsers();
    } catch {
      setFeedbackMessage({
        type: 'danger',
        text: 'Error al revocar el rol. Verifique los datos ingresados.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeactivateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    if (!actionMotivo.trim()) {
      alert('El motivo de desactivación es obligatorio.');
      return;
    }
    try {
      setSubmitting(true);
      await apiClient.post(`/users/${selectedUser.id}/deactivate`, {
        motivo: actionMotivo.trim(),
      });
      setFeedbackMessage({
        type: 'success',
        text: `Pertenencia de ${selectedUser.username} desactivada con trazabilidad histórica.`,
      });
      setDeactivateModalOpen(false);
      setActionMotivo('');
      void fetchUsers();
    } catch {
      setFeedbackMessage({
        type: 'danger',
        text: 'Error al desactivar la cuenta del usuario.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const getRoleBadge = (role: RoleType) => {
    switch (role) {
      case 'ADMIN':
        return <span className="status-badge primary">Administrador</span>;
      case 'PRESIDENTE':
        return <span className="status-badge danger">Presidente</span>;
      case 'SECRETARIO':
        return <span className="status-badge warning">Secretario</span>;
      case 'TESORERO':
        return <span className="status-badge info">Tesorero</span>;
      case 'RESIDENTE':
        return <span className="status-badge success">Residente</span>;
      default:
        return <span className="status-badge">{role}</span>;
    }
  };

  const activeCount = users.filter((u) => u.asignacionEstado).length;
  const inactiveCount = users.length - activeCount;

  return (
    <div className="page-stack">
      <header className="protected-card page-header">
        <div className="page-header-title">
          <span className="page-header-icon" aria-hidden="true">
            <i className="pi pi-users" />
          </span>
          <div>
            <h1>Usuarios y roles</h1>
            <p>Conjunto: {user?.activeConjunto?.nombre || 'General'}</p>
          </div>
        </div>
        <div className="toolbar-actions">
          {esAdmin && (
            <button
              type="button"
              className="button primary session-button"
              onClick={() => {
                setEditingUser(undefined);
                setFormOpen(true);
              }}
            >
              <i className="pi pi-plus" aria-hidden="true" />
              Crear usuario
            </button>
          )}
          <button
            onClick={() => void fetchUsers()}
            disabled={loading}
            className="button session-button"
            type="button"
          >
            <i className="pi pi-refresh" aria-hidden="true" />
            Actualizar
          </button>
        </div>
      </header>

      <dl className="dashboard-stats">
        <div className="protected-card dashboard-stat">
          <span className="dashboard-stat-icon" aria-hidden="true">
            <i className="pi pi-users" />
          </span>
          <dt>Asignaciones totales</dt>
          <dd>{users.length}</dd>
        </div>
        <div className="protected-card dashboard-stat">
          <span className="dashboard-stat-icon success" aria-hidden="true">
            <i className="pi pi-user-plus" />
          </span>
          <dt>Asignaciones activas</dt>
          <dd>{activeCount}</dd>
        </div>
        <div className="protected-card dashboard-stat">
          <span className="dashboard-stat-icon danger" aria-hidden="true">
            <i className="pi pi-user-minus" />
          </span>
          <dt>Asignaciones inactivas</dt>
          <dd>{inactiveCount}</dd>
        </div>
      </dl>

      {feedbackMessage && (
        <div className={`alert-banner ${feedbackMessage.type}`} role="alert">
          <i
            className={`pi ${feedbackMessage.type === 'success' ? 'pi-check-circle' : 'pi-exclamation-triangle'}`}
            aria-hidden="true"
          />
          <span className="alert-body">{feedbackMessage.text}</span>
          <button
            type="button"
            className="alert-dismiss"
            onClick={() => setFeedbackMessage(null)}
            aria-label="Cerrar"
          >
            <i className="pi pi-times" aria-hidden="true" />
          </button>
        </div>
      )}

      <section className="protected-card">
        <div className="roles-table-toolbar">
          <TableFilters
            table={table}
            label="Buscar"
            placeholder="Nombre, correo, usuario o cédula…"
          >
            <label className="crud-field" style={{ minWidth: '12rem' }}>
              Filtrar rol
              <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
                <option value="TODOS">Todos los roles</option>
                <option value="ADMIN">Administrador</option>
                <option value="PRESIDENTE">Presidente</option>
                <option value="SECRETARIO">Secretario</option>
                <option value="TESORERO">Tesorero</option>
                <option value="RESIDENTE">Residente</option>
              </select>
            </label>
          </TableFilters>
          <span style={{ color: 'var(--muted)', fontSize: '.85rem' }}>
            Total: <strong>{table.total}</strong> asignaciones
          </span>
        </div>

        <div className="crud-table-scroll">
          <table className="admin-records" aria-label="Usuarios y roles del conjunto">
            <thead>
              <tr>
                <th scope="col">Usuario y nombre</th>
                <th scope="col">Contacto</th>
                <th scope="col">Cédula</th>
                <th scope="col">Rol asignado</th>
                <th scope="col">Estado</th>
                <th scope="col">Asignación</th>
                <th scope="col" className="table-actions">
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7}>
                    <div className="loading-state" style={{ padding: '1.5rem' }}>
                      <div className="isoj-spinner sm" role="status" />
                      <span>Cargando usuarios y asignaciones del conjunto…</span>
                    </div>
                  </td>
                </tr>
              ) : table.rows.length === 0 ? (
                <tr>
                  <td colSpan={7}>No se encontraron usuarios asignados que coincidan con la búsqueda.</td>
                </tr>
              ) : (
                table.rows.map((u) => (
                  <tr key={u.asignacionId}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '.6rem' }}>
                        <span className="account-avatar account-initials" aria-hidden="true">
                          {u.username.substring(0, 2).toUpperCase()}
                        </span>
                        <div>
                          <strong style={{ display: 'block' }}>{u.username}</strong>
                          <small style={{ color: 'var(--muted)' }}>
                            {u.nombres} {u.apellidos}
                          </small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div>{u.email}</div>
                      {u.telefono && (
                        <small style={{ color: 'var(--muted)' }}>
                          <i className="pi pi-phone" style={{ fontSize: '.7rem', marginInlineEnd: '.25rem' }} aria-hidden="true" />
                          {u.telefono}
                        </small>
                      )}
                    </td>
                    <td>
                      <code>{u.cedula || 'N/A'}</code>
                    </td>
                    <td>{getRoleBadge(u.rol)}</td>
                    <td>
                      <span className={`status-badge ${u.asignacionEstado ? 'success' : 'danger'}`}>
                        <i className={`pi ${u.asignacionEstado ? 'pi-check-circle' : 'pi-times-circle'}`} aria-hidden="true" />
                        {u.asignacionEstado ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td>
                      <div style={{ fontSize: '.82rem', color: 'var(--muted)' }}>
                        {u.fechaAsignacion ? new Date(u.fechaAsignacion).toLocaleDateString() : 'N/A'}
                      </div>
                      {u.asignadoPor && (
                        <small style={{ color: 'var(--muted)', fontSize: '.74rem' }}>Por: {u.asignadoPor}</small>
                      )}
                    </td>
                    <td className="table-actions">
                      {esAdmin && (
                        <div className="role-actions">
                          {u.asignacionEstado && (
                            <button
                              type="button"
                              className="button icon-button"
                              title="Editar usuario"
                              aria-label={`Editar usuario ${u.username}`}
                              onClick={() => {
                                setEditingUser(u);
                                setFormOpen(true);
                              }}
                            >
                              <i className="pi pi-pencil" aria-hidden="true" />
                            </button>
                          )}
                          <button
                            type="button"
                            className="button icon-button"
                            title="Asignar otro rol"
                            aria-label={`Asignar rol a ${u.username}`}
                            onClick={() => {
                              setSelectedUser(u);
                              setAssignRoleName('RESIDENTE');
                              setAssignModalOpen(true);
                            }}
                          >
                            <i className="pi pi-user-plus" aria-hidden="true" />
                          </button>
                          {u.asignacionEstado && (
                            <button
                              type="button"
                              className="button icon-button warning-icon"
                              title="Revocar este rol"
                              aria-label={`Revocar rol a ${u.username}`}
                              onClick={() => {
                                setSelectedUser(u);
                                setActionMotivo('');
                                setRevokeModalOpen(true);
                              }}
                            >
                              <i className="pi pi-user-minus" aria-hidden="true" />
                            </button>
                          )}
                          {u.asignacionEstado && (
                            <button
                              type="button"
                              className="button icon-button danger-icon"
                              title="Desactivar pertenencia en este conjunto"
                              aria-label={`Desactivar ${u.username}`}
                              onClick={() => {
                                setSelectedUser(u);
                                setActionMotivo('');
                                setDeactivateModalOpen(true);
                              }}
                            >
                              <i className="pi pi-ban" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <TablePagination table={table} />
      </section>

      {formOpen && (
        <UserForm
          usuario={editingUser}
          onClose={() => setFormOpen(false)}
          onSaved={() => {
            setFormOpen(false);
            setFeedbackMessage({ type: 'success', text: 'Usuario guardado.' });
            void fetchUsers();
          }}
        />
      )}

      {assignModalOpen && selectedUser && (
        <>
          <div className="backdrop" onClick={() => !submitting && setAssignModalOpen(false)} />
          <div className="dialog-positioner" role="dialog" aria-modal="true" aria-label="Asignar perfil">
            <div className="dialog">
              <form onSubmit={handleAssignRole}>
                <div className="dialog-header">
                  <h2 className="dialog-title">
                    <i className="pi pi-user-plus" aria-hidden="true" />
                    Asignar perfil en conjunto activo
                  </h2>
                  <button
                    type="button"
                    className="button icon-button"
                    aria-label="Cerrar"
                    onClick={() => setAssignModalOpen(false)}
                  >
                    <i className="pi pi-times" aria-hidden="true" />
                  </button>
                </div>
                <p>
                  Asignar un rol a <strong>{selectedUser.username}</strong> ({selectedUser.email}) en el conjunto activo.
                </p>
                <label className="crud-field">
                  Seleccionar rol
                  <select
                    value={assignRoleName}
                    onChange={(e) => setAssignRoleName(e.target.value as RoleType)}
                  >
                    <option value="ADMIN">Administrador</option>
                    <option value="PRESIDENTE">Presidente</option>
                    <option value="SECRETARIO">Secretario</option>
                    <option value="TESORERO">Tesorero</option>
                    <option value="RESIDENTE">Residente / Copropietario</option>
                  </select>
                </label>
                <div className="actions">
                  <button
                    type="button"
                    className="button session-button"
                    onClick={() => setAssignModalOpen(false)}
                  >
                    <i className="pi pi-times" aria-hidden="true" />
                    Cancelar
                  </button>
                  <button type="submit" className="button primary session-button" disabled={submitting}>
                    <i className="pi pi-save" aria-hidden="true" />
                    {submitting ? 'Guardando…' : 'Guardar asignación'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </>
      )}

      {revokeModalOpen && selectedUser && (
        <>
          <div className="backdrop" onClick={() => !submitting && setRevokeModalOpen(false)} />
          <div className="dialog-positioner" role="dialog" aria-modal="true" aria-label="Revocar rol">
            <div className="dialog">
              <form onSubmit={handleRevokeRole}>
                <div className="dialog-header">
                  <h2 className="dialog-title warning">
                    <i className="pi pi-user-minus" aria-hidden="true" />
                    Revocar rol — Registro histórico
                  </h2>
                  <button
                    type="button"
                    className="button icon-button"
                    aria-label="Cerrar"
                    onClick={() => setRevokeModalOpen(false)}
                  >
                    <i className="pi pi-times" aria-hidden="true" />
                  </button>
                </div>
                <p>
                  ¿Está seguro de revocar el rol <strong>{selectedUser.rol}</strong> al usuario{' '}
                  <strong>{selectedUser.username}</strong>? Las sesiones asociadas serán invalidadas inmediatamente.
                </p>
                <label className="crud-field">
                  Motivo de la revocación (obligatorio)
                  <textarea
                    rows={3}
                    required
                    placeholder="Describa obligatoriamente el motivo formal o resolución de baja…"
                    value={actionMotivo}
                    onChange={(e) => setActionMotivo(e.target.value)}
                  />
                  <small>
                    Este registro quedará auditado con fecha, motivo y el usuario responsable en la base de datos.
                  </small>
                </label>
                <div className="actions">
                  <button
                    type="button"
                    className="button session-button"
                    onClick={() => setRevokeModalOpen(false)}
                  >
                    <i className="pi pi-times" aria-hidden="true" />
                    Cancelar
                  </button>
                  <button type="submit" className="button warning session-button" disabled={submitting}>
                    <i className="pi pi-check" aria-hidden="true" />
                    {submitting ? 'Procesando…' : 'Confirmar revocación'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </>
      )}

      {deactivateModalOpen && selectedUser && (
        <>
          <div className="backdrop" onClick={() => !submitting && setDeactivateModalOpen(false)} />
          <div className="dialog-positioner" role="dialog" aria-modal="true" aria-label="Desactivar pertenencia">
            <div className="dialog">
              <form onSubmit={handleDeactivateUser}>
                <div className="dialog-header">
                  <h2 className="dialog-title danger">
                    <i className="pi pi-ban" aria-hidden="true" />
                    Desactivar pertenencia en el conjunto
                  </h2>
                  <button
                    type="button"
                    className="button icon-button"
                    aria-label="Cerrar"
                    onClick={() => setDeactivateModalOpen(false)}
                  >
                    <i className="pi pi-times" aria-hidden="true" />
                  </button>
                </div>
                <div className="alert-banner danger">
                  <i className="pi pi-exclamation-triangle" aria-hidden="true" />
                  <span className="alert-body">
                    Se revocarán los roles de <strong>{selectedUser.username}</strong> en este conjunto y se cerrarán sus sesiones activas.
                  </span>
                </div>
                <label className="crud-field">
                  Motivo de desactivación (obligatorio)
                  <textarea
                    rows={3}
                    required
                    placeholder="Ingrese el motivo de baja o anulación de la cuenta…"
                    value={actionMotivo}
                    onChange={(e) => setActionMotivo(e.target.value)}
                  />
                </label>
                <div className="actions">
                  <button
                    type="button"
                    className="button session-button"
                    onClick={() => setDeactivateModalOpen(false)}
                  >
                    <i className="pi pi-times" aria-hidden="true" />
                    Cancelar
                  </button>
                  <button type="submit" className="button danger-solid session-button" disabled={submitting}>
                    <i className="pi pi-ban" aria-hidden="true" />
                    {submitting ? 'Desactivando…' : 'Desactivar pertenencia'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
