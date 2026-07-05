import { NextResponse } from 'next/server';

// ─── Constants ───────────────────────────────────────────────────────────────

// Major exchanges that FMP is known to carry usable EOD history for
const MAJOR_EXCHANGES = new Set([
  'NASDAQ',
  'NASDAQ GLOBAL SELECT',
  'NASDAQ CAPITAL MARKET',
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

// Exchange / instrument-type keywords that indicate de-prioritised listings
const DEPRIORITISED_EXCHANGE_KEYWORDS = [
  'OTC', 'PINK', 'WARRANT', 'ETF', 'FUND', 'TRUST',
  'PREFERRED', 'RIGHT', 'UNIT', 'NOTE', 'BOND', 'INTERNATIONAL ORDER BOOK',
];

// Company-name keywords that strongly suggest non-equity instruments
const DEPRIORITISED_NAME_KEYWORDS = [
  'ETF', 'FUND', 'TRUST', 'WARRANT', 'PREFERRED', 'NOTE',
  'BOND', 'LEVERAGED', 'INVERSE', 'ULTRA',
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Returns true when the query looks like a ticker symbol:
 *   – ≤ 7 characters, only uppercase letters / digits / dot / hyphen
 *   – contains no spaces
 */
function isTickerLike(upper) {
  return /^[A-Z0-9.\-]{1,7}$/.test(upper);
}

/**
 * Normalise "Tata Consultancy Services Limited" → "TATA CONSULTANCY SERVICES LIMITED"
 * and strip common legal suffixes for fuzzy matching.
 */
function normaliseName(name) {
  return (name || '')
    .toUpperCase()
    .replace(/\b(LIMITED|LTD|INCORPORATED|INC|CORPORATION|CORP|PLC|SA|AG|NV|SE)\b\.?/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// ─── Route handler ───────────────────────────────────────────────────────────

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get('q');
    const trimmedQuery = q ? q.trim() : '';

    if (!trimmedQuery) {
      return NextResponse.json(
        { success: false, error: 'Company query is required' },
        { status: 400 }
      );
    }

    const apiKey = process.env.FMP_API_KEY;
    if (!apiKey || apiKey === 'PASTE_YOUR_KEY_HERE') {
      return NextResponse.json(
        { success: false, error: 'Server configuration error: FMP API key is missing' },
        { status: 500 }
      );
    }

    const queryUpper = trimmedQuery.toUpperCase();
    const queryNorm  = normaliseName(trimmedQuery);    // for name comparisons
    const tickerLike = isTickerLike(queryUpper) && !trimmedQuery.includes(' ');

    // ── Fetch from FMP ───────────────────────────────────────────────────────
    // Always fetch up to 15 candidates so the client has enough options.
    const searchUrl =
      `https://financialmodelingprep.com/stable/search-name?query=${encodeURIComponent(trimmedQuery)}&limit=15&apikey=${apiKey}`;

    let rawData = [];

    try {
      const fetchPromises = [fetch(searchUrl)];

      // When query looks like a ticker, also pull its profile directly so it is
      // guaranteed to be present even if the name search misses it.
      if (tickerLike) {
        fetchPromises.push(
          fetch(`https://financialmodelingprep.com/stable/profile?symbol=${encodeURIComponent(queryUpper)}&apikey=${apiKey}`)
        );
      }

      const responses = await Promise.all(fetchPromises);
      const [searchRes, profileRes] = responses;

      if (!searchRes.ok) {
        return NextResponse.json(
          { success: false, error: 'Failed response from upstream company search provider' },
          { status: 502 }
        );
      }

      const searchData = await searchRes.json();
      if (!Array.isArray(searchData)) {
        return NextResponse.json(
          { success: false, error: 'Invalid data format received from intelligence provider' },
          { status: 502 }
        );
      }

      rawData = [...searchData];

      if (profileRes && profileRes.ok) {
        const profileData = await profileRes.json();
        if (Array.isArray(profileData) && profileData.length > 0) {
          profileData.forEach(p => {
            rawData.push({
              name:          p.companyName,
              symbol:        p.symbol,
              stockExchange: p.exchangeShortName || p.exchange,
              currency:      p.currency,
              country:       p.country,
              type:          p.type || null,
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
        { success: false, error: 'Failed to fetch from intelligence provider' },
        { status: 502 }
      );
    }

    // ── Normalise result shape ────────────────────────────────────────────────
    const results = rawData.map(item => ({
      name:     item.name     || item.companyName  || null,
      symbol:   item.symbol                        || null,
      exchange: item.stockExchange || item.exchangeFullName || item.exchange || null,
      currency: item.currency                      || null,
      country:  item.country                       || null,
      type:     item.type                          || null,
    }));

    // ── Ranking ───────────────────────────────────────────────────────────────
    function rankResult(r) {
      const sym      = (r.symbol   || '').toUpperCase();
      const rawName  = r.name      || '';
      const nameNorm = normaliseName(rawName);
      const exch     = (r.exchange || '').toUpperCase();
      const currency = (r.currency || '').toUpperCase();

      let score  = 0;
      const reasons = []; // dev-only explanation

      // ── Name-match signals ───────────────────────────────────────────────
      // For NAME queries: name match is the primary discriminator.
      // For TICKER queries: name match is only a small secondary signal —
      //   we must not let a company whose name *contains* the ticker string
      //   (e.g. "TCS Group Holding") outrank the actual ticker holder.
      if (!tickerLike) {
        // ── Name-query mode ──────────────────────────────────────────────
        if (nameNorm === queryNorm) {
          score += 2000;
          reasons.push('exact-name');
        } else if (nameNorm.startsWith(queryNorm)) {
          score += 1000;
          reasons.push('name-starts-with');
        } else {
          const words = queryNorm.split(/\s+/).filter(Boolean);
          if (words.length > 1 && words.every(w => nameNorm.includes(w))) {
            score += 600;
            reasons.push('all-words-in-name');
          } else if (words.some(w => w.length > 2 && nameNorm.includes(w))) {
            score += 150;
            reasons.push('some-words-in-name');
          }
        }
        // For name queries a ticker match is a modest secondary signal
        if (sym === queryUpper) {
          score += 200;
          reasons.push('ticker=query(name-mode)');
        }
      } else {
        // ── Ticker-query mode ────────────────────────────────────────────
        // Name match is a small tiebreaker only — ticker match dominates.
        // "TCS Group Holding" must NOT outscore "The Container Store" (TCS)
        // just because the name starts with the ticker string.
        if (nameNorm === queryNorm) {
          score += 80;
          reasons.push('exact-name(ticker-mode)');
        } else if (nameNorm.includes(queryNorm)) {
          score += 30;
          reasons.push('name-contains(ticker-mode)');
        }

        // Exact ticker match is the primary signal.
        if (sym === queryUpper) {
          score += 1200;
          reasons.push('exact-ticker');
        } else if (sym.startsWith(queryUpper)) {
          score += 300;
          reasons.push('ticker-starts-with');
        }
      }

      // ── Exchange quality ─────────────────────────────────────────────────
      const isOnMajor = [...MAJOR_EXCHANGES].some(ex => exch.includes(ex));
      if (isOnMajor) { score += 100; reasons.push('major-exchange'); }

      if (currency === 'USD') { score += 40; reasons.push('usd'); }

      // ── De-prioritise signals ────────────────────────────────────────────
      const isExchBad = DEPRIORITISED_EXCHANGE_KEYWORDS.some(kw => exch.includes(kw));
      if (isExchBad) { score -= 300; reasons.push('bad-exchange'); }

      const isNameBad = DEPRIORITISED_NAME_KEYWORDS.some(kw => nameNorm.includes(kw));
      if (isNameBad) { score -= 200; reasons.push('bad-name'); }

      // Dot-suffix symbols are alternative/regional listings; apply a small
      // penalty so the primary listing (if present) comes first, but do NOT
      // use a massive penalty that would push them below unrelated results.
      if (sym.includes('.')) { score -= 30; reasons.push('has-dot'); }

      return { score, reasons };
    }

    const scored = results.map(r => {
      const { score, reasons } = rankResult(r);
      return { ...r, _score: score, _reasons: reasons };
    });

    scored.sort((a, b) => b._score - a._score);

    // ── Diagnostic logging (dev only) ────────────────────────────────────────
    if (process.env.NODE_ENV !== 'production') {
      console.log(`\n[search] ─── query: "${trimmedQuery}" (tickerLike=${tickerLike}) ───`);
      scored.forEach(r => {
        console.log(
          `  score=${String(r._score).padStart(5)} | ${(r.symbol || '').padEnd(12)} | ` +
          `${(r.name || '').substring(0, 40).padEnd(40)} | ` +
          `${(r.exchange || '').padEnd(30)} | ` +
          `country=${r.country || '?'} type=${r.type || '?'} | ` +
          `[${r._reasons.join(', ')}]`
        );
      });
    }

    // Strip internal scoring fields before returning
    const cleanResults = scored.map(({ _score, _reasons, ...rest }) => rest);

    return NextResponse.json({
      success: true,
      query:   trimmedQuery,
      count:   cleanResults.length,
      results: cleanResults,
    });

  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Internal Server Error' },
      { status: 500 }
    );
  }
}
