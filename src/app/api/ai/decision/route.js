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
      recentPrices,
      scoreData,
      aiAnalysis
    } = body;

    // Validate request inputs
    if (!symbol || !companyName) {
      return NextResponse.json(
        {
          success: false,
          error: "Selected company details are required for AI decision"
        },
        { status: 400 }
      );
    }

    // Format historical prices list safely
    const pricesStr = Array.isArray(recentPrices)
      ? recentPrices.map(p => `${p.date}: Close=${p.close}, Vol=${p.volume || 'N/A'}`).join('\n')
      : 'No recent price logs supplied';

    // Format scorecard safely
    const scoreStr = scoreData ? `
Existing Stock Score: ${scoreData.overallScore}/100
Trend Classification: ${scoreData.trendClassification || 'N/A'}
Momentum Classification: ${scoreData.momentumClassification || 'N/A'}
Risk Classification: ${scoreData.riskClassification || 'N/A'}
Volatility Classification: ${scoreData.volatilityClassification || 'N/A'}
Key Strengths: ${Array.isArray(scoreData.strengths) ? scoreData.strengths.join(', ') : 'None'}
Key Risks: ${Array.isArray(scoreData.risks) ? scoreData.risks.join(', ') : 'None'}
` : 'No scorecard data supplied';

    // Format previous AI analysis safely
    const aiAnalysisStr = aiAnalysis ? `
Trend Summary: ${aiAnalysis.trendSummary || 'N/A'}
Momentum: ${aiAnalysis.momentum || 'N/A'}
Volatility / Risk: ${aiAnalysis.volatilityRisk || 'N/A'}
Price Position: ${aiAnalysis.pricePosition || 'N/A'}
Volume Observation: ${aiAnalysis.volumeObservation || 'N/A'}
Key Takeaway: ${aiAnalysis.keyTakeaway || 'N/A'}
` : 'No prior AI market analysis supplied';

    const systemPrompt = `You are a strict institutional financial investment decision system. 
You must analyze the provided factual market evidence, stock score metrics, and market analyses, and make a binary INVEST or PASS decision.
Return a structured JSON output exactly matching this schema:
{
  "decision": "INVEST" | "PASS", // Must be exactly INVEST or PASS. Do not return HOLD, WATCH, or any other option.
  "confidence": 82, // An integer between 0 and 100 capturing the confidence of your classification based purely on evidence provided
  "reasons": [ // Exactly 3 distinct, concise string reasons evaluating the strongest positive and negative aspects from the provided data.
    "Reason 1 here...",
    "Reason 2 here...",
    "Reason 3 here..."
  ],
  "mainRisk": "A clear description of the most prominent risk from the supplied data.",
  "investorProfile": "A concise description of the type of investor this security may suit based on the volatility and momentum."
}

Rules:
1. Base your decision ONLY on the supplied numbers and analysis. Do not invent financial data or use unsupplied real-world info (like external news or unseen corporate earnings).
2. Weigh strengths against risks realistically.
3. Decision must be strictly INVEST or PASS.
4. Confidence must not be described as probability of profit. It represents your confidence in your classification based strictly on the metrics.
5. Avoid promotional language or guaranteeing future returns.
6. Provide exactly ONE JSON object as output and nothing else.`;

    const userPrompt = `Asset: ${companyName} (${symbol})
Time Period Range: ${selectedRange || 'N/A'}
Latest Close Price: ${latestClose || 'N/A'}
Absolute Period Change: ${absoluteChange || '0'}
Percentage Period Return: ${percentageChange || '0'}%
High over Period: ${periodHigh || 'N/A'}
Low over Period: ${periodLow || 'N/A'}
Average Daily Volume: ${averageVolume || 'N/A'}

--- Scorecard Information ---
${scoreStr}

--- Market Analysis Context ---
${aiAnalysisStr}

--- Recent Daily Logs (oldest to newest) ---
${pricesStr}

Provide your single binary INVEST/PASS JSON response now.`;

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
      console.error("Groq decision error:", await response.text());
      return NextResponse.json(
        { success: false, error: "Failed upstream completion request from intelligence partner." },
        { status: 502 }
      );
    }

    const payload = await response.json();
    const messageContent = payload?.choices?.[0]?.message?.content;

    if (!messageContent) {
      return NextResponse.json(
        { success: false, error: "Empty intelligence response parsed from upstream partner." },
        { status: 502 }
      );
    }

    try {
      const parsedDecision = JSON.parse(messageContent);
      
      // Validate schema exactly
      if (parsedDecision.decision !== 'INVEST' && parsedDecision.decision !== 'PASS') {
        throw new Error("Invalid decision output, generated: " + parsedDecision.decision);
      }
      
      if (!Array.isArray(parsedDecision.reasons) || parsedDecision.reasons.length !== 3) {
        throw new Error("Invalid reasons array, must be length 3");
      }
      
      if (typeof parsedDecision.confidence !== 'number') {
        throw new Error("Confidence must be a number");
      }

      return NextResponse.json({
        success: true,
        decision: parsedDecision
      });
    } catch (parseError) {
      console.error("Failed to parse/validate JSON decision payload:", messageContent, parseError.message);
      return NextResponse.json(
        {
          success: false,
          error: "Internal error parsing structured response payload."
        },
        { status: 502 }
      );
    }

  } catch (error) {
    console.error("AI Decision Route Error:", error);
    return NextResponse.json(
      {
        success: false,
        error: "Internal Server Error during decision request"
      },
      { status: 500 }
    );
  }
}
