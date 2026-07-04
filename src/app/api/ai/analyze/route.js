import { NextResponse } from 'next/server';

export async function POST(request) {
  try {
    const apiKey = process.env.GROQ_API_KEY;

    if (!apiKey || apiKey.trim() === '') {
      return NextResponse.json(
        {
          success: false,
          error: "Server configuration error: GROQ API key is missing. Please configure GROQ_API_KEY in .env.local"
        },
        { status: 500 }
      );
    }

    const body = await request.json();
    const {
      companyName,
      symbol,
      selectedRange,
      latestClose,
      absoluteChange,
      percentageChange,
      periodHigh,
      periodLow,
      averageVolume,
      recentPrices
    } = body;

    // Validate request inputs
    if (!symbol || !companyName) {
      return NextResponse.json(
        {
          success: false,
          error: "Selected company details are required for AI analysis"
        },
        { status: 400 }
      );
    }

    // Format historical prices list
    const pricesStr = Array.isArray(recentPrices)
      ? recentPrices.map(p => `${p.date}: Close=${p.close}, Vol=${p.volume || 'N/A'}`).join('\n')
      : 'No recent price logs supplied';

    const systemPrompt = `You are an institutional financial analyst. Write a concise, serious research-style stock analysis based ONLY on the provided market data.
Return the analysis in a structured JSON format matching this schema:
{
  "trendSummary": "Clean and concise summary of the asset's price direction during the timeframe.",
  "momentum": "Observation of price trend acceleration, deceleration, or consolidation.",
  "volatilityRisk": "Assessment of price variance, risk factors, or historical swings.",
  "pricePosition": "Evaluation of where the latest close stands in relation to the period high/low range.",
  "volumeObservation": "Interpretation of recent trade volume patterns and potential support/resistance correlation.",
  "keyTakeaway": "Practical summary of the chart overview for educational research."
}

Rules:
1. Rely ONLY on the supplied numbers. Do not state or imply you have access to live web data, current news, or other periods.
2. Avoid direct buy/sell ratings or investment/financial advice. Focus purely on technical and volume trends.
3. Never promise or guarantee future price predictions.
4. Keep sections concise (maximum 3 sentences per field).
5. Output ONLY the valid JSON structure.`;

    const userPrompt = `Asset: ${companyName} (${symbol})
Time Period Range: ${selectedRange || 'N/A'}
Latest Close Price: ${latestClose || 'N/A'}
Absolute Period Change: ${absoluteChange || '0'}
Percentage Period Return: ${percentageChange || '0'}%
High over Period: ${periodHigh || 'N/A'}
Low over Period: ${periodLow || 'N/A'}
Average Daily Volume: ${averageVolume || 'N/A'}

Recent subset of daily closing logs (oldest to newest):
${pricesStr}`;

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey.trim()}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ],
        response_format: { type: "json_object" },
        temperature: 0.1,
        max_tokens: 1500
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Groq API error response:", errorText);
      return NextResponse.json(
        {
          success: false,
          error: "Failed upstream completion request from intelligence partner. Status: " + response.status
        },
        { status: 502 }
      );
    }

    const payload = await response.json();
    const messageContent = payload?.choices?.[0]?.message?.content;

    if (!messageContent) {
      return NextResponse.json(
        {
          success: false,
          error: "Empty intelligence response parsed from upstream partner."
        },
        { status: 502 }
      );
    }

    try {
      const parsedAnalysis = JSON.parse(messageContent);
      return NextResponse.json({
        success: true,
        analysis: parsedAnalysis
      });
    } catch (parseError) {
      console.error("Failed to parse JSON response content:", messageContent);
      return NextResponse.json(
        {
          success: false,
          error: "Internal error parsing structured response payload."
        },
        { status: 502 }
      );
    }

  } catch (error) {
    console.error("AI Route Error:", error);
    return NextResponse.json(
      {
        success: false,
        error: "Internal Server Error during analysis request"
      },
      { status: 500 }
    );
  }
}
