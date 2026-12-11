export type PrintTone = 'default' | 'primary' | 'success' | 'danger' | 'warning';

export interface PrintKpi {
  label: string;
  value: string;
  tone?: PrintTone;
}

export interface PrintCell {
  text: string;
  align?: 'left' | 'right' | 'center';
  bold?: boolean;
  mono?: boolean;
  badge?: 'primary' | 'success' | 'danger' | 'warning' | 'neutral';
}

export interface PrintTableSection {
  title: string;
  subtitle?: string;
  headers: Array<{ text: string; align?: 'left' | 'right' | 'center' }>;
  rows: PrintCell[][];
  footerRow?: PrintCell[];
  emptyText?: string;
}

export interface PrintSignature {
  role: string;
  name?: string;
}

export interface PrintDocumentOptions {
  conjuntoNombre: string;
  conjuntoCodigo?: string;
  documentType: string;
  title: string;
  subtitle?: string;
  documentCode?: string;
  issuedBy?: string;
  kpis?: PrintKpi[];
  metadata?: Array<[string, string]>;
  statement?: string;
  sections?: PrintTableSection[];
  notes?: string[];
  signatures?: PrintSignature[];
  copyLabel?: string;
  footerNote?: string;
  orientation?: 'portrait' | 'landscape';
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatEmissionTimestamp(): string {
  const now = new Date();
  return now.toLocaleString('es-EC', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function renderBlock(options: PrintDocumentOptions, emittedAt: string, copyBadge?: string): string {
  const kpisHtml = options.kpis?.length
    ? `<table class="summary-strip" role="presentation">
        <tbody>
          <tr>
            ${options.kpis
              .map(
                (k) => `<td>
                  <div class="summary-label">${escapeHtml(k.label)}</div>
                  <div class="summary-value">${escapeHtml(k.value)}</div>
                </td>`,
              )
              .join('')}
          </tr>
        </tbody>
      </table>`
    : '';

  const metadataHtml = options.metadata?.length
    ? `<table class="meta-table">
        <tbody>
          ${options.metadata
            .reduce<Array<Array<[string, string]>>>((pairs, item, index) => {
              if (index % 2 === 0) pairs.push([item]);
              else pairs[pairs.length - 1].push(item);
              return pairs;
            }, [])
            .map((pair) => {
              const [first, second] = pair;
              return `<tr>
                <th>${escapeHtml(first[0])}</th>
                <td>${escapeHtml(first[1] || '—')}</td>
                ${
                  second
                    ? `<th>${escapeHtml(second[0])}</th><td>${escapeHtml(second[1] || '—')}</td>`
                    : '<th></th><td></td>'
                }
              </tr>`;
            })
            .join('')}
        </tbody>
      </table>`
    : '';

  const statementHtml = options.statement
    ? `<p class="statement-text">${escapeHtml(options.statement)}</p>`
    : '';

  const sectionsHtml = (options.sections || [])
    .map((sec) => {
      const ths = sec.headers
        .map((h) => `<th class="align-${h.align || 'left'}">${escapeHtml(h.text)}</th>`)
        .join('');

      const bodyRows = sec.rows.length
        ? sec.rows
            .map(
              (row) =>
                `<tr>${row
                  .map((cell) => {
                    const cls = [
                      `align-${cell.align || 'left'}`,
                      cell.bold ? 'is-bold' : '',
                      cell.mono ? 'is-mono' : '',
                      cell.badge ? 'is-status' : '',
                    ]
                      .filter(Boolean)
                      .join(' ');
                    return `<td class="${cls}">${escapeHtml(cell.text)}</td>`;
                  })
                  .join('')}</tr>`,
            )
            .join('')
        : `<tr><td colspan="${sec.headers.length}" class="empty-cell">${escapeHtml(sec.emptyText || 'Sin registros para mostrar.')}</td></tr>`;

      const footHtml = sec.footerRow?.length
        ? `<tfoot><tr>${sec.footerRow
            .map(
              (cell) =>
                `<td class="align-${cell.align || 'left'} ${cell.bold ? 'is-bold' : ''}">${escapeHtml(cell.text)}</td>`,
            )
            .join('')}</tr></tfoot>`
        : '';

      return `<section class="doc-section">
        <div class="section-head">
          <h3>${escapeHtml(sec.title)}</h3>
          ${sec.subtitle ? `<span class="section-sub">${escapeHtml(sec.subtitle)}</span>` : ''}
        </div>
        <table class="doc-table">
          <thead><tr>${ths}</tr></thead>
          <tbody>${bodyRows}</tbody>
          ${footHtml}
        </table>
      </section>`;
    })
    .join('');

  const notesHtml = options.notes?.length
    ? `<div class="notes-block">
        <div class="notes-title">Observaciones</div>
        ${options.notes.map((n) => `<p>${escapeHtml(n)}</p>`).join('')}
      </div>`
    : '';

  const signaturesHtml = options.signatures?.length
    ? `<div class="signatures-grid" style="grid-template-columns: repeat(${Math.min(options.signatures.length, 3)}, minmax(0, 1fr));">
        ${options.signatures
          .map(
            (sig) => `<div class="sig-slot">
              <div class="sig-line"></div>
              <div class="sig-role">${escapeHtml(sig.role)}</div>
              ${sig.name ? `<div class="sig-name">${escapeHtml(sig.name)}</div>` : ''}
            </div>`,
          )
          .join('')}
      </div>`
    : '';

  return `<article class="sheet-block">
    <header class="letterhead">
      <div class="lh-left">
        <div class="lh-org">${escapeHtml(options.conjuntoNombre)}</div>
        <div class="lh-sub">Administración General · Propiedad Horizontal${options.conjuntoCodigo ? ` · Código ${escapeHtml(options.conjuntoCodigo)}` : ''}</div>
      </div>
      <div class="lh-right">
        <div class="lh-type">${escapeHtml(options.documentType)}${copyBadge ? ` — ${escapeHtml(copyBadge)}` : ''}</div>
        ${options.documentCode ? `<div class="lh-code">N.º ${escapeHtml(options.documentCode)}</div>` : ''}
        <div class="lh-date">Fecha de emisión: ${escapeHtml(emittedAt)}${options.issuedBy ? ` · Usuario: ${escapeHtml(options.issuedBy)}` : ''}</div>
      </div>
    </header>

    <div class="doc-title-block">
      <h1>${escapeHtml(options.title)}</h1>
      ${options.subtitle ? `<p class="doc-subtitle">${escapeHtml(options.subtitle)}</p>` : ''}
    </div>

    ${kpisHtml}
    ${metadataHtml}
    ${statementHtml}
    ${sectionsHtml}
    ${notesHtml}
    ${signaturesHtml}

    <footer class="doc-footer">
      <span>${escapeHtml(options.footerNote || 'Documento emitido por el Sistema de Gestión Condominal.')}</span>
      <span>${escapeHtml(options.conjuntoNombre)} · ${escapeHtml(emittedAt)}</span>
    </footer>
  </article>`;
}

export function buildInstitutionalDocumentHtml(options: PrintDocumentOptions): string {
  const emittedAt = formatEmissionTimestamp();
  const pageSize = options.orientation === 'landscape' ? 'A4 landscape' : 'A4 portrait';

  const contentHtml = options.copyLabel
    ? `${renderBlock(options, emittedAt, 'ORIGINAL')}
       <div class="cut-divider"><span>${escapeHtml(options.copyLabel)}</span></div>
       ${renderBlock(options, emittedAt, 'COPIA')}`
    : renderBlock(options, emittedAt);

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(options.title)} — ${escapeHtml(options.conjuntoNombre)}</title>
  <style>
    @page {
      size: ${pageSize};
      margin: 15mm 16mm;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #e5e5e5;
      color: #111111;
      font-family: 'Segoe UI', Arial, Helvetica, sans-serif;
      font-size: 9.5pt;
      line-height: 1.45;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .preview-toolbar {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 9px 20px;
      background: #1f1f1f;
      color: #f5f5f5;
      font-size: 13px;
    }
    .preview-toolbar-actions {
      display: flex;
      gap: 8px;
    }
    .preview-btn {
      padding: 6px 14px;
      border: 1px solid #666666;
      background: #2e2e2e;
      color: #ffffff;
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }
    .preview-btn.primary {
      background: #ffffff;
      border-color: #ffffff;
      color: #111111;
    }
    .page-canvas {
      max-width: ${options.orientation === 'landscape' ? '280mm' : '200mm'};
      margin: 18px auto 28px;
      padding: 24px 28px;
      background: #ffffff;
      border: 1px solid #cccccc;
    }
    .sheet-block {
      break-inside: avoid;
    }
    .letterhead {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 16px;
      padding-bottom: 9px;
      border-bottom: 2px solid #111111;
      margin-bottom: 14px;
    }
    .lh-org {
      font-size: 12.5pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      color: #111111;
    }
    .lh-sub {
      font-size: 8.2pt;
      color: #444444;
      margin-top: 2px;
    }
    .lh-right {
      text-align: right;
      flex-shrink: 0;
    }
    .lh-type {
      font-size: 8.5pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #111111;
    }
    .lh-code {
      font-size: 9.2pt;
      font-weight: 700;
      color: #111111;
      margin-top: 2px;
      font-variant-numeric: tabular-nums;
    }
    .lh-date {
      font-size: 7.8pt;
      color: #444444;
      margin-top: 2px;
    }
    .doc-title-block {
      margin-bottom: 14px;
    }
    .doc-title-block h1 {
      margin: 0;
      font-size: 13pt;
      font-weight: 700;
      color: #111111;
    }
    .doc-subtitle {
      margin: 3px 0 0;
      font-size: 8.8pt;
      color: #444444;
    }
    .summary-strip {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 14px;
      table-layout: fixed;
    }
    .summary-strip td {
      border: 1px solid #999999;
      padding: 7px 10px;
      background: #fafafa;
      vertical-align: top;
    }
    .summary-label {
      font-size: 7.4pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #444444;
    }
    .summary-value {
      margin-top: 3px;
      font-size: 11.5pt;
      font-weight: 700;
      color: #111111;
      font-variant-numeric: tabular-nums;
    }
    .meta-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 14px;
      font-size: 8.6pt;
    }
    .meta-table th,
    .meta-table td {
      border: 1px solid #bbbbbb;
      padding: 5px 8px;
      text-align: left;
      vertical-align: top;
    }
    .meta-table th {
      width: 20%;
      background: #f4f4f4;
      font-weight: 700;
      color: #222222;
    }
    .meta-table td {
      width: 30%;
      color: #111111;
    }
    .statement-text {
      margin: 0 0 14px;
      padding: 10px 12px;
      border: 1px solid #999999;
      background: #ffffff;
      font-size: 9.2pt;
      color: #111111;
      text-align: justify;
    }
    .doc-section {
      margin-bottom: 14px;
    }
    .section-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 5px;
    }
    .section-head h3 {
      margin: 0;
      font-size: 9.6pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      color: #111111;
    }
    .section-sub {
      font-size: 8pt;
      color: #555555;
    }
    .doc-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 8.6pt;
      font-variant-numeric: tabular-nums;
    }
    .doc-table thead {
      display: table-header-group;
    }
    .doc-table th {
      background: #f2f2f2;
      color: #111111;
      font-weight: 700;
      padding: 6px 8px;
      border-top: 1.5px solid #111111;
      border-bottom: 1.5px solid #111111;
      border-left: 1px solid #cccccc;
      border-right: 1px solid #cccccc;
      white-space: nowrap;
    }
    .doc-table td {
      padding: 5.5px 8px;
      border: 1px solid #d4d4d4;
      color: #111111;
      vertical-align: middle;
    }
    .doc-table tbody tr:nth-child(even) {
      background: #fafafa;
    }
    .doc-table tr {
      break-inside: avoid;
    }
    .doc-table tfoot td {
      background: #f2f2f2;
      border-top: 1.5px solid #111111;
      border-bottom: 1.5px solid #111111;
      font-weight: 700;
      color: #111111;
    }
    .align-left { text-align: left; }
    .align-right { text-align: right; }
    .align-center { text-align: center; }
    .is-bold { font-weight: 700; color: #111111; }
    .is-mono { font-family: Consolas, 'Courier New', monospace; font-size: 8.2pt; }
    .is-status { font-weight: 600; text-transform: uppercase; font-size: 8pt; letter-spacing: 0.02em; }
    .empty-cell { text-align: center; color: #555555; padding: 14px; font-style: italic; }
    .notes-block {
      margin-bottom: 12px;
      padding: 8px 10px;
      border: 1px solid #cccccc;
      font-size: 8.2pt;
      color: #333333;
    }
    .notes-title {
      font-weight: 700;
      text-transform: uppercase;
      font-size: 7.6pt;
      letter-spacing: 0.04em;
      margin-bottom: 3px;
      color: #111111;
    }
    .notes-block p { margin: 2px 0; }
    .signatures-grid {
      display: grid;
      gap: 28px;
      margin-top: 32px;
      margin-bottom: 12px;
      break-inside: avoid;
    }
    .sig-slot {
      text-align: center;
      padding-top: 26px;
    }
    .sig-line {
      border-top: 1px solid #111111;
      margin-bottom: 5px;
    }
    .sig-role {
      font-size: 8.3pt;
      font-weight: 700;
      color: #111111;
    }
    .sig-name {
      font-size: 7.9pt;
      color: #444444;
    }
    .doc-footer {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      padding-top: 7px;
      margin-top: 12px;
      border-top: 1px solid #999999;
      font-size: 7.4pt;
      color: #555555;
    }
    .cut-divider {
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 18px 0;
      color: #444444;
      font-size: 7.6pt;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }
    .cut-divider::before,
    .cut-divider::after {
      content: '';
      flex: 1;
      border-top: 1px dashed #666666;
    }
    @media print {
      html, body { background: #ffffff; }
      .preview-toolbar { display: none !important; }
      .page-canvas {
        max-width: none;
        margin: 0;
        padding: 0;
        border: 0;
      }
    }
  </style>
</head>
<body>
  <div class="preview-toolbar">
    <span>Vista previa de impresión · ${escapeHtml(options.title)}</span>
    <div class="preview-toolbar-actions">
      <button type="button" class="preview-btn primary" onclick="window.print()">Imprimir / Guardar PDF</button>
      <button type="button" class="preview-btn" onclick="window.close()">Cerrar</button>
    </div>
  </div>
  <main class="page-canvas">
    ${contentHtml}
  </main>
  <script>
    window.addEventListener('load', function () {
      setTimeout(function () { window.print(); }, 180);
    });
  </script>
</body>
</html>`;
}

export function openPrintDocument(options: PrintDocumentOptions): boolean {
  const popup = window.open('', '_blank', 'width=940,height=780');
  if (!popup) return false;
  popup.document.open();
  popup.document.write(buildInstitutionalDocumentHtml(options));
  popup.document.close();
  popup.focus();
  return true;
}

export function formatCurrency(value: unknown): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '$0.00';
  return `$${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
