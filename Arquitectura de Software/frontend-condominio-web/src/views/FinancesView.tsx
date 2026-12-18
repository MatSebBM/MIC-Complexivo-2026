import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { PresupuestoGestion } from '../components/PresupuestoGestion';
import { InformesGestion } from '../components/InformesGestion';
import { formatCurrency, openPrintDocument } from '../lib/printTemplate';
import { CarteraGestion } from '../components/CarteraGestion';
import { TableFilters, TablePagination, useTableControls } from '../components/TableControls';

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

interface ViviendaCatastro {
  id: string;
  codigo: string;
  activa: boolean;
}
interface RubroFinanciero {
  id: number;
  codigo: string;
  nombre: string;
  tipo: string;
  activo: boolean;
}

type FinanceSection = 'ingresos' | 'egresos' | 'consultas';
type IngresosTab = 'validations' | 'alicuotas' | 'cartera' | 'expensas' | 'otros_ingresos';
type EgresosTab = 'expenses' | 'rubros' | 'presupuesto';
type ActiveFinanceTab = IngresosTab | EgresosTab | 'reports';

export const FinancesView: React.FC<{ section?: FinanceSection }> = ({ section = 'ingresos' }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const requestedAction = searchParams.get('action');
  const returnTo = searchParams.get('returnTo');

  const sectionTabs: Record<FinanceSection, ActiveFinanceTab[]> = {
    ingresos: ['validations', 'alicuotas', 'cartera', 'expensas', 'otros_ingresos'],
    egresos: ['expenses', 'rubros', 'presupuesto'],
    consultas: ['reports'],
  };

  const allowedTabs = sectionTabs[section];
  const activeTab: ActiveFinanceTab = allowedTabs.includes(requestedTab as ActiveFinanceTab)
    ? (requestedTab as ActiveFinanceTab)
    : allowedTabs[0];

  const setActiveTab = (tab: ActiveFinanceTab) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    next.delete('action');
    setSearchParams(next);
  };

  const [summary, setSummary] = useState<FinancialSummary | null>(null);
  const [alicuotas, setAlicuotas] = useState<Alicuota[]>([]);
  const [payments, setPayments] = useState<PaymentProof[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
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

  const alicuotasTable = useTableControls(
    alicuotas,
    (a) => `${a.period} ${a.unitCode} ${a.residentName} ${a.status}`,
    5,
  );

  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [selectedPaymentId, setSelectedPaymentId] = useState<number | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  const [createAliModalOpen, setCreateAliModalOpen] = useState(false);
  const [newAli, setNewAli] = useState({
    viviendaId: '',
    unitId: 0,
    unitCode: '',
    residentName: '',
    period: new Date().toISOString().slice(0, 7),
    dueDate: '',
    baseAmount: 0,
  });

  const [createExpenseModalOpen, setCreateExpenseModalOpen] = useState(false);
  const [newExpense, setNewExpense] = useState({
    description: '',
    category: 'MANTENIMIENTO',
    amount: 100.0,
    supplier: '',
    invoiceNumber: '',
    paymentMethod: 'TRANSFERENCIA',
    rubroId: '',
  });

  useEffect(() => {
    if (requestedAction === 'register') {
      if (section === 'egresos' && activeTab === 'expenses') {
        setCreateExpenseModalOpen(true);
      } else if (section === 'ingresos' && activeTab === 'alicuotas' && user?.roles.includes('ADMIN')) {
        setCreateAliModalOpen(true);
      }
    }
  }, [requestedAction, section, activeTab, user?.roles]);

  useEffect(() => {
    if (requestedTab === activeTab) return;
    const next = new URLSearchParams(searchParams);
    next.set('tab', activeTab);
    setSearchParams(next, { replace: true });
  }, [activeTab, requestedTab, searchParams, setSearchParams]);

  const fetchData = async (showLoading = true) => {
    if (showLoading) setLoading(true);
    try {
      const [sumRes, aliRes, payRes, expRes, reportRes, integrityRes, viviendaRes, rubroRes] =
        await Promise.all([
          apiClient.get('/finances/summary'),
          apiClient.get('/alicuotas'),
          apiClient.get('/payments'),
          apiClient.get('/expenses'),
          apiClient.get('/sprint2/reportes/periodico', {
            params: {
              desde: `${new Date().getFullYear()}-01-01`,
              hasta: `${new Date().getFullYear()}-12-31`,
            },
          }),
          apiClient.get<{ obligacionesSinIdentificar: boolean }>('/sprint2/integridad'),
          apiClient.get<ViviendaCatastro[]>('/catastro/viviendas'),
          apiClient.get<RubroFinanciero[]>('/sprint2/rubros'),
        ]);
      setSummary(sumRes.data);
      setAlicuotas(aliRes.data);
      setPayments(payRes.data);
      setExpenses(expRes.data);
      setPeriodicReport(reportRes.data);
      setDatosIncompletos(integrityRes.data.obligacionesSinIdentificar);
      setViviendas(viviendaRes.data.filter((v) => v.activa));
      setRubros(rubroRes.data.filter((r) => ['EGRESO', 'FONDO_RESERVA'].includes(r.tipo)));
      setActionError(null);
    } catch {
      setActionError('Error al sincronizar datos financieros');
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    void fetchData();
  }, []);

  const handleApplyLateFees = async () => {
    if (
      !window.confirm(
        '¿Desea aplicar la mora configurada para este conjunto a todas las alícuotas vencidas impagas?',
      )
    ) {
      return;
    }
    try {
      const res = await apiClient.post('/alicuotas/apply-late-fees');
      setActionSuccess(res.data.message || 'Mora configurada aplicada correctamente');
      void fetchData();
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
      void fetchData();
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
      void fetchData();
    } catch {
      setActionError('Error al rechazar el comprobante');
    }
  };

  const finishRegistration = () => {
    if (returnTo) {
      navigate(returnTo);
      return;
    }
    if (requestedAction) {
      const next = new URLSearchParams(searchParams);
      next.delete('action');
      setSearchParams(next, { replace: true });
    }
  };

  const handleCreateAlicuota = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post('/alicuotas', newAli);
      setActionSuccess('Alícuota generada exitosamente');
      setCreateAliModalOpen(false);
      await fetchData();
      finishRegistration();
    } catch {
      setActionError('Error al generar la alícuota');
    }
  };

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post('/expenses', {
        ...newExpense,
        rubroId: Number(newExpense.rubroId),
        authorizedBy: user?.username || 'Administrador',
      });
      setActionSuccess('Gasto registrado exitosamente');
      setCreateExpenseModalOpen(false);
      setNewExpense({
        description: '',
        category: 'MANTENIMIENTO',
        amount: 100.0,
        supplier: '',
        invoiceNumber: '',
        paymentMethod: 'TRANSFERENCIA',
        rubroId: '',
      });
      await fetchData();
      finishRegistration();
    } catch {
      setActionError('Error al registrar el gasto');
    }
  };

  const imprimirEgreso = (expense: Expense) => {
    const ok = openPrintDocument({
      conjuntoNombre: user?.activeConjunto?.nombre || 'Conjunto Habitacional',
      conjuntoCodigo: user?.activeConjunto?.codigo,
      documentType: 'COMPROBANTE DE EGRESO',
      title: `Comprobante de Egreso ${expense.expenseNumber || `#${expense.id}`}`,
      subtitle: expense.description,
      documentCode: expense.expenseNumber || `EGR-${expense.id}`,
      issuedBy: user?.username,
      kpis: [
        { label: 'Monto total', value: formatCurrency(expense.amount), tone: 'danger' },
        {
          label: 'Estado de aprobación',
          value: expense.approvalStatus,
          tone: expense.approvalStatus === 'APROBADO' ? 'success' : 'warning',
        },
        { label: 'Forma de pago', value: expense.paymentMethod || 'No indicada', tone: 'primary' },
      ],
      metadata: [
        ['Fecha de emisión', expense.expenseDate],
        ['Categoría / Rubro', expense.category || 'General'],
        ['Proveedor / Beneficiario', expense.supplier],
        ['Número de factura', expense.invoiceNumber || 'Sin factura'],
        ['Concepto', expense.description],
        ['Cargo autorizador requerido', expense.requiredApprovalRole || 'Pendiente de cargo'],
        ['Aprobado por', expense.approvedBy || 'Pendiente'],
        ['Firma de presidencia', expense.presidentSignedBy || 'Pendiente'],
        ['Firma de tesorería / administración', expense.treasurerOrAdminSignedBy || 'Pendiente'],
        ['Registrado por', expense.authorizedBy || user?.username || 'Administración'],
      ],
      signatures: [
        { role: 'Presidencia', name: expense.presidentSignedBy || undefined },
        { role: 'Tesorería / Administración', name: expense.treasurerOrAdminSignedBy || undefined },
        { role: 'Recibí conforme (Proveedor)', name: expense.supplier },
      ],
      footerNote: 'Comprobante oficial de egreso con trazabilidad de aprobaciones y firmas conjuntas.',
    });
    if (!ok) {
      setActionError('Permita ventanas emergentes para imprimir el comprobante.');
    }
  };

  const imprimirResumenAnual = () => {
    if (!periodicReport) return;
    const anio = new Date().getFullYear();
    const ok = openPrintDocument({
      conjuntoNombre: user?.activeConjunto?.nombre || 'Conjunto Habitacional',
      conjuntoCodigo: user?.activeConjunto?.codigo,
      documentType: 'INFORME ECONÓMICO',
      title: `Resumen Económico Anual ${anio}`,
      subtitle: `Situación consolidada de ingresos, egresos y cartera del ejercicio ${anio}`,
      issuedBy: user?.username,
      kpis: [
        { label: 'Ingresos', value: formatCurrency(periodicReport.ingresos), tone: 'success' },
        { label: 'Pagos de expensas', value: formatCurrency(periodicReport.pagosExpensas), tone: 'primary' },
        { label: 'Egresos aprobados', value: formatCurrency(periodicReport.egresosAprobados), tone: 'danger' },
        { label: 'Cartera pendiente', value: formatCurrency(periodicReport.cartera), tone: 'warning' },
      ],
      sections: [
        {
          title: 'Indicadores financieros consolidados',
          headers: [
            { text: 'Concepto' },
            { text: 'Valor consolidado', align: 'right' },
          ],
          rows: [
            [{ text: 'Recaudación cobrada' }, { text: formatCurrency(summary?.totalCollected ?? 0), align: 'right', bold: true }],
            [{ text: 'Cartera vencida (Mora)' }, { text: formatCurrency(summary?.totalOverdue ?? 0), align: 'right', bold: true }],
            [{ text: 'Fondo de reserva neto' }, { text: formatCurrency(summary?.reserveFundBalance ?? 0), align: 'right', bold: true }],
            [{ text: 'Pagos de expensas del ejercicio' }, { text: formatCurrency(periodicReport.pagosExpensas), align: 'right' }],
            [{ text: 'Otros ingresos del ejercicio' }, { text: formatCurrency(periodicReport.ingresos), align: 'right' }],
            [{ text: 'Egresos aprobados del ejercicio' }, { text: formatCurrency(periodicReport.egresosAprobados), align: 'right' }],
          ],
        },
      ],
      signatures: [
        { role: 'Tesorería' },
        { role: 'Administración', name: user?.username },
        { role: 'Presidencia' },
      ],
    });
    if (!ok) {
      setActionError('Permita ventanas emergentes para imprimir el informe.');
    }
  };

  const gastosFiltrados = expenses.filter(
    (e) =>
      (!gastosDesde || e.expenseDate >= gastosDesde) &&
      (!gastosHasta || e.expenseDate <= gastosHasta) &&
      (!gastosRubro || String(e.rubroId) === gastosRubro),
  );

  const handleApproveExpense = async (expenseId: number) => {
    try {
      await apiClient.post(`/expenses/${expenseId}/approve`, {
        comment: 'Aprobación registrada desde el módulo financiero',
      });
      setActionSuccess('Egreso aprobado; todavía requiere las firmas conjuntas configuradas.');
      void fetchData();
    } catch {
      setActionError('El egreso requiere el cargo autorizado por la configuración.');
    }
  };

  const handleSignExpense = async (expenseId: number) => {
    try {
      await apiClient.post(`/expenses/${expenseId}/sign`, {
        signer: user?.username || 'Usuario autorizado',
      });
      setActionSuccess('Firma registrada en el egreso.');
      void fetchData();
    } catch {
      setActionError('No se pudo registrar la firma del egreso.');
    }
  };

  const openRegisterExpense = () => {
    setCreateExpenseModalOpen(true);
    void apiClient
      .get<RubroFinanciero[]>('/sprint2/rubros')
      .then(({ data }) => setRubros(data.filter((r) => ['EGRESO', 'FONDO_RESERVA'].includes(r.tipo))))
      .catch(() => setActionError('No se pudo cargar el catálogo de rubros.'));
  };

  const sectionHeaders: Record<FinanceSection, { title: string; subtitle: string; icon: string }> = {
    ingresos: {
      title: 'Ingresos',
      subtitle: '',
      icon: 'pi-arrow-down-left',
    },
    egresos: {
      title: 'Egresos',
      subtitle: '',
      icon: 'pi-arrow-up-right',
    },
    consultas: {
      title: 'Consultas',
      subtitle: '',
      icon: 'pi-chart-bar',
    },
  };

  const currentHeader = sectionHeaders[section];

  return (
    <div className="page-stack">
      <header className="protected-card page-header">
        <div className="page-header-title">
          <span className="page-header-icon" aria-hidden="true">
            <i className={`pi ${currentHeader.icon}`} />
          </span>
          <div>
            <h1>{currentHeader.title}</h1>
            {currentHeader.subtitle && <p>{currentHeader.subtitle}</p>}
          </div>
        </div>
        <div className="toolbar-actions">
          {section === 'ingresos' && (
            <>
              <button
                onClick={() => void handleApplyLateFees()}
                className="button warning session-button"
                type="button"
              >
                <i className="pi pi-percentage" aria-hidden="true" />
                Aplicar mora configurada
              </button>
              {user?.roles.includes('ADMIN') && (
                <button
                  onClick={() => setCreateAliModalOpen(true)}
                  className="button primary session-button"
                  type="button"
                >
                  <i className="pi pi-plus" aria-hidden="true" />
                  Nueva alícuota
                </button>
              )}
            </>
          )}
          {section === 'egresos' && (
            <button
              onClick={openRegisterExpense}
              className="button danger session-button"
              type="button"
            >
              <i className="pi pi-receipt" aria-hidden="true" />
              Registrar gasto
            </button>
          )}
          {section === 'consultas' && (
            <>
              <button
                onClick={() => navigate('/finances/ingresos?tab=otros_ingresos&action=register&returnTo=/finances/consultas')}
                className="button primary session-button"
                type="button"
              >
                <i className="pi pi-plus" aria-hidden="true" />
                Registrar ingreso
              </button>
              <button
                onClick={() => navigate('/finances/egresos?tab=expenses&action=register&returnTo=/finances/consultas')}
                className="button danger session-button"
                type="button"
              >
                <i className="pi pi-receipt" aria-hidden="true" />
                Registrar gasto
              </button>
            </>
          )}
        </div>
      </header>

      {datosIncompletos && (
        <div className="alert-banner warning" role="status">
          <i className="pi pi-exclamation-triangle" aria-hidden="true" />
          <span className="alert-body">
            Existen obligaciones heredadas sin conjunto o vivienda verificados. Los totales pueden estar incompletos y no certifican que una vivienda esté al día.
          </span>
        </div>
      )}

      {actionSuccess && (
        <div className="alert-banner success" role="alert">
          <i className="pi pi-check-circle" aria-hidden="true" />
          <span className="alert-body">{actionSuccess}</span>
          <button type="button" className="alert-dismiss" aria-label="Cerrar" onClick={() => setActionSuccess(null)}>
            <i className="pi pi-times" aria-hidden="true" />
          </button>
        </div>
      )}

      {actionError && (
        <div className="alert-banner danger" role="alert">
          <i className="pi pi-exclamation-triangle" aria-hidden="true" />
          <span className="alert-body">{actionError}</span>
          <button type="button" className="alert-dismiss" aria-label="Cerrar" onClick={() => setActionError(null)}>
            <i className="pi pi-times" aria-hidden="true" />
          </button>
        </div>
      )}

      {summary && (
        <dl className="dashboard-stats">
          <div className="protected-card dashboard-stat">
            <span className="dashboard-stat-icon success" aria-hidden="true">
              <i className="pi pi-dollar" />
            </span>
            <dt>Recaudación cobrada</dt>
            <dd>${summary.totalCollected.toFixed(2)}</dd>
          </div>
          <div className="protected-card dashboard-stat">
            <span className="dashboard-stat-icon danger" aria-hidden="true">
              <i className="pi pi-exclamation-circle" />
            </span>
            <dt>Cartera vencida (Mora)</dt>
            <dd>${summary.totalOverdue.toFixed(2)}</dd>
          </div>
          <div className="protected-card dashboard-stat">
            <span className="dashboard-stat-icon warning" aria-hidden="true">
              <i className="pi pi-clock" />
            </span>
            <dt>Por validar en banco</dt>
            <dd>{summary.pendingValidationCount} pagos</dd>
          </div>
          <div className="protected-card dashboard-stat">
            <span className="dashboard-stat-icon" aria-hidden="true">
              <i className="pi pi-shield" />
            </span>
            <dt>Fondo de reserva neto</dt>
            <dd>
              {summary.reserveFundBalance == null ? 'No disponible' : `$${summary.reserveFundBalance.toFixed(2)}`}
              {summary.reserveFundBalance == null && (
                <small>Hay movimientos históricos que requieren conciliación.</small>
              )}
            </dd>
          </div>
        </dl>
      )}

      <section className="protected-card">
        {section !== 'consultas' && (
          <div
            className="etapas-tabs"
            role="tablist"
            aria-label={`Secciones de ${section}`}
            onKeyDown={(event) => {
              if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
              event.preventDefault();
              const tabs = allowedTabs;
              const index = tabs.indexOf(activeTab);
              const nextIndex =
                event.key === 'Home'
                  ? 0
                  : event.key === 'End'
                    ? tabs.length - 1
                    : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
              setActiveTab(tabs[nextIndex]);
              event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus();
            }}
          >
            {section === 'ingresos' && (
              <>
                <button
                  className="etapas-tab"
                  onClick={() => setActiveTab('validations')}
                  type="button"
                  role="tab"
                  id="finance-validations-tab"
                  aria-selected={activeTab === 'validations'}
                  aria-controls="finance-validations-panel"
                  tabIndex={activeTab === 'validations' ? 0 : -1}
                >
                  <i className="pi pi-verified" aria-hidden="true" />
                  <span>Bandeja de validación</span>
                </button>

                <button
                  className="etapas-tab"
                  onClick={() => setActiveTab('alicuotas')}
                  type="button"
                  role="tab"
                  id="finance-alicuotas-tab"
                  aria-selected={activeTab === 'alicuotas'}
                  aria-controls="finance-alicuotas-panel"
                  tabIndex={activeTab === 'alicuotas' ? 0 : -1}
                >
                  <i className="pi pi-file" aria-hidden="true" />
                  <span>Padrón de alícuotas</span>
                </button>

                <button
                  className="etapas-tab"
                  onClick={() => setActiveTab('cartera')}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'cartera'}
                  tabIndex={activeTab === 'cartera' ? 0 : -1}
                >
                  <i className="pi pi-briefcase" aria-hidden="true" />
                  <span>Cartera y cuentas</span>
                </button>

                <button
                  className="etapas-tab"
                  onClick={() => setActiveTab('expensas')}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'expensas'}
                  tabIndex={activeTab === 'expensas' ? 0 : -1}
                >
                  <i className="pi pi-bolt" aria-hidden="true" />
                  <span>Expensas y cuotas</span>
                </button>

                <button
                  className="etapas-tab"
                  onClick={() => setActiveTab('otros_ingresos')}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'otros_ingresos'}
                  tabIndex={activeTab === 'otros_ingresos' ? 0 : -1}
                >
                  <i className="pi pi-dollar" aria-hidden="true" />
                  <span>Otros ingresos</span>
                </button>
              </>
            )}

            {section === 'egresos' && (
              <>
                <button
                  className="etapas-tab"
                  onClick={() => setActiveTab('expenses')}
                  type="button"
                  role="tab"
                  id="finance-expenses-tab"
                  aria-selected={activeTab === 'expenses'}
                  aria-controls="finance-expenses-panel"
                  tabIndex={activeTab === 'expenses' ? 0 : -1}
                >
                  <i className="pi pi-receipt" aria-hidden="true" />
                  <span>Egresos y proveedores</span>
                </button>

                <button
                  className="etapas-tab"
                  onClick={() => setActiveTab('rubros')}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'rubros'}
                  tabIndex={activeTab === 'rubros' ? 0 : -1}
                >
                  <i className="pi pi-tags" aria-hidden="true" />
                  <span>Catálogo de rubros</span>
                </button>

                <button
                  className="etapas-tab"
                  onClick={() => setActiveTab('presupuesto')}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'presupuesto'}
                  tabIndex={activeTab === 'presupuesto' ? 0 : -1}
                >
                  <i className="pi pi-calculator" aria-hidden="true" />
                  <span>Presupuesto anual</span>
                </button>
              </>
            )}
          </div>
        )}

        {loading ? (
          <div className="loading-state">
            <div className="isoj-spinner" role="status" />
            <span>Sincronizando datos financieros…</span>
          </div>
        ) : (
          <>
            {activeTab === 'validations' && (
              <div id="finance-validations-panel" role="tabpanel" aria-labelledby="finance-validations-tab">
                <div className="card-header-bar">
                  <div>
                    <h2>Comprobantes bancarios pendientes de cotejo</h2>
                  </div>
                </div>
                <div className="crud-table-scroll">
                  <table className="admin-records" aria-label="Comprobantes bancarios">
                    <thead>
                      <tr>
                        <th scope="col">Fecha</th>
                        <th scope="col">Vivienda</th>
                        <th scope="col">Residente</th>
                        <th scope="col">Banco</th>
                        <th scope="col">N° Comprobante</th>
                        <th scope="col">Monto</th>
                        <th scope="col">Estado</th>
                        <th scope="col" className="table-actions">
                          Acciones
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {payments.length === 0 ? (
                        <tr>
                          <td colSpan={8}>No existen comprobantes bancarios registrados.</td>
                        </tr>
                      ) : (
                        payments.map((p) => (
                          <tr key={p.id}>
                            <td>{p.paymentDate}</td>
                            <td>
                              <span className="status-badge primary">{p.alicuota?.unitCode}</span>
                            </td>
                            <td>
                              <strong>{p.residentName}</strong>
                            </td>
                            <td>{p.bankName}</td>
                            <td>
                              <code>{p.referenceNumber}</code>
                            </td>
                            <td>
                              <strong>${p.amount.toFixed(2)}</strong>
                            </td>
                            <td>
                              {p.status === 'PENDIENTE_VALIDACION' && (
                                <span className="status-badge warning">
                                  <i className="pi pi-clock" aria-hidden="true" />
                                  Pendiente
                                </span>
                              )}
                              {p.status === 'APROBADO' && (
                                <span className="status-badge success">
                                  <i className="pi pi-check-circle" aria-hidden="true" />
                                  Aprobado ({p.officialReceiptNumber})
                                </span>
                              )}
                              {p.status === 'RECHAZADO' && (
                                <span className="status-badge danger" title={p.rejectionReason}>
                                  <i className="pi pi-times-circle" aria-hidden="true" />
                                  Rechazado
                                </span>
                              )}
                            </td>
                            <td className="table-actions">
                              {p.status === 'PENDIENTE_VALIDACION' ? (
                                <div className="role-actions">
                                  <button
                                    onClick={() => void handleApprovePayment(p.id)}
                                    className="button compact success"
                                    type="button"
                                    title="Aprobar y emitir recibo oficial"
                                  >
                                    <i className="pi pi-check" aria-hidden="true" />
                                    Aprobar
                                  </button>
                                  <button
                                    onClick={() => handleOpenRejectModal(p.id)}
                                    className="button compact danger"
                                    type="button"
                                    title="Rechazar con motivo"
                                  >
                                    <i className="pi pi-times" aria-hidden="true" />
                                    Rechazar
                                  </button>
                                </div>
                              ) : (
                                <span style={{ color: 'var(--muted)', fontSize: '.82rem' }}>{p.reviewedBy}</span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'alicuotas' && (
              <div id="finance-alicuotas-panel" role="tabpanel" aria-labelledby="finance-alicuotas-tab" className="form-grid">
                <div className="card-header-bar">
                  <div>
                    <h2>Padrón de alícuotas emitidas</h2>
                  </div>
                  <div className="toolbar-actions">
                    <TableFilters table={alicuotasTable} label="" placeholder="Buscar período, vivienda o residente…" />
                    {user?.roles.includes('ADMIN') && (
                      <button
                        type="button"
                        className="button primary compact"
                        onClick={() => setCreateAliModalOpen(true)}
                      >
                        <i className="pi pi-plus" aria-hidden="true" />
                        Registrar alícuota
                      </button>
                    )}
                  </div>
                </div>
                <div className="table-stage">
                  <div className="crud-table-scroll">
                    <table className="admin-records" aria-label="Padrón de alícuotas">
                      <thead>
                        <tr>
                          <th scope="col">Período</th>
                          <th scope="col">Vivienda</th>
                          <th scope="col">Residente</th>
                          <th scope="col">Vencimiento</th>
                          <th scope="col">Monto base</th>
                          <th scope="col">Recargo por mora</th>
                          <th scope="col">Total</th>
                          <th scope="col">Estado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {alicuotasTable.rows.map((a) => (
                          <tr key={a.id}>
                            <td>
                              <strong>{a.period}</strong>
                            </td>
                            <td>
                              <span className="status-badge">{a.unitCode}</span>
                            </td>
                            <td>{a.residentName}</td>
                            <td>{a.dueDate}</td>
                            <td>${a.baseAmount.toFixed(2)}</td>
                            <td style={{ color: a.lateFee > 0 ? 'var(--danger)' : 'var(--muted)', fontWeight: a.lateFee > 0 ? 700 : 400 }}>
                              ${a.lateFee.toFixed(2)}
                            </td>
                            <td>
                              <strong>${a.totalAmount.toFixed(2)}</strong>
                            </td>
                            <td>
                              {a.status === 'PAGADO' && (
                                <span className="status-badge success">
                                  <i className="pi pi-check-circle" aria-hidden="true" />
                                  Pagado
                                </span>
                              )}
                              {a.status === 'PENDIENTE' && (
                                <span className="status-badge primary">
                                  <i className="pi pi-clock" aria-hidden="true" />
                                  Pendiente
                                </span>
                              )}
                              {a.status === 'VENCIDO' && (
                                <span className="status-badge danger">
                                  <i className="pi pi-exclamation-circle" aria-hidden="true" />
                                  Vencido
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                        {!alicuotasTable.rows.length && (
                          <tr>
                            <td colSpan={8} className="table-empty-cell">
                              No hay alícuotas que coincidan.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
                <TablePagination table={alicuotasTable} />
              </div>
            )}

            {activeTab === 'cartera' && (
              <div>
                <CarteraGestion viviendas={viviendas} onChange={() => void fetchData(false)} />
              </div>
            )}

            {activeTab === 'expensas' && (
              <div>
                <PresupuestoGestion
                  key={`${user?.activeConjunto?.id}-expensas`}
                  viviendas={viviendas}
                  mode="expensas"
                  onRegistered={finishRegistration}
                  onChange={() => void fetchData(false)}
                />
              </div>
            )}

            {activeTab === 'otros_ingresos' && (
              <div>
                <PresupuestoGestion
                  key={`${user?.activeConjunto?.id}-otros_ingresos`}
                  viviendas={viviendas}
                  mode="otros_ingresos"
                  initialForm={requestedAction === 'register' ? 'ingreso' : null}
                  onRegistered={finishRegistration}
                  onChange={() => void fetchData(false)}
                />
              </div>
            )}

            {activeTab === 'expenses' && (
              <div id="finance-expenses-panel" role="tabpanel" aria-labelledby="finance-expenses-tab">
                <div className="card-header-bar">
                  <h2>Registro de egresos y caja chica</h2>
                  <div className="toolbar-actions">
                    <span className="status-badge primary">
                      Total mostrado: $
                      {gastosFiltrados.reduce((total, item) => total + Number(item.amount), 0).toFixed(2)}
                    </span>
                    <button
                      type="button"
                      className="button danger compact"
                      onClick={openRegisterExpense}
                    >
                      <i className="pi pi-plus" aria-hidden="true" />
                      Registrar gasto
                    </button>
                  </div>
                </div>
                <div className="form-grid-3" style={{ marginBottom: '1rem' }}>
                  <label className="crud-field">
                    Desde
                    <input type="date" value={gastosDesde} onChange={(e) => setGastosDesde(e.target.value)} />
                  </label>
                  <label className="crud-field">
                    Hasta
                    <input
                      type="date"
                      min={gastosDesde || undefined}
                      value={gastosHasta}
                      onChange={(e) => setGastosHasta(e.target.value)}
                    />
                  </label>
                  <label className="crud-field">
                    Rubro
                    <select value={gastosRubro} onChange={(e) => setGastosRubro(e.target.value)}>
                      <option value="">Todos</option>
                      {rubros.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.codigo} · {r.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="crud-table-scroll">
                  <table className="admin-records" aria-label="Egresos y proveedores">
                    <thead>
                      <tr>
                        <th scope="col">Fecha</th>
                        <th scope="col">Descripción</th>
                        <th scope="col">Categoría</th>
                        <th scope="col">Proveedor</th>
                        <th scope="col">N° Factura / Egreso</th>
                        <th scope="col">Monto</th>
                        <th scope="col">Estado / Firmas</th>
                        <th scope="col" className="table-actions">
                          Acciones
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {gastosFiltrados.map((e) => (
                        <tr key={e.id}>
                          <td>{e.expenseDate}</td>
                          <td>
                            <strong>{e.description}</strong>
                          </td>
                          <td>
                            <span className="status-badge">{e.category}</span>
                          </td>
                          <td>{e.supplier}</td>
                          <td>
                            <code>{e.invoiceNumber || 'S/N'}</code>
                            <div style={{ fontSize: '.74rem', color: 'var(--muted)' }}>
                              {e.expenseNumber || 'sin número'}
                            </div>
                          </td>
                          <td style={{ color: 'var(--danger)', fontWeight: 700 }}>-${e.amount.toFixed(2)}</td>
                          <td>
                            <span className={`status-badge ${e.approvalStatus === 'APROBADO' ? 'success' : 'warning'}`}>
                              {e.approvalStatus}
                            </span>
                            <div style={{ fontSize: '.74rem', color: 'var(--muted)' }}>
                              {e.requiredApprovalRole || 'Pendiente de cargo'}
                            </div>
                          </td>
                          <td className="table-actions">
                            <div className="role-actions">
                              {e.approvalStatus === 'PENDIENTE' && (
                                <>
                                  <button
                                    type="button"
                                    className="button icon-button success-icon"
                                    title="Aprobar egreso"
                                    aria-label="Aprobar egreso"
                                    onClick={() => void handleApproveExpense(e.id)}
                                  >
                                    <i className="pi pi-check" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    className="button icon-button"
                                    title="Firmar egreso"
                                    aria-label="Firmar egreso"
                                    onClick={() => void handleSignExpense(e.id)}
                                  >
                                    <i className="pi pi-pencil" aria-hidden="true" />
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                className="button icon-button"
                                title="Reimprimir comprobante"
                                aria-label="Reimprimir comprobante"
                                onClick={() => imprimirEgreso(e)}
                              >
                                <i className="pi pi-print" aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {!gastosFiltrados.length && (
                        <tr>
                          <td colSpan={8}>No hay egresos registrados para los filtros seleccionados.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'rubros' && (
              <div>
                <PresupuestoGestion
                  key={`${user?.activeConjunto?.id}-rubros`}
                  viviendas={viviendas}
                  mode="rubros"
                  onRegistered={finishRegistration}
                  onChange={() => void fetchData(false)}
                />
              </div>
            )}

            {activeTab === 'presupuesto' && (
              <div>
                <PresupuestoGestion
                  key={`${user?.activeConjunto?.id}-presupuesto`}
                  viviendas={viviendas}
                  mode="presupuesto"
                  onRegistered={finishRegistration}
                  onChange={() => void fetchData(false)}
                />
              </div>
            )}

            {activeTab === 'reports' && (
              <div>
                <div className="card-header-bar">
                  <h2>Informe económico del año en curso</h2>
                  {periodicReport && (
                    <button type="button" className="button compact" onClick={imprimirResumenAnual}>
                      <i className="pi pi-file-pdf" aria-hidden="true" />
                      Imprimir resumen PDF
                    </button>
                  )}
                </div>
                {periodicReport ? (
                  <dl className="dashboard-stats" style={{ marginBottom: '1rem' }}>
                    <div className="sub-panel dashboard-stat">
                      <span className="dashboard-stat-icon success" aria-hidden="true">
                        <i className="pi pi-arrow-down-left" />
                      </span>
                      <dt>Ingresos</dt>
                      <dd>${Number(periodicReport.ingresos).toFixed(2)}</dd>
                    </div>
                    <div className="sub-panel dashboard-stat">
                      <span className="dashboard-stat-icon" aria-hidden="true">
                        <i className="pi pi-check" />
                      </span>
                      <dt>Pagos de expensas</dt>
                      <dd>${Number(periodicReport.pagosExpensas).toFixed(2)}</dd>
                    </div>
                    <div className="sub-panel dashboard-stat">
                      <span className="dashboard-stat-icon danger" aria-hidden="true">
                        <i className="pi pi-arrow-up-right" />
                      </span>
                      <dt>Egresos aprobados</dt>
                      <dd>${Number(periodicReport.egresosAprobados).toFixed(2)}</dd>
                    </div>
                    <div className="sub-panel dashboard-stat">
                      <span className="dashboard-stat-icon warning" aria-hidden="true">
                        <i className="pi pi-briefcase" />
                      </span>
                      <dt>Cartera</dt>
                      <dd>${Number(periodicReport.cartera).toFixed(2)}</dd>
                    </div>
                  </dl>
                ) : (
                  <p>Resumen no disponible.</p>
                )}
                <InformesGestion key={user?.activeConjunto?.id} viviendas={viviendas} />
              </div>
            )}
          </>
        )}
      </section>

      {rejectModalOpen && (
        <>
          <div className="backdrop" onClick={() => setRejectModalOpen(false)} />
          <div className="dialog-positioner" role="dialog" aria-modal="true" aria-label="Rechazar comprobante">
            <div className="dialog">
              <div className="dialog-header">
                <h2 className="dialog-title danger">
                  <i className="pi pi-times-circle" aria-hidden="true" />
                  Rechazar comprobante bancario
                </h2>
                <button
                  type="button"
                  className="button icon-button"
                  aria-label="Cerrar"
                  onClick={() => setRejectModalOpen(false)}
                >
                  <i className="pi pi-times" aria-hidden="true" />
                </button>
              </div>
              <p>
                Indique el motivo por el cual no se valida la transacción (ej. monto no acreditado en cuenta corriente, imagen ilegible, referencia duplicada):
              </p>
              <label className="crud-field">
                Motivo del rechazo
                <textarea
                  rows={3}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Escriba el motivo aquí…"
                />
              </label>
              <div className="actions">
                <button type="button" className="button session-button" onClick={() => setRejectModalOpen(false)}>
                  <i className="pi pi-times" aria-hidden="true" />
                  Cancelar
                </button>
                <button
                  type="button"
                  className="button danger-solid session-button"
                  disabled={!rejectionReason.trim()}
                  onClick={() => void handleConfirmReject()}
                >
                  <i className="pi pi-check" aria-hidden="true" />
                  Confirmar rechazo
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {createAliModalOpen && (
        <>
          <div className="backdrop" onClick={() => setCreateAliModalOpen(false)} />
          <div className="dialog-positioner" role="dialog" aria-modal="true" aria-label="Generar nueva alícuota">
            <div className="dialog">
              <form onSubmit={handleCreateAlicuota}>
                <div className="dialog-header">
                  <h2 className="dialog-title">
                    <i className="pi pi-plus-circle" aria-hidden="true" />
                    Generar nueva alícuota
                  </h2>
                  <button
                    type="button"
                    className="button icon-button"
                    aria-label="Cerrar"
                    onClick={() => setCreateAliModalOpen(false)}
                  >
                    <i className="pi pi-times" aria-hidden="true" />
                  </button>
                </div>
                <div className="form-grid">
                  <label className="crud-field">
                    Vivienda del catastro
                    <select
                      value={newAli.viviendaId}
                      required
                      onChange={(e) => {
                        const vivienda = viviendas.find((v) => v.id === e.target.value);
                        setNewAli({ ...newAli, viviendaId: e.target.value, unitCode: vivienda?.codigo || '' });
                      }}
                    >
                      <option value="">Seleccione una vivienda</option>
                      {viviendas.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.codigo}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="crud-field">
                    Nombre del residente
                    <input
                      type="text"
                      value={newAli.residentName}
                      onChange={(e) => setNewAli({ ...newAli, residentName: e.target.value })}
                    />
                  </label>
                  <div className="form-grid-2">
                    <label className="crud-field">
                      Período (Año-Mes)
                      <input
                        type="text"
                        value={newAli.period}
                        onChange={(e) => setNewAli({ ...newAli, period: e.target.value })}
                        required
                      />
                    </label>
                    <label className="crud-field">
                      Fecha de vencimiento
                      <input
                        type="date"
                        value={newAli.dueDate}
                        onChange={(e) => setNewAli({ ...newAli, dueDate: e.target.value })}
                        required
                      />
                    </label>
                  </div>
                  <label className="crud-field">
                    Monto base ($ USD)
                    <input
                      type="number"
                      step="0.01"
                      value={newAli.baseAmount}
                      onChange={(e) => setNewAli({ ...newAli, baseAmount: parseFloat(e.target.value) || 0 })}
                      required
                    />
                  </label>
                </div>
                <div className="actions">
                  <button
                    type="button"
                    className="button session-button"
                    onClick={() => setCreateAliModalOpen(false)}
                  >
                    <i className="pi pi-times" aria-hidden="true" />
                    Cancelar
                  </button>
                  <button type="submit" className="button primary session-button">
                    <i className="pi pi-save" aria-hidden="true" />
                    Generar alícuota
                  </button>
                </div>
              </form>
            </div>
          </div>
        </>
      )}

      {createExpenseModalOpen && (
        <>
          <div className="backdrop" onClick={() => setCreateExpenseModalOpen(false)} />
          <div className="dialog-positioner" role="dialog" aria-modal="true" aria-label="Registrar gasto">
            <div className="dialog">
              <form onSubmit={handleCreateExpense}>
                <div className="dialog-header">
                  <h2 className="dialog-title danger">
                    <i className="pi pi-receipt" aria-hidden="true" />
                    Registrar gasto de condominio
                  </h2>
                  <button
                    type="button"
                    className="button icon-button"
                    aria-label="Cerrar"
                    onClick={() => setCreateExpenseModalOpen(false)}
                  >
                    <i className="pi pi-times" aria-hidden="true" />
                  </button>
                </div>
                <div className="form-grid">
                  <label className="crud-field">
                    Descripción del gasto
                    <input
                      type="text"
                      value={newExpense.description}
                      onChange={(e) => setNewExpense({ ...newExpense, description: e.target.value })}
                      placeholder="Ej. Insumos de limpieza y garita"
                      required
                    />
                  </label>
                  <div className="form-grid-2">
                    <label className="crud-field">
                      Categoría
                      <select
                        value={newExpense.category}
                        onChange={(e) => setNewExpense({ ...newExpense, category: e.target.value })}
                      >
                        <option value="MANTENIMIENTO">Mantenimiento</option>
                        <option value="SEGURIDAD">Seguridad</option>
                        <option value="LIMPIEZA">Limpieza</option>
                        <option value="SERVICIOS_BASICOS">Servicios básicos</option>
                        <option value="ADMINISTRACION">Administración</option>
                        <option value="OTROS">Otros</option>
                      </select>
                    </label>
                    <label className="crud-field">
                      Monto ($ USD)
                      <input
                        type="number"
                        step="0.01"
                        value={newExpense.amount}
                        onChange={(e) => setNewExpense({ ...newExpense, amount: parseFloat(e.target.value) || 0 })}
                        required
                      />
                    </label>
                  </div>
                  <label className="crud-field">
                    Rubro de egreso
                    <select
                      required
                      value={newExpense.rubroId}
                      onChange={(e) => setNewExpense({ ...newExpense, rubroId: e.target.value })}
                    >
                      <option value="">Seleccione un rubro activo</option>
                      {rubros
                        .filter((r) => r.activo)
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.codigo} · {r.nombre}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="crud-field">
                    Forma de pago
                    <select
                      value={newExpense.paymentMethod}
                      onChange={(e) => setNewExpense({ ...newExpense, paymentMethod: e.target.value })}
                    >
                      <option value="TRANSFERENCIA">Transferencia</option>
                      <option value="DEPOSITO">Depósito</option>
                      <option value="CHEQUE">Cheque</option>
                      <option value="EFECTIVO">Efectivo</option>
                    </select>
                  </label>
                  <div className="form-grid-2">
                    <label className="crud-field">
                      Proveedor
                      <input
                        type="text"
                        value={newExpense.supplier}
                        onChange={(e) => setNewExpense({ ...newExpense, supplier: e.target.value })}
                        required
                      />
                    </label>
                    <label className="crud-field">
                      N° Factura
                      <input
                        type="text"
                        value={newExpense.invoiceNumber}
                        onChange={(e) => setNewExpense({ ...newExpense, invoiceNumber: e.target.value })}
                        required
                      />
                    </label>
                  </div>
                </div>
                <div className="actions">
                  <button
                    type="button"
                    className="button session-button"
                    onClick={() => setCreateExpenseModalOpen(false)}
                  >
                    <i className="pi pi-times" aria-hidden="true" />
                    Cancelar
                  </button>
                  <button type="submit" className="button danger-solid session-button">
                    <i className="pi pi-save" aria-hidden="true" />
                    Guardar gasto
                  </button>
                </div>
              </form>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
