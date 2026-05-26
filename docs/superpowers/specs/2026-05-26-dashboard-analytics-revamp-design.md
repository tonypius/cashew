# Phase 5: Dashboard & Analytics Revamp

## Context

The current app has a separate Dashboard page (`/`) and Analytics page (`/analytics`) with heavy widget overlap. The dashboard has 4 KPI cards, budget pacing, and 4 chart widgets — most of which are duplicated in the Analytics Overview tab. The user only uses analytics, never the dashboard.

Additionally, several metrics are calculated incorrectly: net worth uses a broken cumulative delta, refunds and reimbursements inflate expense totals, and the emergency fund uses total assets instead of liquid assets. The Chart.js library has caused repeated tree-shaking and Svelte 5 proxy issues across 12 components.

This phase merges everything into a single 7-tab analytics page, fixes all data calculations, migrates fully to ECharts, and adds info tooltips to every widget.

## Critical Constraint

**Never read transactions from `data/journal.ledger` and send them to an LLM.** The user has real personal financial data in the journal. Only metadata (account names, category lists, rules) may be sent externally. When testing AI features, use synthetic data only.

## Architecture

### Page Structure

- Remove the separate Dashboard page (`src/routes/+page.svelte`)
- Root `/` redirects to `/analytics`
- Analytics page has 7 tabs:

| Tab | Purpose | Widgets |
|-----|---------|---------|
| Summary | Landing page, quick pulse check | 4 KPI cards, budget pacing, health score, alert bar, net worth timeline |
| Cash Flow | Money in vs money out | Sankey, waterfall, monthly bar chart |
| Trends | Patterns over time | YoY seasonality, inflation tracker, spending heatmap |
| Categories | Where money goes | Treemap, stacked bar, doughnut |
| Recurring | Fixed commitments | Fixed vs variable split, upcoming bills, table |
| Projections | Forward-looking | Budget velocity, net worth forecast |
| Vendors | Merchant analysis | Search table, top merchants, spending distribution |

### Chart Migration: Chart.js → ECharts

Remove all Chart.js dependencies: `chart.js`, `chart.js/auto`, `chartjs-chart-sankey`, `chartjs-chart-treemap`.

Replace all 12 Chart.js components with ECharts equivalents:

| Old (Chart.js) | New (ECharts) | Notes |
|----------------|---------------|-------|
| AreaChart | ECharts line series with areaStyle | Net worth timeline, savings rate |
| BarChart | ECharts bar series | Monthly income vs expenses |
| DoughnutChart | ECharts pie series with radius | Category breakdown |
| SparkLine | ECharts line series, minimal config | KPI card trends |
| SankeyChart | ECharts sankey series | Native support, no plugin needed |
| TreemapChart | ECharts treemap series | Native support, no plugin needed |
| WaterfallChart | ECharts bar + transform | Waterfall via stacked bar technique |
| StackedBarChart | ECharts stacked bar | Category composition |
| YoYOverlay | ECharts multi-series line | Year lines overlaid |
| InflationTracker | ECharts line + markLine | Moving average |
| NetWorthForecast | ECharts line + areaStyle band | Confidence interval |
| ChartWrapper | Remove | ECharts doesn't need a wrapper |
| CalendarHeatmap | Already ECharts | No change |
| GaugeChart | Already ECharts | No change |

### Refund & Reimbursement Handling

**SQL-level exclusion** via a reusable helper. All expense/income queries add:

```sql
AND NOT EXISTS (
  SELECT 1 FROM transactions t2 WHERE t2.id = t.id
  AND t2.metadata LIKE '%#refund%'
)
AND NOT EXISTS (
  SELECT 1 FROM transactions t2 WHERE t2.id = t.id
  AND t2.metadata LIKE '%#reimbursement%'
)
```

Rules per metric:

| Metric | #refund | #reimbursement |
|--------|---------|----------------|
| Net Worth | Include (real cash) | Include (real cash) |
| Net Worth Timeline | Include | Include |
| Monthly Burn | Exclude from expenses | Exclude from expenses |
| Savings Rate | Exclude from both income & expenses | Exclude from both |
| Budget Pacing | Exclude from spent | Exclude from spent |
| Emergency Fund | N/A | N/A |
| Sankey | Exclude entirely | Exclude entirely |
| Waterfall | Exclude from expenses | Exclude entirely |
| Cash Flow Bar | Exclude from expenses | Exclude entirely |
| YoY / Inflation / Heatmap | Exclude from expenses | Exclude from expenses |
| Treemap / Stacked / Doughnut | Exclude from expenses | Exclude from expenses |
| Budget Velocity | Exclude from spent | Exclude from spent |
| Net Worth Forecast | Include (affects net worth) | Include (affects net worth) |
| Vendors | Exclude | Exclude |

## Data Calculation Fixes

### Net Worth

**Current (broken):** Cumulative sum of monthly deltas starting from 0.
**Fixed:** Single query summing all asset postings minus all liability postings:

```sql
SELECT
  COALESCE(SUM(CASE WHEN p.account LIKE 'Assets:%' THEN p.amount ELSE 0 END), 0) -
  COALESCE(SUM(CASE WHEN p.account LIKE 'Liabilities:%' THEN ABS(p.amount) ELSE 0 END), 0) as net_worth
FROM postings p
JOIN transactions t ON t.id = p.transaction_id
```

### Net Worth Timeline

Calculate monthly net worth by accumulating actual asset/liability balances per month, not deltas. Start with 0 and add each month's net change to get running total.

### Monthly Burn

```sql
-- Exclude refunds and reimbursements from expense totals
SELECT COALESCE(SUM(p.amount), 0) as total
FROM postings p
JOIN transactions t ON t.id = p.transaction_id
WHERE p.account LIKE 'Expenses:%'
AND p.account != 'Expenses:Uncategorized'
AND t.date >= ? AND t.date <= ?
AND NOT EXISTS (SELECT 1 FROM transactions t2 WHERE t2.id = t.id AND t2.metadata LIKE '%#refund%')
AND NOT EXISTS (SELECT 1 FROM transactions t2 WHERE t2.id = t.id AND t2.metadata LIKE '%#reimbursement%')
```

### Savings Rate

```
savingsRate = (income - expenses) / income × 100
```

Where both income and expenses exclude #refund and #reimbursement transactions.

### Emergency Fund

```
emergencyMonths = liquidAssets / avgMonthlyExpenses
```

Liquid assets = sum of postings to accounts matching configurable account prefixes (default: `Assets:Bank:%`, `Assets:Checking:%`). Stored in `data/settings.json` as `liquidAccountPrefixes`.

Avg monthly expenses excludes #refund and #reimbursement.

### Health Score

Four components, each excludes #refund and #reimbursement:

1. **Savings Rate (30pts):** `min(30, max(0, avgSavingsRate / 30 * 30))`
2. **Emergency Fund (25pts):** `min(25, min(emergencyMonths / 6, 1) * 25)`
3. **Budget Adherence (20pts):** `positiveSavingsMonths / totalMonths * 20`
4. **Debt Trend (20pts):** Measures liability reduction over period

Grades: A (≥80), B+ (≥65), B (≥50), C (≥35), D (<35)

### Net Worth Forecast

Linear regression on monthly net worth **changes** (not cumulative values). Project 6 months forward with a confidence band based on variance of monthly changes.

## Info Tooltips

Every widget card gets an ⓘ icon button. On hover, shows a small tooltip with:

| Widget | Tooltip |
|--------|---------|
| Net Worth | Total assets minus total liabilities. Updated as of latest transaction. |
| Savings Rate | (Income − Expenses) / Income × 100. Excludes #refund and #reimbursement. |
| Monthly Burn | Average monthly spending. Excludes #refund and #reimbursement. |
| Emergency Fund | Months of expenses covered by liquid assets. Configurable in Settings. |
| Budget Pacing | Spending vs budget per category, adjusted for day of month. Refunds excluded. |
| Health Score | Composite: savings (30) + emergency fund (25) + adherence (20) + debt trend (20). Excludes refunds/reimbursements. |
| Net Worth Timeline | Running total of assets − liabilities over time. |
| Sankey | Income sources → expense categories. Excludes #refund and #reimbursement. |
| Waterfall | Step-by-step income depletion per month. |
| Cash Flow Bar | Monthly income vs expenses. Excludes refunds/reimbursements. |
| YoY Seasonality | Same-month comparison across years. Spot recurring spikes. |
| Inflation Tracker | 6-month moving average of category spending. |
| Spending Heatmap | Daily spending intensity. Darker = more spent. Excludes refunds. |
| Treemap | Proportional spending by category. Larger = more spent. Refunds excluded. |
| Stacked Bar | Category composition over time. |
| Recurring | Auto-detected by merchant pattern + regularity. |
| Budget Velocity | At-this-rate month-end projection per category. |
| Net Worth Forecast | 6-month projection from monthly net worth trend. Band = uncertainty. |
| Vendors | Merchant rankings by total spend and frequency. Refunds excluded. |

Implementation: reusable `InfoTooltip` Svelte component. Takes a `text` prop. Positioned top-right of each Card. CSS-only hover tooltip (no JS needed for show/hide).

## Files Changed

### Removed
- `src/routes/+page.svelte` (dashboard — replaced by redirect)
- `src/routes/api/dashboard/+server.ts`
- `src/lib/components/charts/ChartWrapper.svelte`
- `src/lib/components/charts/AreaChart.svelte` (replaced by ECharts)
- `src/lib/components/charts/BarChart.svelte` (replaced)
- `src/lib/components/charts/DoughnutChart.svelte` (replaced)
- `src/lib/components/charts/SparkLine.svelte` (replaced)
- `src/lib/components/charts/SankeyChart.svelte` (replaced)
- `src/lib/components/charts/TreemapChart.svelte` (replaced)
- `src/lib/components/charts/WaterfallChart.svelte` (replaced)
- `src/lib/components/charts/StackedBarChart.svelte` (replaced)
- `src/lib/components/charts/YoYOverlay.svelte` (replaced)
- `src/lib/components/charts/InflationTracker.svelte` (replaced)
- `src/lib/components/charts/NetWorthForecast.svelte` (replaced)

### New
- `src/lib/components/charts/EChartsBase.svelte` — shared ECharts wrapper (init, dispose, resize, rawData pattern)
- `src/lib/components/charts/NetWorthArea.svelte` — area chart for net worth timeline
- `src/lib/components/charts/CashFlowBar.svelte` — income vs expenses bar chart
- `src/lib/components/charts/CategoryPie.svelte` — doughnut/pie chart
- `src/lib/components/charts/SparkLine.svelte` — tiny inline sparkline
- `src/lib/components/charts/SankeyFlow.svelte` — sankey diagram
- `src/lib/components/charts/SpendTreemap.svelte` — treemap
- `src/lib/components/charts/WaterfallBar.svelte` — waterfall chart
- `src/lib/components/charts/CategoryStackedBar.svelte` — stacked bar
- `src/lib/components/charts/YoYLines.svelte` — year-over-year overlay
- `src/lib/components/charts/InflationLine.svelte` — inflation tracker
- `src/lib/components/charts/ForecastArea.svelte` — net worth forecast with band
- `src/lib/components/ui/InfoTooltip.svelte` — hover tooltip component
- `src/routes/+page.svelte` — redirect to `/analytics`

### Modified
- `src/routes/analytics/+page.svelte` — add Summary and Vendors tabs, remove old imports, wire new chart components
- `src/lib/server/db.ts` — remove `getDashboardData`, add tag-aware query helpers
- `src/lib/server/analytics.ts` — add summary and vendor data functions, fix all calculations for refund/reimbursement exclusion
- `src/routes/api/analytics/summary/+server.ts` — new endpoint for Summary tab
- `src/routes/api/analytics/vendors/+server.ts` — new endpoint for Vendors tab
- `data/settings.json` — add `liquidAccountPrefixes` field
- `package.json` — remove chart.js dependencies

## Verification

1. `npm run build` passes
2. Root `/` redirects to `/analytics`
3. All 7 tabs load without console errors
4. Summary tab shows 4 KPI cards with correct sparklines, budget pacing, health score, alerts
5. Cash Flow tab shows sankey + waterfall + bar chart
6. Create a test transaction tagged #refund, verify it's excluded from monthly burn, savings rate, category totals
7. Create a test transaction tagged #reimbursement, verify it's excluded from all expense metrics but included in net worth
8. Hover ⓘ on any widget → tooltip appears with description
9. Emergency fund uses only configured liquid accounts
10. No Chart.js imports remain in the codebase
