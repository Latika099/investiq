# AI-Assisted Development Log

This document summarizes how AI tools were used during the development of InvestIQ. AI was used as a development assistant for planning, debugging, architecture discussions, implementation guidance, and documentation. All generated suggestions were reviewed, tested, debugged, and integrated by me.

## Development Sessions
### Session 1 — Planning and Architecture

AI assistance was used to:
- Break the assignment into market-data retrieval, quantitative analysis, AI reasoning, decision generation, comparison, and presentation layers.
- Discuss the choice of Next.js for both the frontend and backend API routes.
- Plan the separation between deterministic financial calculations and LLM-generated reasoning.
- Design an on-demand AI generation flow to avoid unnecessary API calls.

### Session 2 — Market Data and Search

AI assistance was used to:
- Debug company and ticker search behavior.
- Investigate symbol-ranking issues where less relevant securities could appear before the intended company.
- Improve search-result selection logic.
- Debug historical market-data API responses and handle unavailable market history safely.

### Session 3 — AI Integration

AI assistance was used to:
- Structure the LangChain.js workflow using prompt templates, model invocation, and output parsing.
- Design structured JSON outputs for market analysis, investment decisions, and stock comparisons.
- Debug malformed model responses and API errors.
- Improve prompts for clearer, evidence-based reasoning.

### Session 4 — Scoring and Comparison

AI assistance was used to:
- Discuss the design of the heuristic stock intelligence scorecard.
- Separate deterministic scoring from AI interpretation.
- Build stock-comparison metrics including return, drawdown, volatility, volume, and AI score.
- Improve the presentation of comparison results.

### Session 5 — Deployment and Debugging

AI assistance was used to:
- Prepare the project for deployment.
- Configure required environment variables.
- Diagnose production API errors using deployment logs.
- Fix an invalid authorization header caused by an incorrectly formatted environment-variable value.
- Verify the deployed application flow after the fix.

### Session 6 — Documentation and Submission

AI assistance was used to:
- Review the assignment requirements against the completed implementation.
- Structure the README sections.
- Document architecture, setup instructions, decisions, trade-offs, example runs, and future improvements.
- Prepare the final source-code submission archive.

## Human Review and Validation

AI suggestions were not treated as automatically correct. Generated code and recommendations were reviewed, tested, debugged, and adapted during development. Final implementation decisions and submission contents were validated by me.