import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { SectionTabs } from '../components/SectionTabs';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { moduleAccess } from '../config/moduleAccess';

type Vivienda = { id: string; codigo: string; tipo: string; ubicacion: string; area_m2: string; alicuota_pct: string; activa: boolean };
type Persona = { id: string; identificacion: string; nombres: string; telefono: string; correo: string; activa: boolean; usuario_id: string | null };
type Titular = { persona_id: string; porcentaje: string; mandatario: boolean };
type Historial = { vivienda: Vivienda; titularidades: Array<Record<string, string>>; ocupaciones: Array<Record<string, string>>; vehiculos: Array<Record<string, string>>; anexos: Array<Record<string, string>>; visitas: Array<Record<string, string>> };
const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const detalleError = (err: unknown) => axios.isAxiosError(err) && typeof err.response?.data?.detail === 'string' ? err.response.data.detail : 'No se pudo completar la operación. Verifique los datos.';
const viviendaVacia = { codigo:'', tipo:'CASA', ubicacion:'', area_m2:'', alicuota_pct:'' };
const personaVacia = { identificacion:'', nombres:'', telefono:'', correo:'' };

export function UnitsView() {
  const { user } = useAuth();
  const admin = user?.roles.includes('ADMIN') ?? false;
  const editaPersonas = admin || !!user?.roles.includes('SECRETARIO');
  const [viviendas, setViviendas] = useState<Vivienda[]>([]);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [vivienda, setVivienda] = useState(viviendaVacia);
  const [persona, setPersona] = useState(personaVacia);
  const [titulares, setTitulares] = useState<Titular[]>([{ persona_id:'', porcentaje:'100', mandatario:false }]);
  const [seleccion, setSeleccion] = useState('');
  const [fecha, setFecha] = useState(hoy);
  const [historial, setHistorial] = useState<Historial | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [busqueda, setBusqueda] = useState('');

  const cargar = useCallback(async () => {
    setLoading(true); setError(''); setHistorial(null); setSeleccion('');
    try {
      const [resViviendas, resPersonas] = await Promise.all([
        apiClient.get<Vivienda[]>('/catastro/viviendas'), apiClient.get<Persona[]>('/catastro/personas'),
      ]);
      setViviendas(resViviendas.data); setPersonas(resPersonas.data);
    } catch (err) { setError(detalleError(err)); }
    finally { setLoading(false); }
  }, [user?.activeConjunto?.id]);
  useEffect(() => { void cargar(); }, [cargar]);

  const ejecutar = async (fn: () => Promise<unknown>, texto: string) => {
    setBusy(true); setError(''); setMensaje('');
    try { await fn(); await cargar(); setMensaje(texto); }
    catch (err) { setError(detalleError(err)); }
    finally { setBusy(false); }
  };
  const guardarVivienda = (event: React.FormEvent) => {
    event.preventDefault(); void ejecutar(async () => {
      await apiClient.post('/catastro/viviendas', vivienda); setVivienda(viviendaVacia);
    }, 'Vivienda registrada.');
  };
  const guardarPersona = (event: React.FormEvent) => {
    event.preventDefault(); void ejecutar(async () => {
      await apiClient.post('/catastro/personas', persona); setPersona(personaVacia);
    }, 'Persona registrada.');
  };
  const guardarTitulares = (event: React.FormEvent) => {
    event.preventDefault();
    if (!seleccion) { setError('Seleccione una vivienda.'); return; }
    const suma = titulares.reduce((total, titular) => total + Number(titular.porcentaje), 0);
    if (Math.abs(suma - 100) > 0.001) { setError('Los porcentajes de propiedad deben sumar 100 %.'); return; }
    void ejecutar(() => apiClient.post(`/catastro/viviendas/${seleccion}/titularidades`, { fecha_inicio: fecha, titulares }), 'Titularidad registrada.');
  };
  const verHistorial = async (id: string) => {
    setError('');
    try { const { data } = await apiClient.get<Historial>(`/catastro/viviendas/${id}/historial`); setHistorial(data); }
    catch (err) { setError(detalleError(err)); }
  };
  const vincular = async (p: Persona) => {
    const id = window.prompt(`Identificador de usuario para ${p.nombres}:`);
    if (!id) return;
    await ejecutar(() => apiClient.post(`/catastro/personas/${p.id}/vinculo-usuario`, { usuario_id:id }), 'Cuenta vinculada.');
  };
  const editarPersona = async (p: Persona) => {
    const nombres = window.prompt('Nombres:', p.nombres); if (!nombres) return;
    const telefono = window.prompt('Teléfono:', p.telefono); if (!telefono) return;
    const correo = window.prompt('Correo:', p.correo); if (!correo) return;
    await ejecutar(() => apiClient.patch(`/catastro/personas/${p.id}`, { nombres, telefono, correo }), 'Persona actualizada.');
  };
  const filtradas = viviendas.filter(v => `${v.codigo} ${v.ubicacion}`.toLowerCase().includes(busqueda.toLowerCase()));
  const total = viviendas.filter(v => v.activa).reduce((acc, v) => acc + Number(v.alicuota_pct), 0);
  return <div className="container-fluid p-0">
    <h1 className="h3">Viviendas y copropietarios</h1>
    <p className="text-secondary">Conjunto: {user?.activeConjunto?.nombre}. Alícuotas registradas: {total.toFixed(4)} %.</p>
    {error && <div className="alert alert-danger" role="alert">{error}</div>}
    {mensaje && <div className="alert alert-success" role="status">{mensaje}</div>}
    {loading ? <p>Cargando…</p> : <>
      <SectionTabs sections={[{ id: 'units', label: 'Viviendas', allowedRoles: moduleAccess.units.tabs.units, content: <><label className="form-label w-100">Buscar vivienda<input className="form-control" value={busqueda} onChange={e => setBusqueda(e.target.value)} /></label>
      <div className="table-responsive mb-4"><table className="table table-striped"><thead><tr><th>Código</th><th>Tipo</th><th>Ubicación</th><th>Área</th><th>Alícuota</th><th>Historial</th></tr></thead><tbody>
        {filtradas.map(v => <tr key={v.id}><td>{v.codigo}</td><td>{v.tipo}</td><td>{v.ubicacion}</td><td>{v.area_m2} m²</td><td>{v.alicuota_pct} %</td><td><button type="button" className="btn btn-sm btn-outline-primary" onClick={() => void verHistorial(v.id)}>Consultar</button></td></tr>)}
        {!filtradas.length && <tr><td colSpan={6}>No hay viviendas registradas.</td></tr>}
      </tbody></table></div>
      {historial && <section className="card mb-4"><div className="card-body"><div className="d-flex justify-content-between"><h2 className="h5">Historial: {historial.vivienda.codigo}</h2><button type="button" className="btn-close" aria-label="Cerrar historial" onClick={() => setHistorial(null)} /></div>
        {(['titularidades','ocupaciones','vehiculos','anexos','visitas'] as const).map(key => <div key={key} className="mt-3"><h3 className="h6 text-capitalize">{key}</h3>{historial[key].length ? <ul>{historial[key].map((row, i) => <li key={row.id || i}>{[row.nombres || row.codigo || row.placa, row.fecha_inicio || row.inicio, row.fecha_fin || row.fin, row.motivo_fin || row.motivo_cancelacion].filter(Boolean).join(' · ')}</li>)}</ul> : <p className="text-secondary small">Sin registros.</p>}</div>)}
      </div></section>}
      </> }, ...(admin ? [{ id: 'create', label: 'Registrar vivienda', allowedRoles: moduleAccess.units.tabs.create, content: <form className="card mb-4" onSubmit={guardarVivienda}><div className="card-body"><h2 className="h5">Registrar vivienda</h2><div className="row g-3">
        <label className="col-md-4">Código<input required maxLength={50} className="form-control" value={vivienda.codigo} onChange={e => setVivienda({...vivienda,codigo:e.target.value})} /></label>
        <label className="col-md-4">Tipo<select className="form-select" value={vivienda.tipo} onChange={e => setVivienda({...vivienda,tipo:e.target.value})}><option value="CASA">Casa</option><option value="DEPARTAMENTO">Departamento</option></select></label>
        <label className="col-md-4">Ubicación<input required maxLength={200} className="form-control" value={vivienda.ubicacion} onChange={e => setVivienda({...vivienda,ubicacion:e.target.value})} /></label>
        <label className="col-md-4">Área m²<input required type="number" min="0.01" step="0.01" className="form-control" value={vivienda.area_m2} onChange={e => setVivienda({...vivienda,area_m2:e.target.value})} /></label>
        <label className="col-md-4">Alícuota %<input required type="number" min="0" max="100" step="0.0001" className="form-control" value={vivienda.alicuota_pct} onChange={e => setVivienda({...vivienda,alicuota_pct:e.target.value})} /></label>
      </div><button className="btn btn-primary mt-3" disabled={busy}>Registrar vivienda</button></div></form> }] : []),
      { id: 'people', label: 'Personas', allowedRoles: moduleAccess.units.tabs.people, content: <section className="card mb-4"><div className="card-body"><h2 className="h5">Personas</h2><div className="table-responsive"><table className="table"><thead><tr><th>Identificación</th><th>Nombre</th><th>Contacto</th><th>Cuenta</th><th>Acciones</th></tr></thead><tbody>{personas.map(p => <tr key={p.id}><td>{p.identificacion}</td><td>{p.nombres}</td><td>{p.telefono}<br />{p.correo}</td><td>{p.usuario_id ? 'Vinculada' : 'Sin vincular'}</td><td>{editaPersonas && <button type="button" className="btn btn-sm btn-outline-secondary me-2" onClick={() => void editarPersona(p)}>Editar</button>}{admin && !p.usuario_id && <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => void vincular(p)}>Vincular cuenta</button>}</td></tr>)}</tbody></table></div>
      {editaPersonas && <form onSubmit={guardarPersona}><h3 className="h6">Registrar persona</h3><div className="row g-2">{(['identificacion','nombres','telefono','correo'] as const).map(k => <label key={k} className="col-md-3 text-capitalize">{k}<input required type={k === 'correo' ? 'email' : 'text'} className="form-control" value={persona[k]} onChange={e => setPersona({...persona,[k]:e.target.value})} /></label>)}</div><button className="btn btn-primary mt-3" disabled={busy}>Registrar persona</button></form>}</div></section> },
      ...(admin ? [{ id: 'ownership', label: 'Titularidades', allowedRoles: moduleAccess.units.tabs.ownership, content: <form className="card mb-4" onSubmit={guardarTitulares}><div className="card-body"><h2 className="h5">Registrar titularidad inicial</h2>
        <label className="form-label">Vivienda<select required className="form-select" value={seleccion} onChange={e => setSeleccion(e.target.value)}><option value="">Seleccione</option>{viviendas.filter(v => v.activa).map(v => <option key={v.id} value={v.id}>{v.codigo}</option>)}</select></label>
        <label className="form-label ms-3">Fecha de inicio<input type="date" required className="form-control" value={fecha} onChange={e => setFecha(e.target.value)} /></label>
        {titulares.map((t,i) => <div className="row g-2 align-items-end mb-2" key={i}>
          <label className="col-md-4">Persona<select required className="form-select" value={t.persona_id} onChange={e => setTitulares(titulares.map((x,n) => n===i ? {...x,persona_id:e.target.value} : x))}><option value="">Seleccione</option>{personas.filter(p => p.activa).map(p => <option key={p.id} value={p.id}>{p.nombres} — {p.identificacion}</option>)}</select></label>
          <label className="col-md-3">Propiedad %<input required type="number" min="0.01" max="100" step="0.01" className="form-control" value={t.porcentaje} onChange={e => setTitulares(titulares.map((x,n) => n===i ? {...x,porcentaje:e.target.value} : x))} /></label>
          <label className="col-md-2"><input type="radio" name="mandatario" checked={t.mandatario} onChange={() => setTitulares(titulares.map((x,n) => ({...x,mandatario:n===i})))} /> Mandatario</label>
          {titulares.length > 1 && <div className="col-md-2"><button type="button" className="btn btn-outline-danger" onClick={() => setTitulares(titulares.filter((_,n) => n!==i))}>Quitar</button></div>}
        </div>)}
        <button type="button" className="btn btn-outline-primary me-2" onClick={() => setTitulares([...titulares,{persona_id:'',porcentaje:'',mandatario:false}])}>Agregar propietario</button><button className="btn btn-primary" disabled={busy}>Registrar titularidad</button>
      </div></form> }] : [])]} />
    </>}
  </div>;
}
