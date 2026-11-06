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
      case 'APROBADA': return 'bg-success';
      case 'SOLICITADA': return 'bg-warning text-dark';
      case 'EN_CURSO': return 'bg-primary';
      case 'FINALIZADA': return 'bg-secondary';
      case 'RECHAZADA': return 'bg-danger';
      default: return 'bg-dark';
    }
  };

  return (
    <div className="container-fluid p-0">
      {/* Encabezado */}
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center mb-4 gap-2 border-bottom pb-3">
        <div>
          <h2 className="h4 fw-bold mb-1 text-dark">Áreas Comunes, Reservas & Amenidades</h2>
          <p className="text-secondary small mb-0">
            Control de instalaciones, depósitos de garantía en custodia e inspección física de recepción/entrega
          </p>
        </div>
      </div>

      {/* Alertas */}
      {message && (
        <div className={`alert alert-${message.type} alert-dismissible fade show small py-2 mb-3`} role="alert">
          {message.text}
          <button type="button" className="btn-close py-2" onClick={() => setMessage(null)}></button>
        </div>
      )}

      {/* Tarjetas de Áreas Comunes Disponibles */}
      <div className="row g-3 mb-4">
        {amenities.map((am) => (
          <div className="col-12 col-md-4" key={am.id}>
            <div className="card shadow-sm border-0 h-100">
              <div className="card-body">
                <div className="d-flex justify-content-between align-items-start mb-2">
                  <h5 className="card-title fw-bold fs-6 mb-0 text-dark">{am.name}</h5>
                  <span className="badge bg-light text-success border border-success">
                    {am.status}
                  </span>
                </div>
                <p className="card-text text-secondary small mb-3">{am.description}</p>
                <div className="small border-top pt-2 text-secondary d-flex justify-content-between">
                  <span>Capacidad: <strong>{am.maxCapacity} pers.</strong></span>
                  <span>
                    Depósito:{' '}
                    <strong>{am.requiresDeposit ? `$${am.depositAmount.toFixed(2)}` : 'Sin depósito'}</strong>
                  </span>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Tabla de Reservas */}
      <div className="card shadow-sm border-0">
        <div className="card-header bg-white py-3 border-bottom">
          <h6 className="card-title mb-0 fw-bold">Registro de Solicitudes de Reserva</h6>
          <small className="text-secondary">
            Regla estatutaria: Obligatorio registrar inspección de garita antes y después de la utilización.
          </small>
        </div>
        <div className="card-body p-0">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light small text-uppercase">
                <tr>
                  <th>Fecha Evento</th>
                  <th>Área Común</th>
                  <th>Solicitante</th>
                  <th>Tipo / Vivienda</th>
                  <th>Horario</th>
                  <th>Depósito</th>
                  <th>Estado</th>
                  <th className="text-end">Acciones</th>
                </tr>
              </thead>
              <tbody className="small">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="text-center py-4 text-secondary">
                      Cargando reservas...
                    </td>
                  </tr>
                ) : reservations.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-4 text-secondary">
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
                        <span className="badge bg-secondary">{r.residentType}</span>
                      </td>
                      <td>{r.startTime} - {r.endTime}</td>
                      <td>
                        {r.depositPaid ? (
                          <span className="badge bg-success">Custodia Recibida</span>
                        ) : (
                          <span className="badge bg-warning text-dark">Pendiente Pago</span>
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
                                className="btn btn-outline-success"
                                type="button"
                              >
                                Aprobar
                              </button>
                              <button
                                onClick={() => handleReviewReservation(r.id, 'RECHAZADA', false)}
                                className="btn btn-outline-danger"
                                type="button"
                              >
                                Rechazar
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
                            className="btn btn-outline-primary"
                            type="button"
                            title="Inspección física de entrega / devolución"
                          >
                            Inspección Garita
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
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title fs-6 fw-bold">
                  Inspección Física de Garita: {selectedRes.amenityName}
                </h5>
                <button type="button" className="btn-close" onClick={() => setInspectModalOpen(false)}></button>
              </div>
              <div className="modal-body">
                <div className="alert alert-light border small py-2 mb-3">
                  <strong>Residente:</strong> {selectedRes.residentName} ({selectedRes.unitCode})<br />
                  <strong>Fecha de Reserva:</strong> {selectedRes.reservationDate.split('T')[0]} ({selectedRes.startTime} a {selectedRes.endTime})
                </div>

                <div className="mb-3">
                  <label className="form-label small fw-semibold">
                    1. Check-in (Estado al entregar llaves / habilitar acceso):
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
                  <label className="form-label small fw-semibold">
                    2. Check-out (Estado al devolver y autorizar reintegro de garantía):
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
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setInspectModalOpen(false)}>
                  Cerrar
                </button>
                <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveInspection}>
                  Guardar Bitácora
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
