"use client";

import React, { useEffect, useRef } from 'react';
import { createChart, LineSeries } from 'lightweight-charts';

/**
 * Renders a normalized comparison chart with two line series.
 * stockA and stockB are arrays of { time, value } normalized to base 100.
 */
export default function CompareChart({ stockA, stockB, labelA, labelB }) {
  const containerRef = useRef(null);
  const chartRef    = useRef(null);
  const seriesARef  = useRef(null);
  const seriesBRef  = useRef(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const chart = createChart(containerRef.current, {
      layout: {
        background: { color: '#09090b' },
        textColor: '#a1a1aa',
      },
      grid: {
        vertLines: { color: '#18181b' },
        horzLines: { color: '#18181b' },
      },
      crosshair: {
        mode: 1,
        vertLine: { color: '#52525b', width: 1, style: 3 },
        horzLine: { color: '#52525b', width: 1, style: 3 },
      },
      timeScale: {
        borderColor: '#27272a',
        timeVisible: false,
      },
      rightPriceScale: {
        borderColor: '#27272a',
      },
      width: containerRef.current.clientWidth,
      height: 320,
    });

    chartRef.current = chart;

    seriesARef.current = chart.addSeries(LineSeries, {
      color: '#10b981',   // emerald - Stock A
      lineWidth: 2,
      priceFormat: { type: 'price', precision: 2, minMove: 0.01 },
    });

    seriesBRef.current = chart.addSeries(LineSeries, {
      color: '#818cf8',   // indigo - Stock B
      lineWidth: 2,
      priceFormat: { type: 'price', precision: 2, minMove: 0.01 },
    });

    const handleResize = () => {
      if (containerRef.current && chartRef.current) {
        chartRef.current.resize(containerRef.current.clientWidth, 320);
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      chart.remove();
    };
  }, []);

  useEffect(() => {
    if (!chartRef.current || !seriesARef.current || !seriesBRef.current) return;
    seriesARef.current.setData(stockA?.length ? stockA : []);
    seriesBRef.current.setData(stockB?.length ? stockB : []);
    if ((stockA?.length || stockB?.length)) {
      setTimeout(() => chartRef.current?.timeScale().fitContent(), 50);
    }
  }, [stockA, stockB]);

  return (
    <div className="relative">
      {/* Legend */}
      <div className="flex items-center gap-6 mb-3 text-xs font-mono">
        <span className="flex items-center gap-1.5 text-emerald-400">
          <span className="inline-block w-6 h-0.5 bg-emerald-400" />
          {labelA || 'Stock A'}
        </span>
        <span className="flex items-center gap-1.5 text-indigo-400">
          <span className="inline-block w-6 h-0.5 bg-indigo-400" />
          {labelB || 'Stock B'}
        </span>
        <span className="text-zinc-600 ml-auto">Base 100 (normalized)</span>
      </div>
      <div ref={containerRef} className="w-full h-[320px] bg-[#09090b]" />
    </div>
  );
}
