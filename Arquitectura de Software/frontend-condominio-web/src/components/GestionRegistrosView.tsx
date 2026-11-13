import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { SectionTabs } from './SectionTabs';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { moduleAccess } from '../config/moduleAccess';

type Vivienda = { id: string; codigo: string; activa: boolean };
type Persona = { id: string; nombres: string; identificacion: string; activa: boolean };
type Registro = { id: string; vivienda_id: string; vivienda_codigo: string; persona_id: string; nombres: string; tipo: string; fecha_inicio: string; fecha_fin: string | null; motivo_fin: string | null; placa?: string; marca?: string; color?: string };
type Props = { modo: 'ocupaciones' | 'vehiculos' };
const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const initial = () => ({ vivienda_id:'', persona_id:'', tipo:'ARRENDATARIO', contrato:'', responsable_expensas:'ARRENDATARIO', fecha_inicio:hoy(), placa:'', marca:'', color:'' });
const errorTexto = (e: unknown) => axios.isAxiosError(e) && typeof e.response?.data?.detail === 'string' ? e.response.data.detail : 'No se pudo completar la operación. Revise los datos.';

export function GestionRegistrosView({ modo }: Props) {
  const { user } = useAuth();
  const puedeEditar = user?.roles.some(role => role === 'ADMIN' || role === 'SECRETARIO') ?? false;
  const [rows, setRows] = useState<Registro[]>([]);
  const [viviendas, setViviendas] = useState<Vivienda[]>([]);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [form, setForm] = useState(initial);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [finalizando, setFinalizando] = useState<Registro | null>(null);
  const [fechaFin, setFechaFin] = useState(hoy);
  const [motivo, setMotivo] = useState('');
  const cargar = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [r, v, p] = await Promise.all([apiClient.get<Registro[]>(`/catastro/${modo}`), apiClient.get<Vivienda[]>('/catastro/viviendas'), apiClient.get<Persona[]>('/catastro/personas')]);
      setRows(r.data); setViviendas(v.data); setPersonas(p.data);
    } catch (e) { setError(errorTexto(e)); }
    finally { setLoading(false); }
  }, [modo, user?.activeConjunto?.id]);
  useEffect(() => { setForm(initial()); setFinalizando(null); setMensaje(''); void cargar(); }, [cargar]);
  const guardar = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setMensaje('');
    const base = { vivienda_id:form.vivienda_id, persona_id:form.persona_id, tipo:form.tipo, fecha_inicio:form.fecha_inicio };
    const payload = modo === 'ocupaciones' ? { ...base, contrato:form.tipo === 'ARRENDATARIO' ? form.contrato : null, responsable_expensas:form.tipo === 'ARRENDATARIO' ? form.responsable_expensas : null } : { ...base, placa:form.placa, marca:form.marca, color:form.color };
    try { await apiClient.post(`/catastro/${modo}`, payload); setForm(initial()); await cargar(); setMensaje('Registro guardado.'); }
    catch (e) { setError(errorTexto(e)); }
    finally { setBusy(false); }
  };
  const cerrar = async (event: React.FormEvent) => {
    event.preventDefault(); if (!finalizando) return;
    setBusy(true); setError(''); setMensaje('');
    try { await apiClient.post(`/catastro/${modo}/${finalizando.id}/finalizar`, { fecha_fin:fechaFin, motivo }); setFinalizando(null); setMotivo(''); await cargar(); setMensaje('Registro finalizado y conservado en el historial.'); }
    catch (e) { setError(errorTexto(e)); }
    finally { setBusy(false); }
  };
  const cambiar = (key: keyof typeof form, value: string) => setForm(prev => ({ ...prev, [key]:value }));
  return <div><h1 className="h3">{modo === 'ocupaciones' ? 'Ocupaciones' : 'Vehículos'}</h1><p className="text-secondary">Conjunto: {user?.activeConjunto?.nombre}</p>
    {error && <div className="alert alert-danger" role="alert">{error}</div>}{mensaje && <div className="alert alert-success" role="status">{mensaje}</div>}
    <SectionTabs sections={[{ id: 'records', label: 'Registros', allowedRoles: modo === 'ocupaciones' ? moduleAccess.occupancies.tabs.records : moduleAccess.vehicles.tabs.records, content: <>{loading ? <p>Cargando…</p> : <div className="table-responsive"><table className="table table-striped"><thead><tr><th>Vivienda</th><th>Persona</th><th>{modo === 'ocupaciones' ? 'Tipo' : 'Placa'}</th><th>Inicio</th><th>Fin</th><th>Motivo</th><th></th></tr></thead><tbody>
      {rows.map(r => <tr key={r.id}><td>{r.vivienda_codigo}</td><td>{r.nombres}</td><td>{modo === 'ocupaciones' ? r.tipo : r.placa}</td><td>{r.fecha_inicio}</td><td>{r.fecha_fin || 'Vigente'}</td><td>{r.motivo_fin || '—'}</td><td>{puedeEditar && !r.fecha_fin && <button className="btn btn-sm btn-outline-danger" type="button" onClick={() => { setFinalizando(r); setFechaFin(hoy()); setMotivo(''); }}>Finalizar</button>}</td></tr>)}
      {!rows.length && <tr><td colSpan={7}>No hay registros.</td></tr>}
    </tbody></table></div>}
    {finalizando && <form className="card border-danger mt-3" onSubmit={cerrar}><div className="card-body"><h2 className="h5">Finalizar: {finalizando.nombres}</h2><label className="form-label me-3">Fecha<input required type="date" max={hoy()} className="form-control" value={fechaFin} onChange={e => setFechaFin(e.target.value)} /></label><label className="form-label">Motivo<input required minLength={5} className="form-control" value={motivo} onChange={e => setMotivo(e.target.value)} /></label><div><button type="button" className="btn btn-outline-secondary me-2" onClick={() => setFinalizando(null)}>Cancelar</button><button className="btn btn-danger" disabled={busy}>Confirmar baja</button></div></div></form>}</> }, ...(puedeEditar ? [{ id: 'register', label: 'Registrar', allowedRoles: modo === 'ocupaciones' ? moduleAccess.occupancies.tabs.register : moduleAccess.vehicles.tabs.register, content: <form className="card mt-4" onSubmit={guardar}><div className="card-body"><h2 className="h5">Registrar {modo === 'ocupaciones' ? 'ocupación' : 'vehículo'}</h2><div className="row g-3">
      <label className="col-md-4">Vivienda<select required className="form-select" value={form.vivienda_id} onChange={e => cambiar('vivienda_id', e.target.value)}><option value="">Seleccione</option>{viviendas.filter(v => v.activa).map(v => <option value={v.id} key={v.id}>{v.codigo}</option>)}</select></label>
      <label className="col-md-4">Persona<select required className="form-select" value={form.persona_id} onChange={e => cambiar('persona_id', e.target.value)}><option value="">Seleccione</option>{personas.filter(p => p.activa).map(p => <option value={p.id} key={p.id}>{p.nombres} — {p.identificacion}</option>)}</select></label>
      <label className="col-md-4">Fecha de inicio<input required type="date" max={hoy()} className="form-control" value={form.fecha_inicio} onChange={e => cambiar('fecha_inicio', e.target.value)} /></label>
      {modo === 'ocupaciones' ? <>
        <label className="col-md-4">Tipo<select className="form-select" value={form.tipo} onChange={e => cambiar('tipo', e.target.value)}><option value="ARRENDATARIO">Arrendatario</option><option value="PROPIETARIO">Propietario</option></select></label>
        {form.tipo === 'ARRENDATARIO' && <><label className="col-md-4">Responsable de expensas<select className="form-select" value={form.responsable_expensas} onChange={e => cambiar('responsable_expensas', e.target.value)}><option value="ARRENDATARIO">Arrendatario</option><option value="PROPIETARIO">Propietario</option></select></label><label className="col-md-12">Contrato<textarea required className="form-control" value={form.contrato} onChange={e => cambiar('contrato', e.target.value)} /></label></>}
      </> : <>{(['placa','marca','color','tipo'] as const).map(k => <label key={k} className="col-md-3 text-capitalize">{k}<input required className="form-control" value={k === 'tipo' && form.tipo === 'ARRENDATARIO' ? '' : form[k]} onChange={e => cambiar(k, e.target.value)} /></label>)}</>}
    </div><button className="btn btn-primary mt-3" disabled={busy}>Guardar</button></div></form> }] : [])]} />
  </div>;
}
