import React from 'react';
import { formatMoney as money, formatNumber } from '../utils/formatters.js';

export const tooltipContentStyle = {
  backgroundColor: 'var(--panel)',
  border: '1px solid var(--border)',
  borderRadius: '8px',
  boxShadow: 'var(--shadow-soft)',
  color: 'var(--text)',
  fontSize: '13px',
};

export const tooltipItemStyle = {
  color: 'var(--text)',
  fontWeight: 700,
};

const defaultColors = ['var(--primary)', 'var(--success)', 'var(--warning)', 'var(--danger)', '#6f5cc3', '#0ea5e9'];

export function compactValue(value) {
  const number = Number(value || 0);
  if (number >= 10000000) return `${(number / 10000000).toFixed(1)}Cr`;
  if (number >= 100000) return `${(number / 100000).toFixed(1)}L`;
  if (number >= 1000) return `${(number / 1000).toFixed(1)}k`;
  return String(Math.round(number));
}

export function ChartFallback({ children = 'Loading chart...' }) {
  return <div className="chart-fallback">{children}</div>;
}

const LazyBarChart = React.lazy(async () => {
  const {
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    Legend,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
  } = await import('recharts');

  return {
    default: function InnerBarChart({
      data,
      series,
      labelKey = 'label',
      layout = 'horizontal',
      isCurrency = true,
      colorByPoint = false,
    }) {
      const formatVal = (val) => (isCurrency ? money(val) : formatNumber(val));
      const isVertical = layout === 'vertical';

      return (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            layout={layout}
            margin={isVertical ? { top: 6, right: 16, left: 6, bottom: 4 } : { top: 8, right: 12, left: -4, bottom: 4 }}
          >
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" horizontal={!isVertical} vertical={isVertical} />
            {isVertical ? (
              <>
                <XAxis type="number" tickFormatter={compactValue} tickLine={false} axisLine={false} tick={{ fill: 'var(--muted)', fontSize: 12 }} />
                <YAxis type="category" dataKey={labelKey} width={118} tickLine={false} axisLine={false} tick={{ fill: 'var(--text)', fontSize: 12 }} />
              </>
            ) : (
              <>
                <XAxis dataKey={labelKey} tickLine={false} axisLine={false} tick={{ fill: 'var(--muted)', fontSize: 12 }} />
                <YAxis tickFormatter={compactValue} tickLine={false} axisLine={false} width={48} tick={{ fill: 'var(--muted)', fontSize: 12 }} />
              </>
            )}
            <Tooltip contentStyle={tooltipContentStyle} itemStyle={tooltipItemStyle} formatter={(value) => formatVal(value)} />
            {series.length > 1 ? <Legend wrapperStyle={{ fontSize: '12px', fontWeight: 700 }} /> : null}
            {series.map((s, seriesIndex) => (
              <Bar
                key={s.dataKey}
                dataKey={s.dataKey}
                name={s.name}
                fill={s.color || defaultColors[seriesIndex % defaultColors.length]}
                radius={isVertical ? [0, 6, 6, 0] : [6, 6, 0, 0]}
                barSize={series.length > 1 ? 14 : 22}
              >
                {colorByPoint && series.length === 1
                  ? data.map((entry, idx) => (
                      <Cell key={entry[labelKey] || idx} fill={entry.color || defaultColors[idx % defaultColors.length]} />
                    ))
                  : null}
              </Bar>
            ))}
          </BarChart>
        </ResponsiveContainer>
      );
    },
  };
});

export function InsightBarChart({
  data = [],
  series = [{ dataKey: 'value', name: 'Amount' }],
  labelKey = 'label',
  layout = 'horizontal',
  isCurrency = true,
  colorByPoint = false,
  heightClass = 'chart-box-medium',
  emptyText = 'No chart data available.',
}) {
  if (!data || data.length === 0) {
    return <ChartFallback>{emptyText}</ChartFallback>;
  }

  return (
    <div className={`chart-box ${heightClass}`}>
      <React.Suspense fallback={<ChartFallback />}>
        <LazyBarChart
          data={data}
          series={series}
          labelKey={labelKey}
          layout={layout}
          isCurrency={isCurrency}
          colorByPoint={colorByPoint}
        />
      </React.Suspense>
    </div>
  );
}
