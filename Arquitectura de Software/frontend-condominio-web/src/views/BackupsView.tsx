import React, { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';

interface BackupManifest {
  version: string;
  timestamp: string;
  solicitado_por: string;
  conjunto_id: number;
  conjunto_nombre: string;
  sha256_checksum: string;
  conteo_registros: {
    usuarios_asignados: number;
    unidades_inmobiliarias: number;
    titularidades: number;
    anexos: number;
    areas_comunes: number;
    legacy_occupancies: number;
    legacy_vehicles: number;
  };
}

interface BackupPackage {
  manifest: BackupManifest;
  data: any;
}

interface VerificationResult {
  valid: boolean;
  status: string;
  checksumVerified?: boolean;
  sha256?: string;
  conjuntoId?: number;
  timestamp?: string;
  conteoVerificado?: Record<string, number>;
  advertenciasSensibilidad?: string;
  issues?: string[];
  countMismatches?: string[];
  error?: string;
}

export const BackupsView: React.FC = () => {
  const { user } = useAuth();
  const activeConjuntoId = user?.activeConjunto?.id || 1;
  const activeConjuntoNombre = user?.activeConjunto?.nombre || 'Conjunto Residencial';
  const activeConjuntoCodigo = user?.activeConjunto?.codigo || 'CONJ-001';

  const [writingPaused, setWritingPaused] = useState<boolean>(false);
  const [generating, setGenerating] = useState<boolean>(false);
  const [lastBackup, setLastBackup] = useState<BackupPackage | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Verificación de respaldo
  const [verifying, setVerifying] = useState<boolean>(false);
  const [verificationResult, setVerificationResult] = useState<VerificationResult | null>(null);

  const checkStatus = async () => {
    try {
      const { data } = await apiClient.get<{ writingPaused: boolean }>(
        `/backups/status/${activeConjuntoId}`
      );
      setWritingPaused(data.writingPaused);
    } catch {
      // Ignorar fallo puntual de lectura de estado
    }
  };

  useEffect(() => {
    checkStatus();
    const interval = setInterval(checkStatus, 15000);
    return () => clearInterval(interval);
  }, [activeConjuntoId]);

  // Generar respaldo coherente (RF-84)
  const handleGenerateBackup = async () => {
    try {
      setGenerating(true);
      setErrorMessage(null);
      setSuccessMessage(null);

      const { data } = await apiClient.post<BackupPackage>('/backups/export', {
        conjuntoId: activeConjuntoId,
      });

      setLastBackup(data);
      setSuccessMessage(
        `Copia de seguridad coherente generada con éxito para ${data.manifest.conjunto_nombre}.`
      );
      checkStatus();
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        'Error al generar el respaldo coherente. Verifique la conexión con los microservicios.';
      setErrorMessage(typeof msg === 'string' ? msg : JSON.stringify(msg));
    } finally {
      setGenerating(false);
    }
  };

  // Descargar archivo JSON del respaldo
  const handleDownloadBackup = () => {
    if (!lastBackup) return;
    const blob = new Blob([JSON.stringify(lastBackup, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup_${activeConjuntoCodigo}_${lastBackup.manifest.timestamp.replace(/[:.]/g, '-')}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Verificar paquete de respaldo en entorno aislado
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        setVerifying(true);
        setVerificationResult(null);
        const content = event.target?.result as string;
        const parsed = JSON.parse(content);

        const { data } = await apiClient.post<VerificationResult>(
          '/backups/verify-restore',
          parsed
        );
        setVerificationResult(data);
      } catch (err: any) {
        setVerificationResult({
          valid: false,
          status: 'ERROR_ARCHIVO_INVALIDO',
          error:
            err.response?.data?.message ||
            'El archivo seleccionado no es un paquete JSON de respaldo válido.',
        });
      } finally {
        setVerifying(false);
        e.target.value = '';
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="container-fluid p-0">
      {/* Encabezado */}
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center pb-3 mb-4 border-bottom gap-3">
        <div>
          <h1 className="h3 fw-bold text-dark mb-1 d-flex align-items-center gap-2">
            <i className="bi bi-database-fill-down text-primary"></i>
            Respaldo Coherente & Verificación de Restauración (RF-84)
          </h1>
          <p className="text-secondary small mb-0">
            Exportación completa de usuarios, roles, unidades y catálogo bajo pausa controlada de escrituras y validación criptográfica SHA-256.
          </p>
        </div>
        <div className="d-flex align-items-center gap-2">
          {writingPaused ? (
            <span className="badge bg-danger-subtle text-danger border border-danger-subtle px-3 py-2 d-flex align-items-center gap-1.5">
              <i className="bi bi-pause-circle-fill"></i>
              <span>Escrituras Pausadas</span>
            </span>
          ) : (
            <span className="badge bg-success-subtle text-success border border-success-subtle px-3 py-2 d-flex align-items-center gap-1.5">
              <i className="bi bi-play-circle-fill"></i>
              <span>Operación Normal</span>
            </span>
          )}
          <button
            onClick={checkStatus}
            className="btn btn-outline-secondary btn-sm"
            type="button"
            title="Actualizar estado del semáforo"
          >
            <i className="bi bi-arrow-clockwise"></i>
          </button>
        </div>
      </div>

      {/* Alertas */}
      {errorMessage && (
        <div className="alert alert-danger d-flex align-items-center gap-2 shadow-sm mb-4">
          <i className="bi bi-exclamation-octagon-fill fs-5"></i>
          <div className="small flex-grow-1">{errorMessage}</div>
          <button
            type="button"
            className="btn-close"
            onClick={() => setErrorMessage(null)}
          ></button>
        </div>
      )}

      {successMessage && (
        <div className="alert alert-success d-flex align-items-center gap-2 shadow-sm mb-4">
          <i className="bi bi-check-circle-fill fs-5"></i>
          <div className="small flex-grow-1">{successMessage}</div>
          <button
            type="button"
            className="btn-close"
            onClick={() => setSuccessMessage(null)}
          ></button>
        </div>
      )}

      <div className="row g-4">
        {/* Columna Izquierda: Generación de Respaldo */}
        <div className="col-12 col-lg-7">
          <div className="card shadow-sm border-0 mb-4">
            <div className="card-header bg-white py-3 border-bottom d-flex align-items-center justify-content-between">
              <h2 className="h6 fw-bold mb-0 text-dark d-flex align-items-center gap-2">
                <i className="bi bi-archive-fill text-primary"></i>
                Generador de Respaldo por Conjunto
              </h2>
              <span className="badge bg-light text-dark border">
                {activeConjuntoNombre} ({activeConjuntoCodigo})
              </span>
            </div>
            <div className="card-body p-4">
              <p className="text-secondary small mb-4">
                La solicitud de respaldo inicia una <strong>pausa transaccional temporal de escrituras</strong> en el conjunto activo, espera el drenaje de peticiones concurrentes y extrae una copia consistente de:
              </p>

              <div className="row g-2 mb-4 small text-secondary">
                <div className="col-6 col-md-4">
                  <div className="p-2 border rounded-2 bg-light">
                    <i className="bi bi-people me-1 text-primary"></i>
                    <strong>Usuarios & Roles</strong>
                  </div>
                </div>
                <div className="col-6 col-md-4">
                  <div className="p-2 border rounded-2 bg-light">
                    <i className="bi bi-houses me-1 text-primary"></i>
                    <strong>Catastro & MER</strong>
                  </div>
                </div>
                <div className="col-6 col-md-4">
                  <div className="p-2 border rounded-2 bg-light">
                    <i className="bi bi-person-lines-fill me-1 text-primary"></i>
                    <strong>Titularidades</strong>
                  </div>
                </div>
                <div className="col-6 col-md-4">
                  <div className="p-2 border rounded-2 bg-light">
                    <i className="bi bi-box-seam me-1 text-primary"></i>
                    <strong>Anexos & Áreas</strong>
                  </div>
                </div>
                <div className="col-6 col-md-4">
                  <div className="p-2 border rounded-2 bg-light">
                    <i className="bi bi-clock-history me-1 text-primary"></i>
                    <strong>Históricos (RN-17)</strong>
                  </div>
                </div>
                <div className="col-6 col-md-4">
                  <div className="p-2 border rounded-2 bg-light">
                    <i className="bi bi-shield-check me-1 text-primary"></i>
                    <strong>Hash SHA-256</strong>
                  </div>
                </div>
              </div>

              <div className="d-flex align-items-center gap-3">
                <button
                  type="button"
                  className="btn btn-primary d-flex align-items-center gap-2"
                  onClick={handleGenerateBackup}
                  disabled={generating}
                >
                  {generating ? (
                    <>
                      <div className="spinner-border spinner-border-sm" role="status"></div>
                      <span>Pausando escrituras y volcando...</span>
                    </>
                  ) : (
                    <>
                      <i className="bi bi-cloud-arrow-down-fill fs-5"></i>
                      <span>Generar Respaldo Coherente</span>
                    </>
                  )}
                </button>

                {lastBackup && (
                  <button
                    type="button"
                    className="btn btn-success d-flex align-items-center gap-2"
                    onClick={handleDownloadBackup}
                  >
                    <i className="bi bi-download"></i>
                    <span>Descargar JSON</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Manifiesto del Último Respaldo Generado */}
          {lastBackup && (
            <div className="card shadow-sm border-0 border-top border-primary border-3">
              <div className="card-header bg-white py-3 border-bottom d-flex align-items-center justify-content-between">
                <h3 className="h6 fw-bold mb-0 text-dark d-flex align-items-center gap-2">
                  <i className="bi bi-file-earmark-check-fill text-success"></i>
                  Manifiesto de Integridad Criptográfica
                </h3>
                <span className="badge bg-success-subtle text-success border border-success-subtle">
                  SHA-256 Verificado
                </span>
              </div>
              <div className="card-body p-4 small">
                <div className="row g-3 mb-3">
                  <div className="col-6">
                    <span className="text-muted d-block">Fecha y Hora UTC:</span>
                    <strong>{lastBackup.manifest.timestamp}</strong>
                  </div>
                  <div className="col-6">
                    <span className="text-muted d-block">Solicitado por:</span>
                    <strong>{lastBackup.manifest.solicitado_por}</strong>
                  </div>
                  <div className="col-12">
                    <span className="text-muted d-block">Checksum SHA-256 (RFC 8785):</span>
                    <code className="text-break bg-light p-1.5 rounded-2 d-block border" style={{ fontSize: '0.72rem' }}>
                      {lastBackup.manifest.sha256_checksum}
                    </code>
                  </div>
                </div>

                <h4 className="h6 fw-bold text-dark border-bottom pb-2 mb-2">Conteo de Registros Exportados:</h4>
                <ul className="list-group list-group-flush border rounded-2">
                  <li className="list-group-item d-flex justify-content-between align-items-center py-2">
                    <span>Usuarios y Roles Asignados</span>
                    <span className="badge bg-primary rounded-pill">
                      {lastBackup.manifest.conteo_registros.usuarios_asignados}
                    </span>
                  </li>
                  <li className="list-group-item d-flex justify-content-between align-items-center py-2">
                    <span>Unidades Inmobiliarias (MER 10 Tablas)</span>
                    <span className="badge bg-secondary rounded-pill">
                      {lastBackup.manifest.conteo_registros.unidades_inmobiliarias}
                    </span>
                  </li>
                  <li className="list-group-item d-flex justify-content-between align-items-center py-2">
                    <span>Titularidades Registradas</span>
                    <span className="badge bg-secondary rounded-pill">
                      {lastBackup.manifest.conteo_registros.titularidades}
                    </span>
                  </li>
                  <li className="list-group-item d-flex justify-content-between align-items-center py-2">
                    <span>Anexos (Parqueaderos, Bodegas)</span>
                    <span className="badge bg-secondary rounded-pill">
                      {lastBackup.manifest.conteo_registros.anexos}
                    </span>
                  </li>
                  <li className="list-group-item d-flex justify-content-between align-items-center py-2">
                    <span>Áreas Comunes</span>
                    <span className="badge bg-secondary rounded-pill">
                      {lastBackup.manifest.conteo_registros.areas_comunes}
                    </span>
                  </li>
                  <li className="list-group-item d-flex justify-content-between align-items-center py-2">
                    <span>Registros de Ocupación Heredados (Legacy)</span>
                    <span className="badge bg-info-subtle text-dark rounded-pill">
                      {lastBackup.manifest.conteo_registros.legacy_occupancies}
                    </span>
                  </li>
                  <li className="list-group-item d-flex justify-content-between align-items-center py-2">
                    <span>Censo Vehicular Heredado (Legacy)</span>
                    <span className="badge bg-info-subtle text-dark rounded-pill">
                      {lastBackup.manifest.conteo_registros.legacy_vehicles}
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* Columna Derecha: Verificación en Entorno Aislado */}
        <div className="col-12 col-lg-5">
          <div className="card shadow-sm border-0 mb-4">
            <div className="card-header bg-white py-3 border-bottom">
              <h2 className="h6 fw-bold mb-0 text-dark d-flex align-items-center gap-2">
                <i className="bi bi-shield-check text-warning"></i>
                Verificación de Restauración en Entorno Aislado
              </h2>
            </div>
            <div className="card-body p-4">
              <p className="text-secondary small mb-3">
                Permite cargar cualquier archivo JSON de respaldo para verificar su <strong>autenticidad criptográfica SHA-256</strong>, integridad de claves foráneas y consistencia de conteos sin sobreescribir la base de datos de producción.
              </p>

              <div className="mb-3">
                <label className="form-label small fw-semibold text-dark">
                  Cargar Archivo de Respaldo (.json):
                </label>
                <input
                  type="file"
                  accept=".json,application/json"
                  className="form-control form-control-sm"
                  onChange={handleFileUpload}
                  disabled={verifying}
                />
              </div>

              {verifying && (
                <div className="d-flex align-items-center gap-2 text-primary small my-3">
                  <div className="spinner-border spinner-border-sm" role="status"></div>
                  <span>Calculando checksum SHA-256 y relaciones en sandbox...</span>
                </div>
              )}

              {/* Resultado de la Verificación */}
              {verificationResult && (
                <div
                  className={`p-3 rounded-3 border small ${
                    verificationResult.valid
                      ? 'bg-success-subtle border-success-subtle'
                      : 'bg-danger-subtle border-danger-subtle'
                  }`}
                >
                  <div className="d-flex align-items-center gap-2 mb-2">
                    <i
                      className={`bi ${
                        verificationResult.valid
                          ? 'bi-check-circle-fill text-success fs-5'
                          : 'bi-x-circle-fill text-danger fs-5'
                      }`}
                    ></i>
                    <strong className={verificationResult.valid ? 'text-success' : 'text-danger'}>
                      {verificationResult.valid
                        ? 'Paquete Íntegro y Confiable'
                        : 'Fallo de Integridad o Formato Inválido'}
                    </strong>
                  </div>

                  <p className="mb-2 text-secondary" style={{ fontSize: '0.78rem' }}>
                    <strong>Estado:</strong> <code>{verificationResult.status}</code>
                  </p>

                  {verificationResult.error && (
                    <div className="text-danger mb-2" style={{ fontSize: '0.78rem' }}>
                      {verificationResult.error}
                    </div>
                  )}

                  {verificationResult.advertenciasSensibilidad && (
                    <div className="p-2 rounded bg-white bg-opacity-75 border text-dark mb-2" style={{ fontSize: '0.72rem' }}>
                      <i className="bi bi-shield-exclamation text-warning me-1"></i>
                      {verificationResult.advertenciasSensibilidad}
                    </div>
                  )}

                  {verificationResult.issues && verificationResult.issues.length > 0 && (
                    <div className="mt-2 text-danger" style={{ fontSize: '0.72rem' }}>
                      <strong>Inconsistencias Relacionales:</strong>
                      <ul className="mb-0 ps-3">
                        {verificationResult.issues.map((issue, idx) => (
                          <li key={idx}>{issue}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Guía Técnica y Normativa */}
          <div className="card shadow-sm border-0 bg-light">
            <div className="card-body p-3 small text-secondary">
              <h3 className="h6 fw-bold text-dark mb-2 d-flex align-items-center gap-1.5">
                <i className="bi bi-info-circle-fill text-primary"></i>
                Cumplimiento RF-84 / RN-17
              </h3>
              <p className="mb-1" style={{ fontSize: '0.75rem' }}>
                * <strong>Pausa de Escrituras:</strong> Se gestiona mediante un semáforo atómico en memoria por cada conjunto, liberado incondicionalmente en bloque <code>finally</code>.
              </p>
              <p className="mb-1" style={{ fontSize: '0.75rem' }}>
                * <strong>Sensibilidad:</strong> El respaldo incluye credenciales cifradas y catastro. Solo los perfiles <strong>ADMIN</strong> y <strong>PRESIDENTE</strong> están autorizados a solicitarlo.
              </p>
              <p className="mb-0" style={{ fontSize: '0.75rem' }}>
                * <strong>Conservación:</strong> No se descartan datos heredados que no forman parte de las 10 tablas del MER vigente (ocupación y vehículos).
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

