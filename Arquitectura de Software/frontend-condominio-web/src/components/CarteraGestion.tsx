import { useEffect, useState, type FormEvent } from 'react';
import axios from 'axios';
import { apiClient } from '../api/client';

type Vivienda = { id: string; codigo: string; activa: boolean };
type Obligacion = { id: number; period: string; total_amount: number; pagado: number; saldo: number; status: string };
type Estado = { saldo: number; saldoCompleto: boolean; obligaciones: Obligacion[] };
type Comprobante = {
  id: number;
  payment_date: string;
  amount: number;
  status: string;
  reference_number: string;
  anulada: boolean;
};
type Acuerdo = {
  id: number;
  estado: string;
  firmado_por: string;
  cuotas: { id: number; monto: number; fecha_limite: string; estado: string }[];
};

export function CarteraGestion({ viviendas, onChange }: { viviendas: Vivienda[]; onChange: () => void }) {
  const [vivienda, setVivienda] = useState('');
  const [estado, setEstado] = useState<Estado | null>(null);
  const [historial, setHistorial] = useState<Comprobante[]>([]);
  const [acuerdos, setAcuerdos] = useState<Acuerdo[]>([]);
  const [planesDisponibles, setPlanesDisponibles] = useState(false);
  const [cuotas, setCuotas] = useState([{ monto: '', fechaLimite: '' }]);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pago, setPago] = useState({ monto: '', referencia: '', banco: '', formaPago: 'TRANSFERENCIA' });

  const cargar = async (id: string) => {
    const [cuenta, pagos, planes] = await Promise.all([
      apiClient.get<Estado>(`/sprint2/cartera/${id}/conocidas`),
      apiClient.get<Comprobante[]>(`/sprint2/cartera/${id}/historial`),
      apiClient.get<Acuerdo[]>(`/sprint2/cartera/${id}/acuerdos`).catch(() => null),
    ]);
    setEstado(cuenta.data);
    setHistorial(pagos.data);
    setAcuerdos(planes?.data ?? []);
    setPlanesDisponibles(!!planes);
  };

  useEffect(() => {
    let vigente = true;
    setEstado(null);
    setHistorial([]);
    setAcuerdos([]);
    setPlanesDisponibles(false);
    setCuotas([{ monto: '', fechaLimite: '' }]);
    setError('');
    setAviso(null);
    if (vivienda) {
      Promise.all([
        apiClient.get<Estado>(`/sprint2/cartera/${vivienda}/conocidas`),
        apiClient.get<Comprobante[]>(`/sprint2/cartera/${vivienda}/historial`),
        apiClient.get<Acuerdo[]>(`/sprint2/cartera/${vivienda}/acuerdos`).catch(() => null),
      ])
        .then(([cuenta, pagos, planes]) => {
          if (vigente) {
            setEstado(cuenta.data);
            setHistorial(pagos.data);
            setAcuerdos(planes?.data ?? []);
            setPlanesDisponibles(!!planes);
          }
        })
        .catch(() => {
          if (vigente) {
            setError('No se puede verificar la cuenta de esta vivienda. Revise los datos heredados o la conexión.');
          }
        });
    }
    return () => {
      vigente = false;
    };
  }, [vivienda]);

  const registrar = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setAviso(null);
    try {
      await apiClient.post('/sprint2/pagos/distribuir', { ...pago, viviendaId: vivienda });
      setAviso('Pago registrado y pendiente de validación.');
      setPago({ monto: '', referencia: '', banco: '', formaPago: 'TRANSFERENCIA' });
      await cargar(vivienda);
      onChange();
    } catch (e) {
      setError(
        axios.isAxiosError(e) && typeof e.response?.data?.message === 'string'
          ? e.response.data.message
          : 'No se pudo registrar el pago.',
      );
    } finally {
      setBusy(false);
    }
  };

  const anular = async (id: number) => {
    const motivo = window.prompt('Motivo de la anulación:');
    if (!motivo?.trim()) return;
    setBusy(true);
    setError('');
    setAviso(null);
    try {
      await apiClient.post(`/sprint2/pagos/${id}/anular`, { motivo });
      await cargar(vivienda);
      onChange();
      setAviso('Comprobante anulado; el historial se conserva.');
    } catch {
      setError('No se pudo anular el comprobante o actualizar la cuenta.');
    } finally {
      setBusy(false);
    }
  };

  const registrarAcuerdo = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setAviso(null);
    try {
      await apiClient.post('/sprint2/cartera/acuerdos', { viviendaId: vivienda, cuotas });
      await cargar(vivienda);
      setCuotas([{ monto: '', fechaLimite: '' }]);
      setAviso('Acuerdo y cronograma registrados.');
    } catch (e) {
      setError(
        axios.isAxiosError(e) && typeof e.response?.data?.message === 'string'
          ? e.response.data.message
          : 'No se pudo registrar el acuerdo. Verifique los montos, fechas y saldo.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="sub-panel form-grid" style={{ marginTop: '1.25rem' }}>
      <h3>Cuenta por vivienda</h3>
      <label className="crud-field" style={{ maxWidth: '22rem' }}>
        Vivienda
        <select value={vivienda} onChange={(e) => setVivienda(e.target.value)}>
          <option value="">Seleccione</option>
          {viviendas
            .filter((v) => v.activa)
            .map((v) => (
              <option key={v.id} value={v.id}>
                {v.codigo}
              </option>
            ))}
        </select>
      </label>

      {error && (
        <div className="alert-banner warning" role="alert">
          <i className="pi pi-exclamation-triangle" aria-hidden="true" />
          <span className="alert-body">{error}</span>
        </div>
      )}
      {aviso && (
        <div className="alert-banner success" role="status">
          <i className="pi pi-check-circle" aria-hidden="true" />
          <span className="alert-body">{aviso}</span>
        </div>
      )}

      {estado && (
        <>
          {!estado.saldoCompleto && (
            <div className="alert-banner warning">
              <i className="pi pi-info-circle" aria-hidden="true" />
              <span className="alert-body">
                Solo se muestran obligaciones verificadas. El saldo total no puede certificarse mientras existan registros sin identificar.
              </span>
            </div>
          )}

          <p style={{ margin: 0, color: 'var(--text)', fontWeight: 700 }}>
            {estado.saldoCompleto ? 'Saldo pendiente' : 'Saldo conocido'}: ${Number(estado.saldo).toFixed(2)}
          </p>

          <div className="crud-table-scroll">
            <table className="admin-records">
              <thead>
                <tr>
                  <th scope="col">Período</th>
                  <th scope="col">Generado</th>
                  <th scope="col">Pagado</th>
                  <th scope="col">Saldo</th>
                  <th scope="col">Estado</th>
                </tr>
              </thead>
              <tbody>
                {estado.obligaciones.map((o) => (
                  <tr key={o.id}>
                    <td>{o.period}</td>
                    <td>${Number(o.total_amount).toFixed(2)}</td>
                    <td>${Number(o.pagado).toFixed(2)}</td>
                    <td>
                      <strong>${Number(o.saldo).toFixed(2)}</strong>
                    </td>
                    <td>
                      <span className="status-badge">{o.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <form className="protected-card" onSubmit={(e) => void registrar(e)}>
            <h3>Registrar pago</h3>
            <div className="form-grid-4" style={{ alignItems: 'end' }}>
              <label className="crud-field">
                Monto
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={pago.monto}
                  onChange={(e) => setPago({ ...pago, monto: e.target.value })}
                />
              </label>
              <label className="crud-field">
                Referencia
                <input
                  required
                  value={pago.referencia}
                  onChange={(e) => setPago({ ...pago, referencia: e.target.value })}
                />
              </label>
              <label className="crud-field">
                Banco
                <input value={pago.banco} onChange={(e) => setPago({ ...pago, banco: e.target.value })} />
              </label>
              <label className="crud-field">
                Forma de pago
                <select value={pago.formaPago} onChange={(e) => setPago({ ...pago, formaPago: e.target.value })}>
                  <option value="TRANSFERENCIA">Transferencia</option>
                  <option value="DEPOSITO">Depósito</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="EFECTIVO">Efectivo</option>
                </select>
              </label>
            </div>
            <div style={{ marginTop: '.85rem' }}>
              <button type="submit" className="button primary session-button" disabled={busy}>
                <i className="pi pi-save" aria-hidden="true" />
                Registrar
              </button>
            </div>
          </form>

          <div>
            <h3>Acuerdos de pago</h3>
            {!planesDisponibles && <p style={{ color: 'var(--warning)' }}>No se pudieron consultar los acuerdos.</p>}
            {acuerdos.map((a) => (
              <div key={a.id} className="protected-card" style={{ marginBottom: '.65rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem', flexWrap: 'wrap', marginBottom: '.45rem' }}>
                  <strong>Acuerdo #{a.id}</strong>
                  <span className="status-badge primary">{a.estado}</span>
                  <small style={{ color: 'var(--muted)' }}>Registrado por {a.firmado_por}</small>
                </div>
                <ul className="protected-modules">
                  {a.cuotas.map((c) => (
                    <li key={c.id}>
                      <span>
                        {c.fecha_limite} · <strong>${Number(c.monto).toFixed(2)}</strong>
                      </span>
                      <span className="status-badge">{c.estado}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}

            {planesDisponibles && estado.saldoCompleto && !acuerdos.some((a) => a.estado === 'VIGENTE') && (
              <form onSubmit={(e) => void registrarAcuerdo(e)} className="protected-card">
                <h3>Registrar acuerdo</h3>
                <div className="form-grid" style={{ marginBottom: '.85rem' }}>
                  {cuotas.map((c, i) => (
                    <div className="form-grid-3" style={{ alignItems: 'end' }} key={i}>
                      <label className="crud-field">
                        Monto de cuota {i + 1}
                        <input
                          required
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={c.monto}
                          onChange={(e) =>
                            setCuotas(cuotas.map((x, n) => (n === i ? { ...x, monto: e.target.value } : x)))
                          }
                        />
                      </label>
                      <label className="crud-field">
                        Fecha límite
                        <input
                          required
                          type="date"
                          value={c.fechaLimite}
                          onChange={(e) =>
                            setCuotas(cuotas.map((x, n) => (n === i ? { ...x, fechaLimite: e.target.value } : x)))
                          }
                        />
                      </label>
                      <div>
                        {cuotas.length > 1 && (
                          <button
                            type="button"
                            className="button compact danger"
                            onClick={() => setCuotas(cuotas.filter((_, n) => n !== i))}
                          >
                            Quitar
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="toolbar-actions">
                  <button
                    type="button"
                    className="button session-button"
                    onClick={() => setCuotas([...cuotas, { monto: '', fechaLimite: '' }])}
                  >
                    <i className="pi pi-plus" aria-hidden="true" />
                    Agregar cuota
                  </button>
                  <button type="submit" className="button primary session-button" disabled={busy}>
                    <i className="pi pi-save" aria-hidden="true" />
                    Guardar acuerdo
                  </button>
                </div>
              </form>
            )}
          </div>

          <div>
            <h3>Historial de comprobantes</h3>
            {historial.length ? (
              <div className="crud-table-scroll">
                <table className="admin-records">
                  <thead>
                    <tr>
                      <th scope="col">Fecha</th>
                      <th scope="col">Referencia</th>
                      <th scope="col">Monto</th>
                      <th scope="col">Estado</th>
                      <th scope="col" className="table-actions">
                        Acción
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {historial.map((p) => (
                      <tr key={p.id}>
                        <td>{p.payment_date}</td>
                        <td>
                          <code>{p.reference_number}</code>
                        </td>
                        <td>${Number(p.amount).toFixed(2)}</td>
                        <td>
                          <span className={`status-badge ${p.anulada ? 'danger' : 'primary'}`}>
                            {p.anulada ? 'ANULADO' : p.status}
                          </span>
                        </td>
                        <td className="table-actions">
                          {!p.anulada && (
                            <button
                              type="button"
                              className="button compact danger"
                              disabled={busy}
                              onClick={() => void anular(p.id)}
                            >
                              Anular
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p>No hay comprobantes para esta vivienda.</p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
