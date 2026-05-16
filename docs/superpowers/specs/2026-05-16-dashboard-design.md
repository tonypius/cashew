# Cashew Module 5: Dashboard & Reporting Design Spec

## Summary

Full dashboard page replacing the current placeholder. Four stat cards across the top, a time range selector dropdown (3/6/12 months, all time), and a 2x2 grid of Chart.js charts: net worth timeline, monthly cash flow, spending by category, and vendor deep dive.

## Architecture

Single new API endpoint (`GET /api/dashboard`) computes all dashboard data in one request. Chart.js renders into `<canvas>` elements via a shared Svelte wrapper component. Time range filtering happens server-side via a `months` query parameter.

**New dependency:** `chart.js`

## Layout

```
┌─────────┬─────────┬─────────┬─────────┐
│ Net Worth│ Income  │ Expenses│ Review  │  ← Stats row (4 cards)
├─────────┴─────────┴─────────┴─────────┤
│                          [Last 6 mo ▾]│  ← Time range dropdown
├──────────────────┬─────────────────────┤
│ Net Worth        │ Monthly Cash Flow   │  ← Row 1: area + bar
│ Timeline (area)  │ (grouped bar)       │
├──────────────────┬─────────────────────┤
│ Spending by      │ Vendor Deep Dive    │  ← Row 2: doughnut + table
│ Category (donut) │ (search + table)    │
└──────────────────┴─────────────────────┘
```

## New Files

| File | Responsibility |
|------|---------------|
| `src/lib/components/charts/ChartWrapper.svelte` | Shared Chart.js lifecycle (canvas bind, create, update, destroy) |
| `src/lib/components/charts/AreaChart.svelte` | Net worth timeline (line chart with fill) |
| `src/lib/components/charts/BarChart.svelte` | Monthly cash flow (grouped bar: income vs expenses) |
| `src/lib/components/charts/DoughnutChart.svelte` | Spending by category |
| `src/routes/api/dashboard/+server.ts` | Single GET returning all dashboard data |
| `src/routes/+page.svelte` | Full dashboard replacing placeholder |

## API: GET /api/dashboard

Query params:
- `months` — number of months to look back (3, 6, 12, or 0 for all-time). Default: 6.

Response shape:
```json
{
  "stats": {
    "netWorth": 24500000,
    "monthIncome": 7500000,
    "monthExpenses": 4230000,
    "uncategorized": 3
  },
  "netWorth": [
    { "date": "2026-01", "value": 20000000 },
    { "date": "2026-02", "value": 21500000 }
  ],
  "cashFlow": [
    { "month": "2026-01", "income": 7500000, "expenses": 4000000 },
    { "month": "2026-02", "income": 8000000, "expenses": 3500000 }
  ],
  "categories": [
    { "account": "Expenses:Food:Dining", "amount": 1500000 },
    { "account": "Expenses:Transport:Taxi", "amount": 800000 }
  ],
  "vendors": [
    { "payee": "Swiggy", "total": 1200000, "count": 15 },
    { "payee": "Uber", "total": 800000, "count": 8 }
  ]
}
```

All monetary values in paisa (INR * 100).

## Chart Components

### ChartWrapper.svelte
Shared base that handles Chart.js lifecycle:
- Takes `type`, `data`, `options` as props
- Creates chart on mount via `new Chart(canvas, config)`
- Updates chart on data change via `chart.data = data; chart.update()`
- Destroys chart on cleanup

### AreaChart.svelte
- Uses ChartWrapper with type `'line'` and `fill: true`
- X-axis: months, Y-axis: paisa formatted as INR
- Single dataset in `#9fe870` (Wise Green) with `rgba(159, 232, 112, 0.2)` fill
- Date labels formatted as "Jan 2026"

### BarChart.svelte
- Uses ChartWrapper with type `'bar'`
- Two datasets: income (`#9fe870`) and expenses (`#d03238`)
- X-axis: months, Y-axis: paisa formatted as INR
- Grouped bars side by side

### DoughnutChart.svelte
- Uses ChartWrapper with type `'doughnut'`
- Up to 8 segments with cutout at 65%
- Colors from Wise palette: `#9fe870`, `#054d28`, `#d03238`, `#ffd11a`, `#ffc091`, `#454745`, `#868685`, `#e8ebe6`
- Legend below showing account name + amount

## Vendor Deep Dive

Not a chart — a search input + table:
- Search input filters vendors client-side by payee name
- Table columns: Payee, Total Spent (formatted INR), Transactions (count)
- Sorted by total descending
- Shows top 20 vendors from the API response

## Time Range Selector

- Dropdown with options: "Last 3 months", "Last 6 months" (default), "Last 12 months", "All time"
- Changing the dropdown triggers a refetch of `/api/dashboard?months=N`
- All four charts and stats update together

## Stats Cards

Four cards across the top:
1. **Net Worth** — sum of all asset account balances minus liability balances
2. **This Month Income** — sum of income account postings in current month
3. **This Month Expenses** — sum of expense account postings in current month
4. **Needs Review** — count of uncategorized transactions (links to /review)

## Chart Colors

Following the Wise design system:
- Primary green: `#9fe870` — income bars, net worth line, primary doughnut segment
- Danger red: `#d03238` — expense bars
- Supporting palette for categories: `#054d28`, `#ffd11a`, `#ffc091`, `#454745`, `#868685`, `#e8ebe6`
- Text: `#0e0f0c` (labels), `#868685` (grid lines)

## Dependencies

```bash
npm install chart.js
```

No additional Svelte wrappers — direct Chart.js via canvas binding.
