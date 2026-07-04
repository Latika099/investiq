import { NextResponse } from 'next/server';
import { getAnalyticalModel } from '@/lib/ai/groqModel';
import { decisionPrompt } from '@/lib/ai/prompts';
import { parseJsonSafely } from '@/lib/ai/parsers';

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

    try {
      const model = getAnalyticalModel();
      const chain = decisionPrompt.pipe(model).pipe(parseJsonSafely);
      
      const parsedDecision = await chain.invoke({
        companyName,
        symbol,
        selectedRange: selectedRange || 'N/A',
        latestClose: latestClose || 'N/A',
        absoluteChange: absoluteChange || '0',
        percentageChange: percentageChange || '0',
        periodHigh: periodHigh || 'N/A',
        periodLow: periodLow || 'N/A',
        averageVolume: averageVolume || 'N/A',
        scoreStr,
        aiAnalysisStr,
        pricesStr
      });
      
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
    } catch (llmError) {
      console.error("Failed to parse/validate JSON decision payload or upstream failed:", llmError);
      return NextResponse.json(
        {
          success: false,
          error: "Internal error parsing structured response payload or upstream failed."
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
