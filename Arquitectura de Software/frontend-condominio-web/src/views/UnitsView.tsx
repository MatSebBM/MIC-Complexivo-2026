import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { SectionTabs } from '../components/SectionTabs';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { moduleAccess } from '../config/moduleAccess';

type Vivienda = { id: string; codigo: string; tipo: string; ubicacion: string; area_m2: string; alicuota_pct: string; activa: boolean; sector_id: string | null };
type Sector = { id: string; tipo: 'ETAPA' | 'MANZANA' | 'BLOQUE'; codigo: string; nombre: string; padre_id: string | null };
type Persona = { id: string; identificacion: string; nombres: string; telefono: string; correo: string; activa: boolean; usuario_id: string | null };
type Padron = { persona_id: string; nombres: string; identificacion: string; vivienda_id: string; vivienda_codigo: string; ubicacion: string; tipo: string; fecha_inicio: string; fecha_fin: string | null; vigente: boolean };
type Titular = { persona_id: string; porcentaje: string; mandatario: boolean };
type Historial = { vivienda: Vivienda; titularidades: Array<Record<string, string>>; ocupaciones: Array<Record<string, string>>; vehiculos: Array<Record<string, string>>; anexos: Array<Record<string, string>>; visitas: Array<Record<string, string>> };
const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const detalleError = (err: unknown) => axios.isAxiosError(err) && typeof err.response?.data?.detail === 'string' ? err.response.data.detail : 'No se pudo completar la operación. Verifique los datos.';
const viviendaVacia = { codigo:'', tipo:'CASA', ubicacion:'', area_m2:'', alicuota_pct:'', sector_id:'' };
const sectorVacio = { tipo:'ETAPA', codigo:'', nombre:'', padre_id:'' };
const personaVacia = { identificacion:'', nombres:'', telefono:'', correo:'' };

export function UnitsView() {
  const { user } = useAuth();
  const admin = user?.roles.includes('ADMIN') ?? false;
  const editaPersonas = admin || !!user?.roles.includes('SECRETARIO');
  const [viviendas, setViviendas] = useState<Vivienda[]>([]);
  const [sectores, setSectores] = useState<Sector[]>([]);
  const [sector, setSector] = useState(sectorVacio);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [padron, setPadron] = useState<Padron[]>([]);
  const [filtroPadron, setFiltroPadron] = useState('');
  const [estadoPadron, setEstadoPadron] = useState('VIGENTE');
  const [vivienda, setVivienda] = useState(viviendaVacia);
  const [persona, setPersona] = useState(personaVacia);
  const [titulares, setTitulares] = useState<Titular[]>([{ persona_id:'', porcentaje:'100', mandatario:false }]);
  const [seleccion, setSeleccion] = useState('');
  const [modoTitularidad, setModoTitularidad] = useState<'inicial' | 'transferencia'>('inicial');
  const [fecha, setFecha] = useState(hoy);
  const [historial, setHistorial] = useState<Historial | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [mapaSeleccion, setMapaSeleccion] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setLoading(true); setError(''); setHistorial(null); setSeleccion('');
    try {
      const [resViviendas, resPersonas, resPadron, resSectores] = await Promise.all([
        apiClient.get<Vivienda[]>('/catastro/viviendas'), apiClient.get<Persona[]>('/catastro/personas'),
        apiClient.get<Padron[]>('/catastro/padron'),
        apiClient.get<Sector[]>('/catastro/sectores'),
      ]);
      setViviendas(resViviendas.data); setPersonas(resPersonas.data); setPadron(resPadron.data); setSectores(resSectores.data);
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
  const guardarSector = (event: React.FormEvent) => {
    event.preventDefault(); void ejecutar(async () => {
      await apiClient.post('/catastro/sectores', { ...sector, padre_id: sector.padre_id || null }); setSector(sectorVacio);
    }, 'Sector registrado.');
  };
  const nombreSector = (id: string | null | undefined) => {
    const actual = sectores.find(s => s.id === id);
    if (!actual) return 'Sin asignar';
    const padre = sectores.find(s => s.id === actual.padre_id);
    return `${padre ? `${padre.codigo} / ` : ''}${actual.tipo} ${actual.codigo} — ${actual.nombre}`;
  };
  const guardarTitulares = (event: React.FormEvent) => {
    event.preventDefault();
    if (!seleccion) { setError('Seleccione una vivienda.'); return; }
    const suma = titulares.reduce((total, titular) => total + Number(titular.porcentaje), 0);
    if (Math.abs(suma - 100) > 0.001) { setError('Los porcentajes de propiedad deben sumar 100 %.'); return; }
    const accion = modoTitularidad === 'inicial' ? 'titularidades' : 'transferir';
    void ejecutar(() => apiClient.post(`/catastro/viviendas/${seleccion}/${accion}`, { fecha_inicio: fecha, titulares }), modoTitularidad === 'inicial' ? 'Titularidad registrada.' : 'Transferencia registrada.');
  };
  const deshabilitar = async (v: Vivienda) => {
    const fechaBaja = window.prompt('Fecha de baja (AAAA-MM-DD):', hoy());
    if (!fechaBaja) return;
    const motivo = window.prompt('Motivo de la baja (mínimo 5 caracteres):');
    if (!motivo) return;
    await ejecutar(() => apiClient.post(`/catastro/viviendas/${v.id}/deshabilitar`, { fecha_baja: fechaBaja, motivo }), 'Vivienda deshabilitada.');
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
  const deshabilitarPersona = async (p: Persona) => {
    const fechaBaja = window.prompt('Fecha de baja (AAAA-MM-DD):', hoy());
    if (!fechaBaja) return;
    const motivo = window.prompt(`Motivo de baja de ${p.nombres} (mínimo 5 caracteres):`);
    if (!motivo) return;
    await ejecutar(() => apiClient.post(`/catastro/personas/${p.id}/deshabilitar`, { fecha_baja: fechaBaja, motivo }), 'Persona deshabilitada.');
  };
  const filtradas = viviendas.filter(v => `${v.codigo} ${v.ubicacion} ${nombreSector(v.sector_id)}`.toLowerCase().includes(busqueda.toLowerCase()));
  const total = viviendas.filter(v => v.activa).reduce((acc, v) => acc + Number(v.alicuota_pct), 0);
  const padronFiltrado = padron.filter(item =>
    (estadoPadron === 'TODOS' || item.vigente === (estadoPadron === 'VIGENTE')) &&
    `${item.ubicacion} ${item.vivienda_codigo} ${item.nombres} ${item.identificacion} ${nombreSector(viviendas.find(v => v.id === item.vivienda_id)?.sector_id)}`.toLowerCase().includes(filtroPadron.toLowerCase()));
  return <div className="container-fluid p-0">
    <h1 className="h3">Viviendas y copropietarios</h1>
    <p className="text-secondary">Conjunto: {user?.activeConjunto?.nombre}. Alícuotas registradas: {total.toFixed(4)} %.</p>
    <section className="card mb-4" aria-label="Mapa esquemático del conjunto"><div className="card-body">
      <h2 className="h5">Mapa del conjunto</h2><p className="text-secondary small">Vista esquemática por sector; seleccione una vivienda para consultar sus datos. La posición no representa un plano geográfico.</p>
      {loading ? <p>Cargando mapa…</p> : !viviendas.length ? <p>No hay viviendas registradas para mostrar.</p> : <div className="row g-3">
        <div className="col-lg-8"><div className="d-flex flex-wrap gap-3">{[...sectores, ...(viviendas.some(v => !v.sector_id) ? [{id:'sin-sector', nombre:'Sin sector asignado', codigo:'', tipo:'MANZANA' as const, padre_id:null}] : [])].map(s => {
          const unidades = viviendas.filter(v => (v.sector_id || 'sin-sector') === s.id);
          if (!unidades.length) return null;
          return <section key={s.id} className="border rounded-4 p-3 bg-light flex-grow-1" style={{minWidth:220}}><h3 className="h6">{s.tipo === 'BLOQUE' ? '🏢' : '🏘️'} {s.nombre}</h3><div className="d-flex flex-wrap gap-2">{unidades.map(v => <button key={v.id} type="button" className={`btn btn-sm ${mapaSeleccion === v.id ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => setMapaSeleccion(v.id)} aria-pressed={mapaSeleccion === v.id}>{v.tipo === 'CASA' ? '⌂' : '▦'} {v.codigo}</button>)}</div></section>;
        })}</div></div><div className="col-lg-4">{(() => { const v = viviendas.find(item => item.id === mapaSeleccion); return v ? <div className="border rounded-4 p-3"><h3 className="h5">{v.tipo === 'CASA' ? 'Casa' : 'Departamento'} {v.codigo}</h3><p className="mb-1">Sector: {nombreSector(v.sector_id)}</p><p className="mb-1">Ubicación: {v.ubicacion}</p><p className="mb-1">Área: {v.area_m2} m²</p><p className="mb-1">Alícuota: {v.alicuota_pct} %</p><p className="mb-0">Estado: {v.activa ? 'Activa' : 'Inactiva'}</p></div> : <p className="text-secondary">Seleccione una vivienda para ver su información.</p>; })()}</div>
      </div>}
    </div></section>
    {error && <div className="alert alert-danger" role="alert">{error}</div>}
    {mensaje && <div className="alert alert-success" role="status">{mensaje}</div>}
    {loading ? <p>Cargando…</p> : <>
      <SectionTabs sections={[{ id: 'units', label: 'Viviendas', allowedRoles: moduleAccess.units.tabs.units, content: <><label className="form-label w-100">Buscar vivienda<input className="form-control" value={busqueda} onChange={e => setBusqueda(e.target.value)} /></label>
      <div className="table-responsive mb-4"><table className="table table-striped"><thead><tr><th>Código</th><th>Tipo</th><th>Sector</th><th>Ubicación</th><th>Área</th><th>Alícuota</th><th>Acciones</th></tr></thead><tbody>
        {filtradas.map(v => <tr key={v.id}><td>{v.codigo}</td><td>{v.tipo}</td><td>{nombreSector(v.sector_id)}{admin && v.activa && !v.sector_id && <select aria-label={`Asignar sector a ${v.codigo}`} className="form-select form-select-sm" defaultValue="" disabled={busy} onChange={e => { if (e.target.value) void ejecutar(() => apiClient.patch(`/catastro/viviendas/${v.id}/sector`, { sector_id:e.target.value }), 'Sector asignado.'); }}><option value="">Asignar sector</option>{sectores.map(s => <option key={s.id} value={s.id}>{nombreSector(s.id)}</option>)}</select>}</td><td>{v.ubicacion}</td><td>{v.area_m2} m²</td><td>{v.alicuota_pct} %</td><td><button type="button" className="btn btn-sm btn-outline-primary me-2" onClick={() => void verHistorial(v.id)}>Consultar historial</button>{admin && v.activa && <button type="button" className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => void deshabilitar(v)}>Deshabilitar</button>}</td></tr>)}
        {!filtradas.length && <tr><td colSpan={7}>No hay viviendas registradas.</td></tr>}
      </tbody></table></div>
      {historial && <section className="card mb-4"><div className="card-body"><div className="d-flex justify-content-between"><h2 className="h5">Historial: {historial.vivienda.codigo}</h2><button type="button" className="btn-close" aria-label="Cerrar historial" onClick={() => setHistorial(null)} /></div>
        {(['titularidades','ocupaciones','vehiculos','anexos','visitas'] as const).map(key => <div key={key} className="mt-3"><h3 className="h6 text-capitalize">{key}</h3>{historial[key].length ? <ul>{historial[key].map((row, i) => <li key={row.id || i}>{[row.nombres || row.codigo || row.placa, row.fecha_inicio || row.inicio, row.fecha_fin || row.fin, row.motivo_fin || row.motivo_cancelacion].filter(Boolean).join(' · ')}</li>)}</ul> : <p className="text-secondary small">Sin registros.</p>}</div>)}
      </div></section>}
      </> }, ...(admin ? [{ id: 'create', label: 'Registrar vivienda', allowedRoles: moduleAccess.units.tabs.create, content: <><form className="card mb-4" onSubmit={guardarSector}><div className="card-body"><h2 className="h5">Registrar etapa, manzana o bloque</h2><div className="row g-3"><label className="col-md-3">Tipo<select className="form-select" value={sector.tipo} onChange={e => setSector({...sector,tipo:e.target.value,padre_id:''})}><option value="ETAPA">Etapa</option><option value="MANZANA">Manzana</option><option value="BLOQUE">Bloque</option></select></label><label className="col-md-3">Código<input required maxLength={50} className="form-control" value={sector.codigo} onChange={e => setSector({...sector,codigo:e.target.value})} /></label><label className="col-md-3">Nombre<input required maxLength={150} className="form-control" value={sector.nombre} onChange={e => setSector({...sector,nombre:e.target.value})} /></label><label className="col-md-3">Sector superior<select className="form-select" value={sector.padre_id} onChange={e => setSector({...sector,padre_id:e.target.value})}><option value="">Sin sector superior</option>{sectores.filter(s => (sector.tipo === 'MANZANA' && s.tipo === 'ETAPA') || (sector.tipo === 'BLOQUE' && ['ETAPA','MANZANA'].includes(s.tipo))).map(s => <option key={s.id} value={s.id}>{nombreSector(s.id)}</option>)}</select></label></div><button className="btn btn-outline-primary mt-3" disabled={busy}>Registrar sector</button></div></form><form className="card mb-4" onSubmit={guardarVivienda}><div className="card-body"><h2 className="h5">Registrar vivienda</h2><div className="row g-3">
        <label className="col-md-4">Código<input required maxLength={50} className="form-control" value={vivienda.codigo} onChange={e => setVivienda({...vivienda,codigo:e.target.value})} /></label>
        <label className="col-md-4">Tipo<select className="form-select" value={vivienda.tipo} onChange={e => setVivienda({...vivienda,tipo:e.target.value})}><option value="CASA">Casa</option><option value="DEPARTAMENTO">Departamento</option></select></label>
        <label className="col-md-4">Ubicación<input required maxLength={200} className="form-control" value={vivienda.ubicacion} onChange={e => setVivienda({...vivienda,ubicacion:e.target.value})} /></label>
        <label className="col-md-4">Sector<select required className="form-select" value={vivienda.sector_id} onChange={e => setVivienda({...vivienda,sector_id:e.target.value})}><option value="">Seleccione o registre un sector</option>{sectores.map(s => <option key={s.id} value={s.id}>{nombreSector(s.id)}</option>)}</select></label>
        <label className="col-md-4">Área m²<input required type="number" min="0.01" step="0.01" className="form-control" value={vivienda.area_m2} onChange={e => setVivienda({...vivienda,area_m2:e.target.value})} /></label>
        <label className="col-md-4">Alícuota %<input required type="number" min="0" max="100" step="0.0001" className="form-control" value={vivienda.alicuota_pct} onChange={e => setVivienda({...vivienda,alicuota_pct:e.target.value})} /></label>
      </div><button className="btn btn-primary mt-3" disabled={busy}>Registrar vivienda</button></div></form></> }] : []),
      { id: 'people', label: 'Personas', allowedRoles: moduleAccess.units.tabs.people, content: <section className="card mb-4"><div className="card-body"><h2 className="h5">Personas</h2><div className="table-responsive"><table className="table"><thead><tr><th>Identificación</th><th>Nombre</th><th>Contacto</th><th>Cuenta</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>{personas.map(p => <tr key={p.id}><td>{p.identificacion}</td><td>{p.nombres}</td><td>{p.telefono}<br />{p.correo}</td><td>{p.usuario_id ? 'Vinculada' : 'Sin vincular'}</td><td>{p.activa ? 'Activa' : 'Inactiva'}</td><td>{p.activa && editaPersonas && <button type="button" className="btn btn-sm btn-outline-secondary me-2" onClick={() => void editarPersona(p)}>Editar</button>}{p.activa && admin && !p.usuario_id && <button type="button" className="btn btn-sm btn-outline-primary me-2" onClick={() => void vincular(p)}>Vincular cuenta</button>}{p.activa && admin && <button type="button" disabled={busy} className="btn btn-sm btn-outline-danger" onClick={() => void deshabilitarPersona(p)}>Deshabilitar</button>}</td></tr>)}</tbody></table></div>
      {editaPersonas && <form onSubmit={guardarPersona}><h3 className="h6">Registrar persona</h3><div className="row g-2">{(['identificacion','nombres','telefono','correo'] as const).map(k => <label key={k} className="col-md-3 text-capitalize">{k}<input required type={k === 'correo' ? 'email' : 'text'} className="form-control" value={persona[k]} onChange={e => setPersona({...persona,[k]:e.target.value})} /></label>)}</div><button className="btn btn-primary mt-3" disabled={busy}>Registrar persona</button></form>}
      <section className="mt-4"><h3 className="h6">Padrón de copropietarios y arrendatarios</h3><div className="row g-2 mb-3"><label className="col-md-8">Buscar por sector, ubicación, vivienda o persona<input className="form-control" value={filtroPadron} onChange={e => setFiltroPadron(e.target.value)} /></label><label className="col-md-4">Estado<select className="form-select" value={estadoPadron} onChange={e => setEstadoPadron(e.target.value)}><option value="VIGENTE">Vigentes</option><option value="HISTORICO">Históricos</option><option value="TODOS">Todos</option></select></label></div><div className="table-responsive"><table className="table table-sm"><thead><tr><th>Sector</th><th>Ubicación</th><th>Vivienda</th><th>Persona</th><th>Tipo</th><th>Desde</th><th>Hasta</th></tr></thead><tbody>{padronFiltrado.map((item, i) => <tr key={`${item.persona_id}-${item.vivienda_id}-${item.tipo}-${item.fecha_inicio}-${i}`}><td>{nombreSector(viviendas.find(v => v.id === item.vivienda_id)?.sector_id)}</td><td>{item.ubicacion}</td><td>{item.vivienda_codigo}</td><td>{item.nombres} — {item.identificacion}</td><td>{item.tipo}</td><td>{item.fecha_inicio}</td><td>{item.fecha_fin || 'Vigente'}</td></tr>)}{!padronFiltrado.length && <tr><td colSpan={7}>No hay registros para los filtros seleccionados.</td></tr>}</tbody></table></div></section></div></section> },
      ...(admin ? [{ id: 'ownership', label: 'Titularidades', allowedRoles: moduleAccess.units.tabs.ownership, content: <form className="card mb-4" onSubmit={guardarTitulares}><div className="card-body"><h2 className="h5">Titularidad de la vivienda</h2>
        <label className="form-label me-3">Operación<select className="form-select" value={modoTitularidad} onChange={e => setModoTitularidad(e.target.value as 'inicial' | 'transferencia')}><option value="inicial">Registrar titularidad inicial</option><option value="transferencia">Transferir titularidad</option></select></label>
        <label className="form-label">Vivienda<select required className="form-select" value={seleccion} onChange={e => setSeleccion(e.target.value)}><option value="">Seleccione</option>{viviendas.filter(v => v.activa).map(v => <option key={v.id} value={v.id}>{v.codigo}</option>)}</select></label>
        <label className="form-label ms-3">Fecha de inicio<input type="date" required className="form-control" value={fecha} onChange={e => setFecha(e.target.value)} /></label>
        {titulares.map((t,i) => <div className="row g-2 align-items-end mb-2" key={i}>
          <label className="col-md-4">Persona<select required className="form-select" value={t.persona_id} onChange={e => setTitulares(titulares.map((x,n) => n===i ? {...x,persona_id:e.target.value} : x))}><option value="">Seleccione</option>{personas.filter(p => p.activa).map(p => <option key={p.id} value={p.id}>{p.nombres} — {p.identificacion}</option>)}</select></label>
          <label className="col-md-3">Propiedad %<input required type="number" min="0.01" max="100" step="0.01" className="form-control" value={t.porcentaje} onChange={e => setTitulares(titulares.map((x,n) => n===i ? {...x,porcentaje:e.target.value} : x))} /></label>
          <label className="col-md-2"><input type="radio" name="mandatario" checked={t.mandatario} onChange={() => setTitulares(titulares.map((x,n) => ({...x,mandatario:n===i})))} /> Mandatario</label>
          {titulares.length > 1 && <div className="col-md-2"><button type="button" className="btn btn-outline-danger" onClick={() => setTitulares(titulares.filter((_,n) => n!==i))}>Quitar</button></div>}
        </div>)}
        <button type="button" className="btn btn-outline-primary me-2" onClick={() => setTitulares([...titulares,{persona_id:'',porcentaje:'',mandatario:false}])}>Agregar propietario</button><button className="btn btn-primary" disabled={busy}>{modoTitularidad === 'inicial' ? 'Registrar titularidad' : 'Transferir titularidad'}</button>
      </div></form> }] : [])]} />
    </>}
  </div>;
}
