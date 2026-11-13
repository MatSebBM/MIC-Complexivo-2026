import React, { useEffect, useState } from 'react';
import { SectionTabs } from '../components/SectionTabs';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { moduleAccess } from '../config/moduleAccess';

type Vivienda = { id: string; codigo: string; ubicacion: string; tipo: string; area_m2: string; alicuota_pct: string; activa: boolean };
type Ocupacion = { id: string; vivienda_codigo: string; tipo: string; fecha_inicio: string; fecha_fin: string | null };
type Vehiculo = { id: string; placa: string; marca: string; color: string; tipo: string; fecha_fin: string | null; vivienda_codigo: string };
export const ResidentView: React.FC = () => {
  const { user } = useAuth();
  const [viviendas, setViviendas] = useState<Vivienda[]>([]);
  const [ocupaciones, setOcupaciones] = useState<Ocupacion[]>([]);
  const [vehiculos, setVehiculos] = useState<Vehiculo[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true; setLoading(true); setError(''); setViviendas([]); setOcupaciones([]); setVehiculos([]);
    Promise.all([apiClient.get<Vivienda[]>('/catastro/viviendas?solo_mios=true'), apiClient.get<Ocupacion[]>('/catastro/ocupaciones?solo_mios=true'), apiClient.get<Vehiculo[]>('/catastro/vehiculos?solo_mios=true')])
      .then(([v, o, c]) => { if (active) { setViviendas(v.data); setOcupaciones(o.data); setVehiculos(c.data); } })
      .catch(() => { if (active) setError('No fue posible consultar sus datos.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user?.activeConjunto?.id]);
  return <div><h1 className="h3">Mi residencia</h1><p>Conjunto: {user?.activeConjunto?.nombre}</p>
    {error && <div role="alert" className="alert alert-danger">{error}</div>}
    {loading ? <p>Cargando…</p> : <>
      <SectionTabs sections={[{ id: 'homes', label: 'Viviendas', allowedRoles: moduleAccess.resident.tabs.homes, content: <section className="card mb-3"><div className="card-body"><h2 className="h5">Mis viviendas</h2>{viviendas.length ? <ul>{viviendas.map(v => <li key={v.id}>{v.codigo} · {v.tipo} · {v.ubicacion} · {v.area_m2} m²</li>)}</ul> : <p>No hay viviendas vinculadas a su cuenta en este conjunto.</p>}</div></section> },
      { id: 'occupancies', label: 'Ocupaciones', allowedRoles: moduleAccess.resident.tabs.occupancies, content: <section className="card mb-3"><div className="card-body"><h2 className="h5">Mis ocupaciones</h2>{ocupaciones.length ? <ul>{ocupaciones.map(o => <li key={o.id}>{o.vivienda_codigo} · {o.tipo} · {o.fecha_inicio} — {o.fecha_fin || 'vigente'}</li>)}</ul> : <p>No hay ocupaciones registradas.</p>}</div></section> },
      { id: 'vehicles', label: 'Vehículos', allowedRoles: moduleAccess.resident.tabs.vehicles, content: <section className="card mb-3"><div className="card-body"><h2 className="h5">Mis vehículos</h2>{vehiculos.length ? <ul>{vehiculos.map(v => <li key={v.id}>{v.placa} · {v.marca} · {v.color} · {v.vivienda_codigo} {v.fecha_fin ? `· hasta ${v.fecha_fin}` : ''}</li>)}</ul> : <p>No hay vehículos registrados.</p>}</div></section> }]} />
    </>}
  </div>;
};
