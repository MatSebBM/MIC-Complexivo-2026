import React, { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import type { BlockSector, HousingUnit } from '../types/property';

export const UnitsView: React.FC = () => {
  const [units, setUnits] = useState<HousingUnit[]>([]);
  const [blocks, setBlocks] = useState<BlockSector[]>([]);
  const [searchCatastro, setSearchCatastro] = useState('');
  const [selectedBlock, setSelectedBlock] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [resUnits, resBlocks] = await Promise.all([
        apiClient.get<HousingUnit[]>('/units', {
          params: {
            block_id: selectedBlock || undefined,
          },
        }),
        apiClient.get<BlockSector[]>('/blocks'),
      ]);
      setUnits(resUnits.data);
      setBlocks(resBlocks.data);
    } catch (err) {
      console.error('Error fetching units:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedBlock]);

  const filteredUnits = units.filter((u) =>
    u.codigo_catastral.toLowerCase().includes(searchCatastro.toLowerCase()) ||
    u.numero_unidad.toLowerCase().includes(searchCatastro.toLowerCase())
  );

  const formatTipo = (tipo: string) => {
    switch (tipo) {
      case 'DEPARTAMENTO':
        return 'Departamento';
      case 'CASA_CONSTRUIDA':
        return 'Casa / Villa';
      case 'COMERCIAL':
        return 'Local Comercial';
      default:
        return tipo.replace('_', ' ');
    }
  };

  return (
    <div className="container-fluid p-0">
      {/* Encabezado */}
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center mb-4 gap-3 bg-white p-3 rounded-3 border shadow-xs">
        <div>
          <div className="d-flex align-items-center gap-2 mb-1">
            <span className="badge bg-primary-subtle text-primary border border-primary-subtle p-1.5 rounded-2">
              <i className="bi bi-houses-fill fs-5"></i>
            </span>
            <h4 className="fw-bold text-dark mb-0">Catálogo de Viviendas e Inmuebles</h4>
          </div>
          <p className="text-secondary small mb-0">
            Unidades habitacionales del conjunto, coeficientes de alícuotas, parqueaderos y bodegas tituladas
          </p>
        </div>
      </div>

      {/* Tarjetas de Resumen KPI con Iconos Bootstrap */}
      <div className="row g-3 mb-4">
        <div className="col-12 col-md-4">
          <div className="card shadow-xs border-0 border-start border-primary border-4 h-100 rounded-3">
            <div className="card-body p-3 d-flex align-items-center justify-content-between">
              <div>
                <span className="text-secondary small fw-bold text-uppercase d-block mb-1">
                  Total Viviendas
                </span>
                <h3 className="fw-bold text-dark mb-0">{units.length} Unidades</h3>
              </div>
              <div className="bg-primary-subtle text-primary p-2.5 rounded-3 d-flex align-items-center justify-content-center">
                <i className="bi bi-houses fs-3"></i>
              </div>
            </div>
          </div>
        </div>

        <div className="col-12 col-md-4">
          <div className="card shadow-xs border-0 border-start border-info border-4 h-100 rounded-3">
            <div className="card-body p-3 d-flex align-items-center justify-content-between">
              <div>
                <span className="text-secondary small fw-bold text-uppercase d-block mb-1">
                  Sectores / Torres
                </span>
                <h3 className="fw-bold text-dark mb-0">{blocks.length} Bloques</h3>
              </div>
              <div className="bg-info-subtle text-info p-2.5 rounded-3 d-flex align-items-center justify-content-center">
                <i className="bi bi-diagram-3 fs-3"></i>
              </div>
            </div>
          </div>
        </div>

        <div className="col-12 col-md-4">
          <div className="card shadow-xs border-0 border-start border-success border-4 h-100 rounded-3">
            <div className="card-body p-3 d-flex align-items-center justify-content-between">
              <div>
                <span className="text-secondary small fw-bold text-uppercase d-block mb-1">
                  Suma de Alícuotas
                </span>
                <h3 className="fw-bold text-success mb-0">
                  {(units.reduce((acc, u) => acc + Number(u.alicuota_coeficiente || 0), 0) * 100).toFixed(1)}%
                </h3>
              </div>
              <div className="bg-success-subtle text-success p-2.5 rounded-3 d-flex align-items-center justify-content-center">
                <i className="bi bi-pie-chart fs-3"></i>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Barra de Búsqueda y Filtros con Input Group */}
      <div className="card shadow-xs border-0 mb-4 rounded-3">
        <div className="card-body p-3">
          <div className="row g-2">
            <div className="col-12 col-md-8">
              <div className="input-group">
                <span className="input-group-text bg-light text-secondary">
                  <i className="bi bi-search"></i>
                </span>
                <input
                  type="text"
                  value={searchCatastro}
                  onChange={(e) => setSearchCatastro(e.target.value)}
                  placeholder="Buscar por número de vivienda, departamento o clave catastral..."
                  className="form-control"
                />
              </div>
            </div>
            <div className="col-12 col-md-4">
              <select
                value={selectedBlock}
                onChange={(e) => setSelectedBlock(e.target.value)}
                className="form-select"
              >
                <option value="">Todos los Sectores / Torres</option>
                {blocks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.codigo} - {b.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Tabla de Viviendas */}
      <div className="card shadow-xs border-0 rounded-3">
        <div className="card-body p-0">
          {isLoading ? (
            <div className="text-center py-5">
              <div className="spinner-border text-primary" role="status">
                <span className="visually-hidden">Cargando...</span>
              </div>
            </div>
          ) : filteredUnits.length === 0 ? (
            <div className="text-center py-5 text-muted">
              <i className="bi bi-search fs-2 d-block mb-1 text-muted"></i>
              <p className="mb-0">No se encontraron viviendas registradas con ese criterio</p>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover mb-0 align-middle">
                <thead className="table-light small text-uppercase fw-semibold text-secondary">
                  <tr>
                    <th className="py-3 px-4"><i className="bi bi-house me-1"></i> Vivienda</th>
                    <th className="py-3 px-4"><i className="bi bi-geo me-1"></i> Sector / Torre</th>
                    <th className="py-3 px-4"><i className="bi bi-tag me-1"></i> Tipo</th>
                    <th className="py-3 px-4">Área (m²)</th>
                    <th className="py-3 px-4">Alícuota</th>
                    <th className="py-3 px-4">Parqueaderos / Bodegas</th>
                    <th className="py-3 px-4"><i className="bi bi-qr-code me-1"></i> Clave Catastral</th>
                  </tr>
                </thead>
                <tbody className="small">
                  {filteredUnits.map((unit) => (
                    <tr key={unit.id}>
                      <td className="py-3 px-4 fw-bold text-dark">{unit.numero_unidad}</td>
                      <td className="py-3 px-4 text-secondary">
                        {unit.block?.codigo ? `${unit.block.codigo} (${unit.block.nombre})` : 'Sector Principal'}
                      </td>
                      <td className="py-3 px-4">
                        <span className="badge bg-secondary-subtle text-secondary border">
                          {formatTipo(unit.tipo_lote)}
                        </span>
                      </td>
                      <td className="py-3 px-4 fw-semibold">{unit.area_m2} m²</td>
                      <td className="py-3 px-4 font-monospace text-primary fw-bold">
                        {(Number(unit.alicuota_coeficiente) * 100).toFixed(2)}%
                      </td>
                      <td className="py-3 px-4 text-muted">
                        {unit.parqueaderos} Parq. / {unit.bodegas} Bod.
                      </td>
                      <td className="py-3 px-4 font-monospace text-muted small">{unit.codigo_catastral}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
