const http = require('http');

const data = JSON.stringify({
  companyName: "Apple Inc.",
  symbol: "AAPL",
  selectedRange: "1Y",
  latestClose: 180,
  absoluteChange: 10,
  percentageChange: 5.5,
  periodHigh: 195,
  periodLow: 160,
  averageVolume: 50000000,
  recentPrices: [
    { date: "2023-01-01", close: 170, volume: 40000000 },
    { date: "2023-01-02", close: 180, volume: 50000000 }
  ],
  scoreData: {
    overallScore: 75,
    trendClassification: "Bullish",
    momentumClassification: "Strong",
    riskClassification: "Moderate",
    volatilityClassification: "Low",
    strengths: ["Strong Momentum"],
    risks: ["High Valuation"]
  },
  aiAnalysis: null
});

const options = {
  hostname: 'localhost',
  port: 3000,
  path: '/api/ai/decision',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(data)
  }
};

const req = http.request(options, res => {
  let body = '';
  res.on('data', d => { body += d; });
  res.on('end', () => { console.log('RESPONSE:', body); });
});

req.on('error', e => {
  console.error(e);
});

req.write(data);
req.end();
