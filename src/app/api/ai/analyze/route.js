import { NextResponse } from 'next/server';
import { getAnalyticalModel } from '@/lib/ai/groqModel';
import { marketAnalysisPrompt } from '@/lib/ai/prompts';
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
    try {
      const model = getAnalyticalModel();
      const chain = marketAnalysisPrompt.pipe(model).pipe(parseJsonSafely);
      
      const parsedAnalysis = await chain.invoke({
        companyName,
        symbol,
        selectedRange: selectedRange || 'N/A',
        latestClose: latestClose || 'N/A',
        absoluteChange: absoluteChange || '0',
        percentageChange: percentageChange || '0',
        periodHigh: periodHigh || 'N/A',
        periodLow: periodLow || 'N/A',
        averageVolume: averageVolume || 'N/A',
        volatilityClassification: 'N/A', // Not passed in this payload, but schema handles it
        momentumClassification: 'N/A', // Not passed in this payload, but schema handles it
        pricesStr
      });

      return NextResponse.json({
        success: true,
        analysis: parsedAnalysis
      });
    } catch (llmError) {
      console.error("Failed to parse JSON response content or upstream error:", llmError);
      return NextResponse.json(
        {
          success: false,
          error: "Internal error parsing structured response payload or upstream API failed."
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
