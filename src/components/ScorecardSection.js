"use client";

import React, { useState } from 'react';

const SCORE_INFO = [
  { label: 'Trend Score', max: 30, description: 'Based on the percentage return over the selected period. Strong positive returns score higher.' },
  { label: 'Momentum Score', max: 20, description: 'Compares the average close of the most-recent 10% of trading days against the earliest 10%. Rising recent prices score higher.' },
  { label: 'Price Position', max: 15, description: 'Where the latest closing price sits within the period\'s high-low range. Closing near the high earns more points.' },
  { label: 'Volatility / Risk', max: 20, description: 'Inverse volatility score based on standard deviation of daily % price changes. Lower daily swings = safer = higher score.' },
  { label: 'Volume Score', max: 15, description: 'Compares the recent 15% of trading days average volume to the full-period average. Rising volume scores higher.' },
];

function ScoreBar({ value, max, color = 'emerald' }) {
  const pct = Math.min(100, Math.max(0, (value / max) * 100));
  const colorClass =
    color === 'emerald' ? 'bg-emerald-500' :
    color === 'red'     ? 'bg-red-500' :
    color === 'amber'   ? 'bg-amber-400' :
    'bg-zinc-400';
  return (
    <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
      <div className={`h-full rounded-full ${colorClass} transition-all`} style={{ width: `${pct}%` }} />
    </div>
  );
}

function LabelBadge({ label, type }) {
  const positiveLabels = ['Strong Bullish', 'Bullish', 'Strong', 'Positive', 'Low'];
  const negativeLabels = ['Strong Bearish', 'Bearish', 'Negative', 'Weak', 'Very High', 'High'];
  const isPositive = positiveLabels.includes(label);
  const isNegative = negativeLabels.includes(label);
  const cls =
    isPositive ? 'border-emerald-800 text-emerald-400 bg-emerald-950/30' :
    isNegative ? 'border-red-800 text-red-400 bg-red-950/20' :
    'border-zinc-700 text-zinc-400 bg-zinc-900/30';
  return (
    <span className={`px-2 py-0.5 rounded border font-mono font-semibold text-[10px] tracking-widest ${cls}`}>
      {label}
    </span>
  );
}

export default function ScorecardSection({ scoreData, aiAnalysis, filteredPrices }) {
  const [showFormula, setShowFormula] = useState(false);

  if (!scoreData || !filteredPrices || filteredPrices.length < 5) {
    return (
      <section className="bg-zinc-950 border border-zinc-800 rounded p-4">
        <div className="text-sm font-mono font-semibold text-zinc-400 border-b border-zinc-900 pb-3 mb-3">
          STOCK INTELLIGENCE SCORECARD
        </div>
        <p className="text-xs font-mono text-zinc-600">
          Select a stock with sufficient historical data to compute the scorecard.
        </p>
      </section>
    );
  }

  const {
    overallScore,
    trendScore, momentumScore, pricePositionScore, riskScore, volumeScore,
    trendLabel, momentumLabel, riskLevel, volatilityLabel, confidence,
  } = scoreData;

  // Derive LLM-generated texts from the existing aiAnalysis if available
  const strengths = aiAnalysis ? deriveStrengths(scoreData, aiAnalysis) : [];
  const risks     = aiAnalysis ? deriveRisks(scoreData, aiAnalysis)     : [];
  const watchList = aiAnalysis ? deriveWatchList(aiAnalysis)            : [];

  const scoreColor =
    overallScore >= 70 ? 'text-emerald-400' :
    overallScore >= 45 ? 'text-amber-400' :
    'text-red-400';

  const scoreBorderColor =
    overallScore >= 70 ? 'border-emerald-800' :
    overallScore >= 45 ? 'border-amber-700' :
    'border-red-800';

  return (
    <section className="bg-zinc-950 border border-zinc-800 rounded p-4 flex flex-col gap-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-900 pb-3">
        <span className="text-sm font-semibold tracking-wide text-zinc-400 font-mono">
          STOCK INTELLIGENCE SCORECARD
        </span>
        <button
          onClick={() => setShowFormula(f => !f)}
          className="px-3 py-1 text-[10px] font-mono font-bold border border-zinc-700 text-zinc-500 hover:text-zinc-300 rounded transition"
        >
          {showFormula ? '▲ HIDE FORMULA' : '▼ HOW IS THIS SCORE CALCULATED?'}
        </button>
      </div>

      {/* Formula breakdown */}
      {showFormula && (
        <div className="border border-zinc-800 rounded p-3 bg-zinc-900/20 flex flex-col gap-2">
          <p className="text-[10px] font-mono text-zinc-400 font-bold uppercase tracking-widest mb-1">
            Scoring Formula (max 100 points)
          </p>
          {SCORE_INFO.map(item => (
            <div key={item.label} className="flex flex-col gap-0.5">
              <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400">
                <span>{item.label}</span>
                <span className="text-zinc-600">/{item.max} pts</span>
              </div>
              <p className="text-[10px] font-mono text-zinc-600">{item.description}</p>
            </div>
          ))}
        </div>
      )}

      {/* Overall Score — hero */}
      <div className="flex flex-col md:flex-row gap-4">
        <div className={`flex-shrink-0 flex flex-col items-center justify-center border ${scoreBorderColor} rounded p-6 w-full md:w-44`}>
          <div className="text-[10px] font-mono text-zinc-500 tracking-widest mb-1">OVERALL SCORE</div>
          <div className={`text-5xl font-black font-mono ${scoreColor}`}>{overallScore}</div>
          <div className="text-xs font-mono text-zinc-600 mt-0.5">/ 100</div>
          <div className="mt-3 w-full">
            <ScoreBar value={overallScore} max={100} color={overallScore >= 70 ? 'emerald' : overallScore >= 45 ? 'amber' : 'red'} />
          </div>
          <div className="mt-2 text-[10px] font-mono text-zinc-500">
            Confidence: <span className="text-zinc-300">{confidence}%</span>
          </div>
        </div>

        {/* Sub-scores */}
        <div className="flex-1 grid grid-cols-2 gap-3">
          {/* Trend */}
          <div className="border border-zinc-800 rounded p-3">
            <div className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest mb-1">TREND</div>
            <LabelBadge label={trendLabel} />
            <ScoreBar value={trendScore} max={30} color="emerald" />
            <div className="text-[10px] font-mono text-zinc-600 mt-0.5">{trendScore}/30 pts</div>
          </div>

          {/* Momentum */}
          <div className="border border-zinc-800 rounded p-3">
            <div className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest mb-1">MOMENTUM</div>
            <LabelBadge label={momentumLabel} />
            <ScoreBar value={momentumScore} max={20} color="emerald" />
            <div className="text-[10px] font-mono text-zinc-600 mt-0.5">{momentumScore}/20 pts</div>
          </div>

          {/* Risk Level */}
          <div className="border border-zinc-800 rounded p-3">
            <div className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest mb-1">RISK LEVEL</div>
            <LabelBadge label={riskLevel} />
            <ScoreBar value={riskScore} max={20} color={riskLevel === 'Low' ? 'emerald' : riskLevel === 'Medium' ? 'amber' : 'red'} />
            <div className="text-[10px] font-mono text-zinc-600 mt-0.5">{riskScore}/20 pts</div>
          </div>

          {/* Volatility */}
          <div className="border border-zinc-800 rounded p-3">
            <div className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest mb-1">VOLATILITY</div>
            <LabelBadge label={volatilityLabel} />
            <ScoreBar value={pricePositionScore} max={15} color="emerald" />
            <div className="text-[10px] font-mono text-zinc-600 mt-0.5">Position {pricePositionScore}/15 pts</div>
          </div>
        </div>
      </div>

      {/* AI-contextual bullets — only if AI analysis already ran */}
      {aiAnalysis && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <BulletBlock label="KEY STRENGTHS" items={strengths} accent="emerald" />
          <BulletBlock label="KEY RISKS"     items={risks}     accent="red" />
          <BulletBlock label="WHAT TO WATCH" items={watchList} accent="zinc" />
        </div>
      )}

      {!aiAnalysis && (
        <p className="text-[10px] font-mono text-zinc-600">
          Run AI MARKET ANALYSIS above to populate Key Strengths, Key Risks, and What to Watch.
        </p>
      )}
    </section>
  );
}

function BulletBlock({ label, items, accent }) {
  const accentCls =
    accent === 'emerald' ? 'text-emerald-500' :
    accent === 'red'     ? 'text-red-400' :
    'text-zinc-400';

  return (
    <div className="border border-zinc-800 rounded p-3">
      <div className={`text-[10px] font-mono font-bold uppercase tracking-widest mb-2 ${accentCls}`}>
        {label}
      </div>
      {items.length === 0 ? (
        <p className="text-[10px] font-mono text-zinc-600">N/A</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {items.map((item, i) => (
            <li key={i} className="text-xs font-mono text-zinc-400 flex gap-1.5">
              <span className={`${accentCls} flex-shrink-0`}>›</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Extract 2–3 strength bullets from scoreData + aiAnalysis text
function deriveStrengths(scoreData, aiAnalysis) {
  const bullets = [];
  if (scoreData.trendScore >= 18) bullets.push(`${scoreData.trendLabel} trend across the period (+${scoreData.trendScore} trend pts)`);
  if (scoreData.momentumScore >= 12) bullets.push(`${scoreData.momentumLabel} recent price momentum detected`);
  if (scoreData.riskScore >= 12) bullets.push(`Controlled ${scoreData.volatilityLabel} volatility (${scoreData.riskScore}/20 risk pts)`);
  if (scoreData.volumeScore >= 12) bullets.push('Rising recent volume supports price action');
  if (scoreData.pricePositionScore >= 12) bullets.push('Price closing near period high — relative strength');
  return bullets.slice(0, 3);
}

// Extract 2–3 risk bullets
function deriveRisks(scoreData, aiAnalysis) {
  const bullets = [];
  if (scoreData.trendScore < 12)   bullets.push(`Weak or negative trend (${scoreData.trendLabel})`);
  if (scoreData.riskLevel === 'Very High') bullets.push('Very high daily volatility — elevated risk profile');
  else if (scoreData.riskLevel === 'High') bullets.push('High daily price swings detected');
  if (scoreData.momentumScore < 8) bullets.push('Deteriorating recent momentum vs earlier period');
  if (scoreData.pricePositionScore < 5) bullets.push('Price closing near period lows — potential weakness');
  if (scoreData.volumeScore === 0) bullets.push('Declining recent volume — reduced conviction');
  return bullets.slice(0, 3);
}

// Extract what-to-watch from AI volatilityRisk + keyTakeaway
function deriveWatchList(aiAnalysis) {
  const candidates = [];
  if (aiAnalysis.volatilityRisk) candidates.push(aiAnalysis.volatilityRisk);
  if (aiAnalysis.keyTakeaway)    candidates.push(aiAnalysis.keyTakeaway);
  if (aiAnalysis.momentum)       candidates.push(aiAnalysis.momentum);

  // Return up to 3, trimmed to no more than 120 chars each
  return candidates.slice(0, 3).map(s =>
    typeof s === 'string' ? (s.length > 120 ? s.slice(0, 120) + '…' : s) : ''
  );
}
