import { NextResponse } from 'next/server';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const symbol = searchParams.get('symbol');
    const from = searchParams.get('from');
    const to = searchParams.get('to');

    const trimmedSymbol = symbol ? symbol.trim() : '';

    // Validate symbol parameter
    if (!trimmedSymbol) {
      return NextResponse.json(
        {
          success: false,
          error: "Stock symbol is required"
        },
        { status: 400 }
      );
    }

    const apiKey = process.env.FMP_API_KEY;

    // Check for missing FMP_API_KEY
    if (!apiKey || apiKey === 'PASTE_YOUR_KEY_HERE') {
      return NextResponse.json(
        {
          success: false,
          error: "Server configuration error: FMP API key is missing"
        },
        { status: 500 }
      );
    }

    // Call the FMP stable historical-price-eod/full endpoint
    let url = `https://financialmodelingprep.com/stable/historical-price-eod/full?symbol=${encodeURIComponent(trimmedSymbol)}`;
    if (from && from.trim()) {
      url += `&from=${encodeURIComponent(from.trim())}`;
    }
    if (to && to.trim()) {
      url += `&to=${encodeURIComponent(to.trim())}`;
    }
    url += `&apikey=${apiKey}`;

    const response = await fetch(url);
    if (!response.ok) {
      return NextResponse.json(
        {
          success: false,
          error: "Failed response from upstream historical market data provider"
        },
        { status: 502 }
      );
    }

    const data = await response.json();
    console.log("DEBUG: Upstream response data structure sample:", JSON.stringify(Array.isArray(data) ? data.slice(0, 2) : data));

    // Validate structured historical array from response
    if (!Array.isArray(data)) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid or empty market data returned from upstream provider"
        },
        { status: 502 }
      );
    }

    // Normalize each historical record, handling missing fields safely
    const normalizedPrices = data.map(item => {
      return {
        date: item.date || null,
        open: typeof item.open === 'number' ? item.open : null,
        high: typeof item.high === 'number' ? item.high : null,
        low: typeof item.low === 'number' ? item.low : null,
        close: typeof item.close === 'number' ? item.close : null,
        volume: typeof item.volume === 'number' ? item.volume : null
      };
    });

    // Sort ascending by date (oldest to newest)
    normalizedPrices.sort((a, b) => {
      if (!a.date) return 1;
      if (!b.date) return -1;
      return new Date(a.date) - new Date(b.date);
    });

    return NextResponse.json({
      success: true,
      symbol: trimmedSymbol,
      count: normalizedPrices.length,
      prices: normalizedPrices
    });

  } catch (error) {
    // Return standard HTTP 500 for unexpected exceptions, keeping secrets hidden
    return NextResponse.json(
      {
        success: false,
        error: "Internal Server Error"
      },
      { status: 500 }
    );
  }
}
