import React, { useCallback, useEffect, useState } from 'react';
import { SectionTabs } from '../components/SectionTabs';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { moduleAccess } from '../config/moduleAccess';
import { openPrintDocument } from '../lib/printTemplate';

interface BackupManifest {
  version: number;
  timestamp: string;
  solicitado_por: string;
  conjunto_id: number;
  sha256_checksum: string;
  conteo_registros: Record<string, number>;
}

interface BackupPackage {
  manifest: BackupManifest;
  data: Record<string, unknown>;
}

interface VerificationResult {
  valid: boolean;
  status: string;
  checksumVerified?: boolean;
  message?: string;
}

type BackupGroupKey = 'usuarios' | 'catastro' | 'finanzas' | 'operaciones';

interface BackupGroupMeta {
  key: BackupGroupKey;
  title: string;
  icon: string;
}

const BACKUP_GROUPS: readonly BackupGroupMeta[] = [
  { key: 'usuarios', title: 'Usuarios y acceso', icon: 'pi-users' },
  { key: 'catastro', title: 'Catastro, viviendas y residentes', icon: 'pi-building' },
  { key: 'finanzas', title: 'Finanzas y cartera', icon: 'pi-wallet' },
  { key: 'operaciones', title: 'Operaciones y mantenimiento', icon: 'pi-wrench' },
];

const BACKUP_ENTITY_META: Record<string, { label: string; group: BackupGroupKey }> = {
  // Usuarios y acceso
  conjuntos: { label: 'Conjuntos habitacionales', group: 'usuarios' },
  users: { label: 'Cuentas de usuario', group: 'usuarios' },
  roles: { label: 'Catálogo de roles', group: 'usuarios' },
  user_conjunto_roles: { label: 'Asignaciones de rol por conjunto', group: 'usuarios' },

  // Catastro, viviendas y residentes
  proyecto_habitacional: { label: 'Datos generales del conjunto', group: 'catastro' },
  configuracion_conjunto: { label: 'Versiones de configuración', group: 'catastro' },
  etapa: { label: 'Etapas registradas', group: 'catastro' },
  manzana: { label: 'Manzanas registradas', group: 'catastro' },
  bloque_torre: { label: 'Bloques o torres', group: 'catastro' },
  piso_nivel: { label: 'Pisos o niveles', group: 'catastro' },
  unidad_inmobiliaria: { label: 'Unidades inmobiliarias', group: 'catastro' },
  titularidad: { label: 'Titularidades registradas', group: 'catastro' },
  persona: { label: 'Personas registradas', group: 'catastro' },
  anexo: { label: 'Patrimonio complementario (parqueaderos y bodegas)', group: 'catastro' },
  area_comun: { label: 'Áreas comunes del conjunto', group: 'catastro' },
  sector_sprint1: { label: 'Sectores (etapas, manzanas, bloques y pisos)', group: 'catastro' },
  vivienda_sprint1: { label: 'Viviendas del padrón', group: 'catastro' },
  persona_conjunto: { label: 'Copropietarios y residentes', group: 'catastro' },
  titularidad_sprint1: { label: 'Titularidades de viviendas', group: 'catastro' },
  ocupacion_sprint1: { label: 'Ocupaciones y arriendos', group: 'catastro' },
  asignacion_anexo_sprint1: { label: 'Asignaciones de patrimonio complementario', group: 'catastro' },
  vehiculo_sprint1: { label: 'Censo vehicular', group: 'catastro' },
  autorizacion_visita_sprint1: { label: 'Autorizaciones de visitas', group: 'catastro' },

  // Finanzas y cartera
  rubros: { label: 'Rubros presupuestarios', group: 'finanzas' },
  presupuestos_anuales: { label: 'Presupuestos anuales', group: 'finanzas' },
  presupuesto_lineas: { label: 'Líneas de presupuesto', group: 'finanzas' },
  cierres_mensuales: { label: 'Cierres mensuales', group: 'finanzas' },
  cuotas_extraordinarias: { label: 'Cuotas extraordinarias', group: 'finanzas' },
  alicuota_obligations: { label: 'Obligaciones de alícuotas', group: 'finanzas' },
  payment_proofs: { label: 'Comprobantes de pago', group: 'finanzas' },
  payment_allocations: { label: 'Aplicaciones de pagos', group: 'finanzas' },
  ingresos: { label: 'Otros ingresos', group: 'finanzas' },
  acuerdos_pago: { label: 'Acuerdos de pago', group: 'finanzas' },
  acuerdo_cuotas: { label: 'Cuotas de acuerdos de pago', group: 'finanzas' },
  restricciones_mora: { label: 'Restricciones por mora', group: 'finanzas' },
  fondo_reserva_movimientos: { label: 'Movimientos del fondo de reserva', group: 'finanzas' },
  expenses: { label: 'Egresos y gastos', group: 'finanzas' },
  comprobante_secuencias: { label: 'Secuencias de comprobantes', group: 'finanzas' },
  anticipos: { label: 'Pagos anticipados', group: 'finanzas' },

  // Operaciones y mantenimiento
  amenities: { label: 'Espacios comunes', group: 'operaciones' },
  daily_logs: { label: 'Bitácora diaria de novedades', group: 'operaciones' },
  incidents: { label: 'Incidencias reportadas', group: 'operaciones' },
  incident_comments: { label: 'Seguimientos de incidencias', group: 'operaciones' },
  reservations: { label: 'Reservas de áreas comunes', group: 'operaciones' },
  work_orders: { label: 'Órdenes de trabajo', group: 'operaciones' },
  suspensiones_espacios: { label: 'Suspensiones de espacios comunes', group: 'operaciones' },
  avisos_mudanza: { label: 'Avisos de mudanza', group: 'operaciones' },
  categorias_inventario: { label: 'Categorías de inventario', group: 'operaciones' },
  bienes_inventario: { label: 'Bienes del inventario', group: 'operaciones' },
  mantenimientos_bienes: { label: 'Mantenimientos de bienes', group: 'operaciones' },
  danos_bienes: { label: 'Reportes de daños en bienes', group: 'operaciones' },
  sugerencias_quejas: { label: 'Sugerencias y quejas', group: 'operaciones' },
  notificaciones_operativas: { label: 'Notificaciones operativas', group: 'operaciones' },
  multas_sanciones: { label: 'Multas y sanciones', group: 'finanzas' },
};

const VERIFICATION_STATUS_LABELS: Record<string, string> = {
  INTEGRIDAD_VERIFICADA: 'Integridad verificada correctamente',
  FALLIDO_INTEGRIDAD: 'La integridad del archivo no coincide',
  ARCHIVO_DEMASIADO_GRANDE: 'El archivo supera el límite permitido de 20 MB',
  ERROR_ARCHIVO_INVALIDO: 'Formato de archivo no válido',
  ERROR_LECTURA_ARCHIVO: 'No se pudo leer el archivo seleccionado',
};

function formatEntityLabel(rawKey: string): string {
  const known = BACKUP_ENTITY_META[rawKey];
  if (known) return known.label;
  const cleaned = rawKey.replace(/_sprint\d+$/i, '').replace(/_/g, ' ').trim();
  return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : rawKey;
}

function formatVerificationStatus(rawStatus: string): string {
  const known = VERIFICATION_STATUS_LABELS[rawStatus];
  if (known) return known;
  const cleaned = rawStatus.toLowerCase().replace(/_/g, ' ').trim();
  return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : rawStatus;
}

function formatBackupTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('es-EC', {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(date);
}

function errorMessage(error: unknown, fallback: string): string {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const response = (error as { response?: { data?: { message?: unknown } } }).response;
    const message = response?.data?.message;
    if (typeof message === 'string') return message;
    if (Array.isArray(message)) return message.join(', ');
  }
  return fallback;
}

export const BackupsView: React.FC = () => {
  const { user } = useAuth();
  const activeConjunto = user?.activeConjunto;
  const activeConjuntoId = activeConjunto?.id;
  const isAdmin = user?.roles.includes('ADMIN') ?? false;

  const [writingPaused, setWritingPaused] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [lastBackup, setLastBackup] = useState<BackupPackage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verification, setVerification] = useState<VerificationResult | null>(null);
  const [openGroup, setOpenGroup] = useState<BackupGroupKey | null>('usuarios');

  const checkStatus = useCallback(async () => {
    if (!activeConjuntoId || !isAdmin) return;
    try {
      const { data } = await apiClient.get<{ writingPaused: boolean }>(`/backups/status/${activeConjuntoId}`);
      setWritingPaused(data.writingPaused);
    } catch {
      // La API mantiene la decisión autoritativa aunque falle el indicador.
    }
  }, [activeConjuntoId, isAdmin]);

  useEffect(() => {
    setLastBackup(null);
    setVerification(null);
    setError(null);
    void checkStatus();
    const interval = window.setInterval(() => void checkStatus(), 15000);
    return () => window.clearInterval(interval);
  }, [checkStatus]);

  const handleGenerateBackup = async () => {
    if (!activeConjuntoId) {
      setError('No hay un conjunto activo autorizado para respaldar.');
      return;
    }
    try {
      setGenerating(true);
      setError(null);
      setSuccess(null);
      const { data } = await apiClient.post<BackupPackage>(
        '/backups/export',
        { conjuntoId: activeConjuntoId },
        { timeout: 60000 },
      );
      setLastBackup(data);
      setSuccess('Copia completa generada. Descárguela y trátela como información sensible.');
      await checkStatus();
    } catch (requestError) {
      setError(errorMessage(requestError, 'No se pudo generar una copia completa y coherente.'));
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadBackup = () => {
    if (!lastBackup || !activeConjunto?.codigo) return;
    const blob = new Blob([JSON.stringify(lastBackup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `respaldo_${activeConjunto.codigo}_${lastBackup.manifest.timestamp.replace(/[:.]/g, '-')}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadCsvSummary = () => {
    if (!lastBackup || !activeConjunto) return;
    const escapeCsv = (val: string | number) => `"${String(val).replaceAll('"', '""')}"`;
    const lines: string[] = [
      [escapeCsv('CONSTANCIA DE RESPALDO DEL CONJUNTO')],
      [escapeCsv('Conjunto habitacional'), escapeCsv(`${activeConjunto.nombre} (${activeConjunto.codigo})`)],
      [escapeCsv('Fecha de generación'), escapeCsv(formatBackupTimestamp(lastBackup.manifest.timestamp))],
      [escapeCsv('Solicitado por'), escapeCsv(lastBackup.manifest.solicitado_por)],
      [escapeCsv('Huella de verificación (SHA-256)'), escapeCsv(lastBackup.manifest.sha256_checksum)],
      [escapeCsv('Total de registros respaldados'), escapeCsv(totalRecords)],
      [''],
      [escapeCsv('Módulo'), escapeCsv('Sección'), escapeCsv('Registros respaldados')],
      ...groupedCounts.flatMap((group) =>
        group.items.map((item) => [escapeCsv(group.title), escapeCsv(item.label), escapeCsv(item.count)]),
      ),
      [escapeCsv('TOTAL GENERAL'), escapeCsv(`${countEntries.length} secciones`), escapeCsv(totalRecords)],
    ].map((row) => row.join(','));

    // BOM UTF-8 para abrir tildes y eñes correctamente en Microsoft Excel
    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `resumen_respaldo_${activeConjunto.codigo}_${lastBackup.manifest.timestamp.slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handlePrintPdfCertificate = () => {
    if (!lastBackup || !activeConjunto) return;
    const opened = openPrintDocument({
      conjuntoNombre: activeConjunto.nombre,
      conjuntoCodigo: activeConjunto.codigo,
      documentType: 'CONSTANCIA DE RESPALDO',
      title: 'Acta de Generación de Copia de Seguridad',
      subtitle: 'Resumen oficial de registros respaldados y huella de integridad del conjunto habitacional',
      documentCode: `RSP-${lastBackup.manifest.timestamp.slice(0, 10).replaceAll('-', '')}`,
      issuedBy: user?.username || lastBackup.manifest.solicitado_por,
      kpis: [
        { label: 'Registros respaldados', value: String(totalRecords) },
        { label: 'Módulos incluidos', value: String(groupedCounts.length) },
        { label: 'Secciones verificadas', value: String(countEntries.length) },
        { label: 'Versión de formato', value: `v${lastBackup.manifest.version}` },
      ],
      metadata: [
        ['Conjunto habitacional', `${activeConjunto.nombre} (${activeConjunto.codigo})`],
        ['Fecha de generación', formatBackupTimestamp(lastBackup.manifest.timestamp)],
        ['Solicitado por', lastBackup.manifest.solicitado_por],
        ['Verificación criptográfica', 'SHA-256 generada automáticamente'],
        ['Huella SHA-256', lastBackup.manifest.sha256_checksum],
        ['Estado de emisión', 'Copia completa y coherente'],
      ],
      statement:
        'Se deja constancia de la generación íntegra de la copia de seguridad institucional del conjunto habitacional. El archivo de respaldo debe custodiarse en un medio seguro y puede comprobarse en cualquier momento mediante la opción Verificar respaldo del sistema.',
      sections: groupedCounts.map((group) => ({
        title: group.title,
        subtitle: `${group.items.length} ${group.items.length === 1 ? 'sección' : 'secciones'}`,
        headers: [
          { text: 'Sección respaldada', align: 'left' },
          { text: 'Cantidad de registros', align: 'right' },
        ],
        rows: group.items.map((item) => [
          { text: item.label },
          { text: String(item.count), align: 'right', bold: item.count > 0 },
        ]),
        footerRow: [
          { text: `Subtotal — ${group.title}`, bold: true },
          { text: String(group.subtotal), align: 'right', bold: true },
        ],
      })),
      notes: [
        'Este documento certifica el inventario respaldado; para restauraciones o validación técnica conserve el archivo de copia de seguridad original sin modificarlo.',
        'La información respaldada contiene datos personales y financieros de los copropietarios. Trátese como documentación confidencial.',
      ],
      signatures: [
        { role: 'Administrador del Conjunto', name: lastBackup.manifest.solicitado_por || user?.username },
        { role: 'Presidente del Directorio' },
      ],
    });
    if (!opened) {
      setError('El navegador bloqueó la ventana de impresión. Habilite las ventanas emergentes para generar el PDF.');
    }
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      setVerification({ valid: false, status: 'ARCHIVO_DEMASIADO_GRANDE' });
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        setVerifying(true);
        setVerification(null);
        const parsed = JSON.parse(String(reader.result)) as BackupPackage;
        if (!parsed?.manifest || !parsed?.data) throw new Error('Formato inválido');
        const { data } = await apiClient.post<VerificationResult>('/backups/verify-restore', parsed);
        setVerification(data);
      } catch (requestError) {
        setVerification({
          valid: false,
          status: 'ERROR_ARCHIVO_INVALIDO',
          message: errorMessage(requestError, 'El archivo no es un paquete válido del conjunto activo.'),
        });
      } finally {
        setVerifying(false);
      }
    };
    reader.onerror = () => {
      setVerifying(false);
      setVerification({ valid: false, status: 'ERROR_LECTURA_ARCHIVO' });
    };
    reader.readAsText(file);
  };

  if (!isAdmin || !activeConjuntoId) {
    return (
      <div className="alert-banner warning" role="alert">
        <i className="pi pi-exclamation-triangle" aria-hidden="true" />
        <span className="alert-body">
          El respaldo está disponible únicamente para un Administrador con un conjunto activo.
        </span>
      </div>
    );
  }

  const counts = lastBackup?.manifest.conteo_registros ?? {};
  const countEntries = Object.entries(counts);
  const totalRecords = countEntries.reduce((sum, [, count]) => sum + Number(count || 0), 0);

  const groupedCounts = BACKUP_GROUPS.map((group) => {
    const items = countEntries
      .filter(([key]) => (BACKUP_ENTITY_META[key]?.group ?? 'catastro') === group.key)
      .map(([key, count]) => ({
        key,
        label: formatEntityLabel(key),
        count,
      }));
    const subtotal = items.reduce((sum, item) => sum + Number(item.count || 0), 0);
    return { ...group, items, subtotal };
  }).filter((group) => group.items.length > 0);

  return (
    <div className="page-stack">
      <header className="protected-card page-header">
        <div className="page-header-title">
          <span className="page-header-icon" aria-hidden="true">
            <i className="pi pi-database" />
          </span>
          <div>
            <h1>Respaldo del conjunto</h1>
            <p>Crea y verifica copias de seguridad íntegras del conjunto habitacional.</p>
          </div>
        </div>
        <span className={`status-badge ${writingPaused ? 'danger' : 'success'}`}>
          <i className={`pi ${writingPaused ? 'pi-pause-circle' : 'pi-check-circle'}`} aria-hidden="true" />
          {writingPaused ? 'Escrituras pausadas' : 'Operación normal'}
        </span>
      </header>

      {error && (
        <div className="alert-banner danger" role="alert">
          <i className="pi pi-exclamation-triangle" aria-hidden="true" />
          <span className="alert-body">{error}</span>
        </div>
      )}
      {success && (
        <div className="alert-banner success" role="status">
          <i className="pi pi-check-circle" aria-hidden="true" />
          <span className="alert-body">{success}</span>
        </div>
      )}

      <section className="protected-card">
        <SectionTabs
          sections={[
            {
              id: 'generate',
              label: 'Generar respaldo',
              icon: 'pi-cloud-download',
              allowedRoles: moduleAccess.backups.tabs.generate,
              content: (
                <div className="form-grid">
                  <div className="sub-panel">
                    <div className="card-header-bar">
                      <h2>Generar copia por conjunto</h2>
                      <span className="status-badge primary">
                        {activeConjunto?.nombre} ({activeConjunto?.codigo})
                      </span>
                    </div>
                    <p>Se pausarán brevemente los cambios mientras se prepara la copia.</p>
                    <div className="toolbar-actions">
                      <button
                        className="button primary session-button"
                        type="button"
                        onClick={() => void handleGenerateBackup()}
                        disabled={generating}
                      >
                        <i className={`pi ${generating ? 'pi-spin pi-spinner' : 'pi-cloud-download'}`} aria-hidden="true" />
                        {generating ? 'Generando…' : 'Generar respaldo'}
                      </button>
                      <button
                        className="button session-button"
                        type="button"
                        onClick={() => void checkStatus()}
                        disabled={generating}
                      >
                        <i className="pi pi-refresh" aria-hidden="true" />
                        Actualizar estado
                      </button>
                      {lastBackup && (
                        <>
                          <button
                            className="button success session-button"
                            type="button"
                            onClick={handleDownloadBackup}
                            title="Archivo íntegro para resguardo y verificación en el sistema"
                          >
                            <i className="pi pi-download" aria-hidden="true" />
                            Descargar copia de seguridad
                          </button>
                          <button
                            className="button session-button"
                            type="button"
                            onClick={handlePrintPdfCertificate}
                          >
                            <i className="pi pi-file-pdf" aria-hidden="true" />
                            Constancia en PDF
                          </button>
                          <button
                            className="button session-button"
                            type="button"
                            onClick={handleDownloadCsvSummary}
                          >
                            <i className="pi pi-file-excel" aria-hidden="true" />
                            Resumen en Excel (CSV)
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {lastBackup && (
                    <div className="sub-panel" style={{ borderTop: '3px solid var(--primary)' }}>
                      <div className="card-header-bar">
                        <h2>Manifiesto de integridad</h2>
                        <span className="status-badge primary">
                          {totalRecords} registros respaldados
                        </span>
                      </div>
                      <dl className="profile-details profile-columns">
                        <div>
                          <dt>Versión del formato</dt>
                          <dd>{lastBackup.manifest.version}</dd>
                        </div>
                        <div>
                          <dt>Fecha de generación</dt>
                          <dd>{formatBackupTimestamp(lastBackup.manifest.timestamp)}</dd>
                        </div>
                        <div>
                          <dt>Solicitado por</dt>
                          <dd>{lastBackup.manifest.solicitado_por}</dd>
                        </div>
                        <div>
                          <dt>Huella de verificación (SHA-256)</dt>
                          <dd>
                            <code style={{ wordBreak: 'break-all' }}>{lastBackup.manifest.sha256_checksum}</code>
                          </dd>
                        </div>
                      </dl>
                      <h3 style={{ marginTop: '1rem', marginBottom: '0.6rem' }}>Resumen de registros incluidos</h3>
                      <div className="collapse-stack">
                        {groupedCounts.map((group) => {
                          const isOpen = openGroup === group.key;
                          return (
                            <div
                              key={group.key}
                              className="collapse-panel"
                              data-open={isOpen ? 'true' : 'false'}
                            >
                              <button
                                type="button"
                                className="collapse-trigger"
                                aria-expanded={isOpen}
                                onClick={() => setOpenGroup(isOpen ? null : group.key)}
                              >
                                <span className="collapse-trigger-title">
                                  <i className={`pi ${group.icon}`} aria-hidden="true" />
                                  {group.title}
                                </span>
                                <span className="collapse-trigger-meta">
                                  <span className="collapse-summary">
                                    {group.subtotal} {group.subtotal === 1 ? 'registro' : 'registros'} · {group.items.length}{' '}
                                    {group.items.length === 1 ? 'sección' : 'secciones'}
                                  </span>
                                  <i className="pi pi-chevron-down collapse-chevron" aria-hidden="true" />
                                </span>
                              </button>
                              <div className="collapse-content" aria-hidden={!isOpen}>
                                <div className="collapse-content-inner">
                                  <div className="collapse-body">
                                    <ul className="protected-modules backup-counts-grid">
                                      {group.items.map((item) => (
                                        <li key={item.key}>
                                          <span>{item.label}</span>
                                          <strong>{item.count}</strong>
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ),
            },
            {
              id: 'verify',
              label: 'Verificar respaldo',
              icon: 'pi-verified',
              allowedRoles: moduleAccess.backups.tabs.verify,
              content: (
                <div className="form-grid">
                  <div className="sub-panel">
                    <h2>Verificar paquete aislado</h2>
                    <p>
                      Comprueba la integridad del archivo. Esta acción <strong>no restaura</strong> datos.
                    </p>
                    <div className="profile-dropzone">
                      <label className="crud-field" style={{ width: '100%', maxWidth: '28rem' }}>
                        Archivo de copia de seguridad
                        <input
                          type="file"
                          accept=".json,application/json"
                          onChange={handleFileUpload}
                          disabled={verifying}
                        />
                      </label>
                      <small>Seleccione el archivo descargado desde «Generar respaldo» (máximo 20 MB)</small>
                    </div>
                    {verifying && (
                      <div className="loading-state" style={{ padding: '1rem' }}>
                        <div className="isoj-spinner sm" role="status" />
                        <span>Verificando integridad…</span>
                      </div>
                    )}
                    {verification && (
                      <div
                        className={`alert-banner ${verification.valid ? 'success' : 'danger'}`}
                        style={{ marginTop: '1rem', marginBottom: 0 }}
                      >
                        <i
                          className={`pi ${verification.valid ? 'pi-check-circle' : 'pi-times-circle'}`}
                          aria-hidden="true"
                        />
                        <div className="alert-body">
                          <strong>{verification.valid ? 'Integridad verificada' : 'Paquete rechazado'}</strong>
                          <div>Estado: {formatVerificationStatus(verification.status)}</div>
                          {verification.message && <div>{verification.message}</div>}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="alert-banner warning" style={{ marginBottom: 0 }}>
                    <i className="pi pi-shield" aria-hidden="true" />
                    <span className="alert-body">
                      El respaldo contiene información sensible. Guárdalo en un lugar seguro.
                    </span>
                  </div>
                </div>
              ),
            },
          ]}
        />
      </section>
    </div>
  );
};
