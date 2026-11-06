import {
  Car,
  CheckCircle2,
  Home,
  Info,
  Key,
  ShieldCheck,
  UserCheck
} from 'lucide-react';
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

  useEffect(() => {
    const fetchResidentData = async () => {
      setIsLoading(true);
      try {
        const [resUnits, resOccs, resVehicles] = await Promise.all([
          apiClient.get<HousingUnit[]>('/units'),
          apiClient.get<Occupancy[]>('/occupancies'),
          apiClient.get<Vehicle[]>('/vehicles'),
        ]);

        // Simulación: Asignar una unidad residencial para visualización del copropietario
        const myUnit = resUnits.data.length > 0 ? resUnits.data[0] : null;
        setUnit(myUnit);

        if (myUnit) {
          const myOcc = resOccs.data.find((o) => o.unit_id === myUnit.id) || null;
          setOccupancy(myOcc);

          const myVehicles = resVehicles.data.filter((v) => v.unit_id === myUnit.id);
          setVehicles(myVehicles);
        }
      } catch (err) {
        console.error('Error al cargar datos del residente:', err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchResidentData();
  }, []);

  if (isLoading) {
    return (
      <div className="py-20 flex justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      {/* Banner de Bienvenida al Copropietario */}
      <div className="bg-gradient-to-r from-indigo-900 via-indigo-800 to-slate-900 rounded-3xl p-8 text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/30 border border-indigo-400/30 text-indigo-200 text-xs font-semibold mb-4">
            <ShieldCheck className="h-4 w-4" />
            <span>Portal de Copropietarios & Residentes</span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight">
            Hola, {user?.username} 👋
          </h1>
          <p className="text-indigo-200 mt-2 text-sm max-w-2xl leading-relaxed">
            Bienvenido al portal del residente. Aquí puedes consultar el estado de tu vivienda, alícuotas asignadas, vehículos autorizados para acceso por garita y novedades del condominio.
          </p>
        </div>
        <div className="absolute right-0 bottom-0 translate-x-12 translate-y-12 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
      </div>

      {/* Resumen de Mi Vivienda */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Ficha de la Vivienda */}
        <div className="lg:col-span-2 bg-white rounded-3xl p-7 border border-slate-200 shadow-xs space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                <Home className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">Mi Unidad Habitacional</h2>
                <p className="text-xs text-slate-500">Datos registrados en catastro condominal</p>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Al día
            </span>
          </div>

          {unit ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-6">
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider block mb-1">
                  Identificador
                </span>
                <span className="text-lg font-bold text-slate-900">{unit.numero_unidad}</span>
                <span className="text-xs text-slate-500 block mt-0.5">{unit.block?.nombre || 'Torre Principal'}</span>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider block mb-1">
                  Área Habitable
                </span>
                <span className="text-lg font-bold text-slate-900">{unit.area_m2} m²</span>
                <span className="text-xs text-slate-500 block mt-0.5">Construcción cubierta</span>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider block mb-1">
                  Alícuota
                </span>
                <span className="text-lg font-bold text-indigo-600 font-mono">
                  {(Number(unit.alicuota_coeficiente) * 100).toFixed(2)}%
                </span>
                <span className="text-xs text-slate-500 block mt-0.5">Coeficiente condominal</span>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider block mb-1">
                  Parqueaderos
                </span>
                <span className="text-base font-bold text-slate-900">
                  {unit.parqueaderos} {unit.parqueaderos === 1 ? 'Espacio' : 'Espacios'}
                </span>
                <span className="text-xs text-slate-500 block mt-0.5">Asignación exclusiva</span>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider block mb-1">
                  Bodegas
                </span>
                <span className="text-base font-bold text-slate-900">
                  {unit.bodegas} {unit.bodegas === 1 ? 'Bodega' : 'Bodegas'}
                </span>
                <span className="text-xs text-slate-500 block mt-0.5">Área complementaria</span>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider block mb-1">
                  Código Catastral
                </span>
                <span className="text-sm font-mono font-bold text-slate-700">{unit.codigo_catastral}</span>
                <span className="text-xs text-slate-500 block mt-0.5">Registro municipal</span>
              </div>
            </div>
          ) : (
            <div className="p-6 text-center text-slate-500">
              No tienes una unidad habitacional asignada actualmente.
            </div>
          )}
        </div>

        {/* Estado de Ocupación / Contrato */}
        <div className="bg-white rounded-3xl p-7 border border-slate-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 pb-4 border-b border-slate-100 mb-6">
              <div className="h-10 w-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
                <UserCheck className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900">Condición Habitacional</h3>
                <p className="text-xs text-slate-500">Estado de residencia</p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-xs text-slate-600 font-medium">Modalidad:</span>
                <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-indigo-100 text-indigo-700">
                  {occupancy?.estado_vivienda || 'PROPIETARIO'}
                </span>
              </div>

              <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-xs text-slate-600 font-medium">Titular Registrado:</span>
                <span className="text-xs font-bold text-slate-800">
                  {occupancy?.inquilino_nombre || user?.username || 'Copropietario'}
                </span>
              </div>

              <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-xs text-slate-600 font-medium">Estado de Convivencia:</span>
                <span className="text-xs font-semibold text-emerald-600 flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Activo y Habilitado
                </span>
              </div>
            </div>
          </div>

          <div className="mt-6 p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs flex items-start gap-2">
            <Info className="h-4 w-4 shrink-0 mt-0.5" />
            <span>Recuerda que los pagos de expensas deben cancelarse del 1 al 10 de cada mes.</span>
          </div>
        </div>
      </div>

      {/* Mis Vehículos Registrados para Acceso a Garita */}
      <div className="bg-white rounded-3xl p-7 border border-slate-200 shadow-xs space-y-6">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
              <Car className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Mis Vehículos con Acceso por Garita</h2>
              <p className="text-xs text-slate-500">Placas autorizadas para apertura automática o lectura de seguridad</p>
            </div>
          </div>
          <span className="text-xs text-slate-500 font-medium">
            {vehicles.length} {vehicles.length === 1 ? 'Vehículo censado' : 'Vehículos censados'}
          </span>
        </div>

        {vehicles.length === 0 ? (
          <div className="p-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200">
            <Car className="h-10 w-10 text-slate-300 mx-auto mb-2" />
            <p className="text-slate-600 text-sm font-medium">No tienes vehículos registrados para tu vivienda</p>
            <p className="text-slate-400 text-xs mt-1">
              Contacta a la administración para censar las placas de tu vehículo y solicitar tu tag RFID.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {vehicles.map((v) => (
              <div
                key={v.id}
                className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs hover:border-indigo-200 transition"
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-lg font-mono font-extrabold text-slate-900 tracking-wider">
                    {v.placa}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      v.activo
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-red-50 text-red-700 border-red-200'
                    }`}
                  >
                    {v.activo ? 'AUTORIZADO' : 'INACTIVO'}
                  </span>
                </div>

                <div className="space-y-1.5 text-xs text-slate-600">
                  <p className="font-semibold text-slate-800">
                    {v.marca} {v.modelo}
                  </p>
                  <p className="text-slate-500">Color: {v.color}</p>
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-indigo-600 font-medium">
                    <span className="flex items-center gap-1">
                      <Key className="h-3.5 w-3.5" />
                      Tag Garita:
                    </span>
                    <span className="font-mono">{v.tag_garita || 'Sin Tag'}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
