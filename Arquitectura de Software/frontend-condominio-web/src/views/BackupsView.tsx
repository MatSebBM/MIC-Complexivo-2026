import React, { useCallback, useEffect, useState } from 'react';
import { SectionTabs } from '../components/SectionTabs';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { moduleAccess } from '../config/moduleAccess';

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
                        <button
                          className="button success session-button"
                          type="button"
                          onClick={handleDownloadBackup}
                        >
                          <i className="pi pi-download" aria-hidden="true" />
                          Descargar JSON
                        </button>
                      )}
                    </div>
                  </div>

                  {lastBackup && (
                    <div className="sub-panel" style={{ borderTop: '3px solid var(--primary)' }}>
                      <h2>Manifiesto de integridad</h2>
                      <dl className="profile-details profile-columns">
                        <div>
                          <dt>Versión</dt>
                          <dd>{lastBackup.manifest.version}</dd>
                        </div>
                        <div>
                          <dt>Fecha UTC</dt>
                          <dd>{lastBackup.manifest.timestamp}</dd>
                        </div>
                        <div>
                          <dt>Solicitado por</dt>
                          <dd>{lastBackup.manifest.solicitado_por}</dd>
                        </div>
                        <div>
                          <dt>SHA-256</dt>
                          <dd>
                            <code>{lastBackup.manifest.sha256_checksum}</code>
                          </dd>
                        </div>
                      </dl>
                      <h3 style={{ marginTop: '1rem' }}>Registros incluidos</h3>
                      <ul className="protected-modules">
                        {Object.entries(counts).map(([table, count]) => (
                          <li key={table}>
                            <span>{table}</span>
                            <strong>{count}</strong>
                          </li>
                        ))}
                      </ul>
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
                        Archivo de respaldo (.json)
                        <input
                          type="file"
                          accept=".json,application/json"
                          onChange={handleFileUpload}
                          disabled={verifying}
                        />
                      </label>
                      <small>Tamaño máximo: 20 MB</small>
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
                          <div>
                            Estado: <code>{verification.status}</code>
                          </div>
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
