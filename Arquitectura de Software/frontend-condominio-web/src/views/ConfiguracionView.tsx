import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { SectionTabs } from '../components/SectionTabs';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { moduleAccess } from '../config/moduleAccess';

type Proyecto = {
  nombre: string;
  direccion: string;
  representante_legal: string;
  reglamento: string;
  tipo_proyecto: 'CONJUNTO' | 'CONDOMINIO';
  tipo_desarrollo: 'HORIZONTAL' | 'VERTICAL';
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
    periodicidad_meses: number;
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
    periodicidad_meses: 12,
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

const errorTexto = (error: unknown) => {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail;
    return typeof detail === 'string'
      ? detail
      : 'No se pudo guardar o consultar la configuración. Revise los campos.';
  }
  return 'No se pudo completar la operación.';
};

export function ConfiguracionView() {
  const { user } = useAuth();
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
              <strong>{user?.activeConjunto?.nombre || 'este conjunto'}</strong>.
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
                  </div>
                  {(!['CONJUNTO', 'CONDOMINIO'].includes(proyecto.tipo_proyecto) ||
                    !['HORIZONTAL', 'VERTICAL'].includes(proyecto.tipo_desarrollo)) && (
                    <div className="alert-banner warning">
                      <i className="pi pi-exclamation-triangle" aria-hidden="true" />
                      <span className="alert-body">
                        El conjunto tiene tipos heredados que deben revisarse. Seleccione los valores correctos antes de guardar.
                      </span>
                    </div>
                  )}
                  <fieldset disabled={!esAdmin || guardando} className="form-grid-2">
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
                        {!['HORIZONTAL', 'VERTICAL'].includes(proyecto.tipo_desarrollo) && (
                          <option value={proyecto.tipo_desarrollo} disabled>
                            Valor heredado: {proyecto.tipo_desarrollo || 'sin definir'}
                          </option>
                        )}
                        <option value="HORIZONTAL">Horizontal</option>
                        <option value="VERTICAL">Vertical</option>
                      </select>
                    </label>
                    <label className="crud-field form-grid-span-full">
                      Reglamento vigente
                      <textarea
                        required
                        rows={3}
                        value={proyecto.reglamento}
                        onChange={(e) => setProyecto({ ...proyecto, reglamento: e.target.value })}
                      />
                    </label>
                    {esAdmin && (
                      <div className="form-grid-span-full" style={{ display: 'flex', justifyContent: 'flex-end' }}>
                        <button type="submit" className="button primary session-button" disabled={guardando}>
                          <i className="pi pi-save" aria-hidden="true" />
                          Guardar datos
                        </button>
                      </div>
                    )}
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
                        </div>
                        <fieldset disabled={!esAdmin || guardando} className="form-grid-2">
                          {input('Vigente desde', vigencia, setVigencia, 'date')}
                          {input(
                            'Día límite de pago',
                            parametros.cobro.dia_limite,
                            (v) => setParametros({ ...parametros, cobro: { ...parametros.cobro, dia_limite: Number(v) } }),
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
                            (v) => setParametros({ ...parametros, cobro: { ...parametros.cobro, valor_mora: Number(v) } }),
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
                          {input(
                            'Periodicidad de asamblea (meses)',
                            parametros.asamblea.periodicidad_meses,
                            (v) =>
                              setParametros({
                                ...parametros,
                                asamblea: { ...parametros.asamblea, periodicidad_meses: Number(v) },
                              }),
                            'number',
                            { min: 1 },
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

                          <div className="form-grid-span-full" style={{ marginTop: '.5rem' }}>
                            <h3>Cargos del directorio</h3>
                            <div className="form-grid">
                              {parametros.cargos.map((cargo, index) => {
                                const actualizar = (c: Cargo) =>
                                  setParametros({
                                    ...parametros,
                                    cargos: parametros.cargos.map((item, i) => (i === index ? c : item)),
                                  });
                                return (
                                  <div className="sub-panel form-grid-2" key={index}>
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
                                    {esAdmin && parametros.cargos.length > 1 && (
                                      <div className="form-grid-span-full" style={{ display: 'flex', justifyContent: 'flex-end' }}>
                                        <button
                                          type="button"
                                          className="button compact danger"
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
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {esAdmin && (
                            <div className="form-grid-span-full toolbar-actions" style={{ justifyContent: 'flex-end', marginTop: '.5rem' }}>
                              <button
                                type="button"
                                className="button session-button"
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
                              <button type="submit" className="button primary session-button" disabled={guardando}>
                                <i className="pi pi-save" aria-hidden="true" />
                                Registrar versión
                              </button>
                            </div>
                          )}
                        </fieldset>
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
          ]}
        />
      </div>
    </div>
  );
}
