import React, { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { HousingUnit, Occupancy, Vehicle } from '../types/property';

export const ResidentView: React.FC = () => {
  const { user } = useAuth();
  const [unit, setUnit] = useState<HousingUnit | null>(null);
  const [occupancy, setOccupancy] = useState<Occupancy | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Determinar modalidad: 'DUENO' (Dueño de Casa) o 'ARRENDATARIO' (Inquilino)
  const isDefaultTenant = user?.username === 'lcastro';
  const [residentType, setResidentType] = useState<'DUENO' | 'ARRENDATARIO'>(
    isDefaultTenant ? 'ARRENDATARIO' : 'DUENO'
  );

  useEffect(() => {
    const fetchResidentData = async () => {
      setIsLoading(true);
      try {
        const [resUnits, resOccs, resVehicles] = await Promise.all([
          apiClient.get<HousingUnit[]>('/units'),
          apiClient.get<Occupancy[]>('/occupancies'),
          apiClient.get<Vehicle[]>('/vehicles'),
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
      } catch (err) {
        console.error('Error al cargar datos del residente:', err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchResidentData();
  }, [residentType]);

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
      {/* Banner Principal con Selector de Modalidad */}
      <div className="card bg-dark text-white border-0 shadow-sm mb-4">
        <div className="card-body p-4 d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3">
          <div>
            <span className="badge bg-secondary mb-2 text-uppercase">Portal del Residente</span>
            <h4 className="fw-bold mb-1">Bienvenido, {user?.username}</h4>
            <p className="text-light opacity-75 small mb-0">
              {residentType === 'DUENO'
                ? 'Panel de Propietario: Títulos de propiedad, escrituras, catastro y supervisión de inmueble en arriendo.'
                : 'Panel de Inquilino: Estado de alícuotas mensuales, pagos, contrato de arriendo y vehículos para garita.'}
            </p>
          </div>

          {/* Selector de Tipo de Residencia */}
          <div className="btn-group" role="group" aria-label="Tipo de Residencia">
            <button
              type="button"
              onClick={() => setResidentType('DUENO')}
              className={`btn btn-sm ${
                residentType === 'DUENO' ? 'btn-primary active' : 'btn-outline-light'
              }`}
            >
              Dueño de Casa (Propietario)
            </button>
            <button
              type="button"
              onClick={() => setResidentType('ARRENDATARIO')}
              className={`btn btn-sm ${
                residentType === 'ARRENDATARIO' ? 'btn-success active' : 'btn-outline-light'
              }`}
            >
              Arrendatario (Inquilino)
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SECCIÓN 1: VISTA EXCLUSIVA PARA EL DUEÑO DE CASA (PROPIETARIO)           */}
      {/* ========================================================================= */}
      {residentType === 'DUENO' && (
        <>
          {/* Ficha Patrimonial y Escrituras */}
          <div className="card shadow-sm border-0 mb-4">
            <div className="card-header bg-white py-3 d-flex justify-content-between align-items-center">
              <div>
                <h6 className="fw-bold text-dark mb-0">
                  Título de Propiedad, Escrituras y Ficha Catastral
                </h6>
                <small className="text-muted">Información legal y patrimonial del propietario titular</small>
              </div>
              <button
                type="button"
                onClick={() => alert('Descargando copia legal certificada de escrituras (PDF)...')}
                className="btn btn-outline-primary btn-sm"
              >
                Descargar Escrituras (PDF)
              </button>
            </div>

            <div className="card-body">
              <div className="row g-3 mb-3">
                <div className="col-12 col-md-4">
                  <div className="p-3 bg-light rounded border">
                    <span className="text-muted small fw-bold text-uppercase d-block mb-1">
                      Notaría & Inscripción
                    </span>
                    <div className="fw-bold text-dark">Notaría Décima Sexta de Quito</div>
                    <small className="text-muted">Tomo: 8 • Folio: 452 • Inscripción #2024-819</small>
                  </div>
                </div>

                <div className="col-12 col-md-4">
                  <div className="p-3 bg-light rounded border">
                    <span className="text-muted small fw-bold text-uppercase d-block mb-1">
                      Clave Catastral Municipal
                    </span>
                    <div className="fw-bold text-primary font-monospace">
                      {unit?.codigo_catastral || 'CAT-2026-T101'}
                    </div>
                    <small className="text-muted">Predio Urbano en Propiedad Horizontal</small>
                  </div>
                </div>

                <div className="col-12 col-md-4">
                  <div className="p-3 bg-light rounded border">
                    <span className="text-muted small fw-bold text-uppercase d-block mb-1">
                      Coeficiente de Copropiedad
                    </span>
                    <div className="fw-bold text-success font-monospace">
                      {(Number(unit?.alicuota_coeficiente || 0.0125) * 100).toFixed(4)}%
                    </div>
                    <small className="text-muted">Participación en áreas comunales</small>
                  </div>
                </div>
              </div>

              <div className="row g-2 pt-2 border-top">
                <div className="col-6 col-md-3">
                  <small className="text-muted d-block">Vivienda</small>
                  <span className="fw-bold">{unit?.numero_unidad || 'DPTO-101'}</span>
                </div>
                <div className="col-6 col-md-3">
                  <small className="text-muted d-block">Área Construida</small>
                  <span className="fw-bold">{unit?.area_m2 || '95.50'} m²</span>
                </div>
                <div className="col-6 col-md-3">
                  <small className="text-muted d-block">Parqueaderos Titulados</small>
                  <span className="fw-bold">{unit?.parqueaderos || 1} Espacio (Subsuelo 1)</span>
                </div>
                <div className="col-6 col-md-3">
                  <small className="text-muted d-block">Bodega Titulada</small>
                  <span className="fw-bold">Bodega #{unit?.bodegas || 1}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Información de la Propiedad en Arriendo */}
          <div className="card shadow-sm border-0 mb-4">
            <div className="card-header bg-white py-3 d-flex justify-content-between align-items-center">
              <div>
                <h6 className="fw-bold text-dark mb-0">Control de Inmueble en Arrendamiento</h6>
                <small className="text-muted">Datos del contrato vigente, inquilino y garantía</small>
              </div>
              <span className="badge bg-primary">Propiedad Arrendada</span>
            </div>

            <div className="card-body">
              <div className="row g-3 mb-3">
                <div className="col-12 col-md-3">
                  <div className="p-3 bg-light rounded border">
                    <small className="text-muted d-block fw-bold">Inquilino Registrado</small>
                    <div className="fw-bold text-dark">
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
                  <div className="p-3 bg-light rounded border">
                    <small className="text-muted d-block fw-bold">Renta Mensual Acordada</small>
                    <h4 className="fw-bold text-primary mb-0">
                      ${Number(occupancy?.monto_alquiler || 550).toFixed(2)}
                    </h4>
                    <small className="text-muted">Cobro primeros 5 días</small>
                  </div>
                </div>

                <div className="col-12 col-md-3">
                  <div className="p-3 bg-light rounded border">
                    <small className="text-muted d-block fw-bold">Depósito en Garantía</small>
                    <h4 className="fw-bold text-success mb-0">
                      ${Number(occupancy?.monto_garantia || 1100).toFixed(2)}
                    </h4>
                    <small className="text-muted">Custodiado por administración</small>
                  </div>
                </div>

                <div className="col-12 col-md-3">
                  <div className="p-3 bg-light rounded border">
                    <small className="text-muted d-block fw-bold">Vigencia del Contrato</small>
                    <div className="fw-bold text-dark">
                      {occupancy?.contrato_inicio || '2026-01-01'} al {occupancy?.contrato_fin || '2026-12-31'}
                    </div>
                    <span className="badge bg-success mt-1">Vigente</span>
                  </div>
                </div>
              </div>

              <div className="alert alert-info py-2 small mb-0" role="alert">
                Como dueño de casa, tu inquilino se encuentra habilitado para el acceso por garita y el pago de expensas del mes.
              </div>
            </div>
          </div>
        </>
      )}

      {/* ========================================================================= */}
      {/* SECCIÓN 2: VISTA EXCLUSIVA PARA EL ARRENDATARIO (INQUILINO)              */}
      {/* ========================================================================= */}
      {residentType === 'ARRENDATARIO' && (
        <>
          {/* Alícuotas y Expensas por Pagar (Sin acceso a escrituras) */}
          <div className="card shadow-sm border-0 mb-4">
            <div className="card-header bg-white py-3 d-flex justify-content-between align-items-center">
              <div>
                <h6 className="fw-bold text-dark mb-0">Mis Alícuotas y Expensas Mensuales</h6>
                <small className="text-muted">Control de valores por pagar, fechas de corte y pagos registrados</small>
              </div>
              <span className="badge bg-success">Al Día</span>
            </div>

            <div className="card-body">
              <div className="row g-3 mb-4">
                <div className="col-12 col-md-4">
                  <div className="card bg-dark text-white h-100">
                    <div className="card-body">
                      <small className="text-secondary d-block fw-bold text-uppercase">Expensa Mes Actual</small>
                      <h2 className="fw-bold text-white mb-1">$65.00</h2>
                      <small className="text-warning d-block">
                        Pagar antes del 10 para evitar 20% de mora
                      </small>
                    </div>
                  </div>
                </div>

                <div className="col-12 col-md-4">
                  <div className="card bg-light border h-100">
                    <div className="card-body">
                      <small className="text-muted d-block fw-bold text-uppercase">Vivienda que Habitas</small>
                      <h5 className="fw-bold text-dark mb-1">{unit?.numero_unidad || 'DPTO-102'}</h5>
                      <small className="text-muted d-block">
                        Sector: {unit?.block?.nombre || 'Torre Vista Hermosa'}
                      </small>
                      <small className="text-muted">1 Parqueadero asignado</small>
                    </div>
                  </div>
                </div>

                <div className="col-12 col-md-4">
                  <div className="card bg-light border h-100">
                    <div className="card-body">
                      <small className="text-muted d-block fw-bold text-uppercase">Mi Contrato de Arriendo</small>
                      <h6 className="fw-bold text-dark mb-1">
                        Vence: {occupancy?.contrato_fin || '31/Diciembre/2026'}
                      </h6>
                      <small className="text-muted d-block">
                        Canon Mensual: ${Number(occupancy?.monto_alquiler || 550).toFixed(2)}
                      </small>
                      <span className="badge bg-success mt-1">Habilitado por el Propietario</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Historial de Comprobantes Recientes */}
              <h6 className="text-muted small fw-bold text-uppercase mb-2">Últimos Pagos Registrados</h6>
              <div className="table-responsive">
                <table className="table table-hover table-bordered align-middle small mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Concepto</th>
                      <th>Forma de Pago</th>
                      <th>Valor</th>
                      <th>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="fw-bold">Alícuota Ordinaria - Octubre 2026</td>
                      <td className="text-muted">Transferencia Bancaria</td>
                      <td className="fw-bold text-dark">$65.00</td>
                      <td><span className="badge bg-success">PAGADO</span></td>
                    </tr>
                    <tr>
                      <td className="fw-bold">Alícuota Ordinaria - Septiembre 2026</td>
                      <td className="text-muted">Depósito en Ventanilla</td>
                      <td className="fw-bold text-dark">$65.00</td>
                      <td><span className="badge bg-success">PAGADO</span></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Vehículos Autorizados del Inquilino para Garita */}
          <div className="card shadow-sm border-0 mb-4">
            <div className="card-header bg-white py-3">
              <h6 className="fw-bold text-dark mb-0">Mis Vehículos Habilitados para Garita</h6>
              <small className="text-muted">Vehículos autorizados para apertura de portones con Tag RFID</small>
            </div>

            <div className="card-body">
              {vehicles.length === 0 ? (
                <div className="text-muted text-center py-4 small">
                  No tienes vehículos registrados actualmente para esta vivienda.
                </div>
              ) : (
                <div className="row g-3">
                  {vehicles.map((v) => (
                    <div className="col-12 col-md-4" key={v.id}>
                      <div className="p-3 bg-light rounded border">
                        <div className="d-flex justify-content-between align-items-center mb-2">
                          <span className="fs-5 fw-bold font-monospace text-dark">{v.placa}</span>
                          <span className="badge bg-success">
                            {v.activo ? 'AUTORIZADO' : 'INACTIVO'}
                          </span>
                        </div>
                        <div className="small text-secondary">
                          <div className="fw-bold text-dark">{v.marca} {v.modelo}</div>
                          <div>Color: {v.color}</div>
                          <div className="text-primary font-monospace mt-1">
                            Tag RFID: {v.tag_garita || 'Sin Tag'}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
