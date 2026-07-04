import { NextResponse } from 'next/server';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get('q');
    const trimmedQuery = q ? q.trim() : '';

    // Validate q
    if (!trimmedQuery) {
      return NextResponse.json(
        {
          success: false,
          error: "Company query is required"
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

    // Normalize query
    const queryUpper = trimmedQuery.toUpperCase();
    const isLikelyTicker = /^[A-Z0-9.\-]{1,8}$/.test(queryUpper);

    // Call FMP stable search-name endpoint
    const searchUrl = `https://financialmodelingprep.com/stable/search-name?query=${encodeURIComponent(trimmedQuery)}&limit=10&apikey=${apiKey}`;
    
    let rawData = [];
    
    try {
      const responses = await Promise.all([
        fetch(searchUrl),
        // If it looks like a symbol, explicitly fetch its profile to guarantee it's included using the stable API endpoint
        isLikelyTicker
          ? fetch(`https://financialmodelingprep.com/stable/profile?symbol=${encodeURIComponent(queryUpper)}&apikey=${apiKey}`)
          : Promise.resolve(null)
      ]);

      const [searchRes, profileRes] = responses;

      if (!searchRes.ok) {
        return NextResponse.json(
          { success: false, error: "Failed response from upstream company search provider" },
          { status: 502 }
        );
      }
      
      const searchData = await searchRes.json();
      if (!Array.isArray(searchData)) {
        return NextResponse.json(
          { success: false, error: "Invalid data format received from intelligence provider" },
          { status: 502 }
        );
      }
      
      rawData = [...searchData];

      if (profileRes && profileRes.ok) {
        const profileData = await profileRes.json();
        // Profile endpoint returns an array of matched profiles
        if (Array.isArray(profileData) && profileData.length > 0) {
          // Normalize profile fields to match search results format broadly before parsing
          profileData.forEach(p => {
            rawData.push({
              name: p.companyName,
              symbol: p.symbol,
              stockExchange: p.exchangeShortName || p.exchange,
              currency: p.currency,
              country: p.country
            });
          });
        }
      }
      
      // Deduplicate by symbol
      const seen = new Set();
      rawData = rawData.filter(item => {
        if (!item.symbol) return false;
        if (seen.has(item.symbol)) return false;
        seen.add(item.symbol);
        return true;
      });

    } catch (err) {
      return NextResponse.json(
        { success: false, error: "Failed to fetch from intelligence provider" },
        { status: 502 }
      );
    }

    // Normalize result shape
    const results = rawData.map(item => {
      const companyName = item.name || item.companyName || null;
      const symbol = item.symbol || null;
      const exchange = item.stockExchange || item.exchangeFullName || item.exchange || null;
      const currency = item.currency || null;
      const country = item.country || null;

      return {
        name: companyName,
        symbol: symbol,
        exchange: exchange,
        currency: currency,
        country: country
      };
    });

    // Precompute the normalised query for comparison (already computed above)
    // Major exchanges that generally have usable EOD history
    const MAJOR_EXCHANGES = new Set([
      'NASDAQ',
      'NASDAQ GLOBAL SELECT',
      'NYSE',
      'NYSE AMERICAN',
      'NYSE ARCA',
      'NEW YORK STOCK EXCHANGE',
      'CBOE',
      'LSE',
      'LONDON STOCK EXCHANGE',
      'TSX',
      'ASX',
    ]);

    // Exchange/type strings that indicate deprioritised listings
    const DEPRIORITISED_KEYWORDS = [
      'OTC', 'PINK', 'WARRANT', 'ETF', 'FUND', 'TRUST',
      'PREFERRED', 'RIGHT', 'UNIT', 'NOTE', 'BOND',
    ];

    function rankResult(r) {
      const sym      = (r.symbol  || '').toUpperCase();
      const name     = (r.name    || '').toUpperCase();
      const exch     = (r.exchange || '').toUpperCase();
      const currency = (r.currency || '').toUpperCase();

      let score = 0;

      // 1. Exact ticker match — highest priority
      if (sym === queryUpper) score += 1000;

      // 2. Ticker starts with query (e.g. MSFT when query is "MSF")
      if (sym.startsWith(queryUpper)) score += 400;

      // 3. Name starts with query
      if (name.startsWith(queryUpper)) score += 200;

      // 4. Name contains query
      if (name.includes(queryUpper)) score += 50;

      // 5. Major exchange bonus
      const isOnMajorExchange = [...MAJOR_EXCHANGES].some(ex => exch.includes(ex));
      if (isOnMajorExchange) score += 100;

      // 6. USD currency bonus (most liquid, most likely to have EOD data)
      if (currency === 'USD') score += 40;

      // 7. Deprioritise OTC / warrants / ETFs / funds / preferred
      const isDeprioritised = DEPRIORITISED_KEYWORDS.some(kw => exch.includes(kw));
      if (isDeprioritised) score -= 300;

      // 8. Penalise symbols that contain dots (foreign ADR suffixes: AAPL.MX, AAPL.DE)
      if (sym.includes('.')) score -= 150;

      return score;
    }

    results.sort((a, b) => rankResult(b) - rankResult(a));
    // ────────────────────────────────────────────────────────────────────────

    console.log("SEARCH QUERY:", queryUpper);
    console.log("SEARCH RESULTS:", results.map(r => r.symbol));

    return NextResponse.json({
      success: true,
      query: trimmedQuery,
      count: results.length,
      results: results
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

