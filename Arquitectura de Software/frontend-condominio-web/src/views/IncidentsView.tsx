import React, { useEffect, useState } from 'react';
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
  const [filterStatus, setFilterStatus] = useState<string>('TODAS');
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
      setMessage({ text: 'Error al consultar incidencias en el gateway', type: 'danger' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchIncidents();
  }, [filterStatus]);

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
      case 'URGENTE': return 'bg-danger text-white';
      case 'ALTA': return 'bg-warning text-dark';
      case 'MEDIA': return 'bg-info text-dark';
      default: return 'bg-secondary text-white';
    }
  };

  const getStatusBadge = (s: string) => {
    switch (s) {
      case 'REPORTADA': return 'bg-secondary';
      case 'ASIGNADA': return 'bg-primary';
      case 'EN_ATENCION': return 'bg-warning text-dark';
      case 'ATENDIDA': return 'bg-info text-dark';
      case 'CERRADA': return 'bg-success';
      default: return 'bg-dark';
    }
  };

  return (
    <div className="container-fluid p-0">
      {/* Encabezado */}
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center mb-4 gap-2 border-bottom pb-3">
        <div>
          <h2 className="h4 fw-bold mb-1 text-dark">Gestión Operativa de Incidencias</h2>
          <p className="text-secondary small mb-0">
            Flujo compartido en tiempo real: Residente reporta ➔ Admin asigna ➔ Operador atiende ➔ Admin valida y cierra
          </p>
        </div>
        <div className="d-flex gap-2">
          <button
            onClick={() => setCreateModalOpen(true)}
            className="btn btn-primary btn-sm fw-medium"
            type="button"
          >
            + Reportar Incidencia
          </button>
        </div>
      </div>

      {/* Alertas */}
      {message && (
        <div className={`alert alert-${message.type} alert-dismissible fade show small py-2 mb-3`} role="alert">
          {message.text}
          <button type="button" className="btn-close py-2" onClick={() => setMessage(null)}></button>
        </div>
      )}

      {/* Filtros de Estado */}
      <div className="d-flex gap-1 overflow-auto pb-2 mb-3">
        {['TODAS', 'REPORTADA', 'ASIGNADA', 'EN_ATENCION', 'ATENDIDA', 'CERRADA'].map((st) => (
          <button
            key={st}
            onClick={() => setFilterStatus(st)}
            className={`btn btn-sm ${filterStatus === st ? 'btn-dark' : 'btn-outline-secondary'}`}
            type="button"
          >
            {st}
          </button>
        ))}
      </div>

      {/* Listado de Incidencias */}
      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status"></div>
          <p className="text-secondary small mt-2">Cargando incidencias...</p>
        </div>
      ) : incidents.length === 0 ? (
        <div className="card shadow-sm border-0 py-5 text-center text-secondary">
          No se registran incidencias bajo el filtro seleccionado.
        </div>
      ) : (
        <div className="row g-3">
          {incidents.map((inc) => (
            <div className="col-12" key={inc.id}>
              <div className="card shadow-sm border-0">
                <div className="card-header bg-white py-3 border-bottom d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2">
                  <div className="d-flex align-items-center gap-2">
                    <span className="badge bg-dark fw-bold">{inc.code}</span>
                    <span className={`badge ${getPriorityBadge(inc.priority)}`}>Prioridad {inc.priority}</span>
                    <span className={`badge ${getStatusBadge(inc.status)}`}>{inc.status}</span>
                  </div>
                  <div className="d-flex gap-2">
                    {/* Botón de Asignación (Admin) */}
                    {isAdmin && (inc.status === 'REPORTADA' || inc.status === 'ASIGNADA') && (
                      <button
                        onClick={() => {
                          setSelectedIncident(inc);
                          setAssignModalOpen(true);
                        }}
                        className="btn btn-outline-primary btn-sm"
                        type="button"
                      >
                        {inc.assignedToName ? 'Reasignar' : 'Asignar a Operador'}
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
                        className="btn btn-outline-warning btn-sm"
                        type="button"
                      >
                        Registrar Atención en Campo
                      </button>
                    )}

                    {/* Botón de Validar y Cerrar (Admin) */}
                    {isAdmin && inc.status !== 'CERRADA' && (
                      <button
                        onClick={() => handleClose(inc.id, inc.code)}
                        className="btn btn-outline-success btn-sm"
                        type="button"
                      >
                        Validar & Cerrar
                      </button>
                    )}
                  </div>
                </div>

                <div className="card-body">
                  <h5 className="card-title fw-bold text-dark fs-6 mb-1">{inc.title}</h5>
                  <p className="card-text text-secondary small mb-3">{inc.description}</p>

                  <div className="row g-2 small border-top pt-2 text-secondary">
                    <div className="col-12 col-md-4">
                      <strong>Ubicación:</strong> {inc.location}
                    </div>
                    <div className="col-12 col-md-4">
                      <strong>Reportado por:</strong> {inc.reportedByName} ({inc.reportedByRole})
                    </div>
                    <div className="col-12 col-md-4">
                      <strong>Asignado a:</strong> {inc.assignedToName || 'Sin asignar'}
                    </div>
                  </div>

                  {inc.resolutionNotes && (
                    <div className="alert alert-info py-2 px-3 small mt-3 mb-0">
                      <strong>Notas de Resolución Técnica:</strong> {inc.resolutionNotes}
                    </div>
                  )}

                  {/* Sección de Trazabilidad / Comentarios */}
                  <div className="mt-3 border-top pt-2">
                    <span className="small fw-bold text-secondary d-block mb-2">
                      Trazabilidad y Comentarios ({inc.comments?.length || 0}):
                    </span>
                    <div className="vstack gap-2 mb-2">
                      {inc.comments?.map((c) => (
                        <div key={c.id} className="p-2 bg-light rounded small border">
                          <div className="d-flex justify-content-between">
                            <strong>{c.authorName} <span className="badge bg-secondary ms-1">{c.authorRole}</span></strong>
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
                        placeholder="Escribir un comentario o nota de seguimiento..."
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
                        className="btn btn-outline-secondary"
                        type="button"
                        onClick={() => handleAddComment(inc.id)}
                      >
                        Enviar
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Asignar */}
      {assignModalOpen && selectedIncident && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title fs-6 fw-bold">Asignar Incidencia {selectedIncident.code}</h5>
                <button type="button" className="btn-close" onClick={() => setAssignModalOpen(false)}></button>
              </div>
              <div className="modal-body">
                <div className="mb-3">
                  <label className="form-label small fw-semibold">Operador / Técnico Responsable</label>
                  <select
                    className="form-select form-select-sm"
                    value={operatorAssignName}
                    onChange={(e) => setOperatorAssignName(e.target.value)}
                  >
                    <option value="Juan Pérez (Operador Conserje)">Juan Pérez (Operador Conserje)</option>
                    <option value="Marco Andrade (Técnico Mantenimiento)">Marco Andrade (Técnico Mantenimiento)</option>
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
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAssignModalOpen(false)}>
                  Cancelar
                </button>
                <button type="button" className="btn btn-primary btn-sm" onClick={handleAssign}>
                  Confirmar Asignación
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
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title fs-6 fw-bold">Reportar Atención en Campo - {selectedIncident.code}</h5>
                <button type="button" className="btn-close" onClick={() => setAttendModalOpen(false)}></button>
              </div>
              <div className="modal-body">
                <p className="text-secondary small mb-2">
                  Describa las acciones técnicas efectuadas para corregir la novedad detectada:
                </p>
                <textarea
                  className="form-control form-control-sm"
                  rows={3}
                  placeholder="Ej. Se cerró llave de paso y se sustituyó el empaque dañado. Bomba funcionando a presión nominal."
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                ></textarea>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAttendModalOpen(false)}>
                  Cancelar
                </button>
                <button
                  type="button"
                  className="btn btn-warning btn-sm"
                  disabled={!resolutionNotes.trim()}
                  onClick={handleAttend}
                >
                  Registrar Atención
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
            <div className="modal-content">
              <form onSubmit={handleCreateIncident}>
                <div className="modal-header">
                  <h5 className="modal-title fs-6 fw-bold">Reportar Nueva Incidencia</h5>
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
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setCreateModalOpen(false)}>
                    Cancelar
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm">
                    Enviar Reporte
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
