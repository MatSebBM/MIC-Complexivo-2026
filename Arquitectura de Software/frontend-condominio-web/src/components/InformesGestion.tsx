import { useState, type FormEvent } from 'react';
import { apiClient } from '../api/client';

type Fila = Record<string, unknown>;

export function InformesGestion() {
  const hoy = new Date();
  const anioActual = String(hoy.getFullYear());
  const [tipo, setTipo] = useState('viviendas');
  const [anio, setAnio] = useState(anioActual);
  const [desde, setDesde] = useState(`${anioActual}-01-01`);
  const [hasta, setHasta] = useState(`${anioActual}-12-31`);
  const [periodo, setPeriodo] = useState('');
  const [filas, setFilas] = useState<Fila[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const consultar = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setFilas(null);
    setBusy(true);
    try {
      const params =
        tipo === 'viviendas'
          ? { periodo: periodo || undefined }
          : tipo === 'presupuesto' || tipo === 'anual'
            ? { anio }
            : { desde, hasta };
      if (tipo === 'rubros') {
        const { data } = await apiClient.get<Fila[]>('/sprint2/reportes/rubros/resumen', { params });
        setFilas(data);
      } else {
        const { data } = await apiClient.get<Fila[] | Fila>(`/sprint2/reportes/${tipo}`, { params });
        setFilas(Array.isArray(data) ? data : [data]);
      }
    } catch {
      setError('No se pudo consultar el informe. Revise los filtros y vuelva a intentar.');
    } finally {
      setBusy(false);
    }
  };

  const descargar = async () => {
    setError('');
    setBusy(true);
    try {
      const response = await apiClient.get('/sprint2/reportes/rubros', {
        params: { desde, hasta },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(response.data);
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = 'informe-rubros.csv';
      enlace.click();
      URL.revokeObjectURL(url);
    } catch {
      setError('No se pudo descargar el informe.');
    } finally {
      setBusy(false);
    }
  };

  const columnas = filas ? Array.from(new Set(filas.flatMap((fila) => Object.keys(fila)))) : [];
  const totalDiario = (clase: 'ingresos' | 'egresos') =>
    (filas || []).reduce((total, fila) => {
      const esEgreso = fila.tipo === 'EGRESO';
      return total + ((clase === 'egresos') === esEgreso ? Number(fila.monto || 0) : 0);
    }, 0);

  return (
    <section className="sub-panel" style={{ marginTop: '1rem' }}>
      <h3>Consultar informes</h3>
      <form className="toolbar-actions" style={{ alignItems: 'flex-end' }} onSubmit={(e) => void consultar(e)}>
        <label className="crud-field" style={{ minWidth: '14rem' }}>
          Informe
          <select
            value={tipo}
            onChange={(e) => {
              setTipo(e.target.value);
              setFilas(null);
            }}
          >
            <option value="viviendas">Por vivienda</option>
            <option value="rubros">Por rubro</option>
            <option value="presupuesto">Presupuesto y ejecución</option>
            <option value="diario">Libro diario</option>
            <option value="anual">Informe anual</option>
            <option value="periodico">Informe periódico</option>
          </select>
        </label>

        {tipo === 'viviendas' ? (
          <label className="crud-field">
            Período opcional
            <input
              type="month"
              value={periodo}
              onChange={(e) => {
                setPeriodo(e.target.value);
                setFilas(null);
              }}
            />
          </label>
        ) : ['presupuesto', 'anual'].includes(tipo) ? (
          <label className="crud-field">
            Año
            <input
              required
              type="number"
              min="2000"
              max="2100"
              value={anio}
              onChange={(e) => {
                setAnio(e.target.value);
                setFilas(null);
              }}
            />
          </label>
        ) : (
          <>
            <label className="crud-field">
              Desde
              <input
                required
                type="date"
                value={desde}
                onChange={(e) => {
                  setDesde(e.target.value);
                  setFilas(null);
                }}
              />
            </label>
            <label className="crud-field">
              Hasta
              <input
                required
                type="date"
                min={desde}
                value={hasta}
                onChange={(e) => {
                  setHasta(e.target.value);
                  setFilas(null);
                }}
              />
            </label>
          </>
        )}

        <button type="submit" className="button primary session-button" disabled={busy}>
          <i className="pi pi-search" aria-hidden="true" />
          Consultar
        </button>

        {tipo === 'rubros' && (
          <button
            type="button"
            className="button session-button"
            disabled={busy || !filas}
            onClick={() => void descargar()}
          >
            <i className="pi pi-download" aria-hidden="true" />
            Descargar CSV
          </button>
        )}
      </form>

      {error && (
        <div role="alert" className="alert-banner danger" style={{ marginTop: '.85rem' }}>
          <i className="pi pi-exclamation-triangle" aria-hidden="true" />
          <span className="alert-body">{error}</span>
        </div>
      )}

      {filas && tipo === 'diario' && (
        <div className="alert-banner info" style={{ marginTop: '.85rem' }}>
          <i className="pi pi-info-circle" aria-hidden="true" />
          <span className="alert-body">
            Ingresos: <strong>${totalDiario('ingresos').toFixed(2)}</strong> · Egresos:{' '}
            <strong>${totalDiario('egresos').toFixed(2)}</strong> · Saldo:{' '}
            <strong>${(totalDiario('ingresos') - totalDiario('egresos')).toFixed(2)}</strong>
          </span>
        </div>
      )}

      {filas &&
        (filas.length ? (
          <div className="crud-table-scroll" style={{ marginTop: '.85rem' }}>
            <table className="admin-records">
              <thead>
                <tr>
                  {columnas.map((c) => (
                    <th key={c} scope="col" style={{ textTransform: 'capitalize' }}>
                      {c.replaceAll('_', ' ')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filas.map((fila, i) => (
                  <tr key={i}>
                    {columnas.map((c) => (
                      <td key={c}>{fila[c] == null ? '—' : String(fila[c])}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p style={{ marginTop: '.85rem' }}>No hay resultados para los filtros seleccionados.</p>
        ))}
    </section>
  );
}
