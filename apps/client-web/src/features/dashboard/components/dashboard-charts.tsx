import { useEffect, useMemo, useRef, useState } from 'react';
import ReactECharts from 'echarts-for-react';
import { useProfileStore } from '../../../lib/profile/store.js';

/**
 * Square tetradic (quad) palette from brand indigo (#4f46e5, ~243°).
 * Corners at 243° / 333° / 63° / 153° — distinct but not a rainbow.
 * Soft tints follow for charts with >4 series.
 */
const PALETTE_REST = [
  '#c0267a', // rose
  '#b89b12', // gold
  '#0f766e', // teal
  '#818cf8', // indigo soft
  '#f472b6', // rose soft
  '#d4b92a', // gold soft
  '#2dd4bf', // teal soft
];

function chartPalette() {
  if (typeof document === 'undefined') return ['#4f46e5', ...PALETTE_REST];
  const brand =
    getComputedStyle(document.documentElement)
      .getPropertyValue('--clm-brand')
      .trim() || '#4f46e5';
  return [brand, ...PALETTE_REST];
}

function hexRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [
    Number.parseInt(h.slice(0, 2), 16),
    Number.parseInt(h.slice(2, 4), 16),
    Number.parseInt(h.slice(4, 6), 16),
  ];
}

function rgba(hex: string, a: number) {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

function compactAxis(v: number) {
  return new Intl.NumberFormat(undefined, {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(v);
}

const LOAD_ANIM = {
  animation: true,
  animationDuration: 1200,
  animationEasing: 'cubicOut' as const,
  textStyle: {
    fontFamily:
      "'Switzer', 'IBM Plex Sans Arabic', ui-sans-serif, system-ui, sans-serif",
  },
};

function readChrome() {
  if (typeof document === 'undefined') {
    return { ink: '#0f172a', muted: 'rgb(15 23 42 / 0.55)', border: '#e2e8f0', surface: '#fff' };
  }
  const s = getComputedStyle(document.documentElement);
  return {
    ink: s.getPropertyValue('--clm-ink').trim() || '#0f172a',
    muted: s.getPropertyValue('--clm-ink-muted').trim() || 'rgb(15 23 42 / 0.55)',
    border: s.getPropertyValue('--clm-border').trim() || '#e2e8f0',
    surface: s.getPropertyValue('--clm-surface').trim() || '#ffffff',
  };
}

function useChartChrome() {
  const theme = useProfileStore((s) => s.theme);
  const [chrome, setChrome] = useState(readChrome);
  useEffect(() => {
    const sync = () => setChrome(readChrome());
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'class', 'style'],
    });
    return () => obs.disconnect();
  }, [theme]);
  return chrome;
}

/** Chart card width under this → mobile layout (legend / grid / labels). */
function useNarrowChart(breakpoint = 420) {
  const ref = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      setNarrow(entry.contentRect.width < breakpoint);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [breakpoint]);
  return { ref, narrow };
}

function ChartFrame({
  option,
  height = 260,
}: {
  option: Record<string, unknown>;
  height?: number;
}) {
  return (
    <div className="relative overflow-visible" style={{ height }}>
      <ReactECharts
        option={option}
        notMerge
        lazyUpdate
        opts={{ renderer: 'canvas' }}
        style={{ height, width: '100%' }}
      />
    </div>
  );
}

export function DashboardDonut({
  rows,
  empty,
}: {
  rows: { name: string; value: number }[];
  empty: string;
}) {
  const chrome = useChartChrome();
  const data = rows.filter((r) => r.value > 0);
  const { ref, narrow } = useNarrowChart();

  const option = useMemo(
    () => ({
      ...LOAD_ANIM,
      tooltip: { trigger: 'item', confine: true },
      legend: narrow
        ? {
            orient: 'horizontal',
            bottom: 0,
            left: 'center',
            type: 'scroll',
            textStyle: { color: chrome.ink, fontSize: 11 },
          }
        : {
            orient: 'vertical',
            right: 8,
            top: 'middle',
            type: 'scroll',
            textStyle: {
              color: chrome.ink,
              fontSize: 11,
              width: 110,
              overflow: 'truncate',
            },
          },
      series: [
        {
          type: 'pie',
          radius: narrow
            ? (['34%', '52%'] as [string, string])
            : (['42%', '68%'] as [string, string]),
          center: narrow
            ? (['50%', '40%'] as [string, string])
            : (['36%', '50%'] as [string, string]),
          animationType: 'expansion',
          animationDuration: 1200,
          animationEasing: 'cubicOut',
          itemStyle: {
            borderColor: chrome.surface,
            borderWidth: 2,
          },
          label: { show: false },
          data: data.map((row, i) => ({
            name: row.name,
            value: row.value,
            itemStyle: { color: chartPalette()[i % chartPalette().length] },
          })),
        },
      ],
    }),
    [chrome, data, narrow],
  );
  if (data.length === 0) {
    return <p className="text-brand-muted py-10 text-center text-sm">{empty}</p>;
  }
  return (
    <div ref={ref}>
      <ChartFrame option={option} height={narrow ? 320 : 280} />
    </div>
  );
}

export function DashboardHBar({
  rows,
  empty,
  valueLabel,
}: {
  rows: { name: string; value: number }[];
  empty: string;
  valueLabel?: (v: number) => string;
}) {
  const chrome = useChartChrome();
  const data = [...rows].reverse();
  const { ref, narrow } = useNarrowChart();
  const option = useMemo(
    () => ({
      ...LOAD_ANIM,
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        valueFormatter: valueLabel,
        confine: true,
      },
      grid: { left: 8, right: narrow ? 12 : 24, top: 8, bottom: 8, containLabel: true },
      xAxis: {
        type: 'value',
        axisLabel: {
          color: chrome.muted,
          fontSize: narrow ? 9 : 10,
          formatter: narrow ? compactAxis : undefined,
        },
        splitLine: { lineStyle: { color: chrome.border, opacity: 0.6 } },
      },
      yAxis: {
        type: 'category',
        data: data.map((r) => r.name),
        axisLabel: {
          color: chrome.ink,
          fontSize: narrow ? 10 : 11,
          width: narrow ? 88 : 110,
          overflow: 'truncate',
        },
        axisLine: { lineStyle: { color: chrome.border } },
      },
      series: [
        {
          type: 'bar',
          data: data.map((r, i) => ({
            value: r.value,
            itemStyle: {
              color: chartPalette()[i % chartPalette().length],
              borderRadius: [0, 5, 5, 0],
            },
          })),
          barMaxWidth: 22,
          animationDelay: (idx: number) => idx * 70,
        },
      ],
    }),
    [chrome, data, narrow, valueLabel],
  );
  if (rows.length === 0) {
    return <p className="text-brand-muted py-10 text-center text-sm">{empty}</p>;
  }
  return (
    <div ref={ref}>
      <ChartFrame option={option} height={Math.max(220, rows.length * 36)} />
    </div>
  );
}

export function DashboardLine({
  categories,
  series,
  empty,
}: {
  categories: string[];
  series: { name: string; data: number[] }[];
  empty: string;
}) {
  const chrome = useChartChrome();
  const hasData = series.some((s) => s.data.some((v) => v > 0));
  const { ref, narrow } = useNarrowChart();
  const option = useMemo(
    () => ({
      ...LOAD_ANIM,
      tooltip: { trigger: 'axis', confine: true },
      legend: narrow
        ? {
            type: 'scroll',
            top: 0,
            left: 'center',
            width: '90%',
            textStyle: { color: chrome.ink, fontSize: 10 },
            itemWidth: 10,
            itemHeight: 10,
            itemGap: 8,
          }
        : { top: 0, textStyle: { color: chrome.ink, fontSize: 11 } },
      grid: {
        left: 8,
        right: 12,
        top: narrow ? 52 : 36,
        bottom: 8,
        containLabel: true,
      },
      xAxis: {
        type: 'category',
        data: categories,
        axisLabel: {
          color: chrome.muted,
          fontSize: narrow ? 9 : 10,
          rotate: narrow && categories.length > 4 ? 28 : 0,
          width: narrow ? 64 : undefined,
          overflow: narrow ? 'truncate' : undefined,
        },
        axisLine: { lineStyle: { color: chrome.border } },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: chrome.border, opacity: 0.6 } },
        axisLabel: {
          color: chrome.muted,
          fontSize: narrow ? 9 : 10,
          formatter: narrow ? compactAxis : undefined,
        },
      },
      series: series.map((s, i) => {
        const hex = chartPalette()[i % chartPalette().length];
        return {
          name: s.name,
          type: 'line',
          smooth: true,
          data: s.data,
          itemStyle: { color: hex },
          lineStyle: { width: 2, color: hex },
          areaStyle: { color: rgba(hex, 0.18) },
        };
      }),
    }),
    [categories, chrome, narrow, series],
  );
  if (!hasData) {
    return <p className="text-brand-muted py-10 text-center text-sm">{empty}</p>;
  }
  return (
    <div ref={ref}>
      <ChartFrame option={option} height={narrow ? 280 : 260} />
    </div>
  );
}

export function DashboardGroupedBar({
  categories,
  series,
  empty,
}: {
  categories: string[];
  series: { name: string; data: number[] }[];
  empty: string;
}) {
  const chrome = useChartChrome();
  const hasData = series.some((s) => s.data.some((v) => v > 0));
  const { ref, narrow } = useNarrowChart();
  const option = useMemo(
    () => ({
      ...LOAD_ANIM,
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, confine: true },
      legend: narrow
        ? {
            type: 'scroll',
            top: 0,
            left: 'center',
            width: '90%',
            textStyle: { color: chrome.ink, fontSize: 10 },
            itemWidth: 10,
            itemHeight: 10,
            itemGap: 8,
          }
        : { top: 0, textStyle: { color: chrome.ink, fontSize: 11 } },
      grid: narrow
        ? { left: 4, right: 8, top: 56, bottom: 48, containLabel: true }
        : { left: 8, right: 12, top: 36, bottom: 28, containLabel: true },
      xAxis: {
        type: 'category',
        data: categories,
        axisLabel: {
          color: chrome.muted,
          fontSize: narrow ? 9 : 10,
          rotate: narrow || categories.length > 4 ? 35 : 0,
          width: narrow ? 64 : 90,
          overflow: 'truncate',
          interval: 0,
        },
        axisLine: { lineStyle: { color: chrome.border } },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: chrome.border, opacity: 0.6 } },
        axisLabel: {
          color: chrome.muted,
          fontSize: narrow ? 9 : 10,
          formatter: narrow ? compactAxis : undefined,
        },
      },
      series: series.map((s, i) => {
        const hex = chartPalette()[i % chartPalette().length];
        return {
          name: s.name,
          type: 'bar',
          data: s.data,
          itemStyle: {
            color: hex,
            borderRadius: [5, 5, 0, 0],
          },
          barMaxWidth: 20,
          animationDelay: (idx: number) => idx * 60,
        };
      }),
    }),
    [categories, chrome, narrow, series],
  );
  if (!hasData) {
    return <p className="text-brand-muted py-10 text-center text-sm">{empty}</p>;
  }
  return (
    <div ref={ref}>
      <ChartFrame option={option} height={narrow ? 320 : 280} />
    </div>
  );
}
