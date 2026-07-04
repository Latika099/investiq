"use client";

import React, { useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import { calculateStockScore } from '@/lib/calculateStockScore';
import ScorecardSection from './ScorecardSection';
import CompareSection from './CompareSection';

// Dynamic import of MarketChart with SSR disabled since it uses document references
const MarketChart = dynamic(() => import('./MarketChart'), { ssr: false });

export default function FinancialTerminal() {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState(null);
  
  // Selected state
  const [selectedCompany, setSelectedCompany] = useState(null);
  const [historicalPrices, setHistoricalPrices] = useState([]);
  const [chartLoading, setChartLoading] = useState(false);
  const [chartError, setChartError] = useState(null);
  
  // Range selection ('1M', '6M', '1Y', '5Y', 'MAX')
  const [selectedRange, setSelectedRange] = useState('1Y');

  // AI analysis state
  const [aiAnalysis, setAiAnalysis] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState(null);

  // AI decision state
  const [aiDecision, setAiDecision] = useState(null);
  const [aiDecisionLoading, setAiDecisionLoading] = useState(false);
  const [aiDecisionError, setAiDecisionError] = useState(null);
  const decisionAttemptRef = useRef(0);

  const abortControllerRef = useRef(null);

  // Trigger search on submit/click
  const triggerSearch = async (queryVal) => {
    const query = queryVal ? queryVal.trim() : searchQuery.trim();
    if (!query) return;

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();

    try {
      setSearchLoading(true);
      setSearchError(null);
      setSearchResults([]);

      const response = await fetch(`/api/company/search?q=${encodeURIComponent(query)}`, {
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        throw new Error('Search request failed with status: ' + response.status);
      }

      const data = await response.json();
      if (data.success) {
        setSearchResults(data.results || []);
        if (data.results && data.results.length === 0) {
          setSearchError('No matching companies found.');
        }
      } else {
        setSearchError(data.error || 'Server error during search.');
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        console.error(err);
        setSearchError('Unable to connect to search service.');
      }
    } finally {
      if (abortControllerRef.current?.signal.aborted === false) {
        setSearchLoading(false);
      }
    }
  };

  // Perform search on input enter
  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      triggerSearch();
    }
  };

  // Reset AI analysis when company or range changes
  const handleRangeChange = (range) => {
    setSelectedRange(range);
    setAiAnalysis(null);
    setAiError(null);
  };

  // Trigger AI analysis
  const handleGenerateAnalysis = async () => {
    if (!selectedCompany || filteredPrices.length === 0) return;

    setAiLoading(true);
    setAiError(null);
    setAiAnalysis(null);

    // Send only a capped recent subset (last 30 data points max)
    const recentPrices = filteredPrices.slice(-30).map(p => ({
      date: p.date,
      close: p.close,
      volume: p.volume,
    }));

    const payload = {
      companyName: selectedCompany.name,
      symbol: selectedCompany.symbol,
      selectedRange,
      latestClose: stats.latestClose,
      absoluteChange: stats.absoluteChange,
      percentageChange: stats.percentageChange,
      periodHigh: stats.periodHigh,
      periodLow: stats.periodLow,
      averageVolume: stats.averageVolume,
      recentPrices,
    };

    try {
      const response = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (data.success && data.analysis) {
        setAiAnalysis(data.analysis);
      } else {
        setAiError(data.error || 'AI analysis returned an unexpected response.');
      }
    } catch (err) {
      console.error('AI Analysis Error:', err);
      setAiError('Failed to reach the AI analysis endpoint.');
    } finally {
      setAiLoading(false);
    }
  };

  // Select exact company
  const handleSelectCompany = async (company) => {
    setSelectedCompany(company);
    setSearchResults([]);
    setSearchQuery('');
    
    // Clear decision states on changing company
    setAiDecision(null);
    setAiDecisionError(null);
    setAiDecisionLoading(false);
    decisionAttemptRef.current += 1;
    
    // Fetch historical data
    try {
      setChartLoading(true);
      setChartError(null);
      setHistoricalPrices([]);

      const response = await fetch(`/api/market/history?symbol=${encodeURIComponent(company.symbol)}`);
      if (!response.ok) {
        throw new Error('Market history API returned error status: ' + response.status);
      }
      
      const data = await response.json();
      if (data.success && data.prices) {
        setHistoricalPrices(data.prices);
      } else {
        setChartError(data.error || 'Failed to retrieve historical price data.');
      }
    } catch (err) {
      console.error(err);
      setChartError('Market history endpoint is currently offline.');
    } finally {
      setChartLoading(false);
    }
  };

  // Trigger AI distinct investment decision
  const handleGenerateDecision = async () => {
    if (!selectedCompany || filteredPrices.length === 0) return;
    if (aiDecisionLoading) return;

    decisionAttemptRef.current += 1;
    const currentAttempt = decisionAttemptRef.current;

    setAiDecisionLoading(true);
    setAiDecisionError(null);
    setAiDecision(null);

    const recentPrices = filteredPrices.slice(-30).map(p => ({
      date: p.date,
      close: p.close,
      volume: p.volume,
    }));

    const payload = {
      companyName: selectedCompany.name,
      symbol: selectedCompany.symbol,
      selectedRange,
      latestClose: stats.latestClose,
      absoluteChange: stats.absoluteChange,
      percentageChange: stats.percentageChange,
      periodHigh: stats.periodHigh,
      periodLow: stats.periodLow,
      averageVolume: stats.averageVolume,
      recentPrices,
      scoreData,
      aiAnalysis
    };

    try {
      const response = await fetch('/api/ai/decision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      
      // Prevent stale response mapping
      if (decisionAttemptRef.current !== currentAttempt) return;

      if (data.success && data.decision) {
        setAiDecision(data.decision);
      } else {
        setAiDecisionError(data.error || 'Investment decision could not be generated. Please try again.');
      }
    } catch (err) {
      if (decisionAttemptRef.current !== currentAttempt) return;
      console.error('AI Decision Error:', err);
      setAiDecisionError('Investment decision could not be generated. Please try again.');
    } finally {
      if (decisionAttemptRef.current === currentAttempt) {
        setAiDecisionLoading(false);
      }
    }
  };

  // Process data based on active range
  const getFilteredPrices = () => {
    if (historicalPrices.length === 0) return [];
    
    const latestDateStr = historicalPrices[historicalPrices.length - 1]?.date;
    const baseDate = latestDateStr ? new Date(latestDateStr) : new Date();
    
    let startDate = new Date(baseDate);
    
    switch (selectedRange) {
      case '1M':
        startDate.setMonth(startDate.getMonth() - 1);
        break;
      case '6M':
        startDate.setMonth(startDate.getMonth() - 6);
        break;
      case '1Y':
        startDate.setFullYear(startDate.getFullYear() - 1);
        break;
      case '5Y':
        startDate.setFullYear(startDate.getFullYear() - 5);
        break;
      case 'MAX':
      default:
        return historicalPrices;
    }
    
    return historicalPrices.filter(p => p.date && new Date(p.date) >= startDate);
  };

  const filteredPrices = getFilteredPrices();

  // Deterministic statistics calculation
  const calculateStats = () => {
    if (filteredPrices.length === 0) {
      return {
        latestClose: null,
        absoluteChange: 0,
        percentageChange: 0,
        periodHigh: null,
        periodLow: null,
        averageVolume: 0,
      };
    }

    const first = filteredPrices[0];
    const latest = filteredPrices[filteredPrices.length - 1];

    const latestClose = latest.close;
    const absoluteChange = latestClose - first.close;
    const percentageChange = first.close !== 0 ? (absoluteChange / first.close) * 100 : 0;
    
    const periodHigh = Math.max(...filteredPrices.map(p => p.high || 0));
    const periodLow = Math.min(...filteredPrices.map(p => p.low || 0));
    const averageVolume = filteredPrices.reduce((sum, p) => sum + (p.volume || 0), 0) / filteredPrices.length;

    return {
      latestClose,
      absoluteChange,
      percentageChange,
      periodHigh,
      periodLow,
      averageVolume,
    };
  };

  const stats = calculateStats();

  // Deterministic stock scorecard
  const scoreData = calculateStockScore({ filteredPrices });

  // Formatting helpers
  const currencyCode = selectedCompany?.currency || 'USD';
  
  const formatPrice = (val) => {
    if (val === null || val === undefined) return '—';
    try {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: currencyCode,
      }).format(val);
    } catch {
      return `${currencyCode} ${val.toFixed(2)}`;
    }
  };

  const formatPercentage = (val) => {
    if (val === null || val === undefined) return '—';
    const sign = val >= 0 ? '+' : '';
    return `${sign}${val.toFixed(2)}%`;
  };

  const formatVolume = (val) => {
    if (!val) return '—';
    if (val >= 1e9) return `${(val / 1e9).toFixed(2)}B`;
    if (val >= 1e6) return `${(val / 1e6).toFixed(2)}M`;
    if (val >= 1e3) return `${(val / 1e3).toFixed(1)}K`;
    return val.toLocaleString();
  };

  return (
    <div className="flex flex-col flex-1 w-full max-w-7xl mx-auto px-4 md:px-8 py-6 text-zinc-100 font-sans">
      {/* Header and Brand */}
      <header className="flex flex-col md:flex-row items-start md:items-center justify-between border-b border-zinc-800 pb-4 mb-6">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
            <span className="text-emerald-500 font-black">InvestIQ</span>
            <span className="text-zinc-500 text-xs px-2 py-0.5 border border-zinc-800 bg-zinc-950 font-mono rounded">
              TERMINAL v0.1
            </span>
          </h1>
          <p className="text-xs text-zinc-400">AI-Powered Investment Research Terminal</p>
        </div>
      </header>

      {/* Search Input Section */}
      <section className="relative mb-6">
        <label className="block text-xs uppercase tracking-wider font-semibold text-zinc-400 mb-2 font-mono">
          EQUITY SEARCH
        </label>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Enter company name or ticker (e.g. Apple, NVDA, AAPL)"
              className="w-full bg-zinc-950 border border-zinc-800 rounded px-4 py-2.5 text-zinc-100 focus:outline-none focus:border-zinc-500 text-sm"
              disabled={searchLoading}
            />
          </div>
          <button
            onClick={() => triggerSearch()}
            disabled={searchLoading || !searchQuery.trim()}
            className="bg-zinc-100 text-zinc-900 border border-zinc-100 font-semibold px-6 py-2.5 rounded text-sm hover:bg-zinc-200 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            {searchLoading ? 'Searching...' : 'Search'}
          </button>
        </div>

        {/* Dropdown Results list */}
        {searchResults.length > 0 && (
          <div className="absolute z-50 left-0 right-0 mt-2 bg-zinc-950 border border-zinc-850 hover:border-zinc-700 shadow-2xl rounded max-h-72 overflow-y-auto divide-y divide-zinc-900">
            {searchResults.map((company, index) => (
              <button
                key={index}
                onClick={() => handleSelectCompany(company)}
                className="w-full text-left px-4 py-3 hover:bg-zinc-900/50 flex flex-col md:flex-row md:items-center justify-between text-sm transition"
              >
                <div className="flex flex-col">
                  <span className="font-semibold text-zinc-100">{company.name}</span>
                  <span className="text-xs text-zinc-500">{company.country || 'N/A'}</span>
                </div>
                <div className="flex items-center gap-3 mt-1 md:mt-0 font-mono text-zinc-400">
                  <span className="text-zinc-500">[{company.currency}]</span>
                  <span className="px-1.5 py-0.5 border border-zinc-800 bg-zinc-900 text-zinc-300 font-bold rounded">
                    {company.symbol}
                  </span>
                  <span className="text-xs text-zinc-500">{company.exchange}</span>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Search Error Indicator */}
        {searchError && (
          <div className="mt-3 text-xs text-red-400 flex items-center gap-1 font-mono">
            <span>[ERROR]:</span> {searchError}
          </div>
        )}
      </section>

      {/* Main Selected Company Workspace OR Empty State */}
      {!selectedCompany ? (
        <main className="flex-1 flex flex-col items-center justify-center border border-zinc-800 border-dashed rounded-lg py-32 bg-zinc-950/20 text-center">
          <div className="max-w-md px-4">
            <span className="inline-block p-3 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-400 mb-4">
              🔎
            </span>
            <h2 className="text-lg font-semibold text-zinc-100 mb-2">No Active Asset Selected</h2>
            <p className="text-sm text-zinc-400">
              Query the terminal library above matching the symbol or name of verified equities listed on major global stock exchanges.
            </p>
          </div>
        </main>
      ) : (
        <main className="flex-1 flex flex-col gap-6 animate-fadeIn">
          
          {/* Company Brief Card */}
          <section className="bg-zinc-950 border border-zinc-800 rounded p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2 py-0.5 border border-zinc-800 bg-zinc-900 text-zinc-300 font-mono font-bold rounded text-xs">
                  {selectedCompany.symbol}
                </span>
                <span className="text-zinc-400 text-xs tracking-wide uppercase font-mono">
                  {selectedCompany.exchange}
                </span>
              </div>
              <h2 className="text-xl font-bold text-white">{selectedCompany.name}</h2>
              <p className="text-xs text-zinc-500">
                Country: {selectedCompany.country || 'N/A'} • Trading Currency: {selectedCompany.currency || 'USD'}
              </p>
            </div>

            {/* Selection Status indicators */}
            <div className="flex items-center gap-4 text-right">
              {stats.latestClose && (
                <div>
                  <div className="text-xl font-bold font-mono tracking-tight">
                    {formatPrice(stats.latestClose)}
                  </div>
                  <div className={`text-xs font-mono font-semibold ${stats.absoluteChange >= 0 ? 'text-emerald-500' : 'text-red-500'}`}>
                    {stats.absoluteChange >= 0 ? '▲' : '▼'}{' '}
                    {formatPrice(Math.abs(stats.absoluteChange))} ({formatPercentage(stats.percentageChange)})
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Historical Market Chart Section */}
          <section className="bg-zinc-950 border border-zinc-800 rounded p-4 flex flex-col">
            
            {/* Header controls inside chart wrapper */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-900 pb-3 mb-4">
              <span className="text-sm font-semibold tracking-wide text-zinc-400 font-mono">
                HISTORICAL PERFORMANCE CHART
              </span>

              {/* Range Filters */}
              <div className="flex border border-zinc-800 rounded overflow-hidden">
                {['1M', '6M', '1Y', '5Y', 'MAX'].map((r) => (
                  <button
                    key={r}
                    onClick={() => handleRangeChange(r)}
                    className={`px-3 py-1 font-mono text-xs font-semibold focus:outline-none transition ${
                      selectedRange === r
                        ? 'bg-zinc-100 text-zinc-950'
                        : 'bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            {/* Rendering Container */}
            <div className="relative">
              {chartLoading ? (
                <div className="w-full h-[400px] flex items-center justify-center bg-zinc-900/10 rounded">
                  <span className="text-sm font-mono text-zinc-500">Retrieving EOD ticker records...</span>
                </div>
              ) : chartError ? (
                <div className="w-full h-[400px] flex items-center justify-center bg-red-950/10 border border-red-900/35 rounded">
                  <span className="text-sm font-mono text-red-400">Failed to render: {chartError}</span>
                </div>
              ) : filteredPrices.length === 0 ? (
                <div className="w-full h-[400px] flex items-center justify-center bg-zinc-900/10 rounded">
                  <span className="text-sm font-mono text-zinc-500">No trading logs found for range {selectedRange}</span>
                </div>
              ) : (
                <MarketChart data={filteredPrices} />
              )}
            </div>
          </section>

          {/* Statistics Grid */}
          <section className="grid grid-cols-2 md:grid-cols-6 gap-3">
            
            {/* Latest Close price */}
            <div className="bg-zinc-950 border border-zinc-800 rounded p-3 text-left">
              <div className="text-[10px] text-zinc-500 font-mono font-bold uppercase tracking-wider mb-1">
                LATEST CLOSE
              </div>
              <div className="text-base font-bold font-mono text-white">
                {formatPrice(stats.latestClose)}
              </div>
            </div>

            {/* Absolute change */}
            <div className="bg-zinc-950 border border-zinc-800 rounded p-3 text-left">
              <div className="text-[10px] text-zinc-500 font-mono font-bold uppercase tracking-wider mb-1">
                ABS CHANGE ({selectedRange})
              </div>
              <div className={`text-base font-bold font-mono ${stats.absoluteChange >= 0 ? 'text-emerald-500' : 'text-red-500'}`}>
                {stats.absoluteChange >= 0 ? '+' : ''}
                {formatPrice(stats.absoluteChange)}
              </div>
            </div>

            {/* Percentage change */}
            <div className="bg-zinc-950 border border-zinc-800 rounded p-3 text-left">
              <div className="text-[10px] text-zinc-500 font-mono font-bold uppercase tracking-wider mb-1">
                % CHANGE ({selectedRange})
              </div>
              <div className={`text-base font-bold font-mono ${stats.percentageChange >= 0 ? 'text-emerald-500' : 'text-red-500'}`}>
                {formatPercentage(stats.percentageChange)}
              </div>
            </div>

            {/* Period high */}
            <div className="bg-zinc-950 border border-zinc-800 rounded p-3 text-left">
              <div className="text-[10px] text-zinc-500 font-mono font-bold uppercase tracking-wider mb-1">
                PERIOD HIGH
              </div>
              <div className="text-base font-bold font-mono text-white">
                {formatPrice(stats.periodHigh)}
              </div>
            </div>

            {/* Period low */}
            <div className="bg-zinc-950 border border-zinc-800 rounded p-3 text-left">
              <div className="text-[10px] text-zinc-500 font-mono font-bold uppercase tracking-wider mb-1">
                PERIOD LOW
              </div>
              <div className="text-base font-bold font-mono text-white">
                {formatPrice(stats.periodLow)}
              </div>
            </div>

            {/* Average volume */}
            <div className="bg-zinc-950 border border-zinc-800 rounded p-3 text-left">
              <div className="text-[10px] text-zinc-500 font-mono font-bold uppercase tracking-wider mb-1">
                AVG DAILY VOL
              </div>
              <div className="text-base font-bold font-mono text-white">
                {formatVolume(stats.averageVolume)}
              </div>
            </div>
            
          </section>

          {/* AI Market Analysis Section */}
          <section className="bg-zinc-950 border border-zinc-800 rounded p-4 flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-900 pb-3">
              <span className="text-sm font-semibold tracking-wide text-zinc-400 font-mono">
                AI MARKET ANALYSIS
              </span>
              <button
                onClick={handleGenerateAnalysis}
                disabled={aiLoading || filteredPrices.length === 0}
                className="px-4 py-1.5 text-xs font-mono font-bold border border-emerald-800 text-emerald-400 bg-emerald-950/30 hover:bg-emerald-900/30 rounded transition disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {aiLoading ? '⬤ ANALYZING MARKET DATA...' : '⬡ GENERATE AI ANALYSIS'}
              </button>
            </div>

            {/* Error state */}
            {aiError && (
              <div className="text-xs font-mono text-red-400 border border-red-900/40 bg-red-950/10 rounded p-3">
                [AI ERROR]: {aiError}
              </div>
            )}

            {/* Loading skeleton */}
            {aiLoading && !aiError && (
              <div className="flex flex-col gap-2 animate-pulse">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="h-10 bg-zinc-900 rounded" />
                ))}
              </div>
            )}

            {/* Analysis output */}
            {aiAnalysis && !aiLoading && (
              <div className="flex flex-col gap-3">
                {[
                  { key: 'trendSummary',      label: 'TREND SUMMARY',      accent: 'zinc' },
                  { key: 'momentum',          label: 'MOMENTUM',            accent: 'zinc' },
                  { key: 'volatilityRisk',    label: 'VOLATILITY / RISK',   accent: 'red'  },
                  { key: 'pricePosition',     label: 'PRICE POSITION',      accent: 'zinc' },
                  { key: 'volumeObservation', label: 'VOLUME OBSERVATION',  accent: 'zinc' },
                  { key: 'keyTakeaway',       label: 'KEY TAKEAWAY',        accent: 'emerald' },
                ].map(({ key, label, accent }) => (
                  aiAnalysis[key] ? (
                    <div key={key} className="border border-zinc-800 rounded p-3">
                      <div className={`text-[10px] font-mono font-bold uppercase tracking-wider mb-1.5 ${
                        accent === 'emerald' ? 'text-emerald-500' :
                        accent === 'red'     ? 'text-red-400' :
                        'text-zinc-500'
                      }`}>
                        {label}
                      </div>
                      <p className="text-sm text-zinc-300 leading-relaxed font-mono">
                        {aiAnalysis[key]}
                      </p>
                    </div>
                  ) : null
                ))}

                {/* Disclaimer */}
                <p className="text-[10px] font-mono text-zinc-600 border-t border-zinc-900 pt-3 mt-1">
                  AI-generated market analysis for educational and research purposes only. This is not financial advice.
                </p>
              </div>
            )}

            {/* Idle prompt */}
            {!aiAnalysis && !aiLoading && !aiError && (
              <p className="text-xs font-mono text-zinc-600 py-2">
                Select a range and press GENERATE AI ANALYSIS to run analysis on the current dataset.
              </p>
            )}
          </section>

          {/* Stock Intelligence Scorecard */}
          <ScorecardSection
            scoreData={scoreData}
            aiAnalysis={aiAnalysis}
            filteredPrices={filteredPrices}
          />

          {/* AI Investment Decision */}
          <section className="bg-zinc-950 border border-zinc-800 rounded p-4 flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-900 pb-3">
              <span className="text-sm font-semibold tracking-wide text-zinc-400 font-mono">
                AI INVESTMENT DECISION
              </span>
              <button
                onClick={handleGenerateDecision}
                disabled={aiDecisionLoading || filteredPrices.length === 0}
                className="px-4 py-1.5 text-xs font-mono font-bold border border-zinc-600 text-zinc-300 bg-zinc-900 hover:bg-zinc-800 rounded transition disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {aiDecisionLoading ? '⬤ ANALYZING INVESTMENT CASE...' : '⬡ GENERATE INVESTMENT DECISION'}
              </button>
            </div>

            {aiDecisionError && (
              <div className="text-xs font-mono text-red-400 border border-red-900/40 bg-red-950/10 rounded p-3">
                [AI ERROR]: {aiDecisionError}
              </div>
            )}

            {aiDecisionLoading && !aiDecisionError && (
              <div className="flex flex-col gap-2 animate-pulse">
                 <div className="h-20 bg-zinc-900 rounded mb-2" />
                 <div className="h-10 bg-zinc-900 rounded" />
                 <div className="h-10 bg-zinc-900 rounded" />
                 <div className="h-10 bg-zinc-900 rounded" />
              </div>
            )}

            {aiDecision && !aiDecisionLoading && (
              <div className="flex flex-col gap-4">
                
                {/* Decision Output */}
                <div className={`border ${aiDecision.decision === 'INVEST' ? 'border-emerald-900/50 bg-emerald-950/20' : 'border-red-900/50 bg-red-950/20'} rounded p-4 flex items-center justify-between`}>
                  <div className="flex flex-col">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider mb-1 text-zinc-500">DECISION</span>
                    <span className={`text-2xl font-bold font-mono ${aiDecision.decision === 'INVEST' ? 'text-emerald-400' : 'text-red-400'}`}>
                      {aiDecision.decision}
                    </span>
                  </div>
                  <div className="flex flex-col text-right">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider mb-1 text-zinc-500">CONFIDENCE</span>
                    <span className={`text-xl font-bold font-mono ${aiDecision.decision === 'INVEST' ? 'text-emerald-400' : 'text-red-400'}`}>
                      {aiDecision.confidence}%
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Reasons */}
                  <div className="border border-zinc-800 rounded p-3 flex flex-col gap-2">
                    <div className="text-[10px] font-mono font-bold uppercase tracking-wider mb-1 text-zinc-500">WHY</div>
                    {Array.isArray(aiDecision.reasons) ? aiDecision.reasons.map((r, i) => (
                      <div key={i} className="text-sm font-mono text-zinc-300 flex items-start gap-2">
                        <span className="text-zinc-600">›</span> 
                        <span>{r}</span>
                      </div>
                    )) : null}
                  </div>

                  <div className="flex flex-col gap-4">
                    {/* Main Risk */}
                    <div className="border border-zinc-800 rounded p-3">
                      <div className="text-[10px] font-mono font-bold uppercase tracking-wider mb-1 text-red-500/70">MAIN RISK</div>
                      <p className="text-sm font-mono text-zinc-300 leading-relaxed">{aiDecision.mainRisk}</p>
                    </div>

                    {/* Investor Profile Fit */}
                    <div className="border border-zinc-800 rounded p-3">
                      <div className="text-[10px] font-mono font-bold uppercase tracking-wider mb-1 text-zinc-500">INVESTOR PROFILE FIT</div>
                      <p className="text-sm font-mono text-zinc-300 leading-relaxed">{aiDecision.investorProfile}</p>
                    </div>
                  </div>
                </div>

                <p className="text-[10px] font-mono text-zinc-600 border-t border-zinc-900 pt-3 mt-1">
                  AI-generated research decision for educational purposes only. This is not financial advice.
                </p>
              </div>
            )}

            {!aiDecision && !aiDecisionLoading && !aiDecisionError && (
              <p className="text-xs font-mono text-zinc-600 py-2">
                Click GENERATE INVESTMENT DECISION to receive a binary classification based on current evidence.
              </p>
            )}
          </section>

          {/* Compare Stocks */}
          <CompareSection
            companyA={selectedCompany}
            pricesA={historicalPrices}
            selectedRange={selectedRange}
          />

        </main>
      )}

      {/* Footer */}
      <footer className="mt-12 text-center text-[10px] font-mono text-zinc-600 border-t border-zinc-900 pt-6 pb-4">
        INVESTIQ TRADING TERMINAL • DATA DELIVERED BY FINANCIAL MODELING PREP • ALL SEC OPTIONS RETRIEVED OVER SECURE TLS.
      </footer>
    </div>
  );
}
