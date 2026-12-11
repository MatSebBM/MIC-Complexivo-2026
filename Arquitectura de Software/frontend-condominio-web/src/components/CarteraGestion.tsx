import { useEffect, useState, type FormEvent } from 'react';
import axios from 'axios';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatCurrency, openPrintDocument } from '../lib/printTemplate';
import { TableFilters, TablePagination, useTableControls } from './TableControls';

type Vivienda = { id: string; codigo: string; activa: boolean };
type Obligacion = { id: number; period: string; type?: string; total_amount: number; pagado: number; saldo: number; status: string };
type Estado = { saldo: number; saldoCompleto: boolean; obligaciones: Obligacion[] };
type Comprobante = {
  id: number;
  payment_date: string;
  amount: number;
  status: string;
  reference_number: string;
  payment_method?: string;
  official_receipt_number?: string | null;
  period?: string;
  anulada: boolean;
  motivo_anulacion?: string | null;
};
type Acuerdo = {
  id: number;
  estado: string;
  firmado_por: string;
  cuotas: { id: number; monto: number; fecha_limite: string; estado: string }[];
};
type CarteraMorosa = {
  vivienda_id: string;
  primer_vencimiento: string;
  saldo: number;
  dias_mora: number;
};
type Anticipo = {
  id: number;
  monto: number;
  fecha_pago: string;
  referencia: string;
  banco: string;
  forma_pago: string;
  estado: string;
  recibo?: string | null;
  disponible: number;
  motivo?: string | null;
};
type Restriccion = {
  id: number;
  tipo: string;
  motivo: string;
  activa: boolean;
  created_at: string;
  levantada_at?: string | null;
};
type AvisoLinea = {
  period: string;
  type: string;
  due_date: string;
  total_amount: number;
  pagado: number;
  saldo: number;
  clasificacion: string;
};
type Certificado = {
  saldoPendiente: number;
  restriccionesActivas: number;
  habilitado: boolean;
  certificado: string | null;
};

type CarteraSection = 'morosa' | 'cobros' | 'restricciones' | 'historial';

export function CarteraGestion({ viviendas, onChange }: { viviendas: Vivienda[]; onChange: () => void }) {
  const { user } = useAuth();
  const hoy = new Date().toISOString().slice(0, 10);
  const [openSection, setOpenSection] = useState<CarteraSection | null>('morosa');
  const [carteraMorosa, setCarteraMorosa] = useState<CarteraMorosa[]>([]);
  const [vivienda, setVivienda] = useState('');
  const [estado, setEstado] = useState<Estado | null>(null);
  const [historial, setHistorial] = useState<Comprobante[]>([]);
  const [acuerdos, setAcuerdos] = useState<Acuerdo[]>([]);
  const [anticipos, setAnticipos] = useState<Anticipo[]>([]);
  const [restricciones, setRestricciones] = useState<Restriccion[]>([]);
  const [avisoCobro, setAvisoCobro] = useState<AvisoLinea[] | null>(null);
  const [certificado, setCertificado] = useState<Certificado | null>(null);
  const [planesDisponibles, setPlanesDisponibles] = useState(false);
  const [cuotas, setCuotas] = useState([{ monto: '', fechaLimite: '' }]);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [pago, setPago] = useState({ monto: '', referencia: '', banco: '', formaPago: 'TRANSFERENCIA' });
  const [anticipoForm, setAnticipoForm] = useState({
    monto: '',
    fechaPago: hoy,
    referencia: '',
    banco: '',
    formaPago: 'TRANSFERENCIA',
  });
  const [restriccionForm, setRestriccionForm] = useState({ tipo: 'SERVICIOS', motivo: 'Mora vencida pendiente' });

  const vivMap = new Map(viviendas.map((v) => [v.id, v.codigo]));

  const toggleSection = (section: CarteraSection) => {
    setOpenSection((prev) => (prev === section ? null : section));
  };

  const cargarCarteraMorosa = async () => {
    try {
      const { data } = await apiClient.get<CarteraMorosa[]>('/sprint2/cartera');
      setCarteraMorosa(data);
    } catch {
      setCarteraMorosa([]);
    }
  };

  useEffect(() => {
    void cargarCarteraMorosa();
  }, [viviendas]);

  const cargar = async (id: string) => {
    const [cuenta, pagos, planes, ants, rests] = await Promise.all([
      apiClient.get<Estado>(`/sprint2/cartera/${id}/conocidas`),
      apiClient.get<Comprobante[]>(`/sprint2/cartera/${id}/historial`),
      apiClient.get<Acuerdo[]>(`/sprint2/cartera/${id}/acuerdos`).catch(() => null),
      apiClient.get<Anticipo[]>(`/sprint2/cartera/${id}/anticipos`).catch(() => ({ data: [] as Anticipo[] })),
      apiClient.get<Restriccion[]>(`/sprint2/cartera/${id}/restricciones`).catch(() => ({ data: [] as Restriccion[] })),
    ]);
    setEstado(cuenta.data);
    setHistorial(pagos.data);
    setAcuerdos(planes?.data ?? []);
    setPlanesDisponibles(!!planes);
    setAnticipos(ants.data);
    setRestricciones(rests.data);
    await cargarCarteraMorosa();
  };

  useEffect(() => {
    let vigente = true;
    setEstado(null);
    setHistorial([]);
    setAcuerdos([]);
    setAnticipos([]);
    setRestricciones([]);
    setAvisoCobro(null);
    setCertificado(null);
    setPlanesDisponibles(false);
    setCuotas([{ monto: '', fechaLimite: '' }]);
    setError('');
    setAviso(null);
    if (vivienda) {
      setOpenSection('cobros');
      Promise.all([
        apiClient.get<Estado>(`/sprint2/cartera/${vivienda}/conocidas`),
        apiClient.get<Comprobante[]>(`/sprint2/cartera/${vivienda}/historial`),
        apiClient.get<Acuerdo[]>(`/sprint2/cartera/${vivienda}/acuerdos`).catch(() => null),
        apiClient.get<Anticipo[]>(`/sprint2/cartera/${vivienda}/anticipos`).catch(() => ({ data: [] as Anticipo[] })),
        apiClient.get<Restriccion[]>(`/sprint2/cartera/${vivienda}/restricciones`).catch(() => ({ data: [] as Restriccion[] })),
      ])
        .then(([cuenta, pagos, planes, ants, rests]) => {
          if (vigente) {
            setEstado(cuenta.data);
            setHistorial(pagos.data);
            setAcuerdos(planes?.data ?? []);
            setPlanesDisponibles(!!planes);
            setAnticipos(ants.data);
            setRestricciones(rests.data);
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

  const msgErr = (e: unknown, fallback: string) =>
    axios.isAxiosError(e) && typeof e.response?.data?.message === 'string' ? e.response.data.message : fallback;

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
      setError(msgErr(e, 'No se pudo registrar el pago.'));
    } finally {
      setBusy(false);
    }
  };

  const registrarAnticipo = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setAviso(null);
    try {
      await apiClient.post('/sprint2/anticipos', { ...anticipoForm, viviendaId: vivienda });
      setAviso('Pago anticipado registrado y pendiente de aprobación.');
      setAnticipoForm({ monto: '', fechaPago: hoy, referencia: '', banco: '', formaPago: 'TRANSFERENCIA' });
      await cargar(vivienda);
      onChange();
    } catch (e) {
      setError(msgErr(e, 'No se pudo registrar el pago anticipado.'));
    } finally {
      setBusy(false);
    }
  };

  const revisarAnticipo = async (id: number, aprobado: boolean) => {
    const motivo = aprobado ? '' : window.prompt('Motivo de rechazo del anticipo:') || '';
    if (!aprobado && !motivo.trim()) return;
    setBusy(true);
    setError('');
    setAviso(null);
    try {
      await apiClient.post(`/sprint2/anticipos/${id}/revisar`, { aprobado, motivo });
      await cargar(vivienda);
      onChange();
      setAviso(aprobado ? 'Anticipo aprobado con recibo oficial y aplicado a expensas.' : 'Anticipo rechazado.');
    } catch (e) {
      setError(msgErr(e, 'No se pudo revisar el anticipo.'));
    } finally {
      setBusy(false);
    }
  };

  const aplicarRestriccion = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setAviso(null);
    try {
      await apiClient.post('/sprint2/cartera/restricciones', { ...restriccionForm, viviendaId: vivienda });
      setAviso('Restricción por mora registrada.');
      await cargar(vivienda);
      onChange();
    } catch (e) {
      setError(msgErr(e, 'No se pudo registrar la restricción.'));
    } finally {
      setBusy(false);
    }
  };

  const consultarAviso = async () => {
    setBusy(true);
    setError('');
    try {
      const { data } = await apiClient.get<AvisoLinea[]>(`/sprint2/cartera/${vivienda}/aviso`);
      setAvisoCobro(data);
    } catch (e) {
      setError(msgErr(e, 'No se pudo generar el aviso de cobro.'));
    } finally {
      setBusy(false);
    }
  };

  const consultarCertificado = async () => {
    setBusy(true);
    setError('');
    try {
      const { data } = await apiClient.get<Certificado>(`/sprint2/cartera/${vivienda}/certificado`);
      setCertificado(data);
    } catch (e) {
      setError(msgErr(e, 'No se pudo emitir el certificado de estar al día.'));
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
    } catch (e) {
      setError(msgErr(e, 'No se pudo anular el comprobante o actualizar la cuenta.'));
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
      setAviso('Acuerdo y cronograma registrados; restricciones activas levantadas.');
    } catch (e) {
      setError(msgErr(e, 'No se pudo registrar el acuerdo. Verifique los montos, fechas y saldo.'));
    } finally {
      setBusy(false);
    }
  };

  const codigoActual = vivMap.get(vivienda) || vivienda;
  const morosaTable = useTableControls(
    carteraMorosa,
    (c) => `${vivMap.get(c.vivienda_id) || c.vivienda_id} ${c.primer_vencimiento}`,
    5,
  );
  const obligacionesTable = useTableControls(
    estado?.obligaciones ?? [],
    (o) => `${o.period} ${o.type || ''} ${o.status}`,
    5,
  );
  const historialTable = useTableControls(
    historial,
    (p) => `${p.payment_date} ${p.official_receipt_number || ''} ${p.reference_number} ${p.status}`,
    5,
  );
  const restriccionesActivas = restricciones.filter((r) => r.activa).length;

  return (
    <section className="sub-panel form-grid" style={{ marginTop: '.75rem' }}>
      <div className="card-header-bar" style={{ marginBottom: 0 }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: '.75rem', flexWrap: 'wrap' }}>
          <label className="crud-field" style={{ minWidth: '14rem', margin: 0 }}>
            Cuenta por vivienda
            <select value={vivienda} onChange={(e) => setVivienda(e.target.value)}>
              <option value="">Seleccione vivienda…</option>
              {viviendas
                .filter((v) => v.activa)
                .map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.codigo}
                  </option>
                ))}
            </select>
          </label>
          {estado && (
            <span className={`status-badge ${Number(estado.saldo) > 0 ? 'warning' : 'success'}`}>
              {estado.saldoCompleto ? 'Saldo' : 'Conocido'}: ${Number(estado.saldo).toFixed(2)}
            </span>
          )}
        </div>
        {estado && (
          <div className="toolbar-actions">
            <button type="button" className="button compact" disabled={busy} onClick={() => void consultarAviso()}>
              <i className="pi pi-bell" aria-hidden="true" />
              Aviso de cobro
            </button>
            <button type="button" className="button compact success" disabled={busy} onClick={() => void consultarCertificado()}>
              <i className="pi pi-verified" aria-hidden="true" />
              Certificado al día
            </button>
          </div>
        )}
      </div>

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

      {avisoCobro && (
        <div className="protected-card">
          <div className="card-header-bar">
            <h3>Aviso de cobro — {codigoActual}</h3>
            <div className="toolbar-actions">
              <button
                type="button"
                className="button compact"
                onClick={() => {
                  const mesActualRows = avisoCobro.filter((x) => x.clasificacion === 'MES_ACTUAL');
                  const deudaAntRows = avisoCobro.filter((x) => x.clasificacion !== 'MES_ACTUAL');
                  const sum = (arr: AvisoLinea[]) => arr.reduce((a, b) => a + Number(b.saldo), 0);
                  const totalAviso = sum(avisoCobro);
                  openPrintDocument({
                    conjuntoNombre: user?.activeConjunto?.nombre || 'Conjunto Habitacional',
                    conjuntoCodigo: user?.activeConjunto?.codigo,
                    documentType: 'AVISO DE COBRO',
                    title: `Aviso de Cobro — Vivienda ${codigoActual}`,
                    subtitle: 'Detalle de expensas del mes en curso y saldos vencidos',
                    issuedBy: user?.username,
                    kpis: [
                      { label: 'Expensa mes actual', value: formatCurrency(sum(mesActualRows)), tone: 'primary' },
                      { label: 'Deuda anterior / mora', value: formatCurrency(sum(deudaAntRows)), tone: 'danger' },
                      { label: 'Total a pagar', value: formatCurrency(totalAviso), tone: 'warning' },
                    ],
                    sections: [
                      {
                        title: 'Obligaciones pendientes',
                        headers: [
                          { text: 'Clasificación' },
                          { text: 'Período' },
                          { text: 'Tipo' },
                          { text: 'Vencimiento' },
                          { text: 'Saldo', align: 'right' },
                        ],
                        rows: avisoCobro.map((l) => [
                          {
                            text: l.clasificacion === 'MES_ACTUAL' ? 'Mes actual' : 'Deuda anterior',
                            badge: l.clasificacion === 'MES_ACTUAL' ? 'primary' : 'danger',
                          },
                          { text: l.period },
                          { text: l.type },
                          { text: l.due_date },
                          { text: formatCurrency(l.saldo), align: 'right', bold: true },
                        ]),
                        footerRow: [
                          { text: 'TOTAL A PAGAR', bold: true },
                          { text: '' },
                          { text: '' },
                          { text: '' },
                          { text: formatCurrency(totalAviso), align: 'right', bold: true },
                        ],
                      },
                    ],
                    notes: [
                      'Por favor realice el pago dentro de la fecha límite vigente para evitar recargos por mora.',
                      'Una vez realizado el pago, conserve su comprobante y regístrelo en el portal o en administración.',
                    ],
                    signatures: [{ role: 'Tesorería / Administración', name: user?.username }],
                  });
                }}
              >
                <i className="pi pi-print" aria-hidden="true" />
                Imprimir
              </button>
              <button type="button" className="button compact" onClick={() => setAvisoCobro(null)}>
                Cerrar
              </button>
            </div>
          </div>
          {avisoCobro.length === 0 ? (
            <p style={{ margin: 0 }}>No existen valores pendientes para esta vivienda.</p>
          ) : (
            <div className="crud-table-scroll">
              <table className="admin-records">
                <thead>
                  <tr>
                    <th scope="col">Clasificación</th>
                    <th scope="col">Período</th>
                    <th scope="col">Tipo</th>
                    <th scope="col">Vencimiento</th>
                    <th scope="col">Saldo</th>
                  </tr>
                </thead>
                <tbody>
                  {avisoCobro.map((l, idx) => (
                    <tr key={`${l.period}-${idx}`}>
                      <td>
                        <span className={`status-badge ${l.clasificacion === 'MES_ACTUAL' ? 'primary' : 'danger'}`}>
                          {l.clasificacion === 'MES_ACTUAL' ? 'Mes actual' : 'Deuda anterior'}
                        </span>
                      </td>
                      <td>{l.period}</td>
                      <td>{l.type}</td>
                      <td>{l.due_date}</td>
                      <td>
                        <strong>${Number(l.saldo).toFixed(2)}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {certificado && (
        <div className={`alert-banner ${certificado.habilitado ? 'success' : 'warning'}`} role="status">
          <i className={`pi ${certificado.habilitado ? 'pi-verified' : 'pi-ban'}`} aria-hidden="true" />
          <span className="alert-body">
            {certificado.habilitado ? (
              <>
                <strong>{certificado.certificado}</strong> — Vivienda {codigoActual} sin deuda pendiente ni restricciones activas.
              </>
            ) : (
              <>
                No habilitado para certificado: saldo pendiente <strong>${Number(certificado.saldoPendiente).toFixed(2)}</strong> · restricciones activas:{' '}
                <strong>{certificado.restriccionesActivas}</strong>.
              </>
            )}
          </span>
          {certificado.habilitado && (
            <button
              type="button"
              className="button compact success"
              onClick={() =>
                openPrintDocument({
                  conjuntoNombre: user?.activeConjunto?.nombre || 'Conjunto Habitacional',
                  conjuntoCodigo: user?.activeConjunto?.codigo,
                  documentType: 'CERTIFICADO OFICIAL',
                  title: 'Certificado de Estar al Día',
                  subtitle: `Vivienda ${codigoActual} · Sin deuda pendiente ni restricciones activas`,
                  documentCode: certificado.certificado || `CERT-${codigoActual}`,
                  issuedBy: user?.username,
                  statement: `La Administración del ${user?.activeConjunto?.nombre || 'Conjunto Habitacional'} certifica que la unidad inmobiliaria ${codigoActual} se encuentra al día en el cumplimiento de sus obligaciones económicas ordinarias y extraordinarias a la fecha de emisión del presente documento, no registra restricciones activas por mora y se encuentra plenamente habilitada para ejercer derechos de votación, arrendamiento o transferencia de dominio.`,
                  metadata: [
                    ['Documento', certificado.certificado || 'CERTIFICADO DE NO ADEUDAR'],
                    ['Vivienda', codigoActual],
                    ['Saldo pendiente', '$0.00'],
                    ['Restricciones activas', '0'],
                    ['Estado', 'HABILITADO'],
                    ['Fecha de emisión', hoy],
                  ],
                  signatures: [
                    { role: 'Administración', name: user?.username },
                    { role: 'Tesorería' },
                  ],
                  footerNote: 'Certificado válido únicamente con los registros vigentes del sistema financiero a la fecha de emisión.',
                })
              }
            >
              <i className="pi pi-print" aria-hidden="true" />
              Imprimir
            </button>
          )}
        </div>
      )}

      <div className="collapse-group">
        {/* Panel 1: Cuentas por cobrar (cartera morosa) */}
        <section className="collapse-panel" data-open={openSection === 'morosa'}>
          <button
            type="button"
            className="collapse-trigger"
            aria-expanded={openSection === 'morosa'}
            onClick={() => toggleSection('morosa')}
          >
            <span className="collapse-trigger-title">
              <i className="pi pi-exclamation-circle" aria-hidden="true" />
              Cuentas por cobrar — Cartera con saldo pendiente
            </span>
            <span className="collapse-trigger-meta">
              <span className="collapse-summary">{carteraMorosa.length} viviendas con deuda</span>
              <i className="pi pi-chevron-down collapse-chevron" aria-hidden="true" />
            </span>
          </button>

          <div className="collapse-content" aria-hidden={openSection !== 'morosa'}>
            <div className="collapse-content-inner">
              <div className="collapse-body form-grid">
              {carteraMorosa.length ? (
                <>
                  <TableFilters table={morosaTable} placeholder="Buscar vivienda…" />
                  <div className="table-stage">
                    <div className="crud-table-scroll">
                      <table className="admin-records">
                        <thead>
                          <tr>
                            <th scope="col">Vivienda</th>
                            <th scope="col">Primer vencimiento</th>
                            <th scope="col">Días de atraso</th>
                            <th scope="col">Saldo pendiente</th>
                            <th scope="col" className="table-actions">
                              Detalle
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {morosaTable.rows.length ? (
                            morosaTable.rows.map((c) => (
                              <tr key={c.vivienda_id}>
                                <td>
                                  <strong>{vivMap.get(c.vivienda_id) || c.vivienda_id.slice(0, 8)}</strong>
                                </td>
                                <td>{c.primer_vencimiento}</td>
                                <td>
                                  <span className={`status-badge ${Number(c.dias_mora) > 0 ? 'danger' : 'warning'}`}>
                                    {c.dias_mora} días
                                  </span>
                                </td>
                                <td>
                                  <strong>${Number(c.saldo).toFixed(2)}</strong>
                                </td>
                                <td className="table-actions">
                                  <button
                                    type="button"
                                    className="button compact"
                                    onClick={() => setVivienda(c.vivienda_id)}
                                  >
                                    Ver cuenta
                                  </button>
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={5} className="table-empty-cell">
                                No hay viviendas que coincidan con la búsqueda.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <TablePagination table={morosaTable} />
                </>
              ) : (
                <p style={{ margin: 0 }}>Todas las viviendas se encuentran al día.</p>
              )}
              </div>
            </div>
          </div>
        </section>

        {estado && (
          <>
            {/* Panel 2: Estado de cuenta, pagos y anticipos */}
            <section className="collapse-panel" data-open={openSection === 'cobros'}>
              <button
                type="button"
                className="collapse-trigger"
                aria-expanded={openSection === 'cobros'}
                onClick={() => toggleSection('cobros')}
              >
                <span className="collapse-trigger-title">
                  <i className="pi pi-wallet" aria-hidden="true" />
                  Estado de cuenta, cobros y pagos anticipados ({codigoActual})
                </span>
                <span className="collapse-trigger-meta">
                  <span className="collapse-summary">
                    {estado.obligaciones.length} obligaciones · {anticipos.length} anticipos
                  </span>
                  <i className="pi pi-chevron-down collapse-chevron" aria-hidden="true" />
                </span>
              </button>

              <div className="collapse-content" aria-hidden={openSection !== 'cobros'}>
                <div className="collapse-content-inner">
                  <div className="collapse-body form-grid">
                  {!estado.saldoCompleto && (
                    <div className="alert-banner warning">
                      <i className="pi pi-info-circle" aria-hidden="true" />
                      <span className="alert-body">
                        Solo se muestran obligaciones verificadas. El saldo total no puede certificarse mientras existan registros sin identificar.
                      </span>
                    </div>
                  )}

                  <div className="crud-table-scroll">
                    <table className="admin-records">
                      <thead>
                        <tr>
                          <th scope="col">Período</th>
                          <th scope="col">Tipo</th>
                          <th scope="col">Generado</th>
                          <th scope="col">Pagado</th>
                          <th scope="col">Saldo</th>
                          <th scope="col">Estado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {obligacionesTable.rows.map((o) => (
                          <tr key={o.id}>
                            <td>{o.period}</td>
                            <td>{o.type || 'ORDINARIA'}</td>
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
                  <TablePagination table={obligacionesTable} />

                  <div className="panel-split-2">
                    <form className="sub-panel" onSubmit={(e) => void registrar(e)}>
                      <h3>Registrar pago total o parcial</h3>
                      <div className="form-grid-2">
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
                      <div className="panel-card-footer">
                        <button type="submit" className="button primary session-button" disabled={busy}>
                          <i className="pi pi-save" aria-hidden="true" />
                          Registrar pago
                        </button>
                      </div>
                    </form>

                    <form className="sub-panel" onSubmit={(e) => void registrarAnticipo(e)}>
                      <h3>Registrar pago anticipado</h3>
                      <div className="form-grid-2">
                        <label className="crud-field">
                          Monto adelantado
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
                      </div>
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
                      <div className="panel-card-footer">
                        <button type="submit" className="button primary session-button" disabled={busy}>
                          <i className="pi pi-forward" aria-hidden="true" />
                          Registrar anticipo
                        </button>
                      </div>
                    </form>
                  </div>

                  {anticipos.length > 0 && (
                    <div className="sub-panel form-grid">
                      <h3>Anticipos registrados</h3>
                      <div className="crud-table-scroll">
                        <table className="admin-records">
                          <thead>
                            <tr>
                              <th scope="col">Fecha</th>
                              <th scope="col">Referencia</th>
                              <th scope="col">Banco</th>
                              <th scope="col">Monto</th>
                              <th scope="col">Disponible</th>
                              <th scope="col">Recibo</th>
                              <th scope="col">Estado</th>
                              <th scope="col" className="table-actions">
                                Revisión
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {anticipos.map((a) => (
                              <tr key={a.id}>
                                <td>{a.fecha_pago}</td>
                                <td>
                                  <code>{a.referencia}</code>
                                </td>
                                <td>{a.banco}</td>
                                <td>${Number(a.monto).toFixed(2)}</td>
                                <td>
                                  <strong>${Number(a.disponible).toFixed(2)}</strong>
                                </td>
                                <td>{a.recibo ? <code>{a.recibo}</code> : '—'}</td>
                                <td>
                                  <span
                                    className={`status-badge ${
                                      a.estado === 'APROBADO' ? 'success' : a.estado === 'RECHAZADO' ? 'danger' : 'warning'
                                    }`}
                                  >
                                    {a.estado}
                                  </span>
                                </td>
                                <td className="table-actions">
                                  {a.estado === 'PENDIENTE' && (
                                    <div className="role-actions">
                                      <button
                                        type="button"
                                        className="button compact success"
                                        disabled={busy}
                                        onClick={() => void revisarAnticipo(a.id, true)}
                                      >
                                        Aprobar
                                      </button>
                                      <button
                                        type="button"
                                        className="button compact danger"
                                        disabled={busy}
                                        onClick={() => void revisarAnticipo(a.id, false)}
                                      >
                                        Rechazar
                                      </button>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                  </div>
                </div>
              </div>
            </section>

            {/* Panel 3: Restricciones por mora y acuerdos de pago */}
            <section className="collapse-panel" data-open={openSection === 'restricciones'}>
              <button
                type="button"
                className="collapse-trigger"
                aria-expanded={openSection === 'restricciones'}
                onClick={() => toggleSection('restricciones')}
              >
                <span className="collapse-trigger-title">
                  <i className="pi pi-ban" aria-hidden="true" />
                  Restricciones por mora y acuerdos de pago
                </span>
                <span className="collapse-trigger-meta">
                  <span className="collapse-summary">
                    {restriccionesActivas} activas · {acuerdos.length} acuerdos
                  </span>
                  <i className="pi pi-chevron-down collapse-chevron" aria-hidden="true" />
                </span>
              </button>

              <div className="collapse-content" aria-hidden={openSection !== 'restricciones'}>
                <div className="collapse-content-inner">
                  <div className="collapse-body">
                  <div className="panel-split-2">
                    <div className="sub-panel">
                      <h3>Restricciones por mora</h3>
                      {restricciones.length > 0 ? (
                        <ul className="protected-modules" style={{ margin: 0 }}>
                          {restricciones.map((r) => (
                            <li key={r.id}>
                              <span>
                                <strong>{r.tipo}</strong> · {r.motivo}
                              </span>
                              <span className={`status-badge ${r.activa ? 'danger' : 'success'}`}>
                                {r.activa ? 'ACTIVA' : 'LEVANTADA'}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p style={{ margin: 0 }}>Sin restricciones registradas.</p>
                      )}
                      <form className="form-grid" onSubmit={(e) => void aplicarRestriccion(e)}>
                        <label className="crud-field">
                          Tipo de restricción
                          <select
                            value={restriccionForm.tipo}
                            onChange={(e) => setRestriccionForm({ ...restriccionForm, tipo: e.target.value })}
                          >
                            <option value="SERVICIOS">Suspensión de servicios comunales</option>
                            <option value="VOTO">Sin derecho a voto ni elección</option>
                            <option value="TOTAL">Suspensión total (servicios y voto)</option>
                          </select>
                        </label>
                        <label className="crud-field">
                          Motivo
                          <input
                            required
                            value={restriccionForm.motivo}
                            onChange={(e) => setRestriccionForm({ ...restriccionForm, motivo: e.target.value })}
                          />
                        </label>
                        <div>
                          <button type="submit" className="button warning session-button" disabled={busy}>
                            <i className="pi pi-ban" aria-hidden="true" />
                            Aplicar restricción
                          </button>
                        </div>
                      </form>
                    </div>

                    <div className="sub-panel">
                      <h3>Acuerdos de pago</h3>
                      {!planesDisponibles && <p style={{ color: 'var(--warning)', margin: 0 }}>No se pudieron consultar los acuerdos.</p>}
                      {acuerdos.map((a) => (
                        <div key={a.id} className="protected-card">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem', flexWrap: 'wrap', marginBottom: '.45rem' }}>
                            <strong>Acuerdo #{a.id}</strong>
                            <span className="status-badge primary">{a.estado}</span>
                            <small style={{ color: 'var(--muted)' }}>Registrado por {a.firmado_por}</small>
                          </div>
                          <ul className="protected-modules" style={{ margin: 0 }}>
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
                        <form onSubmit={(e) => void registrarAcuerdo(e)} className="form-grid">
                          {cuotas.map((c, i) => (
                            <div className="form-grid-3" style={{ alignItems: 'end' }} key={i}>
                              <label className="crud-field">
                                Monto cuota {i + 1}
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
                  </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Panel 4: Historial de comprobantes y recibos */}
            <section className="collapse-panel" data-open={openSection === 'historial'}>
              <button
                type="button"
                className="collapse-trigger"
                aria-expanded={openSection === 'historial'}
                onClick={() => toggleSection('historial')}
              >
                <span className="collapse-trigger-title">
                  <i className="pi pi-history" aria-hidden="true" />
                  Historial de comprobantes y recibos
                </span>
                <span className="collapse-trigger-meta">
                  <span className="collapse-summary">{historial.length} comprobantes</span>
                  <i className="pi pi-chevron-down collapse-chevron" aria-hidden="true" />
                </span>
              </button>

              <div className="collapse-content" aria-hidden={openSection !== 'historial'}>
                <div className="collapse-content-inner">
                  <div className="collapse-body form-grid">
                  {historial.length ? (
                    <>
                      <TableFilters table={historialTable} placeholder="Buscar recibo o referencia…" />
                      <div className="table-stage">
                        <div className="crud-table-scroll">
                          <table className="admin-records">
                            <thead>
                              <tr>
                                <th scope="col">Fecha</th>
                                <th scope="col">Recibo</th>
                                <th scope="col">Referencia</th>
                                <th scope="col">Forma</th>
                                <th scope="col">Monto</th>
                                <th scope="col">Estado</th>
                                <th scope="col" className="table-actions">
                                  Acciones
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {historialTable.rows.length ? (
                                historialTable.rows.map((p) => (
                                  <tr key={p.id}>
                                    <td>{p.payment_date}</td>
                                    <td>{p.official_receipt_number ? <code>{p.official_receipt_number}</code> : '—'}</td>
                                    <td>
                                      <code>{p.reference_number}</code>
                                    </td>
                                    <td>{p.payment_method || 'TRANSFERENCIA'}</td>
                                    <td>${Number(p.amount).toFixed(2)}</td>
                                    <td>
                                      <span
                                        className={`status-badge ${p.anulada ? 'danger' : p.status === 'APROBADO' ? 'success' : 'primary'}`}
                                        title={p.motivo_anulacion || ''}
                                      >
                                        {p.anulada ? 'ANULADO' : p.status}
                                      </span>
                                    </td>
                                    <td className="table-actions">
                                      <div className="role-actions">
                                        {!p.anulada && p.status === 'APROBADO' && (
                                          <button
                                            type="button"
                                            className="button compact"
                                            onClick={() =>
                                              openPrintDocument({
                                                conjuntoNombre: user?.activeConjunto?.nombre || 'Conjunto Habitacional',
                                                conjuntoCodigo: user?.activeConjunto?.codigo,
                                                documentType: 'RECIBO DE PAGO',
                                                title: `Recibo Oficial de Pago — Vivienda ${codigoActual}`,
                                                subtitle: 'Comprobante oficial de recaudación de expensas',
                                                documentCode: p.official_receipt_number || `REC-${p.id}`,
                                                issuedBy: user?.username,
                                                kpis: [
                                                  { label: 'Valor pagado', value: formatCurrency(p.amount), tone: 'success' },
                                                  { label: 'Forma de pago', value: p.payment_method || 'TRANSFERENCIA', tone: 'primary' },
                                                  { label: 'Estado', value: 'APROBADO', tone: 'success' },
                                                ],
                                                metadata: [
                                                  ['Número de recibo', p.official_receipt_number || `REC-${p.id}`],
                                                  ['Vivienda', codigoActual],
                                                  ['Período', p.period || 'Distribución de cartera'],
                                                  ['Fecha de pago', p.payment_date],
                                                  ['Referencia bancaria', p.reference_number || '—'],
                                                  ['Forma de pago', p.payment_method || 'TRANSFERENCIA'],
                                                ],
                                                signatures: [
                                                  { role: 'Tesorería / Recaudación', name: user?.username },
                                                  { role: 'Copropietario / Residente' },
                                                ],
                                                copyLabel: 'Corte aquí · Copia — Administración',
                                                footerNote: 'Recibo oficial emitido en original para el residente y copia para archivo de administración.',
                                              })
                                            }
                                          >
                                            <i className="pi pi-print" aria-hidden="true" />
                                            Recibo
                                          </button>
                                        )}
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
                                      </div>
                                    </td>
                                  </tr>
                                ))
                              ) : (
                                <tr>
                                  <td colSpan={7} className="table-empty-cell">
                                    No hay comprobantes que coincidan con la búsqueda.
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                      <TablePagination table={historialTable} />
                    </>
                  ) : (
                    <p style={{ margin: 0 }}>No hay comprobantes para esta vivienda.</p>
                  )}
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </section>
  );
}
