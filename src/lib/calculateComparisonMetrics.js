/**
 * Calculates extended comparison metrics for a price array.
 * All outputs are deterministic JavaScript calculations from real data.
 * Safe against division-by-zero and null/undefined values.
 */

export function calculateComparisonMetrics(prices) {
  if (!prices || prices.length < 2) {
    return {
      percentReturn: 0,
      absoluteChange: 0,
      periodHigh: null,
      periodLow: null,
      averageVolume: 0,
      volatilityLabel: 'N/A',
      dailyVolatility: 0,
      maxDrawdown: 0,
    };
  }

  const firstClose = prices[0]?.close ?? 0;
  const lastClose  = prices[prices.length - 1]?.close ?? 0;

  const percentReturn  = firstClose !== 0 ? ((lastClose - firstClose) / firstClose) * 100 : 0;
  const absoluteChange = lastClose - firstClose;
  const periodHigh     = Math.max(...prices.map(p => p.high || p.close || 0));
  const periodLow      = Math.min(...prices.map(p => p.low  || p.close || Infinity).filter(v => v !== Infinity));
  const volumes        = prices.map(p => p.volume || 0).filter(v => v > 0);
  const averageVolume  = volumes.length > 0 ? volumes.reduce((a, b) => a + b, 0) / volumes.length : 0;

  // Daily volatility (std dev of daily % changes)
  const dailyChanges = [];
  for (let i = 1; i < prices.length; i++) {
    const prev = prices[i - 1]?.close;
    const curr = prices[i]?.close;
    if (prev && prev !== 0) dailyChanges.push(((curr - prev) / prev) * 100);
  }

  let dailyVolatility = 0;
  if (dailyChanges.length > 1) {
    const mean = dailyChanges.reduce((a, b) => a + b, 0) / dailyChanges.length;
    const variance = dailyChanges.reduce((a, v) => a + Math.pow(v - mean, 2), 0) / dailyChanges.length;
    dailyVolatility = Math.sqrt(variance);
  }

  const volatilityLabel =
    dailyVolatility < 1   ? 'Low' :
    dailyVolatility < 3   ? 'Moderate' :
    dailyVolatility < 5   ? 'High' : 'Very High';

  // Maximum drawdown: largest peak-to-trough decline over the period
  let maxDrawdown = 0;
  let peak = prices[0]?.close ?? 0;
  for (const p of prices) {
    const c = p.close ?? 0;
    if (c > peak) peak = c;
    if (peak !== 0) {
      const dd = ((c - peak) / peak) * 100;
      if (dd < maxDrawdown) maxDrawdown = dd;
    }
  }

  return {
    percentReturn,
    absoluteChange,
    periodHigh,
    periodLow,
    averageVolume,
    volatilityLabel,
    dailyVolatility,
    maxDrawdown,
  };
}

/**
 * Normalizes a price array to a starting value of 100.
 * Returns array of { time, value } suitable for a line series.
 */
export function normalizeToBase100(prices) {
  if (!prices || prices.length === 0) return [];
  const firstClose = prices[0]?.close;
  if (!firstClose || firstClose === 0) return [];

  return prices.map(p => ({
    time: p.date,
    value: parseFloat(((p.close / firstClose) * 100).toFixed(4)),
  }));
}

/**
 * Filter a full price array to a given range string
 * using the last available date as the reference point.
 */
export function filterByRange(prices, range) {
  if (!prices || prices.length === 0) return [];
  if (range === 'MAX') return prices;

  const latestDateStr = prices[prices.length - 1]?.date;
  const baseDate = latestDateStr ? new Date(latestDateStr) : new Date();
  const startDate = new Date(baseDate);

  switch (range) {
    case '1M': startDate.setMonth(startDate.getMonth() - 1);      break;
    case '6M': startDate.setMonth(startDate.getMonth() - 6);      break;
    case '1Y': startDate.setFullYear(startDate.getFullYear() - 1); break;
    case '5Y': startDate.setFullYear(startDate.getFullYear() - 5); break;
    default:   return prices;
  }

  return prices.filter(p => p.date && new Date(p.date) >= startDate);
}
