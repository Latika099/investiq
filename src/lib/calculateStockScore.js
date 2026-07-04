/**
 * Deterministic Stock Intelligence Scorer
 *
 * Formula (max 100 points):
 *
 * TREND SCORE (0–30):
 *   Based on percentage return over the selected period.
 *   >+20% → 30,  >+10% → 24,  >+3% → 18,  >0% → 12,  >-5% → 6,  <=-5% → 0
 *
 * MOMENTUM SCORE (0–20):
 *   Compares the close of the last 10% of days vs the first 10% of days.
 *   Strong positive recent momentum earns more points.
 *   Range: 0–20 mapped proportionally from -20% to +20% recent momentum.
 *
 * PRICE POSITION SCORE (0–15):
 *   Where the latest close sits in the period's high-low range.
 *   Top 20% of range → 15, Top 40% → 12, Middle → 9, Bottom 40% → 5, Bottom 20% → 0
 *
 * VOLATILITY/RISK SCORE (0–20):
 *   Inverse volatility score. Low volatility = higher score.
 *   Volatility = stdDev(daily % changes). Computed from priceArr.
 *   <1% daily → 20, <2% → 16, <3% → 12, <4% → 7, >=4% → 2
 *
 * VOLUME SCORE (0–15):
 *   Compares recent average volume (last 20 bars) to full-period average.
 *   >120% → 15, >100% → 12, >80% → 8, >60% → 4, <=60% → 0
 */

export function calculateStockScore({ filteredPrices }) {
  const prices = filteredPrices || [];

  // Default/empty result
  const emptyResult = {
    overallScore: 0,
    trendScore: 0,
    momentumScore: 0,
    pricePositionScore: 0,
    riskScore: 0,
    volumeScore: 0,
    trendLabel: 'Neutral',
    momentumLabel: 'Neutral',
    riskLevel: 'Medium',
    volatilityLabel: 'Moderate',
    confidence: 0,
  };

  if (!prices || prices.length < 5) return emptyResult;

  const firstClose = prices[0]?.close;
  const lastClose = prices[prices.length - 1]?.close;
  if (!firstClose || !lastClose || firstClose === 0) return emptyResult;

  // ── 1. TREND SCORE (0–30) ───────────────────────────────────────────────
  const periodReturn = ((lastClose - firstClose) / firstClose) * 100;
  let trendScore = 0;
  if      (periodReturn >  20) trendScore = 30;
  else if (periodReturn >  10) trendScore = 24;
  else if (periodReturn >   3) trendScore = 18;
  else if (periodReturn >   0) trendScore = 12;
  else if (periodReturn >  -5) trendScore = 6;
  else                         trendScore = 0;

  const trendLabel =
    trendScore >= 27 ? 'Strong Bullish' :
    trendScore >= 18 ? 'Bullish' :
    trendScore >= 12 ? 'Neutral' :
    trendScore >=  6 ? 'Bearish' : 'Strong Bearish';

  // ── 2. MOMENTUM SCORE (0–20) ─────────────────────────────────────────────
  // Compare avg close of first decile vs last decile
  const decileSize = Math.max(1, Math.floor(prices.length * 0.1));
  const firstDecileAvg = prices.slice(0, decileSize).reduce((s, p) => s + p.close, 0) / decileSize;
  const lastDecileAvg  = prices.slice(-decileSize).reduce((s, p) => s + p.close, 0) / decileSize;
  const recentMomentum = firstDecileAvg !== 0 ? ((lastDecileAvg - firstDecileAvg) / firstDecileAvg) * 100 : 0;

  // Map -20% → 0pts .. +20% → 20pts linearly, clamped
  const rawMomentumScore = ((recentMomentum + 20) / 40) * 20;
  const momentumScore = Math.round(Math.min(20, Math.max(0, rawMomentumScore)));

  const momentumLabel =
    momentumScore >= 17 ? 'Strong' :
    momentumScore >= 12 ? 'Positive' :
    momentumScore >=  8 ? 'Neutral' :
    momentumScore >=  4 ? 'Weak' : 'Negative';

  // ── 3. PRICE POSITION SCORE (0–15) ───────────────────────────────────────
  const periodHigh = Math.max(...prices.map(p => p.high || p.close || 0));
  const periodLow  = Math.min(...prices.map(p => p.low  || p.close || 0));
  const range = periodHigh - periodLow;
  let pricePositionScore = 0;
  if (range > 0) {
    const positionRatio = (lastClose - periodLow) / range; // 0 = at low, 1 = at high
    if      (positionRatio >= 0.80) pricePositionScore = 15;
    else if (positionRatio >= 0.60) pricePositionScore = 12;
    else if (positionRatio >= 0.40) pricePositionScore = 9;
    else if (positionRatio >= 0.20) pricePositionScore = 5;
    else                            pricePositionScore = 0;
  }

  // ── 4. VOLATILITY/RISK SCORE (0–20) ──────────────────────────────────────
  // Daily % changes
  const dailyChanges = [];
  for (let i = 1; i < prices.length; i++) {
    const prev = prices[i - 1]?.close;
    const curr = prices[i]?.close;
    if (prev && prev !== 0) {
      dailyChanges.push(((curr - prev) / prev) * 100);
    }
  }

  let riskScore = 10; // default medium
  let volatilityLabel = 'Moderate';
  let riskLevel = 'Medium';
  let dailyVolatility = 0;

  if (dailyChanges.length > 1) {
    const meanChange = dailyChanges.reduce((a, b) => a + b, 0) / dailyChanges.length;
    const variance = dailyChanges.reduce((a, v) => a + Math.pow(v - meanChange, 2), 0) / dailyChanges.length;
    dailyVolatility = Math.sqrt(variance);

    if      (dailyVolatility < 1)   { riskScore = 20; volatilityLabel = 'Low';      riskLevel = 'Low';       }
    else if (dailyVolatility < 2)   { riskScore = 16; volatilityLabel = 'Low';      riskLevel = 'Low';       }
    else if (dailyVolatility < 3)   { riskScore = 12; volatilityLabel = 'Moderate'; riskLevel = 'Medium';    }
    else if (dailyVolatility < 4)   { riskScore =  7; volatilityLabel = 'High';     riskLevel = 'High';      }
    else                            { riskScore =  2; volatilityLabel = 'High';     riskLevel = 'Very High'; }
  }

  // ── 5. VOLUME SCORE (0–15) ────────────────────────────────────────────────
  const totalVolumes = prices.filter(p => p.volume > 0).map(p => p.volume);
  let volumeScore = 0;
  if (totalVolumes.length > 2) {
    const fullAvgVol = totalVolumes.reduce((a, b) => a + b, 0) / totalVolumes.length;
    const recentCount = Math.max(1, Math.min(20, Math.floor(prices.length * 0.15)));
    const recentVolumes = prices.slice(-recentCount).filter(p => p.volume > 0).map(p => p.volume);
    const recentAvgVol = recentVolumes.length > 0
      ? recentVolumes.reduce((a, b) => a + b, 0) / recentVolumes.length
      : 0;

    if (fullAvgVol > 0) {
      const volRatio = recentAvgVol / fullAvgVol;
      if      (volRatio >= 1.2) volumeScore = 15;
      else if (volRatio >= 1.0) volumeScore = 12;
      else if (volRatio >= 0.8) volumeScore = 8;
      else if (volRatio >= 0.6) volumeScore = 4;
      else                      volumeScore = 0;
    }
  }

  // ── COMPOSITE SCORE ───────────────────────────────────────────────────────
  const overallScore = trendScore + momentumScore + pricePositionScore + riskScore + volumeScore;

  // Confidence: based on data quantity (more bars = more confidence)
  const barCount = prices.length;
  const rawConfidence = Math.min(100, (barCount / 250) * 100); // 250 bars ~ 1 trading year = 100%
  const confidence = Math.round(rawConfidence);

  return {
    overallScore,
    trendScore,
    momentumScore,
    pricePositionScore,
    riskScore,
    volumeScore,
    trendLabel,
    momentumLabel,
    riskLevel,
    volatilityLabel,
    confidence,
    dailyVolatility,
  };
}
