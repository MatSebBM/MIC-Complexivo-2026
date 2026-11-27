import { useEffect, useState, type FormEvent } from 'react';
import axios from 'axios';
import { apiClient } from '../api/client';

type Vivienda = { id: string; codigo: string; activa: boolean };
type Obligacion = { id: number; period: string; total_amount: number; pagado: number; saldo: number; status: string };
type Estado = { saldo: number; saldoCompleto: boolean; obligaciones: Obligacion[] };
type Comprobante = { id: number; payment_date: string; amount: number; status: string; reference_number: string; anulada: boolean };

export function CarteraGestion({ viviendas, onChange }: { viviendas: Vivienda[]; onChange: () => void }) {
  const [vivienda, setVivienda] = useState('');
  const [estado, setEstado] = useState<Estado | null>(null);
  const [historial, setHistorial] = useState<Comprobante[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pago, setPago] = useState({ monto: '', referencia: '', banco: '', formaPago: 'TRANSFERENCIA' });
  const cargar = async (id: string) => {
    const [cuenta, pagos] = await Promise.all([apiClient.get<Estado>(`/sprint2/cartera/${id}/conocidas`), apiClient.get<Comprobante[]>(`/sprint2/cartera/${id}/historial`)]);
    setEstado(cuenta.data); setHistorial(pagos.data);
  };
  useEffect(() => {
    let vigente = true; setEstado(null); setHistorial([]); setError(''); setAviso(null);
    if (vivienda) {
      Promise.all([apiClient.get<Estado>(`/sprint2/cartera/${vivienda}/conocidas`), apiClient.get<Comprobante[]>(`/sprint2/cartera/${vivienda}/historial`)])
        .then(([cuenta, pagos]) => { if (vigente) { setEstado(cuenta.data); setHistorial(pagos.data); } })
        .catch(() => { if (vigente) setError('No se puede verificar la cuenta de esta vivienda. Revise los datos heredados o la conexión.'); });
    }
    return () => { vigente = false; };
  }, [vivienda]);
  const registrar = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setAviso(null);
    try {
      await apiClient.post('/sprint2/pagos/distribuir', { ...pago, viviendaId: vivienda });
      setAviso('Pago registrado y pendiente de validación.'); setPago({ monto: '', referencia: '', banco: '', formaPago: 'TRANSFERENCIA' });
      await cargar(vivienda);
      onChange();
    } catch (e) { setError(axios.isAxiosError(e) && typeof e.response?.data?.message === 'string' ? e.response.data.message : 'No se pudo registrar el pago.'); }
    finally { setBusy(false); }
  };
  const anular = async (id: number) => {
    const motivo = window.prompt('Motivo de la anulación:'); if (!motivo?.trim()) return;
    setBusy(true); setError(''); setAviso(null);
    try { await apiClient.post(`/sprint2/pagos/${id}/anular`, { motivo }); await cargar(vivienda); onChange(); setAviso('Comprobante anulado; el historial se conserva.'); }
    catch { setError('No se pudo anular el comprobante o actualizar la cuenta.'); } finally { setBusy(false); }
  };
  return <section className="p-3 border-top"><h3 className="h5">Cuenta por vivienda</h3>
    <label className="form-label w-100">Vivienda<select className="form-select" value={vivienda} onChange={e => setVivienda(e.target.value)}><option value="">Seleccione</option>{viviendas.filter(v => v.activa).map(v => <option key={v.id} value={v.id}>{v.codigo}</option>)}</select></label>
    {error && <div className="alert alert-warning" role="alert">{error}</div>}{aviso && <div className="alert alert-success" role="status">{aviso}</div>}
    {estado && <>{!estado.saldoCompleto && <div className="alert alert-warning">Solo se muestran obligaciones verificadas. El saldo total no puede certificarse mientras existan registros sin identificar.</div>}<p className="fw-semibold">{estado.saldoCompleto ? 'Saldo pendiente' : 'Saldo conocido'}: ${Number(estado.saldo).toFixed(2)}</p><div className="table-responsive"><table className="table table-sm"><thead><tr><th>Período</th><th>Generado</th><th>Pagado</th><th>Saldo</th><th>Estado</th></tr></thead><tbody>{estado.obligaciones.map(o => <tr key={o.id}><td>{o.period}</td><td>${Number(o.total_amount).toFixed(2)}</td><td>${Number(o.pagado).toFixed(2)}</td><td>${Number(o.saldo).toFixed(2)}</td><td>{o.status}</td></tr>)}</tbody></table></div>
      <form className="row g-2 align-items-end" onSubmit={e => void registrar(e)}><h4 className="h6">Registrar pago</h4><label className="col-md-2">Monto<input required type="number" min="0.01" step="0.01" className="form-control" value={pago.monto} onChange={e => setPago({ ...pago, monto: e.target.value })} /></label><label className="col-md-3">Referencia<input required className="form-control" value={pago.referencia} onChange={e => setPago({ ...pago, referencia: e.target.value })} /></label><label className="col-md-2">Banco<input className="form-control" value={pago.banco} onChange={e => setPago({ ...pago, banco: e.target.value })} /></label><label className="col-md-3">Forma de pago<select className="form-select" value={pago.formaPago} onChange={e => setPago({ ...pago, formaPago: e.target.value })}><option value="TRANSFERENCIA">Transferencia</option><option value="DEPOSITO">Depósito</option><option value="CHEQUE">Cheque</option><option value="EFECTIVO">Efectivo</option></select></label><div className="col-md-2"><button className="btn btn-primary" disabled={busy}>Registrar</button></div></form>
      <h4 className="h6 mt-4">Historial de comprobantes</h4>{historial.length ? <div className="table-responsive"><table className="table table-sm"><thead><tr><th>Fecha</th><th>Referencia</th><th>Monto</th><th>Estado</th><th>Acción</th></tr></thead><tbody>{historial.map(p => <tr key={p.id}><td>{p.payment_date}</td><td>{p.reference_number}</td><td>${Number(p.amount).toFixed(2)}</td><td>{p.anulada ? 'ANULADO' : p.status}</td><td>{!p.anulada && <button type="button" className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => void anular(p.id)}>Anular</button>}</td></tr>)}</tbody></table></div> : <p className="text-secondary">No hay comprobantes para esta vivienda.</p>}</>}
  </section>;
}
