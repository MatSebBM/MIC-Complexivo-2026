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

function getActiveAccentColor(): string {
  if (typeof window === 'undefined') return '#12654e';
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim();
  const isDark = document.documentElement.dataset.theme?.endsWith('-dark');
  if (!raw) return '#12654e';
  if (isDark) {
    const map: Record<string, string> = {
      'teal-dark': '#12654e',
      'blue-dark': '#1755b0',
      'indigo-dark': '#4338a8',
      'purple-dark': '#762b99',
    };
    return map[document.documentElement.dataset.theme || ''] || '#1755b0';
  }
  return raw;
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

function renderLogoSvg(accent: string): string {
  return `<svg width="34" height="34" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <rect width="36" height="36" rx="9" fill="${escapeHtml(accent)}" />
    <path d="M10 25V14.5L18 9L26 14.5V25H20.5V19H15.5V25H10Z" fill="#FFFFFF" />
    <rect x="16.5" y="13.2" width="3" height="3" rx="0.6" fill="${escapeHtml(accent)}" />
  </svg>`;
}

function renderBlock(options: PrintDocumentOptions, accent: string, emittedAt: string, copyBadge?: string): string {
  const conjuntoLine = options.conjuntoCodigo
    ? `${options.conjuntoNombre} · ${options.conjuntoCodigo}`
    : options.conjuntoNombre;

  const kpisHtml = options.kpis?.length
    ? `<div class="kpi-grid" style="grid-template-columns: repeat(${Math.min(options.kpis.length, 4)}, minmax(0, 1fr));">
        ${options.kpis
          .map(
            (k) => `<div class="kpi-card tone-${k.tone || 'default'}">
              <div class="kpi-label">${escapeHtml(k.label)}</div>
              <div class="kpi-value">${escapeHtml(k.value)}</div>
            </div>`,
          )
          .join('')}
      </div>`
    : '';

  const metadataHtml = options.metadata?.length
    ? `<div class="meta-box">
        ${options.metadata
          .map(
            ([label, value]) => `<div class="meta-item">
              <div class="meta-label">${escapeHtml(label)}</div>
              <div class="meta-value">${escapeHtml(value || '—')}</div>
            </div>`,
          )
          .join('')}
      </div>`
    : '';

  const statementHtml = options.statement
    ? `<div class="statement-box">${escapeHtml(options.statement)}</div>`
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
                    ]
                      .filter(Boolean)
                      .join(' ');
                    const inner = cell.badge
                      ? `<span class="pill pill-${cell.badge}">${escapeHtml(cell.text)}</span>`
                      : escapeHtml(cell.text);
                    return `<td class="${cls}">${inner}</td>`;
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
    ? `<div class="notes-box">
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
      <div class="lh-brand">
        ${renderLogoSvg(accent)}
        <div>
          <div class="lh-org">${escapeHtml(conjuntoLine)}</div>
          <div class="lh-sub">Sistema de Gestión Condominal · Administración Residencial</div>
        </div>
      </div>
      <div class="lh-meta">
        <div class="doc-type-row">
          <span class="doc-type-badge">${escapeHtml(options.documentType)}</span>
          ${copyBadge ? `<span class="copy-badge">${escapeHtml(copyBadge)}</span>` : ''}
        </div>
        ${options.documentCode ? `<div class="lh-code">N.º ${escapeHtml(options.documentCode)}</div>` : ''}
        <div class="lh-date">Emitido: ${escapeHtml(emittedAt)}${options.issuedBy ? ` · Por: ${escapeHtml(options.issuedBy)}` : ''}</div>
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
      <span>${escapeHtml(options.footerNote || 'Documento oficial emitido por el Sistema de Gestión Condominal.')}</span>
      <span>${escapeHtml(options.conjuntoNombre)} · ${escapeHtml(emittedAt)}</span>
    </footer>
  </article>`;
}

export function buildInstitutionalDocumentHtml(options: PrintDocumentOptions): string {
  const accent = getActiveAccentColor();
  const emittedAt = formatEmissionTimestamp();
  const pageSize = options.orientation === 'landscape' ? 'A4 landscape' : 'A4 portrait';

  const contentHtml = options.copyLabel
    ? `${renderBlock(options, accent, emittedAt, 'ORIGINAL')}
       <div class="cut-divider"><span>${escapeHtml(options.copyLabel)}</span></div>
       ${renderBlock(options, accent, emittedAt, 'COPIA')}`
    : renderBlock(options, accent, emittedAt);

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(options.title)} — ${escapeHtml(options.conjuntoNombre)}</title>
  <style>
    @page {
      size: ${pageSize};
      margin: 14mm 15mm;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #e2e8f0;
      color: #0f172a;
      font-family: 'Segoe UI', system-ui, -apple-system, Roboto, Arial, sans-serif;
      font-size: 10pt;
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
      padding: 10px 20px;
      background: #0f172a;
      color: #f8fafc;
      font-size: 13px;
    }
    .preview-toolbar-actions {
      display: flex;
      gap: 8px;
    }
    .preview-btn {
      padding: 7px 14px;
      border-radius: 999px;
      border: 1px solid #475569;
      background: #1e293b;
      color: #f8fafc;
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }
    .preview-btn.primary {
      background: ${escapeHtml(accent)};
      border-color: ${escapeHtml(accent)};
      color: #ffffff;
    }
    .page-canvas {
      max-width: ${options.orientation === 'landscape' ? '280mm' : '200mm'};
      margin: 18px auto 28px;
      padding: 20px 26px;
      background: #ffffff;
      border-radius: 10px;
      box-shadow: 0 10px 30px rgba(15, 23, 42, .12);
    }
    .sheet-block {
      break-inside: avoid;
    }
    .letterhead {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      padding-bottom: 12px;
      border-bottom: 2.5px solid ${escapeHtml(accent)};
      margin-bottom: 14px;
    }
    .lh-brand {
      display: flex;
      align-items: center;
      gap: 11px;
    }
    .lh-org {
      font-size: 13pt;
      font-weight: 800;
      color: #0f172a;
      letter-spacing: -0.01em;
    }
    .lh-sub {
      font-size: 8.4pt;
      color: #475569;
      margin-top: 1px;
    }
    .lh-meta {
      text-align: right;
      flex-shrink: 0;
    }
    .doc-type-row {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      justify-content: flex-end;
    }
    .doc-type-badge {
      display: inline-block;
      padding: 3px 9px;
      border-radius: 999px;
      background: ${escapeHtml(accent)};
      color: #ffffff;
      font-size: 7.6pt;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }
    .copy-badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      border: 1px solid #94a3b8;
      color: #334155;
      font-size: 7.4pt;
      font-weight: 700;
      letter-spacing: 0.04em;
    }
    .lh-code {
      margin-top: 4px;
      font-size: 9.5pt;
      font-weight: 700;
      color: #0f172a;
      font-variant-numeric: tabular-nums;
    }
    .lh-date {
      margin-top: 2px;
      font-size: 7.8pt;
      color: #64748b;
    }
    .doc-title-block {
      margin-bottom: 14px;
    }
    .doc-title-block h1 {
      margin: 0;
      font-size: 14pt;
      font-weight: 800;
      color: #0f172a;
      letter-spacing: -0.01em;
    }
    .doc-subtitle {
      margin: 3px 0 0;
      font-size: 9.2pt;
      color: #475569;
    }
    .kpi-grid {
      display: grid;
      gap: 10px;
      margin-bottom: 14px;
    }
    .kpi-card {
      padding: 9px 11px;
      border: 1px solid #cbd5e1;
      border-top: 3px solid #64748b;
      border-radius: 7px;
      background: #f8fafc;
    }
    .kpi-card.tone-primary { border-top-color: ${escapeHtml(accent)}; }
    .kpi-card.tone-success { border-top-color: #15803d; }
    .kpi-card.tone-danger { border-top-color: #b91c1c; }
    .kpi-card.tone-warning { border-top-color: #b45309; }
    .kpi-label {
      font-size: 7.6pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #64748b;
    }
    .kpi-value {
      margin-top: 3px;
      font-size: 12.5pt;
      font-weight: 800;
      color: #0f172a;
      font-variant-numeric: tabular-nums;
    }
    .meta-box {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px 18px;
      padding: 11px 14px;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      background: #f8fafc;
      margin-bottom: 14px;
    }
    .meta-item {
      border-bottom: 1px dashed #e2e8f0;
      padding-bottom: 5px;
    }
    .meta-label {
      font-size: 7.4pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #64748b;
    }
    .meta-value {
      font-size: 9.6pt;
      font-weight: 600;
      color: #0f172a;
      margin-top: 1px;
    }
    .statement-box {
      padding: 12px 14px;
      border: 1px solid #cbd5e1;
      border-left: 4px solid ${escapeHtml(accent)};
      border-radius: 6px;
      background: #f8fafc;
      margin-bottom: 14px;
      font-size: 9.6pt;
      color: #1e293b;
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
      margin-bottom: 6px;
    }
    .section-head h3 {
      margin: 0;
      font-size: 10.2pt;
      font-weight: 700;
      color: #0f172a;
    }
    .section-sub {
      font-size: 8.2pt;
      color: #64748b;
    }
    .doc-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 8.8pt;
      font-variant-numeric: tabular-nums;
    }
    .doc-table thead {
      display: table-header-group;
    }
    .doc-table th {
      background: #f1f5f9;
      color: #1e293b;
      font-weight: 700;
      padding: 6px 8px;
      border-top: 1.5px solid ${escapeHtml(accent)};
      border-bottom: 1.5px solid #cbd5e1;
      white-space: nowrap;
    }
    .doc-table td {
      padding: 6px 8px;
      border-bottom: 1px solid #e2e8f0;
      color: #1e293b;
      vertical-align: middle;
    }
    .doc-table tbody tr:nth-child(even) {
      background: #f8fafc;
    }
    .doc-table tr {
      break-inside: avoid;
    }
    .doc-table tfoot td {
      background: #f1f5f9;
      border-top: 1.5px solid #94a3b8;
      border-bottom: 1.5px solid #94a3b8;
      font-weight: 700;
      color: #0f172a;
    }
    .align-left { text-align: left; }
    .align-right { text-align: right; }
    .align-center { text-align: center; }
    .is-bold { font-weight: 700; color: #0f172a; }
    .is-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 8.3pt; }
    .empty-cell { text-align: center; color: #64748b; padding: 14px; font-style: italic; }
    .pill {
      display: inline-block;
      padding: 1.5px 7px;
      border-radius: 999px;
      font-size: 7.4pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.02em;
    }
    .pill-primary { background: #dbeafe; color: #1e40af; }
    .pill-success { background: #dcfce7; color: #166534; }
    .pill-danger { background: #fee2e2; color: #991b1b; }
    .pill-warning { background: #fef3c7; color: #92400e; }
    .pill-neutral { background: #e2e8f0; color: #334155; }
    .notes-box {
      padding: 8px 12px;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      background: #f8fafc;
      margin-bottom: 12px;
      font-size: 8.4pt;
      color: #475569;
    }
    .notes-box p { margin: 2px 0; }
    .signatures-grid {
      display: grid;
      gap: 24px;
      margin-top: 26px;
      margin-bottom: 12px;
      break-inside: avoid;
    }
    .sig-slot {
      text-align: center;
      padding-top: 22px;
    }
    .sig-line {
      border-top: 1px solid #475569;
      margin-bottom: 5px;
    }
    .sig-role {
      font-size: 8.4pt;
      font-weight: 700;
      color: #0f172a;
    }
    .sig-name {
      font-size: 8pt;
      color: #475569;
    }
    .doc-footer {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      padding-top: 8px;
      margin-top: 12px;
      border-top: 1px solid #cbd5e1;
      font-size: 7.5pt;
      color: #64748b;
    }
    .cut-divider {
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 18px 0;
      color: #64748b;
      font-size: 7.8pt;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    .cut-divider::before,
    .cut-divider::after {
      content: '';
      flex: 1;
      border-top: 1.5px dashed #94a3b8;
    }
    @media print {
      html, body { background: #ffffff; }
      .preview-toolbar { display: none !important; }
      .page-canvas {
        max-width: none;
        margin: 0;
        padding: 0;
        border-radius: 0;
        box-shadow: none;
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
