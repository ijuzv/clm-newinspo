import { useEffect, useMemo, useState } from 'react';
import ReactECharts from 'echarts-for-react';
import { Card } from '@heroui/react';
import { useProfileStore } from '../../../lib/profile/store.js';
import { readClmChartChrome } from '../lib/sentiment-tones.js';

type TrendChartsProps = {
  charts: {
    vendorSentimentBar: Record<string, unknown>;
    departmentSentimentBar: Record<string, unknown>;
    categoryDonut: Record<string, unknown>;
  };
  labels: {
    byVendor: string;
    byDepartment: string;
    category: string;
  };
};

function useChartChrome() {
  const theme = useProfileStore((s) => s.theme);
  const [chrome, setChrome] = useState(readClmChartChrome);

  useEffect(() => {
    const sync = () => setChrome(readClmChartChrome());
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

function withChartChrome(
  chart: Record<string, unknown>,
  chrome: ReturnType<typeof readClmChartChrome>,
  legendExtra: Record<string, unknown> & { legendFontSize?: number },
) {
  const { legendFontSize = 10, ...legendLayout } = legendExtra;
  const axisLabel = { color: chrome.muted, fontSize: 9 };
  const axisLine = { lineStyle: { color: chrome.border } };
  const splitLine = { lineStyle: { color: chrome.border, opacity: 0.55 } };

  return {
    ...chart,
    textStyle: {
      color: chrome.ink,
      fontFamily:
        "'Switzer', 'IBM Plex Sans Arabic', ui-sans-serif, system-ui, sans-serif",
    },
    legend: {
      ...(typeof chart.legend === 'object'
        ? (chart.legend as Record<string, unknown>)
        : {}),
      ...legendLayout,
      textStyle: { fontSize: legendFontSize, color: chrome.ink },
    },
    tooltip: {
      ...(typeof chart.tooltip === 'object'
        ? (chart.tooltip as Record<string, unknown>)
        : {}),
      backgroundColor: chrome.surface,
      borderColor: chrome.border,
      textStyle: { color: chrome.ink, fontSize: 12 },
    },
    xAxis: chart.xAxis
      ? {
          ...(chart.xAxis as Record<string, unknown>),
          axisLabel: {
            ...((chart.xAxis as { axisLabel?: object }).axisLabel ?? {}),
            ...axisLabel,
          },
          axisLine,
          axisTick: { lineStyle: { color: chrome.border } },
        }
      : chart.xAxis,
    yAxis: chart.yAxis
      ? {
          ...(chart.yAxis as Record<string, unknown>),
          axisLabel,
          axisLine,
          splitLine,
        }
      : chart.yAxis,
  };
}

function stackedSentimentBarOption(
  chart: Record<string, unknown>,
  chrome: ReturnType<typeof readClmChartChrome>,
) {
  return {
    ...withChartChrome(chart, chrome, {
      top: 0,
      left: 'center',
      itemWidth: 10,
      itemHeight: 8,
      itemGap: 8,
      legendFontSize: 10,
    }),
    grid: {
      left: 36,
      right: 12,
      top: 40,
      bottom: 56,
    },
  };
}

export function TrendCharts({ charts, labels }: TrendChartsProps) {
  const chrome = useChartChrome();

  const vendorBar = useMemo(
    () => stackedSentimentBarOption(charts.vendorSentimentBar, chrome),
    [charts.vendorSentimentBar, chrome],
  );
  const departmentBar = useMemo(
    () => stackedSentimentBarOption(charts.departmentSentimentBar, chrome),
    [charts.departmentSentimentBar, chrome],
  );

  const categoryDonut = useMemo(() => {
    const donutSeries = Array.isArray(charts.categoryDonut.series)
      ? charts.categoryDonut.series.map((series) => ({
          ...(series as Record<string, unknown>),
          center: ['50%', '42%'],
          radius: ['45%', '67%'],
          label: { show: false },
          labelLine: { show: false },
        }))
      : [];

    return {
      ...withChartChrome(charts.categoryDonut, chrome, {
        bottom: 0,
        left: 'center',
        itemWidth: 10,
        itemHeight: 8,
        itemGap: 6,
        legendFontSize: 9,
      }),
      series: donutSeries,
    };
  }, [charts.categoryDonut, chrome]);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Card className="border border-brand-border bg-clm-surface p-4 shadow-sm">
        <p className="mb-2 text-sm font-medium text-brand-ink/60">
          {labels.byVendor}
        </p>
        <ReactECharts
          option={vendorBar}
          style={{ height: 240 }}
          opts={{ renderer: 'canvas' }}
          notMerge
        />
      </Card>
      <Card className="border border-brand-border bg-clm-surface p-4 shadow-sm">
        <p className="mb-2 text-sm font-medium text-brand-ink/60">
          {labels.byDepartment}
        </p>
        <ReactECharts
          option={departmentBar}
          style={{ height: 240 }}
          opts={{ renderer: 'canvas' }}
          notMerge
        />
      </Card>
      <Card className="border border-brand-border bg-clm-surface p-4 shadow-sm">
        <p className="mb-2 text-sm font-medium text-brand-ink/60">
          {labels.category}
        </p>
        <ReactECharts
          option={categoryDonut}
          style={{ height: 240 }}
          opts={{ renderer: 'canvas' }}
          notMerge
        />
      </Card>
    </div>
  );
}
