import React, { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { HousingUnit, Occupancy, Vehicle } from '../types/property';

interface Alicuota {
  id: number;
  unitCode: string;
  period: string;
  dueDate: string;
  baseAmount: number;
  lateFee: number;
  totalAmount: number;
  status: 'PENDIENTE' | 'PAGADO' | 'VENCIDO';
}

interface Incident {
  id: number;
  code: string;
  title: string;
  priority: string;
  status: string;
  createdAt: string;
}

interface Reservation {
  id: number;
  amenityName: string;
  reservationDate: string;
  startTime: string;
  endTime: string;
  status: string;
}

export const ResidentView: React.FC = () => {
  const { user } = useAuth();
  const [unit, setUnit] = useState<HousingUnit | null>(null);
  const [occupancy, setOccupancy] = useState<Occupancy | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [alicuotas, setAlicuotas] = useState<Alicuota[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'danger' } | null>(null);

  // Determinar modalidad: 'DUENO' (Dueño de Casa) o 'ARRENDATARIO' (Inquilino)
  const isDefaultTenant = user?.username === 'lcastro';
  const [residentType, setResidentType] = useState<'DUENO' | 'ARRENDATARIO'>(
    isDefaultTenant ? 'ARRENDATARIO' : 'DUENO'
  );

  // Modales
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [selectedAlicuota, setSelectedAlicuota] = useState<Alicuota | null>(null);
  const [paymentForm, setPaymentForm] = useState({
    amount: 50.00,
    referenceNumber: '',
    bankName: 'Banco Pichincha',
  });

  const [incidentModalOpen, setIncidentModalOpen] = useState(false);
  const [incidentForm, setIncidentForm] = useState({
    title: '',
    description: '',
    location: '',
    priority: 'MEDIA',
  });

  const [reservationModalOpen, setReservationModalOpen] = useState(false);
  const [reservationForm, setReservationForm] = useState({
    amenityId: 1,
    amenityName: 'Casa Barrial / Salón Comunal',
    reservationDate: new Date().toISOString().split('T')[0],
    startTime: '14:00',
    endTime: '18:00',
  });

  const fetchResidentData = async () => {
    setIsLoading(true);
    try {
      const [resUnits, resOccs, resVehicles, resAli, resInc, resRes] = await Promise.all([
        apiClient.get<HousingUnit[]>('/units'),
        apiClient.get<Occupancy[]>('/occupancies'),
        apiClient.get<Vehicle[]>('/vehicles'),
        apiClient.get<Alicuota[]>('/alicuotas'),
        apiClient.get<Incident[]>('/incidents'),
        apiClient.get<Reservation[]>('/reservations'),
      ]);

      const targetUnit =
        residentType === 'ARRENDATARIO' && resUnits.data.length > 1
          ? resUnits.data[1]
          : resUnits.data.length > 0
          ? resUnits.data[0]
          : null;

      setUnit(targetUnit);

      if (targetUnit) {
        const occ = resOccs.data.find((o) => o.unit_id === targetUnit.id) || null;
        setOccupancy(occ);

        const myVehicles = resVehicles.data.filter((v) => v.unit_id === targetUnit.id);
        setVehicles(myVehicles);
      }

      setAlicuotas(resAli.data);
      setIncidents(resInc.data);
      setReservations(resRes.data);
    } catch (err) {
      console.error('Error al cargar datos del residente:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchResidentData();
  }, [residentType]);

  const handleOpenPayment = (ali: Alicuota) => {
    setSelectedAlicuota(ali);
    setPaymentForm({
      amount: ali.totalAmount,
      referenceNumber: '',
      bankName: 'Banco Pichincha',
    });
    setPaymentModalOpen(true);
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAlicuota || !paymentForm.referenceNumber.trim()) return;
    try {
      await apiClient.post('/payments', {
        alicuotaId: selectedAlicuota.id,
        residentId: user?.userId ? Number(user.userId) : 3,
        residentName: user?.username || 'Residente',
        amount: paymentForm.amount,
        referenceNumber: paymentForm.referenceNumber.trim(),
        bankName: paymentForm.bankName,
        proofFileUrl: `/proofs/comprobante_${selectedAlicuota.unitCode}_${Date.now()}.pdf`,
        paymentDate: new Date().toISOString().split('T')[0],
      });
      setMessage({
        text: 'Comprobante registrado con éxito. Su estado queda en "PENDIENTE DE VALIDACIÓN" hasta cotejo bancario.',
        type: 'success',
      });
      setPaymentModalOpen(false);
      fetchResidentData();
    } catch {
      setMessage({ text: 'Error al enviar comprobante de pago', type: 'danger' });
    }
  };

  const handleCreateIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post('/incidents', {
        ...incidentForm,
        location: incidentForm.location || unit?.numero_unidad || 'Mi Vivienda',
        reportedByUserId: user?.userId ? Number(user.userId) : 3,
        reportedByName: user?.username || 'Residente',
        reportedByRole: 'RESIDENT',
      });
      setMessage({
        text: 'Incidencia enviada. Se notificó al Administrador y a la Garita para su atención.',
        type: 'success',
      });
      setIncidentModalOpen(false);
      setIncidentForm({ title: '', description: '', location: '', priority: 'MEDIA' });
      fetchResidentData();
    } catch {
      setMessage({ text: 'Error al reportar la incidencia', type: 'danger' });
    }
  };

  const handleCreateReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post('/reservations', {
        amenityId: reservationForm.amenityId,
        amenityName: reservationForm.amenityName,
        residentId: user?.userId ? Number(user.userId) : 3,
        residentName: user?.username || 'Residente',
        residentType: residentType === 'DUENO' ? 'PROPIETARIO' : 'ARRENDATARIO',
        unitCode: unit?.numero_unidad || 'MZ1-V01',
        reservationDate: reservationForm.reservationDate,
        startTime: reservationForm.startTime,
        endTime: reservationForm.endTime,
      });
      setMessage({
        text: 'Solicitud de reserva ingresada. La administración revisará la disponibilidad y el depósito.',
        type: 'success',
      });
      setReservationModalOpen(false);
      fetchResidentData();
    } catch {
      setMessage({ text: 'Error al solicitar reserva', type: 'danger' });
    }
  };

  if (isLoading) {
    return (
      <div className="text-center py-5">
        <div className="spinner-border text-primary" role="status">
          <span className="visually-hidden">Cargando...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="container-fluid p-0">
      {/* Banner Principal con Selector de Modalidad e Iconos */}
      <div className="card text-white border-0 shadow-sm mb-4 rounded-4 overflow-hidden" style={{ backgroundColor: '#0f172a' }}>
        <div className="card-body p-4 d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3">
          <div>
            <div className="d-flex align-items-center gap-2 mb-2">
              <span className="badge bg-primary bg-opacity-25 text-primary border border-primary border-opacity-25 px-2.5 py-1.5 rounded-2 d-flex align-items-center gap-1.5 small text-uppercase fw-semibold">
                <i className="bi bi-person-vcard"></i>
                <span>Portal del Residente</span>
              </span>
            </div>
            <h4 className="fw-bold mb-1 d-flex align-items-center gap-2">
              <span>Bienvenido, {user?.username}</span>
            </h4>
            <p className="text-white-50 small mb-0">
              {residentType === 'DUENO'
                ? 'Panel de Propietario: Títulos de propiedad, escrituras, catastro y supervisión de inmueble en arriendo.'
                : 'Panel de Inquilino: Estado de alícuotas mensuales, pagos, contrato de arriendo y vehículos para garita.'}
            </p>
          </div>

          <div className="d-flex flex-wrap gap-2">
            <button
              onClick={() => setIncidentModalOpen(true)}
              className="btn btn-warning btn-sm fw-medium d-flex align-items-center gap-1.5 shadow-xs"
              type="button"
            >
              <i className="bi bi-exclamation-triangle-fill"></i>
              <span>Reportar Novedad</span>
            </button>
            <button
              onClick={() => setReservationModalOpen(true)}
              className="btn btn-info btn-sm fw-medium d-flex align-items-center gap-1.5 shadow-xs text-dark"
              type="button"
            >
              <i className="bi bi-calendar-plus-fill"></i>
              <span>Reservar Área</span>
            </button>
            <div className="btn-group shadow-xs" role="group" aria-label="Tipo de Residencia">
              <button
                type="button"
                onClick={() => setResidentType('DUENO')}
                className={`btn btn-sm d-flex align-items-center gap-1.5 ${
                  residentType === 'DUENO' ? 'btn-primary active fw-semibold' : 'btn-outline-light'
                }`}
              >
                <i className="bi bi-house-check-fill"></i>
                <span>Propietario</span>
              </button>
              <button
                type="button"
                onClick={() => setResidentType('ARRENDATARIO')}
                className={`btn btn-sm d-flex align-items-center gap-1.5 ${
                  residentType === 'ARRENDATARIO' ? 'btn-success active fw-semibold' : 'btn-outline-light'
                }`}
              >
                <i className="bi bi-key-fill"></i>
                <span>Arrendatario</span>
              </button>
            </div>
          </div>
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

      {/* ========================================================================= */}
      {/* SECCIÓN 1: VISTA EXCLUSIVA PARA EL DUEÑO DE CASA (PROPIETARIO)           */}
      {/* ========================================================================= */}
      {residentType === 'DUENO' && (
        <>
          {/* Ficha Patrimonial y Escrituras */}
          <div className="card shadow-xs border-0 mb-4 rounded-3">
            <div className="card-header bg-white py-3 d-flex justify-content-between align-items-center border-bottom">
              <div>
                <h6 className="fw-bold text-dark mb-0 d-flex align-items-center gap-2">
                  <i className="bi bi-file-earmark-lock2-fill text-primary"></i>
                  <span>Título de Propiedad, Escrituras y Ficha Catastral</span>
                </h6>
                <small className="text-secondary">Información legal y patrimonial reservada exclusivamente para el titular</small>
              </div>
              <button
                type="button"
                onClick={() => alert('Generando copia certificada de escrituras notariales en PDF...')}
                className="btn btn-outline-primary btn-sm d-flex align-items-center gap-1.5"
              >
                <i className="bi bi-file-earmark-pdf"></i>
                <span>Descargar Escrituras (PDF)</span>
              </button>
            </div>

            <div className="card-body">
              <div className="row g-3 mb-3">
                <div className="col-12 col-md-4">
                  <div className="p-3 bg-light rounded-3 border">
                    <span className="text-muted small fw-bold text-uppercase d-flex align-items-center gap-1.5 mb-1">
                      <i className="bi bi-building"></i>
                      <span>Notaría & Inscripción</span>
                    </span>
                    <div className="fw-bold text-dark">Notaría Décima Sexta de Quito</div>
                    <small className="text-muted">Tomo: 8 • Folio: 452 • Inscripción #2024-819</small>
                  </div>
                </div>

                <div className="col-12 col-md-4">
                  <div className="p-3 bg-light rounded-3 border">
                    <span className="text-muted small fw-bold text-uppercase d-flex align-items-center gap-1.5 mb-1">
                      <i className="bi bi-geo-alt"></i>
                      <span>Clave Catastral Municipal</span>
                    </span>
                    <div className="fw-bold text-primary font-monospace">
                      {unit?.codigo_catastral || 'CAT-2026-T101'}
                    </div>
                    <small className="text-muted">Predio Urbano en Propiedad Horizontal</small>
                  </div>
                </div>

                <div className="col-12 col-md-4">
                  <div className="p-3 bg-light rounded-3 border">
                    <span className="text-muted small fw-bold text-uppercase d-flex align-items-center gap-1.5 mb-1">
                      <i className="bi bi-pie-chart"></i>
                      <span>Coeficiente de Copropiedad</span>
                    </span>
                    <div className="fw-bold text-success font-monospace">
                      {(Number(unit?.alicuota_coeficiente || 0.0125) * 100).toFixed(4)}%
                    </div>
                    <small className="text-muted">Participación en áreas comunes y derecho a voto en Asamblea</small>
                  </div>
                </div>
              </div>

              <div className="row g-2 pt-2 border-top small text-secondary">
                <div className="col-6 col-md-3">
                  <span className="d-block text-muted">Vivienda</span>
                  <span className="fw-bold text-dark">{unit?.numero_unidad || 'DPTO-101'}</span>
                </div>
                <div className="col-6 col-md-3">
                  <span className="d-block text-muted">Área Construida</span>
                  <span className="fw-bold text-dark">{unit?.area_m2 || '95.50'} m²</span>
                </div>
                <div className="col-6 col-md-3">
                  <span className="d-block text-muted">Parqueaderos Titulados</span>
                  <span className="fw-bold text-dark">{unit?.parqueaderos || 1} Espacio (Subsuelo 1)</span>
                </div>
                <div className="col-6 col-md-3">
                  <span className="d-block text-muted">Bodega Titulada</span>
                  <span className="fw-bold text-dark">Bodega #{unit?.bodegas || 1}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Información de la Propiedad en Arriendo */}
          <div className="card shadow-xs border-0 mb-4 rounded-3">
            <div className="card-header bg-white py-3 d-flex justify-content-between align-items-center border-bottom">
              <div>
                <h6 className="fw-bold text-dark mb-0 d-flex align-items-center gap-2">
                  <i className="bi bi-key-fill text-success"></i>
                  <span>Control de Inmueble en Arrendamiento</span>
                </h6>
                <small className="text-secondary">Datos del contrato vigente, inquilino y garantía</small>
              </div>
              <span className="badge bg-primary-subtle text-primary border border-primary-subtle d-flex align-items-center gap-1">
                <i className="bi bi-check-circle"></i>
                <span>Propiedad Arrendada</span>
              </span>
            </div>

            <div className="card-body">
              <div className="row g-3">
                <div className="col-12 col-md-3">
                  <div className="p-3 bg-light rounded-3 border h-100">
                    <small className="text-muted d-block fw-bold text-uppercase" style={{ fontSize: '0.72rem' }}>Inquilino Registrado</small>
                    <div className="fw-bold text-dark mt-1">
                      {occupancy?.inquilino_nombre || 'Luis Alberto Castro Molina'}
                    </div>
                    <small className="text-muted d-block">
                      CI: {occupancy?.inquilino_identificacion || '0912345675'}
                    </small>
                    <small className="text-muted">
                      Tel: {occupancy?.inquilino_telefono || '0991234567'}
                    </small>
                  </div>
                </div>

                <div className="col-12 col-md-3">
                  <div className="p-3 bg-light rounded-3 border h-100">
                    <small className="text-muted d-block fw-bold text-uppercase" style={{ fontSize: '0.72rem' }}>Renta Mensual Acordada</small>
                    <h4 className="fw-bold text-primary mb-0 mt-1">
                      ${Number(occupancy?.monto_alquiler || 550).toFixed(2)}
                    </h4>
                    <small className="text-muted">Cobro primeros 5 días</small>
                  </div>
                </div>

                <div className="col-12 col-md-3">
                  <div className="p-3 bg-light rounded-3 border h-100">
                    <small className="text-muted d-block fw-bold text-uppercase" style={{ fontSize: '0.72rem' }}>Depósito en Garantía</small>
                    <h4 className="fw-bold text-success mb-0 mt-1">
                      ${Number(occupancy?.monto_garantia || 1100).toFixed(2)}
                    </h4>
                    <small className="text-muted">Custodiado por administración</small>
                  </div>
                </div>

                <div className="col-12 col-md-3">
                  <div className="p-3 bg-light rounded-3 border h-100">
                    <small className="text-muted d-block fw-bold text-uppercase" style={{ fontSize: '0.72rem' }}>Vigencia del Contrato</small>
                    <div className="fw-bold text-dark mt-1">
                      {occupancy?.contrato_inicio || '2026-01-01'} al {occupancy?.contrato_fin || '2026-12-31'}
                    </div>
                    <span className="badge bg-success-subtle text-success border border-success-subtle mt-1">Vigente</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ========================================================================= */}
      {/* SECCIÓN FINANCIERA INTERACTIVA PARA EL RESIDENTE                         */}
      {/* ========================================================================= */}
      <div className="card shadow-xs border-0 mb-4 rounded-3">
        <div className="card-header bg-white py-3 d-flex justify-content-between align-items-center border-bottom">
          <div>
            <h6 className="fw-bold text-dark mb-0 d-flex align-items-center gap-2">
              <i className="bi bi-cash-stack text-success"></i>
              <span>Mis Alícuotas y Pagos Registrados</span>
            </h6>
            <small className="text-secondary">
              Consulte sus valores y reporte pagos por transferencia bancaria (El pago vence el 15 de cada mes)
            </small>
          </div>
        </div>

        <div className="card-body p-0">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light small text-uppercase">
                <tr>
                  <th>Periodo</th>
                  <th>Vivienda</th>
                  <th>Vencimiento</th>
                  <th>Base</th>
                  <th>Recargo Mora (20%)</th>
                  <th>Total</th>
                  <th>Estado</th>
                  <th className="text-end">Acción</th>
                </tr>
              </thead>
              <tbody className="small">
                {alicuotas.map((ali) => (
                  <tr key={ali.id}>
                    <td className="fw-bold">{ali.period}</td>
                    <td><span className="badge bg-light text-dark border">{ali.unitCode}</span></td>
                    <td>{ali.dueDate}</td>
                    <td>${ali.baseAmount.toFixed(2)}</td>
                    <td className={ali.lateFee > 0 ? 'text-danger fw-bold' : 'text-secondary'}>
                      ${ali.lateFee.toFixed(2)}
                    </td>
                    <td className="fw-bold fs-6">${ali.totalAmount.toFixed(2)}</td>
                    <td>
                      {ali.status === 'PAGADO' && (
                        <span className="badge bg-success-subtle text-success border border-success-subtle d-inline-flex align-items-center gap-1">
                          <i className="bi bi-check-circle-fill"></i> PAGADO
                        </span>
                      )}
                      {ali.status === 'PENDIENTE' && (
                        <span className="badge bg-primary-subtle text-primary border border-primary-subtle d-inline-flex align-items-center gap-1">
                          <i className="bi bi-clock"></i> PENDIENTE
                        </span>
                      )}
                      {ali.status === 'VENCIDO' && (
                        <span className="badge bg-danger-subtle text-danger border border-danger-subtle d-inline-flex align-items-center gap-1">
                          <i className="bi bi-exclamation-octagon-fill"></i> VENCIDO (+20% MORA)
                        </span>
                      )}
                    </td>
                    <td className="text-end">
                      {ali.status !== 'PAGADO' ? (
                        <button
                          onClick={() => handleOpenPayment(ali)}
                          className="btn btn-outline-primary btn-sm d-inline-flex align-items-center gap-1"
                          type="button"
                        >
                          <i className="bi bi-cloud-arrow-up"></i>
                          <span>Subir Comprobante</span>
                        </button>
                      ) : (
                        <span className="badge bg-light text-success border py-1.5 px-2">
                          <i className="bi bi-receipt me-1"></i> Recibo Oficial Emitido
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SECCIÓN DE INCIDENCIAS & RESERVAS ACTIVAS DEL RESIDENTE                    */}
      {/* ========================================================================= */}
      <div className="row g-3 mb-4">
        {/* Incidencias del Residente */}
        <div className="col-12 col-md-6">
          <div className="card shadow-xs border-0 h-100 rounded-3">
            <div className="card-header bg-white py-3 d-flex justify-content-between align-items-center border-bottom">
              <h6 className="fw-bold mb-0 d-flex align-items-center gap-2">
                <i className="bi bi-tools text-warning"></i>
                <span>Mis Incidencias Reportadas</span>
              </h6>
              <span className="badge bg-secondary-subtle text-secondary border">{incidents.length} Registradas</span>
            </div>
            <div className="card-body p-0">
              <div className="list-group list-group-flush small">
                {incidents.slice(0, 3).map((inc) => (
                  <div key={inc.id} className="list-group-item d-flex justify-content-between align-items-center py-2.5">
                    <div>
                      <div className="fw-bold text-dark">{inc.title}</div>
                      <small className="text-muted">{inc.code} • Prioridad: {inc.priority}</small>
                    </div>
                    <span className="badge bg-primary-subtle text-primary border border-primary-subtle">{inc.status}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Reservas de Áreas Comunes */}
        <div className="col-12 col-md-6">
          <div className="card shadow-xs border-0 h-100 rounded-3">
            <div className="card-header bg-white py-3 d-flex justify-content-between align-items-center border-bottom">
              <h6 className="fw-bold mb-0 d-flex align-items-center gap-2">
                <i className="bi bi-calendar-event text-info"></i>
                <span>Mis Reservas de Instalaciones</span>
              </h6>
              <span className="badge bg-secondary-subtle text-secondary border">{reservations.length} Solicitudes</span>
            </div>
            <div className="card-body p-0">
              <div className="list-group list-group-flush small">
                {reservations.slice(0, 3).map((res) => (
                  <div key={res.id} className="list-group-item d-flex justify-content-between align-items-center py-2.5">
                    <div>
                      <div className="fw-bold text-dark">{res.amenityName}</div>
                      <small className="text-muted">
                        Fecha: {res.reservationDate.split('T')[0]} ({res.startTime} - {res.endTime})
                      </small>
                    </div>
                    <span className="badge bg-success-subtle text-success border border-success-subtle">{res.status}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SECCIÓN DE VEHÍCULOS PARA GARITA                                          */}
      {/* ========================================================================= */}
      <div className="card shadow-xs border-0 mb-4 rounded-3">
        <div className="card-header bg-white py-3 border-bottom">
          <h6 className="fw-bold text-dark mb-0 d-flex align-items-center gap-2">
            <i className="bi bi-car-front-fill text-primary"></i>
            <span>Vehículos Autorizados para Garita</span>
          </h6>
          <small className="text-secondary">Vehículos con acceso automático habilitado con Tag RFID</small>
        </div>

        <div className="card-body">
          {vehicles.length === 0 ? (
            <div className="text-muted text-center py-4 small">
              <i className="bi bi-car-front fs-2 text-muted d-block mb-1"></i>
              No tienes vehículos registrados actualmente para esta vivienda.
            </div>
          ) : (
            <div className="row g-3">
              {vehicles.map((v) => (
                <div className="col-12 col-md-4" key={v.id}>
                  <div className="p-3 bg-light rounded-3 border">
                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <span className="fs-5 fw-bold font-monospace text-dark">{v.placa}</span>
                      <span className="badge bg-success-subtle text-success border border-success-subtle">
                        {v.activo ? 'AUTORIZADO' : 'INACTIVO'}
                      </span>
                    </div>
                    <div className="small text-secondary">
                      <div className="fw-bold text-dark">{v.marca} {v.modelo}</div>
                      <div>Color: {v.color}</div>
                      <div className="text-primary font-monospace mt-1 d-flex align-items-center gap-1">
                        <i className="bi bi-broadcast"></i>
                        <span>Tag: {v.tag_garita || 'Sin Tag'}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modal Subir Comprobante de Pago */}
      {paymentModalOpen && selectedAlicuota && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow-lg border-0">
              <form onSubmit={handleSubmitPayment}>
                <div className="modal-header border-bottom">
                  <h5 className="modal-title fs-6 fw-bold d-flex align-items-center gap-2 text-primary">
                    <i className="bi bi-cloud-arrow-up-fill"></i>
                    <span>Reportar Pago de Alícuota</span>
                  </h5>
                  <button type="button" className="btn-close" onClick={() => setPaymentModalOpen(false)}></button>
                </div>
                <div className="modal-body">
                  <div className="alert alert-light border small py-2 mb-3">
                    <strong>Vivienda:</strong> {selectedAlicuota.unitCode}<br />
                    <strong>Periodo:</strong> {selectedAlicuota.period}<br />
                    <strong>Monto Total a Cancelar:</strong> ${selectedAlicuota.totalAmount.toFixed(2)}
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Banco Emisor</label>
                    <select
                      className="form-select form-select-sm"
                      value={paymentForm.bankName}
                      onChange={(e) => setPaymentForm({ ...paymentForm, bankName: e.target.value })}
                    >
                      <option value="Banco Pichincha">Banco Pichincha</option>
                      <option value="Banco Guayaquil">Banco Guayaquil</option>
                      <option value="Produbanco">Produbanco</option>
                      <option value="Banco Bolivariano">Banco Bolivariano</option>
                    </select>
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">N° de Comprobante / Transacción</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="Ej. TRANSF-994821"
                      value={paymentForm.referenceNumber}
                      onChange={(e) => setPaymentForm({ ...paymentForm, referenceNumber: e.target.value })}
                      required
                    />
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Monto Pagado ($ USD)</label>
                    <input
                      type="number"
                      step="0.01"
                      className="form-control form-control-sm"
                      value={paymentForm.amount}
                      onChange={(e) => setPaymentForm({ ...paymentForm, amount: parseFloat(e.target.value) || 0 })}
                      required
                    />
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Adjuntar Foto o PDF del Depósito</label>
                    <input
                      type="file"
                      className="form-control form-control-sm"
                      accept="image/*,application/pdf"
                    />
                    <small className="text-secondary" style={{ fontSize: '0.75rem' }}>
                      Formatos soportados: JPG, PNG o PDF hasta 5MB.
                    </small>
                  </div>
                </div>
                <div className="modal-footer border-top">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPaymentModalOpen(false)}>
                    Cancelar
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm d-flex align-items-center gap-1.5">
                    <i className="bi bi-send-fill"></i>
                    <span>Enviar Comprobante</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Modal Reportar Incidencia Residente */}
      {incidentModalOpen && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow-lg border-0">
              <form onSubmit={handleCreateIncident}>
                <div className="modal-header border-bottom">
                  <h5 className="modal-title fs-6 fw-bold d-flex align-items-center gap-2 text-warning">
                    <i className="bi bi-exclamation-triangle-fill"></i>
                    <span>Reportar Novedad o Daño</span>
                  </h5>
                  <button type="button" className="btn-close" onClick={() => setIncidentModalOpen(false)}></button>
                </div>
                <div className="modal-body">
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Título de la Incidencia</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="Ej. Fuga en llave exterior, falla de iluminación común"
                      value={incidentForm.title}
                      onChange={(e) => setIncidentForm({ ...incidentForm, title: e.target.value })}
                      required
                    />
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Ubicación</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder={`Ej. Frente a ${unit?.numero_unidad || 'mi vivienda'}`}
                      value={incidentForm.location}
                      onChange={(e) => setIncidentForm({ ...incidentForm, location: e.target.value })}
                      required
                    />
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Prioridad</label>
                    <select
                      className="form-select form-select-sm"
                      value={incidentForm.priority}
                      onChange={(e) => setIncidentForm({ ...incidentForm, priority: e.target.value })}
                    >
                      <option value="BAJA">Baja</option>
                      <option value="MEDIA">Media</option>
                      <option value="ALTA">Alta</option>
                      <option value="URGENTE">Urgente</option>
                    </select>
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Descripción del Problema</label>
                    <textarea
                      className="form-control form-control-sm"
                      rows={3}
                      placeholder="Describa brevemente lo ocurrido..."
                      value={incidentForm.description}
                      onChange={(e) => setIncidentForm({ ...incidentForm, description: e.target.value })}
                      required
                    ></textarea>
                  </div>
                </div>
                <div className="modal-footer border-top">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setIncidentModalOpen(false)}>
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

      {/* Modal Reservar Área Común */}
      {reservationModalOpen && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow-lg border-0">
              <form onSubmit={handleCreateReservation}>
                <div className="modal-header border-bottom">
                  <h5 className="modal-title fs-6 fw-bold d-flex align-items-center gap-2 text-info">
                    <i className="bi bi-calendar-plus-fill"></i>
                    <span>Solicitar Reserva de Área Común</span>
                  </h5>
                  <button type="button" className="btn-close" onClick={() => setReservationModalOpen(false)}></button>
                </div>
                <div className="modal-body">
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Instalación / Área</label>
                    <select
                      className="form-select form-select-sm"
                      value={reservationForm.amenityName}
                      onChange={(e) => {
                        const name = e.target.value;
                        const id = name.includes('BBQ') ? 2 : name.includes('Cancha') ? 3 : 1;
                        setReservationForm({ ...reservationForm, amenityId: id, amenityName: name });
                      }}
                    >
                      <option value="Casa Barrial / Salón Comunal">Casa Barrial / Salón Comunal (Depósito $35)</option>
                      <option value="Área BBQ y Pérgola">Área BBQ y Pérgola (Depósito $20)</option>
                      <option value="Cancha de Uso Múltiple">Cancha de Uso Múltiple (Sin depósito)</option>
                    </select>
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Fecha del Evento</label>
                    <input
                      type="date"
                      className="form-control form-control-sm"
                      value={reservationForm.reservationDate}
                      onChange={(e) => setReservationForm({ ...reservationForm, reservationDate: e.target.value })}
                      required
                    />
                  </div>
                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Hora Inicio</label>
                      <input
                        type="time"
                        className="form-control form-control-sm"
                        value={reservationForm.startTime}
                        onChange={(e) => setReservationForm({ ...reservationForm, startTime: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Hora Fin</label>
                      <input
                        type="time"
                        className="form-control form-control-sm"
                        value={reservationForm.endTime}
                        onChange={(e) => setReservationForm({ ...reservationForm, endTime: e.target.value })}
                        required
                      />
                    </div>
                  </div>
                </div>
                <div className="modal-footer border-top">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setReservationModalOpen(false)}>
                    Cancelar
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm d-flex align-items-center gap-1.5">
                    <i className="bi bi-calendar-check-fill"></i>
                    <span>Solicitar Reserva</span>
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
