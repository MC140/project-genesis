import React from 'react';
import type { SensitivityResult } from '../sim/experiments';

export interface SeriesDef {
  label: string;
  color: string;
  values: number[];
}

interface LineChartProps {
  title: string;
  years: number[];
  series: SeriesDef[];
  height?: number;
  formatValue?: (v: number) => string;
}

export const MultiLineChart: React.FC<LineChartProps> = ({
  title,
  years,
  series,
  height = 128,
  formatValue = (v) => v.toFixed(0),
}) => {
  const width = 320;
  const padL = 42;
  const padR = 10;
  const padT = 10;
  const padB = 20;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const allVals = series.flatMap((s) => s.values).filter((v) => Number.isFinite(v));
  const minVal = allVals.length > 0 ? Math.min(0, ...allVals) : 0;
  const maxVal = allVals.length > 0 ? Math.max(1e-6, ...allVals) * 1.08 : 1;
  const span = Math.max(1e-6, maxVal - minVal);
  const n = Math.max(2, years.length);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-primary)' }}>{title}</span>
        <div style={{ display: 'flex', gap: 8 }}>
          {series.map((s) => (
            <span key={s.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'var(--text-secondary)' }}>
              <span style={{ width: 8, height: 2, background: s.color, display: 'inline-block' }} />
              {s.label}
            </span>
          ))}
        </div>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', background: 'var(--bg-input)', borderRadius: 4, border: '1px solid var(--border-subtle)' }}>
        {[0, 0.5, 1].map((t) => {
          const y = padT + plotH * (1 - t);
          const v = minVal + span * t;
          return (
            <g key={t}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="var(--border-subtle)" strokeWidth={0.7} strokeDasharray="2 2" />
              <text x={padL - 4} y={y + 3} textAnchor="end" fontSize={8.5} fill="var(--text-muted)" fontFamily="IBM Plex Mono, monospace">
                {formatValue(v)}
              </text>
            </g>
          );
        })}

        {years.length > 0 && (
          <>
            <text x={padL} y={height - 5} fontSize={8.5} fill="var(--text-muted)" fontFamily="IBM Plex Mono, monospace">
              {years[0]}
            </text>
            <text x={width - padR} y={height - 5} textAnchor="end" fontSize={8.5} fill="var(--text-muted)" fontFamily="IBM Plex Mono, monospace">
              {years[years.length - 1]}
            </text>
          </>
        )}

        {series.map((s) => {
          if (s.values.length < 2) return null;
          const pts = s.values
            .map((v, i) => {
              const x = padL + (i / (n - 1)) * plotW;
              const y = padT + plotH * (1 - (v - minVal) / span);
              return `${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(' ');
          return <polyline key={s.label} fill="none" stroke={s.color} strokeWidth={1.6} points={pts} />;
        })}
      </svg>
    </div>
  );
};

interface DemographicPyramidProps {
  cohorts: number[];
}

export const DemographicPyramid: React.FC<DemographicPyramidProps> = ({ cohorts }) => {
  const maxC = Math.max(1, ...cohorts);
  const labels = [
    '0-4', '5-9', '10-14', '15-19', '20-24', '25-29', '30-34', '35-39', '40-44',
    '45-49', '50-54', '55-59', '60-64', '65-69', '70-74', '75-79', '80-84', '85+',
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-muted)' }}>
        <span>Female (50%)</span>
        <span>Age Cohort</span>
        <span>Male (50%)</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column-reverse', gap: 2, background: 'var(--bg-input)', padding: 6, borderRadius: 4, border: '1px solid var(--border-subtle)' }}>
        {cohorts.map((val, idx) => {
          const pct = (val / maxC) * 100;
          const isWorking = idx >= 3 && idx <= 12;
          return (
            <div key={labels[idx]} style={{ display: 'grid', gridTemplateColumns: '1fr 38px 1fr', alignItems: 'center', gap: 4, height: 9 }}>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <div style={{ width: `${pct}%`, height: 7, background: isWorking ? 'var(--accent-secondary)' : 'var(--accent-primary)', borderRadius: '2px 0 0 2px', opacity: 0.88 }} />
              </div>
              <span className="mono" style={{ fontSize: 8.5, textAlign: 'center', color: 'var(--text-muted)' }}>
                {labels[idx]}
              </span>
              <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
                <div style={{ width: `${pct}%`, height: 7, background: isWorking ? '#4ea8de' : '#d68940', borderRadius: '0 2px 2px 0', opacity: 0.88 }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface TornadoChartProps {
  results: SensitivityResult[];
}

export const TornadoSensitivityChart: React.FC<TornadoChartProps> = ({ results }) => {
  const maxPop = Math.max(100000, ...results.flatMap((r) => [r.lowPopulation, r.highPopulation]));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {results.map((r) => {
        const lowPct = (r.lowPopulation / maxPop) * 100;
        const highPct = (r.highPopulation / maxPop) * 100;
        const left = Math.min(lowPct, highPct);
        const spanW = Math.max(2, Math.abs(highPct - lowPct));
        return (
          <div key={r.parameter} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
              <span style={{ fontWeight: 500 }}>{r.label}</span>
              <span className="mono muted" style={{ fontSize: 10 }}>
                Δ {(r.populationSwing / 1e6).toFixed(2)}M · Risk Δ{r.riskSwing.toFixed(0)}%
              </span>
            </div>
            <div style={{ position: 'relative', height: 12, background: 'var(--bg-input)', borderRadius: 3, border: '1px solid var(--border-subtle)' }}>
              <div
                style={{
                  position: 'absolute',
                  left: `${left}%`,
                  width: `${spanW}%`,
                  height: '100%',
                  background: 'var(--accent-primary)',
                  opacity: 0.85,
                  borderRadius: 2,
                }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9.5, color: 'var(--text-muted)' }} className="mono">
              <span>Low ({r.lowValue}×): {(r.lowPopulation / 1e6).toFixed(2)}M</span>
              <span>High ({r.highValue}×): {(r.highPopulation / 1e6).toFixed(2)}M</span>
            </div>
          </div>
        );
      })}
    </div>
  );
};
