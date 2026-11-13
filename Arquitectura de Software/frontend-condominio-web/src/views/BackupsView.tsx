import React, { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';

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

  const checkStatus = useCallback(async () => {
    if (!activeConjuntoId || !isAdmin) return;
    try {
      const { data } = await apiClient.get<{ writingPaused: boolean }>(
        `/backups/status/${activeConjuntoId}`,
      );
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
      const { data } = await apiClient.post<BackupPackage>('/backups/export', {
        conjuntoId: activeConjuntoId,
      });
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
      <div className="alert alert-warning">
        El respaldo está disponible únicamente para un Administrador con un conjunto activo.
      </div>
    );
  }

  const counts = lastBackup?.manifest.conteo_registros ?? {};

  return (
    <div className="container-fluid p-0">
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center pb-3 mb-4 border-bottom gap-3">
        <div>
          <h1 className="h3 fw-bold text-dark mb-1">
            <i className="bi bi-database-fill-down text-primary me-2" />Respaldo del conjunto (RF-84)
          </h1>
          <p className="text-secondary small mb-0">
            Exportación coherente de usuarios, roles, propiedades e históricos durante una pausa de escrituras.
          </p>
        </div>
        <span className={`badge ${writingPaused ? 'bg-danger-subtle text-danger' : 'bg-success-subtle text-success'} border px-3 py-2`}>
          <i className={`bi ${writingPaused ? 'bi-pause-circle-fill' : 'bi-play-circle-fill'} me-1`} />
          {writingPaused ? 'Escrituras pausadas' : 'Operación normal'}
        </span>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="row g-4">
        <div className="col-12 col-lg-7">
          <div className="card shadow-sm border-0 mb-4">
            <div className="card-header bg-white d-flex justify-content-between align-items-center">
              <strong>Generar copia por conjunto</strong>
              <span className="badge bg-light text-dark border">
                {activeConjunto?.nombre} ({activeConjunto?.codigo})
              </span>
            </div>
            <div className="card-body">
              <p className="small text-secondary">
                La API bloquea nuevas escrituras, espera las operaciones en curso y valida que ambas bases respondan antes de entregar el paquete.
              </p>
              <div className="d-flex gap-2 flex-wrap">
                <button className="btn btn-primary" type="button" onClick={() => void handleGenerateBackup()} disabled={generating}>
                  {generating ? <><span className="spinner-border spinner-border-sm me-2" />Generando…</> : <><i className="bi bi-cloud-arrow-down-fill me-2" />Generar respaldo</>}
                </button>
                <button className="btn btn-outline-secondary" type="button" onClick={() => void checkStatus()} disabled={generating}>
                  <i className="bi bi-arrow-clockwise me-2" />Actualizar estado
                </button>
                {lastBackup && <button className="btn btn-success" type="button" onClick={handleDownloadBackup}>
                  <i className="bi bi-download me-2" />Descargar JSON
                </button>}
              </div>
            </div>
          </div>

          {lastBackup && (
            <div className="card shadow-sm border-0 border-top border-primary border-3">
              <div className="card-body small">
                <h2 className="h6 fw-bold">Manifiesto de integridad</h2>
                <dl className="row mb-3">
                  <dt className="col-sm-4">Versión</dt><dd className="col-sm-8">{lastBackup.manifest.version}</dd>
                  <dt className="col-sm-4">Fecha UTC</dt><dd className="col-sm-8">{lastBackup.manifest.timestamp}</dd>
                  <dt className="col-sm-4">Solicitado por</dt><dd className="col-sm-8 text-break">{lastBackup.manifest.solicitado_por}</dd>
                  <dt className="col-sm-4">SHA-256</dt><dd className="col-sm-8"><code className="text-break">{lastBackup.manifest.sha256_checksum}</code></dd>
                </dl>
                <h3 className="h6">Registros incluidos</h3>
                <div className="row g-2">
                  {Object.entries(counts).map(([table, count]) => (
                    <div className="col-12 col-md-6" key={table}>
                      <span className="d-flex justify-content-between border rounded p-2"><span>{table}</span><strong>{count}</strong></span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="col-12 col-lg-5">
          <div className="card shadow-sm border-0 mb-4">
            <div className="card-header bg-white"><strong>Verificar paquete aislado</strong></div>
            <div className="card-body">
              <p className="small text-secondary">
                Comprueba el checksum, las tablas y los conteos del paquete sin escribir en producción. Esta acción <strong>no restaura</strong> datos.
              </p>
              <input type="file" accept=".json,application/json" className="form-control form-control-sm" onChange={handleFileUpload} disabled={verifying} />
              {verifying && <div className="text-primary small mt-3"><span className="spinner-border spinner-border-sm me-2" />Verificando integridad…</div>}
              {verification && (
                <div className={`alert mt-3 mb-0 ${verification.valid ? 'alert-success' : 'alert-danger'}`}>
                  <strong>{verification.valid ? 'Integridad verificada' : 'Paquete rechazado'}</strong>
                  <div className="small">Estado: <code>{verification.status}</code></div>
                  {verification.message && <div className="small mt-1">{verification.message}</div>}
                </div>
              )}
            </div>
          </div>
          <div className="alert alert-warning small">
            <i className="bi bi-shield-exclamation me-1" />El JSON contiene hashes de credenciales y registros históricos. Guárdelo en almacenamiento protegido; la restauración real se ejecuta únicamente mediante el procedimiento CLI en una base aislada.
          </div>
        </div>
      </div>
    </div>
  );
};
