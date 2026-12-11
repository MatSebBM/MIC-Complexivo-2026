import { useState, type FormEvent } from 'react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  formatCurrency,
  openPrintDocument,
  type PrintCell,
  type PrintKpi,
} from '../lib/printTemplate';

type Fila = Record<string, unknown>;

const REPORT_TITLES: Record<string, string> = {
  viviendas: 'Informe Financiero por Vivienda',
  rubros: 'Informe Financiero por Rubro',
  presupuesto: 'Informe de Presupuesto y Ejecución',
  diario: 'Libro Diario de Movimientos',
  anual: 'Informe Económico Anual',
  periodico: 'Informe Económico Periódico',
};

const COLUMN_LABELS: Record<string, string> = {
  vivienda_id: 'Vivienda',
  unit_code: 'Vivienda',
  vivienda: 'Vivienda',
  vivienda_codigo: 'Vivienda',
  period: 'Período',
  periodo: 'Período',
  fecha: 'Fecha',
  tipo: 'Tipo',
  codigo: 'Código',
  rubro: 'Rubro',
  nombre: 'Rubro',
  concepto: 'Concepto',
  descripcion: 'Descripción',
  estado: 'Estado',
  obligaciones: 'Obligaciones',
  generado: 'Generado',
  pagado: 'Pagado',
  pendiente: 'Pendiente',
  saldo: 'Saldo',
  monto: 'Monto',
  ingresos: 'Ingresos',
  egresos: 'Egresos',
  egresos_aprobados: 'Egresos aprobados',
  egresosAprobados: 'Egresos aprobados',
  pagos_expensas: 'Pagos de expensas',
  pagosExpensas: 'Pagos de expensas',
  cartera: 'Cartera pendiente',
  fondo_reserva: 'Fondo de reserva',
  fondoReserva: 'Fondo de reserva',
  presupuestado: 'Presupuestado',
  monto_presupuestado: 'Presupuestado',
  ejecutado: 'Ejecutado',
  monto_ejecutado: 'Ejecutado',
  diferencia: 'Diferencia',
  variacion: 'Variación',
  porcentaje_ejecucion: 'Ejecución (%)',
  total: 'Total',
  mora: 'Mora',
  referencia: 'Referencia',
  recibo: 'Recibo',
};

const CURRENCY_KEYS = new Set([
  'generado',
  'pagado',
  'pendiente',
  'saldo',
  'monto',
  'ingresos',
  'egresos',
  'egresos_aprobados',
  'egresosAprobados',
  'pagos_expensas',
  'pagosExpensas',
  'cartera',
  'fondo_reserva',
  'fondoReserva',
  'presupuestado',
  'monto_presupuestado',
  'ejecutado',
  'monto_ejecutado',
  'diferencia',
  'variacion',
  'total',
  'mora',
]);

function labelForColumn(key: string): string {
  return COLUMN_LABELS[key] || key.replaceAll('_', ' ').replace(/^\w/, (c) => c.toUpperCase());
}

function isCurrencyColumn(key: string): boolean {
  if (CURRENCY_KEYS.has(key)) return true;
  const lower = key.toLowerCase();
  return (
    lower.includes('monto') ||
    lower.includes('saldo') ||
    lower.includes('total') ||
    lower.includes('ingreso') ||
    lower.includes('egreso') ||
    lower.includes('cartera') ||
    lower.includes('pagado') ||
    lower.includes('generado')
  );
}

function formatCellText(key: string, value: unknown): string {
  if (value == null || value === '') return '—';
  if (isCurrencyColumn(key) && Number.isFinite(Number(value))) {
    return formatCurrency(value);
  }
  return String(value);
}

export function InformesGestion({ viviendas = [] }: { viviendas?: Array<{ id: string; codigo: string }> }) {
  const { user } = useAuth();
  const vivMap = new Map(viviendas.map((v) => [v.id, v.codigo]));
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

  const columnas = filas
    ? Array.from(new Set(filas.flatMap((fila) => Object.keys(fila)))).filter(
        (c) => c !== 'rubro_id' && c !== 'id',
      )
    : [];

  const renderCellValue = (key: string, value: unknown): string => {
    if (key === 'vivienda_id' && typeof value === 'string') {
      return vivMap.get(value) || value.slice(0, 8);
    }
    return formatCellText(key, value);
  };

  const totalDiario = (clase: 'ingresos' | 'egresos') =>
    (filas || []).reduce((total, fila) => {
      const esEgreso = fila.tipo === 'EGRESO';
      return total + ((clase === 'egresos') === esEgreso ? Number(fila.monto || 0) : 0);
    }, 0);

  const imprimirPdf = () => {
    if (!filas) return;
    const conjuntoNombre = user?.activeConjunto?.nombre || 'Conjunto Habitacional';
    const conjuntoCodigo = user?.activeConjunto?.codigo;
    const filtroTexto =
      tipo === 'viviendas'
        ? periodo
          ? `Período consultado: ${periodo}`
          : 'Todos los períodos registrados'
        : ['presupuesto', 'anual'].includes(tipo)
          ? `Ejercicio fiscal: ${anio}`
          : `Rango consultado: ${desde} al ${hasta}`;

    const kpis: PrintKpi[] = [];
    if (tipo === 'diario') {
      const ing = totalDiario('ingresos');
      const egr = totalDiario('egresos');
      kpis.push(
        { label: 'Total ingresos', value: formatCurrency(ing), tone: 'success' },
        { label: 'Total egresos', value: formatCurrency(egr), tone: 'danger' },
        { label: 'Saldo neto', value: formatCurrency(ing - egr), tone: 'primary' },
        { label: 'Movimientos', value: String(filas.length), tone: 'default' },
      );
    } else if ((tipo === 'anual' || tipo === 'periodico') && filas[0]) {
      const r = filas[0];
      kpis.push(
        { label: 'Ingresos', value: formatCurrency(r.ingresos), tone: 'success' },
        { label: 'Pagos de expensas', value: formatCurrency(r.pagosExpensas ?? r.pagos_expensas), tone: 'primary' },
        { label: 'Egresos aprobados', value: formatCurrency(r.egresosAprobados ?? r.egresos_aprobados), tone: 'danger' },
        { label: 'Cartera pendiente', value: formatCurrency(r.cartera), tone: 'warning' },
      );
    } else if (filas.length > 0) {
      const numericCols = columnas.filter((c) => isCurrencyColumn(c)).slice(0, 3);
      kpis.push({ label: 'Registros', value: String(filas.length), tone: 'primary' });
      for (const col of numericCols) {
        const sum = filas.reduce((acc, f) => acc + (Number.isFinite(Number(f[col])) ? Number(f[col]) : 0), 0);
        kpis.push({ label: `Total ${labelForColumn(col)}`, value: formatCurrency(sum), tone: 'default' });
      }
    }

    const headers = columnas.map((c) => ({
      text: labelForColumn(c),
      align: isCurrencyColumn(c) ? ('right' as const) : ('left' as const),
    }));

    const rows: PrintCell[][] = filas.map((fila) =>
      columnas.map((c) => {
        const val = fila[c];
        const money = isCurrencyColumn(c);
        const upper = typeof val === 'string' ? val.toUpperCase() : '';
        const isStatus = c === 'tipo' || c === 'estado';
        const badge = isStatus
          ? upper === 'EGRESO' || upper === 'VENCIDO' || upper === 'ANULADO'
            ? ('danger' as const)
            : upper === 'INGRESO' || upper === 'PAGADO' || upper === 'APROBADO'
              ? ('success' as const)
              : ('primary' as const)
          : undefined;
        return {
          text: renderCellValue(c, val),
          align: money ? 'right' : 'left',
          bold: (money && (c === 'saldo' || c === 'pendiente' || c === 'total' || c === 'monto')) || c === 'vivienda_id',
          mono: c === 'vivienda_id' || c === 'codigo',
          badge,
        };
      }),
    );

    const footerRow: PrintCell[] | undefined =
      filas.length > 1 && columnas.some((c) => isCurrencyColumn(c))
        ? columnas.map((c, idx) => {
            if (idx === 0) return { text: 'TOTALES', align: 'left', bold: true };
            if (isCurrencyColumn(c)) {
              const sum = filas.reduce((acc, f) => acc + (Number.isFinite(Number(f[c])) ? Number(f[c]) : 0), 0);
              return { text: formatCurrency(sum), align: 'right', bold: true };
            }
            return { text: '', align: 'left' };
          })
        : undefined;

    const ok = openPrintDocument({
      conjuntoNombre,
      conjuntoCodigo,
      documentType: 'INFORME FINANCIERO',
      title: REPORT_TITLES[tipo] || 'Informe Económico',
      subtitle: filtroTexto,
      issuedBy: user?.username,
      orientation: columnas.length > 6 ? 'landscape' : 'portrait',
      kpis,
      sections: [
        {
          title: 'Detalle de registros',
          subtitle: `${filas.length} ${filas.length === 1 ? 'registro' : 'registros'}`,
          headers,
          rows,
          footerRow,
          emptyText: 'No existen movimientos para los filtros seleccionados.',
        },
      ],
      signatures: [
        { role: 'Tesorería' },
        { role: 'Administración', name: user?.username },
        { role: 'Presidencia' },
      ],
      footerNote: 'Informe económico generado con cifras verificadas del módulo financiero.',
    });
    if (!ok) {
      setError('Permita ventanas emergentes para generar la vista previa e imprimir el informe PDF.');
    }
  };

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

        {filas && (
          <button type="button" className="button session-button" disabled={busy} onClick={imprimirPdf}>
            <i className="pi pi-file-pdf" aria-hidden="true" />
            Imprimir / PDF
          </button>
        )}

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
            Ingresos: <strong>{formatCurrency(totalDiario('ingresos'))}</strong> · Egresos:{' '}
            <strong>{formatCurrency(totalDiario('egresos'))}</strong> · Saldo:{' '}
            <strong>{formatCurrency(totalDiario('ingresos') - totalDiario('egresos'))}</strong>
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
                    <th key={c} scope="col">
                      {labelForColumn(c)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filas.map((fila, i) => (
                  <tr key={i}>
                    {columnas.map((c) => (
                      <td key={c}>{renderCellValue(c, fila[c])}</td>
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
