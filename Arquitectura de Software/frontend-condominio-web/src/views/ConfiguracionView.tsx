import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { SectionTabs } from '../components/SectionTabs';
import { ThemeSwitcher } from '../components/ThemeSwitcher';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { moduleAccess } from '../config/moduleAccess';

type Proyecto = {
  nombre: string;
  direccion: string;
  representante_legal: string;
  reglamento: string;
  tipo_proyecto: 'CONJUNTO' | 'CONDOMINIO';
  tipo_desarrollo: 'HORIZONTAL' | 'VERTICAL' | 'MIXTO';
  regimen_propiedad: string;
};
type Cargo = {
  nombre: string;
  asignacion: 'ELECCION' | 'TURNO';
  limite_gasto: number;
  unidad_limite: 'ALICUOTAS' | 'SALARIOS_BASICOS';
};
type Parametros = {
  cobro: {
    dia_limite: number;
    tipo_mora: 'INTERES' | 'PORCENTAJE';
    valor_mora: number;
    fondo_reserva_pct: number;
  };
  asamblea: {
    fecha_asamblea?: string;
    plazo_convocatoria_dias: number;
    quorum_pct: number;
    segunda_convocatoria_minutos: number;
    voto: 'ALICUOTA' | 'PERSONA';
  };
  cargos: Cargo[];
  numero_inicial_recibo: number;
  numero_inicial_egreso: number;
  numero_inicial_cheque: number;
};
type Version = { id: number; vigente_desde: string; datos: Parametros };
type Respuesta = { proyecto: Proyecto; versiones: Version[] };

const proyectoInicial: Proyecto = {
  nombre: '',
  direccion: '',
  representante_legal: '',
  reglamento: '',
  tipo_proyecto: 'CONJUNTO',
  tipo_desarrollo: 'HORIZONTAL',
  regimen_propiedad: 'Propiedad horizontal',
};

const parametrosIniciales: Parametros = {
  cobro: { dia_limite: 10, tipo_mora: 'PORCENTAJE', valor_mora: 0, fondo_reserva_pct: 0 },
  asamblea: {
    plazo_convocatoria_dias: 7,
    quorum_pct: 50,
    segunda_convocatoria_minutos: 30,
    voto: 'PERSONA',
  },
  cargos: [{ nombre: 'Presidente', asignacion: 'ELECCION', limite_gasto: 0, unidad_limite: 'SALARIOS_BASICOS' }],
  numero_inicial_recibo: 1,
  numero_inicial_egreso: 1,
  numero_inicial_cheque: 1,
};

const primerDia = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};

const mesSiguiente = () => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};

const rangoFechaAsamblea = () => {
  const min = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Guayaquil' }).format(new Date());
  const [anio, mes, dia] = min.split('-').map(Number);
  const anioLimite = anio + 2;
  const ultimoDia = new Date(anioLimite, mes, 0).getDate();
  const max = `${anioLimite}-${String(mes).padStart(2, '0')}-${String(Math.min(dia, ultimoDia)).padStart(2, '0')}`;
  return { min, max };
};

const errorTexto = (error: unknown) => {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail;
    return typeof detail === 'string'
      ? detail
      : 'No se pudo guardar o consultar la configuración. Revise los campos.';
  }
  return 'No se pudo completar la operación.';
};

type ParamSection = 'cobro' | 'asamblea' | 'numeracion' | 'cargos';

export function ConfiguracionView() {
  const { user, refreshProfile } = useAuth();
  const esAdmin = user?.roles.includes('ADMIN') ?? false;
  const conjuntoId = user?.activeConjunto?.id;
  const [proyecto, setProyecto] = useState<Proyecto>(proyectoInicial);
  const [parametros, setParametros] = useState<Parametros>(parametrosIniciales);
  const [versiones, setVersiones] = useState<Version[]>([]);
  const [vigencia, setVigencia] = useState(primerDia);
  const [guardadoProyecto, setGuardadoProyecto] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: 'success' | 'danger'; texto: string } | null>(null);
  const [openSection, setOpenSection] = useState<ParamSection | null>('cobro');
  const rangoAsamblea = rangoFechaAsamblea();

  const toggleSection = (section: ParamSection) => {
    setOpenSection((prev) => (prev === section ? null : section));
  };

  const cargar = useCallback(async () => {
    setCargando(true);
    setMensaje(null);
    setGuardadoProyecto(false);
    setProyecto(proyectoInicial);
    setParametros(parametrosIniciales);
    setVersiones([]);
    setVigencia(primerDia());
    try {
      const { data } = await apiClient.get<Respuesta>('/configuracion');
      setProyecto({
        ...proyectoInicial,
        ...data.proyecto,
        direccion: data.proyecto.direccion || '',
        representante_legal: data.proyecto.representante_legal || '',
        reglamento: data.proyecto.reglamento || '',
      });
      setGuardadoProyecto(true);
      setVersiones(data.versiones);
      if (data.versiones.length) {
        setParametros(data.versiones[0].datos);
        setVigencia(mesSiguiente());
      }
    } catch (error) {
      if (!axios.isAxiosError(error) || error.response?.status !== 404) {
        setMensaje({ tipo: 'danger', texto: errorTexto(error) });
      }
    } finally {
      setCargando(false);
    }
  }, [conjuntoId]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const guardarProyecto = async (event: React.FormEvent) => {
    event.preventDefault();
    setGuardando(true);
    setMensaje(null);
    try {
      await apiClient.put('/configuracion/proyecto', proyecto);
      await refreshProfile();
      setGuardadoProyecto(true);
      setMensaje({ tipo: 'success', texto: 'Datos del conjunto guardados.' });
    } catch (error) {
      setMensaje({ tipo: 'danger', texto: errorTexto(error) });
    } finally {
      setGuardando(false);
    }
  };

  const guardarParametros = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!vigencia) {
      setOpenSection('cobro');
      setMensaje({ tipo: 'danger', texto: 'Indique la fecha de vigencia antes de registrar la versión.' });
      return;
    }
    const { fecha_asamblea: fecha } = parametros.asamblea;
    const { min, max } = rangoFechaAsamblea();
    if (!fecha || fecha < min || fecha > max) {
      setOpenSection('asamblea');
      setMensaje({ tipo: 'danger', texto: 'Seleccione una fecha de asamblea entre hoy y dentro de dos años.' });
      return;
    }
    if (parametros.cargos.some((c) => !c.nombre.trim())) {
      setOpenSection('cargos');
      setMensaje({ tipo: 'danger', texto: 'Todos los cargos del directorio deben tener un nombre.' });
      return;
    }
    setGuardando(true);
    setMensaje(null);
    try {
      await apiClient.post('/configuracion/parametros', { vigente_desde: vigencia, parametros });
      await cargar();
      setMensaje({ tipo: 'success', texto: 'Versión de parámetros registrada.' });
    } catch (error) {
      setMensaje({ tipo: 'danger', texto: errorTexto(error) });
    } finally {
      setGuardando(false);
    }
  };

  const input = (
    label: string,
    value: string | number,
    change: (value: string) => void,
    type = 'text',
    extra: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <label className="crud-field">
      {label}
      <input
        type={type}
        value={value}
        onChange={(e) => change(e.target.value)}
        required
        {...extra}
      />
    </label>
  );

  if (cargando) {
    return (
      <section className="protected-card loading-state">
        <div className="isoj-spinner" role="status" aria-label="Cargando configuración" />
        <span>Cargando configuración…</span>
      </section>
    );
  }

  return (
    <div className="page-stack configuration-view">
      <header className="protected-card page-header">
        <div className="page-header-title">
          <span className="page-header-icon" aria-hidden="true">
            <i className="pi pi-cog" />
          </span>
          <div>
            <h1>Configuración del conjunto</h1>
            <p>
              Parámetros institucionales, reglamento vigente, reglas de cobro y directorio de{' '}
              <strong>{proyecto.nombre || user?.activeConjunto?.nombre || 'este conjunto'}</strong>.
            </p>
          </div>
        </div>
        <span className="status-badge primary">
          <i className="pi pi-history" aria-hidden="true" />
          {versiones.length} {versiones.length === 1 ? 'versión' : 'versiones'}
        </span>
      </header>

      {mensaje && (
        <div role="alert" className={`alert-banner ${mensaje.tipo}`}>
          <i
            className={`pi ${mensaje.tipo === 'success' ? 'pi-check-circle' : 'pi-exclamation-triangle'}`}
            aria-hidden="true"
          />
          <span className="alert-body">{mensaje.texto}</span>
          <button type="button" className="alert-dismiss" aria-label="Cerrar" onClick={() => setMensaje(null)}>
            <i className="pi pi-times" aria-hidden="true" />
          </button>
        </div>
      )}

      {!guardadoProyecto && !mensaje && (
        <div className="alert-banner info" role="status">
          <i className="pi pi-info-circle" aria-hidden="true" />
          <span className="alert-body">Este conjunto aún no tiene datos de configuración.</span>
        </div>
      )}

      <div className="protected-card">
        <SectionTabs
          sections={[
            {
              id: 'general',
              label: 'Datos generales',
              icon: 'pi-building',
              allowedRoles: moduleAccess.configuracion.tabs.general,
              content: (
                <form onSubmit={guardarProyecto}>
                  <div className="card-header-bar">
                    <h2>Datos generales</h2>
                    {esAdmin && (
                      <button type="submit" className="button primary session-button" disabled={guardando}>
                        <i className="pi pi-save" aria-hidden="true" />
                        Guardar datos
                      </button>
                    )}
                  </div>
                  {(!['CONJUNTO', 'CONDOMINIO'].includes(proyecto.tipo_proyecto) ||
                    !['HORIZONTAL', 'VERTICAL', 'MIXTO'].includes(proyecto.tipo_desarrollo)) && (
                    <div className="alert-banner warning">
                      <i className="pi pi-exclamation-triangle" aria-hidden="true" />
                      <span className="alert-body">
                        El conjunto tiene tipos heredados que deben revisarse. Seleccione los valores correctos antes de guardar.
                      </span>
                    </div>
                  )}
                  <fieldset disabled={!esAdmin || guardando} className="form-grid-3">
                    {input('Nombre', proyecto.nombre, (v) => setProyecto({ ...proyecto, nombre: v }))}
                    {input('Dirección', proyecto.direccion, (v) => setProyecto({ ...proyecto, direccion: v }))}
                    {input('Representante legal', proyecto.representante_legal, (v) =>
                      setProyecto({ ...proyecto, representante_legal: v }),
                    )}
                    {input('Régimen de propiedad', proyecto.regimen_propiedad, (v) =>
                      setProyecto({ ...proyecto, regimen_propiedad: v }),
                    )}
                    <label className="crud-field">
                      Tipo de proyecto
                      <select
                        value={proyecto.tipo_proyecto}
                        onChange={(e) =>
                          setProyecto({ ...proyecto, tipo_proyecto: e.target.value as Proyecto['tipo_proyecto'] })
                        }
                      >
                        {!['CONJUNTO', 'CONDOMINIO'].includes(proyecto.tipo_proyecto) && (
                          <option value={proyecto.tipo_proyecto} disabled>
                            Valor heredado: {proyecto.tipo_proyecto || 'sin definir'}
                          </option>
                        )}
                        <option value="CONJUNTO">Conjunto</option>
                        <option value="CONDOMINIO">Condominio</option>
                      </select>
                    </label>
                    <label className="crud-field">
                      Tipo de desarrollo
                      <select
                        value={proyecto.tipo_desarrollo}
                        onChange={(e) =>
                          setProyecto({
                            ...proyecto,
                            tipo_desarrollo: e.target.value as Proyecto['tipo_desarrollo'],
                          })
                        }
                      >
                        {!['HORIZONTAL', 'VERTICAL', 'MIXTO'].includes(proyecto.tipo_desarrollo) && (
                          <option value={proyecto.tipo_desarrollo} disabled>
                            Valor heredado: {proyecto.tipo_desarrollo || 'sin definir'}
                          </option>
                        )}
                        <option value="HORIZONTAL">Horizontal (Casas)</option>
                        <option value="VERTICAL">Vertical (Edificios / Pisos)</option>
                        <option value="MIXTO">Mixto (Casas y Edificios)</option>
                      </select>
                    </label>
                    <label className="crud-field form-grid-span-full">
                      Reglamento vigente
                      <textarea
                        required
                        rows={2}
                        value={proyecto.reglamento}
                        onChange={(e) => setProyecto({ ...proyecto, reglamento: e.target.value })}
                      />
                    </label>
                  </fieldset>
                </form>
              ),
            },
            ...(guardadoProyecto
              ? [
                  {
                    id: 'parameters',
                    label: 'Parámetros',
                    icon: 'pi-sliders-h',
                    allowedRoles: moduleAccess.configuracion.tabs.parameters,
                    content: (
                      <form onSubmit={guardarParametros}>
                        <div className="card-header-bar">
                          <div>
                            <h2>Parámetros</h2>
                            <p className="card-subtitle">
                              Los cambios posteriores a la primera versión rigen desde el primer día de un mes futuro.
                            </p>
                          </div>
                          {esAdmin && (
                            <button type="submit" className="button primary session-button" disabled={guardando}>
                              <i className="pi pi-save" aria-hidden="true" />
                              Registrar versión
                            </button>
                          )}
                        </div>

                        <div className="collapse-stack">
                          {/* 1. Vigencia, cobro y mora */}
                          <section className="collapse-panel" data-open={openSection === 'cobro'}>
                            <button
                              type="button"
                              className="collapse-trigger"
                              aria-expanded={openSection === 'cobro'}
                              onClick={() => toggleSection('cobro')}
                            >
                              <span className="collapse-trigger-title">
                                <i className="pi pi-wallet" aria-hidden="true" />
                                Vigencia, cobro y mora
                              </span>
                              <span className="collapse-trigger-meta">
                                <span className="collapse-summary">
                                  Desde {vigencia} · Día límite {parametros.cobro.dia_limite} · Mora {parametros.cobro.valor_mora}% · Reserva {parametros.cobro.fondo_reserva_pct}%
                                </span>
                                <i className="pi pi-chevron-down collapse-chevron" aria-hidden="true" />
                              </span>
                            </button>
                            <div className="collapse-content" aria-hidden={openSection !== 'cobro'}>
                              <div className="collapse-content-inner">
                                <div className="collapse-body">
                                  <fieldset disabled={!esAdmin || guardando} className="form-grid-3">
                                    {input('Vigente desde', vigencia, setVigencia, 'date')}
                                    {input(
                                      'Día límite de pago',
                                      parametros.cobro.dia_limite,
                                      (v) =>
                                        setParametros({ ...parametros, cobro: { ...parametros.cobro, dia_limite: Number(v) } }),
                                      'number',
                                      { min: 1, max: 31 },
                                    )}
                                    <label className="crud-field">
                                      Tipo de mora
                                      <select
                                        value={parametros.cobro.tipo_mora}
                                        onChange={(e) =>
                                          setParametros({
                                            ...parametros,
                                            cobro: { ...parametros.cobro, tipo_mora: e.target.value as Parametros['cobro']['tipo_mora'] },
                                          })
                                        }
                                      >
                                        <option value="INTERES">Interés</option>
                                        <option value="PORCENTAJE">Porcentaje</option>
                                      </select>
                                    </label>
                                    {input(
                                      parametros.cobro.tipo_mora === 'INTERES'
                                        ? 'Tasa anual de interés (%)'
                                        : 'Multa por mora (%)',
                                      parametros.cobro.valor_mora,
                                      (v) =>
                                        setParametros({ ...parametros, cobro: { ...parametros.cobro, valor_mora: Number(v) } }),
                                      'number',
                                      { min: 0, step: 'any' },
                                    )}
                                    {input(
                                      'Fondo de reserva (%)',
                                      parametros.cobro.fondo_reserva_pct,
                                      (v) =>
                                        setParametros({
                                          ...parametros,
                                          cobro: { ...parametros.cobro, fondo_reserva_pct: Number(v) },
                                        }),
                                      'number',
                                      { min: 0, max: 100, step: 'any' },
                                    )}
                                  </fieldset>
                                </div>
                              </div>
                            </div>
                          </section>

                          {/* 2. Asamblea y quórum */}
                          <section className="collapse-panel" data-open={openSection === 'asamblea'}>
                            <button
                              type="button"
                              className="collapse-trigger"
                              aria-expanded={openSection === 'asamblea'}
                              onClick={() => toggleSection('asamblea')}
                            >
                              <span className="collapse-trigger-title">
                                <i className="pi pi-users" aria-hidden="true" />
                                Asamblea y quórum
                              </span>
                              <span className="collapse-trigger-meta">
                                <span className="collapse-summary">
                                  {parametros.asamblea.fecha_asamblea?.split('-').reverse().join('/') || 'Sin fecha definida'} · Quórum {parametros.asamblea.quorum_pct}% · {parametros.asamblea.voto === 'ALICUOTA' ? 'Por alícuota' : 'Por persona'}
                                </span>
                                <i className="pi pi-chevron-down collapse-chevron" aria-hidden="true" />
                              </span>
                            </button>
                            <div className="collapse-content" aria-hidden={openSection !== 'asamblea'}>
                              <div className="collapse-content-inner">
                                <div className="collapse-body">
                                  <fieldset disabled={!esAdmin || guardando} className="form-grid-3">
                                    {input(
                                      'Fecha de la asamblea',
                                      parametros.asamblea.fecha_asamblea ?? '',
                                      (v) =>
                                        setParametros({
                                          ...parametros,
                                          asamblea: { ...parametros.asamblea, fecha_asamblea: v },
                                        }),
                                      'date',
                                      {
                                        ...rangoAsamblea,
                                        onInvalid: () => {
                                          setOpenSection('asamblea');
                                          setMensaje({ tipo: 'danger', texto: 'Seleccione una fecha de asamblea entre hoy y dentro de dos años.' });
                                        },
                                      },
                                    )}
                                    {input(
                                      'Convocatoria (días)',
                                      parametros.asamblea.plazo_convocatoria_dias,
                                      (v) =>
                                        setParametros({
                                          ...parametros,
                                          asamblea: { ...parametros.asamblea, plazo_convocatoria_dias: Number(v) },
                                        }),
                                      'number',
                                      { min: 0 },
                                    )}
                                    {input(
                                      'Quórum (%)',
                                      parametros.asamblea.quorum_pct,
                                      (v) =>
                                        setParametros({
                                          ...parametros,
                                          asamblea: { ...parametros.asamblea, quorum_pct: Number(v) },
                                        }),
                                      'number',
                                      { min: 0, max: 100, step: 'any' },
                                    )}
                                    {input(
                                      'Segunda convocatoria (minutos)',
                                      parametros.asamblea.segunda_convocatoria_minutos,
                                      (v) =>
                                        setParametros({
                                          ...parametros,
                                          asamblea: { ...parametros.asamblea, segunda_convocatoria_minutos: Number(v) },
                                        }),
                                      'number',
                                      { min: 0 },
                                    )}
                                    <label className="crud-field">
                                      Forma de voto
                                      <select
                                        value={parametros.asamblea.voto}
                                        onChange={(e) =>
                                          setParametros({
                                            ...parametros,
                                            asamblea: { ...parametros.asamblea, voto: e.target.value as Parametros['asamblea']['voto'] },
                                          })
                                        }
                                      >
                                        <option value="PERSONA">Por persona</option>
                                        <option value="ALICUOTA">Por alícuota</option>
                                      </select>
                                    </label>
                                  </fieldset>
                                </div>
                              </div>
                            </div>
                          </section>

                          {/* 3. Numeración inicial de documentos */}
                          <section className="collapse-panel" data-open={openSection === 'numeracion'}>
                            <button
                              type="button"
                              className="collapse-trigger"
                              aria-expanded={openSection === 'numeracion'}
                              onClick={() => toggleSection('numeracion')}
                            >
                              <span className="collapse-trigger-title">
                                <i className="pi pi-hashtag" aria-hidden="true" />
                                Numeración inicial de documentos
                              </span>
                              <span className="collapse-trigger-meta">
                                <span className="collapse-summary">
                                  Recibo #{parametros.numero_inicial_recibo} · Egreso #{parametros.numero_inicial_egreso} · Cheque #{parametros.numero_inicial_cheque}
                                </span>
                                <i className="pi pi-chevron-down collapse-chevron" aria-hidden="true" />
                              </span>
                            </button>
                            <div className="collapse-content" aria-hidden={openSection !== 'numeracion'}>
                              <div className="collapse-content-inner">
                                <div className="collapse-body">
                                  <fieldset disabled={!esAdmin || guardando} className="form-grid-3">
                                    {(['recibo', 'egreso', 'cheque'] as const).map((tipo) => {
                                      const key = `numero_inicial_${tipo}` as const;
                                      return (
                                        <React.Fragment key={key}>
                                          {input(
                                            `Número inicial de ${tipo}`,
                                            parametros[key],
                                            (v) => setParametros({ ...parametros, [key]: Number(v) }),
                                            'number',
                                            { min: 1 },
                                          )}
                                        </React.Fragment>
                                      );
                                    })}
                                  </fieldset>
                                </div>
                              </div>
                            </div>
                          </section>

                          {/* 4. Cargos del directorio */}
                          <section className="collapse-panel" data-open={openSection === 'cargos'}>
                            <button
                              type="button"
                              className="collapse-trigger"
                              aria-expanded={openSection === 'cargos'}
                              onClick={() => toggleSection('cargos')}
                            >
                              <span className="collapse-trigger-title">
                                <i className="pi pi-briefcase" aria-hidden="true" />
                                Cargos del directorio
                              </span>
                              <span className="collapse-trigger-meta">
                                <span className="status-badge primary">
                                  {parametros.cargos.length} {parametros.cargos.length === 1 ? 'cargo' : 'cargos'}
                                </span>
                                <i className="pi pi-chevron-down collapse-chevron" aria-hidden="true" />
                              </span>
                            </button>
                            <div className="collapse-content" aria-hidden={openSection !== 'cargos'}>
                              <div className="collapse-content-inner">
                                <div className="collapse-body">
                                  <fieldset disabled={!esAdmin || guardando} className="form-grid">
                                    {parametros.cargos.map((cargo, index) => {
                                      const actualizar = (c: Cargo) =>
                                        setParametros({
                                          ...parametros,
                                          cargos: parametros.cargos.map((item, i) => (i === index ? c : item)),
                                        });
                                      return (
                                        <div className="cargo-inline-row" key={index}>
                                          {input('Cargo', cargo.nombre, (v) => actualizar({ ...cargo, nombre: v }))}
                                          {input(
                                            'Límite de gasto',
                                            cargo.limite_gasto,
                                            (v) => actualizar({ ...cargo, limite_gasto: Number(v) }),
                                            'number',
                                            { min: 0, step: 'any' },
                                          )}
                                          <label className="crud-field">
                                            Asignación
                                            <select
                                              value={cargo.asignacion}
                                              onChange={(e) =>
                                                actualizar({ ...cargo, asignacion: e.target.value as Cargo['asignacion'] })
                                              }
                                            >
                                              <option value="ELECCION">Elección</option>
                                              <option value="TURNO">Turno</option>
                                            </select>
                                          </label>
                                          <label className="crud-field">
                                            Unidad del límite
                                            <select
                                              value={cargo.unidad_limite}
                                              onChange={(e) =>
                                                actualizar({
                                                  ...cargo,
                                                  unidad_limite: e.target.value as Cargo['unidad_limite'],
                                                })
                                              }
                                            >
                                              <option value="SALARIOS_BASICOS">Salarios básicos</option>
                                              <option value="ALICUOTAS">Alícuotas</option>
                                            </select>
                                          </label>
                                          {esAdmin && parametros.cargos.length > 1 ? (
                                            <button
                                              type="button"
                                              className="button compact danger"
                                              title="Quitar cargo"
                                              onClick={() =>
                                                setParametros({
                                                  ...parametros,
                                                  cargos: parametros.cargos.filter((_, i) => i !== index),
                                                })
                                              }
                                            >
                                              <i className="pi pi-trash" aria-hidden="true" />
                                              Quitar
                                            </button>
                                          ) : (
                                            <span />
                                          )}
                                        </div>
                                      );
                                    })}

                                    {esAdmin && (
                                      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                                        <button
                                          type="button"
                                          className="button compact"
                                          onClick={() =>
                                            setParametros({
                                              ...parametros,
                                              cargos: [
                                                ...parametros.cargos,
                                                {
                                                  nombre: '',
                                                  asignacion: 'ELECCION',
                                                  limite_gasto: 0,
                                                  unidad_limite: 'SALARIOS_BASICOS',
                                                },
                                              ],
                                            })
                                          }
                                        >
                                          <i className="pi pi-plus" aria-hidden="true" />
                                          Agregar cargo
                                        </button>
                                      </div>
                                    )}
                                  </fieldset>
                                </div>
                              </div>
                            </div>
                          </section>
                        </div>
                      </form>
                    ),
                  },
                ]
              : []),
            ...(versiones.length > 0
              ? [
                  {
                    id: 'versions',
                    label: 'Versiones',
                    icon: 'pi-history',
                    content: (
                      <section>
                        <h2>Versiones registradas</h2>
                        <ul className="protected-modules">
                          {versiones.map((v) => (
                            <li key={v.id}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '.55rem' }}>
                                <i className="pi pi-calendar" style={{ color: 'var(--primary)' }} aria-hidden="true" />
                                <strong>Vigente desde {v.vigente_desde}</strong>
                              </span>
                              <span className="status-badge primary">Versión #{v.id}</span>
                            </li>
                          ))}
                        </ul>
                      </section>
                    ),
                  },
                ]
              : []),
            {
              id: 'appearance',
              label: 'Apariencia',
              icon: 'pi-palette',
              allowedRoles: moduleAccess.configuracion.tabs.appearance,
              content: (
                <section className="sub-panel">
                  <div className="card-header-bar">
                    <div>
                      <h2>Tema visual de la interfaz</h2>
                      <p>Seleccione la paleta de colores y contraste para su sesión de trabajo.</p>
                    </div>
                  </div>
                  <ThemeSwitcher />
                </section>
              ),
            },
          ]}
        />
      </div>
    </div>
  );
}
