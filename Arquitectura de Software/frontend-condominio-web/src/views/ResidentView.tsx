import {
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FileText,
  Home,
  Info,
  Key,
  Receipt,
  ShieldCheck,
  Users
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

  // Determinar modalidad: 'DUENO' (Dueño de Casa / Copropietario) o 'ARRENDATARIO' (Inquilino)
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

        // Si es inquilino lcastro asignamos DPTO-102, si es dueño asignamos DPTO-101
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
      <div className="py-20 flex justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      {/* Banner Principal con Selector de Modalidad */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-3xl p-8 text-white shadow-xl border border-slate-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-xs font-semibold mb-3">
              <ShieldCheck className="h-4 w-4" />
              <span>Portal del Residente Condominal</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Bienvenido, {user?.username}
            </h1>
            <p className="text-slate-300 mt-1.5 text-sm max-w-xl leading-relaxed">
              {residentType === 'DUENO'
                ? 'Panel de Dueño de Casa: Consulta tus títulos de propiedad, escrituras, catastro y la información de tu vivienda en arrendamiento.'
                : 'Panel de Arrendatario: Consulta el estado de tus alícuotas del mes, historial de pagos, contrato de arriendo y vehículos autorizados para garita.'}
            </p>
          </div>

          {/* Selector de Rol de Residente (Dueño vs Inquilino) */}
          <div className="bg-slate-800/80 p-2 rounded-2xl border border-slate-700/80 flex flex-col gap-1.5 shrink-0">
            <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider px-2">
              Tipo de Residencia
            </span>
            <div className="flex gap-1.5 bg-slate-900/60 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setResidentType('DUENO')}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                  residentType === 'DUENO'
                    ? 'bg-indigo-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Home className="h-4 w-4" />
                <span>Dueño de Casa (Propietario)</span>
              </button>
              <button
                type="button"
                onClick={() => setResidentType('ARRENDATARIO')}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                  residentType === 'ARRENDATARIO'
                    ? 'bg-emerald-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Key className="h-4 w-4" />
                <span>Arrendatario (Inquilino)</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SECCIÓN 1: VISTA EXCLUSIVA PARA EL DUEÑO DE CASA (PROPIETARIO)           */}
      {/* ========================================================================= */}
      {residentType === 'DUENO' && (
        <div className="space-y-6">
          {/* Ficha Patrimonial y Escrituras */}
          <div className="bg-white rounded-3xl p-7 border border-slate-200 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                  <FileText className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Título de Propiedad, Escrituras & Ficha Catastral
                  </h2>
                  <p className="text-xs text-slate-500">
                    Información legal y patrimonial exclusiva del propietario titular
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => alert('Descargando copia legal certificada de escrituras (PDF)...')}
                className="flex items-center gap-2 text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-3.5 py-2 rounded-xl transition cursor-pointer border border-indigo-100"
              >
                <Download className="h-4 w-4" />
                <span>Descargar Escrituras (PDF)</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 space-y-1">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                  Notaría & Inscripción
                </span>
                <p className="text-sm font-bold text-slate-800">Notaría Décima Sexta de Quito</p>
                <p className="text-xs text-slate-500">Tomo: 8 • Folio: 452 • Repertorio #2024-819</p>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 space-y-1">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                  Clave Catastral Municipal
                </span>
                <p className="text-sm font-mono font-bold text-indigo-700">
                  {unit?.codigo_catastral || 'CAT-2026-T101'}
                </p>
                <p className="text-xs text-slate-500">Predio Urbano en Régimen Horizontal</p>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 space-y-1">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                  Coeficiente de Copropiedad
                </span>
                <p className="text-sm font-mono font-bold text-emerald-700">
                  {(Number(unit?.alicuota_coeficiente || 0.0125) * 100).toFixed(4)}%
                </p>
                <p className="text-xs text-slate-500">Participación en áreas comunales</p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2">
              <div className="p-3 bg-slate-50/80 rounded-xl border border-slate-100">
                <span className="text-xs text-slate-400 block">Vivienda</span>
                <span className="text-sm font-bold text-slate-800">{unit?.numero_unidad || 'DPTO-101'}</span>
              </div>
              <div className="p-3 bg-slate-50/80 rounded-xl border border-slate-100">
                <span className="text-xs text-slate-400 block">Área Construida</span>
                <span className="text-sm font-bold text-slate-800">{unit?.area_m2 || '95.50'} m²</span>
              </div>
              <div className="p-3 bg-slate-50/80 rounded-xl border border-slate-100">
                <span className="text-xs text-slate-400 block">Parqueaderos Titulados</span>
                <span className="text-sm font-bold text-slate-800">
                  {unit?.parqueaderos || 1} (Subsuelo 1)
                </span>
              </div>
              <div className="p-3 bg-slate-50/80 rounded-xl border border-slate-100">
                <span className="text-xs text-slate-400 block">Bodega Titulada</span>
                <span className="text-sm font-bold text-slate-800">Bodega #{unit?.bodegas || 1}</span>
              </div>
            </div>
          </div>

          {/* Información de la Propiedad en Arriendo (Solo si está arrendada) */}
          <div className="bg-white rounded-3xl p-7 border border-slate-200 shadow-xs space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
                  <Users className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Estado de mi Propiedad en Arrendamiento
                  </h2>
                  <p className="text-xs text-slate-500">
                    Control del contrato vigente, inquilino y garantía custodiada
                  </p>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-purple-100 text-purple-800 border border-purple-200">
                Inmueble en Arriendo
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
                <span className="text-xs text-slate-400 font-semibold block">Inquilino Actual</span>
                <p className="text-sm font-bold text-slate-900">
                  {occupancy?.inquilino_nombre || 'Luis Alberto Castro Molina'}
                </p>
                <p className="text-xs text-slate-500">
                  CI: {occupancy?.inquilino_identificacion || '0912345675'}
                </p>
                <p className="text-xs text-slate-500">
                  Tel: {occupancy?.inquilino_telefono || '0991234567'}
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
                <span className="text-xs text-slate-400 font-semibold block">Renta Mensual</span>
                <p className="text-xl font-bold text-indigo-700">
                  ${Number(occupancy?.monto_alquiler || 550).toFixed(2)}
                </p>
                <p className="text-xs text-slate-500">Cobro los primeros 5 días</p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
                <span className="text-xs text-slate-400 font-semibold block">Garantía en Custodia</span>
                <p className="text-xl font-bold text-emerald-700">
                  ${Number(occupancy?.monto_garantia || 1100).toFixed(2)}
                </p>
                <p className="text-xs text-slate-500">Custodiada por administración</p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
                <span className="text-xs text-slate-400 font-semibold block">Vigencia del Contrato</span>
                <p className="text-sm font-bold text-slate-900">
                  {occupancy?.contrato_inicio || '2026-01-01'} al {occupancy?.contrato_fin || '2026-12-31'}
                </p>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 mt-1">
                  <CheckCircle2 className="h-3 w-3" /> Contrato Vigente
                </span>
              </div>
            </div>

            <div className="p-4 bg-indigo-50/70 border border-indigo-100 rounded-2xl flex items-center justify-between text-xs text-indigo-900">
              <span className="flex items-center gap-2">
                <Info className="h-4 w-4 text-indigo-600" />
                Como dueño de casa, tu inquilino tiene habilitado el acceso por garita y el pago de expensas del mes.
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SECCIÓN 2: VISTA EXCLUSIVA PARA EL ARRENDATARIO (INQUILINO)              */}
      {/* ========================================================================= */}
      {residentType === 'ARRENDATARIO' && (
        <div className="space-y-6">
          {/* Alícuotas y Expensas por Pagar (Sin acceso a escrituras) */}
          <div className="bg-white rounded-3xl p-7 border border-slate-200 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                  <CreditCard className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Mis Alícuotas y Expensas Mensuales
                  </h2>
                  <p className="text-xs text-slate-500">
                    Control de valores por pagar, fechas de corte y pagos registrados
                  </p>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Al Día en Expensas
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Valor a pagar */}
              <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-900 to-indigo-950 text-white shadow-md space-y-3">
                <div className="flex items-center justify-between text-xs text-indigo-300">
                  <span>Expensa Mes Actual</span>
                  <Receipt className="h-4 w-4" />
                </div>
                <div>
                  <span className="text-3xl font-extrabold tracking-tight">$65.00</span>
                  <span className="text-xs text-slate-300 block mt-1">Mantenimiento condominal</span>
                </div>
                <div className="pt-2 border-t border-indigo-800/60 text-xs flex items-center gap-1.5 text-amber-300">
                  <Clock className="h-3.5 w-3.5" />
                  <span>Pagar antes del 10 para evitar 20% de mora</span>
                </div>
              </div>

              {/* Unidad Arrendada */}
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-100 space-y-2">
                <span className="text-xs text-slate-400 font-semibold block uppercase tracking-wider">
                  Vivienda que Habitas
                </span>
                <p className="text-lg font-bold text-slate-900">
                  {unit?.numero_unidad || 'DPTO-102'}
                </p>
                <p className="text-xs text-slate-600">
                  Sector: {unit?.block?.nombre || 'Torre Vista Hermosa'}
                </p>
                <p className="text-xs text-slate-500">
                  1 Parqueadero Asignado • Uso de áreas comunes permitido
                </p>
              </div>

              {/* Contrato de Arrendamiento */}
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-100 space-y-2">
                <span className="text-xs text-slate-400 font-semibold block uppercase tracking-wider">
                  Mi Contrato de Arriendo
                </span>
                <p className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-indigo-600" />
                  Vence: {occupancy?.contrato_fin || '31/Diciembre/2026'}
                </p>
                <p className="text-xs text-slate-500">
                  Canon de Arrendamiento: ${Number(occupancy?.monto_alquiler || 550).toFixed(2)} / mes
                </p>
                <span className="text-[11px] font-semibold text-emerald-600 block mt-1">
                  ✓ Habilitado por el Propietario
                </span>
              </div>
            </div>

            {/* Historial de Comprobantes Recientes */}
            <div className="pt-2">
              <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
                Últimos Comprobantes de Pago
              </h3>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                <div className="p-4 flex items-center justify-between text-xs bg-white">
                  <div className="flex items-center gap-3">
                    <div className="h-8 w-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                      ✓
                    </div>
                    <div>
                      <p className="font-bold text-slate-800">Alícuota Ordinaria - Octubre 2026</p>
                      <p className="text-slate-400">Cancelado mediante Transferencia Bancaria</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-slate-900">$65.00</p>
                    <span className="text-[10px] font-semibold text-emerald-600">PAGADO</span>
                  </div>
                </div>

                <div className="p-4 flex items-center justify-between text-xs bg-white">
                  <div className="flex items-center gap-3">
                    <div className="h-8 w-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                      ✓
                    </div>
                    <div>
                      <p className="font-bold text-slate-800">Alícuota Ordinaria - Septiembre 2026</p>
                      <p className="text-slate-400">Cancelado mediante Depósito</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-slate-900">$65.00</p>
                    <span className="text-[10px] font-semibold text-emerald-600">PAGADO</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Vehículos Autorizados del Inquilino para Garita */}
          <div className="bg-white rounded-3xl p-7 border border-slate-200 shadow-xs space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                  <Car className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Mis Vehículos Habilitados para Garita
                  </h2>
                  <p className="text-xs text-slate-500">
                    Autos autorizados para apertura de portones con tag RFID
                  </p>
                </div>
              </div>
            </div>

            {vehicles.length === 0 ? (
              <div className="p-6 text-center text-slate-500 text-xs bg-slate-50 rounded-2xl">
                No hay vehículos registrados para esta unidad
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {vehicles.map((v) => (
                  <div key={v.id} className="p-5 rounded-2xl border border-slate-200 bg-slate-50/50 shadow-xs">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-lg font-mono font-extrabold text-slate-900 tracking-wider">
                        {v.placa}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                        {v.activo ? 'AUTORIZADO' : 'INACTIVO'}
                      </span>
                    </div>
                    <div className="space-y-1 text-xs text-slate-600">
                      <p className="font-semibold text-slate-800">
                        {v.marca} {v.modelo}
                      </p>
                      <p className="text-slate-500">Color: {v.color}</p>
                      <p className="text-indigo-600 font-medium flex items-center gap-1 pt-2 border-t border-slate-200">
                        <Key className="h-3.5 w-3.5" /> Tag RFID: {v.tag_garita || 'Sin Tag'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
