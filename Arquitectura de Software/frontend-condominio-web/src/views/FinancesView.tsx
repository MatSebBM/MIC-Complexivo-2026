import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { PresupuestoGestion } from '../components/PresupuestoGestion';
import { InformesGestion } from '../components/InformesGestion';
import { CarteraGestion } from '../components/CarteraGestion';

interface FinancialSummary {
  totalCollected: number;
  totalPending: number;
  totalOverdue: number;
  totalExpenses: number;
  reserveFundBalance: number | null;
  pendingValidationCount: number;
}

interface Alicuota {
  id: number;
  unitId: number;
  unitCode: string;
  residentId: number;
  residentName: string;
  period: string;
  type: string;
  issueDate: string;
  dueDate: string;
  baseAmount: number;
  lateFee: number;
  totalAmount: number;
  status: 'PENDIENTE' | 'PAGADO' | 'VENCIDO';
}

interface PaymentProof {
  id: number;
  alicuota: Alicuota;
  residentName: string;
  amount: number;
  referenceNumber: string;
  bankName: string;
  proofFileUrl: string;
  paymentDate: string;
  status: 'PENDIENTE_VALIDACION' | 'APROBADO' | 'RECHAZADO';
  officialReceiptNumber?: string;
  rejectionReason?: string;
  reviewedBy?: string;
}

interface Expense {
  id: number;
  description: string;
  category: string;
  amount: number;
  supplier: string;
  invoiceNumber: string;
  expenseDate: string;
  authorizedBy: string;
  approvalStatus: 'PENDIENTE' | 'APROBADO' | 'RECHAZADO';
  requiredApprovalRole?: string;
  expenseNumber?: string;
  checkNumber?: string;
  paymentMethod?: string;
  rubroId?: number;
  approvedBy?: string;
  presidentSignedBy?: string;
  treasurerOrAdminSignedBy?: string;
}
interface ViviendaCatastro { id: string; codigo: string; activa: boolean }
interface RubroFinanciero { id: number; codigo: string; nombre: string; tipo: string; activo: boolean }

export const FinancesView: React.FC = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const activeTab: 'validations' | 'obligations' | 'expenses' | 'budget' | 'reports' = ['obligations', 'expenses', 'budget', 'reports'].includes(requestedTab || '') ? requestedTab as 'obligations' | 'expenses' | 'budget' | 'reports' : 'validations';
  const setActiveTab = (tab: 'validations' | 'obligations' | 'expenses' | 'budget' | 'reports') => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next);
  };
  const [summary, setSummary] = useState<FinancialSummary | null>(null);
  const [alicuotas, setAlicuotas] = useState<Alicuota[]>([]);
  const [payments, setPayments] = useState<PaymentProof[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [budgets, setBudgets] = useState<Record<string, unknown>[]>([]);
  const [viviendas, setViviendas] = useState<ViviendaCatastro[]>([]);
  const [rubros, setRubros] = useState<RubroFinanciero[]>([]);
  const [periodicReport, setPeriodicReport] = useState<Record<string, number> | null>(null);
  const [datosIncompletos, setDatosIncompletos] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [gastosDesde, setGastosDesde] = useState('');
  const [gastosHasta, setGastosHasta] = useState('');
  const [gastosRubro, setGastosRubro] = useState('');

  // Modal Rechazo
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [selectedPaymentId, setSelectedPaymentId] = useState<number | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  // Modal Nueva Alícuota
  const [createAliModalOpen, setCreateAliModalOpen] = useState(false);
  const [newAli, setNewAli] = useState({
    viviendaId: '',
    unitId: 0,
    unitCode: '',
    residentName: '',
    period: new Date().toISOString().slice(0, 7),
    dueDate: '',
    baseAmount: 0
  });

  // Modal Nuevo Gasto
  const [createExpenseModalOpen, setCreateExpenseModalOpen] = useState(false);
  const [newExpense, setNewExpense] = useState({
    description: '',
    category: 'MANTENIMIENTO',
    amount: 100.00,
    supplier: '',
    invoiceNumber: '',
    paymentMethod: 'TRANSFERENCIA',
    rubroId: ''
  });

  useEffect(() => {
    if (requestedTab === activeTab) return;
    const next = new URLSearchParams(searchParams);
    next.set('tab', activeTab);
    setSearchParams(next, { replace: true });
  }, [activeTab, requestedTab, searchParams, setSearchParams]);

  const fetchData = async (showLoading = true) => {
    if (showLoading) setLoading(true);
    try {
      const [sumRes, aliRes, payRes, expRes, budgetRes, reportRes, integrityRes, viviendaRes, rubroRes] = await Promise.all([
        apiClient.get('/finances/summary'),
        apiClient.get('/alicuotas'),
        apiClient.get('/payments'),
        apiClient.get('/expenses'),
        apiClient.get('/sprint2/presupuestos'),
        apiClient.get('/sprint2/reportes/periodico', { params: { desde: `${new Date().getFullYear()}-01-01`, hasta: `${new Date().getFullYear()}-12-31` } }),
        apiClient.get<{ obligacionesSinIdentificar: boolean }>('/sprint2/integridad'),
        apiClient.get<ViviendaCatastro[]>('/catastro/viviendas'),
        apiClient.get<RubroFinanciero[]>('/sprint2/rubros'),
      ]);
      setSummary(sumRes.data);
      setAlicuotas(aliRes.data);
      setPayments(payRes.data);
      setExpenses(expRes.data);
      setBudgets(budgetRes.data);
      setPeriodicReport(reportRes.data);
      setDatosIncompletos(integrityRes.data.obligacionesSinIdentificar);
      setViviendas(viviendaRes.data.filter(v => v.activa));
      setRubros(rubroRes.data.filter(r => ['EGRESO', 'FONDO_RESERVA'].includes(r.tipo)));
      setActionError(null);
    } catch {
      setActionError('Error al sincronizar datos financieros');
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleApplyLateFees = async () => {
    if (!window.confirm('¿Desea aplicar la mora configurada para este conjunto a todas las alícuotas vencidas impagas?')) {
      return;
    }
    try {
      const res = await apiClient.post('/alicuotas/apply-late-fees');
      setActionSuccess(res.data.message || 'Mora configurada aplicada correctamente');
      fetchData();
    } catch {
      setActionError('No se pudo aplicar la mora estatutaria');
    }
  };

  const handleApprovePayment = async (paymentId: number) => {
    try {
      await apiClient.post(`/payments/${paymentId}/review`, {
        approved: true,
        reviewerName: user?.username || 'Administrador',
      });
      setActionSuccess('Pago validado y aprobado exitosamente. Se emitió el Recibo Oficial.');
      fetchData();
    } catch {
      setActionError('Error al aprobar el pago');
    }
  };

  const handleOpenRejectModal = (paymentId: number) => {
    setSelectedPaymentId(paymentId);
    setRejectionReason('');
    setRejectModalOpen(true);
  };

  const handleConfirmReject = async () => {
    if (!selectedPaymentId || !rejectionReason.trim()) return;
    try {
      await apiClient.post(`/payments/${selectedPaymentId}/review`, {
        approved: false,
        rejectionReason: rejectionReason.trim(),
        reviewerName: user?.username || 'Administrador',
      });
      setActionSuccess('Comprobante rechazado. Se notificó al residente con el motivo ingresado.');
      setRejectModalOpen(false);
      fetchData();
    } catch {
      setActionError('Error al rechazar el comprobante');
    }
  };

  const handleCreateAlicuota = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post('/alicuotas', newAli);
      setActionSuccess('Alícuota generada exitosamente');
      setCreateAliModalOpen(false);
      fetchData();
    } catch {
      setActionError('Error al generar la alícuota');
    }
  };

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post('/expenses', {
        ...newExpense, rubroId: Number(newExpense.rubroId),
        authorizedBy: user?.username || 'Administrador',
      });
      setActionSuccess('Gasto registrado exitosamente');
      setCreateExpenseModalOpen(false);
      fetchData();
    } catch {
      setActionError('Error al registrar el gasto');
    }
  };

  const imprimirEgreso = (expense: Expense) => {
    const ventana = window.open('', '_blank', 'width=750,height=700');
    if (!ventana) { setActionError('Permita ventanas emergentes para imprimir el comprobante.'); return; }
    ventana.document.title = `Comprobante ${expense.expenseNumber || expense.id}`;
    const encabezado = ventana.document.createElement('h1');
    encabezado.textContent = 'Comprobante de egreso'; ventana.document.body.appendChild(encabezado);
    const datos: Array<[string, string]> = [
      ['Conjunto', user?.activeConjunto?.nombre || ''], ['Número', expense.expenseNumber || 'Sin número'],
      ['Fecha', expense.expenseDate], ['Concepto', expense.description], ['Proveedor', expense.supplier],
      ['Factura', expense.invoiceNumber || 'Sin factura'], ['Forma de pago', expense.paymentMethod || 'No indicada'],
      ['Monto', `$${Number(expense.amount).toFixed(2)}`], ['Estado', expense.approvalStatus],
      ['Aprobado por', expense.approvedBy || 'Pendiente'], ['Firma de presidencia', expense.presidentSignedBy || 'Pendiente'],
      ['Firma de tesorería o administración', expense.treasurerOrAdminSignedBy || 'Pendiente'],
    ];
    const lista = ventana.document.createElement('dl');
    for (const [etiqueta, valor] of datos) { const dt = ventana.document.createElement('dt'); const dd = ventana.document.createElement('dd'); dt.textContent = etiqueta; dd.textContent = valor; lista.append(dt, dd); }
    ventana.document.body.appendChild(lista); ventana.document.close(); ventana.focus(); ventana.print();
  };

  const gastosFiltrados = expenses.filter(e => (!gastosDesde || e.expenseDate >= gastosDesde) && (!gastosHasta || e.expenseDate <= gastosHasta) && (!gastosRubro || String(e.rubroId) === gastosRubro));

  const handleApproveExpense = async (expenseId: number) => {
    try {
      await apiClient.post(`/expenses/${expenseId}/approve`, { comment: 'Aprobación registrada desde el módulo financiero' });
      setActionSuccess('Egreso aprobado; todavía requiere las firmas conjuntas configuradas.');
      fetchData();
    } catch { setActionError('El egreso requiere el cargo autorizado por la configuración.'); }
  };

  const handleSignExpense = async (expenseId: number) => {
    try {
      await apiClient.post(`/expenses/${expenseId}/sign`, { signer: user?.username || 'Usuario autorizado' });
      setActionSuccess('Firma registrada en el egreso.');
      fetchData();
    } catch { setActionError('No se pudo registrar la firma del egreso.'); }
  };

  return (
    <div className="container-fluid p-0">
      {/* Encabezado con Iconos de Bootstrap */}
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center mb-4 gap-3 bg-white p-3 rounded-3 border shadow-xs">
        <div>
          <div className="d-flex align-items-center gap-2 mb-1">
            <span className="badge bg-primary-subtle text-primary border border-primary-subtle p-1.5 rounded-2">
              <i className="bi bi-wallet2 fs-5"></i>
            </span>
            <h2 className="h4 fw-bold mb-0 text-dark">Gestión Financiera & Alícuotas</h2>
          </div>
          <p className="text-secondary small mb-0">
            Consulta las cuotas, pagos y gastos del conjunto.
          </p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <button
            onClick={handleApplyLateFees}
            className="btn btn-outline-warning btn-sm fw-medium d-flex align-items-center gap-1.5"
            type="button"
          >
            <i className="bi bi-percent"></i>
            <span>Aplicar mora configurada</span>
          </button>
          {user?.roles.includes('ADMIN') && <button
            onClick={() => setCreateAliModalOpen(true)}
            className="btn btn-primary btn-sm fw-medium d-flex align-items-center gap-1.5"
            type="button"
          >
            <i className="bi bi-plus-circle"></i>
            <span>Nueva Alícuota</span>
          </button>}
          <button
            onClick={() => { setCreateExpenseModalOpen(true); void apiClient.get<RubroFinanciero[]>('/sprint2/rubros').then(({ data }) => setRubros(data.filter(r => ['EGRESO', 'FONDO_RESERVA'].includes(r.tipo)))).catch(() => setActionError('No se pudo cargar el catálogo de rubros.')); }}
            className="btn btn-outline-danger btn-sm fw-medium d-flex align-items-center gap-1.5"
            type="button"
          >
            <i className="bi bi-receipt"></i>
            <span>Registrar Gasto</span>
          </button>
        </div>
      </div>

      {/* Alertas */}
      {datosIncompletos && <div className="alert alert-warning" role="status">Existen obligaciones heredadas sin conjunto o vivienda verificados. Los totales pueden estar incompletos y no certifican que una vivienda esté al día.</div>}
      {actionSuccess && (
        <div className="alert alert-success alert-dismissible fade show small py-2.5 px-3 mb-3 d-flex align-items-center gap-2 border-0 shadow-xs" role="alert">
          <i className="bi bi-check-circle-fill text-success fs-5"></i>
          <span className="flex-grow-1">{actionSuccess}</span>
          <button type="button" className="btn-close py-2" onClick={() => setActionSuccess(null)}></button>
        </div>
      )}
      {actionError && (
        <div className="alert alert-danger alert-dismissible fade show small py-2.5 px-3 mb-3 d-flex align-items-center gap-2 border-0 shadow-xs" role="alert">
          <i className="bi bi-exclamation-triangle-fill text-danger fs-5"></i>
          <span className="flex-grow-1">{actionError}</span>
          <button type="button" className="btn-close py-2" onClick={() => setActionError(null)}></button>
        </div>
      )}

      {/* Tarjetas KPI con Iconos Bootstrap */}
      {summary && (
        <div className="row g-3 mb-4">
          <div className="col-12 col-sm-6 col-xl-3">
            <div className="card shadow-xs border-0 border-start border-success border-4 h-100">
              <div className="card-body p-3 d-flex align-items-center justify-content-between">
                <div>
                  <span className="text-secondary small text-uppercase fw-semibold d-block">Recaudación Cobrada</span>
                  <span className="fs-4 fw-bold text-success">${summary.totalCollected.toFixed(2)}</span>
                </div>
                <div className="bg-success-subtle text-success p-2.5 rounded-3 d-flex align-items-center justify-content-center">
                  <i className="bi bi-cash-stack fs-3"></i>
                </div>
              </div>
            </div>
          </div>
          <div className="col-12 col-sm-6 col-xl-3">
            <div className="card shadow-xs border-0 border-start border-danger border-4 h-100">
              <div className="card-body p-3 d-flex align-items-center justify-content-between">
                <div>
                  <span className="text-secondary small text-uppercase fw-semibold d-block">Cartera Vencida (Mora)</span>
                  <span className="fs-4 fw-bold text-danger">${summary.totalOverdue.toFixed(2)}</span>
                </div>
                <div className="bg-danger-subtle text-danger p-2.5 rounded-3 d-flex align-items-center justify-content-center">
                  <i className="bi bi-exclamation-octagon fs-3"></i>
                </div>
              </div>
            </div>
          </div>
          <div className="col-12 col-sm-6 col-xl-3">
            <div className="card shadow-xs border-0 border-start border-warning border-4 h-100">
              <div className="card-body p-3 d-flex align-items-center justify-content-between">
                <div>
                  <span className="text-secondary small text-uppercase fw-semibold d-block">Por Validar en Banco</span>
                  <span className="fs-4 fw-bold text-warning">{summary.pendingValidationCount} pagos</span>
                </div>
                <div className="bg-warning-subtle text-warning p-2.5 rounded-3 d-flex align-items-center justify-content-center">
                  <i className="bi bi-hourglass-split fs-3"></i>
                </div>
              </div>
            </div>
          </div>
          <div className="col-12 col-sm-6 col-xl-3">
            <div className="card shadow-xs border-0 border-start border-primary border-4 h-100">
              <div className="card-body p-3 d-flex align-items-center justify-content-between">
                <div>
                  <span className="text-secondary small text-uppercase fw-semibold d-block">Fondo de Reserva Neto</span>
                  <span className="fs-4 fw-bold text-primary">{summary.reserveFundBalance == null ? 'No disponible' : `$${summary.reserveFundBalance.toFixed(2)}`}</span>
                  {summary.reserveFundBalance == null && <small className="text-secondary d-block">Hay movimientos históricos que requieren conciliación.</small>}
                </div>
                <div className="bg-primary-subtle text-primary p-2.5 rounded-3 d-flex align-items-center justify-content-center">
                  <i className="bi bi-safe2 fs-3"></i>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pestañas de Navegación con Iconos */}
      <ul
        className="nav nav-pills mb-4 bg-white p-1.5 rounded-3 border shadow-xs gap-1"
        role="tablist"
        aria-label="Secciones financieras"
        onKeyDown={(event) => {
          if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          const tabs = ['validations', 'obligations', 'expenses', 'budget', 'reports'] as const;
          const index = tabs.indexOf(activeTab);
          const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
          setActiveTab(tabs[nextIndex]);
          (event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex])?.focus();
        }}
      >
        <li className="nav-item">
          <button
            className={`nav-link small fw-semibold d-flex align-items-center gap-2 ${
              activeTab === 'validations' ? 'active bg-primary text-white' : 'text-secondary'
            }`}
            onClick={() => setActiveTab('validations')}
            type="button"
            role="tab"
            id="finance-validations-tab"
            aria-selected={activeTab === 'validations'}
            aria-controls="finance-validations-panel"
            tabIndex={activeTab === 'validations' ? 0 : -1}
          >
            <i className="bi bi-shield-check"></i>
            <span>Bandeja de Validación de Pagos</span>
            {summary && summary.pendingValidationCount > 0 && (
              <span className="badge bg-danger ms-1">{summary.pendingValidationCount}</span>
            )}
          </button>
        </li>
        <li className="nav-item">
          <button className={`nav-link small fw-semibold d-flex align-items-center gap-2 ${activeTab === 'budget' ? 'active bg-primary text-white' : 'text-secondary'}`} onClick={() => setActiveTab('budget')} type="button" role="tab" aria-selected={activeTab === 'budget'}>
            <i className="bi bi-clipboard2-data"></i><span>Presupuesto y rubros ({budgets.length})</span>
          </button>
        </li>
        <li className="nav-item">
          <button className={`nav-link small fw-semibold d-flex align-items-center gap-2 ${activeTab === 'reports' ? 'active bg-primary text-white' : 'text-secondary'}`} onClick={() => setActiveTab('reports')} type="button" role="tab" aria-selected={activeTab === 'reports'}>
            <i className="bi bi-bar-chart-line"></i><span>Informes económicos</span>
          </button>
        </li>
        <li className="nav-item">
          <button
            className={`nav-link small fw-semibold d-flex align-items-center gap-2 ${
              activeTab === 'obligations' ? 'active bg-primary text-white' : 'text-secondary'
            }`}
            onClick={() => setActiveTab('obligations')}
            type="button"
            role="tab"
            id="finance-obligations-tab"
            aria-selected={activeTab === 'obligations'}
            aria-controls="finance-obligations-panel"
            tabIndex={activeTab === 'obligations' ? 0 : -1}
          >
            <i className="bi bi-file-earmark-spreadsheet"></i>
            <span>Padrón de Alícuotas ({alicuotas.length})</span>
          </button>
        </li>
        <li className="nav-item">
          <button
            className={`nav-link small fw-semibold d-flex align-items-center gap-2 ${
              activeTab === 'expenses' ? 'active bg-primary text-white' : 'text-secondary'
            }`}
            onClick={() => setActiveTab('expenses')}
            type="button"
            role="tab"
            id="finance-expenses-tab"
            aria-selected={activeTab === 'expenses'}
            aria-controls="finance-expenses-panel"
            tabIndex={activeTab === 'expenses' ? 0 : -1}
          >
            <i className="bi bi-receipt-cutoff"></i>
            <span>Egresos & Proveedores ({expenses.length})</span>
          </button>
        </li>
      </ul>

      {/* Contenido según pestaña */}
      {loading ? (
        <div className="text-center py-5 bg-white rounded-3 border">
          <div className="spinner-border text-primary" role="status"></div>
          <p className="text-secondary small mt-2">Sincronizando...</p>
        </div>
      ) : (
        <>
          {/* PESTAÑA 1: VALIDACIÓN DE PAGOS */}
          {activeTab === 'validations' && (
            <div id="finance-validations-panel" role="tabpanel" aria-labelledby="finance-validations-tab" className="card shadow-xs border-0 rounded-3">
              <div className="card-header bg-white py-3 border-bottom d-flex align-items-center justify-content-between">
                <div>
                  <h6 className="card-title mb-0 fw-bold d-flex align-items-center gap-2">
                    <i className="bi bi-bank text-primary"></i>
                    <span>Comprobantes Bancarios Pendientes de Cotejo</span>
                  </h6>
                  <small className="text-secondary">
                    Confirma cada pago después de verificar su recepción.
                  </small>
                </div>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light small text-uppercase">
                      <tr>
                        <th><i className="bi bi-calendar-event me-1"></i> Fecha</th>
                        <th><i className="bi bi-house me-1"></i> Vivienda</th>
                        <th><i className="bi bi-person me-1"></i> Residente</th>
                        <th><i className="bi bi-bank2 me-1"></i> Banco</th>
                        <th><i className="bi bi-hash me-1"></i> N° Comprobante</th>
                        <th><i className="bi bi-currency-dollar me-1"></i> Monto</th>
                        <th><i className="bi bi-flag me-1"></i> Estado</th>
                        <th className="text-end"><i className="bi bi-gear me-1"></i> Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="small">
                      {payments.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="text-center py-5 text-secondary">
                            <i className="bi bi-inbox fs-3 d-block mb-1 text-muted"></i>
                            No existen comprobantes bancarios registrados.
                          </td>
                        </tr>
                      ) : (
                        payments.map((p) => (
                          <tr key={p.id}>
                            <td>{p.paymentDate}</td>
                            <td>
                              <span className="badge bg-light text-dark border">
                                <i className="bi bi-geo-alt me-1 text-primary"></i>
                                {p.alicuota?.unitCode}
                              </span>
                            </td>
                            <td className="fw-medium">{p.residentName}</td>
                            <td>{p.bankName}</td>
                            <td>
                              <code className="text-dark fw-bold bg-light px-2 py-1 rounded border">
                                {p.referenceNumber}
                              </code>
                            </td>
                            <td className="fw-bold">${p.amount.toFixed(2)}</td>
                            <td>
                              {p.status === 'PENDIENTE_VALIDACION' && (
                                <span className="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle">
                                  <i className="bi bi-clock-history me-1"></i>
                                  Pendiente Validación
                                </span>
                              )}
                              {p.status === 'APROBADO' && (
                                <span className="badge bg-success-subtle text-success border border-success-subtle">
                                  <i className="bi bi-check-circle me-1"></i>
                                  Aprobado ({p.officialReceiptNumber})
                                </span>
                              )}
                              {p.status === 'RECHAZADO' && (
                                <span className="badge bg-danger-subtle text-danger border border-danger-subtle" title={p.rejectionReason}>
                                  <i className="bi bi-x-circle me-1"></i>
                                  Rechazado
                                </span>
                              )}
                            </td>
                            <td className="text-end">
                              {p.status === 'PENDIENTE_VALIDACION' ? (
                                <div className="btn-group btn-group-sm">
                                  <button
                                    onClick={() => handleApprovePayment(p.id)}
                                    className="btn btn-outline-success d-flex align-items-center gap-1"
                                    type="button"
                                    title="Aprobar y emitir recibo oficial"
                                  >
                                    <i className="bi bi-check-lg"></i>
                                    <span>Aprobar</span>
                                  </button>
                                  <button
                                    onClick={() => handleOpenRejectModal(p.id)}
                                    className="btn btn-outline-danger d-flex align-items-center gap-1"
                                    type="button"
                                    title="Rechazar con motivo"
                                  >
                                    <i className="bi bi-x-lg"></i>
                                    <span>Rechazar</span>
                                  </button>
                                </div>
                              ) : (
                                <span className="text-secondary small">
                                  <i className="bi bi-person-check me-1"></i>
                                  {p.reviewedBy}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* PESTAÑA 2: OBLIGACIONES DE ALÍCUOTAS */}
          {activeTab === 'obligations' && (
            <div id="finance-obligations-panel" role="tabpanel" aria-labelledby="finance-obligations-tab" className="card shadow-xs border-0 rounded-3">
              <div className="card-header bg-white py-3 border-bottom d-flex justify-content-between align-items-center">
                <h6 className="card-title mb-0 fw-bold d-flex align-items-center gap-2">
                  <i className="bi bi-card-checklist text-primary"></i>
                  <span>Padrón de Alícuotas Emitidas</span>
                </h6>
                <small className="text-secondary">El vencimiento y la mora dependen de la configuración del conjunto.</small>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light small text-uppercase">
                      <tr>
                        <th><i className="bi bi-calendar3 me-1"></i> Periodo</th>
                        <th><i className="bi bi-house me-1"></i> Vivienda</th>
                        <th><i className="bi bi-person me-1"></i> Residente</th>
                        <th><i className="bi bi-calendar-x me-1"></i> Vencimiento</th>
                        <th>Monto Base</th>
                        <th>Recargo por mora</th>
                        <th>Total</th>
                        <th>Estado</th>
                      </tr>
                    </thead>
                    <tbody className="small">
                      {alicuotas.map((a) => (
                        <tr key={a.id}>
                          <td className="fw-bold">{a.period}</td>
                          <td>
                            <span className="badge bg-light text-dark border">{a.unitCode}</span>
                          </td>
                          <td>{a.residentName}</td>
                          <td>{a.dueDate}</td>
                          <td>${a.baseAmount.toFixed(2)}</td>
                          <td className={a.lateFee > 0 ? 'text-danger fw-bold' : 'text-secondary'}>
                            ${a.lateFee.toFixed(2)}
                          </td>
                          <td className="fw-bold fs-6">${a.totalAmount.toFixed(2)}</td>
                          <td>
                            {a.status === 'PAGADO' && (
                              <span className="badge bg-success-subtle text-success border border-success-subtle">
                                <i className="bi bi-check-circle-fill me-1"></i> Pagado
                              </span>
                            )}
                            {a.status === 'PENDIENTE' && (
                              <span className="badge bg-primary-subtle text-primary border border-primary-subtle">
                                <i className="bi bi-hourglass me-1"></i> Pendiente
                              </span>
                            )}
                            {a.status === 'VENCIDO' && (
                              <span className="badge bg-danger-subtle text-danger border border-danger-subtle">
                                <i className="bi bi-exclamation-octagon-fill me-1"></i> Vencido
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <CarteraGestion viviendas={viviendas} onChange={() => void fetchData(false)} />
            </div>
          )}

          {/* PESTAÑA 3: EGRESOS Y PROVEEDORES */}
          {activeTab === 'expenses' && (
            <div id="finance-expenses-panel" role="tabpanel" aria-labelledby="finance-expenses-tab" className="card shadow-xs border-0 rounded-3">
              <div className="card-header bg-white py-3 border-bottom">
                <h6 className="card-title mb-0 fw-bold d-flex align-items-center gap-2">
                  <i className="bi bi-journal-text text-danger"></i>
                  <span>Registro de Egresos y Caja Chica</span>
                </h6>
              </div>
              <div className="row g-2 p-3 align-items-end"><label className="col-md-3">Desde<input className="form-control form-control-sm" type="date" value={gastosDesde} onChange={e => setGastosDesde(e.target.value)} /></label><label className="col-md-3">Hasta<input className="form-control form-control-sm" type="date" min={gastosDesde || undefined} value={gastosHasta} onChange={e => setGastosHasta(e.target.value)} /></label><label className="col-md-3">Rubro<select className="form-select form-select-sm" value={gastosRubro} onChange={e => setGastosRubro(e.target.value)}><option value="">Todos</option>{rubros.map(r => <option key={r.id} value={r.id}>{r.codigo} · {r.nombre}</option>)}</select></label><div className="col-md-3 fw-semibold">Total mostrado (todos los estados): ${gastosFiltrados.reduce((total, item) => total + Number(item.amount), 0).toFixed(2)}</div></div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light small text-uppercase">
                      <tr>
                        <th>Fecha</th>
                        <th>Descripción</th>
                        <th>Categoría</th>
                        <th>Proveedor</th>
                        <th>N° Factura / Egreso</th>
                        <th>Monto</th>
                        <th>Estado / Firmas</th>
                        <th>Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="small">
                      {gastosFiltrados.map((e) => (
                        <tr key={e.id}>
                          <td>{e.expenseDate}</td>
                          <td className="fw-medium">{e.description}</td>
                          <td>
                            <span className="badge bg-secondary-subtle text-secondary-emphasis border">
                              {e.category}
                            </span>
                          </td>
                          <td>{e.supplier}</td>
                          <td><code>{e.invoiceNumber || 'S/N'}</code><br /><small>{e.expenseNumber || 'sin número'}</small></td>
                          <td className="fw-bold text-danger">-${e.amount.toFixed(2)}</td>
                          <td className="text-secondary"><span className={`badge ${e.approvalStatus === 'APROBADO' ? 'bg-success' : 'bg-warning text-dark'}`}>{e.approvalStatus}</span><br /><small>{e.requiredApprovalRole || 'Pendiente de cargo'}</small></td>
                          <td className="text-nowrap">
                            {e.approvalStatus === 'PENDIENTE' && <><button type="button" className="btn btn-sm btn-outline-primary me-1" onClick={() => handleApproveExpense(e.id)}>Aprobar</button><button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => handleSignExpense(e.id)}>Firmar</button></>}
                            <button type="button" className="btn btn-sm btn-outline-dark ms-1" onClick={() => imprimirEgreso(e)}>Reimprimir</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
          {activeTab === 'budget' && (
            <div className="card shadow-xs border-0 rounded-3">
              <div className="card-header bg-white py-3"><h6 className="mb-0 fw-bold">Presupuesto anual y catálogo de rubros</h6></div>
              <div className="card-body">
                {budgets.length === 0 ? <p className="text-secondary small mb-0">No hay un presupuesto vigente registrado.</p> : budgets.map((budget) => <div className="border rounded p-3 mb-2" key={String(budget.id)}><div className="fw-semibold">Año {String(budget.anio)} · ${Number(budget.monto_aprobado || 0).toFixed(2)}</div><small className="text-secondary">Acta: {String(budget.acta_aprobacion || '—')}</small></div>)}
                <PresupuestoGestion key={user?.activeConjunto?.id} />
              </div>
            </div>
          )}
          {activeTab === 'reports' && (
            <div className="card shadow-xs border-0 rounded-3">
              <div className="card-header bg-white py-3"><h6 className="mb-0 fw-bold">Informe económico del año en curso</h6></div>
              <div className="card-body">{periodicReport ? <div className="row g-3 small"><div className="col-md-3"><span className="text-secondary d-block">Ingresos</span><strong>${Number(periodicReport.ingresos).toFixed(2)}</strong></div><div className="col-md-3"><span className="text-secondary d-block">Pagos de expensas</span><strong>${Number(periodicReport.pagosExpensas).toFixed(2)}</strong></div><div className="col-md-3"><span className="text-secondary d-block">Egresos aprobados</span><strong className="text-danger">${Number(periodicReport.egresosAprobados).toFixed(2)}</strong></div><div className="col-md-3"><span className="text-secondary d-block">Cartera</span><strong className="text-warning">${Number(periodicReport.cartera).toFixed(2)}</strong></div></div> : <p className="text-secondary">Resumen no disponible.</p>}<InformesGestion key={user?.activeConjunto?.id} /></div>
            </div>
          )}
        </>
      )}

      {/* Modal Rechazar Comprobante */}
      {rejectModalOpen && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow-lg border-0">
              <div className="modal-header border-bottom">
                <h5 className="modal-title fs-6 fw-bold d-flex align-items-center gap-2 text-danger">
                  <i className="bi bi-x-circle-fill"></i>
                  <span>Rechazar Comprobante Bancario</span>
                </h5>
                <button type="button" className="btn-close" onClick={() => setRejectModalOpen(false)}></button>
              </div>
              <div className="modal-body">
                <p className="text-secondary small mb-2">
                  Indique el motivo por el cual no se valida la transacción (ej. monto no acreditado en cuenta corriente, imagen ilegible, referencia duplicada):
                </p>
                <textarea
                  className="form-control form-control-sm"
                  rows={3}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Escriba el motivo aquí..."
                ></textarea>
              </div>
              <div className="modal-footer border-top">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRejectModalOpen(false)}>
                  Cancelar
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm d-flex align-items-center gap-1.5"
                  disabled={!rejectionReason.trim()}
                  onClick={handleConfirmReject}
                >
                  <i className="bi bi-x-lg"></i>
                  <span>Confirmar Rechazo</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Nueva Alícuota */}
      {createAliModalOpen && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow-lg border-0">
              <form onSubmit={handleCreateAlicuota}>
                <div className="modal-header border-bottom">
                  <h5 className="modal-title fs-6 fw-bold d-flex align-items-center gap-2 text-primary">
                    <i className="bi bi-plus-circle-fill"></i>
                    <span>Generar Nueva Alícuota</span>
                  </h5>
                  <button type="button" className="btn-close" onClick={() => setCreateAliModalOpen(false)}></button>
                </div>
                <div className="modal-body">
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Vivienda del catastro</label>
                    <div className="input-group input-group-sm">
                      <span className="input-group-text"><i className="bi bi-house"></i></span>
                      <select className="form-select" value={newAli.viviendaId} required onChange={(e) => {
                        const vivienda = viviendas.find(v => v.id === e.target.value);
                        setNewAli({ ...newAli, viviendaId: e.target.value, unitCode: vivienda?.codigo || '' });
                      }}><option value="">Seleccione una vivienda</option>{viviendas.map(v => <option key={v.id} value={v.id}>{v.codigo}</option>)}</select>
                    </div>
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Nombre del Residente</label>
                    <div className="input-group input-group-sm">
                      <span className="input-group-text"><i className="bi bi-person"></i></span>
                      <input
                        type="text"
                        className="form-control"
                        value={newAli.residentName}
                        onChange={(e) => setNewAli({ ...newAli, residentName: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Periodo (Año-Mes)</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={newAli.period}
                        onChange={(e) => setNewAli({ ...newAli, period: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Fecha de Vencimiento</label>
                      <input
                        type="date"
                        className="form-control form-control-sm"
                        value={newAli.dueDate}
                        onChange={(e) => setNewAli({ ...newAli, dueDate: e.target.value })}
                        required
                      />
                    </div>
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Monto Base ($ USD)</label>
                    <div className="input-group input-group-sm">
                      <span className="input-group-text"><i className="bi bi-currency-dollar"></i></span>
                      <input
                        type="number"
                        step="0.01"
                        className="form-control"
                        value={newAli.baseAmount}
                        onChange={(e) => setNewAli({ ...newAli, baseAmount: parseFloat(e.target.value) || 0 })}
                        required
                      />
                    </div>
                  </div>
                </div>
                <div className="modal-footer border-top">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setCreateAliModalOpen(false)}>
                    Cancelar
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm d-flex align-items-center gap-1.5">
                    <i className="bi bi-check-lg"></i>
                    <span>Generar Alícuota</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Modal Nuevo Gasto */}
      {createExpenseModalOpen && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow-lg border-0">
              <form onSubmit={handleCreateExpense}>
                <div className="modal-header border-bottom">
                  <h5 className="modal-title fs-6 fw-bold d-flex align-items-center gap-2 text-danger">
                    <i className="bi bi-receipt"></i>
                    <span>Registrar Gasto de Condominio</span>
                  </h5>
                  <button type="button" className="btn-close" onClick={() => setCreateExpenseModalOpen(false)}></button>
                </div>
                <div className="modal-body">
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Descripción del Gasto</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={newExpense.description}
                      onChange={(e) => setNewExpense({ ...newExpense, description: e.target.value })}
                      placeholder="Ej. Insumos de limpieza y garita"
                      required
                    />
                  </div>
                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Categoría</label>
                      <select
                        className="form-select form-select-sm"
                        value={newExpense.category}
                        onChange={(e) => setNewExpense({ ...newExpense, category: e.target.value })}
                      >
                        <option value="MANTENIMIENTO">Mantenimiento</option>
                        <option value="SEGURIDAD">Seguridad</option>
                        <option value="LIMPIEZA">Limpieza</option>
                        <option value="SERVICIOS_BASICOS">Servicios Básicos</option>
                        <option value="ADMINISTRACION">Administración</option>
                        <option value="OTROS">Otros</option>
                      </select>
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Monto ($ USD)</label>
                      <input
                        type="number"
                        step="0.01"
                        className="form-control form-control-sm"
                        value={newExpense.amount}
                        onChange={(e) => setNewExpense({ ...newExpense, amount: parseFloat(e.target.value) || 0 })}
                        required
                      />
                    </div>
                  </div>
                  <label className="form-label w-100">Rubro de egreso<select required className="form-select form-select-sm" value={newExpense.rubroId} onChange={e => setNewExpense({ ...newExpense, rubroId: e.target.value })}><option value="">Seleccione un rubro activo</option>{rubros.filter(r => r.activo).map(r => <option key={r.id} value={r.id}>{r.codigo} · {r.nombre}</option>)}</select></label>
                  <label className="form-label w-100">Forma de pago<select className="form-select form-select-sm" value={newExpense.paymentMethod} onChange={e => setNewExpense({ ...newExpense, paymentMethod: e.target.value })}><option value="TRANSFERENCIA">Transferencia</option><option value="DEPOSITO">Depósito</option><option value="CHEQUE">Cheque</option><option value="EFECTIVO">Efectivo</option></select></label>
                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Proveedor</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={newExpense.supplier}
                        onChange={(e) => setNewExpense({ ...newExpense, supplier: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">N° Factura</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={newExpense.invoiceNumber}
                        onChange={(e) => setNewExpense({ ...newExpense, invoiceNumber: e.target.value })}
                        required
                      />
                    </div>
                  </div>
                </div>
                <div className="modal-footer border-top">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setCreateExpenseModalOpen(false)}>
                    Cancelar
                  </button>
                  <button type="submit" className="btn btn-danger btn-sm d-flex align-items-center gap-1.5">
                    <i className="bi bi-check-lg"></i>
                    <span>Guardar Gasto</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
