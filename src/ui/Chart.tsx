import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import type { Analysis, SalePoint } from '../core/analysis';
import { ROLLING_WINDOW_DAYS } from '../core/analysis';
import { leastSquares, polynomialFit, rollingWindow, type Point } from '../core/trend';
import { dateTicks, niceTicks } from './chartScale';
import { formatDay, formatIsoDate, formatMoney } from './format';
import { CHART } from './theme';

export type TrendKind = 'theilSen' | 'linear' | 'polynomial' | 'rollingMean' | 'none';

export const TREND_LABELS: Record<TrendKind, string> = {
  theilSen: 'Trend (robust)',
  linear: 'Trend (least squares)',
  polynomial: 'Trend (curve)',
  rollingMean: `${ROLLING_WINDOW_DAYS}-day average`,
  none: '',
};

/** A horizontal line at a price, labelled at the right edge. */
export interface ReferenceLine {
  label: string;
  value: number;
}

interface Props {
  analysis: Analysis;
  currency: string;
  trendKind: TrendKind;
  references: ReferenceLine[];
  svgRef: RefObject<SVGSVGElement | null>;
}

interface LegendKey {
  mark: 'dot' | 'ring' | 'line' | 'dash';
  color: string;
  label: string;
  x: number;
  y: number;
}

const HEIGHT = 400;
const MARGIN = { right: 132, bottom: 32, left: 60 };
const LEGEND_ROW = 20;
const HOVER_REACH = 28;
const FORMAT_TEXT = { auction: 'Auction', buyItNow: 'Buy It Now', bestOffer: 'Best offer', unknown: '' } as const;

export function Chart({ analysis, currency, trendKind, references, svgRef }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(820);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(360, Math.floor(entry.contentRect.width)));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const model = useMemo(() => {
    const { points, used } = analysis;
    const showLines = !analysis.thin && analysis.stats !== null;
    const lines: ReferenceLine[] = [
      ...(showLines ? [{ label: 'Median', value: analysis.stats!.median }] : []),
      ...references,
    ];

    const basis = used.length > 0 ? used : points;
    const values = [...basis.map((p) => p.price), ...lines.map((l) => l.value)];
    const low = Math.min(...values);
    const high = Math.max(...values);
    const pad = (high - low) * 0.06;
    const yTicks = niceTicks(Math.max(0, low - pad), high + pad, 5);
    const y0 = yTicks[0]!;
    const y1 = yTicks[yTicks.length - 1]!;

    const firstDay = Math.min(...points.map((p) => p.day));
    const lastDay = Math.max(...points.map((p) => p.day));
    const d0 = firstDay - 1;
    const d1 = lastDay + 1;

    const xy: Point[] = used.map((p) => ({ x: p.day, y: p.price }));
    let trend: Point[] = [];
    if (showLines && analysis.trend) {
      if (trendKind === 'theilSen') {
        const { slope, intercept } = analysis.trend;
        trend = [firstDay, lastDay].map((x) => ({ x, y: intercept + slope * x }));
      } else if (trendKind === 'linear') {
        const line = leastSquares(xy);
        if (line) trend = [firstDay, lastDay].map((x) => ({ x, y: line.intercept + line.slope * x }));
      } else if (trendKind === 'polynomial') {
        const curve = polynomialFit(xy, 2);
        if (curve) {
          trend = Array.from({ length: 61 }, (_, i) => {
            const x = firstDay + ((lastDay - firstDay) * i) / 60;
            return { x, y: curve(x) };
          });
        }
      } else if (trendKind === 'rollingMean') {
        trend = rollingWindow(xy, ROLLING_WINDOW_DAYS, 'mean');
      }
    }
    const rolling = showLines ? analysis.rollingMedian : [];

    // Legend keys, wrapped onto more rows when the chart is narrow.
    const keys: Omit<LegendKey, 'x' | 'y'>[] = [{ mark: 'dot', color: CHART.sale, label: 'Sale' }];
    if (analysis.outlierCount > 0) keys.push({ mark: 'ring', color: CHART.muted, label: 'Outlier' });
    if (rolling.length > 1) keys.push({ mark: 'line', color: CHART.rolling, label: `${ROLLING_WINDOW_DAYS}-day median` });
    if (trend.length > 1) keys.push({ mark: 'dash', color: CHART.trend, label: TREND_LABELS[trendKind] });
    let keyX = MARGIN.left;
    let keyRow = 0;
    const legend: LegendKey[] = keys.map((key) => {
      const keyWidth = 26 + key.label.length * 6.8 + 20;
      if (keyX > MARGIN.left && keyX + keyWidth > width - 8) {
        keyX = MARGIN.left;
        keyRow++;
      }
      const placed = { ...key, x: keyX, y: 16 + keyRow * LEGEND_ROW };
      keyX += keyWidth;
      return placed;
    });
    const top = 20 + (keyRow + 1) * LEGEND_ROW;

    const plotW = width - MARGIN.left - MARGIN.right;
    const plotH = HEIGHT - top - MARGIN.bottom;
    const sx = (day: number): number => MARGIN.left + ((day - d0) / (d1 - d0)) * plotW;
    const sy = (value: number): number => top + (1 - (value - y0) / (y1 - y0)) * plotH;

    // Keep the right-edge labels from sitting on top of each other.
    const labels = lines
      .map((line) => ({ ...line, y: sy(line.value), labelY: sy(line.value) }))
      .sort((a, b) => a.y - b.y);
    for (let i = 1; i < labels.length; i++) {
      labels[i]!.labelY = Math.max(labels[i]!.labelY, labels[i - 1]!.labelY + 30);
    }

    return {
      showLines,
      labels,
      yTicks,
      y0,
      y1,
      xTicks: dateTicks(firstDay, lastDay, Math.max(2, Math.floor(plotW / 90))),
      plotW,
      plotH,
      sx,
      sy,
      trend,
      rolling,
      legend,
      top,
    };
  }, [analysis, references, trendKind, width]);

  const { sx, sy, y0, y1, plotW, plotH, top } = model;
  const path = (points: Point[]): string =>
    points.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join('');
  /** Outliers beyond the axis are pinned to its edge so they never squash the scale. */
  const clampedY = (point: SalePoint): number => sy(Math.min(y1, Math.max(y0, point.price)));

  // Arrow keys step through the sales in date order, so the chart reads without a mouse.
  const onKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    const count = analysis.points.length;
    if (count === 0) return;
    let next: number | null;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        next = hover === null ? 0 : Math.min(count - 1, hover + 1);
        break;
      case 'ArrowLeft':
      case 'ArrowDown':
        next = hover === null ? count - 1 : Math.max(0, hover - 1);
        break;
      case 'PageUp':
        next = Math.min(count - 1, (hover ?? -1) + 10);
        break;
      case 'PageDown':
        next = Math.max(0, (hover ?? count) - 10);
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = count - 1;
        break;
      case 'Escape':
        next = null;
        break;
      default:
        return;
    }
    event.preventDefault();
    setHover(next);
  };

  const onMove = (event: PointerEvent<SVGSVGElement>): void => {
    const box = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - box.left;
    const py = event.clientY - box.top;
    let best: number | null = null;
    let bestDistance = HOVER_REACH ** 2;
    analysis.points.forEach((point, index) => {
      const distance = (sx(point.day) - px) ** 2 + (clampedY(point) - py) ** 2;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    });
    setHover(best);
  };

  const hovered = hover === null ? undefined : analysis.points[hover];
  return (
    <div
      className="chart"
      ref={wrapRef}
      tabIndex={0}
      role="group"
      aria-label="Sold prices by date. Use the arrow keys to step through the sales, Home and End to jump to the first and last, and Escape to close the details."
      onKeyDown={onKey}
      onBlur={() => setHover(null)}
    >
      <svg
        ref={svgRef}
        xmlns="http://www.w3.org/2000/svg"
        width={width}
        height={HEIGHT}
        viewBox={`0 0 ${width} ${HEIGHT}`}
        role="img"
        aria-label="Chart of sold prices by date. The same sales are listed in the sales table."
        fontFamily={CHART.font}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        <rect width={width} height={HEIGHT} fill={CHART.surface} />
        <defs>
          <clipPath id="plot-area">
            <rect x={MARGIN.left} y={top} width={plotW} height={plotH} />
          </clipPath>
        </defs>

        {model.legend.map((item) => (
          <g key={item.label} transform={`translate(${item.x} ${item.y})`}>
            {item.mark === 'dot' && <circle cx={8} cy={0} r={4} fill={item.color} />}
            {item.mark === 'ring' && <circle cx={8} cy={0} r={3.5} fill="none" stroke={item.color} strokeWidth={1.5} />}
            {item.mark === 'line' && <line x1={0} x2={18} y1={0} y2={0} stroke={item.color} strokeWidth={2} strokeLinecap="round" />}
            {item.mark === 'dash' && <line x1={0} x2={18} y1={0} y2={0} stroke={item.color} strokeWidth={2} strokeDasharray="5 4" />}
            <text x={26} y={4} fontSize={12} fill={CHART.inkSecondary}>
              {item.label}
            </text>
          </g>
        ))}

        {model.yTicks.map((tick) => (
          <g key={tick}>
            <line x1={MARGIN.left} x2={MARGIN.left + plotW} y1={sy(tick)} y2={sy(tick)} stroke={CHART.grid} strokeWidth={1} />
            <text x={MARGIN.left - 8} y={sy(tick) + 4} fontSize={12} textAnchor="end" fill={CHART.muted} style={{ fontVariantNumeric: 'tabular-nums' }}>
              {formatMoney(tick, currency, tick % 1 === 0 ? 0 : 2)}
            </text>
          </g>
        ))}
        <line x1={MARGIN.left} x2={MARGIN.left + plotW} y1={top + plotH} y2={top + plotH} stroke={CHART.axis} strokeWidth={1} />
        {model.xTicks.map((day) => (
          <text key={day} x={sx(day)} y={HEIGHT - 10} fontSize={12} textAnchor="middle" fill={CHART.muted}>
            {formatDay(day)}
          </text>
        ))}

        {model.labels.map((line) => (
          <g key={line.label}>
            <line x1={MARGIN.left} x2={MARGIN.left + plotW} y1={line.y} y2={line.y} stroke={CHART.inkSecondary} strokeWidth={1} opacity={line.label === 'Median' ? 0.9 : 0.55} />
            <text x={MARGIN.left + plotW + 8} y={line.labelY - 2} fontSize={12} fill={CHART.inkSecondary}>
              {line.label}
            </text>
            <text x={MARGIN.left + plotW + 8} y={line.labelY + 12} fontSize={12} fontWeight={600} fill={CHART.ink}>
              {formatMoney(line.value, currency)}
            </text>
          </g>
        ))}

        <g clipPath="url(#plot-area)">
          {analysis.points.map((point, index) => {
            const x = sx(point.day);
            if (!point.isOutlier) {
              return <circle key={index} cx={x} cy={sy(point.price)} r={4} fill={CHART.sale} fillOpacity={0.85} stroke={CHART.surface} strokeWidth={1} />;
            }
            if (point.price > y1 || point.price < y0) {
              // Off the scale: a small hollow arrow at the edge it lies beyond.
              const up = point.price > y1;
              const tip = up ? top + 3 : top + plotH - 3;
              const base = up ? tip + 8 : tip - 8;
              return <path key={index} d={`M${x},${tip}L${x - 4.5},${base}L${x + 4.5},${base}Z`} fill="none" stroke={CHART.muted} strokeWidth={1.5} />;
            }
            return <circle key={index} cx={x} cy={sy(point.price)} r={3.5} fill="none" stroke={CHART.muted} strokeWidth={1.5} />;
          })}
          {model.rolling.length > 1 && (
            <path d={path(model.rolling)} fill="none" stroke={CHART.rolling} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          )}
          {model.trend.length > 1 && (
            <path d={path(model.trend)} fill="none" stroke={CHART.trend} strokeWidth={2} strokeDasharray="6 5" strokeLinejoin="round" />
          )}
        </g>

        {hovered && (
          <circle cx={sx(hovered.day)} cy={clampedY(hovered)} r={7} fill="none" stroke={CHART.ink} strokeWidth={1.5} pointerEvents="none" />
        )}
      </svg>

      {hovered && (
        <div
          className="tooltip"
          role="status"
          style={{
            left: Math.min(Math.max(8, sx(hovered.day) - 130), width - 268),
            top: clampedY(hovered) > HEIGHT / 2 ? clampedY(hovered) - 14 : clampedY(hovered) + 14,
            transform: clampedY(hovered) > HEIGHT / 2 ? 'translateY(-100%)' : undefined,
          }}
        >
          <div className="tooltip-price">{formatMoney(hovered.price, currency)}</div>
          <div className="tooltip-title">{hovered.record.title}</div>
          <div className="tooltip-meta">
            {[`Sold ${formatIsoDate(hovered.record.soldDate)}`, hovered.record.condition, FORMAT_TEXT[hovered.record.format]]
              .filter(Boolean)
              .join(' · ')}
          </div>
          {hovered.isOutlier && <div className="tooltip-meta">Outlier: far from the median price</div>}
        </div>
      )}
    </div>
  );
}
