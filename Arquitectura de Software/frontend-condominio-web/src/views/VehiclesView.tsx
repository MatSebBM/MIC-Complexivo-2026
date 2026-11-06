import { Car, CheckCircle2, Plus, QrCode, Tag, XCircle } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { HousingUnit, Vehicle } from '../types/property';

export const VehiclesView: React.FC = () => {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [units, setUnits] = useState<HousingUnit[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  // Garita Search States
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
  const canWrite = hasRole(['ADMIN', 'OPERADOR', 'CLIENTE']);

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
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Censo de Vehículos & Control de Garita</h1>
          <p className="text-sm text-slate-500 mt-1">
            Registro vehicular, placas y validación de tags RFID para acceso a garita (RF-38)
          </p>
        </div>
        {canWrite && (
          <button
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-4 py-2.5 rounded-xl shadow-md shadow-indigo-200 transition cursor-pointer shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Censar Vehículo</span>
          </button>
        )}
      </div>

      {/* Simulador / Panel de Garita de Seguridad */}
      <div className="bg-slate-900 text-white p-6 rounded-3xl shadow-xl border border-slate-800">
        <div className="flex items-center gap-2 text-indigo-400 text-xs font-bold uppercase tracking-wider mb-4">
          <QrCode className="h-4 w-4" />
          <span>Simulador de Control de Acceso (Garita Principal)</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Búsqueda por Placa */}
          <form onSubmit={handleSearchPlaca} className="flex gap-2">
            <input
              type="text"
              placeholder="Escanear o ingresar Placa (ej. PBA-1234)"
              value={searchPlaca}
              onChange={(e) => setSearchPlaca(e.target.value.toUpperCase())}
              className="flex-1 px-4 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="submit"
              className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer"
            >
              Consultar Placa
            </button>
          </form>

          {/* Búsqueda por Tag de Garita */}
          <form onSubmit={handleSearchTag} className="flex gap-2">
            <input
              type="text"
              placeholder="Lectura de Tag RFID (ej. TAG-GARITA-001)"
              value={searchTag}
              onChange={(e) => setSearchTag(e.target.value)}
              className="flex-1 px-4 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="submit"
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer"
            >
              Validar Tag
            </button>
          </form>
        </div>

        {/* Resultado del escaneo de garita */}
        {garitaResult && (
          <div className="mt-4 pt-4 border-t border-slate-800">
            {garitaResult === 'NOT_FOUND' ? (
              <div className="p-3 bg-red-950/40 border border-red-800 rounded-xl flex items-center gap-2 text-red-300 text-sm">
                <XCircle className="h-5 w-5 text-red-400 shrink-0" />
                <span>⛔ VEHÍCULO NO AUTORIZADO: No se encuentra registrado en el censo del condominio.</span>
              </div>
            ) : (
              <div className="p-4 bg-emerald-950/40 border border-emerald-800 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-3 text-emerald-200">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="h-6 w-6 text-emerald-400 shrink-0" />
                  <div>
                    <p className="font-bold text-white text-base">
                      ACCESO PERMITIDO: {garitaResult.placa} ({garitaResult.marca} {garitaResult.modelo} - {garitaResult.color})
                    </p>
                    <p className="text-xs text-emerald-400 mt-0.5">
                      Predio: <span className="font-semibold text-white">{getUnitName(garitaResult.unit_id)}</span> | Tag: {garitaResult.tag_garita || 'Sin tag'}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-bold px-3 py-1 bg-emerald-900/60 text-emerald-300 rounded-full border border-emerald-700 self-start md:self-auto">
                  {garitaResult.es_residente_principal ? 'Residente Titular' : 'Inquilino / Autorizado'}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Tabla de Vehículos Registrados */}
      {isLoading ? (
        <div className="py-12 flex justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
        </div>
      ) : vehicles.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center">
          <Car className="h-12 w-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 font-medium">No hay vehículos registrados en el censo</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-4">Placa</th>
                  <th className="px-6 py-4">Vehículo</th>
                  <th className="px-6 py-4">Color</th>
                  <th className="px-6 py-4">Lote / Unidad Asignada</th>
                  <th className="px-6 py-4">Tag de Garita</th>
                  <th className="px-6 py-4">Tipo Residente</th>
                  <th className="px-6 py-4">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vehicles.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/60 transition">
                    <td className="px-6 py-4 font-mono font-bold text-slate-900 text-base">{v.placa}</td>
                    <td className="px-6 py-4 font-semibold text-slate-800">
                      {v.marca} {v.modelo}
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-600">{v.color}</td>
                    <td className="px-6 py-4 font-medium text-slate-700">{getUnitName(v.unit_id)}</td>
                    <td className="px-6 py-4 font-mono text-xs">
                      {v.tag_garita ? (
                        <span className="flex items-center gap-1 text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200 w-fit">
                          <Tag className="h-3 w-3" />
                          {v.tag_garita}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic">Sin Tag asignado</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-xs">
                      {v.es_residente_principal ? (
                        <span className="text-emerald-700 font-semibold">Propietario / Titular</span>
                      ) : (
                        <span className="text-slate-500">Inquilino</span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      {v.activo ? (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                          ACTIVO
                        </span>
                      ) : (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-800 border border-red-200">
                          INACTIVO
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Censar Vehículo */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Car className="h-5 w-5 text-indigo-600" />
                Censar Vehículo en Predio
              </h2>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 font-bold">
                ✕
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Predio / Lote Asignado</label>
                <select
                  required
                  value={formData.unit_id}
                  onChange={(e) => setFormData({ ...formData, unit_id: e.target.value })}
                  className="w-full py-2 px-3 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                >
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.numero_unidad} - Catastro: {u.codigo_catastral}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Placa Vehicular</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. PBA-1234"
                  value={formData.placa}
                  onChange={(e) => setFormData({ ...formData, placa: e.target.value.toUpperCase() })}
                  className="w-full py-2 px-3 rounded-xl border border-slate-200 text-sm font-mono font-bold uppercase focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Marca</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Toyota"
                    value={formData.marca}
                    onChange={(e) => setFormData({ ...formData, marca: e.target.value })}
                    className="w-full py-2 px-3 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Modelo</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Hilux"
                    value={formData.modelo}
                    onChange={(e) => setFormData({ ...formData, modelo: e.target.value })}
                    className="w-full py-2 px-3 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Color</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Blanco"
                    value={formData.color}
                    onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                    className="w-full py-2 px-3 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Tag Garita / RFID (Opcional)</label>
                  <input
                    type="text"
                    placeholder="Ej. TAG-GARITA-005"
                    value={formData.tag_garita}
                    onChange={(e) => setFormData({ ...formData, tag_garita: e.target.value })}
                    className="w-full py-2 px-3 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="es_residente"
                  checked={formData.es_residente_principal}
                  onChange={(e) => setFormData({ ...formData, es_residente_principal: e.target.checked })}
                  className="rounded text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                />
                <label htmlFor="es_residente" className="text-xs text-slate-700 font-medium cursor-pointer">
                  Vehículo perteneciente al Propietario / Residente principal
                </label>
              </div>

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
                  Registrar Vehículo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
