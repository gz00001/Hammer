/**
 * Chart colours as literal values, because the chart is also exported as a
 * standalone PNG and cannot lean on the page's stylesheet. The three series hues
 * were checked together for colour-blind separation on this dark surface.
 */
export const CHART = {
  surface: '#1a1a19',
  ink: '#f0efec',
  inkSecondary: '#c3c2b7',
  muted: '#898781',
  grid: '#2c2c2a',
  axis: '#383835',
  sale: '#3987e5',
  rolling: '#d95926',
  trend: '#199e70',
  font: 'system-ui, -apple-system, "Segoe UI", sans-serif',
} as const;
