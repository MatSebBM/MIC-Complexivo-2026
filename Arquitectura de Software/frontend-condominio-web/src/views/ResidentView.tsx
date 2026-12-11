import React, { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { SectionTabs } from '../components/SectionTabs';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { moduleAccess } from '../config/moduleAccess';

type Vivienda = {
  id: string;
  codigo: string;
  ubicacion: string;
  tipo: string;
  area_m2: string;
  alicuota_pct: string;
  activa: boolean;
};
type Ocupacion = {
  id: string;
  vivienda_codigo: string;
  tipo: string;
  fecha_inicio: string;
  fecha_fin: string | null;
};
type Vehiculo = {
  id: string;
  placa: string;
  marca: string;
  color: string;
  tipo: string;
  fecha_fin: string | null;
  vivienda_codigo: string;
};
type EstadoCuenta = {
  viviendaId: string;
  saldo: number;
  saldoCompleto: boolean;
  obligaciones: Array<{
    id: number;
    period: string;
    type?: string;
    due_date: string;
    total_amount: number;
    pagado: number;
    saldo: number;
    status: string;
  }>;
};
type Comprobante = {
  id: number;
  payment_date: string;
  amount: number;
  reference_number: string;
  payment_method?: string;
  official_receipt_number?: string | null;
  status: string;
  anulada: boolean;
  period?: string;
};
type Anticipo = {
  id: number;
  monto: number;
  fecha_pago: string;
  referencia: string;
  banco: string;
  estado: string;
  recibo?: string | null;
  disponible: number;
};

export const ResidentView: React.FC = () => {
  const { user } = useAuth();
  const hoy = new Date().toISOString().slice(0, 10);
  const [viviendas, setViviendas] = useState<Vivienda[]>([]);
  const [ocupaciones, setOcupaciones] = useState<Ocupacion[]>([]);
  const [vehiculos, setVehiculos] = useState<Vehiculo[]>([]);
  const [cuentas, setCuentas] = useState<Record<string, EstadoCuenta>>({});
  const [historiales, setHistoriales] = useState<Record<string, Comprobante[]>>({});
  const [anticipos, setAnticipos] = useState<Record<string, Anticipo[]>>({});
  const [certificados, setCertificados] = useState<Record<string, string>>({});
  const [anticipoForm, setAnticipoForm] = useState({
    viviendaId: '',
    monto: '',
    fechaPago: hoy,
    referencia: '',
    banco: '',
    formaPago: 'TRANSFERENCIA',
  });
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const cargarFinanzasViviendas = async (homes: Vivienda[]) => {
    const entries = await Promise.all(
      homes.map(async (home) => {
        const [est, hist, ant] = await Promise.all([
          apiClient.get<EstadoCuenta>(`/sprint2/cartera/${home.id}/conocidas`).catch(() => null),
          apiClient.get<Comprobante[]>(`/sprint2/cartera/${home.id}/historial`).catch(() => null),
          apiClient.get<Anticipo[]>(`/sprint2/cartera/${home.id}/anticipos`).catch(() => null),
        ]);
        return {
          id: home.id,
          est: est?.data ?? null,
          hist: hist?.data ?? [],
          ant: ant?.data ?? [],
        };
      }),
    );
    const nextCuentas: Record<string, EstadoCuenta> = {};
    const nextHist: Record<string, Comprobante[]> = {};
    const nextAnt: Record<string, Anticipo[]> = {};
    for (const item of entries) {
      if (item.est) nextCuentas[item.id] = item.est;
      nextHist[item.id] = item.hist;
      nextAnt[item.id] = item.ant;
    }
    setCuentas(nextCuentas);
    setHistoriales(nextHist);
    setAnticipos(nextAnt);
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setNotice('');
    setViviendas([]);
    setOcupaciones([]);
    setVehiculos([]);
    setCuentas({});
    setHistoriales({});
    setAnticipos({});
    setCertificados({});
    Promise.all([
      apiClient.get<Vivienda[]>('/catastro/viviendas?solo_mios=true'),
      apiClient.get<Ocupacion[]>('/catastro/ocupaciones?solo_mios=true'),
      apiClient.get<Vehiculo[]>('/catastro/vehiculos?solo_mios=true'),
    ])
      .then(async ([v, o, c]) => {
        if (!active) return;
        setViviendas(v.data);
        setOcupaciones(o.data);
        setVehiculos(c.data);
        if (v.data.length > 0) {
          setAnticipoForm((prev) => ({ ...prev, viviendaId: v.data[0].id }));
          await cargarFinanzasViviendas(v.data);
        }
      })
      .catch(() => {
        if (active) setError('No fue posible consultar sus datos.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.activeConjunto?.id]);

  const saldoTotal = Object.values(cuentas).reduce((acc, c) => acc + Number(c.saldo || 0), 0);

  const consultarCertificado = async (viviendaId: string) => {
    setBusy(true);
    setError('');
    try {
      const { data } = await apiClient.get<{
        habilitado: boolean;
        certificado: string | null;
        saldoPendiente: number;
      }>(`/sprint2/cartera/${viviendaId}/certificado`);
      setCertificados((prev) => ({
        ...prev,
        [viviendaId]: data.habilitado
          ? `${data.certificado || 'CERTIFICADO DE NO ADEUDAR'} — Al día ($0.00)`
          : `No habilitado: saldo pendiente $${Number(data.saldoPendiente).toFixed(2)}`,
      }));
    } catch {
      setError('No se pudo consultar el certificado de estar al día.');
    } finally {
      setBusy(false);
    }
  };

  const registrarAnticipo = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiClient.post('/sprint2/anticipos', anticipoForm);
      setNotice('Pago anticipado registrado y enviado para aprobación de tesorería.');
      setAnticipoForm((prev) => ({ ...prev, monto: '', referencia: '', banco: '' }));
      await cargarFinanzasViviendas(viviendas);
    } catch (err) {
      setError(
        axios.isAxiosError(err) && typeof err.response?.data?.message === 'string'
          ? err.response.data.message
          : 'No se pudo registrar el pago anticipado.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page-stack">
      <header className="protected-card page-header">
        <div className="page-header-title">
          <span className="page-header-icon" aria-hidden="true">
            <i className="pi pi-home" />
          </span>
          <div>
            <h1>Mi residencia</h1>
            <p>
              Conjunto: <strong>{user?.activeConjunto?.nombre}</strong>
            </p>
          </div>
        </div>
        <div className="toolbar-actions">
          <Link to="/areas-comunes" className="button primary compact">
            <i className="pi pi-calendar" aria-hidden="true" />
            Reservar espacio
          </Link>
          <Link to="/multas" className="button compact">
            <i className="pi pi-exclamation-circle" aria-hidden="true" />
            Mis multas
          </Link>
          <Link to="/sugerencias" className="button compact">
            <i className="pi pi-comments" aria-hidden="true" />
            Sugerencias y quejas
          </Link>
        </div>
      </header>

      <dl className="dashboard-stats">
        <div className="protected-card dashboard-stat">
          <span className="dashboard-stat-icon" aria-hidden="true">
            <i className="pi pi-home" />
          </span>
          <dt>Mis viviendas</dt>
          <dd>{viviendas.length}</dd>
        </div>
        <div className="protected-card dashboard-stat">
          <span className={`dashboard-stat-icon ${saldoTotal > 0 ? 'warning' : 'success'}`} aria-hidden="true">
            <i className="pi pi-wallet" />
          </span>
          <dt>Saldo financiero</dt>
          <dd>${saldoTotal.toFixed(2)}</dd>
        </div>
        <div className="protected-card dashboard-stat">
          <span className="dashboard-stat-icon success" aria-hidden="true">
            <i className="pi pi-id-card" />
          </span>
          <dt>Mis ocupaciones</dt>
          <dd>{ocupaciones.length}</dd>
        </div>
        <div className="protected-card dashboard-stat">
          <span className="dashboard-stat-icon" aria-hidden="true">
            <i className="pi pi-car" />
          </span>
          <dt>Mis vehículos</dt>
          <dd>{vehiculos.length}</dd>
        </div>
      </dl>

      {error && (
        <div role="alert" className="alert-banner danger">
          <i className="pi pi-exclamation-triangle" aria-hidden="true" />
          <span className="alert-body">{error}</span>
        </div>
      )}
      {notice && (
        <div role="status" className="alert-banner success">
          <i className="pi pi-check-circle" aria-hidden="true" />
          <span className="alert-body">{notice}</span>
        </div>
      )}

      {loading ? (
        <section className="protected-card loading-state">
          <div className="isoj-spinner" role="status" />
          <span>Cargando…</span>
        </section>
      ) : (
        <section className="protected-card">
          <SectionTabs
            sections={[
              {
                id: 'homes',
                label: 'Viviendas',
                icon: 'pi-home',
                allowedRoles: moduleAccess.resident.tabs.homes,
                content: (
                  <section>
                    <h2>Mis viviendas</h2>
                    {viviendas.length ? (
                      <ul className="protected-modules">
                        {viviendas.map((v) => (
                          <li key={v.id}>
                            <span>
                              <strong>{v.codigo}</strong> · {v.ubicacion} · {v.area_m2} m²
                            </span>
                            <span className="toolbar-actions">
                              <span className="status-badge primary">{v.tipo}</span>
                              <span className={`status-badge ${v.activa ? 'success' : 'danger'}`}>
                                {v.activa ? 'Activa' : 'Inactiva'}
                              </span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p>No hay viviendas vinculadas a su cuenta en este conjunto.</p>
                    )}
                  </section>
                ),
              },
              {
                id: 'statement',
                label: 'Estado de cuenta',
                icon: 'pi-wallet',
                allowedRoles: moduleAccess.resident.tabs.statement,
                content: (
                  <section className="form-grid">
                    <h2>Estado de cuenta, recibos y pagos anticipados</h2>
                    {viviendas.map((v) => {
                      const cuenta = cuentas[v.id];
                      const hist = historiales[v.id] || [];
                      const ants = anticipos[v.id] || [];
                      return (
                        <div key={v.id} className="sub-panel form-grid">
                          <div className="card-header-bar">
                            <div>
                              <strong>
                                {v.codigo} · {v.ubicacion}
                              </strong>
                            </div>
                            <div className="toolbar-actions">
                              <span className={`status-badge ${(cuenta?.saldo ?? 0) > 0 ? 'warning' : 'success'}`}>
                                Saldo: ${Number(cuenta?.saldo ?? 0).toFixed(2)}
                              </span>
                              <button
                                type="button"
                                className="button compact success"
                                disabled={busy}
                                onClick={() => void consultarCertificado(v.id)}
                              >
                                <i className="pi pi-verified" aria-hidden="true" />
                                Certificado al día
                              </button>
                            </div>
                          </div>

                          {certificados[v.id] && (
                            <div className="alert-banner info" role="status">
                              <i className="pi pi-info-circle" aria-hidden="true" />
                              <span className="alert-body">{certificados[v.id]}</span>
                            </div>
                          )}

                          {cuenta && cuenta.obligaciones.length > 0 ? (
                            <div className="crud-table-scroll">
                              <table className="admin-records">
                                <thead>
                                  <tr>
                                    <th scope="col">Período</th>
                                    <th scope="col">Tipo</th>
                                    <th scope="col">Vencimiento</th>
                                    <th scope="col">Total</th>
                                    <th scope="col">Pagado</th>
                                    <th scope="col">Saldo</th>
                                    <th scope="col">Estado</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {cuenta.obligaciones.map((o) => (
                                    <tr key={o.id}>
                                      <td>{o.period}</td>
                                      <td>{o.type || 'ORDINARIA'}</td>
                                      <td>{o.due_date}</td>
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
                          ) : (
                            <p>Sin obligaciones pendientes registradas.</p>
                          )}

                          {hist.length > 0 && (
                            <div>
                              <h3>Historial de pagos y recibos</h3>
                              <ul className="protected-modules">
                                {hist.map((p) => (
                                  <li key={p.id}>
                                    <span>
                                      {p.payment_date} · <code>{p.official_receipt_number || p.reference_number}</code> ·{' '}
                                      <strong>${Number(p.amount).toFixed(2)}</strong>
                                    </span>
                                    <span className={`status-badge ${p.anulada ? 'danger' : 'success'}`}>
                                      {p.anulada ? 'ANULADO' : p.status}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {ants.length > 0 && (
                            <div>
                              <h3>Mis pagos anticipados</h3>
                              <ul className="protected-modules">
                                {ants.map((a) => (
                                  <li key={a.id}>
                                    <span>
                                      {a.fecha_pago} · <code>{a.referencia}</code> · Monto ${Number(a.monto).toFixed(2)} · Disponible{' '}
                                      <strong>${Number(a.disponible).toFixed(2)}</strong>
                                    </span>
                                    <span className="status-badge primary">{a.estado}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {viviendas.length > 0 && (
                      <form className="sub-panel form-grid" onSubmit={(e) => void registrarAnticipo(e)}>
                        <h3>Registrar pago anticipado</h3>
                        <div className="form-grid-3">
                          <label className="crud-field">
                            Vivienda
                            <select
                              required
                              value={anticipoForm.viviendaId}
                              onChange={(e) => setAnticipoForm({ ...anticipoForm, viviendaId: e.target.value })}
                            >
                              {viviendas.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.codigo}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="crud-field">
                            Monto (USD)
                            <input
                              required
                              type="number"
                              min="0.01"
                              step="0.01"
                              value={anticipoForm.monto}
                              onChange={(e) => setAnticipoForm({ ...anticipoForm, monto: e.target.value })}
                            />
                          </label>
                          <label className="crud-field">
                            Fecha de pago
                            <input
                              required
                              type="date"
                              max={hoy}
                              value={anticipoForm.fechaPago}
                              onChange={(e) => setAnticipoForm({ ...anticipoForm, fechaPago: e.target.value })}
                            />
                          </label>
                          <label className="crud-field">
                            Referencia
                            <input
                              required
                              value={anticipoForm.referencia}
                              onChange={(e) => setAnticipoForm({ ...anticipoForm, referencia: e.target.value })}
                            />
                          </label>
                          <label className="crud-field">
                            Banco
                            <input
                              required
                              value={anticipoForm.banco}
                              onChange={(e) => setAnticipoForm({ ...anticipoForm, banco: e.target.value })}
                            />
                          </label>
                          <label className="crud-field">
                            Forma de pago
                            <select
                              value={anticipoForm.formaPago}
                              onChange={(e) => setAnticipoForm({ ...anticipoForm, formaPago: e.target.value })}
                            >
                              <option value="TRANSFERENCIA">Transferencia</option>
                              <option value="DEPOSITO">Depósito</option>
                              <option value="CHEQUE">Cheque</option>
                              <option value="EFECTIVO">Efectivo</option>
                            </select>
                          </label>
                        </div>
                        <div>
                          <button type="submit" className="button primary session-button" disabled={busy}>
                            <i className="pi pi-forward" aria-hidden="true" />
                            Enviar pago anticipado
                          </button>
                        </div>
                      </form>
                    )}
                  </section>
                ),
              },
              {
                id: 'occupancies',
                label: 'Ocupaciones',
                icon: 'pi-id-card',
                allowedRoles: moduleAccess.resident.tabs.occupancies,
                content: (
                  <section>
                    <h2>Mis ocupaciones</h2>
                    {ocupaciones.length ? (
                      <ul className="protected-modules">
                        {ocupaciones.map((o) => (
                          <li key={o.id}>
                            <span>
                              <strong>{o.vivienda_codigo}</strong> · {o.fecha_inicio} — {o.fecha_fin || 'vigente'}
                            </span>
                            <span className="status-badge primary">{o.tipo}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p>No hay ocupaciones registradas.</p>
                    )}
                  </section>
                ),
              },
              {
                id: 'vehicles',
                label: 'Vehículos',
                icon: 'pi-car',
                allowedRoles: moduleAccess.resident.tabs.vehicles,
                content: (
                  <section>
                    <h2>Mis vehículos</h2>
                    {vehiculos.length ? (
                      <ul className="protected-modules">
                        {vehiculos.map((v) => (
                          <li key={v.id}>
                            <span>
                              <code>{v.placa}</code> · <strong>{v.marca}</strong> ({v.color}) · {v.vivienda_codigo}{' '}
                              {v.fecha_fin ? `· hasta ${v.fecha_fin}` : ''}
                            </span>
                            <span className={`status-badge ${v.fecha_fin ? '' : 'success'}`}>
                              {v.fecha_fin ? 'Finalizado' : 'Vigente'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p>No hay vehículos registrados.</p>
                    )}
                  </section>
                ),
              },
            ]}
          />
        </section>
      )}
    </div>
  );
};
