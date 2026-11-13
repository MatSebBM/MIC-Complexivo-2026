import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { SectionTabs } from '../components/SectionTabs';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { moduleAccess } from '../config/moduleAccess';

type Vivienda = { id: string; codigo: string; activa: boolean };
type Anexo = { id: number; codigo: string; tipo: 'PARQUEADERO' | 'BODEGA'; asignacion_id: string | null; vivienda_id: string | null; fecha_inicio: string | null };
type Visita = { id: string; vivienda_id: string; placa: string; inicio: string; fin: string; cancelada_en: string | null; motivo_cancelacion: string | null };
const hoy = () => new Date().toISOString().slice(0, 10);
const errorTexto = (error: unknown) => axios.isAxiosError(error) && typeof error.response?.data?.detail === 'string' ? error.response.data.detail : 'No se pudo completar la operación.';

export function PropertyExtrasView() {
  const { user } = useAuth();
  const admin = user?.roles.includes('ADMIN') ?? false;
  const [viviendas, setViviendas] = useState<Vivienda[]>([]);
  const [anexos, setAnexos] = useState<Anexo[]>([]);
  const [visitas, setVisitas] = useState<Visita[]>([]);
  const [anexo, setAnexo] = useState({ codigo: '', tipo: 'PARQUEADERO' as Anexo['tipo'] });
  const [asignacion, setAsignacion] = useState({ anexo_id: '', vivienda_id: '', fecha_inicio: hoy() });
  const [visita, setVisita] = useState({ vivienda_id: '', placa: '', inicio: `${hoy()}T08:00`, fin: `${hoy()}T09:00` });
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [busy, setBusy] = useState(false);

  const cargar = useCallback(async () => {
    setError('');
    try {
      const [v, a, vi] = await Promise.all([
        apiClient.get<Vivienda[]>('/catastro/viviendas'),
        apiClient.get<Anexo[]>('/catastro/anexos'),
        apiClient.get<Visita[]>('/catastro/visitas'),
      ]);
      setViviendas(v.data); setAnexos(a.data); setVisitas(vi.data);
    } catch (requestError) { setError(errorTexto(requestError)); }
  }, [user?.activeConjunto?.id]);
  useEffect(() => { void cargar(); }, [cargar]);

  const ejecutar = async (operation: () => Promise<unknown>, ok: string) => {
    setBusy(true); setError(''); setMensaje('');
    try { await operation(); await cargar(); setMensaje(ok); }
    catch (requestError) { setError(errorTexto(requestError)); }
    finally { setBusy(false); }
  };

  if (!admin) return <div className="alert alert-warning">Solo el Administrador puede administrar anexos y visitas.</div>;
  return <div className="container-fluid p-0">
    <h1 className="h3">Parqueaderos, bodegas y visitas</h1>
    <p className="text-secondary">Conjunto: {user?.activeConjunto?.nombre}. Las asignaciones y cancelaciones conservan su historial.</p>
    {error && <div className="alert alert-danger" role="alert">{error}</div>}
    {mensaje && <div className="alert alert-success" role="status">{mensaje}</div>}
    <SectionTabs sections={[{ id: 'extras', label: 'Anexos', allowedRoles: moduleAccess.propertyExtras.tabs.extras, content: <section className="card mb-4"><div className="card-body"><h2 className="h5">Anexos</h2>
      <div className="table-responsive"><table className="table table-sm"><thead><tr><th>Código</th><th>Tipo</th><th>Vivienda activa</th><th>Acción</th></tr></thead><tbody>{anexos.map(item => <tr key={item.id}><td>{item.codigo}</td><td>{item.tipo}</td><td>{item.vivienda_id ? viviendas.find(v => v.id === item.vivienda_id)?.codigo || item.vivienda_id : 'Sin asignar'}</td><td>{item.asignacion_id && <button className="btn btn-sm btn-outline-danger" type="button" disabled={busy} onClick={() => { const motivo = window.prompt('Motivo de finalización (mínimo 5 caracteres):'); if (motivo) void ejecutar(() => apiClient.post(`/catastro/asignaciones-anexo/${item.asignacion_id}/finalizar`, { fecha_fin: hoy(), motivo }), 'Asignación finalizada.'); }}>Finalizar</button>}</td></tr>)}</tbody></table></div>
      <form className="row g-2 mb-3" onSubmit={event => { event.preventDefault(); void ejecutar(async () => { await apiClient.post('/catastro/anexos', anexo); setAnexo({ codigo: '', tipo: 'PARQUEADERO' }); }, 'Anexo registrado.'); }}>
        <label className="col-md-4">Código<input required className="form-control" value={anexo.codigo} onChange={e => setAnexo({ ...anexo, codigo: e.target.value })} /></label>
        <label className="col-md-4">Tipo<select className="form-select" value={anexo.tipo} onChange={e => setAnexo({ ...anexo, tipo: e.target.value as Anexo['tipo'] })}><option value="PARQUEADERO">Parqueadero</option><option value="BODEGA">Bodega</option></select></label>
        <div className="col-md-4 d-flex align-items-end"><button className="btn btn-primary" disabled={busy}>Registrar anexo</button></div>
      </form>
      <form className="row g-2" onSubmit={event => { event.preventDefault(); void ejecutar(async () => { await apiClient.post('/catastro/asignaciones-anexo', { ...asignacion, anexo_id: Number(asignacion.anexo_id) }); setAsignacion({ ...asignacion, anexo_id: '', vivienda_id: '' }); }, 'Anexo asignado.'); }}>
        <label className="col-md-4">Anexo<select required className="form-select" value={asignacion.anexo_id} onChange={e => setAsignacion({ ...asignacion, anexo_id: e.target.value })}><option value="">Seleccione</option>{anexos.filter(item => !item.asignacion_id).map(item => <option key={item.id} value={item.id}>{item.codigo} ({item.tipo})</option>)}</select></label>
        <label className="col-md-4">Vivienda<select required className="form-select" value={asignacion.vivienda_id} onChange={e => setAsignacion({ ...asignacion, vivienda_id: e.target.value })}><option value="">Seleccione</option>{viviendas.filter(item => item.activa).map(item => <option key={item.id} value={item.id}>{item.codigo}</option>)}</select></label>
        <label className="col-md-2">Inicio<input required type="date" max={hoy()} className="form-control" value={asignacion.fecha_inicio} onChange={e => setAsignacion({ ...asignacion, fecha_inicio: e.target.value })} /></label>
        <div className="col-md-2 d-flex align-items-end"><button className="btn btn-outline-primary" disabled={busy}>Asignar</button></div>
      </form>
    </div></section> }, { id: 'visits', label: 'Visitas', allowedRoles: moduleAccess.propertyExtras.tabs.visits, content: <section className="card"><div className="card-body"><h2 className="h5">Autorizaciones de visita</h2>
      <div className="table-responsive"><table className="table table-sm"><thead><tr><th>Vivienda</th><th>Placa</th><th>Desde</th><th>Hasta</th><th>Estado</th><th>Acción</th></tr></thead><tbody>{visitas.map(item => <tr key={item.id}><td>{viviendas.find(v => v.id === item.vivienda_id)?.codigo || item.vivienda_id}</td><td>{item.placa}</td><td>{item.inicio}</td><td>{item.fin}</td><td>{item.cancelada_en ? `Cancelada: ${item.motivo_cancelacion}` : 'Vigente'}</td><td>{!item.cancelada_en && <button className="btn btn-sm btn-outline-danger" type="button" disabled={busy} onClick={() => { const motivo = window.prompt('Motivo de cancelación (mínimo 5 caracteres):'); if (motivo) void ejecutar(() => apiClient.post(`/catastro/visitas/${item.id}/cancelar`, { motivo }), 'Visita cancelada.'); }}>Cancelar</button>}</td></tr>)}</tbody></table></div>
      <form className="row g-2" onSubmit={event => { event.preventDefault(); void ejecutar(async () => { await apiClient.post('/catastro/visitas', { ...visita, inicio: new Date(visita.inicio).toISOString(), fin: new Date(visita.fin).toISOString() }); setVisita({ ...visita, vivienda_id: '', placa: '' }); }, 'Visita autorizada.'); }}>
        <label className="col-md-4">Vivienda<select required className="form-select" value={visita.vivienda_id} onChange={e => setVisita({ ...visita, vivienda_id: e.target.value })}><option value="">Seleccione</option>{viviendas.filter(item => item.activa).map(item => <option key={item.id} value={item.id}>{item.codigo}</option>)}</select></label>
        <label className="col-md-2">Placa<input required pattern="[A-Za-z0-9-]+" className="form-control" value={visita.placa} onChange={e => setVisita({ ...visita, placa: e.target.value })} /></label>
        <label className="col-md-2">Inicio<input required type="datetime-local" className="form-control" value={visita.inicio} onChange={e => setVisita({ ...visita, inicio: e.target.value })} /></label>
        <label className="col-md-2">Fin<input required type="datetime-local" className="form-control" value={visita.fin} onChange={e => setVisita({ ...visita, fin: e.target.value })} /></label>
        <div className="col-md-2 d-flex align-items-end"><button className="btn btn-primary" disabled={busy}>Autorizar</button></div>
      </form>
    </div></section> }]} />
  </div>;
}
