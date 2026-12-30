import React from 'react';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

const COLORS = ['#2563EB', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899'];

const BAR_PALETTE = [
  '#2563EB', // Blue
  '#0EA5E9', // Sky
  '#06B6D4', // Cyan
  '#10B981', // Emerald
  '#8B5CF6', // Violet
  '#F59E0B', // Amber
  '#EC4899', // Pink
  '#6366F1', // Indigo
  '#14B8A6', // Teal
  '#F97316', // Orange
];

const getBarColor = (index: number): string => {
  if (index < BAR_PALETTE.length) {
    return BAR_PALETTE[index];
  }
  const hue = Math.round((index * 137.508) % 360);
  return `hsl(${hue}, 70%, 50%)`;
};

const wrapLabel = (text: string, maxCharsPerLine = 13, maxLines = 2): string[] => {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word.length > maxCharsPerLine ? `${word.slice(0, maxCharsPerLine - 1)}…` : word;
    } else if (`${current} ${word}`.length <= maxCharsPerLine) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      if (lines.length === maxLines) {
        const last = lines[maxLines - 1];
        lines[maxLines - 1] = last.endsWith('…') ? last : `${last.slice(0, maxCharsPerLine - 1)}…`;
        return lines;
      }
      current = word.length > maxCharsPerLine ? `${word.slice(0, maxCharsPerLine - 1)}…` : word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
};

const WrappedHorizontalTick = ({ x, y, payload }: any) => {
  const fullText = String(payload?.value ?? '');
  const lines = wrapLabel(fullText);
  return (
    <g transform={`translate(${x},${y})`} style={{ cursor: 'default' }}>
      <title>{fullText}</title>
      <text x={0} y={18} textAnchor="middle" fill="var(--text-secondary)" fontSize={11}>
        {lines.map((line, i) => (
          <tspan key={i} x={0} dy={i === 0 ? 0 : 13}>
            {line}
          </tspan>
        ))}
      </text>
    </g>
  );
};

const CategoryYAxisTick = ({ x, y, payload }: any) => {
  const fullText = String(payload?.value ?? '');
  const isTruncated = fullText.length > 26;
  const displayText = isTruncated ? `${fullText.slice(0, 25)}…` : fullText;
  return (
    <g transform={`translate(${x},${y})`} style={{ cursor: 'default' }}>
      <title>{fullText}</title>
      <text x={0} y={0} dy={4} textAnchor="end" fill="var(--text-secondary)" fontSize={11}>
        {displayText}
      </text>
    </g>
  );
};

export const DynamicChart = ({ config, index }: { config: any, index: number }) => {
  if (!config) return null;

  let finalLabels = config.labels || [];
  let finalDatasets = config.datasets || [];

  if (finalLabels.length === 0 && config.data && config.xKey && config.yKey) {
    finalLabels = config.data.map((d: any) => String(d[config.xKey]));
    finalDatasets = [{
      label: config.yKey,
      data: config.data.map((d: any) => {
        const val = d[config.yKey];
        return typeof val === 'number' ? val : parseFloat(val) || 0;
      })
    }];
  }

  if (finalLabels.length === 0 || finalDatasets.length === 0) return null;

  const data = finalLabels.map((label: string, i: number) => {
    const dataObj: any = { name: label };
    finalDatasets.forEach((ds: any, dsIdx: number) => {
      dataObj[`value${dsIdx}`] = ds.data[i];
    });
    return dataObj;
  });

  const activeDatasets = finalDatasets;

  // Use horizontal bars when there are many bars or long category names so every label is 100% horizontal & readable
  const maxLabelLen = data.reduce((max: number, d: any) => Math.max(max, String(d.name ?? '').length), 0);
  const isBar = config.chart_type !== 'line' && config.chart_type !== 'pie';
  const useHorizontalBars = isBar && (data.length > 6 || maxLabelLen > 24);

  const yAxisCategoryWidth = Math.min(185, Math.max(95, Math.round(maxLabelLen * 6.5) + 12));
  const horizontalChartHeight = Math.max(256, data.length * 30 + 44);

  const useIntervalZero = data.length <= 15;
  const hasMultiLineHorizontal = maxLabelLen > 12;

  const xAxisProps: any = {
    dataKey: 'name',
    interval: useIntervalZero ? 0 : ('preserveStartEnd' as const),
    height: hasMultiLineHorizontal ? 48 : 36,
    padding: config.chart_type === 'line' ? { left: 16, right: 16 } : undefined,
    tick: <WrappedHorizontalTick />,
  };
  const chartMargin = { top: 8, right: 20, left: 8, bottom: 6 };

  return (
    <div className="border border-[var(--border)] shadow-sm bg-[var(--surface)] rounded-xl overflow-hidden flex flex-col">
      <div className="p-4 pb-2 border-b border-[var(--border)]">
        <h3 className="font-bold text-sm text-[var(--text-primary)]">{config.title || 'Chart'}</h3>
        {config.description && <p className="text-xs text-[var(--text-secondary)] mt-1">{config.description}</p>}
      </div>
      <div
        className={`p-4 w-full ${useHorizontalBars ? '' : 'h-64'}`}
        style={useHorizontalBars ? { height: `${horizontalChartHeight}px` } : undefined}
      >
        <ResponsiveContainer width="100%" height="100%">
          {config.chart_type === 'line' ? (
            <LineChart data={data} margin={chartMargin}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94A3B8" strokeOpacity={0.4} />
              <XAxis {...xAxisProps} />
              <YAxis fontSize={10} tick={{ fill: 'var(--text-secondary)' }} />
              <Tooltip contentStyle={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', borderRadius: '8px' }} />
              {activeDatasets.map((ds: any, dsIdx: number) => (
                <Line key={dsIdx} type="monotone" dataKey={`value${dsIdx}`} stroke={COLORS[dsIdx % COLORS.length]} name={ds.label || `Dataset ${dsIdx + 1}`} />
              ))}
            </LineChart>
          ) : config.chart_type === 'pie' ? (
            <PieChart>
              <Pie
                data={data}
                dataKey="value0"
                nameKey="name"
                cx="38%"
                cy="50%"
                innerRadius={38}
                outerRadius={72}
                paddingAngle={2}
                labelLine={false}
                label={({ cx, cy, midAngle, innerRadius, outerRadius, percent }: any) => {
                  if (!percent || percent < 0.07) return null;
                  const RADIAN = Math.PI / 180;
                  const radius = innerRadius + (outerRadius - innerRadius) * 0.55;
                  const x = cx + radius * Math.cos(-midAngle * RADIAN);
                  const y = cy + radius * Math.sin(-midAngle * RADIAN);
                  return (
                    <text x={x} y={y} fill="#ffffff" textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight={600}>
                      {`${(percent * 100).toFixed(0)}%`}
                    </text>
                  );
                }}
              >
                {data.map((_: any, i: number) => (
                  <Cell key={`cell-${i}`} fill={getBarColor(i)} />
                ))}
              </Pie>
              <Tooltip contentStyle={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', borderRadius: '8px' }} />
              <Legend
                layout="vertical"
                align="right"
                verticalAlign="middle"
                iconType="circle"
                iconSize={8}
                wrapperStyle={{ fontSize: '11px', lineHeight: '20px', maxWidth: '48%', overflow: 'hidden' }}
                formatter={(value: string, entry: any) => {
                  const total = data.reduce((sum: number, d: any) => sum + (Number(d.value0) || 0), 0);
                  const val = Number(entry?.payload?.value0 ?? 0);
                  const pct = total > 0 ? ((val / total) * 100).toFixed(1) : '0.0';
                  const shortName = value.length > 16 ? `${value.slice(0, 15)}…` : value;
                  return (
                    <span title={`${value}: ${pct}%`} style={{ color: 'var(--text-secondary)' }}>
                      {shortName} ({pct}%)
                    </span>
                  );
                }}
              />
            </PieChart>
          ) : useHorizontalBars ? (
            <BarChart data={data} layout="vertical" margin={{ top: 4, right: 20, left: 8, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#94A3B8" strokeOpacity={0.4} />
              <XAxis type="number" fontSize={10} tick={{ fill: 'var(--text-secondary)' }} />
              <YAxis
                type="category"
                dataKey="name"
                width={yAxisCategoryWidth}
                interval={0}
                tick={<CategoryYAxisTick />}
              />
              <Tooltip contentStyle={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', borderRadius: '8px' }} />
              {activeDatasets.map((ds: any, dsIdx: number) => (
                <Bar key={dsIdx} dataKey={`value${dsIdx}`} fill={COLORS[dsIdx % COLORS.length]} name={ds.label || `Dataset ${dsIdx + 1}`} radius={[0, 4, 4, 0]}>
                  {activeDatasets.length === 1 &&
                    data.map((_: any, cellIdx: number) => (
                      <Cell key={`cell-${cellIdx}`} fill={getBarColor(cellIdx)} />
                    ))}
                </Bar>
              ))}
            </BarChart>
          ) : (
            <BarChart data={data} margin={chartMargin}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94A3B8" strokeOpacity={0.4} />
              <XAxis {...xAxisProps} />
              <YAxis fontSize={10} tick={{ fill: 'var(--text-secondary)' }} />
              <Tooltip contentStyle={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', borderRadius: '8px' }} />
              {activeDatasets.map((ds: any, dsIdx: number) => (
                <Bar key={dsIdx} dataKey={`value${dsIdx}`} fill={COLORS[dsIdx % COLORS.length]} name={ds.label || `Dataset ${dsIdx + 1}`} radius={[4, 4, 0, 0]}>
                  {activeDatasets.length === 1 &&
                    data.map((_: any, cellIdx: number) => (
                      <Cell key={`cell-${cellIdx}`} fill={getBarColor(cellIdx)} />
                    ))}
                </Bar>
              ))}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
};
