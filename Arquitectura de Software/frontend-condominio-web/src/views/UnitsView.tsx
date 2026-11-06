import { Building, Filter, Layers, Plus, Search } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { BlockSector, HousingUnit } from '../types/property';

export const UnitsView: React.FC = () => {
  const [units, setUnits] = useState<HousingUnit[]>([]);
  const [blocks, setBlocks] = useState<BlockSector[]>([]);
  const [searchCatastro, setSearchCatastro] = useState('');
  const [selectedBlock, setSelectedBlock] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  // Form states for modal
  const [formData, setFormData] = useState({
    block_id: '',
    numero_unidad: '',
    codigo_catastral: '',
    tipo_lote: 'TERRENO_VACIO',
    area_m2: 250,
    alicuota_coeficiente: 0.025,
    parqueaderos: 1,
    bodegas: 0,
  });

  const { hasRole } = useAuth();
  const canWrite = hasRole(['ADMIN', 'OPERADOR']);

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
      if (resBlocks.data.length > 0 && !formData.block_id) {
        setFormData((prev) => ({ ...prev, block_id: resBlocks.data[0].id }));
      }
    } catch (err) {
      console.error('Error fetching units:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedBlock]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post('/units', formData);
      setShowModal(false);
      setFormData({
        block_id: blocks[0]?.id || '',
        numero_unidad: '',
        codigo_catastral: '',
        tipo_lote: 'TERRENO_VACIO',
        area_m2: 250,
        alicuota_coeficiente: 0.025,
        parqueaderos: 1,
        bodegas: 0,
      });
      fetchData();
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Error al registrar unidad');
    }
  };

  const filteredUnits = units.filter((u) =>
    u.codigo_catastral.toLowerCase().includes(searchCatastro.toLowerCase()) ||
    u.numero_unidad.toLowerCase().includes(searchCatastro.toLowerCase())
  );

  const getTipoBadge = (tipo: string) => {
    switch (tipo) {
      case 'TERRENO_VACIO':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'CASA_CONSTRUIDA':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'EN_CONSTRUCCION':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'DEPARTAMENTO':
        return 'bg-indigo-100 text-indigo-800 border-indigo-200';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-200';
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Catálogo de Inmuebles y Lotes</h1>
          <p className="text-sm text-slate-500 mt-1">
            Gestión de Manzanas, Torres, Terrenos y Coeficientes de Alícuotas (RF-36)
          </p>
        </div>
        {canWrite && (
          <button
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-4 py-2.5 rounded-xl shadow-md shadow-indigo-200 transition cursor-pointer shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Nuevo Lote / Predio</span>
          </button>
        )}
      </div>

      {/* Filters Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row gap-4">
        <div className="flex-1 relative">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchCatastro}
            onChange={(e) => setSearchCatastro(e.target.value)}
            placeholder="Buscar por código catastral o número de lote..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-slate-400" />
          <select
            value={selectedBlock}
            onChange={(e) => setSelectedBlock(e.target.value)}
            className="py-2 px-3 rounded-xl border border-slate-200 text-sm text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">Todas las Manzanas / Torres</option>
            {blocks.map((b) => (
              <option key={b.id} value={b.id}>
                {b.codigo} - {b.nombre}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Units Table / Grid */}
      {isLoading ? (
        <div className="py-12 flex justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
        </div>
      ) : filteredUnits.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center">
          <Building className="h-12 w-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 font-medium">No se encontraron predios registrados</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-4">Lote / Unidad</th>
                  <th className="px-6 py-4">Manzana / Sector</th>
                  <th className="px-6 py-4">Tipo</th>
                  <th className="px-6 py-4">Área (m²)</th>
                  <th className="px-6 py-4">Alícuota (Coef.)</th>
                  <th className="px-6 py-4">Parq / Bodegas</th>
                  <th className="px-6 py-4">Cód. Catastral</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUnits.map((unit) => (
                  <tr key={unit.id} className="hover:bg-slate-50/60 transition">
                    <td className="px-6 py-4 font-bold text-slate-900">{unit.numero_unidad}</td>
                    <td className="px-6 py-4 font-medium text-slate-700">
                      {unit.block?.codigo || 'Sector General'}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${getTipoBadge(unit.tipo_lote)}`}>
                        {unit.tipo_lote.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-semibold text-slate-800">{unit.area_m2} m²</td>
                    <td className="px-6 py-4 font-mono text-xs text-indigo-600 font-semibold">
                      {(Number(unit.alicuota_coeficiente) * 100).toFixed(2)}% ({unit.alicuota_coeficiente})
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-500">
                      {unit.parqueaderos} Parq. / {unit.bodegas} Bod.
                    </td>
                    <td className="px-6 py-4 font-mono text-xs text-slate-500">{unit.codigo_catastral}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Crear Lote */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Layers className="h-5 w-5 text-indigo-600" />
                Registrar Nuevo Lote / Inmueble
              </h2>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 font-bold">
                ✕
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Manzana / Torre</label>
                <select
                  required
                  value={formData.block_id}
                  onChange={(e) => setFormData({ ...formData, block_id: e.target.value })}
                  className="w-full py-2 px-3 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                >
                  {blocks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.codigo} - {b.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Número de Lote / Unidad</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. LOTE-A05"
                    value={formData.numero_unidad}
                    onChange={(e) => setFormData({ ...formData, numero_unidad: e.target.value })}
                    className="w-full py-2 px-3 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Código Catastral</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. CAT-2026-A05"
                    value={formData.codigo_catastral}
                    onChange={(e) => setFormData({ ...formData, codigo_catastral: e.target.value })}
                    className="w-full py-2 px-3 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Tipo de Predio</label>
                  <select
                    value={formData.tipo_lote}
                    onChange={(e) => setFormData({ ...formData, tipo_lote: e.target.value })}
                    className="w-full py-2 px-3 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  >
                    <option value="TERRENO_VACIO">Terreno Vacío</option>
                    <option value="CASA_CONSTRUIDA">Casa Construida</option>
                    <option value="EN_CONSTRUCCION">En Construcción</option>
                    <option value="DEPARTAMENTO">Departamento</option>
                    <option value="COMERCIAL">Comercial</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Superficie Área (m²)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={formData.area_m2}
                    onChange={(e) => setFormData({ ...formData, area_m2: parseFloat(e.target.value) || 0 })}
                    className="w-full py-2 px-3 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Coef. Alícuota</label>
                  <input
                    type="number"
                    step="0.0001"
                    required
                    value={formData.alicuota_coeficiente}
                    onChange={(e) =>
                      setFormData({ ...formData, alicuota_coeficiente: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full py-2 px-3 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Parqueaderos</label>
                  <input
                    type="number"
                    min="0"
                    value={formData.parqueaderos}
                    onChange={(e) => setFormData({ ...formData, parqueaderos: parseInt(e.target.value) || 0 })}
                    className="w-full py-2 px-3 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Bodegas</label>
                  <input
                    type="number"
                    min="0"
                    value={formData.bodegas}
                    onChange={(e) => setFormData({ ...formData, bodegas: parseInt(e.target.value) || 0 })}
                    className="w-full py-2 px-3 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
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
                  Guardar Predio
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

