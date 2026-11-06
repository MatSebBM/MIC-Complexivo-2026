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
        return 'bg-success';
      case 'ARRENDATARIO':
        return 'bg-primary';
      case 'DESOCUPADO':
        return 'bg-warning text-dark';
      case 'EN_CONSTRUCCION':
        return 'bg-info text-dark';
      default:
        return 'bg-secondary';
    }
  };

  return (
    <div className="container-fluid p-0">
      {/* Encabezado */}
      <div className="d-flex flex-column flex-sm-row justify-content-between align-items-sm-center mb-4 gap-3">
        <div>
          <h4 className="fw-bold text-dark mb-1">Control de Ocupación e Inquilinos</h4>
          <p className="text-muted small mb-0">
            Registro de estados de vivienda y contratos de arrendamiento vigentes
          </p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="btn btn-primary btn-sm"
          >
            Registrar Ocupación / Contrato
          </button>
        )}
      </div>

      {/* Tabla de Ocupación */}
      <div className="card shadow-sm border-0">
        <div className="card-body p-0">
          {isLoading ? (
            <div className="text-center py-5">
              <div className="spinner-border text-primary" role="status">
                <span className="visually-hidden">Cargando...</span>
              </div>
            </div>
          ) : occupancies.length === 0 ? (
            <div className="text-center py-5 text-muted">
              <p className="mb-0">No hay registros de ocupación vigentes</p>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover table-striped mb-0 align-middle">
                <thead className="table-light small text-uppercase fw-semibold text-secondary">
                  <tr>
                    <th className="py-3 px-4">Vivienda / Unidad</th>
                    <th className="py-3 px-4">Estado</th>
                    <th className="py-3 px-4">Habitante / Inquilino</th>
                    <th className="py-3 px-4">Contacto</th>
                    <th className="py-3 px-4">Vigencia Contrato</th>
                    <th className="py-3 px-4">Valores (Renta / Garantía)</th>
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
                          <span className="text-muted fst-italic">Habitado por Propietario</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-muted">
                        {occ.inquilino_telefono || occ.inquilino_email ? (
                          <>
                            <div>{occ.inquilino_telefono}</div>
                            <div className="small text-muted">{occ.inquilino_email}</div>
                          </>
                        ) : (
                          <span>-</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-monospace text-muted">
                        {occ.contrato_inicio ? (
                          <span>
                            {occ.contrato_inicio} al {occ.contrato_fin || 'Indefinido'}
                          </span>
                        ) : (
                          <span className="fst-italic">No aplica</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {occ.monto_alquiler ? (
                          <span>
                            <strong className="text-dark">${occ.monto_alquiler}/mes</strong>{' '}
                            <span className="text-muted small">(Garantía: ${occ.monto_garantia})</span>
                          </span>
                        ) : (
                          <span className="text-muted">-</span>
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

      {/* Modal Registrar Ocupación (Bootstrap) */}
      {showModal && (
        <div
          className="modal d-block"
          tabIndex={-1}
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.5)' }}
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow border-0">
              <div className="modal-header">
                <h5 className="modal-title fw-bold">Registrar Ocupación / Contrato</h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowModal(false)}
                />
              </div>

              <form onSubmit={handleCreate}>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Vivienda / Unidad</label>
                    <select
                      required
                      value={formData.unit_id}
                      onChange={(e) => setFormData({ ...formData, unit_id: e.target.value })}
                      className="form-select"
                    >
                      {units.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.numero_unidad} - Catastro: {u.codigo_catastral}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Estado de la Vivienda</label>
                    <select
                      value={formData.estado_vivienda}
                      onChange={(e) => setFormData({ ...formData, estado_vivienda: e.target.value })}
                      className="form-select"
                    >
                      <option value="PROPIETARIO">Habitado por Propietario</option>
                      <option value="ARRENDATARIO">Arrendado a Inquilino</option>
                      <option value="DESOCUPADO">Desocupado / Disponible</option>
                      <option value="EN_CONSTRUCCION">En Construcción / Obras</option>
                    </select>
                  </div>

                  {formData.estado_vivienda === 'ARRENDATARIO' && (
                    <div className="p-3 bg-light rounded border mb-3">
                      <h6 className="fw-bold small text-secondary mb-2">Datos del Inquilino</h6>
                      <div className="mb-2">
                        <input
                          type="text"
                          required
                          placeholder="Nombre Completo del Inquilino"
                          value={formData.inquilino_nombre}
                          onChange={(e) => setFormData({ ...formData, inquilino_nombre: e.target.value })}
                          className="form-control form-control-sm"
                        />
                      </div>
                      <div className="row g-2 mb-2">
                        <div className="col-6">
                          <input
                            type="text"
                            placeholder="Cédula / Identificación"
                            value={formData.inquilino_identificacion}
                            onChange={(e) =>
                              setFormData({ ...formData, inquilino_identificacion: e.target.value })
                            }
                            className="form-control form-control-sm"
                          />
                        </div>
                        <div className="col-6">
                          <input
                            type="text"
                            placeholder="Teléfono"
                            value={formData.inquilino_telefono}
                            onChange={(e) => setFormData({ ...formData, inquilino_telefono: e.target.value })}
                            className="form-control form-control-sm"
                          />
                        </div>
                      </div>
                      <div className="row g-2">
                        <div className="col-6">
                          <label className="form-label text-muted small mb-0">Renta Mensual ($)</label>
                          <input
                            type="number"
                            value={formData.monto_alquiler}
                            onChange={(e) => setFormData({ ...formData, monto_alquiler: parseFloat(e.target.value) || 0 })}
                            className="form-control form-control-sm"
                          />
                        </div>
                        <div className="col-6">
                          <label className="form-label text-muted small mb-0">Garantía ($)</label>
                          <input
                            type="number"
                            value={formData.monto_garantia}
                            onChange={(e) => setFormData({ ...formData, monto_garantia: parseFloat(e.target.value) || 0 })}
                            className="form-control form-control-sm"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    onClick={() => setShowModal(false)}
                  >
                    Cancelar
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm">
                    Guardar Registro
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
