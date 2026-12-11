import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { openPrintDocument } from '../lib/printTemplate';
import { SectionTabs } from '../components/SectionTabs';

type AsambleaItem = {
  id: string;
  tipo: 'ORDINARIA' | 'EXTRAORDINARIA';
  titulo: string;
  fecha_hora: string;
  lugar: string;
  modalidad: string;
  orden_del_dia: string[];
  estado: string;
  motivo_cambio: string | null;
  quorum_regla_pct: number;
  forma_voto: 'ALICUOTA' | 'PERSONA';
  recordatorios_enviados: number;
  asistentes_count?: number;
  resoluciones_count?: number;
  acta?: {
    id: string;
    numero_acta: string;
    estado: string;
    firma_presidente: string | null;
    firma_secretario: string | null;
  } | null;
};

type DetalleAsamblea = {
  asamblea: AsambleaItem;
  quorum: {
    forma_voto: string;
    quorum_requerido_pct: number;
    porcentaje_actual: number;
    presentes: number;
    total_viviendas: number;
    alicuota_presente: number;
    cumple_primera_convocatoria: boolean;
    puede_segunda_convocatoria: boolean;
  };
  representaciones: Array<{
    id: string;
    vivienda_id: string;
    vivienda_codigo: string;
    poderdante_nombre: string;
    representante_identificacion: string;
    representante_nombre: string;
    documento_ref: string;
  }>;
  asistencia: Array<{
    id: string;
    vivienda_id: string;
    vivienda_codigo: string;
    asistente_nombre: string;
    tipo_asistencia: string;
    alicuota_pct: number;
    al_dia: boolean;
    justificacion_motivo: string | null;
  }>;
  votaciones: Array<{
    id: string;
    mocion: string;
    tipo_votacion: string;
    mayoria_requerida_pct: number;
    estado: string;
    total_votos: number;
    peso_favor: number;
    peso_contra: number;
    peso_abstencion: number;
    porcentaje_favor: number;
    aprobada: boolean;
  }>;
  resoluciones: Array<{
    id: string;
    numero: number;
    descripcion: string;
    responsable: string;
    fecha_cumplimiento: string | null;
    estado: string;
  }>;
  acta: {
    id: string;
    numero_acta: string;
    resumen: string;
    observaciones: string | null;
    estado: string;
    firma_presidente: string | null;
    firma_secretario: string | null;
  } | null;
  notificaciones: Array<{
    id: string;
    tipo: string;
    asunto: string;
    destinatarios_count: number;
    enviado_por: string;
    enviado_en: string;
  }>;
};

type ViviendaOpt = { id: string; codigo: string; ubicacion: string };

const errMsg = (e: unknown) =>
  axios.isAxiosError(e) && typeof e.response?.data?.detail === 'string'
    ? e.response.data.detail
    : 'No se pudo completar la operación.';

const defaultDatePlusDays = (days: number) => {
  const d = new Date(Date.now() + days * 86400000);
  return `${d.toISOString().slice(0, 10)}T18:00`;
};

export const AsambleasView: React.FC = () => {
  const { user } = useAuth();
  const esDirectiva = user?.roles.some((r) => ['ADMIN', 'PRESIDENTE', 'SECRETARIO'].includes(r)) ?? false;

  const [asambleas, setAsambleas] = useState<AsambleaItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [detalle, setDetalle] = useState<DetalleAsamblea | null>(null);
  const [viviendas, setViviendas] = useState<ViviendaOpt[]>([]);
  const [filtroTipo, setFiltroTipo] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tipo: 'success' | 'danger'; texto: string } | null>(null);
  const [modal, setModal] = useState<'nueva' | 'rep' | 'asist' | 'vot' | 'res' | 'acta' | null>(null);
  const [votTarget, setVotTarget] = useState<string | null>(null);

  const [newForm, setNewForm] = useState({
    tipo: 'ORDINARIA',
    titulo: '',
    fecha_hora: defaultDatePlusDays(10),
    lugar: 'Casa Club y Salón Comunal',
    modalidad: 'PRESENCIAL',
    ordenTexto: '1. Constatación de quórum\n2. Aprobación del presupuesto anual\n3. Varios',
  });

  const [repForm, setRepForm] = useState({
    vivienda_id: '',
    poderdante_nombre: '',
    representante_identificacion: '',
    representante_nombre: '',
    documento_ref: '',
  });

  const [asistForm, setAsistForm] = useState({
    vivienda_id: '',
    asistente_nombre: '',
    tipo_asistencia: 'TITULAR',
    justificacion_motivo: '',
  });

  const [votForm, setVotForm] = useState({
    mocion: '',
    tipo_votacion: 'NOMINAL',
    mayoria_requerida_pct: '50.01',
  });

  const [votoForm, setVotoForm] = useState({
    vivienda_id: '',
    votante_nombre: '',
    opcion: 'A_FAVOR',
  });

  const [resForm, setResForm] = useState({
    descripcion: '',
    responsable: '',
    fecha_cumplimiento: '',
  });

  const [actaForm, setActaForm] = useState({
    resumen: '',
    observaciones: '',
  });

  const cargarLista = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (filtroTipo) qs.set('tipo', filtroTipo);
      if (filtroEstado) qs.set('estado', filtroEstado);
      const [a, v] = await Promise.all([
        apiClient.get<AsambleaItem[]>(`/asambleas${qs.toString() ? `?${qs}` : ''}`),
        apiClient.get<ViviendaOpt[]>(esDirectiva ? '/catastro/viviendas' : '/catastro/viviendas?solo_mios=true'),
      ]);
      setAsambleas(a.data);
      setViviendas(v.data);
      if (!selectedId && a.data.length > 0) {
        setSelectedId(a.data[0].id);
      }
    } catch (e) {
      setMsg({ tipo: 'danger', texto: errMsg(e) });
    } finally {
      setLoading(false);
    }
  }, [esDirectiva, filtroEstado, filtroTipo, selectedId]);

  const cargarDetalle = useCallback(async (id: string) => {
    if (!id) {
      setDetalle(null);
      return;
    }
    try {
      const { data } = await apiClient.get<DetalleAsamblea>(`/asambleas/${id}`);
      setDetalle(data);
    } catch (e) {
      setMsg({ tipo: 'danger', texto: errMsg(e) });
    }
  }, []);

  useEffect(() => {
    void cargarLista();
  }, [cargarLista]);

  useEffect(() => {
    void cargarDetalle(selectedId);
  }, [selectedId, cargarDetalle]);

  const run = async (fn: () => Promise<unknown>, okText: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setModal(null);
      setVotTarget(null);
      await cargarLista();
      if (selectedId) await cargarDetalle(selectedId);
      setMsg({ tipo: 'success', texto: okText });
    } catch (e) {
      setMsg({ tipo: 'danger', texto: errMsg(e) });
    } finally {
      setBusy(false);
    }
  };

  const imprimirActa = () => {
    if (!detalle?.acta) return;
    const presentes = detalle.asistencia.filter(
      (a) => a.tipo_asistencia === 'TITULAR' || a.tipo_asistencia === 'REPRESENTANTE',
    );
    const ok = openPrintDocument({
      conjuntoNombre: user?.activeConjunto?.nombre || 'Conjunto Habitacional',
      conjuntoCodigo: user?.activeConjunto?.codigo,
      documentType: 'ACTA DE ASAMBLEA',
      title: `${detalle.acta.numero_acta} — ${detalle.asamblea.titulo}`,
      subtitle: `Asamblea ${detalle.asamblea.tipo} · ${detalle.asamblea.fecha_hora.slice(0, 16).replace('T', ' ')} · ${detalle.asamblea.lugar}`,
      documentCode: detalle.acta.numero_acta,
      issuedBy: user?.username,
      kpis: [
        { label: 'Quórum registrado', value: `${detalle.quorum.porcentaje_actual}%`, tone: 'primary' },
        {
          label: 'Viviendas presentes',
          value: `${detalle.quorum.presentes} / ${detalle.quorum.total_viviendas}`,
          tone: 'success',
        },
        { label: 'Resoluciones', value: String(detalle.resoluciones.length), tone: 'default' },
        {
          label: 'Estado del acta',
          value: detalle.acta.estado,
          tone: detalle.acta.estado === 'APROBADA' ? 'success' : 'warning',
        },
      ],
      statement: detalle.acta.resumen,
      sections: [
        {
          title: 'Resoluciones adoptadas',
          subtitle: `${detalle.resoluciones.length} registros`,
          headers: [
            { text: 'N.º', align: 'center' },
            { text: 'Descripción de la resolución' },
            { text: 'Responsable' },
          ],
          rows: detalle.resoluciones.map((r) => [
            { text: `#${r.numero}`, align: 'center', bold: true, mono: true },
            { text: r.descripcion },
            { text: r.responsable || '—' },
          ]),
          emptyText: 'Sin resoluciones registradas en esta sesión.',
        },
        {
          title: 'Registro de asistentes',
          subtitle: `${presentes.length} presentes`,
          headers: [
            { text: 'Vivienda' },
            { text: 'Asistente' },
            { text: 'Calidad' },
            { text: 'Alícuota', align: 'right' },
          ],
          rows: presentes.map((a) => [
            { text: a.vivienda_codigo, mono: true, bold: true },
            { text: a.asistente_nombre },
            {
              text: a.tipo_asistencia,
              badge: a.tipo_asistencia === 'TITULAR' ? 'success' : 'primary',
            },
            { text: `${Number(a.alicuota_pct).toFixed(4)} %`, align: 'right' },
          ]),
          emptyText: 'Sin asistentes registrados.',
        },
      ],
      signatures: [
        { role: 'Presidente de Asamblea', name: detalle.acta.firma_presidente || 'Pendiente de firma' },
        { role: 'Secretario de Asamblea', name: detalle.acta.firma_secretario || 'Pendiente de firma' },
      ],
      footerNote: 'Acta oficial generada para archivo y aprobación en la siguiente Asamblea General.',
    });
    if (!ok) {
      setMsg({ tipo: 'danger', texto: 'Permita ventanas emergentes para imprimir el acta.' });
    }
  };

  return (
    <div className="page-stack">
      <header className="protected-card page-header">
        <div className="page-header-title">
          <span className="page-header-icon" aria-hidden="true">
            <i className="pi pi-megaphone" />
          </span>
          <div>
            <h1>Asambleas generales</h1>
            <p>{user?.activeConjunto?.nombre} · Convocatorias, quórum, votaciones al día, actas y multas por inasistencia.</p>
          </div>
        </div>
        {esDirectiva && (
          <button type="button" className="button primary session-button" onClick={() => setModal('nueva')}>
            <i className="pi pi-plus" aria-hidden="true" />
            Convocar asamblea
          </button>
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
          <span>Cargando asambleas…</span>
        </section>
      ) : (
        <section className="protected-card">
          <SectionTabs
            sections={[
              {
                id: 'historial',
                label: `Convocatorias e Historial (${asambleas.length})`,
                icon: 'pi-list',
                content: (
                  <div className="form-grid">
                    <div className="form-grid-3">
                      <label className="crud-field">
                        Tipo
                        <select value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)}>
                          <option value="">Todos</option>
                          <option value="ORDINARIA">Ordinaria</option>
                          <option value="EXTRAORDINARIA">Extraordinaria</option>
                        </select>
                      </label>
                      <label className="crud-field">
                        Estado
                        <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)}>
                          <option value="">Todos</option>
                          <option value="CONVOCADA">Convocada</option>
                          <option value="EN_CURSO">En curso</option>
                          <option value="SEGUNDA_CONVOCATORIA">2da convocatoria</option>
                          <option value="FINALIZADA">Finalizada</option>
                          <option value="CANCELADA">Cancelada</option>
                        </select>
                      </label>
                    </div>
                    <div className="crud-table-scroll">
                      <table className="admin-records">
                        <thead>
                          <tr>
                            <th>Asamblea</th>
                            <th>Fecha / Lugar</th>
                            <th>Regla quórum / voto</th>
                            <th>Estado / Acta</th>
                            <th className="table-actions">Acciones</th>
                          </tr>
                        </thead>
                        <tbody>
                          {asambleas.map((a) => (
                            <tr key={a.id} style={selectedId === a.id ? { background: 'var(--highlight)' } : undefined}>
                              <td>
                                <span className="status-badge primary">{a.tipo}</span> <strong>{a.titulo}</strong>
                                <div><small style={{ color: 'var(--muted)' }}>Recordatorios enviados: {a.recordatorios_enviados}</small></div>
                              </td>
                              <td>
                                {a.fecha_hora.slice(0, 16).replace('T', ' ')}
                                <div><small>{a.lugar} ({a.modalidad})</small></div>
                              </td>
                              <td>
                                {a.quorum_regla_pct}% · Voto por {a.forma_voto === 'ALICUOTA' ? 'alícuota' : 'persona'}
                              </td>
                              <td>
                                <span className={`status-badge ${a.estado === 'CANCELADA' ? 'danger' : a.estado === 'FINALIZADA' ? 'success' : 'warning'}`}>
                                  {a.estado}
                                </span>
                                {a.acta && (
                                  <div><small>{a.acta.numero_acta} ({a.acta.estado})</small></div>
                                )}
                              </td>
                              <td className="table-actions">
                                <div className="role-actions">
                                  <button type="button" className="button compact primary" onClick={() => setSelectedId(a.id)}>
                                    Gestionar
                                  </button>
                                  {esDirectiva && a.estado !== 'CANCELADA' && a.estado !== 'FINALIZADA' && (
                                    <>
                                      <button
                                        type="button"
                                        className="button compact"
                                        disabled={busy}
                                        onClick={() => void run(() => apiClient.post(`/asambleas/${a.id}/recordatorio`), 'Recordatorio enviado.')}
                                      >
                                        Recordatorio
                                      </button>
                                      <button
                                        type="button"
                                        className="button compact danger"
                                        disabled={busy}
                                        onClick={() => {
                                          const mot = window.prompt('Motivo de cancelación de la asamblea:');
                                          if (!mot) return;
                                          void run(() => apiClient.post(`/asambleas/${a.id}/cancelar`, { motivo: mot }), 'Asamblea cancelada y notificada.');
                                        }}
                                      >
                                        Cancelar
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                          {!asambleas.length && (
                            <tr><td colSpan={5}>No hay asambleas registradas.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ),
              },
              {
                id: 'sala',
                label: 'Sala: Quórum y Votaciones',
                icon: 'pi-users',
                content: detalle ? (
                  <div className="form-grid">
                    <div className="sub-panel">
                      <div className="card-header-bar" style={{ marginBottom: '.5rem' }}>
                        <div>
                          <h3 style={{ margin: 0 }}>{detalle.asamblea.titulo}</h3>
                          <small style={{ color: 'var(--muted)' }}>
                            Quórum actual: <strong>{detalle.quorum.porcentaje_actual}%</strong> (requerido {detalle.quorum.quorum_requerido_pct}% · {detalle.quorum.presentes}/{detalle.quorum.total_viviendas} viviendas)
                          </small>
                        </div>
                        {esDirectiva && (
                          <div className="toolbar-actions">
                            <button
                              type="button"
                              className="button compact"
                              onClick={() => {
                                setRepForm((f) => ({ ...f, vivienda_id: f.vivienda_id || (viviendas[0]?.id ?? '') }));
                                setModal('rep');
                              }}
                            >
                              + Representación
                            </button>
                            <button
                              type="button"
                              className="button compact primary"
                              onClick={() => {
                                setAsistForm((f) => ({ ...f, vivienda_id: f.vivienda_id || (viviendas[0]?.id ?? '') }));
                                setModal('asist');
                              }}
                            >
                              + Asistencia
                            </button>
                            {detalle.asamblea.estado === 'CONVOCADA' && (
                              <>
                                <button
                                  type="button"
                                  className="button compact primary"
                                  disabled={busy}
                                  onClick={() => void run(() => apiClient.post(`/asambleas/${detalle.asamblea.id}/instalar`, { convocatoria: 'PRIMERA' }), 'Asamblea instalada en primera convocatoria.')}
                                >
                                  Instalar 1ra
                                </button>
                                <button
                                  type="button"
                                  className="button compact"
                                  disabled={busy}
                                  onClick={() => void run(() => apiClient.post(`/asambleas/${detalle.asamblea.id}/instalar`, { convocatoria: 'SEGUNDA' }), 'Asamblea instalada en segunda convocatoria.')}
                                >
                                  Instalar 2da
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                      <div style={{ fontSize: '.82rem', color: 'var(--muted)' }}>
                        <strong>Orden del día:</strong> {(detalle.asamblea.orden_del_dia || []).join(' · ')}
                      </div>
                    </div>

                    <div className="form-grid-2">
                      <div className="sub-panel">
                        <h3 style={{ marginTop: 0 }}>Asistencia ({detalle.asistencia.length}) y Representaciones ({detalle.representaciones.length})</h3>
                        <ul className="protected-modules">
                          {detalle.asistencia.map((a) => (
                            <li key={a.id}>
                              <span>
                                <code>{a.vivienda_codigo}</code> · <strong>{a.asistente_nombre}</strong> ({a.tipo_asistencia})
                              </span>
                              <span className={`status-badge ${a.al_dia ? 'success' : 'danger'}`}>
                                {a.al_dia ? 'Al día (vota)' : 'Con mora'}
                              </span>
                            </li>
                          ))}
                          {!detalle.asistencia.length && <li>Sin registros de asistencia aún.</li>}
                        </ul>
                      </div>

                      <div className="sub-panel">
                        <div className="card-header-bar" style={{ marginBottom: '.5rem' }}>
                          <h3 style={{ margin: 0 }}>Votaciones ({detalle.votaciones.length})</h3>
                          {esDirectiva && (
                            <button type="button" className="button compact primary" onClick={() => setModal('vot')}>
                              + Nueva moción
                            </button>
                          )}
                        </div>
                        <ul className="protected-modules">
                          {detalle.votaciones.map((v) => (
                            <li key={v.id} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '.5rem' }}>
                                <strong>{v.mocion}</strong>
                                <span className={`status-badge ${v.aprobada ? 'success' : 'warning'}`}>
                                  {v.aprobada ? `Aprobada (${v.porcentaje_favor}%)` : `${v.porcentaje_favor}% a favor`}
                                </span>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '.8rem' }}>
                                <span>A favor: {v.peso_favor} · En contra: {v.peso_contra} · Abst.: {v.peso_abstencion} ({v.tipo_votacion})</span>
                                {esDirectiva && v.estado === 'ABIERTA' && (
                                  <button
                                    type="button"
                                    className="button compact"
                                    onClick={() => {
                                      setVotTarget(v.id);
                                      setVotoForm({
                                        vivienda_id: detalle.asistencia[0]?.vivienda_id || viviendas[0]?.id || '',
                                        votante_nombre: detalle.asistencia[0]?.asistente_nombre || '',
                                        opcion: 'A_FAVOR',
                                      });
                                    }}
                                  >
                                    Registrar voto
                                  </button>
                                )}
                              </div>
                            </li>
                          ))}
                          {!detalle.votaciones.length && <li>Sin votaciones abiertas.</li>}
                        </ul>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p>Seleccione una asamblea en el listado para gestionar su sala.</p>
                ),
              },
              {
                id: 'actas',
                label: 'Actas, Resoluciones e Inasistencias',
                icon: 'pi-file-pdf',
                content: detalle ? (
                  <div className="form-grid">
                    <div className="form-grid-2">
                      <div className="sub-panel">
                        <div className="card-header-bar" style={{ marginBottom: '.5rem' }}>
                          <h3 style={{ margin: 0 }}>Resoluciones ({detalle.resoluciones.length})</h3>
                          {esDirectiva && (
                            <button type="button" className="button compact primary" onClick={() => setModal('res')}>
                              + Resolución
                            </button>
                          )}
                        </div>
                        <ul className="protected-modules">
                          {detalle.resoluciones.map((r) => (
                            <li key={r.id}>
                              <span><strong>#{r.numero}</strong> {r.descripcion} <small>(Resp.: {r.responsable})</small></span>
                              <span className="status-badge primary">{r.estado}</span>
                            </li>
                          ))}
                          {!detalle.resoluciones.length && <li>No hay resoluciones registradas.</li>}
                        </ul>
                      </div>

                      <div className="sub-panel">
                        <div className="card-header-bar" style={{ marginBottom: '.5rem' }}>
                          <h3 style={{ margin: 0 }}>Acta y Multas por inasistencia</h3>
                          {esDirectiva && (
                            <div className="toolbar-actions">
                              <button type="button" className="button compact primary" onClick={() => setModal('acta')}>
                                {detalle.acta ? 'Actualizar acta' : 'Generar acta'}
                              </button>
                              <button
                                type="button"
                                className="button compact danger"
                                disabled={busy}
                                onClick={() => {
                                  const m = window.prompt('Monto de multa por inasistencia injustificada ($):', '50');
                                  if (!m) return;
                                  void run(
                                    () => apiClient.post(`/asambleas/${detalle.asamblea.id}/multas-inasistencia`, { monto: Number(m) }),
                                    'Multas por inasistencia procesadas para ausentes sin justificación.',
                                  );
                                }}
                              >
                                Multar inasistencia
                              </button>
                            </div>
                          )}
                        </div>
                        {detalle.acta ? (
                          <div className="form-grid">
                            <div>
                              <strong>{detalle.acta.numero_acta}</strong> ·{' '}
                              <span className={`status-badge ${detalle.acta.estado === 'APROBADA' ? 'success' : 'warning'}`}>
                                {detalle.acta.estado}
                              </span>
                            </div>
                            <p style={{ margin: 0, fontSize: '.88rem' }}>{detalle.acta.resumen}</p>
                            <small style={{ color: 'var(--muted)' }}>
                              Firma Presidente: <strong>{detalle.acta.firma_presidente || 'Pendiente'}</strong> · Firma Secretario:{' '}
                              <strong>{detalle.acta.firma_secretario || 'Pendiente'}</strong>
                            </small>
                            <div className="toolbar-actions">
                              <button type="button" className="button compact" onClick={imprimirActa}>
                                <i className="pi pi-print" aria-hidden="true" /> Imprimir / PDF
                              </button>
                              {esDirectiva && !detalle.acta.firma_presidente && (
                                <button
                                  type="button"
                                  className="button compact primary"
                                  onClick={() => void run(() => apiClient.patch(`/asambleas/actas/${detalle.acta!.id}/firmar?rol_firma=PRESIDENTE`), 'Acta firmada por Presidente.')}
                                >
                                  Firmar Presidente
                                </button>
                              )}
                              {esDirectiva && !detalle.acta.firma_secretario && (
                                <button
                                  type="button"
                                  className="button compact primary"
                                  onClick={() => void run(() => apiClient.patch(`/asambleas/actas/${detalle.acta!.id}/firmar?rol_firma=SECRETARIO`), 'Acta firmada por Secretario.')}
                                >
                                  Firmar Secretario
                                </button>
                              )}
                              {esDirectiva && detalle.acta.estado === 'PENDIENTE_APROBACION' && asambleas.some((x) => x.id !== detalle.asamblea.id) && (
                                <button
                                  type="button"
                                  className="button compact primary"
                                  onClick={() => {
                                    const otra = asambleas.find((x) => x.id !== detalle.asamblea.id);
                                    if (!otra) return;
                                    void run(
                                      () => apiClient.patch(`/asambleas/actas/${detalle.acta!.id}/aprobar`, { aprobada_en_asamblea_id: otra.id }),
                                      'Acta aprobada en la siguiente Asamblea.',
                                    );
                                  }}
                                >
                                  Aprobar en siguiente Asamblea
                                </button>
                              )}
                            </div>
                          </div>
                        ) : (
                          <p style={{ margin: 0 }}>Aún no se ha generado el acta de esta asamblea.</p>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <p>Seleccione una asamblea primero.</p>
                ),
              },
            ]}
          />
        </section>
      )}

      {/* Modales */}
      {modal && (
        <>
          <div className="backdrop" onClick={() => !busy && setModal(null)} />
          <div className="dialog-positioner">
            <div className="protected-card dialog wide" role="dialog" aria-modal="true">
              <div className="dialog-header">
                <h2 className="dialog-title">
                  <i className="pi pi-megaphone" aria-hidden="true" />
                  {modal === 'nueva' && 'Convocar Asamblea General'}
                  {modal === 'rep' && 'Registrar representación / delegación'}
                  {modal === 'asist' && 'Registrar asistencia'}
                  {modal === 'vot' && 'Abrir moción de votación'}
                  {modal === 'res' && 'Registrar resolución'}
                  {modal === 'acta' && 'Generar acta de Asamblea'}
                </h2>
                <button type="button" className="button icon-button" onClick={() => setModal(null)} aria-label="Cerrar">
                  <i className="pi pi-times" aria-hidden="true" />
                </button>
              </div>

              {modal === 'nueva' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(
                      () =>
                        apiClient.post('/asambleas', {
                          tipo: newForm.tipo,
                          titulo: newForm.titulo,
                          fecha_hora: new Date(newForm.fecha_hora).toISOString(),
                          lugar: newForm.lugar,
                          modalidad: newForm.modalidad,
                          orden_del_dia: newForm.ordenTexto.split('\n').map((s) => s.trim()).filter(Boolean),
                        }),
                      'Asamblea convocada y notificada a copropietarios.',
                    );
                  }}
                  className="form-grid-2"
                >
                  <label className="crud-field">
                    Tipo
                    <select value={newForm.tipo} onChange={(e) => setNewForm({ ...newForm, tipo: e.target.value })}>
                      <option value="ORDINARIA">Ordinaria</option>
                      <option value="EXTRAORDINARIA">Extraordinaria</option>
                    </select>
                  </label>
                  <label className="crud-field">
                    Modalidad
                    <select value={newForm.modalidad} onChange={(e) => setNewForm({ ...newForm, modalidad: e.target.value })}>
                      <option value="PRESENCIAL">Presencial</option>
                      <option value="VIRTUAL">Virtual</option>
                      <option value="MIXTA">Mixta</option>
                    </select>
                  </label>
                  <label className="crud-field form-grid-span-full">
                    Título de la convocatoria
                    <input required placeholder="Ej. Asamblea General Ordinaria 2027" value={newForm.titulo} onChange={(e) => setNewForm({ ...newForm, titulo: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Fecha y hora
                    <input type="datetime-local" required value={newForm.fecha_hora} onChange={(e) => setNewForm({ ...newForm, fecha_hora: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Lugar / Enlace
                    <input required value={newForm.lugar} onChange={(e) => setNewForm({ ...newForm, lugar: e.target.value })} />
                  </label>
                  <label className="crud-field form-grid-span-full">
                    Orden del día (una línea por punto)
                    <textarea rows={3} required value={newForm.ordenTexto} onChange={(e) => setNewForm({ ...newForm, ordenTexto: e.target.value })} />
                  </label>
                  <div className="actions form-grid-span-full">
                    <button type="button" className="button" onClick={() => setModal(null)}>Cancelar</button>
                    <button type="submit" className="button primary" disabled={busy}>Emitir convocatoria</button>
                  </div>
                </form>
              )}

              {modal === 'rep' && detalle && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(() => apiClient.post(`/asambleas/${detalle.asamblea.id}/representaciones`, repForm), 'Delegación registrada.');
                  }}
                  className="form-grid-2"
                >
                  <label className="crud-field">
                    Vivienda que delega
                    <select required value={repForm.vivienda_id} onChange={(e) => setRepForm({ ...repForm, vivienda_id: e.target.value })}>
                      {viviendas.map((v) => <option key={v.id} value={v.id}>{v.codigo}</option>)}
                    </select>
                  </label>
                  <label className="crud-field">
                    Nombre del poderdante
                    <input required value={repForm.poderdante_nombre} onChange={(e) => setRepForm({ ...repForm, poderdante_nombre: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Cédula del representante
                    <input required value={repForm.representante_identificacion} onChange={(e) => setRepForm({ ...repForm, representante_identificacion: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Nombre del representante
                    <input required value={repForm.representante_nombre} onChange={(e) => setRepForm({ ...repForm, representante_nombre: e.target.value })} />
                  </label>
                  <label className="crud-field form-grid-span-full">
                    Referencia carta de poder
                    <input required placeholder="Ej. Carta poder recibida 24h antes" value={repForm.documento_ref} onChange={(e) => setRepForm({ ...repForm, documento_ref: e.target.value })} />
                  </label>
                  <div className="actions form-grid-span-full">
                    <button type="button" className="button" onClick={() => setModal(null)}>Cancelar</button>
                    <button type="submit" className="button primary" disabled={busy}>Guardar</button>
                  </div>
                </form>
              )}

              {modal === 'asist' && detalle && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(() => apiClient.post(`/asambleas/${detalle.asamblea.id}/asistencia`, asistForm), 'Asistencia registrada.');
                  }}
                  className="form-grid-2"
                >
                  <label className="crud-field">
                    Vivienda
                    <select required value={asistForm.vivienda_id} onChange={(e) => setAsistForm({ ...asistForm, vivienda_id: e.target.value })}>
                      {viviendas.map((v) => <option key={v.id} value={v.id}>{v.codigo} · {v.ubicacion}</option>)}
                    </select>
                  </label>
                  <label className="crud-field">
                    Tipo de registro
                    <select value={asistForm.tipo_asistencia} onChange={(e) => setAsistForm({ ...asistForm, tipo_asistencia: e.target.value })}>
                      <option value="TITULAR">Titular presente</option>
                      <option value="REPRESENTANTE">Representante con poder</option>
                      <option value="JUSTIFICADO">Ausencia justificada</option>
                      <option value="AUSENTE">Ausente</option>
                    </select>
                  </label>
                  <label className="crud-field form-grid-span-full">
                    Nombre del asistente / titular
                    <input required value={asistForm.asistente_nombre} onChange={(e) => setAsistForm({ ...asistForm, asistente_nombre: e.target.value })} />
                  </label>
                  {asistForm.tipo_asistencia === 'JUSTIFICADO' && (
                    <label className="crud-field form-grid-span-full">
                      Motivo de justificación
                      <input required value={asistForm.justificacion_motivo} onChange={(e) => setAsistForm({ ...asistForm, justificacion_motivo: e.target.value })} />
                    </label>
                  )}
                  <div className="actions form-grid-span-full">
                    <button type="button" className="button" onClick={() => setModal(null)}>Cancelar</button>
                    <button type="submit" className="button primary" disabled={busy}>Registrar</button>
                  </div>
                </form>
              )}

              {modal === 'vot' && detalle && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(
                      () => apiClient.post(`/asambleas/${detalle.asamblea.id}/votaciones`, { ...votForm, mayoria_requerida_pct: Number(votForm.mayoria_requerida_pct) }),
                      'Votación abierta.',
                    );
                  }}
                  className="form-grid-2"
                >
                  <label className="crud-field form-grid-span-full">
                    Moción / Propuesta
                    <input required value={votForm.mocion} onChange={(e) => setVotForm({ ...votForm, mocion: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Modalidad de voto
                    <select value={votForm.tipo_votacion} onChange={(e) => setVotForm({ ...votForm, tipo_votacion: e.target.value })}>
                      <option value="SIMPLE">Simple</option>
                      <option value="NOMINAL">Nominal</option>
                      <option value="SECRETA">Secreta</option>
                    </select>
                  </label>
                  <label className="crud-field">
                    Mayoría requerida (%)
                    <input type="number" min="1" max="100" step="0.01" required value={votForm.mayoria_requerida_pct} onChange={(e) => setVotForm({ ...votForm, mayoria_requerida_pct: e.target.value })} />
                  </label>
                  <div className="actions form-grid-span-full">
                    <button type="button" className="button" onClick={() => setModal(null)}>Cancelar</button>
                    <button type="submit" className="button primary" disabled={busy}>Abrir votación</button>
                  </div>
                </form>
              )}

              {modal === 'res' && detalle && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(
                      () =>
                        apiClient.post(`/asambleas/${detalle.asamblea.id}/resoluciones`, {
                          descripcion: resForm.descripcion,
                          responsable: resForm.responsable,
                          fecha_cumplimiento: resForm.fecha_cumplimiento || null,
                        }),
                      'Resolución registrada.',
                    );
                  }}
                  className="form-grid-2"
                >
                  <label className="crud-field form-grid-span-full">
                    Acuerdo / Resolución
                    <textarea rows={2} required value={resForm.descripcion} onChange={(e) => setResForm({ ...resForm, descripcion: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Responsable
                    <input required value={resForm.responsable} onChange={(e) => setResForm({ ...resForm, responsable: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Fecha compromiso (opcional)
                    <input type="date" value={resForm.fecha_cumplimiento} onChange={(e) => setResForm({ ...resForm, fecha_cumplimiento: e.target.value })} />
                  </label>
                  <div className="actions form-grid-span-full">
                    <button type="button" className="button" onClick={() => setModal(null)}>Cancelar</button>
                    <button type="submit" className="button primary" disabled={busy}>Guardar resolución</button>
                  </div>
                </form>
              )}

              {modal === 'acta' && detalle && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(() => apiClient.post(`/asambleas/${detalle.asamblea.id}/acta`, actaForm), 'Acta generada y lista para firmas.');
                  }}
                  className="form-grid"
                >
                  <label className="crud-field">
                    Resumen del acta
                    <textarea rows={4} required value={actaForm.resumen} onChange={(e) => setActaForm({ ...actaForm, resumen: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Observaciones (opcional)
                    <input value={actaForm.observaciones} onChange={(e) => setActaForm({ ...actaForm, observaciones: e.target.value })} />
                  </label>
                  <div className="actions">
                    <button type="button" className="button" onClick={() => setModal(null)}>Cancelar</button>
                    <button type="submit" className="button primary" disabled={busy}>Generar acta</button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </>
      )}

      {votTarget && detalle && (
        <>
          <div className="backdrop" onClick={() => !busy && setVotTarget(null)} />
          <div className="dialog-positioner">
            <div className="protected-card dialog" role="dialog" aria-modal="true">
              <div className="dialog-header">
                <h2 className="dialog-title"><i className="pi pi-check-square" aria-hidden="true" /> Emitir voto</h2>
                <button type="button" className="button icon-button" onClick={() => setVotTarget(null)} aria-label="Cerrar">
                  <i className="pi pi-times" aria-hidden="true" />
                </button>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(() => apiClient.post(`/asambleas/${detalle.asamblea.id}/votaciones/${votTarget}/votar`, votoForm), 'Voto registrado.');
                }}
                className="form-grid"
              >
                <label className="crud-field">
                  Vivienda asistente
                  <select required value={votoForm.vivienda_id} onChange={(e) => setVotoForm({ ...votoForm, vivienda_id: e.target.value })}>
                    {detalle.asistencia
                      .filter((a) => a.tipo_asistencia === 'TITULAR' || a.tipo_asistencia === 'REPRESENTANTE')
                      .map((a) => (
                        <option key={a.vivienda_id} value={a.vivienda_id}>
                          {a.vivienda_codigo} · {a.asistente_nombre} ({a.al_dia ? 'Al día' : 'Con mora'})
                        </option>
                      ))}
                  </select>
                </label>
                <label className="crud-field">
                  Votante
                  <input required value={votoForm.votante_nombre} onChange={(e) => setVotoForm({ ...votoForm, votante_nombre: e.target.value })} />
                </label>
                <label className="crud-field">
                  Opción
                  <select value={votoForm.opcion} onChange={(e) => setVotoForm({ ...votoForm, opcion: e.target.value })}>
                    <option value="A_FAVOR">A favor</option>
                    <option value="EN_CONTRA">En contra</option>
                    <option value="ABSTENCION">Abstención</option>
                  </select>
                </label>
                <div className="actions">
                  <button type="button" className="button" onClick={() => setVotTarget(null)}>Cancelar</button>
                  <button type="submit" className="button primary" disabled={busy}>Registrar voto</button>
                </div>
              </form>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
