import { useMemo, useState, type ReactNode } from 'react';

const pageSizes = [5, 10, 15, 25, 50];

const normalize = (value: string) =>
  value
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');

export function useTableControls<T>(rows: T[], searchText: (row: T) => string, initialSize = 10) {
  const [query, setQuery] = useState('');
  const [size, setSize] = useState(initialSize);
  const [requestedPage, setPage] = useState(1);

  const filtered = useMemo(() => {
    const terms = normalize(query.trim()).split(/\s+/).filter(Boolean);
    if (!terms.length) return rows;
    return rows.filter((row) => {
      const searchable = normalize(searchText(row));
      return terms.every((term) => searchable.includes(term));
    });
  }, [query, rows, searchText]);

  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const page = Math.min(requestedPage, pages);
  const offset = (page - 1) * size;

  return {
    rows: filtered.slice(offset, offset + size),
    filteredCount: filtered.length,
    query,
    size,
    page,
    pages,
    total: filtered.length,
    offset,
    setQuery(value: string) {
      setQuery(value);
      setPage(1);
    },
    setSize(value: number) {
      setSize(value);
      setPage(1);
    },
    setPage,
  };
}

type Controls = Omit<ReturnType<typeof useTableControls<unknown>>, 'rows'>;

export function TableFilters({
  table,
  label = 'Buscar',
  placeholder = 'Buscar en la tabla',
  children,
}: {
  table: Controls;
  label?: string;
  placeholder?: string;
  children?: ReactNode;
}) {
  return (
    <div className="table-filters">
      <label className="table-search">
        {label && <span>{label}</span>}
        <span className="table-search-input-wrap">
          <i className="pi pi-search" aria-hidden="true" />
          <input
            type="search"
            placeholder={placeholder}
            value={table.query}
            onChange={(event) => table.setQuery(event.target.value)}
          />
        </span>
      </label>
      {children}
    </div>
  );
}

export function TablePagination({ table }: { table: Controls }) {
  const pageNumbers: Array<number | 'ellipsis'> = [];
  for (let i = 1; i <= table.pages; i += 1) {
    if (i === 1 || i === table.pages || Math.abs(i - table.page) <= 2) {
      pageNumbers.push(i);
    } else if (pageNumbers[pageNumbers.length - 1] !== 'ellipsis') {
      pageNumbers.push('ellipsis');
    }
  }

  return (
    <nav className="table-pagination" aria-label="Paginación de la tabla">
      <span className="table-page-status" aria-live="polite">
        {table.total
          ? `${table.offset + 1}–${Math.min(table.offset + table.size, table.total)} de ${table.total}`
          : '0 registros'}
      </span>
      <button
        type="button"
        className="table-page-button"
        aria-label="Primera página"
        disabled={table.page <= 1}
        onClick={() => table.setPage(1)}
      >
        <i className="pi pi-angle-double-left" aria-hidden="true" />
      </button>
      <button
        type="button"
        className="table-page-button"
        aria-label="Página anterior"
        disabled={table.page <= 1}
        onClick={() => table.setPage(Math.max(1, table.page - 1))}
      >
        <i className="pi pi-angle-left" aria-hidden="true" />
      </button>
      <div className="table-page-numbers">
        {pageNumbers.map((item, idx) =>
          item === 'ellipsis' ? (
            <span key={`ellipsis-${idx}`} style={{ padding: '0 .25rem', color: 'var(--muted)' }}>
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              className="table-page-button"
              aria-label={`Página ${item}`}
              aria-current={item === table.page ? 'page' : undefined}
              onClick={() => table.setPage(item)}
            >
              {item}
            </button>
          ),
        )}
      </div>
      <button
        type="button"
        className="table-page-button"
        aria-label="Página siguiente"
        disabled={table.page >= table.pages}
        onClick={() => table.setPage(Math.min(table.pages, table.page + 1))}
      >
        <i className="pi pi-angle-right" aria-hidden="true" />
      </button>
      <button
        type="button"
        className="table-page-button"
        aria-label="Última página"
        disabled={table.page >= table.pages}
        onClick={() => table.setPage(table.pages)}
      >
        <i className="pi pi-angle-double-right" aria-hidden="true" />
      </button>
      <div className="table-size">
        <select
          aria-label="Registros por página"
          value={table.size}
          onChange={(event) => table.setSize(Number(event.target.value))}
        >
          {pageSizes.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
        <i className="pi pi-angle-down" aria-hidden="true" />
      </div>
    </nav>
  );
}
