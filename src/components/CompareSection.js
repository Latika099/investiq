"use client";

import React, { useState, useRef } from 'react';
import dynamic from 'next/dynamic';
import { calculateComparisonMetrics, normalizeToBase100, filterByRange } from '@/lib/calculateComparisonMetrics';
import { calculateStockScore } from '@/lib/calculateStockScore';

const CompareChart = dynamic(() => import('./CompareChart'), { ssr: false });

function formatPct(v) {
  if (v === null || v === undefined) return '—';
  const sign = v >= 0 ? '+' : '';
  return `${sign}${v.toFixed(2)}%`;
}
function formatVolume(val) {
  if (!val || val === 0) return '—';
  if (val >= 1e9) return `${(val / 1e9).toFixed(2)}B`;
  if (val >= 1e6) return `${(val / 1e6).toFixed(2)}M`;
  if (val >= 1e3) return `${(val / 1e3).toFixed(1)}K`;
  return val.toLocaleString();
}
function getColor(valA, valB, higherIsBetter = true) {
  if (valA === null || valB === null) return ['text-zinc-300', 'text-zinc-300'];
  const aWins = higherIsBetter ? valA > valB : valA < valB;
  const bWins = higherIsBetter ? valB > valA : valB < valA;
  return [
    aWins ? 'text-emerald-400 font-bold' : bWins ? 'text-zinc-400' : 'text-zinc-300',
    bWins ? 'text-emerald-400 font-bold' : aWins ? 'text-zinc-400' : 'text-zinc-300',
  ];
}

export default function CompareSection({ companyA, pricesA, selectedRange }) {
  // Stock B search state
  const [bQuery, setBQuery] = useState('');
  const [bResults, setBResults] = useState([]);
  const [bSearchLoading, setBSearchLoading] = useState(false);
  const [bSearchError, setBSearchError] = useState(null);

  // Stock B data state
  const [companyB, setCompanyB] = useState(null);
  const [pricesB, setPricesB] = useState([]);
  const [bDataLoading, setBDataLoading] = useState(false);
  const [bDataError, setBDataError] = useState(null);

  // Which result row is currently being validated (index into bResults)
  const [validatingIndex, setValidatingIndex] = useState(null);

  // AI comparison state
  const [aiComparison, setAiComparison] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState(null);

  const abortRef = useRef(null);
  // Monotonically-increasing attempt counter — discard any response that
  // doesn't match the latest attempt to prevent stale-data races.
  const selectionAttemptRef = useRef(0);

  // Search for Stock B
  const handleBSearch = async () => {
    const query = bQuery.trim();
    if (!query) return;

    if (abortRef.current) abortRef.current.abort();
    abortRef.current = new AbortController();

    setBSearchLoading(true);
    setBSearchError(null);
    setBResults([]);
    setValidatingIndex(null);

    try {
      const res = await fetch(`/api/company/search?q=${encodeURIComponent(query)}`, {
        signal: abortRef.current.signal,
      });
      const data = await res.json();
      if (data.success) {
        setBResults(data.results || []);
        if (!data.results?.length) setBSearchError('No matching companies found.');
      } else {
        setBSearchError(data.error || 'Search failed.');
      }
    } catch (err) {
      if (err.name !== 'AbortError') setBSearchError('Search request failed.');
    } finally {
      if (!abortRef.current?.signal.aborted) setBSearchLoading(false);
    }
  };

  // Helper: test whether a history API response is usable
  function isUsableHistory(data) {
    const prices = data?.prices;
    return (
      data?.success === true &&
      Array.isArray(prices) &&
      prices.length >= 5 &&
      prices.some(p => p.date && typeof p.close === 'number')
    );
  }

  /**
   * Normalise a company name for comparison: uppercase, strip common legal
   * suffixes (Ltd, Inc, PLC, …), collapse whitespace.
   */
  function normaliseName(name) {
    return (name || '')
      .toUpperCase()
      .replace(/\b(LIMITED|LTD|INCORPORATED|INC|CORPORATION|CORP|PLC|SA|AG|NV|SE)\b\.?/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Returns true when `candidate` represents the *same company* as `clicked`.
   *
   * Criteria (all evaluated on normalised names):
   *   – One name starts with the other (handles "Tata Consultancy Services" ↔
   *     "Tata Consultancy Services Limited")
   *
   * Deliberately strict — we do NOT fall back to a shared first-word check
   * because that would incorrectly group "Container Store" with "TCS Group".
   */
  function isSameCompany(clicked, candidate) {
    if (!clicked.name || !candidate.name) return false;
    const a = normaliseName(clicked.name);
    const b = normaliseName(candidate.name);
    // Must share substantial overlap — at least one starts with the other
    return (a.startsWith(b) || b.startsWith(a)) && Math.min(a.length, b.length) >= 5;
  }

  // Validate and select Stock B with automatic sequential fallback.
  //
  // Strategy:
  //   1. Try the clicked symbol first.
  //   2. If it fails, try any *other* search result that represents the **same
  //      company** (by name identity, not just a shared first word).
  //   3. Never try unrelated companies just because they happen to have data.
  //   4. Deduplicate candidates by symbol so we never hit the same URL twice.
  //   5. If all same-company candidates fail, show the required error.
  //   6. Stale-async guard: discard any response if a newer selection was made.
  const handleSelectB = async (company, index) => {
    // Prevent same selection as Stock A
    if (company.symbol === companyA?.symbol) {
      setBSearchError('Stock B cannot be the same as Stock A. Choose a different company.');
      return;
    }

    // Stamp this attempt — responses from superseded attempts are discarded
    selectionAttemptRef.current += 1;
    const thisAttempt = selectionAttemptRef.current;

    // Build candidate list: clicked symbol first, then same-company alternates
    const seenSymbols = new Set([company.symbol]);
    const sameCompanyAlts = bResults.filter((r, i) => {
      if (i === index) return false;                 // skip clicked entry
      if (!r.symbol || seenSymbols.has(r.symbol)) return false; // deduplicate
      if (!isSameCompany(company, r)) return false;
      seenSymbols.add(r.symbol);
      return true;
    });
    const candidates = [company, ...sameCompanyAlts];

    if (process.env.NODE_ENV !== 'production') {
      console.log(
        `[compare] Clicked: ${company.symbol} ("${company.name}") | ` +
        `Candidates (same company only): [${candidates.map(c => c.symbol).join(', ')}]`
      );
    }

    setValidatingIndex(index);
    setBDataError(null);
    setBSearchError(null);

    let committed = false;

    for (const candidate of candidates) {
      // Abort if the user started a newer selection
      if (selectionAttemptRef.current !== thisAttempt) return;

      try {
        const res  = await fetch(`/api/market/history?symbol=${encodeURIComponent(candidate.symbol)}`);
        const data = await res.json();

        if (selectionAttemptRef.current !== thisAttempt) return;

        if (process.env.NODE_ENV !== 'production') {
          const cnt = Array.isArray(data?.prices) ? data.prices.length : 'N/A';
          console.log(`[compare]   → ${candidate.symbol}: success=${data?.success}, records=${cnt}`);
        }

        if (isUsableHistory(data)) {
          // Commit — close dropdown and update state
          setCompanyB(candidate);
          setPricesB(data.prices);
          setBResults([]);
          setBQuery('');
          setAiComparison(null);
          setBDataError(null);
          committed = true;
          break;
        }
        // Not usable — try next same-company candidate
      } catch (err) {
        if (selectionAttemptRef.current !== thisAttempt) return;
        if (process.env.NODE_ENV !== 'production') {
          console.warn(`[compare]   → ${candidate.symbol}: network error — ${err.message}`);
        }
        // Continue to next same-company candidate
      }
    }

    if (selectionAttemptRef.current !== thisAttempt) return;

    if (!committed) {
      setBSearchError(
        'Historical data is unavailable for this security or exchange. Please choose another result.'
      );
    }

    setValidatingIndex(null);
  };

  // Compute filtered slices for both stocks using the shared selectedRange
  const filtA = pricesA && pricesA.length ? filterByRange(pricesA, selectedRange) : [];
  const filtB = pricesB && pricesB.length ? filterByRange(pricesB, selectedRange) : [];

  // Metrics for both
  const metricsA = calculateComparisonMetrics(filtA);
  const metricsB = calculateComparisonMetrics(filtB);

  // Score for both
  const scoreA = calculateStockScore({ filteredPrices: filtA });
  const scoreB = calculateStockScore({ filteredPrices: filtB });

  // Normalized series
  const normalA = normalizeToBase100(filtA);
  const normalB = normalizeToBase100(filtB);

  const hasComparison = companyB && filtA.length >= 2 && filtB.length >= 2;

  // AI Comparison Summary
  const handleAiCompare = async () => {
    if (!hasComparison) return;

    setAiLoading(true);
    setAiError(null);
    setAiComparison(null);

    const payload = {
      selectedRange,
      stockA: {
        name: companyA.name,
        symbol: companyA.symbol,
        ...metricsA,
        ...scoreA,
      },
      stockB: {
        name: companyB.name,
        symbol: companyB.symbol,
        ...metricsB,
        ...scoreB,
      },
    };

    try {
      const res = await fetch('/api/ai/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success && data.comparison) {
        setAiComparison(data.comparison);
      } else {
        setAiError(data.error || 'AI comparison returned an unexpected response.');
      }
    } catch (err) {
      setAiError('Failed to reach the AI comparison endpoint.');
    } finally {
      setAiLoading(false);
    }
  };

  // Comparison table rows config
  const tableRows = [
    {
      label: 'Return (%)',
      a: formatPct(metricsA.percentReturn),
      b: formatPct(metricsB.percentReturn),
      cls: getColor(metricsA.percentReturn, metricsB.percentReturn, true),
    },
    {
      label: 'Absolute Change',
      a: metricsA.absoluteChange != null ? (metricsA.absoluteChange >= 0 ? '+' : '') + metricsA.absoluteChange.toFixed(2) : '—',
      b: metricsB.absoluteChange != null ? (metricsB.absoluteChange >= 0 ? '+' : '') + metricsB.absoluteChange.toFixed(2) : '—',
      cls: getColor(metricsA.absoluteChange, metricsB.absoluteChange, true),
    },
    {
      label: 'Period High',
      a: metricsA.periodHigh?.toFixed(2) ?? '—',
      b: metricsB.periodHigh?.toFixed(2) ?? '—',
      cls: ['text-zinc-300', 'text-zinc-300'],
    },
    {
      label: 'Period Low',
      a: metricsA.periodLow?.toFixed(2) ?? '—',
      b: metricsB.periodLow?.toFixed(2) ?? '—',
      cls: ['text-zinc-300', 'text-zinc-300'],
    },
    {
      label: 'Avg Volume',
      a: formatVolume(metricsA.averageVolume),
      b: formatVolume(metricsB.averageVolume),
      cls: ['text-zinc-300', 'text-zinc-300'],
    },
    {
      label: 'Volatility',
      a: metricsA.volatilityLabel,
      b: metricsB.volatilityLabel,
      cls: getColor(metricsA.dailyVolatility, metricsB.dailyVolatility, false),
    },
    {
      label: 'Max Drawdown',
      a: formatPct(metricsA.maxDrawdown),
      b: formatPct(metricsB.maxDrawdown),
      cls: getColor(metricsA.maxDrawdown, metricsB.maxDrawdown, false),
    },
    {
      label: 'AI Score',
      a: `${scoreA.overallScore}/100`,
      b: `${scoreB.overallScore}/100`,
      cls: getColor(scoreA.overallScore, scoreB.overallScore, true),
    },
  ];

  return (
    <section className="bg-zinc-950 border border-zinc-800 rounded p-4 flex flex-col gap-4">
      {/* Header */}
      <div className="border-b border-zinc-900 pb-3">
        <span className="text-sm font-semibold tracking-wide text-zinc-400 font-mono">
          COMPARE STOCKS
        </span>
        <p className="text-[10px] font-mono text-zinc-600 mt-0.5">
          Stock A is the currently selected equity. Search and select Stock B below.
        </p>
      </div>

      {/* Stock B search */}
      <div className="relative">
        <label className="block text-[10px] font-mono text-zinc-500 uppercase tracking-widest mb-1.5">
          STOCK B — SEARCH COMPARISON EQUITY
        </label>
        <div className="flex gap-2">
          <input
            type="text"
            value={bQuery}
            onChange={e => setBQuery(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleBSearch()}
            placeholder="Enter name or ticker (e.g. MSFT, Tesla)"
            className="flex-1 bg-zinc-950 border border-zinc-800 rounded px-4 py-2 text-zinc-100 focus:outline-none focus:border-zinc-500 text-sm font-mono"
            disabled={bSearchLoading}
          />
          <button
            onClick={handleBSearch}
            disabled={bSearchLoading || !bQuery.trim()}
            className="bg-zinc-800 text-zinc-200 border border-zinc-700 font-semibold px-5 py-2 rounded text-xs font-mono hover:bg-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            {bSearchLoading ? 'Searching...' : 'Search'}
          </button>
        </div>

        {bResults.length > 0 && (
          <div className="absolute z-50 left-0 right-12 mt-1 bg-zinc-950 border border-zinc-800 rounded shadow-2xl max-h-64 overflow-y-auto divide-y divide-zinc-900">
            {bResults.map((c, i) => {
              const isValidating = validatingIndex === i;
              return (
                <button
                  key={i}
                  onClick={() => handleSelectB(c, i)}
                  disabled={validatingIndex !== null}
                  className="w-full text-left px-4 py-2.5 hover:bg-zinc-900/50 flex items-center justify-between text-sm transition disabled:opacity-60"
                >
                  <span className="font-semibold text-zinc-200">{c.name}</span>
                  <span className="font-mono text-xs text-zinc-500 flex items-center gap-2">
                    {isValidating ? (
                      <span className="text-zinc-400 animate-pulse">Checking market data...</span>
                    ) : (
                      <>
                        <span className="border border-zinc-700 bg-zinc-900 text-zinc-300 px-1.5 py-0.5 rounded font-bold">{c.symbol}</span>
                        {c.exchange}
                      </>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {bSearchError && (
          <div className="mt-2 text-xs font-mono text-red-400">[ERROR]: {bSearchError}</div>
        )}
      </div>

      {/* Active comparison label */}
      {companyB && (
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1 border border-emerald-900/40 bg-emerald-950/10 rounded p-3">
            <div className="text-[10px] font-mono text-emerald-500 uppercase tracking-widest mb-0.5">STOCK A</div>
            <div className="text-sm font-bold text-white">{companyA?.name}</div>
            <div className="text-xs font-mono text-zinc-500">{companyA?.symbol} · {companyA?.exchange}</div>
          </div>
          <div className="flex-1 border border-indigo-900/40 bg-indigo-950/10 rounded p-3">
            <div className="text-[10px] font-mono text-indigo-400 uppercase tracking-widest mb-0.5">STOCK B</div>
            <div className="text-sm font-bold text-white">{companyB.name}</div>
            <div className="text-xs font-mono text-zinc-500">{companyB.symbol} · {companyB.exchange}</div>
          </div>
        </div>
      )}

      {/* Insufficient data warning — only when Stock B is committed but range has no data */}
      {companyB && !bDataLoading && !bDataError && filtB.length < 2 && (
        <div className="text-xs font-mono text-amber-400 border border-amber-900/30 bg-amber-950/10 rounded p-3">
          Insufficient data for {companyB.symbol} in the {selectedRange} range. Try a wider range.
        </div>
      )}

      {/* Charts + comparison table */}
      {hasComparison && (
        <>
          {/* Normalized Performance Chart */}
          <div className="border border-zinc-800 rounded p-3">
            <div className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest mb-3">
              NORMALIZED PERFORMANCE COMPARISON ({selectedRange})
            </div>
            <CompareChart
              stockA={normalA}
              stockB={normalB}
              labelA={companyA?.symbol}
              labelB={companyB.symbol}
            />
          </div>

          {/* Side-by-side metrics table */}
          <div className="border border-zinc-800 rounded overflow-hidden">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-900/40">
                  <th className="text-left pl-4 py-2.5 text-zinc-500 font-bold uppercase tracking-widest text-[10px]">METRIC</th>
                  <th className="text-right pr-4 py-2.5 text-emerald-500 font-bold uppercase tracking-widest text-[10px]">{companyA?.symbol}</th>
                  <th className="text-right pr-4 py-2.5 text-indigo-400 font-bold uppercase tracking-widest text-[10px]">{companyB.symbol}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-900">
                {tableRows.map((row, i) => (
                  <tr key={i} className="hover:bg-zinc-900/20">
                    <td className="pl-4 py-2.5 text-zinc-500">{row.label}</td>
                    <td className={`pr-4 py-2.5 text-right ${row.cls[0]}`}>{row.a}</td>
                    <td className={`pr-4 py-2.5 text-right ${row.cls[1]}`}>{row.b}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* AI Comparison Summary */}
          <div className="border border-zinc-800 rounded p-3 flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest font-bold">
                AI COMPARISON SUMMARY
              </span>
              <button
                onClick={handleAiCompare}
                disabled={aiLoading}
                className="px-4 py-1.5 text-[10px] font-mono font-bold border border-indigo-800 text-indigo-400 bg-indigo-950/20 hover:bg-indigo-900/20 rounded transition disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {aiLoading ? '⬤ ANALYZING...' : '⬡ GENERATE AI COMPARISON'}
              </button>
            </div>

            {aiError && (
              <div className="text-xs font-mono text-red-400">[AI ERROR]: {aiError}</div>
            )}

            {aiLoading && (
              <div className="flex flex-col gap-2 animate-pulse">
                {[...Array(3)].map((_, i) => <div key={i} className="h-8 bg-zinc-900 rounded" />)}
              </div>
            )}

            {aiComparison && !aiLoading && (
              <div className="flex flex-col gap-2">
                {[
                  { key: 'performanceLeader', label: 'PERFORMANCE LEADER' },
                  { key: 'riskLeader',        label: 'RISK LEADER' },
                  { key: 'momentumLeader',    label: 'MOMENTUM LEADER' },
                  { key: 'comparisonSummary', label: 'COMPARISON SUMMARY' },
                  { key: 'keyTradeoff',       label: 'KEY TRADEOFF' },
                ].map(({ key, label }) =>
                  aiComparison[key] ? (
                    <div key={key} className="border border-zinc-800 rounded p-2.5">
                      <div className="text-[10px] font-mono font-bold text-zinc-500 uppercase tracking-widest mb-1">{label}</div>
                      <p className="text-xs font-mono text-zinc-300 leading-relaxed">{aiComparison[key]}</p>
                    </div>
                  ) : null
                )}
                <p className="text-[10px] font-mono text-zinc-600 border-t border-zinc-900 pt-2 mt-1">
                  AI-generated comparison for educational and research purposes only. Not financial advice.
                </p>
              </div>
            )}

            {!aiComparison && !aiLoading && !aiError && (
              <p className="text-[10px] font-mono text-zinc-600">
                Click GENERATE AI COMPARISON to request an analysis of both stocks.
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
