/** Xuất dữ liệu ra file JSON / CSV (CSV có BOM để Excel đọc đúng tiếng Việt) */

function download(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const stamp = () => new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');

export function exportJson(products) {
  download(JSON.stringify(products, null, 2), `viettuans-products-${stamp()}.json`, 'application/json');
}

const CSV_COLUMNS = [
  ['url', (p) => p.url],
  ['name', (p) => p.name],
  ['sku', (p) => p.sku],
  ['brand', (p) => p.brand],
  ['category_parent', (p) => p.category_path?.[0]],
  ['category_child', (p) => p.category_path?.slice(1).join(' > ')],
  ['price', (p) => p.price],
  ['old_price', (p) => p.old_price],
  ['price_text', (p) => p.price_text],
  ['in_stock', (p) => (p.in_stock == null ? '' : p.in_stock ? 1 : 0)],
  ['stock_text', (p) => p.stock_text],
  ['warranty', (p) => p.warranty],
  ['short_description', (p) => p.short_description],
  ['specs', (p) => (p.specs ?? []).map((s) => `${s.name}: ${s.value}`).join('\n')],
  ['main_image', (p) => p.images?.[0]],
  ['images', (p) => (p.images ?? []).join('\n')],
  ['description_html', (p) => p.description_html],
  ['scraped_at', (p) => p.scraped_at],
];

const csvCell = (v) => {
  if (v == null) return '';
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function exportCsv(products, { includeDescription = true } = {}) {
  const cols = CSV_COLUMNS.filter(([name]) => includeDescription || name !== 'description_html');
  const lines = [cols.map(([name]) => name).join(',')];
  for (const p of products) lines.push(cols.map(([, get]) => csvCell(get(p))).join(','));
  download('﻿' + lines.join('\r\n'), `viettuans-products-${stamp()}.csv`, 'text/csv;charset=utf-8');
}
