import { NextResponse } from 'next/server';

export async function POST(request) {
  try {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey || apiKey.trim() === '') {
      return NextResponse.json(
        { success: false, error: 'GROQ_API_KEY is not configured on the server.' },
        { status: 500 }
      );
    }

    const body = await request.json();
    const { stockA, stockB, selectedRange } = body;

    if (!stockA?.symbol || !stockB?.symbol) {
      return NextResponse.json(
        { success: false, error: 'Both stock A and stock B details are required.' },
        { status: 400 }
      );
    }

    const systemPrompt = `You are an institutional financial analyst. Write a concise comparative market analysis based ONLY on the provided calculated metrics for two stocks.
Return your analysis in this exact JSON structure:
{
  "performanceLeader": "Ticker symbol of the stronger performer during the period, with one-sentence justification.",
  "riskLeader": "Ticker symbol of the stock with better risk profile (lower volatility/drawdown), with one-sentence justification.",
  "momentumLeader": "Ticker symbol with stronger recent momentum, with one-sentence justification.",
  "comparisonSummary": "Two to three sentence overall comparison of the two assets based on the supplied data.",
  "keyTradeoff": "One concise statement describing the key risk-return tradeoff between the two assets."
}

Rules:
1. Use ONLY the supplied numerical data. Do not claim access to real-time data, news, or information outside these metrics.
2. Do not give direct buy/sell instructions. Do not declare a guaranteed winner.
3. Do not invent or estimate additional data points.
4. Keep each field concise: maximum 3 sentences.
5. Output ONLY valid JSON.`;

    const userPrompt = `Comparison Period: ${selectedRange || 'N/A'}

STOCK A — ${stockA.name} (${stockA.symbol})
  Period Return:       ${stockA.percentReturn?.toFixed(2)}%
  Absolute Change:     ${stockA.absoluteChange?.toFixed(2)}
  Period High:         ${stockA.periodHigh?.toFixed(2)}
  Period Low:          ${stockA.periodLow?.toFixed(2)}
  Average Volume:      ${Math.round(stockA.averageVolume || 0).toLocaleString()}
  Volatility:          ${stockA.volatilityLabel} (daily σ ${stockA.dailyVolatility?.toFixed(2)}%)
  Max Drawdown:        ${stockA.maxDrawdown?.toFixed(2)}%
  Scorecard Score:     ${stockA.overallScore}/100 (Trend: ${stockA.trendLabel}, Momentum: ${stockA.momentumLabel})

STOCK B — ${stockB.name} (${stockB.symbol})
  Period Return:       ${stockB.percentReturn?.toFixed(2)}%
  Absolute Change:     ${stockB.absoluteChange?.toFixed(2)}
  Period High:         ${stockB.periodHigh?.toFixed(2)}
  Period Low:          ${stockB.periodLow?.toFixed(2)}
  Average Volume:      ${Math.round(stockB.averageVolume || 0).toLocaleString()}
  Volatility:          ${stockB.volatilityLabel} (daily σ ${stockB.dailyVolatility?.toFixed(2)}%)
  Max Drawdown:        ${stockB.maxDrawdown?.toFixed(2)}%
  Scorecard Score:     ${stockB.overallScore}/100 (Trend: ${stockB.trendLabel}, Momentum: ${stockB.momentumLabel})`;

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user',   content: userPrompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.1,
        max_tokens: 1000,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Groq compare API error:', errorText);
      return NextResponse.json(
        { success: false, error: 'Upstream AI comparison request failed. Status: ' + response.status },
        { status: 502 }
      );
    }

    const payload = await response.json();
    const content = payload?.choices?.[0]?.message?.content;
    if (!content) {
      return NextResponse.json(
        { success: false, error: 'Empty response from AI partner.' },
        { status: 502 }
      );
    }

    try {
      const parsed = JSON.parse(content);
      return NextResponse.json({ success: true, comparison: parsed });
    } catch {
      return NextResponse.json(
        { success: false, error: 'Failed to parse structured AI comparison response.' },
        { status: 502 }
      );
    }

  } catch (err) {
    console.error('AI Compare Route Error:', err);
    return NextResponse.json(
      { success: false, error: 'Internal server error during comparison.' },
      { status: 500 }
    );
  }
}
