import type { SoldSummary } from '../core/summary';
import type { SaleRecord } from '../core/types';
import { toCsv } from '../sources/csv';
import { CHART } from '../ui/theme';
import { salesSheet, summarySheet } from './sheets';

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A file-system-safe base name from the search name. */
export const fileBase = (queryName: string): string =>
  queryName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sold-listings';

export function exportCsv(records: readonly SaleRecord[], queryName: string): void {
  downloadBlob(new Blob([toCsv(records)], { type: 'text/csv;charset=utf-8' }), `${fileBase(queryName)}-sold.csv`);
}

export async function exportExcel(records: readonly SaleRecord[], summary: SoldSummary): Promise<void> {
  // Loaded on first use so the app's first download stays small.
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const blob = await writeXlsxFile([
    {
      data: salesSheet(records),
      sheet: 'Sales',
      columns: [{ width: 16 }, { width: 60 }, { width: 12 }, { width: 10 }, { width: 10 }, { width: 12 }, { width: 18 }, { width: 14 }, { width: 10 }, { width: 40 }],
    },
    { data: summarySheet(summary), sheet: 'Summary', columns: [{ width: 22 }, { width: 80 }] },
  ]).toBlob();
  downloadBlob(blob, `${fileBase(summary.query)}-sold.xlsx`);
}

export function exportSummaryJson(summary: SoldSummary): void {
  const text = `${JSON.stringify(summary, null, 2)}\n`;
  downloadBlob(new Blob([text], { type: 'application/json' }), `${fileBase(summary.query)}-summary.json`);
}

const escapeXml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Saves the chart as a PNG with a title block above it, so the image still
 * makes sense once it has left the app.
 */
export async function exportChartPng(svg: SVGSVGElement, title: string, subtitle: string, fileName: string): Promise<void> {
  const width = svg.width.baseVal.value;
  const chartHeight = svg.height.baseVal.value;
  const header = 64;
  const height = chartHeight + header;
  const chart = new XMLSerializer().serializeToString(svg);
  const framed =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<rect width="100%" height="100%" fill="${CHART.surface}"/>` +
    `<text x="16" y="28" font-family='${CHART.font}' font-size="16" font-weight="600" fill="${CHART.ink}">${escapeXml(title)}</text>` +
    `<text x="16" y="50" font-family='${CHART.font}' font-size="13" fill="${CHART.inkSecondary}">${escapeXml(subtitle)}</text>` +
    `<g transform="translate(0 ${header})">${chart}</g></svg>`;

  const url = URL.createObjectURL(new Blob([framed], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('The chart could not be drawn as an image.'));
      image.src = url;
    });
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const context = canvas.getContext('2d')!;
    context.scale(scale, scale);
    context.drawImage(image, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('The chart could not be saved as a PNG.');
    downloadBlob(blob, fileName);
  } finally {
    URL.revokeObjectURL(url);
  }
}
