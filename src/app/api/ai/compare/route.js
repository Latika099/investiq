import { NextResponse } from 'next/server';
import { getAnalyticalModel } from '@/lib/ai/groqModel';
import { comparePrompt } from '@/lib/ai/prompts';
import { parseJsonSafely } from '@/lib/ai/parsers';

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

    try {
      const model = getAnalyticalModel();
      const chain = comparePrompt.pipe(model).pipe(parseJsonSafely);
      
      const parsed = await chain.invoke({
        selectedRange: selectedRange || 'N/A',
        stockAName: stockA.name,
        stockASymbol: stockA.symbol,
        stockAReturn: stockA.percentReturn?.toFixed(2) ?? 'N/A',
        stockAAbsoluteChange: stockA.absoluteChange?.toFixed(2) ?? 'N/A',
        stockAPeriodHigh: stockA.periodHigh?.toFixed(2) ?? 'N/A',
        stockAPeriodLow: stockA.periodLow?.toFixed(2) ?? 'N/A',
        stockAAverageVolume: Math.round(stockA.averageVolume || 0).toLocaleString(),
        stockAVolatilityLabel: stockA.volatilityLabel ?? 'N/A',
        stockADailyVolatility: stockA.dailyVolatility?.toFixed(2) ?? 'N/A',
        stockAMaxDrawdown: stockA.maxDrawdown?.toFixed(2) ?? 'N/A',
        stockAOverallScore: stockA.overallScore ?? 'N/A',
        stockATrendLabel: stockA.trendLabel ?? 'N/A',
        stockAMomentumLabel: stockA.momentumLabel ?? 'N/A',
        
        stockBName: stockB.name,
        stockBSymbol: stockB.symbol,
        stockBReturn: stockB.percentReturn?.toFixed(2) ?? 'N/A',
        stockBAbsoluteChange: stockB.absoluteChange?.toFixed(2) ?? 'N/A',
        stockBPeriodHigh: stockB.periodHigh?.toFixed(2) ?? 'N/A',
        stockBPeriodLow: stockB.periodLow?.toFixed(2) ?? 'N/A',
        stockBAverageVolume: Math.round(stockB.averageVolume || 0).toLocaleString(),
        stockBVolatilityLabel: stockB.volatilityLabel ?? 'N/A',
        stockBDailyVolatility: stockB.dailyVolatility?.toFixed(2) ?? 'N/A',
        stockBMaxDrawdown: stockB.maxDrawdown?.toFixed(2) ?? 'N/A',
        stockBOverallScore: stockB.overallScore ?? 'N/A',
        stockBTrendLabel: stockB.trendLabel ?? 'N/A',
        stockBMomentumLabel: stockB.momentumLabel ?? 'N/A',
      });
      
      return NextResponse.json({ success: true, comparison: parsed });
    } catch (llmError) {
      console.error('Failed to parse structured AI comparison response or upstream failed:', llmError);
      return NextResponse.json(
        { success: false, error: 'Failed to parse structured AI comparison response or upstream failed.' },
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
