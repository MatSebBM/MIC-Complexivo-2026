import React, { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { HousingUnit, Occupancy } from '../types/property';

export const OccupanciesView: React.FC = () => {
  const [occupancies, setOccupancies] = useState<Occupancy[]>([]);
  const [units, setUnits] = useState<HousingUnit[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  const [formData, setFormData] = useState({
    unit_id: '',
    estado_vivienda: 'ARRENDATARIO',
    inquilino_nombre: '',
    inquilino_identificacion: '',
    inquilino_telefono: '',
    inquilino_email: '',
    contrato_inicio: '',
    contrato_fin: '',
    monto_garantia: 500,
    monto_alquiler: 250,
    observaciones: '',
  });

  const { hasRole } = useAuth();
  const canWrite = hasRole(['ADMIN', 'OPERADOR']);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [resOcc, resUnits] = await Promise.all([
        apiClient.get<Occupancy[]>('/occupancies'),
        apiClient.get<HousingUnit[]>('/units'),
      ]);
      setOccupancies(resOcc.data);
      setUnits(resUnits.data);
      if (resUnits.data.length > 0 && !formData.unit_id) {
        setFormData((prev) => ({ ...prev, unit_id: resUnits.data[0].id }));
      }
    } catch (err) {
      console.error('Error fetching occupancies:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post('/occupancies', {
        ...formData,
        contrato_inicio: formData.contrato_inicio || null,
        contrato_fin: formData.contrato_fin || null,
        monto_garantia: Number(formData.monto_garantia) || 0,
        monto_alquiler: Number(formData.monto_alquiler) || 0,
      });
      setShowModal(false);
      fetchData();
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Error al registrar ocupación');
    }
  };

  const getUnitName = (unitId: string) => {
    const unit = units.find((u) => u.id === unitId);
    return unit ? `${unit.numero_unidad} (${unit.codigo_catastral})` : unitId;
  };

  const getEstadoBadgeClass = (estado: string) => {
    switch (estado) {
      case 'PROPIETARIO':
        return 'bg-success-subtle text-success border border-success-subtle';
      case 'ARRENDATARIO':
        return 'bg-primary-subtle text-primary border border-primary-subtle';
      case 'DESOCUPADO':
        return 'bg-warning-subtle text-warning-emphasis border border-warning-subtle';
      case 'EN_CONSTRUCCION':
        return 'bg-info-subtle text-info-emphasis border border-info-subtle';
      default:
        return 'bg-secondary-subtle text-secondary border';
    }
  };

  return (
    <div className="container-fluid p-0">
      {/* Encabezado */}
      <div className="d-flex flex-column flex-sm-row justify-content-between align-items-sm-center mb-4 gap-3 bg-white p-3 rounded-3 border shadow-xs">
        <div>
          <div className="d-flex align-items-center gap-2 mb-1">
            <span className="badge bg-primary-subtle text-primary border border-primary-subtle p-1.5 rounded-2">
              <i className="bi bi-person-lines-fill fs-5"></i>
            </span>
            <h4 className="fw-bold text-dark mb-0">Control de Ocupación e Inquilinos</h4>
          </div>
          <p className="text-secondary small mb-0">
            Registro de estados de vivienda, habitantes autorizados y contratos de arrendamiento vigentes
          </p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="btn btn-primary btn-sm d-flex align-items-center gap-1.5 fw-medium"
          >
            <i className="bi bi-plus-circle"></i>
            <span>Registrar Ocupación / Contrato</span>
          </button>
        )}
      </div>

      {/* Tabla de Ocupación */}
      <div className="card shadow-xs border-0 rounded-3">
        <div className="card-body p-0">
          {isLoading ? (
            <div className="text-center py-5">
              <div className="spinner-border text-primary" role="status">
                <span className="visually-hidden">Cargando...</span>
              </div>
            </div>
          ) : occupancies.length === 0 ? (
            <div className="text-center py-5 text-muted">
              <i className="bi bi-people fs-2 text-muted d-block mb-1"></i>
              <p className="mb-0">No hay registros de ocupación vigentes</p>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover mb-0 align-middle">
                <thead className="table-light small text-uppercase fw-semibold text-secondary">
                  <tr>
                    <th className="py-3 px-4"><i className="bi bi-house me-1"></i> Vivienda / Unidad</th>
                    <th className="py-3 px-4"><i className="bi bi-flag me-1"></i> Estado</th>
                    <th className="py-3 px-4"><i className="bi bi-person me-1"></i> Habitante / Inquilino</th>
                    <th className="py-3 px-4"><i className="bi bi-telephone me-1"></i> Contacto</th>
                    <th className="py-3 px-4"><i className="bi bi-calendar3 me-1"></i> Vigencia Contrato</th>
                    <th className="py-3 px-4"><i className="bi bi-cash me-1"></i> Valores (Renta / Garantía)</th>
                  </tr>
                </thead>
                <tbody className="small">
                  {occupancies.map((occ) => (
                    <tr key={occ.id}>
                      <td className="py-3 px-4 fw-bold text-dark">{getUnitName(occ.unit_id)}</td>
                      <td className="py-3 px-4">
                        <span className={`badge ${getEstadoBadgeClass(occ.estado_vivienda)}`}>
                          {occ.estado_vivienda}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {occ.inquilino_nombre ? (
                          <div>
                            <div className="fw-bold text-dark">{occ.inquilino_nombre}</div>
                            <div className="text-muted small font-monospace">
                              CI: {occ.inquilino_identificacion || 'N/A'}
                            </div>
                          </div>
                        ) : (
                          <span className="text-muted fst-italic">Propietario Residente</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {occ.inquilino_telefono || occ.inquilino_email ? (
                          <div className="text-secondary">
                            {occ.inquilino_telefono && (
                              <div><i className="bi bi-telephone me-1"></i> {occ.inquilino_telefono}</div>
                            )}
                            {occ.inquilino_email && (
                              <div><i className="bi bi-envelope me-1"></i> {occ.inquilino_email}</div>
                            )}
                          </div>
                        ) : (
                          <span className="text-muted">N/A</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {occ.contrato_inicio ? (
                          <div>
                            <span className="fw-semibold text-dark">{occ.contrato_inicio}</span>
                            <span className="text-muted"> al </span>
                            <span className="fw-semibold text-dark">{occ.contrato_fin || 'Indefinido'}</span>
                          </div>
                        ) : (
                          <span className="text-muted">Sin contrato formal</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {occ.estado_vivienda === 'ARRENDATARIO' ? (
                          <div>
                            <div className="fw-bold text-primary">${occ.monto_alquiler} / mes</div>
                            <div className="text-muted small">Garantía: ${occ.monto_garantia}</div>
                          </div>
                        ) : (
                          <span className="text-muted">N/A</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Modal Registrar Ocupación */}
      {showModal && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered modal-lg">
            <div className="modal-content shadow-lg border-0">
              <form onSubmit={handleCreate}>
                <div className="modal-header border-bottom">
                  <h5 className="modal-title fs-6 fw-bold d-flex align-items-center gap-2 text-primary">
                    <i className="bi bi-person-plus-fill"></i>
                    <span>Registrar Estado de Ocupación / Contrato</span>
                  </h5>
                  <button type="button" className="btn-close" onClick={() => setShowModal(false)}></button>
                </div>
                <div className="modal-body">
                  <div className="row g-3">
                    <div className="col-12 col-md-6">
                      <label className="form-label small fw-semibold">Vivienda / Unidad</label>
                      <select
                        value={formData.unit_id}
                        onChange={(e) => setFormData({ ...formData, unit_id: e.target.value })}
                        className="form-select form-select-sm"
                        required
                      >
                        {units.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.numero_unidad} - {u.codigo_catastral}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="col-12 col-md-6">
                      <label className="form-label small fw-semibold">Estado de Ocupación</label>
                      <select
                        value={formData.estado_vivienda}
                        onChange={(e) => setFormData({ ...formData, estado_vivienda: e.target.value })}
                        className="form-select form-select-sm"
                      >
                        <option value="PROPIETARIO">Habitada por Propietario</option>
                        <option value="ARRENDATARIO">Arrendada / En Inquilinato</option>
                        <option value="DESOCUPADO">Desocupada / En Venta</option>
                        <option value="EN_CONSTRUCCION">En Construcción / Remodelación</option>
                      </select>
                    </div>

                    {formData.estado_vivienda === 'ARRENDATARIO' && (
                      <>
                        <div className="col-12 col-md-6">
                          <label className="form-label small fw-semibold">Nombre Completo del Inquilino</label>
                          <input
                            type="text"
                            value={formData.inquilino_nombre}
                            onChange={(e) => setFormData({ ...formData, inquilino_nombre: e.target.value })}
                            className="form-control form-control-sm"
                            placeholder="Ej. Luis Alberto Castro Molina"
                            required
                          />
                        </div>

                        <div className="col-12 col-md-6">
                          <label className="form-label small fw-semibold">Cédula / Identificación</label>
                          <input
                            type="text"
                            value={formData.inquilino_identificacion}
                            onChange={(e) => setFormData({ ...formData, inquilino_identificacion: e.target.value })}
                            className="form-control form-control-sm"
                            placeholder="10 dígitos"
                          />
                        </div>

                        <div className="col-12 col-md-6">
                          <label className="form-label small fw-semibold">Teléfono de Contacto</label>
                          <input
                            type="text"
                            value={formData.inquilino_telefono}
                            onChange={(e) => setFormData({ ...formData, inquilino_telefono: e.target.value })}
                            className="form-control form-control-sm"
                            placeholder="099..."
                          />
                        </div>

                        <div className="col-12 col-md-6">
                          <label className="form-label small fw-semibold">Correo Electrónico</label>
                          <input
                            type="email"
                            value={formData.inquilino_email}
                            onChange={(e) => setFormData({ ...formData, inquilino_email: e.target.value })}
                            className="form-control form-control-sm"
                            placeholder="inquilino@example.com"
                          />
                        </div>

                        <div className="col-12 col-md-6">
                          <label className="form-label small fw-semibold">Inicio Contrato</label>
                          <input
                            type="date"
                            value={formData.contrato_inicio}
                            onChange={(e) => setFormData({ ...formData, contrato_inicio: e.target.value })}
                            className="form-control form-control-sm"
                          />
                        </div>

                        <div className="col-12 col-md-6">
                          <label className="form-label small fw-semibold">Fin Contrato</label>
                          <input
                            type="date"
                            value={formData.contrato_fin}
                            onChange={(e) => setFormData({ ...formData, contrato_fin: e.target.value })}
                            className="form-control form-control-sm"
                          />
                        </div>

                        <div className="col-12 col-md-6">
                          <label className="form-label small fw-semibold">Monto Alquiler Mensual ($ USD)</label>
                          <input
                            type="number"
                            value={formData.monto_alquiler}
                            onChange={(e) => setFormData({ ...formData, monto_alquiler: parseFloat(e.target.value) || 0 })}
                            className="form-control form-control-sm"
                          />
                        </div>

                        <div className="col-12 col-md-6">
                          <label className="form-label small fw-semibold">Monto Garantía en Custodia ($ USD)</label>
                          <input
                            type="number"
                            value={formData.monto_garantia}
                            onChange={(e) => setFormData({ ...formData, monto_garantia: parseFloat(e.target.value) || 0 })}
                            className="form-control form-control-sm"
                          />
                        </div>
                      </>
                    )}
                  </div>
                </div>
                <div className="modal-footer border-top">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowModal(false)}>
                    Cancelar
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm d-flex align-items-center gap-1.5">
                    <i className="bi bi-check-lg"></i>
                    <span>Guardar Registro</span>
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
