import { Building, Building2, Filter, Layers, Search } from 'lucide-react';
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

  const getTipoBadge = (tipo: string) => {
    switch (tipo) {
      case 'DEPARTAMENTO':
        return 'bg-indigo-100 text-indigo-800 border-indigo-200';
      case 'CASA_CONSTRUIDA':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'COMERCIAL':
        return 'bg-purple-100 text-purple-800 border-purple-200';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-200';
    }
  };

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
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Catálogo de Viviendas e Inmuebles</h1>
          <p className="text-sm text-slate-500 mt-1">
            Unidades habitacionales del conjunto, coeficientes de alícuotas, parqueaderos y bodegas
          </p>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Building2 className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Total Viviendas</p>
            <p className="text-xl font-bold text-slate-800">{units.length} Unidades</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Layers className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Sectores / Torres</p>
            <p className="text-xl font-bold text-slate-800">{blocks.length} Bloques</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
            <Building className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Alícuotas Sumadas</p>
            <p className="text-xl font-bold text-slate-800">
              {(units.reduce((acc, u) => acc + Number(u.alicuota_coeficiente || 0), 0) * 100).toFixed(1)}%
            </p>
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row gap-4">
        <div className="flex-1 relative">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchCatastro}
            onChange={(e) => setSearchCatastro(e.target.value)}
            placeholder="Buscar por número de vivienda, departamento o catastro..."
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
            <option value="">Todos los Sectores / Torres</option>
            {blocks.map((b) => (
              <option key={b.id} value={b.id}>
                {b.codigo} - {b.nombre}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Units Table */}
      {isLoading ? (
        <div className="py-12 flex justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
        </div>
      ) : filteredUnits.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center">
          <Building className="h-12 w-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 font-medium">No se encontraron viviendas registradas con ese criterio</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-4">Vivienda / Unidad</th>
                  <th className="px-6 py-4">Sector / Torre</th>
                  <th className="px-6 py-4">Tipo</th>
                  <th className="px-6 py-4">Área (m²)</th>
                  <th className="px-6 py-4">Alícuota</th>
                  <th className="px-6 py-4">Parqueaderos / Bodegas</th>
                  <th className="px-6 py-4">Código Catastral</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUnits.map((unit) => (
                  <tr key={unit.id} className="hover:bg-slate-50/60 transition">
                    <td className="px-6 py-4 font-bold text-slate-900">{unit.numero_unidad}</td>
                    <td className="px-6 py-4 font-medium text-slate-700">
                      {unit.block?.codigo ? `${unit.block.codigo} (${unit.block.nombre})` : 'Sector Principal'}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${getTipoBadge(unit.tipo_lote)}`}>
                        {formatTipo(unit.tipo_lote)}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-semibold text-slate-800">{unit.area_m2} m²</td>
                    <td className="px-6 py-4 font-mono text-xs text-indigo-600 font-semibold">
                      {(Number(unit.alicuota_coeficiente) * 100).toFixed(2)}%
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-600">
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
    </div>
  );
};
