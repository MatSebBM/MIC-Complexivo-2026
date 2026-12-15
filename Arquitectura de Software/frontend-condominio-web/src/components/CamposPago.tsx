import { useEffect, useId, useState } from 'react';
import { institucionesFinancieras } from '../config/institucionesFinancieras';

const LIMITE_EFECTIVO = 500;
const tiposPago = [
  ['TRANSFERENCIA', 'Transferencia'],
  ['DEPOSITO', 'Depósito'],
  ['CHEQUE', 'Cheque'],
  ['EFECTIVO', 'Efectivo'],
];

type DatosPago = { monto: string; formaPago: string; referencia: string; banco: string };

const normalizar = (texto: string) =>
  texto.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();

const entidades = institucionesFinancieras.map(nombre => ({ nombre, busqueda: normalizar(nombre) }));

function BancoCombobox({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const id = useId();
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(-1);
  const consulta = normalizar(value);
  const opciones = abierto && consulta ? entidades.filter(entidad => entidad.busqueda.includes(consulta)) : [];
  const listaId = `${id}-opciones`;
  const opcionId = (indice: number) => `${id}-opcion-${indice}`;

  useEffect(() => {
    if (activo >= 0) document.getElementById(`${id}-opcion-${activo}`)?.scrollIntoView({ block: 'nearest' });
  }, [activo, id]);

  const seleccionar = (nombre: string) => {
    onChange(nombre);
    setAbierto(false);
    setActivo(-1);
  };

  return (
    <div className="crud-field form-grid-span-full banco-combobox">
      <label htmlFor={id}>Banco</label>
      <input
        id={id}
        role="combobox"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={opciones.length > 0}
        aria-controls={opciones.length ? listaId : undefined}
        aria-activedescendant={opciones[activo] ? opcionId(activo) : undefined}
        required
        maxLength={100}
        value={value}
        onFocus={() => setAbierto(true)}
        onBlur={() => {
          setAbierto(false);
          setActivo(-1);
        }}
        onChange={event => {
          onChange(event.target.value);
          setAbierto(true);
          setActivo(-1);
        }}
        onKeyDown={event => {
          if (event.key === 'Escape' && opciones.length) {
            event.preventDefault();
            setAbierto(false);
            setActivo(-1);
          } else if (event.key === 'ArrowDown' && consulta) {
            event.preventDefault();
            setAbierto(true);
            setActivo(indice => Math.min(indice + 1, opciones.length ? opciones.length - 1 : 0));
          } else if (event.key === 'ArrowUp' && opciones.length) {
            event.preventDefault();
            setActivo(indice => Math.max(0, indice - 1));
          } else if (event.key === 'Enter' && opciones[activo]) {
            event.preventDefault();
            seleccionar(opciones[activo].nombre);
          }
        }}
      />
      {opciones.length > 0 && (
        <ul id={listaId} role="listbox" aria-label="Instituciones financieras" className="banco-opciones">
          {opciones.map(({ nombre }, indice) => (
            <li
              key={nombre}
              id={opcionId(indice)}
              role="option"
              aria-selected={activo === indice}
              onMouseDown={event => event.preventDefault()}
              onClick={() => seleccionar(nombre)}
            >
              {nombre}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function CamposPago({ datos, onChange, etiquetaMonto = 'Monto (USD)' }: {
  datos: DatosPago;
  onChange: (cambios: Partial<DatosPago>) => void;
  etiquetaMonto?: string;
}) {
  const admiteEfectivo = Number(datos.monto) < LIMITE_EFECTIVO;
  const requiereBanco = Boolean(datos.formaPago && datos.formaPago !== 'EFECTIVO');

  return (
    <>
      <label className="crud-field">
        {etiquetaMonto}
        <input required type="number" min="0.01" step="0.01" value={datos.monto} onChange={event => {
          const monto = event.target.value;
          if (Number(monto) >= LIMITE_EFECTIVO && datos.formaPago === 'EFECTIVO') {
            onChange({ monto, formaPago: '', banco: '' });
          } else {
            onChange({ monto });
          }
        }} />
      </label>
      <label className="crud-field">
        Tipo de pago
        <select required value={datos.formaPago} onChange={event => {
          const formaPago = event.target.value;
          onChange({ formaPago, ...(formaPago === 'EFECTIVO' ? { banco: '' } : {}) });
        }}>
          <option value="">Seleccione un tipo…</option>
          {tiposPago.map(([clave, nombre]) => (
            <option key={clave} value={clave} disabled={clave === 'EFECTIVO' && !admiteEfectivo}>
              {nombre}
            </option>
          ))}
        </select>
        {!admiteEfectivo && <small>El efectivo solo se admite para montos menores a $500.</small>}
      </label>
      <label className="crud-field">
        Referencia
        <input required value={datos.referencia} onChange={event => onChange({ referencia: event.target.value })} />
      </label>
      {requiereBanco && <BancoCombobox value={datos.banco} onChange={banco => onChange({ banco })} />}
    </>
  );
}
