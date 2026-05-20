# Cashew Phase 4: Advanced Dashboard & Analytics — Completion

> **Status: COMPLETE** — 2026-05-20
> **Theme:** From monthly budgeter to long-term wealth analyzer

## Summary

Phase 4 transforms Cashew's dashboard into a two-tier analytics system:
- **Tier 1 (Home):** Glanceable daily driver with KPI sparklines, budget pacing, and anomaly alerts
- **Tier 2 (Analytics Lab):** 6-tab deep-dive page with specialized visualizations for 5+ years of data

## What Was Built

### Home Dashboard Enhancement
- 4 KPI cards with inline sparkline charts (net worth, savings rate, monthly burn, recurring due)
- Budget pacing with month-progress awareness and over-pace warnings
- Anomaly alert bar wired to Phase 3's `/api/anomalies` endpoint
- Recurring bills summary wired to Phase 3's `/api/recurring` endpoint
- All colors migrated to CSS variables for proper dark mode support

### Analytics Lab (`/analytics`)

| Tab | Charts | Purpose |
|-----|--------|---------|
| Overview | Area chart, 2 gauges (ECharts), 4 stat cards | Financial health at a glance |
| Cash Flow | Sankey diagram, waterfall chart | Where money comes from and goes |
| Trends | YoY overlay, inflation tracker, calendar heatmap (ECharts) | Long-term patterns across years |
| Categories | Treemap, stacked bar | Drill into spending categories |
| Recurring | Fixed/variable split, bills strip, full table | Subscriptions and commitments |
| Projections | Budget velocity, net worth forecast | Forward-looking pace and trend |

### New Chart Types (9 components)
- **SankeyChart** — `chartjs-chart-sankey` for cash flow river
- **WaterfallChart** — Chart.js floating bars for income-to-savings breakdown
- **TreemapChart** — `chartjs-chart-treemap` for proportional category spending
- **GaugeChart** — ECharts gauge for savings rate and financial health score
- **CalendarHeatmap** — ECharts calendar + heatmap for daily spending density
- **YoYOverlay** — Chart.js multi-line for year-over-year seasonality
- **InflationTracker** — Chart.js line with 6-month moving average
- **StackedBarChart** — Chart.js stacked bar for category composition over time
- **NetWorthForecast** — Chart.js area with dashed projection and confidence band

### New Reusable Components (4)
- **SparkLine** — Tiny inline Chart.js chart for KPI cards
- **AlertBar** — Anomaly notification strip
- **TimeRangeSelect** — 3M/6M/1Y/3Y/5Y/FY/All pill selector
- **BillsStrip** — Horizontal scrollable upcoming bills cards
- **BudgetVelocity** — Budget pacing with month-end projection

### New Server Module
- `src/lib/server/analytics.ts` — 5 query functions covering all analytics tabs
- Supports financial year (Apr-Mar) date ranges
- Net worth forecast uses linear regression on last 6 months

### New API Endpoints (5)
- `GET /api/analytics/overview?range=1Y`
- `GET /api/analytics/cashflow?range=6M`
- `GET /api/analytics/trends?range=1Y`
- `GET /api/analytics/categories?range=6M`
- `GET /api/analytics/projections`

## Dependencies Added

| Package | Version | Purpose |
|---------|---------|---------|
| `chartjs-chart-sankey` | 0.14.0 | Sankey diagram |
| `chartjs-chart-treemap` | 3.1.0 | Treemap chart |
| `chartjs-chart-matrix` | 3.0.4 | Matrix/grid rendering |
| `echarts` | 6.1.0 | Gauge, calendar heatmap (tree-shaken) |

## Commits (14)

```
e013262 fix: add type assertions to analytics endpoint parameters
54d9cd1 feat: add Projections tab with budget velocity and net worth forecast
d04fbed feat: add Recurring tab with fixed/variable split, bills strip, and full table
d392894 feat: add Categories tab with treemap and stacked bar charts
5e495a9 feat: add Trends tab with YoY overlay, inflation tracker, and calendar heatmap
143551a feat: add Cash Flow tab with Sankey and Waterfall charts
808f86e feat: enhance home dashboard with KPI cards, budget pacing, and anomaly alerts
adfa6cc feat: add analytics API endpoints for all 5 data views
b973315 feat: add analytics query module for Phase 4 dashboard
21491bc feat: add reusable UI components for Phase 4 dashboard
86b34ff feat: add Analytics nav link to desktop and mobile nav
3b5d834 chore: add chart plugins and echarts for Phase 4 analytics
0429f4b docs: add Phase 4 implementation plan — 13 tasks
ef355f7 docs: add Phase 4 dashboard & analytics design spec
```

## Deferred to Future Phases

- Transaction splitting
- Multi-account transfers
- Full-history refund matching
- AI re-classification from UI
- PDF bank statement import
- Monthly/yearly digest emails
- Account reconciliation
- Bill reminders with notifications
- Tax-saving trackers (80C/80D)
- SIP-specific tracking
- Real-time investment data
- Monte Carlo retirement simulations
