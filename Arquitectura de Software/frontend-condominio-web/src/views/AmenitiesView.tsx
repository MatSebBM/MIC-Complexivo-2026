import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { SectionTabs } from '../components/SectionTabs';

type Amenity = {
  id: number;
  name: string;
  description: string;
  maxCapacity: number;
  requiresDeposit: boolean;
  depositAmount: number;
  hourlyRate: number;
  status: string;
  tipoEspacio: string;
  diasPermitidos: string;
  horarioInicio: string;
  horarioFin: string;
  anticipacionHoras: number;
  requiereAutorizacion: boolean;
  activo: boolean;
};

type Reservation = {
  id: number;
  amenityId: number;
  amenityName: string;
  viviendaId: string | null;
  unitCode: string;
  residentName: string;
  residentType: string;
  reservationDate: string;
  startTime: string;
  endTime: string;
  status: string;
  pagoConfirmado: boolean;
  costoTotal: number;
  esEventoComunitario: boolean;
  motivoDesplazamiento: string | null;
  checkInNotes: string | null;
  checkOutNotes: string | null;
  danosReportados: string | null;
  costoDanos: number;
  cargoFinancieroId: number | null;
};

type Suspension = {
  id: number;
  viviendaId: string;
  viviendaCodigo: string;
  personaNombre: string;
  motivo: string;
  resolucionAsamblea: string | null;
  fechaInicio: string;
  fechaFin: string;
  activa: boolean;
  motivoLevantamiento: string | null;
};

type Mudanza = {
  id: number;
  viviendaCodigo: string;
  personaNombre: string;
  tipo: string;
  fechaInicio: string;
  fechaFin: string;
  placa: string | null;
  observaciones: string;
  estado: string;
};

type ReporteEspacio = {
  amenityId: number;
  nombre: string;
  tipoEspacio: string;
  totalReservas: number;
  ingresosAlquiler: number;
  danosCobrados: number;
  mantenimientosCount: number;
  costoMantenimiento: number;
};

type ViviendaOpt = { id: string; codigo: string; ubicacion: string };

const errMsg = (e: unknown) =>
  axios.isAxiosError(e) && typeof e.response?.data?.detail === 'string'
    ? e.response.data.detail
    : 'No se pudo completar la operación.';

const hoy = () => new Date().toISOString().slice(0, 10);

export const AmenitiesView: React.FC = () => {
  const { user } = useAuth();
  const esAdmin = user?.roles.some((r) => ['ADMIN', 'PRESIDENTE'].includes(r)) ?? false;
  const esStaff = user?.roles.some((r) => ['ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO'].includes(r)) ?? false;

  const [amenities, setAmenities] = useState<Amenity[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [suspensiones, setSuspensiones] = useState<Suspension[]>([]);
  const [mudanzas, setMudanzas] = useState<Mudanza[]>([]);
  const [viviendas, setViviendas] = useState<ViviendaOpt[]>([]);
  const [reporte, setReporte] = useState<ReporteEspacio[]>([]);
  const [rango, setRango] = useState({ desde: `${new Date().getFullYear()}-01-01`, hasta: hoy() });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tipo: 'success' | 'danger'; texto: string } | null>(null);

  // Modales compactos
  const [modal, setModal] = useState<'espacio' | 'reserva' | 'comunitario' | 'suspension' | 'mudanza' | null>(null);
  const [inspectTarget, setInspectTarget] = useState<Reservation | null>(null);

  const [espForm, setEspForm] = useState({
    name: '',
    description: '',
    maxCapacity: '30',
    requiresDeposit: true,
    depositAmount: '25',
    hourlyRate: '5',
    tipoEspacio: 'RESERVABLE',
    diasPermitidos: 'Lunes a Domingo',
    horarioInicio: '08:00',
    horarioFin: '22:00',
    anticipacionHoras: '24',
    requiereAutorizacion: true,
  });

  const [resForm, setResForm] = useState({
    amenityId: '',
    viviendaId: '',
    residentName: user?.username || '',
    reservationDate: hoy(),
    startTime: '14:00',
    endTime: '18:00',
  });

  const [evForm, setEvForm] = useState({
    amenityId: '',
    tituloEvento: 'Asamblea General Ordinaria',
    reservationDate: hoy(),
    startTime: '09:00',
    endTime: '13:00',
  });

  const [suspForm, setSuspForm] = useState({
    viviendaId: '',
    personaNombre: '',
    motivo: '',
    resolucionAsamblea: '',
    fechaInicio: hoy(),
    fechaFin: hoy(),
  });

  const [mudForm, setMudForm] = useState({
    viviendaId: '',
    personaNombre: user?.username || '',
    tipo: 'MUDANZA',
    fechaInicio: `${hoy()}T08:00`,
    fechaFin: `${hoy()}T17:00`,
    placa: '',
    observaciones: '',
  });

  const [inspForm, setInspForm] = useState({
    checkInNotes: '',
    checkOutNotes: '',
    danosReportados: '',
    costoDanos: '0',
  });

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const reqs: Promise<unknown>[] = [
        apiClient.get<Amenity[]>('/amenities'),
        apiClient.get<Reservation[]>('/reservations'),
        apiClient.get<Mudanza[]>('/mudanzas'),
        apiClient.get<ViviendaOpt[]>(esStaff ? '/catastro/viviendas' : '/catastro/viviendas?solo_mios=true'),
      ];
      if (esStaff) {
        reqs.push(apiClient.get<Suspension[]>('/suspensiones-espacios'));
        reqs.push(apiClient.get<{ espacios: ReporteEspacio[] }>(`/amenities/reporte-uso?desde=${rango.desde}&hasta=${rango.hasta}`));
      }
      const res = await Promise.all(reqs);
      setAmenities((res[0] as { data: Amenity[] }).data);
      setReservations((res[1] as { data: Reservation[] }).data);
      setMudanzas((res[2] as { data: Mudanza[] }).data);
      setViviendas((res[3] as { data: ViviendaOpt[] }).data);
      if (esStaff) {
        setSuspensiones((res[4] as { data: Suspension[] }).data);
        setReporte((res[5] as { data: { espacios: ReporteEspacio[] } }).data.espacios);
      }
    } catch (e) {
      setMsg({ tipo: 'danger', texto: errMsg(e) });
    } finally {
      setLoading(false);
    }
  }, [esStaff, rango.desde, rango.hasta]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const run = async (fn: () => Promise<unknown>, okText: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setModal(null);
      setInspectTarget(null);
      await cargar();
      setMsg({ tipo: 'success', texto: okText });
    } catch (e) {
      setMsg({ tipo: 'danger', texto: errMsg(e) });
    } finally {
      setBusy(false);
    }
  };

  const crearEspacio = (e: React.FormEvent) => {
    e.preventDefault();
    void run(
      () =>
        apiClient.post('/amenities', {
          ...espForm,
          maxCapacity: Number(espForm.maxCapacity),
          depositAmount: Number(espForm.depositAmount),
          hourlyRate: Number(espForm.hourlyRate),
          anticipacionHoras: Number(espForm.anticipacionHoras),
        }),
      'Espacio común registrado.',
    );
  };

  const crearReserva = (e: React.FormEvent) => {
    e.preventDefault();
    const viv = viviendas.find((v) => v.id === resForm.viviendaId);
    void run(
      () =>
        apiClient.post('/reservations', {
          amenityId: Number(resForm.amenityId),
          viviendaId: viv?.id || null,
          unitCode: viv?.codigo || 'CONJUNTO',
          residentName: resForm.residentName,
          residentType: 'PROPIETARIO',
          reservationDate: resForm.reservationDate,
          startTime: resForm.startTime,
          endTime: resForm.endTime,
        }),
      'Solicitud de reserva registrada.',
    );
  };

  const crearEventoComunitario = (e: React.FormEvent) => {
    e.preventDefault();
    void run(
      () =>
        apiClient.post('/reservations/evento-comunitario', {
          amenityId: Number(evForm.amenityId),
          tituloEvento: evForm.tituloEvento,
          reservationDate: evForm.reservationDate,
          startTime: evForm.startTime,
          endTime: evForm.endTime,
        }),
      'Evento comunitario agendado con prioridad (RN-07).',
    );
  };

  const crearSuspension = (e: React.FormEvent) => {
    e.preventDefault();
    const viv = viviendas.find((v) => v.id === suspForm.viviendaId);
    if (!viv) return;
    void run(
      () =>
        apiClient.post('/suspensiones-espacios', {
          viviendaId: viv.id,
          viviendaCodigo: viv.codigo,
          personaNombre: suspForm.personaNombre,
          motivo: suspForm.motivo,
          resolucionAsamblea: suspForm.resolucionAsamblea || null,
          fechaInicio: suspForm.fechaInicio,
          fechaFin: suspForm.fechaFin,
        }),
      'Suspensión del derecho de uso registrada (RF-52).',
    );
  };

  const crearMudanza = (e: React.FormEvent) => {
    e.preventDefault();
    const viv = viviendas.find((v) => v.id === mudForm.viviendaId);
    if (!viv) return;
    void run(
      () =>
        apiClient.post('/mudanzas', {
          viviendaId: viv.id,
          viviendaCodigo: viv.codigo,
          personaNombre: mudForm.personaNombre,
          tipo: mudForm.tipo,
          fechaInicio: mudForm.fechaInicio,
          fechaFin: mudForm.fechaFin,
          placa: mudForm.placa || null,
          observaciones: mudForm.observaciones,
        }),
      'Aviso registrado y notificado a copropietarios (RF-53).',
    );
  };

  const guardarInspeccion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectTarget) return;
    void run(
      () =>
        apiClient.post(`/reservations/${inspectTarget.id}/inspection`, {
          checkInNotes: inspForm.checkInNotes || null,
          checkOutNotes: inspForm.checkOutNotes || null,
          danosReportados: inspForm.danosReportados || null,
          costoDanos: Number(inspForm.costoDanos || 0),
        }),
      'Acta de entrega/recepción registrada.',
    );
  };

  const statusTone = (st: string) => {
    if (st === 'CONFIRMADA' || st === 'FINALIZADA' || st === 'AUTORIZADO') return 'success';
    if (st === 'RECHAZADA' || st === 'DESPLAZADA_POR_EVENTO' || st === 'ANULADO') return 'danger';
    if (st === 'SOLICITADA' || st === 'APROBADA') return 'warning';
    return 'primary';
  };

  return (
    <div className="page-stack">
      <header className="protected-card page-header">
        <div className="page-header-title">
          <span className="page-header-icon" aria-hidden="true">
            <i className="pi pi-calendar" />
          </span>
          <div>
            <h1>Áreas comunes y reservas</h1>
            <p>
              {user?.activeConjunto?.nombre} · Espacios comunales, reservas, prioridad comunitaria, inspecciones y mudanzas.
            </p>
          </div>
        </div>
        <div className="toolbar-actions">
          <button
            type="button"
            className="button primary session-button"
            onClick={() => {
              setResForm((f) => ({
                ...f,
                amenityId: f.amenityId || String(amenities.find((a) => a.activo && a.tipoEspacio === 'RESERVABLE')?.id ?? ''),
                viviendaId: f.viviendaId || (viviendas[0]?.id ?? ''),
              }));
              setModal('reserva');
            }}
          >
            <i className="pi pi-plus" aria-hidden="true" />
            Nueva reserva
          </button>
          {esAdmin && (
            <button type="button" className="button session-button" onClick={() => setModal('espacio')}>
              <i className="pi pi-building" aria-hidden="true" />
              Nuevo espacio
            </button>
          )}
        </div>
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
          <span>Cargando áreas comunes…</span>
        </section>
      ) : (
        <section className="protected-card">
          <SectionTabs
            sections={[
              {
                id: 'reservas',
                label: `Reservas (${reservations.length})`,
                icon: 'pi-calendar',
                content: (
                  <div className="form-grid">
                    <div className="card-header-bar" style={{ marginBottom: 0 }}>
                      <h2>Calendario de reservas</h2>
                      {esStaff && (
                        <button
                          type="button"
                          className="button compact primary"
                          onClick={() => {
                            setEvForm((f) => ({ ...f, amenityId: f.amenityId || String(amenities[0]?.id ?? '') }));
                            setModal('comunitario');
                          }}
                        >
                          <i className="pi pi-megaphone" aria-hidden="true" />
                          Evento comunitario (prioridad)
                        </button>
                      )}
                    </div>
                    <div className="crud-table-scroll">
                      <table className="admin-records">
                        <thead>
                          <tr>
                            <th>Espacio</th>
                            <th>Vivienda / Solicitante</th>
                            <th>Fecha y horario</th>
                            <th>Costo / Pago</th>
                            <th>Estado</th>
                            {esStaff && <th className="table-actions">Acciones</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {reservations.map((r) => (
                            <tr key={r.id}>
                              <td>
                                <strong>{r.amenityName}</strong>
                                {r.esEventoComunitario && (
                                  <div>
                                    <span className="status-badge primary">Prioridad comunitaria</span>
                                  </div>
                                )}
                              </td>
                              <td>
                                <code>{r.unitCode}</code> · {r.residentName}
                                {r.motivoDesplazamiento && (
                                  <div>
                                    <small style={{ color: 'var(--danger)' }}>{r.motivoDesplazamiento}</small>
                                  </div>
                                )}
                              </td>
                              <td>
                                {r.reservationDate} · {r.startTime}–{r.endTime}
                              </td>
                              <td>
                                ${Number(r.costoTotal || 0).toFixed(2)}{' '}
                                {Number(r.costoTotal || 0) > 0 && (
                                  <span className={`status-badge ${r.pagoConfirmado ? 'success' : 'warning'}`}>
                                    {r.pagoConfirmado ? 'Pagado' : 'Pendiente'}
                                  </span>
                                )}
                                {Number(r.costoDanos || 0) > 0 && (
                                  <div>
                                    <small style={{ color: 'var(--danger)' }}>Daños: ${Number(r.costoDanos).toFixed(2)}</small>
                                  </div>
                                )}
                              </td>
                              <td>
                                <span className={`status-badge ${statusTone(r.status)}`}>{r.status}</span>
                              </td>
                              {esStaff && (
                                <td className="table-actions">
                                  <div className="role-actions">
                                    {esAdmin && (r.status === 'SOLICITADA' || r.status === 'APROBADA') && (
                                      <>
                                        <button
                                          type="button"
                                          className="button compact primary"
                                          disabled={busy}
                                          onClick={() =>
                                            void run(
                                              () =>
                                                apiClient.patch(`/reservations/${r.id}/review`, {
                                                  status: 'CONFIRMADA',
                                                  pagoConfirmado: true,
                                                }),
                                              'Reserva aprobada y confirmada.',
                                            )
                                          }
                                        >
                                          Confirmar/Pago
                                        </button>
                                        <button
                                          type="button"
                                          className="button compact danger"
                                          disabled={busy}
                                          onClick={() =>
                                            void run(
                                              () =>
                                                apiClient.patch(`/reservations/${r.id}/review`, {
                                                  status: 'RECHAZADA',
                                                  motivoRechazo: 'No cumple normativa',
                                                }),
                                              'Reserva rechazada.',
                                            )
                                          }
                                        >
                                          Rechazar
                                        </button>
                                      </>
                                    )}
                                    {(r.status === 'CONFIRMADA' || r.status === 'APROBADA') && !r.esEventoComunitario && (
                                      <button
                                        type="button"
                                        className="button compact"
                                        onClick={() => {
                                          setInspectTarget(r);
                                          setInspForm({
                                            checkInNotes: r.checkInNotes || '',
                                            checkOutNotes: r.checkOutNotes || '',
                                            danosReportados: r.danosReportados || '',
                                            costoDanos: String(r.costoDanos || 0),
                                          });
                                        }}
                                      >
                                        Entrega / Daños
                                      </button>
                                    )}
                                  </div>
                                </td>
                              )}
                            </tr>
                          ))}
                          {!reservations.length && (
                            <tr>
                              <td colSpan={esStaff ? 6 : 5}>No hay reservas registradas.</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ),
              },
              {
                id: 'espacios',
                label: `Catálogo de espacios (${amenities.length})`,
                icon: 'pi-building',
                content: (
                  <div className="crud-table-scroll">
                    <table className="admin-records">
                      <thead>
                        <tr>
                          <th>Espacio</th>
                          <th>Tipo / Aforo</th>
                          <th>Reglas de horario y anticipación</th>
                          <th>Tarifa / Garantía</th>
                          <th>Estado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {amenities.map((a) => (
                          <tr key={a.id}>
                            <td>
                              <strong>{a.name}</strong>
                              <div>
                                <small style={{ color: 'var(--muted)' }}>{a.description}</small>
                              </div>
                            </td>
                            <td>
                              <span className="status-badge primary">{a.tipoEspacio}</span> · {a.maxCapacity} pers.
                            </td>
                            <td>
                              {a.diasPermitidos} ({a.horarioInicio}–{a.horarioFin}) · {a.anticipacionHoras}h antes
                              {a.requiereAutorizacion ? ' · Requiere autorización' : ''}
                            </td>
                            <td>
                              ${Number(a.hourlyRate).toFixed(2)}/h · Garantía ${Number(a.depositAmount).toFixed(2)}
                            </td>
                            <td>
                              <span className={`status-badge ${a.activo && a.status === 'DISPONIBLE' ? 'success' : 'danger'}`}>
                                {a.activo ? a.status : 'INACTIVO'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ),
              },
              {
                id: 'mudanzas',
                label: `Mudanzas y Parqueo >48h (${mudanzas.length})`,
                icon: 'pi-truck',
                content: (
                  <div className="form-grid">
                    <div className="card-header-bar" style={{ marginBottom: 0 }}>
                      <h2>Avisos de mudanza y parqueo prolongado (RF-53)</h2>
                      <button
                        type="button"
                        className="button compact primary"
                        onClick={() => {
                          setMudForm((f) => ({ ...f, viviendaId: f.viviendaId || (viviendas[0]?.id ?? '') }));
                          setModal('mudanza');
                        }}
                      >
                        <i className="pi pi-plus" aria-hidden="true" />
                        Registrar aviso
                      </button>
                    </div>
                    <div className="crud-table-scroll">
                      <table className="admin-records">
                        <thead>
                          <tr>
                            <th>Tipo</th>
                            <th>Vivienda / Persona</th>
                            <th>Vigencia</th>
                            <th>Placa / Observación</th>
                            <th>Estado</th>
                          </tr>
                        </thead>
                        <tbody>
                          {mudanzas.map((m) => (
                            <tr key={m.id}>
                              <td>
                                <span className="status-badge primary">{m.tipo}</span>
                              </td>
                              <td>
                                <code>{m.viviendaCodigo}</code> · {m.personaNombre}
                              </td>
                              <td>
                                {m.fechaInicio.slice(0, 16).replace('T', ' ')} → {m.fechaFin.slice(0, 16).replace('T', ' ')}
                              </td>
                              <td>
                                {m.placa ? <code>{m.placa}</code> : '—'} · {m.observaciones}
                              </td>
                              <td>
                                <span className={`status-badge ${statusTone(m.estado)}`}>{m.estado}</span>
                              </td>
                            </tr>
                          ))}
                          {!mudanzas.length && (
                            <tr>
                              <td colSpan={5}>Sin avisos registrados.</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ),
              },
              ...(esStaff
                ? [
                    {
                      id: 'suspensiones',
                      label: `Suspensiones (${suspensiones.length})`,
                      icon: 'pi-ban',
                      content: (
                        <div className="form-grid">
                          <div className="card-header-bar" style={{ marginBottom: 0 }}>
                            <h2>Suspensiones del derecho de uso (RF-52)</h2>
                            {esAdmin && (
                              <button
                                type="button"
                                className="button compact danger"
                                onClick={() => {
                                  setSuspForm((f) => ({ ...f, viviendaId: f.viviendaId || (viviendas[0]?.id ?? '') }));
                                  setModal('suspension');
                                }}
                              >
                                <i className="pi pi-ban" aria-hidden="true" />
                                Registrar suspensión
                              </button>
                            )}
                          </div>
                          <div className="crud-table-scroll">
                            <table className="admin-records">
                              <thead>
                                <tr>
                                  <th>Vivienda / Persona</th>
                                  <th>Motivo / Resolución</th>
                                  <th>Vigencia</th>
                                  <th>Estado</th>
                                  {esAdmin && <th className="table-actions">Acciones</th>}
                                </tr>
                              </thead>
                              <tbody>
                                {suspensiones.map((s) => (
                                  <tr key={s.id}>
                                    <td>
                                      <code>{s.viviendaCodigo}</code> · {s.personaNombre}
                                    </td>
                                    <td>
                                      {s.motivo}
                                      {s.resolucionAsamblea && (
                                        <div>
                                          <small style={{ color: 'var(--muted)' }}>Resolución: {s.resolucionAsamblea}</small>
                                        </div>
                                      )}
                                    </td>
                                    <td>
                                      {s.fechaInicio} a {s.fechaFin}
                                    </td>
                                    <td>
                                      <span className={`status-badge ${s.activa ? 'danger' : 'success'}`}>
                                        {s.activa ? 'Suspendida' : 'Levantada'}
                                      </span>
                                    </td>
                                    {esAdmin && (
                                      <td className="table-actions">
                                        {s.activa && (
                                          <button
                                            type="button"
                                            className="button compact"
                                            onClick={() => {
                                              const mot = window.prompt('Motivo del levantamiento de suspensión:');
                                              if (!mot) return;
                                              void run(
                                                () =>
                                                  apiClient.patch(`/suspensiones-espacios/${s.id}/levantar`, {
                                                    motivoLevantamiento: mot,
                                                  }),
                                                'Suspensión levantada.',
                                              );
                                            }}
                                          >
                                            Levantar
                                          </button>
                                        )}
                                      </td>
                                    )}
                                  </tr>
                                ))}
                                {!suspensiones.length && (
                                  <tr>
                                    <td colSpan={esAdmin ? 5 : 4}>No hay suspensiones registradas.</td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ),
                    },
                    {
                      id: 'reporte',
                      label: 'Reporte de uso',
                      icon: 'pi-chart-bar',
                      content: (
                        <div className="form-grid">
                          <div className="form-grid-3" style={{ alignItems: 'end' }}>
                            <label className="crud-field">
                              Desde
                              <input type="date" value={rango.desde} onChange={(e) => setRango({ ...rango, desde: e.target.value })} />
                            </label>
                            <label className="crud-field">
                              Hasta
                              <input type="date" value={rango.hasta} onChange={(e) => setRango({ ...rango, hasta: e.target.value })} />
                            </label>
                            <button type="button" className="button primary" onClick={() => void cargar()}>
                              <i className="pi pi-refresh" aria-hidden="true" />
                              Actualizar reporte
                            </button>
                          </div>
                          <div className="crud-table-scroll">
                            <table className="admin-records">
                              <thead>
                                <tr>
                                  <th>Espacio</th>
                                  <th>Reservas</th>
                                  <th>Ingresos alquiler</th>
                                  <th>Daños cobrados</th>
                                  <th>Mantenimientos</th>
                                  <th>Costo mantenimiento</th>
                                </tr>
                              </thead>
                              <tbody>
                                {reporte.map((r) => (
                                  <tr key={r.amenityId}>
                                    <td>
                                      <strong>{r.nombre}</strong>
                                    </td>
                                    <td>{r.totalReservas}</td>
                                    <td>${Number(r.ingresosAlquiler).toFixed(2)}</td>
                                    <td>${Number(r.danosCobrados).toFixed(2)}</td>
                                    <td>{r.mantenimientosCount}</td>
                                    <td>${Number(r.costoMantenimiento).toFixed(2)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ),
                    },
                  ]
                : []),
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
                  <i className="pi pi-calendar" aria-hidden="true" />
                  {modal === 'espacio' && 'Nuevo espacio común (RF-47)'}
                  {modal === 'reserva' && 'Solicitar reserva (RF-48)'}
                  {modal === 'comunitario' && 'Agendar evento comunitario prioritario (RF-50)'}
                  {modal === 'suspension' && 'Suspender derecho de uso (RF-52)'}
                  {modal === 'mudanza' && 'Aviso de mudanza o parqueo >48h (RF-53)'}
                </h2>
                <button type="button" className="button icon-button" onClick={() => setModal(null)} aria-label="Cerrar">
                  <i className="pi pi-times" aria-hidden="true" />
                </button>
              </div>

              {modal === 'espacio' && (
                <form onSubmit={crearEspacio} className="form-grid-2">
                  <label className="crud-field">
                    Nombre
                    <input required value={espForm.name} onChange={(e) => setEspForm({ ...espForm, name: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Tipo de espacio
                    <select value={espForm.tipoEspacio} onChange={(e) => setEspForm({ ...espForm, tipoEspacio: e.target.value })}>
                      <option value="RESERVABLE">Reservable</option>
                      <option value="INFRAESTRUCTURA">Infraestructura crítica</option>
                    </select>
                  </label>
                  <label className="crud-field">
                    Aforo máximo
                    <input type="number" min={0} required value={espForm.maxCapacity} onChange={(e) => setEspForm({ ...espForm, maxCapacity: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Anticipación mínima (horas)
                    <input type="number" min={0} required value={espForm.anticipacionHoras} onChange={(e) => setEspForm({ ...espForm, anticipacionHoras: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Horario inicio
                    <input type="time" required value={espForm.horarioInicio} onChange={(e) => setEspForm({ ...espForm, horarioInicio: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Horario fin
                    <input type="time" required value={espForm.horarioFin} onChange={(e) => setEspForm({ ...espForm, horarioFin: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Tarifa por hora ($)
                    <input type="number" min={0} step="0.01" required value={espForm.hourlyRate} onChange={(e) => setEspForm({ ...espForm, hourlyRate: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Garantía de limpieza ($)
                    <input type="number" min={0} step="0.01" required value={espForm.depositAmount} onChange={(e) => setEspForm({ ...espForm, depositAmount: e.target.value })} />
                  </label>
                  <label className="crud-field form-grid-span-full">
                    Descripción y reglas
                    <input value={espForm.description} onChange={(e) => setEspForm({ ...espForm, description: e.target.value })} />
                  </label>
                  <div className="actions form-grid-span-full">
                    <button type="button" className="button" onClick={() => setModal(null)}>Cancelar</button>
                    <button type="submit" className="button primary" disabled={busy}>Guardar espacio</button>
                  </div>
                </form>
              )}

              {modal === 'reserva' && (
                <form onSubmit={crearReserva} className="form-grid-2">
                  <label className="crud-field">
                    Espacio
                    <select required value={resForm.amenityId} onChange={(e) => setResForm({ ...resForm, amenityId: e.target.value })}>
                      <option value="">Seleccione un espacio</option>
                      {amenities.filter((a) => a.activo && a.tipoEspacio === 'RESERVABLE').map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.horarioInicio}–{a.horarioFin})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="crud-field">
                    Vivienda
                    <select required value={resForm.viviendaId} onChange={(e) => setResForm({ ...resForm, viviendaId: e.target.value })}>
                      <option value="">Seleccione una vivienda</option>
                      {viviendas.map((v) => (
                        <option key={v.id} value={v.id}>{v.codigo} · {v.ubicacion}</option>
                      ))}
                    </select>
                  </label>
                  <label className="crud-field">
                    Solicitante
                    <input required value={resForm.residentName} onChange={(e) => setResForm({ ...resForm, residentName: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Fecha
                    <input type="date" required value={resForm.reservationDate} onChange={(e) => setResForm({ ...resForm, reservationDate: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Hora inicio
                    <input type="time" required value={resForm.startTime} onChange={(e) => setResForm({ ...resForm, startTime: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Hora fin
                    <input type="time" required value={resForm.endTime} onChange={(e) => setResForm({ ...resForm, endTime: e.target.value })} />
                  </label>
                  <div className="actions form-grid-span-full">
                    <button type="button" className="button" onClick={() => setModal(null)}>Cancelar</button>
                    <button type="submit" className="button primary" disabled={busy}>Solicitar reserva</button>
                  </div>
                </form>
              )}

              {modal === 'comunitario' && (
                <form onSubmit={crearEventoComunitario} className="form-grid-2">
                  <label className="crud-field">
                    Espacio
                    <select required value={evForm.amenityId} onChange={(e) => setEvForm({ ...evForm, amenityId: e.target.value })}>
                      {amenities.map((a) => (
                        <option key={a.id} value={a.id}>{a.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="crud-field">
                    Evento comunitario
                    <input required value={evForm.tituloEvento} onChange={(e) => setEvForm({ ...evForm, tituloEvento: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Fecha
                    <input type="date" required value={evForm.reservationDate} onChange={(e) => setEvForm({ ...evForm, reservationDate: e.target.value })} />
                  </label>
                  <div className="form-grid-2">
                    <label className="crud-field">
                      Inicio
                      <input type="time" required value={evForm.startTime} onChange={(e) => setEvForm({ ...evForm, startTime: e.target.value })} />
                    </label>
                    <label className="crud-field">
                      Fin
                      <input type="time" required value={evForm.endTime} onChange={(e) => setEvForm({ ...evForm, endTime: e.target.value })} />
                    </label>
                  </div>
                  <div className="actions form-grid-span-full">
                    <button type="button" className="button" onClick={() => setModal(null)}>Cancelar</button>
                    <button type="submit" className="button primary" disabled={busy}>Agendar con prioridad</button>
                  </div>
                </form>
              )}

              {modal === 'suspension' && (
                <form onSubmit={crearSuspension} className="form-grid-2">
                  <label className="crud-field">
                    Vivienda
                    <select required value={suspForm.viviendaId} onChange={(e) => setSuspForm({ ...suspForm, viviendaId: e.target.value })}>
                      <option value="">Seleccione vivienda</option>
                      {viviendas.map((v) => (
                        <option key={v.id} value={v.id}>{v.codigo} · {v.ubicacion}</option>
                      ))}
                    </select>
                  </label>
                  <label className="crud-field">
                    Residente / Responsable
                    <input required value={suspForm.personaNombre} onChange={(e) => setSuspForm({ ...suspForm, personaNombre: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Desde
                    <input type="date" required value={suspForm.fechaInicio} onChange={(e) => setSuspForm({ ...suspForm, fechaInicio: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Hasta
                    <input type="date" required value={suspForm.fechaFin} onChange={(e) => setSuspForm({ ...suspForm, fechaFin: e.target.value })} />
                  </label>
                  <label className="crud-field form-grid-span-full">
                    Motivo (escándalo o daños)
                    <input required value={suspForm.motivo} onChange={(e) => setSuspForm({ ...suspForm, motivo: e.target.value })} />
                  </label>
                  <label className="crud-field form-grid-span-full">
                    Resolución de Asamblea (opcional)
                    <input value={suspForm.resolucionAsamblea} onChange={(e) => setSuspForm({ ...suspForm, resolucionAsamblea: e.target.value })} />
                  </label>
                  <div className="actions form-grid-span-full">
                    <button type="button" className="button" onClick={() => setModal(null)}>Cancelar</button>
                    <button type="submit" className="button danger" disabled={busy}>Registrar suspensión</button>
                  </div>
                </form>
              )}

              {modal === 'mudanza' && (
                <form onSubmit={crearMudanza} className="form-grid-2">
                  <label className="crud-field">
                    Tipo de aviso
                    <select value={mudForm.tipo} onChange={(e) => setMudForm({ ...mudForm, tipo: e.target.value })}>
                      <option value="MUDANZA">Aviso de mudanza</option>
                      <option value="PARQUEO_PROLONGADO">Parqueo de visita &gt; 48 horas</option>
                    </select>
                  </label>
                  <label className="crud-field">
                    Vivienda
                    <select required value={mudForm.viviendaId} onChange={(e) => setMudForm({ ...mudForm, viviendaId: e.target.value })}>
                      <option value="">Seleccione vivienda</option>
                      {viviendas.map((v) => (
                        <option key={v.id} value={v.id}>{v.codigo} · {v.ubicacion}</option>
                      ))}
                    </select>
                  </label>
                  <label className="crud-field">
                    Solicitante
                    <input required value={mudForm.personaNombre} onChange={(e) => setMudForm({ ...mudForm, personaNombre: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Placa vehicular (si aplica)
                    <input value={mudForm.placa} onChange={(e) => setMudForm({ ...mudForm, placa: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Inicio
                    <input type="datetime-local" required value={mudForm.fechaInicio} onChange={(e) => setMudForm({ ...mudForm, fechaInicio: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Fin
                    <input type="datetime-local" required value={mudForm.fechaFin} onChange={(e) => setMudForm({ ...mudForm, fechaFin: e.target.value })} />
                  </label>
                  <label className="crud-field form-grid-span-full">
                    Observaciones
                    <input required value={mudForm.observaciones} onChange={(e) => setMudForm({ ...mudForm, observaciones: e.target.value })} />
                  </label>
                  <div className="actions form-grid-span-full">
                    <button type="button" className="button" onClick={() => setModal(null)}>Cancelar</button>
                    <button type="submit" className="button primary" disabled={busy}>Registrar y notificar</button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </>
      )}

      {inspectTarget && (
        <>
          <div className="backdrop" onClick={() => !busy && setInspectTarget(null)} />
          <div className="dialog-positioner">
            <div className="protected-card dialog wide" role="dialog" aria-modal="true">
              <div className="dialog-header">
                <h2 className="dialog-title">
                  <i className="pi pi-check-square" aria-hidden="true" />
                  Acta de entrega y daños — {inspectTarget.amenityName} ({inspectTarget.unitCode})
                </h2>
                <button type="button" className="button icon-button" onClick={() => setInspectTarget(null)} aria-label="Cerrar">
                  <i className="pi pi-times" aria-hidden="true" />
                </button>
              </div>
              <form onSubmit={guardarInspeccion} className="form-grid-2">
                <label className="crud-field">
                  Estado antes del uso (Check-in)
                  <textarea rows={2} value={inspForm.checkInNotes} onChange={(e) => setInspForm({ ...inspForm, checkInNotes: e.target.value })} />
                </label>
                <label className="crud-field">
                  Estado después del uso (Check-out)
                  <textarea rows={2} value={inspForm.checkOutNotes} onChange={(e) => setInspForm({ ...inspForm, checkOutNotes: e.target.value })} />
                </label>
                <label className="crud-field">
                  Daños reportados (si aplica)
                  <input value={inspForm.danosReportados} onChange={(e) => setInspForm({ ...inspForm, danosReportados: e.target.value })} />
                </label>
                <label className="crud-field">
                  Costo de reparación a cobrar ($)
                  <input type="number" min={0} step="0.01" value={inspForm.costoDanos} onChange={(e) => setInspForm({ ...inspForm, costoDanos: e.target.value })} />
                </label>
                <div className="actions form-grid-span-full">
                  <button type="button" className="button" onClick={() => setInspectTarget(null)}>Cancelar</button>
                  <button type="submit" className="button primary" disabled={busy}>Guardar acta</button>
                </div>
              </form>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
