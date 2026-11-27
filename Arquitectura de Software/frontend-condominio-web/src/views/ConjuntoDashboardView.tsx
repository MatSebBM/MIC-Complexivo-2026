import { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';

type Vivienda = { id: string; codigo: string; tipo: string; ubicacion: string; area_m2: string; activa: boolean; sector_id: string | null };
type Sector = { id: string; codigo: string; nombre: string; tipo: string; padre_id: string | null };
type Estado = { saldoConocido: number | string; saldoCompleto: boolean };

export function ConjuntoDashboardView() {
  const { user } = useAuth();
  const [viviendas, setViviendas] = useState<Vivienda[]>([]);
  const [sectores, setSectores] = useState<Sector[]>([]);
  const [seleccion, setSeleccion] = useState<string | null>(null);
  const [saldo, setSaldo] = useState<number | null>(null);
  const [saldoCompleto, setSaldoCompleto] = useState(false);
  const [saldoEstado, setSaldoEstado] = useState<'inicial' | 'cargando' | 'disponible' | 'error'>('inicial');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const puedeVerSaldo = user?.roles.some(r => ['ADMIN', 'PRESIDENTE', 'TESORERO', 'RESIDENTE', 'CLIENTE'].includes(r)) ?? false;

  useEffect(() => {
    let vigente = true;
    setCargando(true); setError(''); setSeleccion(null); setSaldo(null); setSaldoEstado('inicial');
    Promise.all([apiClient.get<Vivienda[]>('/catastro/viviendas'), apiClient.get<Sector[]>('/catastro/sectores')])
      .then(([v, s]) => { if (vigente) { setViviendas(v.data); setSectores(s.data); } })
      .catch(() => { if (vigente) { setViviendas([]); setSectores([]); setError('No se pudo cargar el mapa. Intente nuevamente.'); } })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [user?.activeConjunto?.id]);

  useEffect(() => {
    let vigente = true;
    setSaldo(null);
    if (!seleccion || !puedeVerSaldo) { setSaldoEstado('inicial'); return; }
    setSaldoEstado('cargando');
    apiClient.get<Estado>(`/sprint2/cartera/${seleccion}/resumen`)
      .then(({ data }) => {
        const value = Number(data.saldoConocido);
        if (vigente) { if (data.saldoConocido == null || typeof data.saldoCompleto !== 'boolean' || !Number.isFinite(value) || value < 0) setSaldoEstado('error'); else { setSaldo(value); setSaldoCompleto(data.saldoCompleto); setSaldoEstado('disponible'); } }
      })
      .catch(() => { if (vigente) setSaldoEstado('error'); });
    return () => { vigente = false; };
  }, [seleccion, puedeVerSaldo, user?.activeConjunto?.id]);

  const vivienda = viviendas.find(v => v.id === seleccion);
  const grupos = sectores.map(s => ({ id: s.id, nombre: `${s.tipo} ${s.codigo} · ${s.nombre}`, tipo: s.tipo, viviendas: viviendas.filter(v => v.sector_id === s.id) }));
  const sinSector = viviendas.filter(v => !sectores.some(s => s.id === v.sector_id));
  if (sinSector.length) grupos.push({ id: 'sin-sector', nombre: 'Sin sector asignado', tipo: '', viviendas: sinSector });
  return <div className="container-fluid p-0">
    <h1 className="h3">Mapa del conjunto</h1><p className="text-secondary">{user?.activeConjunto?.nombre} · Vista esquemática, no representa posiciones geográficas.</p>
    {error && <div className="alert alert-danger" role="alert">{error} <button className="btn btn-sm btn-outline-danger" onClick={() => window.location.reload()}>Reintentar</button></div>}
    {cargando ? <p>Cargando mapa…</p> : !error && viviendas.length === 0 ? <div className="alert alert-light border">No hay viviendas disponibles para mostrar.</div> : <div className="row g-4">
      <div className="col-lg-8"><div className="d-flex flex-wrap gap-3">{grupos.filter(g => g.viviendas.length).map(grupo => <section key={grupo.id} className="card flex-grow-1 shadow-sm" style={{ minWidth: 230 }}><div className="card-body"><h2 className="h6"><i className={`bi ${grupo.tipo === 'BLOQUE' ? 'bi-buildings' : 'bi-houses'} me-2 text-primary`} />{grupo.nombre}</h2><div className="d-flex flex-wrap gap-2">{grupo.viviendas.map(v => <button type="button" key={v.id} className={`btn ${seleccion === v.id ? 'btn-primary' : 'btn-outline-primary'}`} aria-pressed={seleccion === v.id} onClick={() => { if (seleccion !== v.id) { setSaldo(null); setSaldoEstado('cargando'); setSeleccion(v.id); } }}><i className={`bi ${v.tipo === 'CASA' ? 'bi-house-door' : 'bi-building'} me-1`} />{v.codigo}</button>)}</div></div></section>)}</div></div>
      <div className="col-lg-4"><section className="card shadow-sm"><div className="card-body">{vivienda ? <><h2 className="h5">{vivienda.tipo === 'CASA' ? 'Casa' : 'Departamento'} {vivienda.codigo}</h2><p className="mb-1">Ubicación: {vivienda.ubicacion}</p><p className="mb-1">Área: {vivienda.area_m2} m²</p><p>Estado: {vivienda.activa ? 'Activa' : 'Inactiva'}</p>{puedeVerSaldo && <div role="status" className={`alert ${saldoEstado === 'disponible' ? (saldo === 0 && saldoCompleto ? 'alert-success' : 'alert-warning') : 'alert-secondary'} mb-0`}>{saldoEstado === 'cargando' ? 'Consultando saldo…' : saldoEstado === 'error' ? 'Saldo no disponible; no se puede verificar si está al día.' : saldoEstado === 'disponible' ? (saldo === 0 ? (saldoCompleto ? 'Al día' : 'Saldo total no disponible; hay obligaciones sin identificar.') : `${saldoCompleto ? 'Saldo pendiente' : 'Deuda conocida'}: $${saldo?.toFixed(2)}${saldoCompleto ? '' : ' · Saldo total no verificable.'}`) : ''}</div>}</> : <p className="text-secondary mb-0">Seleccione una vivienda para consultar su información.</p>}</div></section></div>
    </div>}
  </div>;
}
