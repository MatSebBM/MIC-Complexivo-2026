import { Calendar, FileCheck, FilePlus, Home, User } from 'lucide-react';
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

  const getEstadoBadge = (estado: string) => {
    switch (estado) {
      case 'PROPIETARIO':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'ARRENDATARIO':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'DESOCUPADO':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'EN_CONSTRUCCION':
        return 'bg-purple-100 text-purple-800 border-purple-200';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-200';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Control de Ocupación e Inquilinos</h1>
          <p className="text-sm text-slate-500 mt-1">
            Registro de Estados de Vivienda y Contratos de Arrendamiento Vigentes (RF-37)
          </p>
        </div>
        {canWrite && (
          <button
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-4 py-2.5 rounded-xl shadow-md shadow-indigo-200 transition cursor-pointer shrink-0"
          >
            <FilePlus className="h-4 w-4" />
            <span>Registrar Ocupación / Contrato</span>
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="py-12 flex justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
        </div>
      ) : occupancies.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center">
          <Home className="h-12 w-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 font-medium">No hay registros de ocupación vigentes</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-4">Lote / Predio</th>
                  <th className="px-6 py-4">Estado de Ocupación</th>
                  <th className="px-6 py-4">Inquilino / Habitante</th>
                  <th className="px-6 py-4">Contacto</th>
                  <th className="px-6 py-4">Vigencia Contrato</th>
                  <th className="px-6 py-4">Valores (Garantía / Mes)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {occupancies.map((occ) => (
                  <tr key={occ.id} className="hover:bg-slate-50/60 transition">
                    <td className="px-6 py-4 font-bold text-slate-900">{getUnitName(occ.unit_id)}</td>
                    <td className="px-6 py-4">
                      <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${getEstadoBadge(occ.estado_vivienda)}`}>
                        {occ.estado_vivienda}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-medium text-slate-800">
                      {occ.inquilino_nombre ? (
                        <div>
                          <div>{occ.inquilino_nombre}</div>
                          <div className="text-xs text-slate-400 font-mono">CI: {occ.inquilino_identificacion || 'N/A'}</div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 italic">Sin inquilino (Ocupación Directa)</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-500">
                      {occ.inquilino_telefono || occ.inquilino_email ? (
                        <>
                          <div>{occ.inquilino_telefono}</div>
                          <div className="text-slate-400">{occ.inquilino_email}</div>
                        </>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-600">
                      {occ.contrato_inicio ? (
                        <div className="flex items-center gap-1 font-mono">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          <span>{occ.contrato_inicio} al {occ.contrato_fin || 'Indefinido'}</span>
                        </div>
                      ) : (
                        <span className="text-slate-400 italic">No aplica</span>
                      )}
                    </td>
                    <td className="px-6 py-4 font-semibold text-slate-800 text-xs">
                      {occ.monto_alquiler ? (
                        <span>${occ.monto_alquiler}/mes (Gar: ${occ.monto_garantia})</span>
                      ) : (
                        <span className="text-slate-400 font-normal">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Crear Ocupación */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <FileCheck className="h-5 w-5 text-indigo-600" />
                Registrar Ocupación / Contrato
              </h2>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 font-bold">
                ✕
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Predio / Lote</label>
                <select
                  required
                  value={formData.unit_id}
                  onChange={(e) => setFormData({ ...formData, unit_id: e.target.value })}
                  className="w-full py-2 px-3 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                >
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.numero_unidad} - Catastro: {u.codigo_catastral} ({u.tipo_lote})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Estado de la Vivienda</label>
                <select
                  value={formData.estado_vivienda}
                  onChange={(e) => setFormData({ ...formData, estado_vivienda: e.target.value })}
                  className="w-full py-2 px-3 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                >
                  <option value="PROPIETARIO">Habitado por Propietario</option>
                  <option value="ARRENDATARIO">Arrendado a Inquilino</option>
                  <option value="DESOCUPADO">Desocupado / Disponible</option>
                  <option value="EN_CONSTRUCCION">En Construcción / Obras</option>
                </select>
              </div>

              {formData.estado_vivienda === 'ARRENDATARIO' && (
                <div className="space-y-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <User className="h-4 w-4 text-indigo-600" />
                    Datos del Arrendatario
                  </p>
                  <div>
                    <input
                      type="text"
                      placeholder="Nombre completo del inquilino"
                      value={formData.inquilino_nombre}
                      onChange={(e) => setFormData({ ...formData, inquilino_nombre: e.target.value })}
                      className="w-full py-2 px-3 rounded-lg border border-slate-200 text-sm bg-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="Cédula / RUC"
                      value={formData.inquilino_identificacion}
                      onChange={(e) => setFormData({ ...formData, inquilino_identificacion: e.target.value })}
                      className="w-full py-2 px-3 rounded-lg border border-slate-200 text-sm bg-white"
                    />
                    <input
                      type="text"
                      placeholder="Teléfono móvil"
                      value={formData.inquilino_telefono}
                      onChange={(e) => setFormData({ ...formData, inquilino_telefono: e.target.value })}
                      className="w-full py-2 px-3 rounded-lg border border-slate-200 text-sm bg-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-500 block mb-0.5">Inicio Contrato</label>
                      <input
                        type="date"
                        value={formData.contrato_inicio}
                        onChange={(e) => setFormData({ ...formData, contrato_inicio: e.target.value })}
                        className="w-full py-1.5 px-2 rounded-lg border border-slate-200 text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500 block mb-0.5">Fin Contrato</label>
                      <input
                        type="date"
                        value={formData.contrato_fin}
                        onChange={(e) => setFormData({ ...formData, contrato_fin: e.target.value })}
                        className="w-full py-1.5 px-2 rounded-lg border border-slate-200 text-xs bg-white"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      placeholder="Monto Alquiler ($)"
                      value={formData.monto_alquiler}
                      onChange={(e) => setFormData({ ...formData, monto_alquiler: parseFloat(e.target.value) || 0 })}
                      className="w-full py-2 px-3 rounded-lg border border-slate-200 text-sm bg-white"
                    />
                    <input
                      type="number"
                      placeholder="Monto Garantía ($)"
                      value={formData.monto_garantia}
                      onChange={(e) => setFormData({ ...formData, monto_garantia: parseFloat(e.target.value) || 0 })}
                      className="w-full py-2 px-3 rounded-lg border border-slate-200 text-sm bg-white"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl text-sm font-medium transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold shadow-md shadow-indigo-200 transition cursor-pointer"
                >
                  Guardar Ocupación
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

