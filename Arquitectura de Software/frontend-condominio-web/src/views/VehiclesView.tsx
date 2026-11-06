import React, { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { HousingUnit, Vehicle } from '../types/property';

export const VehiclesView: React.FC = () => {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [units, setUnits] = useState<HousingUnit[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  // Estados del Buscador de Garita
  const [searchPlaca, setSearchPlaca] = useState('');
  const [searchTag, setSearchTag] = useState('');
  const [garitaResult, setGaritaResult] = useState<Vehicle | null | 'NOT_FOUND'>(null);

  const [formData, setFormData] = useState({
    unit_id: '',
    placa: '',
    marca: '',
    modelo: '',
    color: '',
    tag_garita: '',
    es_residente_principal: true,
  });

  const { hasRole } = useAuth();
  const canWrite = hasRole(['ADMIN', 'OPERADOR']);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [resVeh, resUnits] = await Promise.all([
        apiClient.get<Vehicle[]>('/vehicles'),
        apiClient.get<HousingUnit[]>('/units'),
      ]);
      setVehicles(resVeh.data);
      setUnits(resUnits.data);
      if (resUnits.data.length > 0 && !formData.unit_id) {
        setFormData((prev) => ({ ...prev, unit_id: resUnits.data[0].id }));
      }
    } catch (err) {
      console.error('Error fetching vehicles:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleSearchPlaca = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchPlaca.trim()) return;
    try {
      const { data } = await apiClient.get<Vehicle>(`/vehicles/by-placa/${searchPlaca.trim()}`);
      setGaritaResult(data);
    } catch {
      setGaritaResult('NOT_FOUND');
    }
  };

  const handleSearchTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTag.trim()) return;
    try {
      const { data } = await apiClient.get<Vehicle>(`/vehicles/by-tag/${searchTag.trim()}`);
      setGaritaResult(data);
    } catch {
      setGaritaResult('NOT_FOUND');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post('/vehicles', {
        ...formData,
        tag_garita: formData.tag_garita.trim() || null,
      });
      setShowModal(false);
      setFormData({
        unit_id: units[0]?.id || '',
        placa: '',
        marca: '',
        modelo: '',
        color: '',
        tag_garita: '',
        es_residente_principal: true,
      });
      fetchData();
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Error al registrar vehículo');
    }
  };

  const getUnitName = (unitId: string) => {
    const unit = units.find((u) => u.id === unitId);
    return unit ? `${unit.numero_unidad} (${unit.codigo_catastral})` : unitId;
  };

  return (
    <div className="container-fluid p-0">
      {/* Encabezado */}
      <div className="d-flex flex-column flex-sm-row justify-content-between align-items-sm-center mb-4 gap-3">
        <div>
          <h4 className="fw-bold text-dark mb-1 d-flex align-items-center gap-2">
            <i className="bi bi-car-front text-primary"></i>
            Censo de Vehículos & Control de Garita
          </h4>
          <p className="text-muted small mb-0">
            Control vehicular, placas autorizadas y validación RFID para la garita de seguridad
          </p>
        </div>
        <div className="d-flex gap-2">
          <button
            type="button"
            onClick={fetchData}
            className="btn btn-outline-secondary btn-sm d-flex align-items-center gap-1"
          >
            <i className="bi bi-arrow-clockwise"></i>
            Actualizar
          </button>
          {canWrite && (
            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="btn btn-primary btn-sm d-flex align-items-center gap-2 shadow-sm"
            >
              <i className="bi bi-plus-circle"></i>
              Censar Nuevo Vehículo
            </button>
          )}
        </div>
      </div>

      {/* Panel de Control de Garita (Simulador de Accesos RFID / Placa) */}
      <div className="card bg-dark text-white border-0 shadow-sm mb-4">
        <div className="card-body p-4">
          <div className="d-flex align-items-center gap-2 mb-2">
            <span className="badge bg-secondary text-uppercase d-inline-flex align-items-center gap-1">
              <i className="bi bi-shield-check"></i>
              Puesto de Guardia & Seguridad
            </span>
          </div>
          <h6 className="fw-bold text-white mb-3 d-flex align-items-center gap-2">
            <i className="bi bi-upc-scan text-info"></i>
            Simulador de Control de Accesos por Garita
          </h6>

          <div className="row g-3">
            {/* Búsqueda por Placa */}
            <div className="col-12 col-md-6">
              <form onSubmit={handleSearchPlaca} className="input-group">
                <span className="input-group-text bg-secondary border-secondary text-white">
                  <i className="bi bi-car-front"></i>
                </span>
                <input
                  type="text"
                  placeholder="Ingresar Placa (ej. PBA-1234)"
                  value={searchPlaca}
                  onChange={(e) => setSearchPlaca(e.target.value.toUpperCase())}
                  className="form-control"
                />
                <button type="submit" className="btn btn-primary d-flex align-items-center gap-1">
                  <i className="bi bi-search"></i>
                  Consultar Placa
                </button>
              </form>
            </div>

            {/* Búsqueda por Tag RFID */}
            <div className="col-12 col-md-6">
              <form onSubmit={handleSearchTag} className="input-group">
                <span className="input-group-text bg-secondary border-secondary text-white">
                  <i className="bi bi-broadcast-pin"></i>
                </span>
                <input
                  type="text"
                  placeholder="Lectura de Tag RFID (ej. TAG-8821)"
                  value={searchTag}
                  onChange={(e) => setSearchTag(e.target.value)}
                  className="form-control"
                />
                <button type="submit" className="btn btn-success d-flex align-items-center gap-1">
                  <i className="bi bi-check2-circle"></i>
                  Validar Tag
                </button>
              </form>
            </div>
          </div>

          {/* Resultado de la Consulta */}
          {garitaResult && (
            <div className="mt-3 pt-3 border-top border-secondary">
              {garitaResult === 'NOT_FOUND' ? (
                <div className="alert alert-danger py-2 small mb-0 d-flex align-items-center gap-2" role="alert">
                  <i className="bi bi-x-octagon-fill fs-5"></i>
                  <div>
                    <strong>ACCESO DENEGADO:</strong> Vehículo no registrado en el censo del condominio. Notifique al residente o proceda con registro de visitante.
                  </div>
                </div>
              ) : (
                <div className="alert alert-success py-2 small mb-0 d-flex justify-content-between align-items-center" role="alert">
                  <div className="d-flex align-items-center gap-2">
                    <i className="bi bi-check-circle-fill text-success fs-5"></i>
                    <div>
                      <strong>ACCESO PERMITIDO:</strong> Placa {garitaResult.placa} ({garitaResult.marca} {garitaResult.modelo} - {garitaResult.color})
                      <div className="small text-muted">
                        Vivienda: <strong>{getUnitName(garitaResult.unit_id)}</strong> | Tag: {garitaResult.tag_garita || 'Sin Tag'}
                      </div>
                    </div>
                  </div>
                  <span className="badge bg-success d-inline-flex align-items-center gap-1">
                    <i className="bi bi-person-check"></i>
                    {garitaResult.es_residente_principal ? 'Residente Titular' : 'Inquilino / Autorizado'}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Tabla de Vehículos Censados */}
      <div className="card shadow-sm border-0">
        <div className="card-header bg-white border-bottom py-3 d-flex justify-content-between align-items-center">
          <span className="fw-bold text-dark small text-uppercase">
            <i className="bi bi-list-columns-reverse me-2 text-primary"></i>
            Parque Automotor Registrado ({vehicles.length})
          </span>
        </div>
        <div className="card-body p-0">
          {isLoading ? (
            <div className="text-center py-5">
              <div className="spinner-border text-primary" role="status">
                <span className="visually-hidden">Cargando...</span>
              </div>
            </div>
          ) : vehicles.length === 0 ? (
            <div className="text-center py-5 text-muted">
              <i className="bi bi-car-front display-6 d-block mb-2 text-secondary opacity-50"></i>
              <p className="mb-0">No hay vehículos registrados en el censo</p>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover table-striped mb-0 align-middle">
                <thead className="table-light small text-uppercase fw-semibold text-secondary">
                  <tr>
                    <th className="py-3 px-4">Placa</th>
                    <th className="py-3 px-4">Vehículo</th>
                    <th className="py-3 px-4">Color</th>
                    <th className="py-3 px-4">Vivienda Asignada</th>
                    <th className="py-3 px-4">Tag de Garita</th>
                    <th className="py-3 px-4">Tipo Residente</th>
                    <th className="py-3 px-4">Estado</th>
                  </tr>
                </thead>
                <tbody className="small">
                  {vehicles.map((v) => (
                    <tr key={v.id}>
                      <td className="py-3 px-4 fw-bold font-monospace text-dark fs-6">
                        <i className="bi bi-card-text me-1 text-muted"></i>
                        {v.placa}
                      </td>
                      <td className="py-3 px-4 fw-semibold text-secondary">
                        <i className="bi bi-car-front-fill me-1 text-primary"></i>
                        {v.marca} {v.modelo}
                      </td>
                      <td className="py-3 px-4 text-muted">{v.color}</td>
                      <td className="py-3 px-4 fw-bold text-dark">
                        <i className="bi bi-house-door me-1 text-secondary"></i>
                        {getUnitName(v.unit_id)}
                      </td>
                      <td className="py-3 px-4 font-monospace text-primary">
                        {v.tag_garita ? (
                          <span>
                            <i className="bi bi-broadcast-pin me-1"></i>
                            {v.tag_garita}
                          </span>
                        ) : (
                          <span className="text-muted fst-italic">Sin Tag</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="badge bg-secondary">
                          {v.es_residente_principal ? 'Propietario Titular' : 'Inquilino'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`badge ${v.activo ? 'bg-success' : 'bg-danger'} d-inline-flex align-items-center gap-1`}>
                          <i className={`bi ${v.activo ? 'bi-check-circle' : 'bi-x-circle'}`}></i>
                          {v.activo ? 'AUTORIZADO' : 'INACTIVO'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Modal Censar Vehículo (Bootstrap) */}
      {showModal && (
        <div
          className="modal d-block"
          tabIndex={-1}
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.5)' }}
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow border-0">
              <div className="modal-header bg-light">
                <h5 className="modal-title fw-bold d-flex align-items-center gap-2">
                  <i className="bi bi-plus-circle-fill text-primary"></i>
                  Censar Nuevo Vehículo
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowModal(false)}
                />
              </div>

              <form onSubmit={handleCreate}>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Vivienda Asignada</label>
                    <div className="input-group">
                      <span className="input-group-text bg-white">
                        <i className="bi bi-house-door text-muted"></i>
                      </span>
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
                  </div>

                  <div className="row g-2 mb-3">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Placa Vehicular</label>
                      <div className="input-group">
                        <span className="input-group-text bg-white font-monospace">
                          <i className="bi bi-car-front text-muted"></i>
                        </span>
                        <input
                          type="text"
                          required
                          placeholder="Ej. PBA-1234"
                          value={formData.placa}
                          onChange={(e) => setFormData({ ...formData, placa: e.target.value.toUpperCase() })}
                          className="form-control"
                        />
                      </div>
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Tag RFID (Opcional)</label>
                      <div className="input-group">
                        <span className="input-group-text bg-white">
                          <i className="bi bi-broadcast-pin text-muted"></i>
                        </span>
                        <input
                          type="text"
                          placeholder="Ej. TAG-8821"
                          value={formData.tag_garita}
                          onChange={(e) => setFormData({ ...formData, tag_garita: e.target.value })}
                          className="form-control"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="row g-2 mb-3">
                    <div className="col-4">
                      <label className="form-label small fw-semibold">Marca</label>
                      <input
                        type="text"
                        required
                        placeholder="Ej. Chevrolet"
                        value={formData.marca}
                        onChange={(e) => setFormData({ ...formData, marca: e.target.value })}
                        className="form-control"
                      />
                    </div>
                    <div className="col-4">
                      <label className="form-label small fw-semibold">Modelo</label>
                      <input
                        type="text"
                        required
                        placeholder="Ej. Sail"
                        value={formData.modelo}
                        onChange={(e) => setFormData({ ...formData, modelo: e.target.value })}
                        className="form-control"
                      />
                    </div>
                    <div className="col-4">
                      <label className="form-label small fw-semibold">Color</label>
                      <input
                        type="text"
                        required
                        placeholder="Ej. Gris"
                        value={formData.color}
                        onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                        className="form-control"
                      />
                    </div>
                  </div>

                  <div className="form-check form-switch mt-3">
                    <input
                      type="checkbox"
                      id="checkResidente"
                      checked={formData.es_residente_principal}
                      onChange={(e) =>
                        setFormData({ ...formData, es_residente_principal: e.target.checked })
                      }
                      className="form-check-input"
                    />
                    <label className="form-check-label small" htmlFor="checkResidente">
                      Es vehículo de residente principal
                    </label>
                  </div>
                </div>

                <div className="modal-footer bg-light">
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    onClick={() => setShowModal(false)}
                  >
                    Cancelar
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm d-flex align-items-center gap-1 shadow-sm">
                    <i className="bi bi-check-lg"></i>
                    Guardar Vehículo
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
