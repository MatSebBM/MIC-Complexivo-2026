import React, { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { RoleType } from '../types/auth';
import { UserForm } from '../components/UserForm';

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
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<string>('TODOS');
  const [feedbackMessage, setFeedbackMessage] = useState<{
    type: 'success' | 'danger';
    text: string;
  } | null>(null);

  // Modales
  const [assignModalOpen, setAssignModalOpen] = useState<boolean>(false);
  const [revokeModalOpen, setRevokeModalOpen] = useState<boolean>(false);
  const [deactivateModalOpen, setDeactivateModalOpen] = useState<boolean>(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<ConjuntoUserRole | undefined>();
  const esAdmin = user?.roles.includes('ADMIN') ?? false;

  // Estados de formulario
  const [selectedUser, setSelectedUser] = useState<ConjuntoUserRole | null>(null);
  const [assignRoleName, setAssignRoleName] = useState<RoleType>('RESIDENTE');
  const [actionMotivo, setActionMotivo] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const activeConjuntoId = user?.activeConjunto?.id;

  const fetchUsers = async () => {
    try {
      if (!activeConjuntoId) throw new Error('No hay conjunto activo');
      setLoading(true);
      const { data } = await apiClient.get<ConjuntoUserRole[]>(
        `/users/conjunto/${activeConjuntoId}`
      );
      setUsers(data);
    } catch {
      setFeedbackMessage({
        type: 'danger',
        text: 'Error al cargar el listado de usuarios del conjunto activo desde Kong Gateway.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [activeConjuntoId]);

  // Filtrado
  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      u.username.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      `${u.nombres} ${u.apellidos}`.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (u.cedula && u.cedula.includes(searchTerm));

    const matchesRole =
      roleFilter === 'TODOS' || u.rol === roleFilter;

    return matchesSearch && matchesRole;
  });

  // 1. Asignar rol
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
      fetchUsers();
    } catch {
      setFeedbackMessage({
        type: 'danger',
        text: 'Error al asignar el perfil. Verifique los permisos administrativos.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  // 2. Revocar rol (RN-17)
  const handleRevokeRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    if (!actionMotivo.trim()) {
      alert('De acuerdo a la regla RN-17, el motivo de baja es obligatorio.');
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
        text: `Rol ${selectedUser.rol} revocado con registro histórico (RN-17).`,
      });
      setRevokeModalOpen(false);
      setActionMotivo('');
      fetchUsers();
    } catch {
      setFeedbackMessage({
        type: 'danger',
        text: 'Error al revocar el rol. Verifique los datos ingresados.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  // 3. Desactivar cuenta de usuario (RN-17)
  const handleDeactivateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    if (!actionMotivo.trim()) {
      alert('De acuerdo a la regla RN-17, el motivo de anulación/desactivación es obligatorio.');
      return;
    }
    try {
      setSubmitting(true);
      await apiClient.post(`/users/${selectedUser.id}/deactivate`, {
        motivo: actionMotivo.trim(),
      });
      setFeedbackMessage({
        type: 'success',
        text: `Pertenencia de ${selectedUser.username} desactivada con trazabilidad histórica (RN-17).`,
      });
      setDeactivateModalOpen(false);
      setActionMotivo('');
      fetchUsers();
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
        return <span className="badge bg-primary">Administrador</span>;
      case 'PRESIDENTE':
        return <span className="badge bg-danger">Presidente</span>;
      case 'SECRETARIO':
        return <span className="badge bg-warning text-dark">Secretario</span>;
      case 'TESORERO':
        return <span className="badge bg-info text-dark">Tesorero</span>;
      case 'RESIDENTE':
        return <span className="badge bg-success">Residente</span>;
      default:
        return <span className="badge bg-secondary">{role}</span>;
    }
  };

  return (
    <div className="container-fluid p-0">
      {/* Encabezado y Contexto */}
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center pb-3 mb-4 border-bottom gap-3">
        <div>
          <h1 className="h3 fw-bold text-dark mb-1 d-flex align-items-center gap-2">
            <i className="bi bi-people-fill text-primary"></i>
            Administración de Usuarios & Roles por Conjunto
          </h1>
          <p className="text-secondary small mb-0">
            Control de identidades, perfiles asignados y trazabilidad histórica de revocaciones y bajas (RF-82 / RN-17).
          </p>
        </div>
        <div className="d-flex align-items-center gap-2">
          <span className="badge bg-light text-primary border border-primary-subtle px-3 py-2">
            <i className="bi bi-building me-1"></i>
            Conjunto: {user?.activeConjunto?.nombre || 'General'}
          </span>
          {esAdmin && <button type="button" className="btn btn-primary btn-sm" onClick={() => { setEditingUser(undefined); setFormOpen(true); }}>Crear usuario</button>}
          <button
            onClick={fetchUsers}
            disabled={loading}
            className="btn btn-outline-secondary btn-sm d-flex align-items-center gap-1.5"
            type="button"
          >
            <i className={`bi bi-arrow-clockwise ${loading ? 'spinner-border spinner-border-sm' : ''}`}></i>
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      {/* Alerta de Notificación */}
      {feedbackMessage && (
        <div
          className={`alert alert-${feedbackMessage.type} alert-dismissible fade show d-flex align-items-center gap-2 shadow-sm`}
          role="alert"
        >
          <i
            className={`bi ${
              feedbackMessage.type === 'success'
                ? 'bi-check-circle-fill'
                : 'bi-exclamation-triangle-fill'
            } fs-5`}
          ></i>
          <div className="small flex-grow-1">{feedbackMessage.text}</div>
          <button
            type="button"
            className="btn-close"
            onClick={() => setFeedbackMessage(null)}
            aria-label="Cerrar"
          ></button>
        </div>
      )}

      {/* Barra de Filtros y Búsqueda */}
      <div className="card shadow-sm border-0 mb-4 bg-white">
        <div className="card-body p-3">
          <div className="row g-3 align-items-center">
            <div className="col-12 col-md-6">
              <div className="input-group input-group-sm">
                <span className="input-group-text bg-light text-muted border-end-0">
                  <i className="bi bi-search"></i>
                </span>
                <input
                  type="text"
                  className="form-control border-start-0"
                  placeholder="Buscar por nombre, email, usuario o cédula..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>
            <div className="col-12 col-md-4">
              <div className="d-flex align-items-center gap-2">
                <label className="small text-secondary mb-0 text-nowrap">Filtrar Rol:</label>
                <select
                  className="form-select form-select-sm"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                >
                  <option value="TODOS">Todos los roles</option>
                  <option value="ADMIN">Administrador</option>
                  <option value="PRESIDENTE">Presidente</option>
                  <option value="SECRETARIO">Secretario</option>
                  <option value="TESORERO">Tesorero</option>
                  <option value="RESIDENTE">Residente</option>
                </select>
              </div>
            </div>
            <div className="col-12 col-md-2 text-md-end text-muted small">
              Total: <strong>{filteredUsers.length}</strong> asignaciones
            </div>
          </div>
        </div>
      </div>

      {/* Tabla de Usuarios y Roles */}
      <div className="card shadow-sm border-0">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light text-secondary small text-uppercase fw-semibold">
              <tr>
                <th scope="col" className="ps-3">Usuario & Nombre</th>
                <th scope="col">Contacto</th>
                <th scope="col">Cédula / Doc</th>
                <th scope="col">Rol Asignado</th>
                <th scope="col">Estado</th>
                <th scope="col">Asignación</th>
                <th scope="col" className="text-end pe-3">Acciones</th>
              </tr>
            </thead>
            <tbody className="small">
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-5 text-muted">
                    <div className="spinner-border text-primary spinner-border-sm me-2" role="status"></div>
                    Cargando usuarios y asignaciones del conjunto...
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-5 text-muted">
                    <i className="bi bi-inbox fs-2 d-block mb-2 text-secondary opacity-50"></i>
                    No se encontraron usuarios asignados que coincidan con la búsqueda.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => (
                  <tr key={u.asignacionId}>
                    <td className="ps-3">
                      <div className="d-flex align-items-center gap-2">
                        <div
                          className="bg-primary bg-opacity-10 text-primary rounded-circle d-flex align-items-center justify-content-center fw-bold"
                          style={{ width: '34px', height: '34px' }}
                        >
                          {u.username.substring(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <span className="fw-semibold text-dark d-block">{u.username}</span>
                          <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                            {u.nombres} {u.apellidos}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="d-block">{u.email}</span>
                      {u.telefono && (
                        <small className="text-muted">
                          <i className="bi bi-telephone me-1"></i>
                          {u.telefono}
                        </small>
                      )}
                    </td>
                    <td>
                      <code>{u.cedula || 'N/A'}</code>
                    </td>
                    <td>{getRoleBadge(u.rol)}</td>
                    <td>
                      {u.asignacionEstado ? (
                        <span className="badge bg-success-subtle text-success border border-success-subtle">
                          <i className="bi bi-check-circle me-1"></i>
                          Activo
                        </span>
                      ) : (
                        <span className="badge bg-danger-subtle text-danger border border-danger-subtle">
                          <i className="bi bi-x-circle me-1"></i>
                          Inactivo
                        </span>
                      )}
                    </td>
                    <td>
                      <span className="d-block text-muted" style={{ fontSize: '0.75rem' }}>
                        {u.fechaAsignacion ? new Date(u.fechaAsignacion).toLocaleDateString() : 'N/A'}
                      </span>
                      {u.asignadoPor && (
                        <span className="text-muted" style={{ fontSize: '0.70rem' }}>
                          Por: {u.asignadoPor}
                        </span>
                      )}
                    </td>
                    <td className="text-end pe-3">
                      {esAdmin && <div className="btn-group btn-group-sm">
                        {u.asignacionEstado && <button type="button" className="btn btn-outline-secondary" title="Editar usuario" onClick={() => { setEditingUser(u); setFormOpen(true); }}><i className="bi bi-pencil"></i></button>}
                        <button
                          type="button"
                          className="btn btn-outline-primary"
                          title="Asignar otro rol"
                          onClick={() => {
                            setSelectedUser(u);
                            setAssignRoleName('RESIDENTE');
                            setAssignModalOpen(true);
                          }}
                        >
                          <i className="bi bi-person-plus"></i>
                        </button>
                        {u.asignacionEstado && <button
                          type="button"
                          className="btn btn-outline-warning"
                          title="Revocar este rol (RN-17)"
                          onClick={() => {
                            setSelectedUser(u);
                            setActionMotivo('');
                            setRevokeModalOpen(true);
                          }}
                        >
                          <i className="bi bi-person-dash"></i>
                        </button>}
                        {u.asignacionEstado && (
                          <button
                            type="button"
                            className="btn btn-outline-danger"
                            title="Desactivar pertenencia en este conjunto"
                            onClick={() => {
                              setSelectedUser(u);
                              setActionMotivo('');
                              setDeactivateModalOpen(true);
                            }}
                          >
                            <i className="bi bi-slash-circle"></i>
                          </button>
                        )}
                      </div>}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {formOpen && <UserForm usuario={editingUser} onClose={() => setFormOpen(false)} onSaved={() => { setFormOpen(false); setFeedbackMessage({ type: 'success', text: 'Usuario guardado.' }); void fetchUsers(); }} />}
      {/* Modal 1: Asignar Rol */}
      {assignModalOpen && selectedUser && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow border-0">
              <form onSubmit={handleAssignRole}>
                <div className="modal-header bg-light">
                  <h5 className="modal-title h6 fw-bold">
                    <i className="bi bi-person-plus-fill text-primary me-2"></i>
                    Asignar Perfil en Conjunto Activo
                  </h5>
                  <button
                    type="button"
                    className="btn-close"
                    onClick={() => setAssignModalOpen(false)}
                  ></button>
                </div>
                <div className="modal-body">
                  <p className="small text-secondary mb-3">
                    Asignar un rol a <strong>{selectedUser.username}</strong> ({selectedUser.email}) en el conjunto activo.
                  </p>
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Seleccionar Rol (RF-82):</label>
                    <select
                      className="form-select form-select-sm"
                      value={assignRoleName}
                      onChange={(e) => setAssignRoleName(e.target.value as RoleType)}
                    >
                      <option value="ADMIN">Administrador</option>
                      <option value="PRESIDENTE">Presidente</option>
                      <option value="SECRETARIO">Secretario</option>
                      <option value="TESORERO">Tesorero</option>
                      <option value="RESIDENTE">Residente / Copropietario</option>
                    </select>
                  </div>
                </div>
                <div className="modal-footer bg-light">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setAssignModalOpen(false)}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary btn-sm d-flex align-items-center gap-1.5"
                    disabled={submitting}
                  >
                    {submitting && <div className="spinner-border spinner-border-sm" role="status"></div>}
                    <span>Guardar Asignación</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Revocar Rol (RN-17) */}
      {revokeModalOpen && selectedUser && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow border-0">
              <form onSubmit={handleRevokeRole}>
                <div className="modal-header bg-warning bg-opacity-10 border-warning-subtle">
                  <h5 className="modal-title h6 fw-bold text-dark">
                    <i className="bi bi-person-dash-fill text-warning me-2"></i>
                    Revocar Rol - Registro Histórico (RN-17)
                  </h5>
                  <button
                    type="button"
                    className="btn-close"
                    onClick={() => setRevokeModalOpen(false)}
                  ></button>
                </div>
                <div className="modal-body">
                  <p className="small text-secondary mb-3">
                    ¿Está seguro de revocar el rol <strong>{selectedUser.rol}</strong> al usuario{' '}
                    <strong>{selectedUser.username}</strong>? Las sesiones asociadas serán invalidadas inmediatamente.
                  </p>
                  <div className="mb-3">
                    <label className="form-label small fw-semibold text-danger">
                      * Motivo de la revocación (Exigido por RN-17):
                    </label>
                    <textarea
                      className="form-control form-control-sm"
                      rows={3}
                      required
                      placeholder="Describa obligatoriamente el motivo formal o resolución de baja..."
                      value={actionMotivo}
                      onChange={(e) => setActionMotivo(e.target.value)}
                    ></textarea>
                    <small className="text-muted" style={{ fontSize: '0.72rem' }}>
                      Este registro quedará auditado con fecha, motivo y el usuario responsable en la base de datos.
                    </small>
                  </div>
                </div>
                <div className="modal-footer bg-light">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setRevokeModalOpen(false)}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="btn btn-warning btn-sm d-flex align-items-center gap-1.5"
                    disabled={submitting}
                  >
                    {submitting && <div className="spinner-border spinner-border-sm" role="status"></div>}
                    <span>Confirmar Revocación</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Modal 3: Desactivar Cuenta de Usuario (RN-17) */}
      {deactivateModalOpen && selectedUser && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow border-0">
              <form onSubmit={handleDeactivateUser}>
                <div className="modal-header bg-danger text-white">
                  <h5 className="modal-title h6 fw-bold">
                    <i className="bi bi-slash-circle-fill me-2"></i>
                    Desactivar pertenencia en el conjunto
                  </h5>
                  <button
                    type="button"
                    className="btn-close btn-close-white"
                    onClick={() => setDeactivateModalOpen(false)}
                  ></button>
                </div>
                <div className="modal-body">
                  <div className="alert alert-danger d-flex align-items-center gap-2 small mb-3">
                    <i className="bi bi-exclamation-triangle-fill fs-5"></i>
                    <div>
                      Se revocarán los roles de <strong>{selectedUser.username}</strong> en este conjunto y se cerrarán sus sesiones activas.
                    </div>
                  </div>
                  <div className="mb-3">
                    <label className="form-label small fw-semibold text-danger">
                      * Motivo de Desactivación (Obligatorio por RN-17):
                    </label>
                    <textarea
                      className="form-control form-control-sm"
                      rows={3}
                      required
                      placeholder="Ingrese el motivo de baja o anulación de la cuenta..."
                      value={actionMotivo}
                      onChange={(e) => setActionMotivo(e.target.value)}
                    ></textarea>
                  </div>
                </div>
                <div className="modal-footer bg-light">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setDeactivateModalOpen(false)}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="btn btn-danger btn-sm d-flex align-items-center gap-1.5"
                    disabled={submitting}
                  >
                    {submitting && <div className="spinner-border spinner-border-sm" role="status"></div>}
                    <span>Desactivar pertenencia</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

