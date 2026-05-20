# Cashew Phase 4: Advanced Dashboard & Analytics

**Date:** 2026-05-20
**Status:** Design approved
**Theme:** "From monthly budgeter to long-term wealth analyzer"

## Context

Cashew has a working dashboard (Phase 2) with 4 stat cards, budget vs actuals, net worth timeline, cash flow bars, spending donut, and vendor table. Phase 3 is feature-complete (AI categorization, recurring detection, anomaly detection, dark mode, tags, mobile responsive) but two backend features — recurring transactions and anomaly alerts — are not yet wired into the dashboard UI.

Phase 4 transforms the dashboard into a two-tier system: a glanceable **Daily Driver** home page and a deep-dive **Analytics Lab** with 6 tabs of long-term financial insights.

## Design Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Dashboard structure | Two-tier (home + analytics) | Home for daily glance; separate lab for deep dives. Avoids information overload |
| Chart library strategy | Hybrid: Chart.js (existing) + ECharts (new) | Zero migration risk. ECharts on-demand for Sankey, treemap, calendar heatmap, gauge only |
| Forward-looking features | Basic projections only | Month-end budget velocity + 6-month net worth trend. No PocketSmith-level forecasting |
| Investment views | Basic | Asset allocation donut, portfolio value line. No XIRR, no real-time quotes |
| India-specific | Financial year (Apr-Mar) views | FY-aligned summaries. No 80C/80D tax trackers or SIP-specific views |
| Phase 3 UI gaps | Include in Phase 4 scope | Wire recurring transactions and anomaly alerts into the dashboard |

## Phase 3 Carryover (UI Integration)

These Phase 3 features are backend-complete but need dashboard UI:

1. **Recurring transactions** — Load from `/api/recurring`, display in Home dashboard KPI card + Analytics Lab Recurring tab
2. **Anomaly alerts** — Load from `/api/anomalies`, display in Home dashboard alerts bar + dedicated section in Analytics Overview

## Architecture

### New Dependencies

```
chartjs-chart-sankey@0.14.0   — Sankey diagram (cash flow river)
chartjs-chart-treemap@3.1.0   — Treemap (category spending)
chartjs-chart-matrix@3.0.4    — Matrix/heatmap grid
echarts@6.1.0                  — Calendar heatmap, gauge (tree-shaken imports)
```

All existing Chart.js charts remain unchanged.

### New Routes

| Route | Purpose |
|---|---|
| `/analytics` | Analytics Lab page with 6 tabs |
| `/api/analytics/overview` | Net worth timeline, savings rate, health score, stats |
| `/api/analytics/cashflow` | Sankey data, waterfall data |
| `/api/analytics/trends` | YoY data, category inflation, heatmap data |
| `/api/analytics/categories` | Treemap data, stacked bar data |
| `/api/analytics/projections` | Budget velocity, net worth forecast |

### New Components

| Component | Library | Used In |
|---|---|---|
| `SankeyChart.svelte` | chartjs-chart-sankey | Analytics > Cash Flow |
| `WaterfallChart.svelte` | Chart.js (floating bars) | Analytics > Cash Flow |
| `CalendarHeatmap.svelte` | ECharts (calendar + heatmap) | Analytics > Trends |
| `YoYOverlay.svelte` | Chart.js (multi-line) | Analytics > Trends |
| `InflationTracker.svelte` | Chart.js (line + moving avg) | Analytics > Trends |
| `TreemapChart.svelte` | chartjs-chart-treemap | Analytics > Categories |
| `StackedBarChart.svelte` | Chart.js (stacked bar) | Analytics > Categories |
| `GaugeChart.svelte` | ECharts (gauge) | Analytics > Overview |
| `SparkLine.svelte` | Chart.js (hidden-axis line) | Home > KPI cards |
| `BudgetVelocity.svelte` | Custom (progress + projection) | Home > Budget, Analytics > Projections |
| `NetWorthForecast.svelte` | Chart.js (area + dashed line) | Analytics > Projections |
| `AlertBar.svelte` | Custom | Home dashboard |
| `RecurringCard.svelte` | Custom | Analytics > Recurring |
| `BillsStrip.svelte` | Custom (horizontal scroll) | Analytics > Recurring |

---

## Tier 1: Home Dashboard (Enhanced)

The existing `/` route, enhanced with new sections. Everything visible without scrolling on desktop.

### Section 1: KPI Cards (4 cards in a row)

Replace existing stat cards. Each card shows: label, current value, delta vs last month, and a sparkline.

| Card | Value | Delta | Sparkline data |
|---|---|---|---|
| Net Worth | Total assets - liabilities | ₹ change this month | Last 12 monthly values |
| Savings Rate | (income - expenses) / income * 100 | % change vs last month | Last 12 monthly percentages |
| Monthly Burn | Sum of current month expenses | vs 6-month average | Daily spend for last 30 days |
| Recurring Due | Sum of remaining recurring bills this month | # of bills remaining | Next upcoming bill name + date |

**Component:** `SparkLine.svelte` — Chart.js line chart with hidden axes, 30px height container.

### Section 2: Budget Pacing (full width)

Existing budget vs actuals section, enhanced:
- Add a vertical "today" marker line showing elapsed % of the month
- Color coding: green (<75% of budget at this point in month), yellow (75-100%), red (>100%)
- Show actual ₹ spent / ₹ budgeted per category
- Sort by urgency (most over-budget first)

### Section 3: Charts (2-column grid, existing)

Left: **Monthly Cash Flow** bar chart (income green, expense red, current month highlighted). Unchanged.
Right: **Spending by Category** doughnut chart. Unchanged.

### Section 4: Alerts Bar (full width)

New section. Horizontal bar showing active anomaly alerts from `/api/anomalies`:
- Red background for critical (3x average, large unknown vendor)
- Yellow for warnings (approaching budget limit)
- "View all" links to Analytics > Overview
- Max 3 alerts shown inline; overflow to a dropdown

---

## Tier 2: Analytics Lab

New route: `/analytics`. Tab-based navigation. All tabs share a common time range selector (3M / 6M / 1Y / 3Y / 5Y / FY / All).

### Tab 1: Overview

**Financial health summary — the "executive report"**

**Sections:**

1. **Net Worth Timeline** (area chart, full width)
   - Existing Chart.js area chart, now with 1Y/3Y/5Y/All time range selector
   - Shows total assets minus liabilities over time
   - Hover tooltip shows breakdown (assets vs liabilities)

2. **Savings Rate Gauge** (half width)
   - ECharts gauge chart, semi-circular
   - Shows (income - expenses) / income as percentage
   - Time range defaults to current financial year (Apr-Mar)
   - Color bands: 0-15% red, 15-30% yellow, 30%+ green

3. **Financial Health Score** (half width)
   - ECharts gauge chart
   - Composite score based on: savings rate (30%), emergency fund months (25%), budget adherence (25%), debt trend (20%)
   - Letter grade: A+ to D with color-coded gauge

4. **Quick Stats** (4 cards in a row)
   - Avg Monthly Income (for selected time range)
   - Avg Monthly Spend
   - Emergency Fund (liquid assets / avg monthly spend, in months)
   - Total Transactions count

### Tab 2: Cash Flow

**Where money comes from and where it goes**

**Sections:**

1. **Cash Flow River** (full width)
   - Sankey diagram using `chartjs-chart-sankey`
   - Left nodes: income sources (Salary, Freelance, Interest, etc.)
   - Middle: total income
   - Right nodes: expense categories + savings + investments
   - Flow width proportional to amount
   - Hover a node to highlight connected flows; click navigates to filtered transaction list

2. **Monthly Waterfall** (full width)
   - Chart.js floating bar chart
   - First bar: total income (green, starts from 0)
   - Middle bars: each major category (red, floating downward from previous)
   - Last bar: net savings (green, final position)
   - Shows the step-by-step depletion of income into expenses

### Tab 3: Trends

**Long-term patterns across 5 years of data**

**Sections:**

1. **Year-over-Year Seasonality** (full width)
   - Chart.js multi-line chart
   - X-axis: Jan through Dec
   - One line per year, different colors
   - Current year highlighted (thicker line)
   - Holiday/event markers (configurable: Diwali, tax season, etc.)
   - Legend with year toggle

2. **Category Inflation Tracker** (full width)
   - Chart.js line chart with 6-month moving average
   - Category selector pills (Groceries, Dining, Transport, etc.)
   - Shows how spending in a category has changed over years
   - Display % change label (e.g., "↑ 38%" from start to end)
   - Helps spot lifestyle creep before it compounds

3. **Spending Density Heatmap** (full width)
   - ECharts calendar heatmap
   - GitHub-style grid: one cell per day
   - Color intensity = total spending that day
   - Green scale (dark = no spend, bright green = high spend)
   - Hover shows exact date and amount
   - Helps identify "no spend" streaks and impulse clusters

### Tab 4: Categories

**Drill into where money goes**

**Sections:**

1. **Spending Treemap** (full width)
   - `chartjs-chart-treemap`
   - Rectangle area proportional to category spend
   - Color by category, label shows name + amount
   - Click to drill into subcategories (e.g., Food → Dining, Groceries, Delivery)
   - Time range aware

2. **Category Breakdown Over Time** (full width)
   - Chart.js stacked bar chart
   - One bar per month, stacked by category
   - Shows both total spending (bar height) and composition (stack layers)
   - Legend to toggle categories on/off
   - Current month highlighted

### Tab 5: Recurring

**Subscriptions, EMIs, fixed commitments**

**Sections:**

1. **Fixed vs Variable Split** (2-column)
   - Left: Fixed commitments (rent, subscriptions, EMIs, insurance)
     - Total amount, % of income
     - Itemized list with amounts
     - Data from `/api/recurring` (already detected in Phase 3)
   - Right: Average variable spending by category
     - Total amount, % of income
     - Top 4 variable categories with amounts

2. **Upcoming Bills Calendar Strip** (full width)
   - Horizontal scrollable strip of cards
   - Each card: date, merchant name, expected amount
   - Sorted by due date (nearest first)
   - Visual cue for overdue items (red border)

3. **Subscription Deep Dive** (full width, below fold)
   - Table of all detected recurring transactions
   - Columns: merchant, cadence (weekly/monthly/yearly), last amount, average amount, last date
   - Highlight discrepancies (amount changed from average)
   - Sort by amount (highest first)

### Tab 6: Projections

**Forward-looking — "at this rate" forecasting**

**Sections:**

1. **Month-End Projection** (full width)
   - Budget velocity visualization
   - Progress bar: spent so far (green) with a white "today" marker
   - Projected end-of-month spend based on daily average * remaining days
   - If projected > budget: show "Projected Over ₹X.XK" in red
   - If projected < budget: show "On Track — ₹X.XK under budget" in green
   - Per-category breakdown below the main bar

2. **Net Worth Forecast** (full width)
   - Chart.js area chart
   - Solid line: historical net worth (past 6 months)
   - Dashed line: projected trend (next 6 months)
   - Light green confidence band (±10% of trend)
   - Vertical divider line between "Actual" and "Projected"
   - Based on simple linear regression of recent trend

---

## Financial Year Support

All time range selectors include a **FY** option (e.g., "FY 2025-26") that filters to April 1 - March 31. The API computes the correct date range from the selected FY.

---

## Data Requirements

### New API Endpoints

All endpoints accept `?range=3M|6M|1Y|3Y|5Y|FY|all&fy=2025` parameters.

**`GET /api/analytics/overview`**
```
{
  netWorthTimeline: { date: string, assets: number, liabilities: number, net: number }[],
  savingsRate: { month: string, rate: number }[],
  healthScore: { grade: string, score: number, breakdown: { savings: number, emergency: number, budget: number, debt: number } },
  stats: { avgIncome: number, avgExpense: number, emergencyMonths: number, totalTransactions: number }
}
```

**`GET /api/analytics/cashflow`**
```
{
  sankey: { from: string, to: string, flow: number }[],
  waterfall: { label: string, value: number, isTotal: boolean }[]
}
```

**`GET /api/analytics/trends`**
```
{
  yoy: { year: number, month: number, total: number }[],
  inflation: { category: string, month: string, amount: number, movingAvg: number }[],
  heatmap: { date: string, amount: number }[]
}
```

**`GET /api/analytics/categories`**
```
{
  treemap: { category: string, parent: string, amount: number }[],
  stackedBar: { month: string, categories: { [key: string]: number } }[]
}
```

**`GET /api/analytics/projections`**
```
{
  budgetVelocity: { category: string, spent: number, budget: number, projected: number, daysRemaining: number }[],
  netWorthForecast: { date: string, actual?: number, projected?: number, upper?: number, lower?: number }[]
}
```

---

## Build Order

1. **Dependencies** — Install new packages (echarts, chartjs plugins)
2. **Home Dashboard enhancement** — New KPI cards with sparklines, alerts bar, budget pacing upgrade
3. **Phase 3 UI wiring** — Connect `/api/recurring` and `/api/anomalies` to dashboard
4. **Analytics Lab shell** — Route, layout, tab navigation, time range selector
5. **Analytics > Overview** — Net worth timeline (extend existing), savings rate gauge, health score, stats
6. **Analytics > Cash Flow** — Sankey diagram, waterfall chart
7. **Analytics > Trends** — YoY overlay, inflation tracker, calendar heatmap
8. **Analytics > Categories** — Treemap, stacked bar over time
9. **Analytics > Recurring** — Fixed vs variable, bills strip, subscription table
10. **Analytics > Projections** — Budget velocity, net worth forecast
11. **FY support** — Add FY time range option across all endpoints

---

## Out of Scope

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
