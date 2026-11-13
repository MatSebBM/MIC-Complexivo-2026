import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';

interface IncidentComment {
  id: number;
  authorName: string;
  authorRole: string;
  comment: string;
  createdAt: string;
}

interface Incident {
  id: number;
  code: string;
  title: string;
  description: string;
  location: string;
  priority: 'BAJA' | 'MEDIA' | 'ALTA' | 'URGENTE';
  status: 'REPORTADA' | 'ASIGNADA' | 'EN_ATENCION' | 'ATENDIDA' | 'CERRADA';
  reportedByName: string;
  reportedByRole: string;
  assignedToName?: string;
  evidencePhotoUrl?: string;
  resolutionNotes?: string;
  createdAt: string;
  comments: IncidentComment[];
}

export const IncidentsView: React.FC = () => {
  const { user } = useAuth();
  const isAdmin = user?.roles.includes('ADMIN');
  const isOperator = user?.roles.includes('OPERADOR');

  const [incidents, setIncidents] = useState<Incident[]>([]);
  const incidentStatuses = ['TODAS', 'REPORTADA', 'ASIGNADA', 'EN_ATENCION', 'ATENDIDA', 'CERRADA'];
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedStatus = searchParams.get('tab');
  const filterStatus = incidentStatuses.includes(requestedStatus || '') ? requestedStatus as string : 'TODAS';
  const setFilterStatus = (status: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', status);
    setSearchParams(next);
  };
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'danger' } | null>(null);

  // Modales
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [attendModalOpen, setAttendModalOpen] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);

  // Form states
  const [operatorAssignName, setOperatorAssignName] = useState('Juan Pérez (Operador Conserje)');
  const [assignNote, setAssignNote] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [commentText, setCommentText] = useState('');

  const [newIncident, setNewIncident] = useState({
    title: '',
    description: '',
    location: '',
    priority: 'MEDIA',
  });

  const fetchIncidents = async () => {
    setLoading(true);
    try {
      const url = filterStatus === 'TODAS' ? '/incidents' : `/incidents?status=${filterStatus}`;
      const res = await apiClient.get(url);
      setIncidents(res.data);
    } catch {
      setMessage({ text: 'Error al consultar incidencias', type: 'danger' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchIncidents();
  }, [filterStatus]);

  useEffect(() => {
    if (requestedStatus === filterStatus) return;
    const next = new URLSearchParams(searchParams);
    next.set('tab', filterStatus);
    setSearchParams(next, { replace: true });
  }, [filterStatus, requestedStatus, searchParams, setSearchParams]);

  const handleAssign = async () => {
    if (!selectedIncident) return;
    try {
      await apiClient.patch(`/incidents/${selectedIncident.id}/assign`, {
        assignedToUserId: 2,
        assignedToName: operatorAssignName,
        note: assignNote,
      });
      setMessage({ text: `Incidencia ${selectedIncident.code} asignada con éxito a ${operatorAssignName}`, type: 'success' });
      setAssignModalOpen(false);
      fetchIncidents();
    } catch {
      setMessage({ text: 'Error al asignar la incidencia', type: 'danger' });
    }
  };

  const handleAttend = async () => {
    if (!selectedIncident || !resolutionNotes.trim()) return;
    try {
      await apiClient.post(`/incidents/${selectedIncident.id}/attend`, {
        resolutionNotes: resolutionNotes.trim(),
        operatorName: user?.username || 'Operador de Turno',
      });
      setMessage({ text: `Incidencia ${selectedIncident.code} marcada como ATENDIDA en campo`, type: 'success' });
      setAttendModalOpen(false);
      fetchIncidents();
    } catch {
      setMessage({ text: 'Error al registrar la atención', type: 'danger' });
    }
  };

  const handleClose = async (id: number, code: string) => {
    if (!window.confirm(`¿Confirmar que la incidencia ${code} ha sido resuelta y cerrar el ticket formalmente?`)) return;
    try {
      await apiClient.patch(`/incidents/${id}/close`);
      setMessage({ text: `Incidencia ${code} validada y CERRADA formalmente`, type: 'success' });
      fetchIncidents();
    } catch {
      setMessage({ text: 'Error al cerrar la incidencia', type: 'danger' });
    }
  };

  const handleAddComment = async (incidentId: number) => {
    if (!commentText.trim()) return;
    try {
      await apiClient.post(`/incidents/${incidentId}/comments`, {
        authorName: user?.username || 'Usuario',
        authorRole: isAdmin ? 'ADMIN' : isOperator ? 'OPERATOR' : 'RESIDENT',
        comment: commentText.trim(),
      });
      setCommentText('');
      fetchIncidents();
    } catch {
      setMessage({ text: 'Error al agregar el comentario', type: 'danger' });
    }
  };

  const handleCreateIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post('/incidents', {
        ...newIncident,
        reportedByUserId: user?.userId ? Number(user.userId) : 1,
        reportedByName: user?.username || 'Usuario',
        reportedByRole: isAdmin ? 'ADMIN' : 'OPERATOR',
      });
      setMessage({ text: 'Incidencia reportada exitosamente en el sistema compartido', type: 'success' });
      setCreateModalOpen(false);
      setNewIncident({ title: '', description: '', location: '', priority: 'MEDIA' });
      fetchIncidents();
    } catch {
      setMessage({ text: 'Error al registrar la incidencia', type: 'danger' });
    }
  };

  const getPriorityBadge = (p: string) => {
    switch (p) {
      case 'URGENTE': return 'bg-danger-subtle text-danger border border-danger-subtle';
      case 'ALTA': return 'bg-warning-subtle text-warning-emphasis border border-warning-subtle';
      case 'MEDIA': return 'bg-info-subtle text-info-emphasis border border-info-subtle';
      default: return 'bg-secondary-subtle text-secondary-emphasis border';
    }
  };

  const getStatusBadge = (s: string) => {
    switch (s) {
      case 'REPORTADA': return 'bg-secondary-subtle text-secondary border';
      case 'ASIGNADA': return 'bg-primary-subtle text-primary border border-primary-subtle';
      case 'EN_ATENCION': return 'bg-warning-subtle text-warning-emphasis border border-warning-subtle';
      case 'ATENDIDA': return 'bg-info-subtle text-info-emphasis border border-info-subtle';
      case 'CERRADA': return 'bg-success-subtle text-success border border-success-subtle';
      default: return 'bg-dark text-white';
    }
  };

  return (
    <div className="container-fluid p-0">
      {/* Encabezado */}
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center mb-4 gap-3 bg-white p-3 rounded-3 border shadow-xs">
        <div>
          <div className="d-flex align-items-center gap-2 mb-1">
            <span className="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle p-1.5 rounded-2">
              <i className="bi bi-tools fs-5"></i>
            </span>
            <h2 className="h4 fw-bold mb-0 text-dark">Gestión Operativa de Incidencias</h2>
          </div>
          <p className="text-secondary small mb-0">
            Reporta, asigna, atiende y cierra solicitudes del conjunto.
          </p>
        </div>
        <div>
          <button
            onClick={() => setCreateModalOpen(true)}
            className="btn btn-primary btn-sm fw-medium d-flex align-items-center gap-1.5"
            type="button"
          >
            <i className="bi bi-megaphone-fill"></i>
            <span>Reportar Incidencia</span>
          </button>
        </div>
      </div>

      {/* Alertas */}
      {message && (
        <div className={`alert alert-${message.type} alert-dismissible fade show small py-2.5 px-3 mb-3 d-flex align-items-center gap-2 border-0 shadow-xs`} role="alert">
          <i className={`bi ${message.type === 'success' ? 'bi-check-circle-fill text-success' : 'bi-exclamation-triangle-fill text-danger'} fs-5`}></i>
          <span className="flex-grow-1">{message.text}</span>
          <button type="button" className="btn-close py-2" onClick={() => setMessage(null)}></button>
        </div>
      )}

      {/* Filtros de Estado con Iconos */}
      <div className="section-tabs incident-tabs" role="tablist" aria-label="Filtrar incidencias" onKeyDown={event => {
        if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const keys = ['TODAS', 'REPORTADA', 'ASIGNADA', 'EN_ATENCION', 'ATENDIDA', 'CERRADA'];
        const index = keys.indexOf(filterStatus);
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? keys.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + keys.length) % keys.length;
        setFilterStatus(keys[next]);
        (event.currentTarget.querySelectorAll<HTMLButtonElement>('[role=tab]')[next])?.focus();
      }}>
        {[
          { key: 'TODAS', label: 'Todas', icon: 'bi-grid' },
          { key: 'REPORTADA', label: 'Reportadas', icon: 'bi-megaphone' },
          { key: 'ASIGNADA', label: 'Asignadas', icon: 'bi-person-gear' },
          { key: 'EN_ATENCION', label: 'En Atención', icon: 'bi-wrench-adjustable' },
          { key: 'ATENDIDA', label: 'Atendidas', icon: 'bi-check2-all' },
          { key: 'CERRADA', label: 'Cerradas', icon: 'bi-patch-check-fill' },
        ].map((st) => (
          <button
            key={st.key}
            id={`incident-tab-${st.key.toLowerCase()}`}
            onClick={() => setFilterStatus(st.key)}
            className={`btn btn-sm d-flex align-items-center gap-1.5 ${
              filterStatus === st.key ? 'btn-primary' : 'btn-outline-secondary'
            }`}
            type="button"
            role="tab"
            aria-selected={filterStatus === st.key}
            tabIndex={filterStatus === st.key ? 0 : -1}
            aria-controls="incident-list"
          >
            <i className={`bi ${st.icon}`}></i>
            <span>{st.label}</span>
          </button>
        ))}
      </div>

      {/* Listado de Incidencias */}
      <div id="incident-list" role="tabpanel" tabIndex={0} aria-labelledby={`incident-tab-${filterStatus.toLowerCase()}`}>
      {loading ? (
        <div className="text-center py-5 bg-white rounded-3 border">
          <div className="spinner-border text-primary" role="status"></div>
          <p className="text-secondary small mt-2">Cargando incidencias...</p>
        </div>
      ) : incidents.length === 0 ? (
        <div className="card shadow-xs border-0 py-5 text-center text-secondary bg-white rounded-3">
          <i className="bi bi-clipboard2-check fs-2 text-muted mb-2"></i>
          <span>No se registran incidencias bajo el filtro seleccionado.</span>
        </div>
      ) : (
        <div className="row g-3">
          {incidents.map((inc) => (
            <div className="col-12" key={inc.id}>
              <div className="card shadow-xs border-0 rounded-3">
                <div className="card-header bg-white py-3 border-bottom d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2">
                  <div className="d-flex align-items-center gap-2 flex-wrap">
                    <span className="badge bg-dark fw-bold font-monospace px-2 py-1">
                      <i className="bi bi-tag-fill me-1"></i>
                      {inc.code}
                    </span>
                    <span className={`badge ${getPriorityBadge(inc.priority)}`}>
                      <i className="bi bi-exclamation-triangle me-1"></i>
                      {inc.priority}
                    </span>
                    <span className={`badge ${getStatusBadge(inc.status)}`}>
                      {inc.status}
                    </span>
                  </div>
                  <div className="d-flex gap-2">
                    {/* Botón de Asignación (Admin) */}
                    {isAdmin && (inc.status === 'REPORTADA' || inc.status === 'ASIGNADA') && (
                      <button
                        onClick={() => {
                          setSelectedIncident(inc);
                          setAssignModalOpen(true);
                        }}
                        className="btn btn-outline-primary btn-sm d-flex align-items-center gap-1"
                        type="button"
                      >
                        <i className="bi bi-person-plus"></i>
                        <span>{inc.assignedToName ? 'Reasignar' : 'Asignar'}</span>
                      </button>
                    )}

                    {/* Botón de Atender en Campo (Operador o Admin) */}
                    {(isOperator || isAdmin) && inc.status !== 'CERRADA' && inc.status !== 'ATENDIDA' && (
                      <button
                        onClick={() => {
                          setSelectedIncident(inc);
                          setResolutionNotes('');
                          setAttendModalOpen(true);
                        }}
                        className="btn btn-outline-warning btn-sm d-flex align-items-center gap-1"
                        type="button"
                      >
                        <i className="bi bi-wrench"></i>
                        <span>Atender en Campo</span>
                      </button>
                    )}

                    {/* Botón de Validar y Cerrar (Admin) */}
                    {isAdmin && inc.status !== 'CERRADA' && (
                      <button
                        onClick={() => handleClose(inc.id, inc.code)}
                        className="btn btn-outline-success btn-sm d-flex align-items-center gap-1"
                        type="button"
                      >
                        <i className="bi bi-check2-circle"></i>
                        <span>Validar & Cerrar</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="card-body">
                  <h5 className="card-title fw-bold text-dark fs-6 mb-1">{inc.title}</h5>
                  <p className="card-text text-secondary small mb-3">{inc.description}</p>

                  <div className="row g-2 small border-top pt-2 text-secondary">
                    <div className="col-12 col-md-4 d-flex align-items-center gap-1.5">
                      <i className="bi bi-geo-alt-fill text-danger"></i>
                      <span><strong>Ubicación:</strong> {inc.location}</span>
                    </div>
                    <div className="col-12 col-md-4 d-flex align-items-center gap-1.5">
                      <i className="bi bi-person-circle text-primary"></i>
                      <span><strong>Reportado por:</strong> {inc.reportedByName} ({inc.reportedByRole})</span>
                    </div>
                    <div className="col-12 col-md-4 d-flex align-items-center gap-1.5">
                      <i className="bi bi-person-badge text-success"></i>
                      <span><strong>Asignado:</strong> {inc.assignedToName || 'Sin asignar'}</span>
                    </div>
                  </div>

                  {inc.resolutionNotes && (
                    <div className="alert alert-info py-2 px-3 small mt-3 mb-0 d-flex align-items-center gap-2">
                      <i className="bi bi-info-circle-fill fs-5"></i>
                      <span><strong>Notas de atención:</strong> {inc.resolutionNotes}</span>
                    </div>
                  )}

                  {/* Sección de Trazabilidad */}
                  <div className="mt-3 border-top pt-2">
                    <span className="small fw-bold text-secondary d-flex align-items-center gap-1 mb-2">
                      <i className="bi bi-chat-left-dots"></i>
                      <span>Trazabilidad y Comentarios ({inc.comments?.length || 0}):</span>
                    </span>
                    <div className="vstack gap-2 mb-2">
                      {inc.comments?.map((c) => (
                        <div key={c.id} className="p-2 bg-light rounded-2 small border">
                          <div className="d-flex justify-content-between">
                            <strong>{c.authorName} <span className="badge bg-secondary-subtle text-secondary border ms-1">{c.authorRole}</span></strong>
                            <span className="text-muted" style={{ fontSize: '0.75rem' }}>{new Date(c.createdAt).toLocaleTimeString()}</span>
                          </div>
                          <div className="text-dark mt-1">{c.comment}</div>
                        </div>
                      ))}
                    </div>

                    {/* Input agregar comentario */}
                    <div className="input-group input-group-sm">
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Escribir una nota de seguimiento o comentario..."
                        value={selectedIncident?.id === inc.id ? commentText : ''}
                        onChange={(e) => {
                          setSelectedIncident(inc);
                          setCommentText(e.target.value);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleAddComment(inc.id);
                        }}
                      />
                      <button
                        className="btn btn-outline-secondary d-flex align-items-center gap-1"
                        type="button"
                        onClick={() => handleAddComment(inc.id)}
                      >
                        <i className="bi bi-send"></i>
                        <span>Enviar</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      </div>

      {/* Modal Asignar */}
      {assignModalOpen && selectedIncident && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow-lg border-0">
              <div className="modal-header border-bottom">
                <h5 className="modal-title fs-6 fw-bold d-flex align-items-center gap-2 text-primary">
                  <i className="bi bi-person-gear"></i>
                  <span>Asignar Incidencia {selectedIncident.code}</span>
                </h5>
                <button type="button" className="btn-close" onClick={() => setAssignModalOpen(false)}></button>
              </div>
              <div className="modal-body">
                <div className="mb-3">
                  <label className="form-label small fw-semibold">Responsable de atención</label>
                  <select
                    className="form-select form-select-sm"
                    value={operatorAssignName}
                    onChange={(e) => setOperatorAssignName(e.target.value)}
                  >
                    <option value="Juan Pérez (Operador Conserje)">Juan Pérez (Operador Conserje)</option>
                    <option value="Marco Andrade (Mantenimiento)">Marco Andrade (Mantenimiento)</option>
                    <option value="Seguridad Garita Sector Norte">Seguridad Garita Sector Norte</option>
                  </select>
                </div>
                <div className="mb-2">
                  <label className="form-label small fw-semibold">Instrucción u Orden de Trabajo</label>
                  <textarea
                    className="form-control form-control-sm"
                    rows={2}
                    placeholder="Ej. Revisar con prioridad la válvula y llevar repuestos."
                    value={assignNote}
                    onChange={(e) => setAssignNote(e.target.value)}
                  ></textarea>
                </div>
              </div>
              <div className="modal-footer border-top">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAssignModalOpen(false)}>
                  Cancelar
                </button>
                <button type="button" className="btn btn-primary btn-sm d-flex align-items-center gap-1.5" onClick={handleAssign}>
                  <i className="bi bi-check-lg"></i>
                  <span>Confirmar Asignación</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Atender en Campo */}
      {attendModalOpen && selectedIncident && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow-lg border-0">
              <div className="modal-header border-bottom">
                <h5 className="modal-title fs-6 fw-bold d-flex align-items-center gap-2 text-warning">
                  <i className="bi bi-wrench-adjustable-circle-fill"></i>
                  <span>Reportar Atención en Campo - {selectedIncident.code}</span>
                </h5>
                <button type="button" className="btn-close" onClick={() => setAttendModalOpen(false)}></button>
              </div>
              <div className="modal-body">
                <p className="text-secondary small mb-2">
                  Describe las acciones realizadas para atender el reporte:
                </p>
                <textarea
                  className="form-control form-control-sm"
                  rows={3}
                  placeholder="Ej. Se cerró llave de paso y se sustituyó el empaque dañado. Bomba funcionando a presión nominal."
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                ></textarea>
              </div>
              <div className="modal-footer border-top">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAttendModalOpen(false)}>
                  Cancelar
                </button>
                <button
                  type="button"
                  className="btn btn-warning btn-sm d-flex align-items-center gap-1.5"
                  disabled={!resolutionNotes.trim()}
                  onClick={handleAttend}
                >
                  <i className="bi bi-check-lg"></i>
                  <span>Registrar Atención</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Reportar Incidencia */}
      {createModalOpen && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow-lg border-0">
              <form onSubmit={handleCreateIncident}>
                <div className="modal-header border-bottom">
                  <h5 className="modal-title fs-6 fw-bold d-flex align-items-center gap-2 text-primary">
                    <i className="bi bi-megaphone-fill"></i>
                    <span>Reportar Nueva Incidencia</span>
                  </h5>
                  <button type="button" className="btn-close" onClick={() => setCreateModalOpen(false)}></button>
                </div>
                <div className="modal-body">
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Título de la Novedad</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="Ej. Falla en iluminación o fuga de agua"
                      value={newIncident.title}
                      onChange={(e) => setNewIncident({ ...newIncident, title: e.target.value })}
                      required
                    />
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Ubicación Precisa</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="Ej. Garita principal, Cancha de tenis, Manzana 3 Calle 1"
                      value={newIncident.location}
                      onChange={(e) => setNewIncident({ ...newIncident, location: e.target.value })}
                      required
                    />
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Prioridad</label>
                    <select
                      className="form-select form-select-sm"
                      value={newIncident.priority}
                      onChange={(e) => setNewIncident({ ...newIncident, priority: e.target.value })}
                    >
                      <option value="BAJA">Baja</option>
                      <option value="MEDIA">Media</option>
                      <option value="ALTA">Alta</option>
                      <option value="URGENTE">Urgente</option>
                    </select>
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Descripción Detallada</label>
                    <textarea
                      className="form-control form-control-sm"
                      rows={3}
                      placeholder="Detalles de lo observado..."
                      value={newIncident.description}
                      onChange={(e) => setNewIncident({ ...newIncident, description: e.target.value })}
                      required
                    ></textarea>
                  </div>
                </div>
                <div className="modal-footer border-top">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setCreateModalOpen(false)}>
                    Cancelar
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm d-flex align-items-center gap-1.5">
                    <i className="bi bi-send-fill"></i>
                    <span>Enviar Reporte</span>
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
