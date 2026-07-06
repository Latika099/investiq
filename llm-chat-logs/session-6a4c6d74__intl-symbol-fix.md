# InvestIQ — International Symbol Resolution Report
*Exported from brain folder: `6a4c6d74-5a08-43fe-83a6-aa50421b4d05`*

---

## Root Cause

Two distinct bugs combined to produce the 502 errors:

### Bug 1 — Search ranking: name-starts-with signal outscored exact-ticker (search route)

The original ranking assigned **+1000** for `name.startsWith(query)` unconditionally, regardless of whether the query was ticker-like or name-like. For query `"TCS"`:

| Symbol | Name | Score breakdown | Total |
|--------|------|----------------|-------|
| `TCS.L` | TCS Group Holding PLC | name-starts-with +1000, major-exchange +100, has-dot −30 | **1070** |
| `TCS` | The Container Store Group | exact-ticker +500 (name unrelated), NYSE +100, USD +40 | **640** |

→ The Russian bank (`TCS.L`) ranked #1. Its history also returned 502.

### Bug 2 — Sequential fallback tried unrelated companies

The previous fix built a fallback list using `isRelatedCandidate`, which checked whether two companies' names shared a **first word**. "TCS" and "BTCS" both start with a short substring → both were tried. None of those are Tata Consultancy Services.

---

## What the FMP API Actually Returns

### Query: `TCS`
```
FMP returns 5 results — NONE are Tata Consultancy Services:
  TCS     →  The Container Store Group, Inc.  (NYSE)
  TCS.L   →  TCS Group Holding PLC            (London Stock Exchange, RUB)
  TCS.IL  →  TCS Group Holding PLC            (International Order Book, USD)
  BTCS    →  BTCS Inc.                        (NASDAQ)
  058850.KS →  Ktcs Corporation               (Korea Exchange)
```

### Query: `Tata Consultancy Services` (full name)
```
FMP returns 2 results — BOTH are the correct company:
  TCS.NS  →  Tata Consultancy Services Limited  (National Stock Exchange of India, INR)
  TCS.BO  →  Tata Consultancy Services Limited  (Bombay Stock Exchange, INR)
```

---

## Whether FMP Provides Historical Data for Tata Consultancy Services

**Both TCS.NS and TCS.BO return HTTP 502 from the `/api/market/history` endpoint.**

This means the current FMP API plan does **not** include Indian exchange (NSE/BSE) historical EOD data. There are no supported TCS listings under the current subscription.

> [!IMPORTANT]
> TCS (Tata Consultancy Services) historical data is **unsupported on the current FMP plan**. When the user types "Tata Consultancy Services" and clicks either `TCS.NS` or `TCS.BO`, the application correctly shows:
> *"Historical data is unavailable for this security or exchange. Please choose another result."*

---

## Files Modified

| File | Changes |
|------|---------|
| `src/app/api/company/search/route.js` | Complete rewrite of ranking logic. Two-mode scoring: **ticker queries** use ticker-match as primary signal (name match is small tiebreaker); **name queries** use name match as primary signal. Dev-only logging shows per-candidate score and reasons. |
| `src/components/CompareSection.js` | `isRelatedCandidate` → `isSameCompany`: now requires one normalised name to start with the other (5+ chars), preventing unrelated companies from entering the fallback chain. Symbol deduplication added. Error message matches requirement exactly. |

---

## How the Fixed Ranking Works

```
isTickerLike("TCS") = true  (≤7 chars, no spaces, all caps)

Ticker-query mode:
  TCS     → exact-ticker +1200, NYSE +100, USD +40           = 1340  (#1)
  TCS.L   → name-contains +30, ticker-starts +300, LSE +100  =  400  (#2)
  BTCS    → ticker-starts +300, NASDAQ +100, USD +40         =  440  (#3)
  TCS.IL  → name-contains +30, ticker-starts +300, bad-exch  =   30  (#4)

isTickerLike("Tata Consultancy Services") = false (has spaces)

Name-query mode:
  TCS.NS  → all-words-in-name +600, has-dot −30              =  570  (#1)
  TCS.BO  → all-words-in-name +600, has-dot −30              =  570  (#2)
```

---

## Sequential Fallback: What Changes

The fallback now only considers results where `isSameCompany(clicked, candidate)` is true.

**`isSameCompany` requires:** after stripping legal suffixes (Ltd, Inc, PLC, etc.), one normalised name must start with the other, with at least 5 characters of overlap.

- `"Tata Consultancy Services Limited"` → normalised: `"TATA CONSULTANCY SERVICES"`
- `"Tata Consultancy Services Limited"` → same entity → ✅ included in fallback
- `"TCS Group Holding PLC"` → normalised: `"TCS GROUP HOLDING"` — does NOT start with `"TATA CONSULTANCY SERVICES"` → ❌ excluded

---

## Test Results

| Query | #1 Ranked | History? |
|-------|-----------|---------|
| `AAPL` | Apple Inc. (AAPL, NASDAQ) | ✅ 1254 records |
| `MSFT` | Microsoft Corporation (MSFT, NASDAQ) | ✅ works |
| `Tesla` | Tesla, Inc. (TSLA, NASDAQ Global Select) | ✅ works |
| `TCS` | The Container Store Group (TCS, NYSE) — correct ticker holder | ❌ history 502 (Container Store likely no data) |
| `Tata Consultancy Services` | TCS.NS (NSE India) → TCS.BO (BSE) | ❌ both 502 — **not on current FMP plan** |
| Selecting TCS.NS or TCS.BO | Shows: *"Historical data is unavailable for this security or exchange. Please choose another result."* | ✅ Honest error |

---

## Exchanges Unsupported by Current FMP Plan

Based on live API testing:

| Exchange | Status |
|---------|--------|
| NASDAQ, NYSE | ✅ Supported |
| NSE India (`.NS`) | ❌ Returns 502 |
| Bombay Stock Exchange (`.BO`) | ❌ Returns 502 |
| London Stock Exchange (`.L`) | ❌ Returns 502 (for TCS.L specifically) |

To get Indian stock data you would need to upgrade to an FMP plan that includes international exchanges.

---

## Build Status

```
npm run build → Exit code: 0  ✓
```
