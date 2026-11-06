import React, { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';

interface Amenity {
  id: number;
  name: string;
  description: string;
  maxCapacity: number;
  requiresDeposit: boolean;
  depositAmount: number;
  status: string;
}

interface Reservation {
  id: number;
  amenityName: string;
  residentName: string;
  residentType: string;
  unitCode: string;
  reservationDate: string;
  startTime: string;
  endTime: string;
  status: 'SOLICITADA' | 'APROBADA' | 'RECHAZADA' | 'EN_CURSO' | 'FINALIZADA' | 'CANCELADA';
  depositPaid: boolean;
  checkInNotes?: string;
  checkOutNotes?: string;
}

export const AmenitiesView: React.FC = () => {
  const { user } = useAuth();
  const isAdmin = user?.roles.includes('ADMIN');

  const [amenities, setAmenities] = useState<Amenity[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'danger' } | null>(null);

  // Modal Inspección Garita (CheckIn / CheckOut)
  const [inspectModalOpen, setInspectModalOpen] = useState(false);
  const [selectedRes, setSelectedRes] = useState<Reservation | null>(null);
  const [checkInText, setCheckInText] = useState('');
  const [checkOutText, setCheckOutText] = useState('');

  const fetchData = async () => {
    setLoading(true);
    try {
      const [amRes, resRes] = await Promise.all([
        apiClient.get('/amenities'),
        apiClient.get('/reservations'),
      ]);
      setAmenities(amRes.data);
      setReservations(resRes.data);
    } catch {
      setMessage({ text: 'Error al consultar reservas y áreas comunes', type: 'danger' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleReviewReservation = async (id: number, status: string, depositPaid: boolean) => {
    try {
      await apiClient.patch(`/reservations/${id}/review`, { status, depositPaid });
      setMessage({ text: `Reserva actualizada a estado ${status}`, type: 'success' });
      fetchData();
    } catch {
      setMessage({ text: 'Error al actualizar la reserva', type: 'danger' });
    }
  };

  const handleSaveInspection = async () => {
    if (!selectedRes) return;
    try {
      await apiClient.post(`/reservations/${selectedRes.id}/inspection`, {
        checkInNotes: checkInText.trim() || undefined,
        checkOutNotes: checkOutText.trim() || undefined,
      });
      setMessage({ text: 'Inspección de garita guardada correctamente', type: 'success' });
      setInspectModalOpen(false);
      fetchData();
    } catch {
      setMessage({ text: 'Error al registrar la inspección', type: 'danger' });
    }
  };

  const getStatusBadge = (s: string) => {
    switch (s) {
      case 'APROBADA': return 'bg-success-subtle text-success border border-success-subtle';
      case 'SOLICITADA': return 'bg-warning-subtle text-warning-emphasis border border-warning-subtle';
      case 'EN_CURSO': return 'bg-primary-subtle text-primary border border-primary-subtle';
      case 'FINALIZADA': return 'bg-secondary-subtle text-secondary border';
      case 'RECHAZADA': return 'bg-danger-subtle text-danger border border-danger-subtle';
      default: return 'bg-dark text-white';
    }
  };

  const getAmenityIcon = (name: string) => {
    if (name.includes('BBQ')) return 'bi-fire text-danger';
    if (name.includes('Cancha') || name.includes('Múltiple')) return 'bi-trophy-fill text-warning';
    return 'bi-building-fill text-primary';
  };

  return (
    <div className="container-fluid p-0">
      {/* Encabezado */}
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center mb-4 gap-3 bg-white p-3 rounded-3 border shadow-xs">
        <div>
          <div className="d-flex align-items-center gap-2 mb-1">
            <span className="badge bg-primary-subtle text-primary border border-primary-subtle p-1.5 rounded-2">
              <i className="bi bi-calendar2-check-fill fs-5"></i>
            </span>
            <h2 className="h4 fw-bold mb-0 text-dark">Áreas Comunes, Reservas & Amenidades</h2>
          </div>
          <p className="text-secondary small mb-0">
            Control de instalaciones, depósitos de garantía en custodia e inspección física de recepción/entrega
          </p>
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

      {/* Tarjetas de Áreas Comunes Disponibles con Iconos */}
      <div className="row g-3 mb-4">
        {amenities.map((am) => (
          <div className="col-12 col-md-4" key={am.id}>
            <div className="card shadow-xs border-0 h-100 rounded-3">
              <div className="card-body p-3.5">
                <div className="d-flex justify-content-between align-items-start mb-2">
                  <div className="d-flex align-items-center gap-2">
                    <span className="p-2 bg-light rounded-2 border d-flex align-items-center justify-content-center">
                      <i className={`bi ${getAmenityIcon(am.name)} fs-5`}></i>
                    </span>
                    <h5 className="card-title fw-bold fs-6 mb-0 text-dark">{am.name}</h5>
                  </div>
                  <span className="badge bg-success-subtle text-success border border-success-subtle small">
                    <i className="bi bi-check-circle-fill me-1"></i>
                    {am.status}
                  </span>
                </div>
                <p className="card-text text-secondary small mb-3">{am.description}</p>
                <div className="small border-top pt-2.5 text-secondary d-flex justify-content-between">
                  <span className="d-flex align-items-center gap-1">
                    <i className="bi bi-people"></i>
                    <span>Capacidad: <strong>{am.maxCapacity} pers.</strong></span>
                  </span>
                  <span className="d-flex align-items-center gap-1">
                    <i className="bi bi-shield-lock"></i>
                    <span>Depósito: <strong>{am.requiresDeposit ? `$${am.depositAmount.toFixed(2)}` : 'Sin depósito'}</strong></span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Tabla de Reservas */}
      <div className="card shadow-xs border-0 rounded-3">
        <div className="card-header bg-white py-3 border-bottom d-flex justify-content-between align-items-center">
          <div>
            <h6 className="card-title mb-0 fw-bold d-flex align-items-center gap-2">
              <i className="bi bi-list-check text-primary"></i>
              <span>Registro de Solicitudes de Reserva</span>
            </h6>
            <small className="text-secondary">
              Regla estatutaria: Obligatorio registrar inspección de garita antes y después de la utilización.
            </small>
          </div>
        </div>
        <div className="card-body p-0">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light small text-uppercase">
                <tr>
                  <th><i className="bi bi-calendar3 me-1"></i> Fecha Evento</th>
                  <th><i className="bi bi-building me-1"></i> Área Común</th>
                  <th><i className="bi bi-person me-1"></i> Solicitante</th>
                  <th><i className="bi bi-house me-1"></i> Tipo / Vivienda</th>
                  <th><i className="bi bi-clock me-1"></i> Horario</th>
                  <th><i className="bi bi-currency-dollar me-1"></i> Depósito</th>
                  <th><i className="bi bi-flag me-1"></i> Estado</th>
                  <th className="text-end"><i className="bi bi-gear me-1"></i> Acciones</th>
                </tr>
              </thead>
              <tbody className="small">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="text-center py-5 text-secondary">
                      <div className="spinner-border spinner-border-sm text-primary me-2" role="status"></div>
                      Cargando reservas...
                    </td>
                  </tr>
                ) : reservations.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-5 text-secondary">
                      <i className="bi bi-calendar-x fs-2 text-muted d-block mb-1"></i>
                      No hay solicitudes de reservas registradas.
                    </td>
                  </tr>
                ) : (
                  reservations.map((r) => (
                    <tr key={r.id}>
                      <td className="fw-bold">{r.reservationDate.split('T')[0]}</td>
                      <td className="fw-medium">{r.amenityName}</td>
                      <td>{r.residentName}</td>
                      <td>
                        <span className="badge bg-light text-dark border me-1">{r.unitCode}</span>
                        <span className="badge bg-secondary-subtle text-secondary border">{r.residentType}</span>
                      </td>
                      <td>{r.startTime} - {r.endTime}</td>
                      <td>
                        {r.depositPaid ? (
                          <span className="badge bg-success-subtle text-success border border-success-subtle d-inline-flex align-items-center gap-1">
                            <i className="bi bi-check-circle-fill"></i> Custodia Recibida
                          </span>
                        ) : (
                          <span className="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle d-inline-flex align-items-center gap-1">
                            <i className="bi bi-clock-history"></i> Pendiente Pago
                          </span>
                        )}
                      </td>
                      <td>
                        <span className={`badge ${getStatusBadge(r.status)}`}>{r.status}</span>
                      </td>
                      <td className="text-end">
                        <div className="btn-group btn-group-sm">
                          {/* Aprobación Admin */}
                          {isAdmin && r.status === 'SOLICITADA' && (
                            <>
                              <button
                                onClick={() => handleReviewReservation(r.id, 'APROBADA', true)}
                                className="btn btn-outline-success d-inline-flex align-items-center gap-1"
                                type="button"
                              >
                                <i className="bi bi-check-lg"></i>
                                <span>Aprobar</span>
                              </button>
                              <button
                                onClick={() => handleReviewReservation(r.id, 'RECHAZADA', false)}
                                className="btn btn-outline-danger d-inline-flex align-items-center gap-1"
                                type="button"
                              >
                                <i className="bi bi-x-lg"></i>
                                <span>Rechazar</span>
                              </button>
                            </>
                          )}

                          {/* Inspección Garita / Operador */}
                          <button
                            onClick={() => {
                              setSelectedRes(r);
                              setCheckInText(r.checkInNotes || '');
                              setCheckOutText(r.checkOutNotes || '');
                              setInspectModalOpen(true);
                            }}
                            className="btn btn-outline-primary d-inline-flex align-items-center gap-1"
                            type="button"
                            title="Inspección física de entrega / devolución"
                          >
                            <i className="bi bi-clipboard2-check"></i>
                            <span>Inspección Garita</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modal Inspección Garita */}
      {inspectModalOpen && selectedRes && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow-lg border-0">
              <div className="modal-header border-bottom">
                <h5 className="modal-title fs-6 fw-bold d-flex align-items-center gap-2 text-primary">
                  <i className="bi bi-clipboard2-check-fill"></i>
                  <span>Inspección Física de Garita: {selectedRes.amenityName}</span>
                </h5>
                <button type="button" className="btn-close" onClick={() => setInspectModalOpen(false)}></button>
              </div>
              <div className="modal-body">
                <div className="alert alert-light border small py-2 mb-3">
                  <strong>Residente:</strong> {selectedRes.residentName} ({selectedRes.unitCode})<br />
                  <strong>Fecha de Reserva:</strong> {selectedRes.reservationDate.split('T')[0]} ({selectedRes.startTime} a {selectedRes.endTime})
                </div>

                <div className="mb-3">
                  <label className="form-label small fw-semibold d-flex align-items-center gap-1 text-primary">
                    <i className="bi bi-box-arrow-in-right"></i>
                    <span>1. Check-in (Estado al entregar llaves / habilitar acceso):</span>
                  </label>
                  <textarea
                    className="form-control form-control-sm"
                    rows={2}
                    placeholder="Ej. Mobiliario completo, parrilla limpia, luces funcionando."
                    value={checkInText}
                    onChange={(e) => setCheckInText(e.target.value)}
                  ></textarea>
                </div>

                <div className="mb-2">
                  <label className="form-label small fw-semibold d-flex align-items-center gap-1 text-success">
                    <i className="bi bi-box-arrow-left"></i>
                    <span>2. Check-out (Estado al devolver y autorizar reintegro de garantía):</span>
                  </label>
                  <textarea
                    className="form-control form-control-sm"
                    rows={2}
                    placeholder="Ej. Espacio aseado sin basura acumulada, sin daños materiales."
                    value={checkOutText}
                    onChange={(e) => setCheckOutText(e.target.value)}
                  ></textarea>
                </div>
              </div>
              <div className="modal-footer border-top">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setInspectModalOpen(false)}>
                  Cerrar
                </button>
                <button type="button" className="btn btn-primary btn-sm d-flex align-items-center gap-1.5" onClick={handleSaveInspection}>
                  <i className="bi bi-save-fill"></i>
                  <span>Guardar Bitácora</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
