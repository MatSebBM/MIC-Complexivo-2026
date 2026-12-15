import React, { useEffect, useMemo, useState } from 'react';
import { formatAlicuota } from '../utils/formatAlicuota';
import axios from 'axios';
import { apiClient } from '../api/client';

export type SectorTipo = 'ETAPA' | 'MANZANA' | 'BLOQUE' | 'PISO';

export interface SectorItem {
  id: string;
  tipo: SectorTipo;
  codigo: string;
  nombre: string;
  padre_id: string | null;
  descripcion?: string | null;
  numero_nivel?: number | null;
}

export interface ViviendaItem {
  id: string;
  codigo: string;
  tipo: string;
  ubicacion: string;
  area_m2: string;
  alicuota_pct: string;
  activa: boolean;
  sector_id: string | null;
  propietario_actual?: string | null;
  ocupante_actual?: string | null;
  ocupacion_tipo?: string | null;
}

interface SiguienteCodigoResponse {
  tipo: string;
  prefijo: string;
  numero: number;
  codigo: string;
  nombre_sugerido: string;
  numero_nivel_sugerido: number | null;
}

interface Props {
  sectores: SectorItem[];
  viviendas: ViviendaItem[];
  alicuotaActual: number;
  onRefresh: () => Promise<void>;
  onFeedback: (msg: string) => void;
  onError: (msg: string) => void;
}

type SubView = 'etapas' | 'manzanas' | 'casas' | 'bloques';

type DialogState =
  | { kind: 'etapa' }
  | { kind: 'manzana'; etapaId: string }
  | { kind: 'bloque'; etapaId: string; manzanaId: string }
  | { kind: 'piso'; bloqueId: string }
  | { kind: 'casa'; etapaId: string; manzanaId: string }
  | { kind: 'masivo-casas'; etapaId: string; manzanaId: string }
  | { kind: 'departamento'; bloqueId: string; pisoId: string };

const extractError = (err: unknown) => {
  if (axios.isAxiosError(err)) {
    const detail = err.response?.data?.detail;
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail) && detail[0]?.msg) return String(detail[0].msg);
  }
  return 'No se pudo completar la operación. Verifique los datos.';
};

export const ConjuntoEstructuraPanel: React.FC<Props> = ({
  sectores,
  viviendas,
  alicuotaActual,
  onRefresh,
  onFeedback,
  onError,
}) => {
  const [subView, setSubView] = useState<SubView>('etapas');
  const [selectedEtapaId, setSelectedEtapaId] = useState('');
  const [selectedManzanaId, setSelectedManzanaId] = useState('');
  const [expandedBlocks, setExpandedBlocks] = useState<Record<string, boolean>>({});
  const [expandedFloors, setExpandedFloors] = useState<Record<string, boolean>>({});

  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [preview, setPreview] = useState<SiguienteCodigoResponse | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dialogError, setDialogError] = useState('');

  // Form states for modal
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [numeroNivel, setNumeroNivel] = useState('1');
  const [areaM2, setAreaM2] = useState('100');
  const [alicuotaPct, setAlicuotaPct] = useState('1');
  const [ubicacion, setUbicacion] = useState('');
  const [cantidadMasiva, setCantidadMasiva] = useState('10');

  const etapas = useMemo(() => sectores.filter((s) => s.tipo === 'ETAPA'), [sectores]);
  const manzanas = useMemo(() => sectores.filter((s) => s.tipo === 'MANZANA'), [sectores]);
  const bloques = useMemo(() => sectores.filter((s) => s.tipo === 'BLOQUE'), [sectores]);
  const pisos = useMemo(() => sectores.filter((s) => s.tipo === 'PISO'), [sectores]);

  const effectiveEtapaId = useMemo(() => {
    if (selectedEtapaId === '__ALL__') return '__ALL__';
    if (selectedEtapaId && etapas.some((e) => e.id === selectedEtapaId)) return selectedEtapaId;
    return etapas[0]?.id ?? '';
  }, [selectedEtapaId, etapas]);

  const manzanasFiltradasTabla = useMemo(() => {
    if (effectiveEtapaId === '__ALL__' || !effectiveEtapaId) return manzanas;
    return manzanas.filter((m) => m.padre_id === effectiveEtapaId);
  }, [manzanas, effectiveEtapaId]);

  const etapaParaCascada = effectiveEtapaId === '__ALL__' ? (etapas[0]?.id ?? '') : effectiveEtapaId;

  const manzanasDeEtapa = useMemo(
    () => manzanas.filter((m) => m.padre_id === etapaParaCascada),
    [manzanas, etapaParaCascada],
  );

  const effectiveManzanaId = useMemo(() => {
    if (selectedManzanaId && manzanasDeEtapa.some((m) => m.id === selectedManzanaId)) return selectedManzanaId;
    return manzanasDeEtapa[0]?.id ?? '';
  }, [selectedManzanaId, manzanasDeEtapa]);

  const getManzanaStatus = (manzanaId: string) => {
    const blocksCount = bloques.filter((b) => b.padre_id === manzanaId).length;
    const housesCount = viviendas.filter((v) => v.sector_id === manzanaId && v.tipo === 'CASA' && v.activa).length;
    if (blocksCount > 0) return { mode: 'BLOQUES' as const, count: blocksCount };
    if (housesCount > 0) return { mode: 'CASAS' as const, count: housesCount };
    return { mode: 'VACIA' as const, count: 0 };
  };

  const etapaNombre = (etapaId: string | null) => {
    const e = etapas.find((item) => item.id === etapaId);
    return e ? `${e.codigo} · ${e.nombre}` : 'Sin etapa';
  };

  const openDialog = (nextDialog: DialogState) => {
    setDialog(nextDialog);
    setDialogError('');
    setPreview(null);
    setNombre('');
    setDescripcion('');
    setUbicacion('');
    setAreaM2('100');
    setAlicuotaPct('1');
    setCantidadMasiva('10');
  };

  const previewKey = dialog
    ? `${dialog.kind}:${dialog.kind === 'piso' ? dialog.bloqueId : ''}`
    : '';

  // Consultar el siguiente código secuencial automáticamente al abrir el modal o cambiar el bloque en piso
  useEffect(() => {
    if (!dialog) return;
    const controller = new AbortController();
    const tipoMap: Record<DialogState['kind'], string> = {
      etapa: 'ETAPA',
      manzana: 'MANZANA',
      bloque: 'BLOQUE',
      piso: 'PISO',
      casa: 'CASA',
      'masivo-casas': 'CASA',
      departamento: 'DEPARTAMENTO',
    };
    const tipo = tipoMap[dialog.kind];
    const padreId = dialog.kind === 'piso' ? dialog.bloqueId : undefined;

    setLoadingPreview(true);
    apiClient
      .get<SiguienteCodigoResponse>('/catastro/siguiente-codigo', {
        params: { tipo, ...(padreId ? { padre_id: padreId } : {}) },
        signal: controller.signal,
      })
      .then(({ data }) => {
        setPreview(data);
        setNombre(data.nombre_sugerido);
        if (data.numero_nivel_sugerido != null) {
          setNumeroNivel(String(data.numero_nivel_sugerido));
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setDialogError(extractError(err));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingPreview(false);
      });

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewKey]);

  const handleDialogSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!dialog || saving) return;
    setSaving(true);
    setDialogError('');
    onError('');

    try {
      if (dialog.kind === 'etapa') {
        const { data } = await apiClient.post<SectorItem>('/catastro/sectores', {
          tipo: 'ETAPA',
          codigo: preview?.codigo,
          nombre: nombre.trim() || preview?.nombre_sugerido,
          descripcion: descripcion.trim() || null,
        });
        setSelectedEtapaId(data.id);
        await onRefresh();
        onFeedback(`Etapa ${data.codigo} registrada correctamente.`);
      } else if (dialog.kind === 'manzana') {
        if (!dialog.etapaId) {
          setDialogError('Debe seleccionar la etapa a la que pertenece la manzana.');
          setSaving(false);
          return;
        }
        const { data } = await apiClient.post<SectorItem>('/catastro/sectores', {
          tipo: 'MANZANA',
          padre_id: dialog.etapaId,
          codigo: preview?.codigo,
          nombre: nombre.trim() || preview?.nombre_sugerido,
          descripcion: descripcion.trim() || null,
        });
        setSelectedEtapaId(dialog.etapaId);
        setSelectedManzanaId(data.id);
        await onRefresh();
        onFeedback(`Manzana ${data.codigo} registrada en ${etapaNombre(dialog.etapaId)}.`);
      } else if (dialog.kind === 'bloque') {
        if (!dialog.manzanaId) {
          setDialogError('Debe seleccionar la manzana a la que pertenece el bloque.');
          setSaving(false);
          return;
        }
        const { data } = await apiClient.post<SectorItem>('/catastro/sectores', {
          tipo: 'BLOQUE',
          padre_id: dialog.manzanaId,
          codigo: preview?.codigo,
          nombre: nombre.trim() || preview?.nombre_sugerido,
          descripcion: descripcion.trim() || null,
        });
        setExpandedBlocks((prev) => ({ ...prev, [data.id]: true }));
        await onRefresh();
        onFeedback(`Bloque ${data.codigo} registrado correctamente.`);
      } else if (dialog.kind === 'piso') {
        if (!dialog.bloqueId) {
          setDialogError('Debe seleccionar el bloque al que pertenece el piso.');
          setSaving(false);
          return;
        }
        const { data } = await apiClient.post<SectorItem>('/catastro/sectores', {
          tipo: 'PISO',
          padre_id: dialog.bloqueId,
          codigo: preview?.codigo,
          nombre: nombre.trim() || preview?.nombre_sugerido,
          numero_nivel: Number(numeroNivel),
          descripcion: descripcion.trim() || null,
        });
        setExpandedBlocks((prev) => ({ ...prev, [dialog.bloqueId]: true }));
        setExpandedFloors((prev) => ({ ...prev, [data.id]: true }));
        await onRefresh();
        onFeedback(`Piso ${data.codigo} (Nivel ${data.numero_nivel}) registrado correctamente.`);
      } else if (dialog.kind === 'casa') {
        if (!dialog.manzanaId) {
          setDialogError('Debe seleccionar la manzana a la que pertenece la casa.');
          setSaving(false);
          return;
        }
        const { data } = await apiClient.post<ViviendaItem>('/catastro/viviendas', {
          tipo: 'CASA',
          sector_id: dialog.manzanaId,
          codigo: preview?.codigo,
          ubicacion: ubicacion.trim() || null,
          area_m2: Number(areaM2),
          alicuota_pct: Number(alicuotaPct),
        });
        await onRefresh();
        onFeedback(`Casa ${data.codigo} registrada correctamente.`);
      } else if (dialog.kind === 'masivo-casas') {
        if (!dialog.manzanaId) {
          setDialogError('Debe seleccionar la manzana donde se crearán las casas.');
          setSaving(false);
          return;
        }
        const { data } = await apiClient.post<{
          creadas: number;
          codigo_inicio: string;
          codigo_fin: string;
        }>('/catastro/viviendas/masivo', {
          sector_id: dialog.manzanaId,
          cantidad: Number(cantidadMasiva),
          area_m2: Number(areaM2),
          alicuota_pct: Number(alicuotaPct),
          ubicacion_base: ubicacion.trim() || null,
        });
        await onRefresh();
        onFeedback(
          `Se registraron ${data.creadas} casas masivamente (${data.codigo_inicio} hasta ${data.codigo_fin}).`,
        );
      } else if (dialog.kind === 'departamento') {
        if (!dialog.pisoId) {
          setDialogError('Debe seleccionar el piso al que pertenece el departamento.');
          setSaving(false);
          return;
        }
        const { data } = await apiClient.post<ViviendaItem>('/catastro/viviendas', {
          tipo: 'DEPARTAMENTO',
          sector_id: dialog.pisoId,
          codigo: preview?.codigo,
          ubicacion: ubicacion.trim() || null,
          area_m2: Number(areaM2),
          alicuota_pct: Number(alicuotaPct),
        });
        await onRefresh();
        onFeedback(`Departamento ${data.codigo} registrado correctamente.`);
      }
      setDialog(null);
    } catch (err) {
      setDialogError(extractError(err));
    } finally {
      setSaving(false);
    }
  };

  const manzanaActualStatus = effectiveManzanaId ? getManzanaStatus(effectiveManzanaId) : null;
  const casasEnManzana = useMemo(
    () => viviendas.filter((v) => v.sector_id === effectiveManzanaId && v.tipo === 'CASA'),
    [viviendas, effectiveManzanaId],
  );
  const bloquesEnManzana = useMemo(
    () => bloques.filter((b) => b.padre_id === effectiveManzanaId),
    [bloques, effectiveManzanaId],
  );

  // Vista previa en vivo del rango masivo
  const masivoCount = Math.max(1, Math.min(200, Number(cantidadMasiva) || 1));
  const masivoStart = preview?.numero ?? 1;
  const masivoEnd = masivoStart + masivoCount - 1;
  const masivoAliTotal = (Number(alicuotaPct) || 0) * masivoCount;
  const masivoAliResultante = alicuotaActual + masivoAliTotal;

  // Validación en vivo de exclusividad XOR dentro del modal cuando el usuario cambia de manzana
  const dialogManzanaConflict = useMemo(() => {
    if (!dialog) return '';
    if (dialog.kind === 'casa' || dialog.kind === 'masivo-casas') {
      if (!dialog.manzanaId) return '';
      const st = getManzanaStatus(dialog.manzanaId);
      if (st.mode === 'BLOQUES') {
        return 'Esta manzana ya contiene bloques; una manzana puede tener bloques o casas, pero no ambos.';
      }
    }
    if (dialog.kind === 'bloque' && dialog.manzanaId) {
      const st = getManzanaStatus(dialog.manzanaId);
      if (st.mode === 'CASAS') {
        return 'Esta manzana ya tiene casas registradas; una manzana puede tener bloques o casas, pero no ambos.';
      }
    }
    return '';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialog, bloques, viviendas]);

  const dialogTitleMap: Record<DialogState['kind'], string> = {
    etapa: 'Nueva etapa (ETP-000)',
    manzana: 'Nueva manzana (MZN-000)',
    bloque: 'Nuevo bloque (BLQ-000)',
    piso: 'Nuevo piso (PIS-000)',
    casa: 'Nueva casa (CAS-000)',
    'masivo-casas': 'Registro masivo de casas (CAS-000)',
    departamento: 'Nuevo departamento (DEP-000)',
  };

  return (
    <div className="form-grid">
      {/* Sub-pestañas guiadas por agcudco/ms-config-conjunto */}
      <div className="etapas-tabs" role="tablist" aria-label="Estructura jerárquica del conjunto">
        <button
          type="button"
          role="tab"
          className="etapas-tab"
          aria-selected={subView === 'etapas'}
          onClick={() => setSubView('etapas')}
        >
          <i className="pi pi-flag" aria-hidden="true" />
          <span>1. Etapas ({etapas.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          className="etapas-tab"
          aria-selected={subView === 'manzanas'}
          onClick={() => setSubView('manzanas')}
        >
          <i className="pi pi-th-large" aria-hidden="true" />
          <span>2. Manzanas ({manzanas.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          className="etapas-tab"
          aria-selected={subView === 'casas'}
          onClick={() => setSubView('casas')}
        >
          <i className="pi pi-home" aria-hidden="true" />
          <span>3A. Casas en Manzana</span>
        </button>
        <button
          type="button"
          role="tab"
          className="etapas-tab"
          aria-selected={subView === 'bloques'}
          onClick={() => setSubView('bloques')}
        >
          <i className="pi pi-building" aria-hidden="true" />
          <span>3B. Bloques y Pisos</span>
        </button>
      </div>

      {/* 1. ETAPAS */}
      {subView === 'etapas' && (
        <section className="sub-panel">
          <div className="card-header-bar">
            <div>
              <h2>Gestión de etapas</h2>
              <p className="card-subtitle">
                Al crear una etapa se asigna automáticamente el formato secuencial <code>ETP-001</code>, <code>ETP-002</code>…
              </p>
            </div>
            <button
              type="button"
              className="button primary session-button"
              onClick={() => openDialog({ kind: 'etapa' })}
            >
              <i className="pi pi-plus" aria-hidden="true" />
              Nueva etapa
            </button>
          </div>

          <div className="crud-table-scroll">
            <table className="admin-records" aria-label="Listado de etapas">
              <thead>
                <tr>
                  <th scope="col">Código</th>
                  <th scope="col">Nombre</th>
                  <th scope="col">Observaciones</th>
                  <th scope="col">Manzanas</th>
                  <th scope="col" className="table-actions">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody>
                {etapas.map((etapa) => {
                  const countMzn = manzanas.filter((m) => m.padre_id === etapa.id).length;
                  return (
                    <tr key={etapa.id}>
                      <td>
                        <code>{etapa.codigo}</code>
                      </td>
                      <td>
                        <strong>{etapa.nombre}</strong>
                      </td>
                      <td>{etapa.descripcion || '—'}</td>
                      <td>
                        <span className="status-badge primary">{countMzn} manzanas</span>
                      </td>
                      <td className="table-actions">
                        <div className="role-actions">
                          <button
                            type="button"
                            className="button compact"
                            onClick={() => {
                              setSelectedEtapaId(etapa.id);
                              setSubView('manzanas');
                            }}
                          >
                            <i className="pi pi-th-large" aria-hidden="true" />
                            Manzanas
                          </button>
                          <button
                            type="button"
                            className="button compact primary"
                            onClick={() => {
                              setSelectedEtapaId(etapa.id);
                              openDialog({ kind: 'manzana', etapaId: etapa.id });
                            }}
                          >
                            <i className="pi pi-plus" aria-hidden="true" />
                            Nueva manzana
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!etapas.length && (
                  <tr>
                    <td colSpan={5}>No hay etapas registradas. Crea la primera etapa (ETP-001).</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 2. MANZANAS */}
      {subView === 'manzanas' && (
        <section className="sub-panel form-grid">
          <div className="card-header-bar" style={{ marginBottom: 0 }}>
            <div>
              <h2>Gestión de manzanas</h2>
              <p className="card-subtitle">
                Selecciona la etapa para filtrar o elige la etapa al crear una nueva manzana secuencial (<code>MZN-001</code>, <code>MZN-002</code>…).
              </p>
            </div>
            {etapas.length > 0 && (
              <button
                type="button"
                className="button primary session-button"
                onClick={() =>
                  openDialog({
                    kind: 'manzana',
                    etapaId: effectiveEtapaId === '__ALL__' ? '' : effectiveEtapaId,
                  })
                }
              >
                <i className="pi pi-plus" aria-hidden="true" />
                Nueva manzana
              </button>
            )}
          </div>

          <label className="crud-field" style={{ maxWidth: '24rem' }}>
            Filtrar por etapa
            <select
              value={effectiveEtapaId}
              onChange={(e) => {
                setSelectedEtapaId(e.target.value);
                setSelectedManzanaId('');
              }}
            >
              {!etapas.length ? (
                <option value="">Registre primero una etapa</option>
              ) : (
                <>
                  <option value="__ALL__">Todas las etapas ({manzanas.length} manzanas)</option>
                  {etapas.map((etapa) => (
                    <option key={etapa.id} value={etapa.id}>
                      {etapa.codigo} · {etapa.nombre}
                    </option>
                  ))}
                </>
              )}
            </select>
          </label>

          {etapas.length > 0 ? (
            <div className="crud-table-scroll">
              <table className="admin-records" aria-label="Manzanas de la etapa">
                <thead>
                  <tr>
                    <th scope="col">Código</th>
                    <th scope="col">Nombre</th>
                    <th scope="col">Etapa</th>
                    <th scope="col">Tipo asignado (XOR)</th>
                    <th scope="col">Observaciones</th>
                    <th scope="col" className="table-actions">
                      Acciones rápidas
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {manzanasFiltradasTabla.map((mzn) => {
                    const st = getManzanaStatus(mzn.id);
                    return (
                      <tr key={mzn.id}>
                        <td>
                          <code>{mzn.codigo}</code>
                        </td>
                        <td>
                          <strong>{mzn.nombre}</strong>
                        </td>
                        <td>{etapaNombre(mzn.padre_id)}</td>
                        <td>
                          {st.mode === 'CASAS' && (
                            <span className="status-badge success">
                              <i className="pi pi-home" aria-hidden="true" />
                              Solo Casas ({st.count})
                            </span>
                          )}
                          {st.mode === 'BLOQUES' && (
                            <span className="status-badge primary">
                              <i className="pi pi-building" aria-hidden="true" />
                              Solo Bloques ({st.count})
                            </span>
                          )}
                          {st.mode === 'VACIA' && (
                            <span className="status-badge">Sin definir (Casas o Bloques)</span>
                          )}
                        </td>
                        <td>{mzn.descripcion || '—'}</td>
                        <td className="table-actions">
                          <div className="role-actions">
                            {st.mode !== 'BLOQUES' && (
                              <button
                                type="button"
                                className="button compact primary"
                                onClick={() => {
                                  if (mzn.padre_id) setSelectedEtapaId(mzn.padre_id);
                                  setSelectedManzanaId(mzn.id);
                                  openDialog({
                                    kind: 'masivo-casas',
                                    etapaId: mzn.padre_id ?? '',
                                    manzanaId: mzn.id,
                                  });
                                }}
                              >
                                <i className="pi pi-objects-column" aria-hidden="true" />
                                + Casas masivo
                              </button>
                            )}
                            {st.mode !== 'BLOQUES' && (
                              <button
                                type="button"
                                className="button compact"
                                onClick={() => {
                                  if (mzn.padre_id) setSelectedEtapaId(mzn.padre_id);
                                  setSelectedManzanaId(mzn.id);
                                  setSubView('casas');
                                }}
                              >
                                <i className="pi pi-home" aria-hidden="true" />
                                Casas
                              </button>
                            )}
                            {st.mode !== 'CASAS' && (
                              <button
                                type="button"
                                className="button compact"
                                onClick={() => {
                                  if (mzn.padre_id) setSelectedEtapaId(mzn.padre_id);
                                  setSelectedManzanaId(mzn.id);
                                  setSubView('bloques');
                                }}
                              >
                                <i className="pi pi-building" aria-hidden="true" />
                                Bloques y pisos
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {!manzanasFiltradasTabla.length && (
                    <tr>
                      <td colSpan={6}>No hay manzanas registradas en esta selección.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <p>Registra una etapa primero para gestionar sus manzanas.</p>
          )}
        </section>
      )}

      {/* 3A. CASAS EN MANZANA (INDIVIDUAL + MASIVO) */}
      {subView === 'casas' && (
        <section className="sub-panel form-grid">
          <div className="card-header-bar" style={{ marginBottom: 0 }}>
            <div>
              <h2>Gestión de casas por manzana</h2>
              <p className="card-subtitle">
                Registra casas individuales o de forma masiva con codificación automática <code>CAS-001</code>, <code>CAS-002</code>…
              </p>
            </div>
            {effectiveManzanaId && manzanaActualStatus?.mode !== 'BLOQUES' && (
              <div className="toolbar-actions">
                <button
                  type="button"
                  className="button session-button"
                  onClick={() =>
                    openDialog({
                      kind: 'casa',
                      etapaId: etapaParaCascada,
                      manzanaId: effectiveManzanaId,
                    })
                  }
                >
                  <i className="pi pi-plus" aria-hidden="true" />
                  Nueva casa
                </button>
                <button
                  type="button"
                  className="button primary session-button"
                  onClick={() =>
                    openDialog({
                      kind: 'masivo-casas',
                      etapaId: etapaParaCascada,
                      manzanaId: effectiveManzanaId,
                    })
                  }
                >
                  <i className="pi pi-objects-column" aria-hidden="true" />
                  Agregar casas masivamente
                </button>
              </div>
            )}
          </div>

          <div className="form-grid-2">
            <label className="crud-field">
              Etapa
              <select
                value={etapaParaCascada}
                onChange={(e) => {
                  setSelectedEtapaId(e.target.value);
                  setSelectedManzanaId('');
                }}
              >
                {!etapas.length && <option value="">Sin etapas</option>}
                {etapas.map((etapa) => (
                  <option key={etapa.id} value={etapa.id}>
                    {etapa.codigo} · {etapa.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className="crud-field">
              Manzana
              <select value={effectiveManzanaId} onChange={(e) => setSelectedManzanaId(e.target.value)}>
                {!manzanasDeEtapa.length && <option value="">Sin manzanas en esta etapa</option>}
                {manzanasDeEtapa.map((mzn) => (
                  <option key={mzn.id} value={mzn.id}>
                    {mzn.codigo} · {mzn.nombre}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {effectiveManzanaId && manzanaActualStatus?.mode === 'BLOQUES' ? (
            <div className="alert-banner warning" role="alert">
              <i className="pi pi-exclamation-triangle" aria-hidden="true" />
              <span className="alert-body">
                <strong>No se pueden agregar casas aquí:</strong> Esta manzana ya contiene{' '}
                <strong>{manzanaActualStatus.count} bloque(s)</strong>. Una manzana puede tener bloques o casas, pero no ambos simultáneamente.
              </span>
            </div>
          ) : effectiveManzanaId ? (
            <div className="crud-table-scroll">
              <table className="admin-records" aria-label="Casas de la manzana">
                <thead>
                  <tr>
                    <th scope="col">Código</th>
                    <th scope="col">Ubicación</th>
                    <th scope="col">Área (m²)</th>
                    <th scope="col">Alícuota (%)</th>
                    <th scope="col">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {casasEnManzana.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <code>{c.codigo}</code>
                      </td>
                      <td>{c.ubicacion}</td>
                      <td>{c.area_m2} m²</td>
                      <td>{formatAlicuota(c.alicuota_pct)}</td>
                      <td>
                        <span className={`status-badge ${c.activa ? 'success' : 'danger'}`}>
                          {c.activa ? 'Activa' : 'Inactiva'}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {!casasEnManzana.length && (
                    <tr>
                      <td colSpan={5}>
                        No hay casas en esta manzana. Usa <strong>Nueva casa</strong> o{' '}
                        <strong>Agregar casas masivamente</strong>.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <p>Selecciona una etapa y una manzana para gestionar sus casas.</p>
          )}
        </section>
      )}

      {/* 3B. BLOQUES -> PISOS (1:N) -> DEPARTAMENTOS */}
      {subView === 'bloques' && (
        <section className="sub-panel form-grid">
          <div className="card-header-bar" style={{ marginBottom: 0 }}>
            <div>
              <h2>Gestión de bloques, pisos y departamentos</h2>
              <p className="card-subtitle">
                Un bloque (<code>BLQ-000</code>) puede tener múltiples pisos (<code>PIS-000</code>), y cada piso sus departamentos (<code>DEP-000</code>).
              </p>
            </div>
            {effectiveManzanaId && manzanaActualStatus?.mode !== 'CASAS' && (
              <button
                type="button"
                className="button primary session-button"
                onClick={() =>
                  openDialog({
                    kind: 'bloque',
                    etapaId: etapaParaCascada,
                    manzanaId: effectiveManzanaId,
                  })
                }
              >
                <i className="pi pi-plus" aria-hidden="true" />
                Nuevo bloque
              </button>
            )}
          </div>

          <div className="form-grid-2">
            <label className="crud-field">
              Etapa
              <select
                value={etapaParaCascada}
                onChange={(e) => {
                  setSelectedEtapaId(e.target.value);
                  setSelectedManzanaId('');
                }}
              >
                {!etapas.length && <option value="">Sin etapas</option>}
                {etapas.map((etapa) => (
                  <option key={etapa.id} value={etapa.id}>
                    {etapa.codigo} · {etapa.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className="crud-field">
              Manzana
              <select value={effectiveManzanaId} onChange={(e) => setSelectedManzanaId(e.target.value)}>
                {!manzanasDeEtapa.length && <option value="">Sin manzanas en esta etapa</option>}
                {manzanasDeEtapa.map((mzn) => (
                  <option key={mzn.id} value={mzn.id}>
                    {mzn.codigo} · {mzn.nombre}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {effectiveManzanaId && manzanaActualStatus?.mode === 'CASAS' ? (
            <div className="alert-banner warning" role="alert">
              <i className="pi pi-exclamation-triangle" aria-hidden="true" />
              <span className="alert-body">
                <strong>No se pueden agregar bloques aquí:</strong> Esta manzana ya tiene{' '}
                <strong>{manzanaActualStatus.count} casa(s)</strong> registrada(s). Una manzana puede tener bloques o casas, pero no ambos simultáneamente.
              </span>
            </div>
          ) : effectiveManzanaId ? (
            <div className="crud-table-scroll">
              <table className="admin-records" aria-label="Árbol de bloques, pisos y departamentos">
                <thead>
                  <tr>
                    <th scope="col">Registro jerárquico</th>
                    <th scope="col">Tipo</th>
                    <th scope="col">Detalle</th>
                    <th scope="col" className="table-actions">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {bloquesEnManzana.map((bloque) => {
                    const pisosDelBloque = pisos
                      .filter((p) => p.padre_id === bloque.id)
                      .sort((a, b) => (a.numero_nivel ?? 0) - (b.numero_nivel ?? 0));
                    const isBlockExpanded = expandedBlocks[bloque.id] ?? true;

                    return (
                      <React.Fragment key={bloque.id}>
                        <tr>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '.4rem' }}>
                              <button
                                type="button"
                                className="button icon-button"
                                aria-expanded={isBlockExpanded}
                                aria-label={`Expandir ${bloque.codigo}`}
                                onClick={() =>
                                  setExpandedBlocks((prev) => ({ ...prev, [bloque.id]: !isBlockExpanded }))
                                }
                              >
                                <i
                                  className={`pi ${isBlockExpanded ? 'pi-chevron-down' : 'pi-chevron-right'}`}
                                  aria-hidden="true"
                                />
                              </button>
                              <i className="pi pi-building" style={{ color: 'var(--primary)' }} aria-hidden="true" />
                              <code>{bloque.codigo}</code>
                              <strong>{bloque.nombre}</strong>
                            </div>
                          </td>
                          <td>
                            <span className="status-badge primary">Bloque</span>
                          </td>
                          <td>{pisosDelBloque.length} piso(s)</td>
                          <td className="table-actions">
                            <button
                              type="button"
                              className="button compact primary"
                              onClick={() => openDialog({ kind: 'piso', bloqueId: bloque.id })}
                            >
                              <i className="pi pi-plus" aria-hidden="true" />
                              Nuevo piso
                            </button>
                          </td>
                        </tr>

                        {isBlockExpanded &&
                          pisosDelBloque.map((piso) => {
                            const depsDelPiso = viviendas.filter((v) => v.sector_id === piso.id);
                            const isFloorExpanded = expandedFloors[piso.id] ?? true;

                            return (
                              <React.Fragment key={piso.id}>
                                <tr>
                                  <td style={{ paddingInlineStart: '2.2rem' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '.4rem' }}>
                                      <button
                                        type="button"
                                        className="button icon-button"
                                        aria-expanded={isFloorExpanded}
                                        aria-label={`Expandir ${piso.codigo}`}
                                        onClick={() =>
                                          setExpandedFloors((prev) => ({
                                            ...prev,
                                            [piso.id]: !isFloorExpanded,
                                          }))
                                        }
                                      >
                                        <i
                                          className={`pi ${isFloorExpanded ? 'pi-chevron-down' : 'pi-chevron-right'}`}
                                          aria-hidden="true"
                                        />
                                      </button>
                                      <i className="pi pi-bars" style={{ color: 'var(--primary)' }} aria-hidden="true" />
                                      <code>{piso.codigo}</code>
                                      <strong>
                                        {piso.nombre}
                                        {piso.numero_nivel != null ? ` (Nivel ${piso.numero_nivel})` : ''}
                                      </strong>
                                    </div>
                                  </td>
                                  <td>
                                    <span className="status-badge info">Piso</span>
                                  </td>
                                  <td>{depsDelPiso.length} departamento(s)</td>
                                  <td className="table-actions">
                                    <button
                                      type="button"
                                      className="button compact"
                                      onClick={() =>
                                        openDialog({
                                          kind: 'departamento',
                                          bloqueId: bloque.id,
                                          pisoId: piso.id,
                                        })
                                      }
                                    >
                                      <i className="pi pi-plus" aria-hidden="true" />
                                      Nuevo depto.
                                    </button>
                                  </td>
                                </tr>

                                {isFloorExpanded &&
                                  depsDelPiso.map((dep) => (
                                    <tr key={dep.id}>
                                      <td style={{ paddingInlineStart: '4.4rem' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '.4rem' }}>
                                          <i className="pi pi-home" style={{ color: 'var(--muted)' }} aria-hidden="true" />
                                          <code>{dep.codigo}</code>
                                          <span>{dep.ubicacion}</span>
                                        </div>
                                      </td>
                                      <td>
                                        <span className="status-badge success">Departamento</span>
                                      </td>
                                      <td>
                                        {dep.area_m2} m² · {formatAlicuota(dep.alicuota_pct)}
                                      </td>
                                      <td className="table-actions">
                                        <span className={`status-badge ${dep.activa ? 'success' : 'danger'}`}>
                                          {dep.activa ? 'Activo' : 'Inactivo'}
                                        </span>
                                      </td>
                                    </tr>
                                  ))}
                              </React.Fragment>
                            );
                          })}
                      </React.Fragment>
                    );
                  })}
                  {!bloquesEnManzana.length && (
                    <tr>
                      <td colSpan={4}>
                        No hay bloques registrados en esta manzana. Usa <strong>Nuevo bloque</strong> para comenzar.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <p>Selecciona una etapa y una manzana para gestionar bloques y pisos.</p>
          )}
        </section>
      )}

      {/* DIÁLOGO MODAL CON SELECTORES JERÁRQUICOS EXPLÍCITOS */}
      {dialog && (
        <>
          <div className="backdrop" onClick={() => !saving && setDialog(null)} />
          <div className="dialog-positioner" role="dialog" aria-modal="true" aria-label={dialogTitleMap[dialog.kind]}>
            <div className="dialog wide">
              <form onSubmit={handleDialogSubmit}>
                <div className="dialog-header">
                  <h2 className="dialog-title">
                    <i className="pi pi-plus-circle" aria-hidden="true" />
                    {dialogTitleMap[dialog.kind]}
                  </h2>
                  <button
                    type="button"
                    className="button icon-button"
                    aria-label="Cerrar"
                    disabled={saving}
                    onClick={() => setDialog(null)}
                  >
                    <i className="pi pi-times" aria-hidden="true" />
                  </button>
                </div>

                {dialogError && (
                  <div className="alert-banner danger" role="alert">
                    <i className="pi pi-exclamation-triangle" aria-hidden="true" />
                    <span className="alert-body">{dialogError}</span>
                  </div>
                )}

                {dialogManzanaConflict && (
                  <div className="alert-banner warning" role="alert">
                    <i className="pi pi-exclamation-triangle" aria-hidden="true" />
                    <span className="alert-body">{dialogManzanaConflict}</span>
                  </div>
                )}

                {/* Selector de Etapa dentro del modal para Manzana */}
                {dialog.kind === 'manzana' && (
                  <div style={{ marginBottom: '.85rem' }}>
                    <label className="crud-field">
                      Etapa a la que pertenece
                      <select
                        required
                        value={dialog.etapaId}
                        onChange={(e) => setDialog({ ...dialog, etapaId: e.target.value })}
                      >
                        <option value="">Seleccione una etapa</option>
                        {etapas.map((etapa) => (
                          <option key={etapa.id} value={etapa.id}>
                            {etapa.codigo} · {etapa.nombre}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}

                {/* Selectores Etapa -> Manzana dentro del modal para Bloque, Casa y Masivo de Casas */}
                {(dialog.kind === 'bloque' || dialog.kind === 'casa' || dialog.kind === 'masivo-casas') && (
                  <div className="form-grid-2" style={{ marginBottom: '.85rem' }}>
                    <label className="crud-field">
                      Etapa
                      <select
                        required
                        value={dialog.etapaId}
                        onChange={(e) => {
                          const nextEtapa = e.target.value;
                          const firstMzn = manzanas.find((m) => m.padre_id === nextEtapa)?.id ?? '';
                          setDialog({ ...dialog, etapaId: nextEtapa, manzanaId: firstMzn });
                        }}
                      >
                        <option value="">Seleccione una etapa</option>
                        {etapas.map((etapa) => (
                          <option key={etapa.id} value={etapa.id}>
                            {etapa.codigo} · {etapa.nombre}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="crud-field">
                      Manzana a la que pertenece
                      <select
                        required
                        value={dialog.manzanaId}
                        onChange={(e) => setDialog({ ...dialog, manzanaId: e.target.value })}
                      >
                        <option value="">Seleccione una manzana</option>
                        {manzanas
                          .filter((m) => !dialog.etapaId || m.padre_id === dialog.etapaId)
                          .map((mzn) => (
                            <option key={mzn.id} value={mzn.id}>
                              {mzn.codigo} · {mzn.nombre}
                            </option>
                          ))}
                      </select>
                    </label>
                  </div>
                )}

                {/* Selector de Bloque dentro del modal para Piso */}
                {dialog.kind === 'piso' && (
                  <div style={{ marginBottom: '.85rem' }}>
                    <label className="crud-field">
                      Bloque al que pertenece
                      <select
                        required
                        value={dialog.bloqueId}
                        onChange={(e) => setDialog({ kind: 'piso', bloqueId: e.target.value })}
                      >
                        <option value="">Seleccione un bloque</option>
                        {bloques.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.codigo} · {b.nombre}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}

                {/* Selectores Bloque -> Piso dentro del modal para Departamento */}
                {dialog.kind === 'departamento' && (
                  <div className="form-grid-2" style={{ marginBottom: '.85rem' }}>
                    <label className="crud-field">
                      Bloque
                      <select
                        required
                        value={dialog.bloqueId}
                        onChange={(e) => {
                          const nextBloque = e.target.value;
                          const firstPiso = pisos.find((p) => p.padre_id === nextBloque)?.id ?? '';
                          setDialog({ kind: 'departamento', bloqueId: nextBloque, pisoId: firstPiso });
                        }}
                      >
                        <option value="">Seleccione un bloque</option>
                        {bloques.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.codigo} · {b.nombre}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="crud-field">
                      Piso al que pertenece
                      <select
                        required
                        value={dialog.pisoId}
                        onChange={(e) => setDialog({ ...dialog, pisoId: e.target.value })}
                      >
                        <option value="">Seleccione un piso</option>
                        {pisos
                          .filter((p) => !dialog.bloqueId || p.padre_id === dialog.bloqueId)
                          .sort((a, b) => (a.numero_nivel ?? 0) - (b.numero_nivel ?? 0))
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.codigo} · {p.nombre}
                              {p.numero_nivel != null ? ` (Nivel ${p.numero_nivel})` : ''}
                            </option>
                          ))}
                      </select>
                    </label>
                  </div>
                )}

                {dialog.kind === 'masivo-casas' ? (
                  <div className="form-grid-2">
                    <label className="crud-field">
                      Cantidad de casas a crear (1 a 200)
                      <input
                        type="number"
                        min={1}
                        max={200}
                        required
                        value={cantidadMasiva}
                        onChange={(e) => setCantidadMasiva(e.target.value)}
                      />
                    </label>
                    <label className="crud-field">
                      Siguiente código inicial (automático)
                      <input value={loadingPreview ? 'Calculando…' : preview?.codigo ?? ''} disabled />
                    </label>
                    <label className="crud-field">
                      Área por casa (m²)
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        required
                        value={areaM2}
                        onChange={(e) => setAreaM2(e.target.value)}
                      />
                    </label>
                    <label className="crud-field">
                      Alícuota por casa (%)
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.0001"
                        required
                        value={alicuotaPct}
                        onChange={(e) => setAlicuotaPct(e.target.value)}
                      />
                    </label>
                    <label className="crud-field form-grid-span-full">
                      Ubicación base (opcional)
                      <input
                        maxLength={150}
                        placeholder="Si se deja vacío se usa Etapa / Manzana automáticamente"
                        value={ubicacion}
                        onChange={(e) => setUbicacion(e.target.value)}
                      />
                    </label>

                    <div
                      className={`alert-banner ${masivoAliResultante > 100 ? 'danger' : 'info'} form-grid-span-full`}
                      style={{ marginBottom: 0 }}
                    >
                      <i className="pi pi-objects-column" aria-hidden="true" />
                      <div className="alert-body">
                        <strong>Vista previa del lote:</strong> se crearán <strong>{masivoCount}</strong> casas desde{' '}
                        <code>CAS-{String(masivoStart).padStart(3, '0')}</code> hasta{' '}
                        <code>CAS-{String(Math.min(999, masivoEnd)).padStart(3, '0')}</code>. Alícuota total del lote:{' '}
                        <strong>{formatAlicuota(masivoAliTotal)}</strong> (acumulado del conjunto:{' '}
                        <strong>{formatAlicuota(masivoAliResultante)}</strong>).
                      </div>
                    </div>
                  </div>
                ) : dialog.kind === 'casa' || dialog.kind === 'departamento' ? (
                  <div className="form-grid-2">
                    <label className="crud-field">
                      Código (automático secuencial)
                      <input value={loadingPreview ? 'Consultando…' : preview?.codigo ?? ''} disabled />
                    </label>
                    <label className="crud-field">
                      Tipo de unidad
                      <input value={dialog.kind === 'casa' ? 'Casa' : 'Departamento'} disabled />
                    </label>
                    <label className="crud-field">
                      Área (m²)
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        required
                        value={areaM2}
                        onChange={(e) => setAreaM2(e.target.value)}
                      />
                    </label>
                    <label className="crud-field">
                      Alícuota (%)
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.0001"
                        required
                        value={alicuotaPct}
                        onChange={(e) => setAlicuotaPct(e.target.value)}
                      />
                    </label>
                    <label className="crud-field form-grid-span-full">
                      Ubicación / Referencia (opcional)
                      <input
                        maxLength={200}
                        placeholder="Ej. Calle principal / Lote esquinero"
                        value={ubicacion}
                        onChange={(e) => setUbicacion(e.target.value)}
                      />
                    </label>
                  </div>
                ) : (
                  <div className="form-grid-2">
                    <label className="crud-field">
                      Código (automático secuencial)
                      <input value={loadingPreview ? 'Consultando…' : preview?.codigo ?? ''} disabled />
                    </label>
                    <label className="crud-field">
                      Nombre
                      <input
                        required
                        maxLength={150}
                        value={nombre}
                        onChange={(e) => setNombre(e.target.value)}
                      />
                    </label>
                    {dialog.kind === 'piso' && (
                      <label className="crud-field">
                        Número de nivel
                        <input
                          type="number"
                          min={-20}
                          max={200}
                          required
                          value={numeroNivel}
                          onChange={(e) => setNumeroNivel(e.target.value)}
                        />
                      </label>
                    )}
                    <label className="crud-field form-grid-span-full">
                      Observaciones / Descripción (opcional)
                      <textarea
                        rows={2}
                        maxLength={700}
                        value={descripcion}
                        onChange={(e) => setDescripcion(e.target.value)}
                      />
                    </label>
                  </div>
                )}

                <div className="actions">
                  <button
                    type="button"
                    className="button session-button"
                    disabled={saving}
                    onClick={() => setDialog(null)}
                  >
                    <i className="pi pi-times" aria-hidden="true" />
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="button primary session-button"
                    disabled={
                      saving ||
                      loadingPreview ||
                      !preview ||
                      !!dialogManzanaConflict ||
                      (dialog.kind === 'masivo-casas' && masivoAliResultante > 100)
                    }
                  >
                    <i className="pi pi-save" aria-hidden="true" />
                    {saving
                      ? 'Guardando…'
                      : dialog.kind === 'masivo-casas'
                        ? `Crear ${masivoCount} casas`
                        : 'Guardar'}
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
