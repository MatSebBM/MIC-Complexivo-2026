import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { SectionTabs } from '../components/SectionTabs';

type CatalogoMulta = {
  id: number;
  codigo: string;
  nombre: string;
  articulo_reglamento: string | null;
  tipo_calculo: 'VALOR_FIJO' | 'PORCENTAJE_ALICUOTA' | 'NUMERO_EXPENSAS';
  valor: number;
  requiere_amonestacion: boolean;
  activo: boolean;
};

type Amonestacion = {
  id: number;
  vivienda_id: string;
  vivienda_codigo: string;
  persona_nombre: string | null;
  infraccion_codigo: string;
  infraccion_nombre: string;
  fecha: string;
  descripcion: string;
  evidencia: string;
  registrado_por: string;
};

type Justificacion = {
  id: number;
  motivoTipo: string;
  detalle: string;
  evidencia: string | null;
  estado: 'PENDIENTE' | 'APROBADA' | 'RECHAZADA';
  presentadoPor: string;
  resueltoPor: string | null;
  resolucionNotas: string | null;
};

type Multa = {
  id: number;
  vivienda_id: string;
  vivienda_codigo: string;
  persona_nombre: string | null;
  infraccion_codigo: string;
  infraccion_nombre: string;
  articulo_reglamento: string | null;
  amonestacion_id: number | null;
  amonestacion_fecha: string | null;
  fecha: string;
  monto: number;
  descripcion: string;
  evidencia: string;
  estado: 'VIGENTE' | 'PAGADA' | 'ANULADA';
  motivo_anulacion: string | null;
  justificaciones: Justificacion[] | string;
};

type ViviendaOpt = { id: string; codigo: string; ubicacion: string };

const errMsg = (e: unknown) =>
  axios.isAxiosError(e) && typeof (e.response?.data?.message || e.response?.data?.detail) === 'string'
    ? String(e.response?.data?.message || e.response?.data?.detail)
    : 'No se pudo completar la operación.';

const hoy = () => new Date().toISOString().slice(0, 10);

const parseJustificaciones = (raw: Justificacion[] | string): Justificacion[] => {
  if (Array.isArray(raw)) return raw;
  try {
    return JSON.parse(raw || '[]');
  } catch {
    return [];
  }
};

export const MultasView: React.FC = () => {
  const { user } = useAuth();
  const esAdmin = user?.roles.some((r) => ['ADMIN', 'PRESIDENTE'].includes(r)) ?? false;
  const esStaff = user?.roles.some((r) => ['ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO'].includes(r)) ?? false;

  const [catalogo, setCatalogo] = useState<CatalogoMulta[]>([]);
  const [amonestaciones, setAmonestaciones] = useState<Amonestacion[]>([]);
  const [multas, setMultas] = useState<Multa[]>([]);
  const [viviendas, setViviendas] = useState<ViviendaOpt[]>([]);
  const [filtroEstado, setFiltroEstado] = useState('');
  const [filtroVivienda, setFiltroVivienda] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tipo: 'success' | 'danger'; texto: string } | null>(null);
  const [modal, setModal] = useState<'catalogo' | 'amonestacion' | 'multa' | null>(null);
  const [justTarget, setJustTarget] = useState<Multa | null>(null);

  const [catForm, setCatForm] = useState({
    codigo: '',
    nombre: '',
    articuloReglamento: '',
    tipoCalculo: 'VALOR_FIJO',
    valor: '50',
    requiereAmonestacion: false,
  });

  const [amForm, setAmForm] = useState({
    viviendaId: '',
    personaNombre: '',
    catalogoMultaId: '',
    fecha: hoy(),
    descripcion: '',
    evidencia: '',
  });

  const [multaForm, setMultaForm] = useState({
    viviendaId: '',
    personaNombre: '',
    catalogoMultaId: '',
    fecha: hoy(),
    descripcion: '',
    evidencia: '',
  });

  const [justForm, setJustForm] = useState({
    motivoTipo: 'FUERZA_MAYOR',
    detalle: '',
    evidencia: '',
  });

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (filtroEstado) qs.set('estado', filtroEstado);
      if (filtroVivienda) qs.set('viviendaId', filtroVivienda);
      const [c, a, m, v] = await Promise.all([
        apiClient.get<CatalogoMulta[]>('/multas/catalogo'),
        apiClient.get<Amonestacion[]>('/multas/amonestaciones'),
        apiClient.get<Multa[]>(`/multas${qs.toString() ? `?${qs}` : ''}`),
        apiClient.get<ViviendaOpt[]>(esStaff ? '/catastro/viviendas' : '/catastro/viviendas?solo_mios=true'),
      ]);
      setCatalogo(c.data);
      setAmonestaciones(a.data);
      setMultas(m.data);
      setViviendas(v.data);
    } catch (e) {
      setMsg({ tipo: 'danger', texto: errMsg(e) });
    } finally {
      setLoading(false);
    }
  }, [esStaff, filtroEstado, filtroVivienda]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const run = async (fn: () => Promise<unknown>, okText: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setModal(null);
      setJustTarget(null);
      await cargar();
      setMsg({ tipo: 'success', texto: okText });
    } catch (e) {
      setMsg({ tipo: 'danger', texto: errMsg(e) });
    } finally {
      setBusy(false);
    }
  };

  const deudaMultas = multas
    .filter((m) => m.estado === 'VIGENTE')
    .reduce((acc, m) => acc + Number(m.monto || 0), 0);

  return (
    <div className="page-stack">
      <header className="protected-card page-header">
        <div className="page-header-title">
          <span className="page-header-icon" aria-hidden="true">
            <i className="pi pi-exclamation-circle" />
          </span>
          <div>
            <h1>Multas y sanciones</h1>
            <p>
              {user?.activeConjunto?.nombre} · Multas vigentes: <strong>${deudaMultas.toFixed(2)}</strong> (las anuladas no suman en deuda).
            </p>
          </div>
        </div>
        {esStaff && (
          <div className="toolbar-actions">
            <button
              type="button"
              className="button session-button"
              onClick={() => {
                setAmForm((f) => ({
                  ...f,
                  viviendaId: f.viviendaId || (viviendas[0]?.id ?? ''),
                  catalogoMultaId: f.catalogoMultaId || String(catalogo.find((c) => c.activo)?.id ?? ''),
                }));
                setModal('amonestacion');
              }}
            >
              <i className="pi pi-bell" aria-hidden="true" />
              Nueva amonestación
            </button>
            <button
              type="button"
              className="button primary session-button"
              onClick={() => {
                setMultaForm((f) => ({
                  ...f,
                  viviendaId: f.viviendaId || (viviendas[0]?.id ?? ''),
                  catalogoMultaId: f.catalogoMultaId || String(catalogo.find((c) => c.activo)?.id ?? ''),
                }));
                setModal('multa');
              }}
            >
              <i className="pi pi-plus" aria-hidden="true" />
              Registrar multa
            </button>
          </div>
        )}
      </header>

      {msg && (
        <div role="alert" className={`alert-banner ${msg.tipo}`}>
          <i className={`pi ${msg.tipo === 'success' ? 'pi-check-circle' : 'pi-exclamation-triangle'}`} aria-hidden="true" />
          <span className="alert-body">{msg.texto}</span>
          <button type="button" className="alert-dismiss" onClick={() => setMsg(null)} aria-label="Cerrar">
            <i className="pi pi-times" aria-hidden="true" />
          </button>
        </div>
      )}

      {loading ? (
        <section className="protected-card loading-state">
          <div className="isoj-spinner" role="status" />
          <span>Cargando multas y sanciones…</span>
        </section>
      ) : (
        <section className="protected-card">
          <SectionTabs
            sections={[
              {
                id: 'multas',
                label: `Multas (${multas.length})`,
                icon: 'pi-list',
                content: (
                  <div className="form-grid">
                    <div className="form-grid-3">
                      <label className="crud-field">
                        Filtrar por vivienda
                        <select value={filtroVivienda} onChange={(e) => setFiltroVivienda(e.target.value)}>
                          <option value="">Todas las viviendas</option>
                          {viviendas.map((v) => (
                            <option key={v.id} value={v.id}>{v.codigo}</option>
                          ))}
                        </select>
                      </label>
                      <label className="crud-field">
                        Filtrar por estado
                        <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)}>
                          <option value="">Todos</option>
                          <option value="VIGENTE">Vigente</option>
                          <option value="PAGADA">Pagada</option>
                          <option value="ANULADA">Anulada</option>
                        </select>
                      </label>
                    </div>
                    <div className="crud-table-scroll">
                      <table className="admin-records">
                        <thead>
                          <tr>
                            <th>Fecha</th>
                            <th>Vivienda</th>
                            <th>Infracción y evidencia</th>
                            <th>Monto</th>
                            <th>Estado / Justificaciones</th>
                            <th className="table-actions">Acciones</th>
                          </tr>
                        </thead>
                        <tbody>
                          {multas.map((m) => {
                            const justs = parseJustificaciones(m.justificaciones);
                            return (
                              <tr key={m.id}>
                                <td>{m.fecha}</td>
                                <td>
                                  <code>{m.vivienda_codigo}</code>
                                  {m.persona_nombre && <div><small>{m.persona_nombre}</small></div>}
                                </td>
                                <td>
                                  <strong>{m.infraccion_codigo} · {m.infraccion_nombre}</strong>
                                  <div><small style={{ color: 'var(--muted)' }}>{m.descripcion} · Evidencia: {m.evidencia}</small></div>
                                  {m.amonestacion_id && (
                                    <span className="status-badge primary">Amonestación previa ({m.amonestacion_fecha})</span>
                                  )}
                                </td>
                                <td><strong>${Number(m.monto).toFixed(2)}</strong></td>
                                <td>
                                  <span className={`status-badge ${m.estado === 'ANULADA' ? 'success' : m.estado === 'PAGADA' ? 'primary' : 'danger'}`}>
                                    {m.estado}
                                  </span>
                                  {m.motivo_anulacion && (
                                    <div><small style={{ color: 'var(--muted)' }}>{m.motivo_anulacion}</small></div>
                                  )}
                                  {justs.map((j) => (
                                    <div key={j.id} style={{ marginTop: '.25rem', fontSize: '.78rem' }}>
                                      <span className={`status-badge ${j.estado === 'APROBADA' ? 'success' : j.estado === 'RECHAZADA' ? 'danger' : 'warning'}`}>
                                        Justif. {j.motivoTipo}: {j.estado}
                                      </span>
                                      {esAdmin && j.estado === 'PENDIENTE' && (
                                        <span className="role-actions" style={{ marginInlineStart: '.35rem' }}>
                                          <button
                                            type="button"
                                            className="button compact primary"
                                            onClick={() => {
                                              const notas = window.prompt('Resolución del Directorio (aprobar y anular multa):', 'Justificación verificada');
                                              if (!notas) return;
                                              void run(
                                                () => apiClient.patch(`/multas/justificaciones/${j.id}/resolver`, { aprobada: true, resolucionNotas: notas }),
                                                'Justificación aprobada y multa anulada (RF-62).',
                                              );
                                            }}
                                          >
                                            Aprobar
                                          </button>
                                          <button
                                            type="button"
                                            className="button compact danger"
                                            onClick={() => {
                                              const notas = window.prompt('Motivo de rechazo de la justificación:');
                                              if (!notas) return;
                                              void run(
                                                () => apiClient.patch(`/multas/justificaciones/${j.id}/resolver`, { aprobada: false, resolucionNotas: notas }),
                                                'Justificación rechazada.',
                                              );
                                            }}
                                          >
                                            Rechazar
                                          </button>
                                        </span>
                                      )}
                                    </div>
                                  ))}
                                </td>
                                <td className="table-actions">
                                  <div className="role-actions">
                                    {m.estado === 'VIGENTE' && (
                                      <button
                                        type="button"
                                        className="button compact"
                                        onClick={() => {
                                          setJustTarget(m);
                                          setJustForm({ motivoTipo: 'FUERZA_MAYOR', detalle: '', evidencia: '' });
                                        }}
                                      >
                                        Justificar
                                      </button>
                                    )}
                                    {esAdmin && m.estado === 'VIGENTE' && (
                                      <button
                                        type="button"
                                        className="button compact danger"
                                        onClick={() => {
                                          const motivo = window.prompt('Motivo de anulación (RN-17):');
                                          if (!motivo) return;
                                          void run(() => apiClient.post(`/multas/${m.id}/anular`, { motivo }), 'Multa anulada sin borrar historial.');
                                        }}
                                      >
                                        Anular
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                          {!multas.length && (
                            <tr><td colSpan={6}>No hay multas registradas.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ),
              },
              {
                id: 'amonestaciones',
                label: `Amonestaciones previas (${amonestaciones.length})`,
                icon: 'pi-bell',
                content: (
                  <div className="crud-table-scroll">
                    <table className="admin-records">
                      <thead>
                        <tr>
                          <th>Fecha</th>
                          <th>Vivienda</th>
                          <th>Infracción</th>
                          <th>Descripción y evidencia</th>
                          <th>Registrado por</th>
                        </tr>
                      </thead>
                      <tbody>
                        {amonestaciones.map((a) => (
                          <tr key={a.id}>
                            <td>{a.fecha}</td>
                            <td><code>{a.vivienda_codigo}</code></td>
                            <td><strong>{a.infraccion_codigo}</strong> · {a.infraccion_nombre}</td>
                            <td>{a.descripcion} · <small>{a.evidencia}</small></td>
                            <td>{a.registrado_por}</td>
                          </tr>
                        ))}
                        {!amonestaciones.length && (
                          <tr><td colSpan={5}>No hay amonestaciones registradas.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                ),
              },
              {
                id: 'catalogo',
                label: `Catálogo reglamentario (${catalogo.length})`,
                icon: 'pi-book',
                content: (
                  <div className="form-grid">
                    <div className="card-header-bar" style={{ marginBottom: 0 }}>
                      <h2>Catálogo de infracciones y multas (RF-59)</h2>
                      {esAdmin && (
                        <button type="button" className="button compact primary" onClick={() => setModal('catalogo')}>
                          <i className="pi pi-plus" aria-hidden="true" />
                          Nueva infracción
                        </button>
                      )}
                    </div>
                    <div className="crud-table-scroll">
                      <table className="admin-records">
                        <thead>
                          <tr>
                            <th>Código</th>
                            <th>Infracción</th>
                            <th>Artículo</th>
                            <th>Cálculo / Valor</th>
                            <th>Amonestación previa</th>
                            <th>Estado</th>
                          </tr>
                        </thead>
                        <tbody>
                          {catalogo.map((c) => (
                            <tr key={c.id}>
                              <td><code>{c.codigo}</code></td>
                              <td><strong>{c.nombre}</strong></td>
                              <td>{c.articulo_reglamento || '—'}</td>
                              <td>
                                {c.tipo_calculo === 'VALOR_FIJO'
                                  ? `$${Number(c.valor).toFixed(2)} fijo`
                                  : c.tipo_calculo === 'PORCENTAJE_ALICUOTA'
                                    ? `${c.valor}% de alícuota`
                                    : `${c.valor} expensa(s)`}
                              </td>
                              <td>{c.requiere_amonestacion ? 'Obligatoria' : 'No requerida'}</td>
                              <td>
                                <span className={`status-badge ${c.activo ? 'success' : 'danger'}`}>
                                  {c.activo ? 'Activa' : 'Inactiva'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ),
              },
            ]}
          />
        </section>
      )}

      {modal && (
        <>
          <div className="backdrop" onClick={() => !busy && setModal(null)} />
          <div className="dialog-positioner">
            <div className="protected-card dialog wide" role="dialog" aria-modal="true">
              <div className="dialog-header">
                <h2 className="dialog-title">
                  <i className="pi pi-exclamation-circle" aria-hidden="true" />
                  {modal === 'catalogo' && 'Nueva infracción reglamentaria (RF-59)'}
                  {modal === 'amonestacion' && 'Registrar amonestación previa (RF-61)'}
                  {modal === 'multa' && 'Registrar multa con evidencia (RF-60)'}
                </h2>
                <button type="button" className="button icon-button" onClick={() => setModal(null)} aria-label="Cerrar">
                  <i className="pi pi-times" aria-hidden="true" />
                </button>
              </div>

              {modal === 'catalogo' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(
                      () => apiClient.post('/multas/catalogo', { ...catForm, valor: Number(catForm.valor) }),
                      'Infracción agregada al catálogo.',
                    );
                  }}
                  className="form-grid-2"
                >
                  <label className="crud-field">
                    Código
                    <input required placeholder="Ej. MUL-MASC" value={catForm.codigo} onChange={(e) => setCatForm({ ...catForm, codigo: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Nombre de infracción
                    <input required value={catForm.nombre} onChange={(e) => setCatForm({ ...catForm, nombre: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Tipo de cálculo
                    <select value={catForm.tipoCalculo} onChange={(e) => setCatForm({ ...catForm, tipoCalculo: e.target.value })}>
                      <option value="VALOR_FIJO">Valor fijo ($)</option>
                      <option value="PORCENTAJE_ALICUOTA">Porcentaje de alícuota (%)</option>
                      <option value="NUMERO_EXPENSAS">Número de expensas</option>
                    </select>
                  </label>
                  <label className="crud-field">
                    Valor
                    <input type="number" min="0.01" step="0.01" required value={catForm.valor} onChange={(e) => setCatForm({ ...catForm, valor: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Artículo reglamentario
                    <input placeholder="Ej. Los Pinos Art. 27" value={catForm.articuloReglamento} onChange={(e) => setCatForm({ ...catForm, articuloReglamento: e.target.value })} />
                  </label>
                  <label className="checkbox-row" style={{ alignSelf: 'end', paddingBottom: '.5rem' }}>
                    <input type="checkbox" checked={catForm.requiereAmonestacion} onChange={(e) => setCatForm({ ...catForm, requiereAmonestacion: e.target.checked })} />
                    Exige amonestación previa (RF-61)
                  </label>
                  <div className="actions form-grid-span-full">
                    <button type="button" className="button" onClick={() => setModal(null)}>Cancelar</button>
                    <button type="submit" className="button primary" disabled={busy}>Guardar</button>
                  </div>
                </form>
              )}

              {modal === 'amonestacion' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const viv = viviendas.find((v) => v.id === amForm.viviendaId);
                    if (!viv) return;
                    void run(
                      () =>
                        apiClient.post('/multas/amonestaciones', {
                          viviendaId: viv.id,
                          viviendaCodigo: viv.codigo,
                          personaNombre: amForm.personaNombre || null,
                          catalogoMultaId: Number(amForm.catalogoMultaId),
                          fecha: amForm.fecha,
                          descripcion: amForm.descripcion,
                          evidencia: amForm.evidencia,
                        }),
                      'Amonestación previa registrada.',
                    );
                  }}
                  className="form-grid-2"
                >
                  <label className="crud-field">
                    Vivienda
                    <select required value={amForm.viviendaId} onChange={(e) => setAmForm({ ...amForm, viviendaId: e.target.value })}>
                      {viviendas.map((v) => <option key={v.id} value={v.id}>{v.codigo} · {v.ubicacion}</option>)}
                    </select>
                  </label>
                  <label className="crud-field">
                    Infracción
                    <select required value={amForm.catalogoMultaId} onChange={(e) => setAmForm({ ...amForm, catalogoMultaId: e.target.value })}>
                      {catalogo.filter((c) => c.activo).map((c) => <option key={c.id} value={c.id}>{c.codigo} · {c.nombre}</option>)}
                    </select>
                  </label>
                  <label className="crud-field">
                    Fecha
                    <input type="date" required value={amForm.fecha} onChange={(e) => setAmForm({ ...amForm, fecha: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Evidencia obligatoria
                    <input required placeholder="Ej. Parte de garita / foto" value={amForm.evidencia} onChange={(e) => setAmForm({ ...amForm, evidencia: e.target.value })} />
                  </label>
                  <label className="crud-field form-grid-span-full">
                    Descripción
                    <input required value={amForm.descripcion} onChange={(e) => setAmForm({ ...amForm, descripcion: e.target.value })} />
                  </label>
                  <div className="actions form-grid-span-full">
                    <button type="button" className="button" onClick={() => setModal(null)}>Cancelar</button>
                    <button type="submit" className="button primary" disabled={busy}>Registrar amonestación</button>
                  </div>
                </form>
              )}

              {modal === 'multa' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const viv = viviendas.find((v) => v.id === multaForm.viviendaId);
                    if (!viv) return;
                    void run(
                      () =>
                        apiClient.post('/multas', {
                          viviendaId: viv.id,
                          viviendaCodigo: viv.codigo,
                          personaNombre: multaForm.personaNombre || null,
                          catalogoMultaId: Number(multaForm.catalogoMultaId),
                          fecha: multaForm.fecha,
                          descripcion: multaForm.descripcion,
                          evidencia: multaForm.evidencia,
                        }),
                      'Multa registrada y cargada al estado de cuenta.',
                    );
                  }}
                  className="form-grid-2"
                >
                  <label className="crud-field">
                    Vivienda
                    <select required value={multaForm.viviendaId} onChange={(e) => setMultaForm({ ...multaForm, viviendaId: e.target.value })}>
                      {viviendas.map((v) => <option key={v.id} value={v.id}>{v.codigo} · {v.ubicacion}</option>)}
                    </select>
                  </label>
                  <label className="crud-field">
                    Infracción del catálogo
                    <select required value={multaForm.catalogoMultaId} onChange={(e) => setMultaForm({ ...multaForm, catalogoMultaId: e.target.value })}>
                      {catalogo.filter((c) => c.activo).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.codigo} · {c.nombre} {c.requiere_amonestacion ? '(Req. amonestación)' : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="crud-field">
                    Fecha
                    <input type="date" required value={multaForm.fecha} onChange={(e) => setMultaForm({ ...multaForm, fecha: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Evidencia verificable (obligatoria)
                    <input required placeholder="Ej. Foto cámara / Acta garita #12" value={multaForm.evidencia} onChange={(e) => setMultaForm({ ...multaForm, evidencia: e.target.value })} />
                  </label>
                  <label className="crud-field form-grid-span-full">
                    Descripción del hecho
                    <input required value={multaForm.descripcion} onChange={(e) => setMultaForm({ ...multaForm, descripcion: e.target.value })} />
                  </label>
                  <div className="actions form-grid-span-full">
                    <button type="button" className="button" onClick={() => setModal(null)}>Cancelar</button>
                    <button type="submit" className="button danger" disabled={busy}>Aplicar multa</button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </>
      )}

      {justTarget && (
        <>
          <div className="backdrop" onClick={() => !busy && setJustTarget(null)} />
          <div className="dialog-positioner">
            <div className="protected-card dialog" role="dialog" aria-modal="true">
              <div className="dialog-header">
                <h2 className="dialog-title">
                  <i className="pi pi-file-edit" aria-hidden="true" />
                  Presentar justificación — {justTarget.vivienda_codigo}
                </h2>
                <button type="button" className="button icon-button" onClick={() => setJustTarget(null)} aria-label="Cerrar">
                  <i className="pi pi-times" aria-hidden="true" />
                </button>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(
                    () => apiClient.post(`/multas/${justTarget.id}/justificaciones`, justForm),
                    'Justificación presentada para revisión del Directorio (RF-62).',
                  );
                }}
                className="form-grid"
              >
                <label className="crud-field">
                  Causal reglamentaria
                  <select value={justForm.motivoTipo} onChange={(e) => setJustForm({ ...justForm, motivoTipo: e.target.value })}>
                    <option value="CALAMIDAD">Calamidad doméstica</option>
                    <option value="ENFERMEDAD">Enfermedad</option>
                    <option value="FUERZA_MAYOR">Fuerza mayor</option>
                  </select>
                </label>
                <label className="crud-field">
                  Detalle de la justificación
                  <textarea rows={3} required value={justForm.detalle} onChange={(e) => setJustForm({ ...justForm, detalle: e.target.value })} />
                </label>
                <label className="crud-field">
                  Respaldo / Certificado (opcional)
                  <input value={justForm.evidencia} onChange={(e) => setJustForm({ ...justForm, evidencia: e.target.value })} />
                </label>
                <div className="actions">
                  <button type="button" className="button" onClick={() => setJustTarget(null)}>Cancelar</button>
                  <button type="submit" className="button primary" disabled={busy}>Enviar justificación</button>
                </div>
              </form>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
