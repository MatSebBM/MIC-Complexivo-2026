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
    event.preventDefault(); setError(''); setFilas(null); setBusy(true);
    try {
      const params = tipo === 'viviendas' ? { periodo: periodo || undefined } : tipo === 'presupuesto' || tipo === 'anual' ? { anio } : { desde, hasta };
      if (tipo === 'rubros') {
        const { data } = await apiClient.get<Fila[]>('/sprint2/reportes/rubros/resumen', { params });
        setFilas(data);
      } else {
        const { data } = await apiClient.get<Fila[] | Fila>(`/sprint2/reportes/${tipo}`, { params });
        setFilas(Array.isArray(data) ? data : [data]);
      }
    } catch { setError('No se pudo consultar el informe. Revise los filtros y vuelva a intentar.'); }
    finally { setBusy(false); }
  };
  const descargar = async () => {
    setError(''); setBusy(true);
    try {
      const response = await apiClient.get('/sprint2/reportes/rubros', { params: { desde, hasta }, responseType: 'blob' });
      const url = URL.createObjectURL(response.data); const enlace = document.createElement('a');
      enlace.href = url; enlace.download = 'informe-rubros.csv'; enlace.click(); URL.revokeObjectURL(url);
    } catch { setError('No se pudo descargar el informe.'); } finally { setBusy(false); }
  };
  const columnas = filas ? Array.from(new Set(filas.flatMap(fila => Object.keys(fila)))) : [];
  const totalDiario = (clase: 'ingresos' | 'egresos') => (filas || []).reduce((total, fila) => {
    const esEgreso = fila.tipo === 'EGRESO';
    return total + ((clase === 'egresos') === esEgreso ? Number(fila.monto || 0) : 0);
  }, 0);
  return <section className="mt-4"><h3 className="h6">Consultar informes</h3><form className="row g-2 align-items-end" onSubmit={e => void consultar(e)}>
    <label className="col-md-4">Informe<select className="form-select" value={tipo} onChange={e => { setTipo(e.target.value); setFilas(null); }}><option value="viviendas">Por vivienda</option><option value="rubros">Por rubro</option><option value="presupuesto">Presupuesto y ejecución</option><option value="diario">Libro diario</option><option value="anual">Informe anual</option><option value="periodico">Informe periódico</option></select></label>
    {tipo === 'viviendas' ? <label className="col-md-3">Período opcional<input type="month" className="form-control" value={periodo} onChange={e => { setPeriodo(e.target.value); setFilas(null); }} /></label> : ['presupuesto','anual'].includes(tipo) ? <label className="col-md-2">Año<input required type="number" min="2000" max="2100" className="form-control" value={anio} onChange={e => { setAnio(e.target.value); setFilas(null); }} /></label> : <><label className="col-md-2">Desde<input required type="date" className="form-control" value={desde} onChange={e => { setDesde(e.target.value); setFilas(null); }} /></label><label className="col-md-2">Hasta<input required type="date" min={desde} className="form-control" value={hasta} onChange={e => { setHasta(e.target.value); setFilas(null); }} /></label></>}
    <div className="col-md-auto"><button className="btn btn-primary" disabled={busy}>Consultar</button></div>{tipo === 'rubros' && <div className="col-md-auto"><button type="button" className="btn btn-outline-primary" disabled={busy || !filas} onClick={() => void descargar()}>Descargar CSV</button></div>}
  </form>{error && <div role="alert" className="alert alert-danger mt-3">{error}</div>}{filas && tipo === 'diario' && <div className="alert alert-light border mt-3">Ingresos: ${totalDiario('ingresos').toFixed(2)} · Egresos: ${totalDiario('egresos').toFixed(2)} · Saldo: ${(totalDiario('ingresos') - totalDiario('egresos')).toFixed(2)}</div>}{filas && (filas.length ? <div className="table-responsive mt-3"><table className="table table-sm table-striped"><thead><tr>{columnas.map(c => <th key={c}>{c.replaceAll('_', ' ')}</th>)}</tr></thead><tbody>{filas.map((fila, i) => <tr key={i}>{columnas.map(c => <td key={c}>{fila[c] == null ? '—' : String(fila[c])}</td>)}</tr>)}</tbody></table></div> : <p className="text-secondary mt-3">No hay resultados para los filtros seleccionados.</p>)}</section>;
}
