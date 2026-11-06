import React, { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';

interface FinancialSummary {
  totalCollected: number;
  totalPending: number;
  totalOverdue: number;
  totalExpenses: number;
  reserveFundBalance: number;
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
}

export const FinancesView: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'obligations' | 'validations' | 'expenses'>('validations');
  const [summary, setSummary] = useState<FinancialSummary | null>(null);
  const [alicuotas, setAlicuotas] = useState<Alicuota[]>([]);
  const [payments, setPayments] = useState<PaymentProof[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Modal Rechazo
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [selectedPaymentId, setSelectedPaymentId] = useState<number | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  // Modal Nueva Alícuota
  const [createAliModalOpen, setCreateAliModalOpen] = useState(false);
  const [newAli, setNewAli] = useState({
    unitId: 1,
    unitCode: 'MZ1-V01',
    residentName: 'Carlos Residente',
    period: '2026-11',
    dueDate: '2026-11-15',
    baseAmount: 50.00
  });

  // Modal Nuevo Gasto
  const [createExpenseModalOpen, setCreateExpenseModalOpen] = useState(false);
  const [newExpense, setNewExpense] = useState({
    description: '',
    category: 'MANTENIMIENTO',
    amount: 100.00,
    supplier: '',
    invoiceNumber: ''
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const [sumRes, aliRes, payRes, expRes] = await Promise.all([
        apiClient.get('/finances/summary'),
        apiClient.get('/alicuotas'),
        apiClient.get('/payments'),
        apiClient.get('/expenses'),
      ]);
      setSummary(sumRes.data);
      setAlicuotas(aliRes.data);
      setPayments(payRes.data);
      setExpenses(expRes.data);
    } catch {
      setActionError('Error al sincronizar datos financieros con Kong Gateway');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleApplyLateFees = async () => {
    if (!window.confirm('¿Desea aplicar automáticamente el 20% de recargo por mora a todas las alícuotas vencidas impagas?')) {
      return;
    }
    try {
      const res = await apiClient.post('/alicuotas/apply-late-fees');
      setActionSuccess(res.data.message || 'Mora del 20% aplicada correctamente');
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
        ...newExpense,
        authorizedBy: user?.username || 'Administrador',
      });
      setActionSuccess('Gasto registrado exitosamente');
      setCreateExpenseModalOpen(false);
      fetchData();
    } catch {
      setActionError('Error al registrar el gasto');
    }
  };

  return (
    <div className="container-fluid p-0">
      {/* Encabezado */}
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center mb-4 gap-2 border-bottom pb-3">
        <div>
          <h2 className="h4 fw-bold mb-1 text-dark">Gestión Financiera & Alícuotas</h2>
          <p className="text-secondary small mb-0">
            Control de cobros de expensas, mora del 20%, validación bancaria y egresos
          </p>
        </div>
        <div className="d-flex gap-2">
          <button
            onClick={handleApplyLateFees}
            className="btn btn-outline-warning btn-sm fw-medium"
            type="button"
          >
            Aplicar Mora 20% Estatutaria
          </button>
          <button
            onClick={() => setCreateAliModalOpen(true)}
            className="btn btn-primary btn-sm fw-medium"
            type="button"
          >
            + Nueva Alícuota
          </button>
          <button
            onClick={() => setCreateExpenseModalOpen(true)}
            className="btn btn-outline-danger btn-sm fw-medium"
            type="button"
          >
            + Registrar Gasto
          </button>
        </div>
      </div>

      {/* Alertas */}
      {actionSuccess && (
        <div className="alert alert-success alert-dismissible fade show small py-2 mb-3" role="alert">
          {actionSuccess}
          <button type="button" className="btn-close py-2" onClick={() => setActionSuccess(null)}></button>
        </div>
      )}
      {actionError && (
        <div className="alert alert-danger alert-dismissible fade show small py-2 mb-3" role="alert">
          {actionError}
          <button type="button" className="btn-close py-2" onClick={() => setActionError(null)}></button>
        </div>
      )}

      {/* Tarjetas KPI Financieras */}
      {summary && (
        <div className="row g-3 mb-4">
          <div className="col-12 col-sm-6 col-xl-3">
            <div className="card shadow-sm border-0 border-start border-success border-4 h-100">
              <div className="card-body py-3">
                <span className="text-secondary small text-uppercase fw-semibold d-block">Recaudación Cobrada</span>
                <span className="fs-4 fw-bold text-success">${summary.totalCollected.toFixed(2)}</span>
              </div>
            </div>
          </div>
          <div className="col-12 col-sm-6 col-xl-3">
            <div className="card shadow-sm border-0 border-start border-danger border-4 h-100">
              <div className="card-body py-3">
                <span className="text-secondary small text-uppercase fw-semibold d-block">Cartera Vencida (Mora)</span>
                <span className="fs-4 fw-bold text-danger">${summary.totalOverdue.toFixed(2)}</span>
              </div>
            </div>
          </div>
          <div className="col-12 col-sm-6 col-xl-3">
            <div className="card shadow-sm border-0 border-start border-warning border-4 h-100">
              <div className="card-body py-3">
                <span className="text-secondary small text-uppercase fw-semibold d-block">Por Validar en Banco</span>
                <span className="fs-4 fw-bold text-warning">{summary.pendingValidationCount} pagos</span>
              </div>
            </div>
          </div>
          <div className="col-12 col-sm-6 col-xl-3">
            <div className="card shadow-sm border-0 border-start border-primary border-4 h-100">
              <div className="card-body py-3">
                <span className="text-secondary small text-uppercase fw-semibold d-block">Fondo de Reserva Neto</span>
                <span className="fs-4 fw-bold text-primary">${summary.reserveFundBalance.toFixed(2)}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pestañas de Navegación Interna */}
      <ul className="nav nav-tabs mb-4">
        <li className="nav-item">
          <button
            className={`nav-link fw-semibold ${activeTab === 'validations' ? 'active text-primary' : 'text-secondary'}`}
            onClick={() => setActiveTab('validations')}
            type="button"
          >
            Bandeja de Validación de Pagos{' '}
            {summary && summary.pendingValidationCount > 0 && (
              <span className="badge bg-danger ms-1">{summary.pendingValidationCount}</span>
            )}
          </button>
        </li>
        <li className="nav-item">
          <button
            className={`nav-link fw-semibold ${activeTab === 'obligations' ? 'active text-primary' : 'text-secondary'}`}
            onClick={() => setActiveTab('obligations')}
            type="button"
          >
            Registro de Alícuotas ({alicuotas.length})
          </button>
        </li>
        <li className="nav-item">
          <button
            className={`nav-link fw-semibold ${activeTab === 'expenses' ? 'active text-primary' : 'text-secondary'}`}
            onClick={() => setActiveTab('expenses')}
            type="button"
          >
            Egresos & Proveedores ({expenses.length})
          </button>
        </li>
      </ul>

      {/* Contenido según pestaña */}
      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status"></div>
          <p className="text-secondary small mt-2">Cargando registros contables...</p>
        </div>
      ) : (
        <>
          {/* PESTAÑA 1: VALIDACIÓN DE PAGOS */}
          {activeTab === 'validations' && (
            <div className="card shadow-sm border-0">
              <div className="card-header bg-white py-3 border-bottom">
                <h6 className="card-title mb-0 fw-bold">Comprobantes Bancarios Pendientes de Cotejo</h6>
                <small className="text-secondary">
                  Regla de seguridad: Una cuota no se marca pagada hasta que el administrador verifique la recepción real de fondos.
                </small>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light small text-uppercase">
                      <tr>
                        <th>Fecha</th>
                        <th>Vivienda</th>
                        <th>Residente</th>
                        <th>Banco</th>
                        <th>N° Comprobante</th>
                        <th>Monto</th>
                        <th>Estado</th>
                        <th className="text-end">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="small">
                      {payments.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="text-center py-4 text-secondary">
                            No existen comprobantes bancarios registrados.
                          </td>
                        </tr>
                      ) : (
                        payments.map((p) => (
                          <tr key={p.id}>
                            <td>{p.paymentDate}</td>
                            <td>
                              <span className="badge bg-light text-dark border">{p.alicuota?.unitCode}</span>
                            </td>
                            <td className="fw-medium">{p.residentName}</td>
                            <td>{p.bankName}</td>
                            <td>
                              <code className="text-dark fw-bold">{p.referenceNumber}</code>
                            </td>
                            <td className="fw-bold">${p.amount.toFixed(2)}</td>
                            <td>
                              {p.status === 'PENDIENTE_VALIDACION' && (
                                <span className="badge bg-warning text-dark">Pendiente Validación</span>
                              )}
                              {p.status === 'APROBADO' && (
                                <span className="badge bg-success">
                                  Aprobado ({p.officialReceiptNumber})
                                </span>
                              )}
                              {p.status === 'RECHAZADO' && (
                                <span className="badge bg-danger" title={p.rejectionReason}>
                                  Rechazado
                                </span>
                              )}
                            </td>
                            <td className="text-end">
                              {p.status === 'PENDIENTE_VALIDACION' ? (
                                <div className="btn-group btn-group-sm">
                                  <button
                                    onClick={() => handleApprovePayment(p.id)}
                                    className="btn btn-outline-success"
                                    type="button"
                                    title="Aprobar y emitir recibo"
                                  >
                                    Aprobar
                                  </button>
                                  <button
                                    onClick={() => handleOpenRejectModal(p.id)}
                                    className="btn btn-outline-danger"
                                    type="button"
                                    title="Rechazar con motivo"
                                  >
                                    Rechazar
                                  </button>
                                </div>
                              ) : (
                                <span className="text-secondary small">Revisado por {p.reviewedBy}</span>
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
            <div className="card shadow-sm border-0">
              <div className="card-header bg-white py-3 border-bottom d-flex justify-content-between align-items-center">
                <h6 className="card-title mb-0 fw-bold">Padrón de Alícuotas Emitidas</h6>
                <small className="text-secondary">Estatuto: El pago vence el 15 de cada mes.</small>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light small text-uppercase">
                      <tr>
                        <th>Periodo</th>
                        <th>Vivienda</th>
                        <th>Residente</th>
                        <th>Vencimiento</th>
                        <th>Monto Base</th>
                        <th>Recargo Mora (20%)</th>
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
                            {a.status === 'PAGADO' && <span className="badge bg-success">Pagado</span>}
                            {a.status === 'PENDIENTE' && <span className="badge bg-primary">Pendiente</span>}
                            {a.status === 'VENCIDO' && <span className="badge bg-danger">Vencido (Mora)</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* PESTAÑA 3: EGRESOS Y PROVEEDORES */}
          {activeTab === 'expenses' && (
            <div className="card shadow-sm border-0">
              <div className="card-header bg-white py-3 border-bottom">
                <h6 className="card-title mb-0 fw-bold">Registro de Egresos y Caja Chica</h6>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light small text-uppercase">
                      <tr>
                        <th>Fecha</th>
                        <th>Descripción</th>
                        <th>Categoría</th>
                        <th>Proveedor</th>
                        <th>N° Factura</th>
                        <th>Monto</th>
                        <th>Autorizado Por</th>
                      </tr>
                    </thead>
                    <tbody className="small">
                      {expenses.map((e) => (
                        <tr key={e.id}>
                          <td>{e.expenseDate}</td>
                          <td className="fw-medium">{e.description}</td>
                          <td>
                            <span className="badge bg-secondary">{e.category}</span>
                          </td>
                          <td>{e.supplier}</td>
                          <td><code>{e.invoiceNumber || 'S/N'}</code></td>
                          <td className="fw-bold text-danger">-${e.amount.toFixed(2)}</td>
                          <td className="text-secondary">{e.authorizedBy}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal Rechazar Comprobante */}
      {rejectModalOpen && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title fs-6 fw-bold">Rechazar Comprobante Bancario</h5>
                <button type="button" className="btn-close" onClick={() => setRejectModalOpen(false)}></button>
              </div>
              <div className="modal-body">
                <p className="text-secondary small mb-2">
                  Indique el motivo por el cual no se valida la transacción (ej. monto no acreditado, imagen ilegible, referencia duplicada):
                </p>
                <textarea
                  className="form-control form-control-sm"
                  rows={3}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Escriba el motivo aquí..."
                ></textarea>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRejectModalOpen(false)}>
                  Cancelar
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={!rejectionReason.trim()}
                  onClick={handleConfirmReject}
                >
                  Confirmar Rechazo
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
            <div className="modal-content">
              <form onSubmit={handleCreateAlicuota}>
                <div className="modal-header">
                  <h5 className="modal-title fs-6 fw-bold">Generar Nueva Alícuota</h5>
                  <button type="button" className="btn-close" onClick={() => setCreateAliModalOpen(false)}></button>
                </div>
                <div className="modal-body">
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Código de Unidad</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={newAli.unitCode}
                      onChange={(e) => setNewAli({ ...newAli, unitCode: e.target.value })}
                      required
                    />
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Nombre del Residente</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={newAli.residentName}
                      onChange={(e) => setNewAli({ ...newAli, residentName: e.target.value })}
                      required
                    />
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
                    <input
                      type="number"
                      step="0.01"
                      className="form-control form-control-sm"
                      value={newAli.baseAmount}
                      onChange={(e) => setNewAli({ ...newAli, baseAmount: parseFloat(e.target.value) || 0 })}
                      required
                    />
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setCreateAliModalOpen(false)}>
                    Cancelar
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm">
                    Generar Alícuota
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
            <div className="modal-content">
              <form onSubmit={handleCreateExpense}>
                <div className="modal-header">
                  <h5 className="modal-title fs-6 fw-bold">Registrar Gasto de Condominio</h5>
                  <button type="button" className="btn-close" onClick={() => setCreateExpenseModalOpen(false)}></button>
                </div>
                <div className="modal-body">
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Descripción</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={newExpense.description}
                      onChange={(e) => setNewExpense({ ...newExpense, description: e.target.value })}
                      placeholder="Ej. Compra de insumos de limpieza para garita"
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
                      />
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setCreateExpenseModalOpen(false)}>
                    Cancelar
                  </button>
                  <button type="submit" className="btn btn-danger btn-sm">
                    Guardar Gasto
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

