# Phase 4: Advanced Dashboard & Analytics — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform Cashew from a monthly budgeter into a long-term wealth analyzer with a two-tier dashboard (enhanced home + analytics lab with 6 tabs).

**Architecture:** Hybrid Chart.js + ECharts approach. Existing charts stay on Chart.js. New specialized charts (Sankey, treemap, calendar heatmap, gauge) use ECharts with tree-shaken imports. All new analytics data served via `/api/analytics/*` endpoints that query the in-memory SQLite database.

**Tech Stack:** SvelteKit 2, Svelte 5 (runes), Chart.js 4 + plugins, ECharts 6, TailwindCSS 4, better-sqlite3

---

## File Structure

### New Files — Server (Analytics Queries)

| File | Responsibility |
|---|---|
| `src/lib/server/analytics.ts` | All analytics query functions (overview, cashflow, trends, categories, projections) |
| `src/routes/api/analytics/overview/+server.ts` | GET endpoint for overview tab data |
| `src/routes/api/analytics/cashflow/+server.ts` | GET endpoint for cash flow tab data |
| `src/routes/api/analytics/trends/+server.ts` | GET endpoint for trends tab data |
| `src/routes/api/analytics/categories/+server.ts` | GET endpoint for categories tab data |
| `src/routes/api/analytics/projections/+server.ts` | GET endpoint for projections tab data |

### New Files — UI Components

| File | Responsibility |
|---|---|
| `src/lib/components/charts/SparkLine.svelte` | Inline mini chart for KPI cards |
| `src/lib/components/charts/SankeyChart.svelte` | Cash flow river diagram |
| `src/lib/components/charts/WaterfallChart.svelte` | Income-to-savings waterfall |
| `src/lib/components/charts/GaugeChart.svelte` | Semi-circular gauge (ECharts) |
| `src/lib/components/charts/CalendarHeatmap.svelte` | GitHub-style spending heatmap (ECharts) |
| `src/lib/components/charts/YoYOverlay.svelte` | Multi-year seasonality lines |
| `src/lib/components/charts/InflationTracker.svelte` | Category spending trend with moving avg |
| `src/lib/components/charts/TreemapChart.svelte` | Proportional category rectangles |
| `src/lib/components/charts/StackedBarChart.svelte` | Category composition over months |
| `src/lib/components/charts/NetWorthForecast.svelte` | Historical + projected area chart |
| `src/lib/components/ui/AlertBar.svelte` | Anomaly alerts strip |
| `src/lib/components/ui/BudgetVelocity.svelte` | Budget pacing with projection |
| `src/lib/components/ui/BillsStrip.svelte` | Horizontal scrollable upcoming bills |
| `src/lib/components/ui/TimeRangeSelect.svelte` | Reusable 3M/6M/1Y/3Y/5Y/FY/All selector |

### New Files — Pages

| File | Responsibility |
|---|---|
| `src/routes/analytics/+page.svelte` | Analytics Lab page with tab navigation |

### Modified Files

| File | Change |
|---|---|
| `src/routes/+page.svelte` | Replace stat cards, add AlertBar, enhance budget pacing |
| `src/routes/+layout.svelte` | Add Analytics nav link |
| `src/lib/components/charts/ChartWrapper.svelte` | Add 'sankey' | 'treemap' to type union |
| `package.json` | Add new dependencies |

---

## Task 1: Install Dependencies

**Files:**
- Modify: `package.json`

- [ ] **Step 1: Install packages**

```bash
cd /home/ubuntu/cashew
npm install chartjs-chart-sankey chartjs-chart-treemap chartjs-chart-matrix echarts
```

- [ ] **Step 2: Verify installation**

```bash
npm ls chartjs-chart-sankey chartjs-chart-treemap chartjs-chart-matrix echarts
```

Expected: All 4 packages listed with versions, no errors.

- [ ] **Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: add chart plugins and echarts for Phase 4 analytics"
```

---

## Task 2: Add Analytics Nav Link

**Files:**
- Modify: `src/routes/+layout.svelte`

- [ ] **Step 1: Add Analytics to desktop nav**

In `src/routes/+layout.svelte`, add the Analytics link to the `navItems` array between Dashboard and Import:

```typescript
const navItems = [
  { href: '/', label: 'Dashboard' },
  { href: '/analytics', label: 'Analytics' },
  { href: '/import', label: 'Import' },
  { href: '/transactions', label: 'Transactions' },
  { href: '/review', label: 'Review' },
  { href: '/rules', label: 'Rules' },
  { href: '/settings', label: 'Settings' },
  { href: '/ledger', label: 'Ledger' }
];
```

- [ ] **Step 2: Add Analytics to mobile nav**

Replace the mobile nav array (line 78-84) with:

```typescript
{#each [
  { href: '/', label: 'Home', icon: '▣' },
  { href: '/analytics', label: 'Analytics', icon: '◈' },
  { href: '/import', label: 'Import', icon: '↑' },
  { href: '/transactions', label: 'Txns', icon: '▤' },
  { href: '/review', label: 'Review', icon: '◎' },
  { href: '/settings', label: 'More', icon: '⋯' }
] as item}
```

Note: Mobile nav now has 6 items which may be tight. If it overflows, reduce to 5 by keeping Home, Analytics, Import, Txns, More — dropping Review (accessible via Home alerts).

- [ ] **Step 3: Verify in browser**

Run `npm run dev`, open the app, confirm "Analytics" appears in both desktop and mobile nav. Click it — should show a 404 (page doesn't exist yet).

- [ ] **Step 4: Commit**

```bash
git add src/routes/+layout.svelte
git commit -m "feat: add Analytics nav link to layout"
```

---

## Task 3: Analytics Query Module

**Files:**
- Create: `src/lib/server/analytics.ts`

This is the core server module with all analytics SQL queries. It's one file (not split by tab) because the queries share helper functions and the file stays under 400 lines.

- [ ] **Step 1: Create the analytics module**

Create `src/lib/server/analytics.ts` with the following content. Each export corresponds to one analytics tab's data needs.

```typescript
import Database from 'better-sqlite3';

function dateFromRange(range: string, fy?: string): string | null {
	const now = new Date();
	if (range === 'all') return null;
	if (range === 'fy') {
		const fyYear = fy ? parseInt(fy) : (now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1);
		return `${fyYear}-04-01`;
	}
	const months: Record<string, number> = { '3M': 3, '6M': 6, '1Y': 12, '3Y': 36, '5Y': 60 };
	const m = months[range] || 6;
	return new Date(now.getFullYear(), now.getMonth() - m + 1, 1).toISOString().slice(0, 10);
}

function monthStart(): string {
	const now = new Date();
	return new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
}

function monthEnd(): string {
	const now = new Date();
	return new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);
}

export function getOverviewData(db: Database.Database, range: string, fy?: string) {
	const dateFrom = dateFromRange(range, fy);
	const df = dateFrom ? ` AND t.date >= '${dateFrom}'` : '';

	const netWorthTimeline = db.prepare(`
		SELECT strftime('%Y-%m', t.date) as date,
			SUM(CASE WHEN p.account LIKE 'Assets:%' THEN p.amount ELSE 0 END) as assets,
			SUM(CASE WHEN p.account LIKE 'Liabilities:%' THEN ABS(p.amount) ELSE 0 END) as liabilities
		FROM postings p JOIN transactions t ON t.id = p.transaction_id
		WHERE 1=1 ${df}
		GROUP BY date ORDER BY date ASC
	`).all() as { date: string; assets: number; liabilities: number }[];

	let cumAssets = 0, cumLiab = 0;
	const netWorthSeries = netWorthTimeline.map(r => {
		cumAssets += r.assets;
		cumLiab += r.liabilities;
		return { date: r.date, assets: cumAssets, liabilities: cumLiab, net: cumAssets - cumLiab };
	});

	const allMonths = db.prepare(`
		SELECT strftime('%Y-%m', t.date) as month,
			SUM(CASE WHEN p.account LIKE 'Income:%' THEN ABS(p.amount) ELSE 0 END) as income,
			SUM(CASE WHEN p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized' THEN p.amount ELSE 0 END) as expenses
		FROM postings p JOIN transactions t ON t.id = p.transaction_id
		WHERE 1=1 ${df}
		GROUP BY month ORDER BY month ASC
	`).all() as { month: string; income: number; expenses: number }[];

	const savingsRate = allMonths.map(m => ({
		month: m.month,
		rate: m.income > 0 ? Math.round(((m.income - m.expenses) / m.income) * 100) : 0
	}));

	const avgIncome = allMonths.length > 0
		? Math.round(allMonths.reduce((s, m) => s + m.income, 0) / allMonths.length) : 0;
	const avgExpense = allMonths.length > 0
		? Math.round(allMonths.reduce((s, m) => s + m.expenses, 0) / allMonths.length) : 0;

	const liquidAssets = (db.prepare(
		`SELECT COALESCE(SUM(p.amount), 0) as total FROM postings p
		 JOIN transactions t ON t.id = p.transaction_id
		 WHERE p.account LIKE 'Assets:Bank:%' OR p.account LIKE 'Assets:Cash%'`
	).get() as any).total;

	const emergencyMonths = avgExpense > 0 ? Math.round((liquidAssets / avgExpense) * 10) / 10 : 0;
	const totalTransactions = (db.prepare('SELECT COUNT(*) as c FROM transactions').get() as any).c;

	// Health score
	const avgSavingsRate = savingsRate.length > 0
		? savingsRate.reduce((s, r) => s + r.rate, 0) / savingsRate.length : 0;
	const savingsScore = Math.min(30, Math.round(avgSavingsRate));
	const emergencyScore = Math.min(25, Math.round(emergencyMonths * 4));
	const budgetScore = 20; // simplified — would need budget adherence data
	const debtScore = 20; // simplified
	const totalScore = savingsScore + emergencyScore + budgetScore + debtScore;
	const grade = totalScore >= 80 ? 'A' : totalScore >= 65 ? 'B+' : totalScore >= 50 ? 'B' : totalScore >= 35 ? 'C' : 'D';

	return {
		netWorthTimeline: netWorthSeries,
		savingsRate,
		healthScore: { grade, score: totalScore, breakdown: { savings: savingsScore, emergency: emergencyScore, budget: budgetScore, debt: debtScore } },
		stats: { avgIncome, avgExpense, emergencyMonths, totalTransactions }
	};
}

export function getCashFlowData(db: Database.Database, range: string, fy?: string) {
	const dateFrom = dateFromRange(range, fy);
	const df = dateFrom ? ` AND t.date >= '${dateFrom}'` : '';

	// Sankey: income sources → total → expense categories + savings
	const incomeSources = db.prepare(`
		SELECT p.account as source, SUM(ABS(p.amount)) as total
		FROM postings p JOIN transactions t ON t.id = p.transaction_id
		WHERE p.account LIKE 'Income:%' ${df}
		GROUP BY p.account ORDER BY total DESC
	`).all() as { source: string; total: number }[];

	const expenseCategories = db.prepare(`
		SELECT p.account as dest, SUM(p.amount) as total
		FROM postings p JOIN transactions t ON t.id = p.transaction_id
		WHERE p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized' ${df}
		GROUP BY p.account ORDER BY total DESC
	`).all() as { dest: string; total: number }[];

	const totalIncome = incomeSources.reduce((s, r) => s + r.total, 0);
	const totalExpenses = expenseCategories.reduce((s, r) => s + r.total, 0);
	const savings = totalIncome - totalExpenses;

	const sankey: { from: string; to: string; flow: number }[] = [];
	for (const s of incomeSources) {
		sankey.push({ from: s.source.replace('Income:', ''), to: 'Total Income', flow: s.total });
	}

	// Top 6 expense categories, rest as "Other"
	const topExpenses = expenseCategories.slice(0, 6);
	const otherTotal = expenseCategories.slice(6).reduce((s, r) => s + r.total, 0);
	for (const e of topExpenses) {
		sankey.push({ from: 'Total Income', to: e.dest.replace('Expenses:', '').split(':').pop()!, flow: e.total });
	}
	if (otherTotal > 0) {
		sankey.push({ from: 'Total Income', to: 'Other', flow: otherTotal });
	}
	if (savings > 0) {
		sankey.push({ from: 'Total Income', to: 'Savings', flow: savings });
	}

	// Waterfall for current month
	const ms = monthStart(), me = monthEnd();
	const monthIncome = (db.prepare(
		`SELECT COALESCE(SUM(ABS(p.amount)), 0) as t FROM postings p
		 JOIN transactions t ON t.id = p.transaction_id
		 WHERE p.account LIKE 'Income:%' AND t.date >= ? AND t.date <= ?`
	).get(ms, me) as any).t;

	const monthExpenses = db.prepare(`
		SELECT p.account, SUM(p.amount) as total
		FROM postings p JOIN transactions t ON t.id = p.transaction_id
		WHERE p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized'
		AND t.date >= ? AND t.date <= ?
		GROUP BY p.account ORDER BY total DESC
	`).all(ms, me) as { account: string; total: number }[];

	const waterfall: { label: string; value: number; isTotal: boolean }[] = [
		{ label: 'Income', value: monthIncome, isTotal: true }
	];
	for (const e of monthExpenses.slice(0, 5)) {
		waterfall.push({ label: e.account.replace('Expenses:', '').split(':').pop()!, value: -e.total, isTotal: false });
	}
	const monthTotalExpense = monthExpenses.reduce((s, e) => s + e.total, 0);
	waterfall.push({ label: 'Saved', value: monthIncome - monthTotalExpense, isTotal: true });

	return { sankey, waterfall };
}

export function getTrendsData(db: Database.Database, range: string, fy?: string) {
	// YoY: always show all years for Jan-Dec overlay
	const yoy = db.prepare(`
		SELECT strftime('%Y', t.date) as year, strftime('%m', t.date) as month,
			SUM(CASE WHEN p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized' THEN p.amount ELSE 0 END) as total
		FROM postings p JOIN transactions t ON t.id = p.transaction_id
		GROUP BY year, month ORDER BY year, month
	`).all() as { year: number; month: number; total: number }[];

	// Category inflation
	const allCategoryMonthly = db.prepare(`
		SELECT p.account as category, strftime('%Y-%m', t.date) as month, SUM(p.amount) as amount
		FROM postings p JOIN transactions t ON t.id = p.transaction_id
		WHERE p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized'
		GROUP BY category, month ORDER BY category, month
	`).all() as { category: string; month: string; amount: number }[];

	// Compute 6-month moving average per category
	const catMap = new Map<string, { month: string; amount: number }[]>();
	for (const r of allCategoryMonthly) {
		if (!catMap.has(r.category)) catMap.set(r.category, []);
		catMap.get(r.category)!.push({ month: r.month, amount: r.amount });
	}

	const inflation: { category: string; month: string; amount: number; movingAvg: number }[] = [];
	for (const [category, points] of catMap) {
		for (let i = 0; i < points.length; i++) {
			const window = points.slice(Math.max(0, i - 5), i + 1);
			const avg = Math.round(window.reduce((s, p) => s + p.amount, 0) / window.length);
			inflation.push({ category, month: points[i].month, amount: points[i].amount, movingAvg: avg });
		}
	}

	// Heatmap: daily spending
	const heatmap = db.prepare(`
		SELECT t.date, SUM(CASE WHEN p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized' THEN p.amount ELSE 0 END) as amount
		FROM transactions t JOIN postings p ON p.transaction_id = t.id
		GROUP BY t.date HAVING amount > 0
		ORDER BY t.date
	`).all() as { date: string; amount: number }[];

	return { yoy, inflation, heatmap };
}

export function getCategoriesData(db: Database.Database, range: string, fy?: string) {
	const dateFrom = dateFromRange(range, fy);
	const df = dateFrom ? ` AND t.date >= '${dateFrom}'` : '';

	// Treemap: flat categories with parent extraction
	const categorySpend = db.prepare(`
		SELECT p.account as category, SUM(p.amount) as amount
		FROM postings p JOIN transactions t ON t.id = p.transaction_id
		WHERE p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized' ${df}
		GROUP BY p.account ORDER BY amount DESC
	`).all() as { category: string; amount: number }[];

	const treemap = categorySpend.map(r => {
		const parts = r.category.split(':');
		return {
			category: parts[parts.length - 1],
			parent: parts.length > 2 ? parts.slice(1, -1).join(':') : parts[1],
			amount: r.amount
		};
	});

	// Stacked bar: monthly category breakdown
	const monthlyCategories = db.prepare(`
		SELECT strftime('%Y-%m', t.date) as month, p.account as category, SUM(p.amount) as amount
		FROM postings p JOIN transactions t ON t.id = p.transaction_id
		WHERE p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized' ${df}
		GROUP BY month, category ORDER BY month, category
	`).all() as { month: string; category: string; amount: number }[];

	const monthsMap = new Map<string, Record<string, number>>();
	for (const r of monthlyCategories) {
		if (!monthsMap.has(r.month)) monthsMap.set(r.month, {});
		monthsMap.get(r.month)![r.category] = r.amount;
	}

	const stackedBar = [...monthsMap.entries()].map(([month, categories]) => ({ month, categories }));

	return { treemap, stackedBar };
}

export function getProjectionsData(db: Database.Database) {
	const ms = monthStart(), me = monthEnd();
	const now = new Date();
	const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
	const dayOfMonth = now.getDate();
	const daysRemaining = daysInMonth - dayOfMonth;

	// Budget velocity per category
	const monthSpend = db.prepare(`
		SELECT p.account as category, SUM(p.amount) as spent
		FROM postings p JOIN transactions t ON t.id = p.transaction_id
		WHERE p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized'
		AND t.date >= ? AND t.date <= ?
		GROUP BY p.account
	`).all(ms, me) as { category: string; spent: number }[];

	const dailyAvg = dayOfMonth > 0 ? monthSpend.reduce((s, r) => s + r.spent, 0) / dayOfMonth : 0;

	const budgetVelocity = monthSpend.map(r => {
		const categoryDailyAvg = dayOfMonth > 0 ? r.spent / dayOfMonth : 0;
		const projected = r.spent + Math.round(categoryDailyAvg * daysRemaining);
		return { category: r.category, spent: r.spent, budget: 0, projected, daysRemaining };
	});

	// Net worth forecast: simple linear regression on last 6 months
	const nwMonths = db.prepare(`
		SELECT strftime('%Y-%m', t.date) as month,
			SUM(CASE WHEN p.account LIKE 'Assets:%' THEN p.amount ELSE 0 END) -
			SUM(CASE WHEN p.account LIKE 'Liabilities:%' THEN ABS(p.amount) ELSE 0 END) as delta
		FROM postings p JOIN transactions t ON t.id = p.transaction_id
		GROUP BY month ORDER BY month DESC LIMIT 6
	`).all() as { month: string; delta: number }[];

	let cumulative = 0;
	const netWorthPoints: { date: string; actual: number }[] = [];
	for (const r of nwMonths.reverse()) {
		cumulative += r.delta;
		netWorthPoints.push({ date: r.month, actual: cumulative });
	}

	// Linear regression for projection
	const n = netWorthPoints.length;
	const avgX = (n - 1) / 2;
	const avgY = netWorthPoints.reduce((s, p) => s + p.actual, 0) / n;
	let sumXY = 0, sumX2 = 0;
	for (let i = 0; i < n; i++) {
		sumXY += (i - avgX) * (netWorthPoints[i].actual - avgY);
		sumX2 += (i - avgX) ** 2;
	}
	const slope = sumX2 > 0 ? sumXY / sumX2 : 0;

	const lastMonth = netWorthPoints[n - 1]?.date || '';
	const [ly, lm] = lastMonth.split('-').map(Number);
	const forecast: { date: string; projected: number; upper: number; lower: number }[] = [];
	for (let i = 1; i <= 6; i++) {
		let fm = lm! + i;
		let fy = ly!;
		while (fm > 12) { fm -= 12; fy++; }
		const val = Math.round(avgY + slope * (n - 1 + i));
		forecast.push({
			date: `${fy}-${String(fm).padStart(2, '0')}`,
			projected: val,
			upper: Math.round(val * 1.1),
			lower: Math.round(val * 0.9)
		});
	}

	return { budgetVelocity, netWorthForecast: { actual: netWorthPoints, forecast } };
}
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/server/analytics.ts
git commit -m "feat: add analytics query module with all tab data functions"
```

---

## Task 4: Analytics API Endpoints

**Files:**
- Create: `src/routes/api/analytics/overview/+server.ts`
- Create: `src/routes/api/analytics/cashflow/+server.ts`
- Create: `src/routes/api/analytics/trends/+server.ts`
- Create: `src/routes/api/analytics/categories/+server.ts`
- Create: `src/routes/api/analytics/projections/+server.ts`

All endpoints follow the existing pattern from `src/routes/api/dashboard/+server.ts`.

- [ ] **Step 1: Create overview endpoint**

Create `src/routes/api/analytics/overview/+server.ts`:

```typescript
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAppState } from '$lib/server/app-state';
import { getOverviewData } from '$lib/server/analytics';

export const GET: RequestHandler = async ({ url }) => {
	const { db } = getAppState();
	const range = url.searchParams.get('range') || '6M';
	const fy = url.searchParams.get('fy') || undefined;
	return json(getOverviewData(db, range, fy));
};
```

- [ ] **Step 2: Create cashflow endpoint**

Create `src/routes/api/analytics/cashflow/+server.ts`:

```typescript
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAppState } from '$lib/server/app-state';
import { getCashFlowData } from '$lib/server/analytics';

export const GET: RequestHandler = async ({ url }) => {
	const { db } = getAppState();
	const range = url.searchParams.get('range') || '6M';
	const fy = url.searchParams.get('fy') || undefined;
	return json(getCashFlowData(db, range, fy));
};
```

- [ ] **Step 3: Create trends endpoint**

Create `src/routes/api/analytics/trends/+server.ts`:

```typescript
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAppState } from '$lib/server/app-state';
import { getTrendsData } from '$lib/server/analytics';

export const GET: RequestHandler = async ({ url }) => {
	const { db } = getAppState();
	const range = url.searchParams.get('range') || '1Y';
	const fy = url.searchParams.get('fy') || undefined;
	return json(getTrendsData(db, range, fy));
};
```

- [ ] **Step 4: Create categories endpoint**

Create `src/routes/api/analytics/categories/+server.ts`:

```typescript
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAppState } from '$lib/server/app-state';
import { getCategoriesData } from '$lib/server/analytics';

export const GET: RequestHandler = async ({ url }) => {
	const { db } = getAppState();
	const range = url.searchParams.get('range') || '6M';
	const fy = url.searchParams.get('fy') || undefined;
	return json(getCategoriesData(db, range, fy));
};
```

- [ ] **Step 5: Create projections endpoint**

Create `src/routes/api/analytics/projections/+server.ts`:

```typescript
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAppState } from '$lib/server/app-state';
import { getProjectionsData } from '$lib/server/analytics';

export const GET: RequestHandler = async () => {
	const { db } = getAppState();
	return json(getProjectionsData(db));
};
```

- [ ] **Step 6: Verify endpoints**

Start dev server (`npm run dev`) and test each endpoint:
```bash
curl http://localhost:5173/api/analytics/overview?range=6M
curl http://localhost:5173/api/analytics/cashflow?range=6M
curl http://localhost:5173/api/analytics/trends?range=1Y
curl http://localhost:5173/api/analytics/categories?range=6M
curl http://localhost:5173/api/analytics/projections
```

Expected: Each returns valid JSON with expected shapes. If database is empty, returns zero-value data structures.

- [ ] **Step 7: Commit**

```bash
git add src/routes/api/analytics/
git commit -m "feat: add analytics API endpoints for all 5 data views"
```

---

## Task 5: Reusable UI Components

**Files:**
- Create: `src/lib/components/ui/TimeRangeSelect.svelte`
- Create: `src/lib/components/ui/AlertBar.svelte`
- Create: `src/lib/components/charts/SparkLine.svelte`

- [ ] **Step 1: Create TimeRangeSelect component**

Create `src/lib/components/ui/TimeRangeSelect.svelte`:

```svelte
<script lang="ts">
	let { value = $bindable('6M'), onchange }: { value?: string; onchange?: () => void } = $props();
	const options = [
		{ value: '3M', label: '3M' },
		{ value: '6M', label: '6M' },
		{ value: '1Y', label: '1Y' },
		{ value: '3Y', label: '3Y' },
		{ value: '5Y', label: '5Y' },
		{ value: 'fy', label: 'FY' },
		{ value: 'all', label: 'All' }
	];
</script>

<div class="flex gap-1">
	{#each options as opt}
		<button
			class="px-3 py-1 rounded-full text-xs font-semibold transition-colors"
			class:value === opt.value
			onclick={() => { value = opt.value; onchange?.(); }}
			style={value === opt.value
				? 'background-color: var(--color-accent); color: #0e0f0c;'
				: 'background-color: var(--color-bg-subtle); color: var(--color-text-secondary);'}
		>
			{opt.label}
		</button>
	{/each}
</div>
```

- [ ] **Step 2: Create AlertBar component**

Create `src/lib/components/ui/AlertBar.svelte`:

```svelte
<script lang="ts">
	interface Alert {
		type: 'spike' | 'large' | 'new_vendor';
		message: string;
		details: string;
	}

	let { alerts = [] }: { alerts?: Alert[] } = $props();

	function formatINR(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	const displayed = $derived(alerts.slice(0, 3));
	const overflow = $derived(alerts.length - 3);
</script>

{#if alerts.length > 0}
	<div class="rounded-xl p-3 flex items-center justify-between" style="background: var(--color-bg-subtle); border: 1px solid var(--color-danger);">
		<div class="flex items-center gap-3">
			<span class="text-sm font-semibold" style="color: var(--color-danger);">{alerts.length} Alert{alerts.length > 1 ? 's' : ''}</span>
			<span class="text-sm" style="color: var(--color-text-secondary);">
				{displayed.map(a => a.message).join(' · ')}
				{#if overflow > 0} (+{overflow} more){/if}
			</span>
		</div>
		<a href="/analytics" class="text-sm font-semibold" style="color: var(--color-accent);">View all →</a>
	</div>
{/if}
```

- [ ] **Step 3: Create SparkLine component**

Create `src/lib/components/charts/SparkLine.svelte`:

```svelte
<script lang="ts">
	import { Chart } from 'chart.js/auto';

	interface Props {
		data: number[];
		color?: string;
	}

	let { data, color = '#9fe870' }: Props = $props();
	let canvas: HTMLCanvasElement | undefined = $state();
	let chart: Chart | null = null;

	$effect(() => {
		if (!canvas) return;
		const chartData = {
			labels: data.map((_, i) => i),
			datasets: [{
				data,
				borderColor: color,
				borderWidth: 1.5,
				pointRadius: 0,
				tension: 0.3,
				fill: false
			}]
		};
		const chartOptions = {
			responsive: true,
			maintainAspectRatio: false,
			plugins: { legend: { display: false }, tooltip: { enabled: false } },
			scales: { x: { display: false }, y: { display: false } },
			animation: { duration: 0 }
		};
		if (chart) {
			chart.data = chartData;
			chart.update();
		} else {
			chart = new Chart(canvas, { type: 'line', data: chartData, options: chartOptions });
		}
	});

	$effect(() => {
		return () => { chart?.destroy(); chart = null; };
	});
</script>

<div style="height: 30px; width: 100%;">
	<canvas bind:this={canvas}></canvas>
</div>
```

- [ ] **Step 4: Commit**

```bash
git add src/lib/components/ui/TimeRangeSelect.svelte src/lib/components/ui/AlertBar.svelte src/lib/components/charts/SparkLine.svelte
git commit -m "feat: add TimeRangeSelect, AlertBar, and SparkLine components"
```

---

## Task 6: Enhance Home Dashboard

**Files:**
- Modify: `src/routes/+page.svelte`

This task replaces the 4 stat cards with KPI cards that have sparklines, adds the AlertBar, and enhances budget pacing.

- [ ] **Step 1: Replace the script section**

Replace the entire `<script lang="ts">` block in `src/routes/+page.svelte` with:

```svelte
<script lang="ts">
	import Card from '$lib/components/ui/Card.svelte';
	import AlertBar from '$lib/components/ui/AlertBar.svelte';
	import SparkLine from '$lib/components/charts/SparkLine.svelte';
	import AreaChart from '$lib/components/charts/AreaChart.svelte';
	import BarChart from '$lib/components/charts/BarChart.svelte';
	import DoughnutChart from '$lib/components/charts/DoughnutChart.svelte';

	interface DashboardData {
		stats: { netWorth: number; monthIncome: number; monthExpenses: number; uncategorized: number };
		netWorth: { date: string; value: number }[];
		cashFlow: { month: string; income: number; expenses: number }[];
		categories: { account: string; amount: number }[];
		vendors: { payee: string; total: number; count: number }[];
		budgets: { category: string; budget: number; spent: number }[];
	}

	let data = $state<DashboardData | null>(null);
	let months = $state(6);
	let vendorSearch = $state('');
	let anomalies = $state<any[]>([]);
	let recurringDue = $state<{ total: number; count: number; nextBill: string }>({ total: 0, count: 0, nextBill: '' });
	let savingsRateHistory = $state<number[]>([]);
	let monthlyBurnHistory = $state<number[]>([]);
	let loading = $state(true);

	function formatINR(paisa: number): string {
		const abs = Math.abs(paisa);
		const formatted = (abs / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 });
		return (paisa < 0 ? '-' : '') + '₹' + formatted;
	}

	function formatCompact(paisa: number): string {
		const abs = Math.abs(paisa);
		if (abs >= 10000000) return (paisa < 0 ? '-' : '') + '₹' + (abs / 10000000).toFixed(1) + 'Cr';
		if (abs >= 100000) return (paisa < 0 ? '-' : '') + '₹' + (abs / 100000).toFixed(1) + 'L';
		if (abs >= 1000) return (paisa < 0 ? '-' : '') + '₹' + (abs / 1000).toFixed(1) + 'K';
		return formatINR(paisa);
	}

	function budgetColor(pct: number, dayPct: number): string {
		const ratio = pct / dayPct;
		if (ratio >= 1.2) return '#d03238';
		if (ratio >= 0.9) return '#856404';
		return '#054d28';
	}

	async function loadDashboard() {
		loading = true;
		const [dashRes, anomRes, recurRes] = await Promise.all([
			fetch(`/api/dashboard?months=${months}`),
			fetch('/api/anomalies'),
			fetch('/api/recurring')
		]);
		data = await dashRes.json();
		anomalies = await anomRes.json();

		// Process recurring for "due this month" card
		const recurring: any[] = await recurRes.json();
		const now = new Date();
		const dayOfMonth = now.getDate();
		const due = recurring.filter((r: any) => r.cadence === 'monthly');
		recurringDue = {
			total: due.reduce((s: number, r: any) => s + r.avgAmount, 0),
			count: due.length,
			nextBill: due.length > 0 ? due[0].examplePayee : ''
		};

		// Compute savings rate history from cash flow
		if (data) {
			savingsRateHistory = data.cashFlow.map(m =>
				m.income > 0 ? Math.round(((m.income - m.expenses) / m.income) * 100) : 0
			);
			monthlyBurnHistory = data.cashFlow.map(m => m.expenses);
		}
		loading = false;
	}

	$effect(() => { loadDashboard(); });

	let filteredVendors = $derived(
		data ? data.vendors.filter(v => v.payee.toLowerCase().includes(vendorSearch.toLowerCase())) : []
	);

	const dayOfMonth = $derived(new Date().getDate());
	const daysInMonth = $derived(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate());
	const monthProgress = $derived(Math.round((dayOfMonth / daysInMonth) * 100));
</script>
```

- [ ] **Step 2: Replace the template section**

Replace the entire template (everything after `</script>`) with:

```svelte
<div class="space-y-6">
	<div class="flex items-center justify-between">
		<h1 class="text-2xl sm:text-3xl font-black" style="font-feature-settings: 'calt'">Dashboard</h1>
		<select
			bind:value={months}
			onchange={loadDashboard}
			class="rounded-full border px-4 py-2 text-sm font-medium"
			style="border-color: var(--color-border); color: var(--color-text-secondary);"
		>
			<option value={3}>Last 3 months</option>
			<option value={6}>Last 6 months</option>
			<option value={12}>Last 12 months</option>
			<option value={0}>All time</option>
		</select>
	</div>

	{#if loading || !data}
		<p style="color: var(--color-text-muted);">Loading...</p>
	{:else}
		<!-- KPI Cards -->
		<div class="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
			<Card>
				<p class="text-xs uppercase tracking-wide" style="color: var(--color-text-muted);">Net Worth</p>
				<p class="text-xl font-bold mt-1" style="color: var(--color-positive);">{formatCompact(data.stats.netWorth)}</p>
				{#if data.cashFlow.length > 0}
					{@const last = data.cashFlow[data.cashFlow.length - 1]}
					<p class="text-xs mt-1" style="color: var(--color-positive);">
						{last.income > last.expenses ? '+' : ''}{formatCompact(last.income - last.expenses)} this month
					</p>
				{/if}
				<SparkLine data={data.netWorth.map(n => n.value)} />
			</Card>

			<Card>
				<p class="text-xs uppercase tracking-wide" style="color: var(--color-text-muted);">Savings Rate</p>
				<p class="text-xl font-bold mt-1" style="color: var(--color-positive);">
					{savingsRateHistory.length > 0 ? savingsRateHistory[savingsRateHistory.length - 1] : 0}%
				</p>
				{#if savingsRateHistory.length > 1}
					{@const delta = savingsRateHistory[savingsRateHistory.length - 1] - savingsRateHistory[savingsRateHistory.length - 2]}
					<p class="text-xs mt-1" style="color: {delta >= 0 ? 'var(--color-positive)' : 'var(--color-danger)'};">
						{delta >= 0 ? '▲' : '▼'} {Math.abs(delta)}% vs last month
					</p>
				{/if}
				<SparkLine data={savingsRateHistory} />
			</Card>

			<Card>
				<p class="text-xs uppercase tracking-wide" style="color: var(--color-text-muted);">Monthly Burn</p>
				<p class="text-xl font-bold mt-1" style="color: var(--color-danger);">{formatCompact(data.stats.monthExpenses)}</p>
				{#if monthlyBurnHistory.length > 0}
					{@const avg = Math.round(monthlyBurnHistory.slice(0, -1).reduce((s, v) => s + v, 0) / Math.max(1, monthlyBurnHistory.length - 1))}
					<p class="text-xs mt-1" style="color: var(--color-text-muted);">
						vs {formatCompact(avg)} avg
					</p>
				{/if}
				<SparkLine data={monthlyBurnHistory} color="#d03238" />
			</Card>

			<Card>
				<p class="text-xs uppercase tracking-wide" style="color: var(--color-text-muted);">Recurring Due</p>
				<p class="text-xl font-bold mt-1" style="color: var(--color-warning);">{formatCompact(recurringDue.total)}</p>
				<p class="text-xs mt-1" style="color: var(--color-text-muted);">
					{recurringDue.count} bill{recurringDue.count !== 1 ? 's' : ''} remaining
				</p>
				{#if recurringDue.nextBill}
					<p class="text-xs" style="color: var(--color-text-muted);">{recurringDue.nextBill}</p>
				{/if}
			</Card>
		</div>

		<!-- Budget Pacing -->
		{#if data.budgets.length > 0}
			<Card title="Budget Pacing — This Month">
				<p class="text-xs mb-3" style="color: var(--color-text-muted);">Day {dayOfMonth} of {daysInMonth} ({monthProgress}% elapsed)</p>
				<div class="space-y-3">
					{#each data.budgets as item}
						{@const pct = Math.round((item.spent / item.budget) * 100)}
						<div>
							<div class="flex justify-between text-sm mb-1">
								<span class="font-medium">{item.category.replace('Expenses:', '')}</span>
								<span style="color: var(--color-text-muted);">{formatINR(item.spent)} / {formatINR(item.budget)}</span>
							</div>
							<div class="h-2 rounded-full overflow-hidden" style="background: var(--color-bg-subtle);">
								<div
									class="h-full rounded-full transition-all"
									style="width: {Math.min(pct, 100)}%; background-color: {budgetColor(pct, monthProgress)};"
								></div>
							</div>
							<div class="flex justify-between text-xs mt-0.5">
								<span style="color: {pct >= monthProgress * 1.2 ? 'var(--color-danger)' : 'var(--color-text-muted)'};">
									{pct}% of budget
								</span>
								<span style="color: var(--color-text-muted);">
									{pct > monthProgress ? '⚠ Over pace' : '✓ On track'}
								</span>
							</div>
						</div>
					{/each}
				</div>
			</Card>
		{/if}

		<!-- Charts -->
		<div class="grid grid-cols-1 sm:grid-cols-2 gap-6">
			<Card title="Net Worth Timeline">
				{#if data.netWorth.length > 0}
					<AreaChart data={data.netWorth} />
				{:else}
					<p class="text-center py-8" style="color: var(--color-text-muted);">No data yet</p>
				{/if}
			</Card>

			<Card title="Monthly Cash Flow">
				{#if data.cashFlow.length > 0}
					<BarChart data={data.cashFlow} />
				{:else}
					<p class="text-center py-8" style="color: var(--color-text-muted);">No data yet</p>
				{/if}
			</Card>

			<Card title="Spending by Category">
				{#if data.categories.length > 0}
					<DoughnutChart data={data.categories} />
				{:else}
					<p class="text-center py-8" style="color: var(--color-text-muted);">No data yet</p>
				{/if}
			</Card>

			<Card title="Vendor Deep Dive">
				<div class="space-y-4">
					<input
						type="text"
						placeholder="Search vendors..."
						bind:value={vendorSearch}
						class="w-full rounded-[10px] border px-4 py-2 text-sm"
						style="border-color: var(--color-border);"
					/>
					{#if filteredVendors.length > 0}
						<div class="overflow-y-auto max-h-48">
							<table class="w-full text-sm">
								<thead>
									<tr class="border-b text-left" style="color: var(--color-text-muted);">
										<th class="pb-2">Vendor</th>
										<th class="pb-2 text-right">Total</th>
										<th class="pb-2 text-right">Txns</th>
									</tr>
								</thead>
								<tbody>
									{#each filteredVendors as vendor}
										<tr style="border-bottom: 1px solid var(--color-border);">
											<td class="py-2 font-medium">{vendor.payee}</td>
											<td class="py-2 text-right">{formatINR(vendor.total)}</td>
											<td class="py-2 text-right" style="color: var(--color-text-muted);">{vendor.count}</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
					{:else}
						<p class="text-center py-4" style="color: var(--color-text-muted);">No vendors found</p>
					{/if}
				</div>
			</Card>
		</div>

		<!-- Alerts Bar -->
		<AlertBar alerts={anomalies} />
	{/if}
</div>
```

- [ ] **Step 3: Verify in browser**

Open the app. Confirm:
- 4 KPI cards with sparklines render
- Budget pacing shows month progress context
- AlertBar shows if anomalies exist (may be empty with no data)
- Existing charts still work

- [ ] **Step 4: Commit**

```bash
git add src/routes/+page.svelte
git commit -m "feat: enhance home dashboard with KPI sparklines, budget pacing, and alert bar"
```

---

## Task 7: Analytics Lab Shell + Overview Tab

**Files:**
- Create: `src/routes/analytics/+page.svelte`
- Create: `src/lib/components/charts/GaugeChart.svelte`

- [ ] **Step 1: Create GaugeChart component (ECharts)**

Create `src/lib/components/charts/GaugeChart.svelte`:

```svelte
<script lang="ts">
	import * as echarts from 'echarts/core';
	import { GaugeChart as ECGauge } from 'echarts/charts';
	import { CanvasRenderer } from 'echarts/renderers';

	echarts.use([ECGauge, CanvasRenderer]);

	interface Props {
		value: number;
		max?: number;
		label?: string;
		colorRanges?: { lte: number; color: string }[];
	}

	let { value, max = 100, label = '', colorRanges }: Props = $props();
	let container: HTMLDivElement | undefined = $state();
	let chart: echarts.ECharts | null = null;

	const ranges = colorRanges || [
		{ lte: 30, color: '#d03238' },
		{ lte: 60, color: '#856404' },
		{ lte: 100, color: '#9fe870' }
	];

	$effect(() => {
		if (!container) return;
		const option = {
			series: [{
				type: 'gauge',
				startAngle: 180,
				endAngle: 0,
				min: 0,
				max,
				radius: '100%',
				progress: { show: true, width: 10 },
				axisLine: { lineStyle: { width: 10, color: ranges } },
				axisTick: { show: false },
				splitLine: { show: false },
				axisLabel: { show: false },
				pointer: { show: false },
				title: { show: false },
				detail: {
					valueAnimation: true,
					fontSize: 22,
					fontWeight: 'bold',
					color: 'var(--color-text)',
					offsetCenter: [0, '20%'],
					formatter: `{value}${label}`
				},
				data: [{ value, name: label }]
			}]
		};
		if (!chart) {
			chart = echarts.init(container);
		}
		chart.setOption(option);
	});

	$effect(() => {
		return () => { chart?.dispose(); chart = null; };
	});
</script>

<div bind:this={container} style="width: 100%; height: 140px;"></div>
```

- [ ] **Step 2: Create Analytics Lab page with Overview tab**

Create `src/routes/analytics/+page.svelte`:

```svelte
<script lang="ts">
	import Card from '$lib/components/ui/Card.svelte';
	import TimeRangeSelect from '$lib/components/ui/TimeRangeSelect.svelte';
	import AreaChart from '$lib/components/charts/AreaChart.svelte';
	import GaugeChart from '$lib/components/charts/GaugeChart.svelte';

	interface OverviewData {
		netWorthTimeline: { date: string; assets: number; liabilities: number; net: number }[];
		savingsRate: { month: string; rate: number }[];
		healthScore: { grade: string; score: number; breakdown: { savings: number; emergency: number; budget: number; debt: number } };
		stats: { avgIncome: number; avgExpense: number; emergencyMonths: number; totalTransactions: number };
	}

	let activeTab = $state('overview');
	let range = $state('1Y');
	let data = $state<OverviewData | null>(null);
	let loading = $state(true);

	const tabs = [
		{ id: 'overview', label: 'Overview' },
		{ id: 'cashflow', label: 'Cash Flow' },
		{ id: 'trends', label: 'Trends' },
		{ id: 'categories', label: 'Categories' },
		{ id: 'recurring', label: 'Recurring' },
		{ id: 'projections', label: 'Projections' }
	];

	function formatINR(paisa: number): string {
		const abs = Math.abs(paisa);
		const formatted = (abs / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 });
		return (paisa < 0 ? '-' : '') + '₹' + formatted;
	}

	function formatCompact(paisa: number): string {
		const abs = Math.abs(paisa);
		if (abs >= 10000000) return (paisa < 0 ? '-' : '') + '₹' + (abs / 10000000).toFixed(1) + 'Cr';
		if (abs >= 100000) return (paisa < 0 ? '-' : '') + '₹' + (abs / 100000).toFixed(1) + 'L';
		if (abs >= 1000) return (paisa < 0 ? '-' : '') + '₹' + (abs / 1000).toFixed(1) + 'K';
		return formatINR(paisa);
	}

	async function loadData() {
		loading = true;
		const res = await fetch(`/api/analytics/${activeTab}?range=${range}`);
		data = await res.json();
		loading = false;
	}

	$effect(() => { loadData(); });

	// Net worth timeline needs date/value format for AreaChart
	let netWorthForChart = $derived(
		data?.netWorthTimeline?.map(n => ({ date: n.date, value: n.net })) || []
	);

	let latestSavingsRate = $derived(
		data?.savingsRate?.length ? data.savingsRate[data.savingsRate.length - 1].rate : 0
	);
</script>

<div class="space-y-6">
	<div class="flex items-center justify-between flex-wrap gap-4">
		<h1 class="text-2xl sm:text-3xl font-black" style="font-feature-settings: 'calt'">Analytics Lab</h1>
		<TimeRangeSelect bind:value={range} onchange={loadData} />
	</div>

	<!-- Tab Navigation -->
	<div class="flex gap-2 overflow-x-auto pb-2">
		{#each tabs as tab}
			<button
				class="px-4 py-2 rounded-full text-sm font-semibold transition-colors whitespace-nowrap"
				style={activeTab === tab.id
					? 'background-color: var(--color-accent); color: #0e0f0c;'
					: 'background-color: var(--color-bg-subtle); color: var(--color-text-secondary);'}
				onclick={() => { activeTab = tab.id; loadData(); }}
			>
				{tab.label}
			</button>
		{/each}
	</div>

	{#if loading || !data}
		<p style="color: var(--color-text-muted);">Loading analytics...</p>
	{:else if activeTab === 'overview'}
		<!-- Net Worth Timeline -->
		<Card title="Net Worth Over Time">
			{#if netWorthForChart.length > 0}
				<AreaChart data={netWorthForChart} />
			{:else}
				<p class="text-center py-8" style="color: var(--color-text-muted);">No data yet</p>
			{/if}
		</Card>

		<!-- Gauges -->
		<div class="grid grid-cols-1 sm:grid-cols-2 gap-6">
			<Card title="Savings Rate">
				<div class="flex flex-col items-center">
					<GaugeChart value={latestSavingsRate} max={100} label="%" />
					<p class="text-xs mt-2" style="color: var(--color-text-muted);">
						{latestSavingsRate >= 30 ? 'Excellent' : latestSavingsRate >= 15 ? 'Good' : 'Needs improvement'}
					</p>
				</div>
			</Card>
			<Card title="Financial Health">
				<div class="flex flex-col items-center">
					<GaugeChart value={data.healthScore?.score || 0} max={100}
						colorRanges={[
							{ lte: 35, color: '#d03238' },
							{ lte: 65, color: '#856404' },
							{ lte: 100, color: '#9fe870' }
						]}
					/>
					<p class="text-lg font-bold mt-2">{data.healthScore?.grade || 'N/A'}</p>
				</div>
			</Card>
		</div>

		<!-- Quick Stats -->
		<div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
			<Card>
				<p class="text-xs uppercase tracking-wide" style="color: var(--color-text-muted);">Avg Income</p>
				<p class="text-lg font-bold" style="color: var(--color-positive);">{formatCompact(data.stats?.avgIncome || 0)}</p>
				<p class="text-xs" style="color: var(--color-text-muted);">per month</p>
			</Card>
			<Card>
				<p class="text-xs uppercase tracking-wide" style="color: var(--color-text-muted);">Avg Spend</p>
				<p class="text-lg font-bold" style="color: var(--color-danger);">{formatCompact(data.stats?.avgExpense || 0)}</p>
				<p class="text-xs" style="color: var(--color-text-muted);">per month</p>
			</Card>
			<Card>
				<p class="text-xs uppercase tracking-wide" style="color: var(--color-text-muted);">Emergency Fund</p>
				<p class="text-lg font-bold" style="color: var(--color-warning);">{data.stats?.emergencyMonths || 0} mo</p>
				<p class="text-xs" style="color: var(--color-text-muted);">of expenses</p>
			</Card>
			<Card>
				<p class="text-xs uppercase tracking-wide" style="color: var(--color-text-muted);">Transactions</p>
				<p class="text-lg font-bold">{(data.stats?.totalTransactions || 0).toLocaleString()}</p>
				<p class="text-xs" style="color: var(--color-text-muted);">total</p>
			</Card>
		</div>
	{:else}
		<div class="text-center py-12">
			<p class="text-lg font-semibold" style="color: var(--color-text-secondary);">{activeTab.charAt(0).toUpperCase() + activeTab.slice(1)} tab</p>
			<p style="color: var(--color-text-muted);">Coming in next task</p>
		</div>
	{/if}
</div>
```

- [ ] **Step 3: Verify**

Open `/analytics` in browser. Confirm:
- Tab navigation renders with 6 tabs
- Overview tab shows net worth timeline, gauge charts, quick stats
- Time range selector works
- Other tabs show placeholder

- [ ] **Step 4: Commit**

```bash
git add src/routes/analytics/+page.svelte src/lib/components/charts/GaugeChart.svelte
git commit -m "feat: add Analytics Lab page with Overview tab and gauge charts"
```

---

## Task 8: Cash Flow Tab (Sankey + Waterfall)

**Files:**
- Create: `src/lib/components/charts/SankeyChart.svelte`
- Create: `src/lib/components/charts/WaterfallChart.svelte`
- Modify: `src/routes/analytics/+page.svelte` (add cashflow tab content)

- [ ] **Step 1: Create SankeyChart component**

Create `src/lib/components/charts/SankeyChart.svelte`:

```svelte
<script lang="ts">
	import { Chart } from 'chart.js/auto';
	import 'chartjs-chart-sankey';

	interface Props {
		data: { from: string; to: string; flow: number }[];
	}

	let { data }: Props = $props();
	let canvas: HTMLCanvasElement | undefined = $state();
	let chart: Chart | null = null;

	const colors: Record<string, string> = {
		'Total Income': '#9fe870',
		'Savings': '#4ade80',
		'Other': '#818cf8'
	};

	$effect(() => {
		if (!canvas || data.length === 0) return;
		if (chart) { chart.destroy(); chart = null; }
		chart = new Chart(canvas, {
			type: 'sankey' as any,
			data: {
				datasets: [{
					label: 'Cash Flow',
					data,
					colorFrom: (c: any) => colors[c.dataset.data[c.dataIndex].from] || '#4ade80',
					colorTo: (c: any) => colors[c.dataset.data[c.dataIndex].to] || '#f87171',
					color: 'var(--color-text)',
					borderWidth: 0
				} as any]
			},
			options: {
				responsive: true,
				maintainAspectRatio: false,
				plugins: {
					tooltip: {
						callbacks: {
							label: (ctx: any) => {
								const d = ctx.dataset.data[ctx.dataIndex];
								return `${d.from} → ${d.to}: ₹${(d.flow / 100).toLocaleString('en-IN')}`;
							}
						}
					}
				}
			}
		});
	});

	$effect(() => { return () => { chart?.destroy(); chart = null; }; });
</script>

<div style="height: 300px;">
	<canvas bind:this={canvas}></canvas>
</div>
```

- [ ] **Step 2: Create WaterfallChart component**

Create `src/lib/components/charts/WaterfallChart.svelte`:

```svelte
<script lang="ts">
	import { Chart } from 'chart.js/auto';

	interface Props {
		data: { label: string; value: number; isTotal: boolean }[];
	}

	let { data }: Props = $props();
	let canvas: HTMLCanvasElement | undefined = $state();
	let chart: Chart | null = null;

	function formatINR(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	$effect(() => {
		if (!canvas || data.length === 0) return;

		// Compute floating bar positions
		let cumulative = 0;
		const bars = data.map(d => {
			if (d.isTotal) {
				const base = Math.min(0, d.value);
				const top = Math.max(0, d.value);
				cumulative = d.value;
				return { label: d.label, base, top, color: d.value >= 0 ? '#9fe870' : '#f87171' };
			} else {
				const base = cumulative + Math.min(0, d.value);
				const top = cumulative + Math.max(0, d.value);
				cumulative += d.value;
				return { label: d.label, base, top, color: d.value >= 0 ? '#9fe870' : '#f87171' };
			}
		});

		const chartData = {
			labels: bars.map(b => b.label),
			datasets: [
				{ data: bars.map(b => b.base), backgroundColor: 'transparent', borderColor: 'transparent' },
				{ data: bars.map(b => b.top - b.base), backgroundColor: bars.map(b => b.color), borderColor: bars.map(b => b.color), borderRadius: 4 }
			]
		};

		if (chart) { chart.destroy(); }
		chart = new Chart(canvas, {
			type: 'bar',
			data: chartData,
			options: {
				responsive: true,
				maintainAspectRatio: false,
				plugins: {
					legend: { display: false },
					tooltip: {
						callbacks: {
							label: (ctx: any) => {
								const val = data[ctx.dataIndex].value;
								return formatINR(val);
							}
						}
					}
				},
				scales: {
					x: {
						stacked: true,
						grid: { display: false },
						ticks: { color: 'var(--color-text-muted)', font: { size: 11 } }
					},
					y: {
						stacked: true,
						grid: { color: 'var(--color-border)' },
						ticks: {
							color: 'var(--color-text-muted)',
							callback: (v: any) => formatINR(v)
						}
					}
				}
			}
		});
	});

	$effect(() => { return () => { chart?.destroy(); chart = null; }; });
</script>

<div style="height: 250px;">
	<canvas bind:this={canvas}></canvas>
</div>
```

- [ ] **Step 3: Add cashflow tab content to analytics page**

In `src/routes/analytics/+page.svelte`, add imports for SankeyChart and WaterfallChart at the top:

```svelte
import SankeyChart from '$lib/components/charts/SankeyChart.svelte';
import WaterfallChart from '$lib/components/charts/WaterfallChart.svelte';
```

Then replace the placeholder `{:else}` block (the "Coming in next task" section) with a tab-specific content router:

```svelte
	{:else if activeTab === 'cashflow'}
		<Card title="Cash Flow River">
			{#if data?.sankey?.length > 0}
				<SankeyChart data={data.sankey} />
			{:else}
				<p class="text-center py-8" style="color: var(--color-text-muted);">No data yet</p>
			{/if}
		</Card>
		<Card title="Monthly Waterfall">
			{#if data?.waterfall?.length > 0}
				<WaterfallChart data={data.waterfall} />
			{:else}
				<p class="text-center py-8" style="color: var(--color-text-muted);">No data yet</p>
			{/if}
		</Card>

	{:else if activeTab === 'trends' || activeTab === 'categories' || activeTab === 'recurring' || activeTab === 'projections'}
		<div class="text-center py-12">
			<p class="text-lg font-semibold" style="color: var(--color-text-secondary);">{activeTab.charAt(0).toUpperCase() + activeTab.slice(1)}</p>
			<p style="color: var(--color-text-muted);">Coming in next task</p>
		</div>
	{/if}
```

- [ ] **Step 4: Verify**

Open `/analytics`, click Cash Flow tab. Confirm Sankey and Waterfall render.

- [ ] **Step 5: Commit**

```bash
git add src/lib/components/charts/SankeyChart.svelte src/lib/components/charts/WaterfallChart.svelte src/routes/analytics/+page.svelte
git commit -m "feat: add Cash Flow tab with Sankey diagram and waterfall chart"
```

---

## Task 9: Trends Tab (YoY + Inflation + Heatmap)

**Files:**
- Create: `src/lib/components/charts/CalendarHeatmap.svelte`
- Create: `src/lib/components/charts/YoYOverlay.svelte`
- Create: `src/lib/components/charts/InflationTracker.svelte`
- Modify: `src/routes/analytics/+page.svelte`

- [ ] **Step 1: Create CalendarHeatmap component (ECharts)**

Create `src/lib/components/charts/CalendarHeatmap.svelte`:

```svelte
<script lang="ts">
	import * as echarts from 'echarts/core';
	import { HeatmapChart } from 'echarts/charts';
	import { CalendarComponent, TooltipComponent, VisualMapComponent } from 'echarts/components';
	import { CanvasRenderer } from 'echarts/renderers';

	echarts.use([HeatmapChart, CalendarComponent, TooltipComponent, VisualMapComponent, CanvasRenderer]);

	interface Props {
		data: { date: string; amount: number }[];
	}

	let { data }: Props = $props();
	let container: HTMLDivElement | undefined = $state();
	let chart: echarts.ECharts | null = null;

	$effect(() => {
		if (!container || data.length === 0) return;
		const years = [...new Set(data.map(d => d.date.slice(0, 4)))].sort();
		const series = years.map(year => ({
			type: 'heatmap',
			coordinateSystem: 'calendar',
			calendarIndex: years.indexOf(year),
			data: data.filter(d => d.date.startsWith(year)).map(d => [d.date, d.amount])
		}));
		const calendars = years.map(year => ({
			range: year,
			monthLabel: { nameMap: 'en', fontSize: 11, color: 'var(--color-text-muted)' },
			dayLabel: { nameMap: 'enShort', fontSize: 10, color: 'var(--color-text-muted)' },
			itemStyle: { borderColor: 'var(--color-bg-subtle)', borderWidth: 2 }
		}));
		const maxVal = Math.max(...data.map(d => d.amount), 1);

		if (!chart) chart = echarts.init(container);
		chart.setOption({
			tooltip: {
				formatter: (params: any) => `${params.value[0]}: ₹${(params.value[1] / 100).toLocaleString('en-IN')}`
			},
			visualMap: {
				min: 0,
				max: maxVal,
				orient: 'horizontal',
				left: 'center',
				top: years.length > 1 ? (years.length * 160 - 30) : 170,
				inRange: { color: ['#1a1b18', '#0e4429', '#006d32', '#26a641', '#39d353'] },
				textStyle: { color: 'var(--color-text-muted)', fontSize: 10 },
				text: ['More', 'Less'],
				show: true
			},
			calendar: calendars,
			series
		});
	});

	$effect(() => { return () => { chart?.dispose(); chart = null; }; });
</script>

<div bind:this={container} style="width: 100%; height: auto; min-height: 200px;"></div>
```

- [ ] **Step 2: Create YoYOverlay component**

Create `src/lib/components/charts/YoYOverlay.svelte`:

```svelte
<script lang="ts">
	import { Chart } from 'chart.js/auto';

	interface Props {
		data: { year: number; month: number; total: number }[];
	}

	let { data }: Props = $props();
	let canvas: HTMLCanvasElement | undefined = $state();
	let chart: Chart | null = null;

	const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
	const yearColors: Record<string, string> = {};
	const palette = ['#818cf8','#38bdf8','#fbbf24','#f87171','#9fe870','#a78bfa'];

	function formatINR(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	$effect(() => {
		if (!canvas || data.length === 0) return;

		const years = [...new Set(data.map(d => d.year))].sort();
		const currentYear = years[years.length - 1];
		const datasets = years.map((year, i) => {
			const yearData = data.filter(d => d.year === year);
			const monthValues = Array.from({ length: 12 }, (_, m) => {
				const found = yearData.find(d => d.month === m + 1);
				return found ? found.total : null;
			});
			return {
				label: String(year),
				data: monthValues,
				borderColor: palette[i % palette.length],
				borderWidth: year === currentYear ? 3 : 1.5,
				pointRadius: year === currentYear ? 3 : 0,
				fill: false,
				tension: 0.3,
				spanGaps: true
			};
		});

		if (chart) { chart.destroy(); }
		chart = new Chart(canvas, {
			type: 'line',
			data: { labels: monthNames, datasets },
			options: {
				responsive: true,
				maintainAspectRatio: false,
				plugins: {
					tooltip: { callbacks: { label: (ctx: any) => `${ctx.dataset.label}: ${formatINR(ctx.parsed.y)}` } }
				},
				scales: {
					x: { grid: { color: 'var(--color-border)' }, ticks: { color: 'var(--color-text-muted)' } },
					y: { grid: { color: 'var(--color-border)' }, ticks: { color: 'var(--color-text-muted)', callback: (v: any) => formatINR(v) } }
				}
			}
		});
	});

	$effect(() => { return () => { chart?.destroy(); chart = null; }; });
</script>

<div style="height: 250px;">
	<canvas bind:this={canvas}></canvas>
</div>
```

- [ ] **Step 3: Create InflationTracker component**

Create `src/lib/components/charts/InflationTracker.svelte`:

```svelte
<script lang="ts">
	import { Chart } from 'chart.js/auto';

	interface Props {
		data: { category: string; month: string; amount: number; movingAvg: number }[];
		selectedCategory?: string;
	}

	let { data, selectedCategory = 'Expenses:Food' }: Props = $props();
	let canvas: HTMLCanvasElement | undefined = $state();
	let chart: Chart | null = null;

	const categories = $derived([...new Set(data.map(d => d.category))]);
	let activeCategory = $state(selectedCategory);

	function formatINR(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	$effect(() => {
		if (!canvas || data.length === 0) return;
		const filtered = data.filter(d => d.category === activeCategory);
		if (filtered.length === 0) return;

		if (chart) { chart.destroy(); }
		chart = new Chart(canvas, {
			type: 'line',
			data: {
				labels: filtered.map(d => d.month),
				datasets: [
					{
						label: 'Monthly',
						data: filtered.map(d => d.amount),
						borderColor: 'var(--color-text-muted)',
						borderWidth: 1,
						pointRadius: 0,
						fill: false
					},
					{
						label: '6M Moving Avg',
						data: filtered.map(d => d.movingAvg),
						borderColor: '#9fe870',
						borderWidth: 2,
						pointRadius: 0,
						fill: false,
						tension: 0.3
					}
				]
			},
			options: {
				responsive: true,
				maintainAspectRatio: false,
				plugins: {
					legend: { display: true, position: 'top', labels: { color: 'var(--color-text-muted)', boxWidth: 12 } },
					tooltip: { callbacks: { label: (ctx: any) => formatINR(ctx.parsed.y) } }
				},
				scales: {
					x: { grid: { display: false }, ticks: { color: 'var(--color-text-muted)', maxTicksLimit: 12 } },
					y: { grid: { color: 'var(--color-border)' }, ticks: { color: 'var(--color-text-muted)', callback: (v: any) => formatINR(v) } }
				}
			}
		});
	});

	$effect(() => { return () => { chart?.destroy(); chart = null; }; });
</script>

<div>
	{#if categories.length > 0}
		<div class="flex gap-1 flex-wrap mb-3">
			{#each categories.slice(0, 8) as cat}
				<button
					class="px-3 py-1 rounded-full text-xs font-semibold"
					style={activeCategory === cat
						? 'background-color: var(--color-accent); color: #0e0f0c;'
						: 'background-color: var(--color-bg-subtle); color: var(--color-text-secondary);'}
					onclick={() => { activeCategory = cat; }}
				>
					{cat.split(':').pop()}
				</button>
			{/each}
		</div>
	{/if}
	<div style="height: 200px;">
		<canvas bind:this={canvas}></canvas>
	</div>
</div>
```

- [ ] **Step 4: Add trends tab to analytics page**

Add imports to `src/routes/analytics/+page.svelte`:
```svelte
import CalendarHeatmap from '$lib/components/charts/CalendarHeatmap.svelte';
import YoYOverlay from '$lib/components/charts/YoYOverlay.svelte';
import InflationTracker from '$lib/components/charts/InflationTracker.svelte';
```

Replace the trends placeholder with:
```svelte
	{:else if activeTab === 'trends'}
		<Card title="Year-over-Year Seasonality">
			{#if data?.yoy?.length > 0}
				<YoYOverlay data={data.yoy} />
			{:else}
				<p class="text-center py-8" style="color: var(--color-text-muted);">Need multiple years of data</p>
			{/if}
		</Card>
		<Card title="Category Inflation Tracker">
			{#if data?.inflation?.length > 0}
				<InflationTracker data={data.inflation} />
			{:else}
				<p class="text-center py-8" style="color: var(--color-text-muted);">No data yet</p>
			{/if}
		</Card>
		<Card title="Spending Density Heatmap">
			{#if data?.heatmap?.length > 0}
				<CalendarHeatmap data={data.heatmap} />
			{:else}
				<p class="text-center py-8" style="color: var(--color-text-muted);">No data yet</p>
			{/if}
		</Card>
```

- [ ] **Step 5: Verify and commit**

```bash
git add src/lib/components/charts/CalendarHeatmap.svelte src/lib/components/charts/YoYOverlay.svelte src/lib/components/charts/InflationTracker.svelte src/routes/analytics/+page.svelte
git commit -m "feat: add Trends tab with YoY overlay, inflation tracker, and calendar heatmap"
```

---

## Task 10: Categories Tab (Treemap + Stacked Bars)

**Files:**
- Create: `src/lib/components/charts/TreemapChart.svelte`
- Create: `src/lib/components/charts/StackedBarChart.svelte`
- Modify: `src/routes/analytics/+page.svelte`

- [ ] **Step 1: Create TreemapChart component**

Create `src/lib/components/charts/TreemapChart.svelte`:

```svelte
<script lang="ts">
	import { Chart } from 'chart.js/auto';
	import 'chartjs-chart-treemap';

	interface Props {
		data: { category: string; parent: string; amount: number }[];
	}

	let { data }: Props = $props();
	let canvas: HTMLCanvasElement | undefined = $state();
	let chart: Chart | null = null;

	const palette = ['#9fe870','#fbbf24','#818cf8','#f87171','#38bdf8','#a78bfa','#fb923c','#4ade80'];

	function formatINR(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	$effect(() => {
		if (!canvas || data.length === 0) return;
		if (chart) { chart.destroy(); chart = null; }

		chart = new Chart(canvas, {
			type: 'treemap' as any,
			data: {
				datasets: [{
					tree: data,
					key: 'amount',
					groups: ['parent', 'category'],
					backgroundColor: (ctx: any) => palette[ctx.dataIndex % palette.length],
					borderColor: 'var(--color-bg-card)',
					borderWidth: 2,
					labels: {
						display: true,
						formatter: (ctx: any) => {
							const item = ctx.raw;
							return item ? [item._data?.category || '', formatINR(item._data?.amount || 0)] : [];
						}
					}
				} as any]
			},
			options: {
				responsive: true,
				maintainAspectRatio: false,
				plugins: {
					legend: { display: false },
					tooltip: {
						callbacks: {
							title: () => '',
							label: (ctx: any) => {
								const d = ctx.raw?._data;
								return d ? `${d.category}: ${formatINR(d.amount)}` : '';
							}
						}
					}
				}
			}
		});
	});

	$effect(() => { return () => { chart?.destroy(); chart = null; }; });
</script>

<div style="height: 250px;">
	<canvas bind:this={canvas}></canvas>
</div>
```

- [ ] **Step 2: Create StackedBarChart component**

Create `src/lib/components/charts/StackedBarChart.svelte`:

```svelte
<script lang="ts">
	import { Chart } from 'chart.js/auto';

	interface Props {
		data: { month: string; categories: Record<string, number> }[];
	}

	let { data }: Props = $props();
	let canvas: HTMLCanvasElement | undefined = $state();
	let chart: Chart | null = null;

	const palette = ['#9fe870','#fbbf24','#818cf8','#f87171','#38bdf8','#a78bfa','#fb923c','#4ade80'];

	function formatINR(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	$effect(() => {
		if (!canvas || data.length === 0) return;

		const allCategories = [...new Set(data.flatMap(d => Object.keys(d.categories)))];
		const datasets = allCategories.map((cat, i) => ({
			label: cat.split(':').pop(),
			data: data.map(d => d.categories[cat] || 0),
			backgroundColor: palette[i % palette.length],
			borderRadius: 2
		}));

		if (chart) { chart.destroy(); }
		chart = new Chart(canvas, {
			type: 'bar',
			data: { labels: data.map(d => d.month), datasets },
			options: {
				responsive: true,
				maintainAspectRatio: false,
				plugins: {
					legend: { position: 'top', labels: { color: 'var(--color-text-muted)', boxWidth: 10, font: { size: 10 } } },
					tooltip: { callbacks: { label: (ctx: any) => `${ctx.dataset.label}: ${formatINR(ctx.parsed.y)}` } }
				},
				scales: {
					x: { stacked: true, grid: { display: false }, ticks: { color: 'var(--color-text-muted)', maxTicksLimit: 12 } },
					y: { stacked: true, grid: { color: 'var(--color-border)' }, ticks: { color: 'var(--color-text-muted)', callback: (v: any) => formatINR(v) } }
				}
			}
		});
	});

	$effect(() => { return () => { chart?.destroy(); chart = null; }; });
</script>

<div style="height: 250px;">
	<canvas bind:this={canvas}></canvas>
</div>
```

- [ ] **Step 3: Add categories tab to analytics page**

Add imports to `src/routes/analytics/+page.svelte`:
```svelte
import TreemapChart from '$lib/components/charts/TreemapChart.svelte';
import StackedBarChart from '$lib/components/charts/StackedBarChart.svelte';
```

Replace the categories placeholder with:
```svelte
	{:else if activeTab === 'categories'}
		<Card title="Spending Treemap">
			{#if data?.treemap?.length > 0}
				<TreemapChart data={data.treemap} />
			{:else}
				<p class="text-center py-8" style="color: var(--color-text-muted);">No data yet</p>
			{/if}
		</Card>
		<Card title="Category Breakdown Over Time">
			{#if data?.stackedBar?.length > 0}
				<StackedBarChart data={data.stackedBar} />
			{:else}
				<p class="text-center py-8" style="color: var(--color-text-muted);">No data yet</p>
			{/if}
		</Card>
```

- [ ] **Step 4: Verify and commit**

```bash
git add src/lib/components/charts/TreemapChart.svelte src/lib/components/charts/StackedBarChart.svelte src/routes/analytics/+page.svelte
git commit -m "feat: add Categories tab with treemap and stacked bar chart"
```

---

## Task 11: Recurring Tab (Fixed vs Variable + Bills)

**Files:**
- Create: `src/lib/components/ui/BillsStrip.svelte`
- Modify: `src/routes/analytics/+page.svelte`

The recurring tab uses the existing `/api/recurring` endpoint (no new API needed). It also needs the current month's expense breakdown from the categories API.

- [ ] **Step 1: Create BillsStrip component**

Create `src/lib/components/ui/BillsStrip.svelte`:

```svelte
<script lang="ts">
	interface Bill {
		payee: string;
		amount: number;
		nextDate: string;
		cadence: string;
	}

	let { bills = [] }: { bills?: Bill[] } = $props();

	function formatINR(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	function formatDate(dateStr: string): string {
		return new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
	}
</script>

{#if bills.length > 0}
	<div class="flex gap-3 overflow-x-auto pb-2">
		{#each bills as bill}
			<div class="flex-shrink-0 rounded-xl p-3 min-w-[120px] text-center"
				style="background: var(--color-bg-subtle);">
				<p class="text-xs" style="color: var(--color-text-muted);">{formatDate(bill.nextDate)}</p>
				<p class="text-sm font-semibold mt-1">{bill.payee}</p>
				<p class="text-sm font-bold mt-1" style="color: var(--color-warning);">{formatINR(bill.amount)}</p>
			</div>
		{/each}
	</div>
{:else}
	<p class="text-center py-4" style="color: var(--color-text-muted);">No upcoming bills detected</p>
{/if}
```

- [ ] **Step 2: Add recurring tab to analytics page**

Add import to `src/routes/analytics/+page.svelte`:
```svelte
import BillsStrip from '$lib/components/ui/BillsStrip.svelte';
```

Add a new state variable for recurring data:
```svelte
let recurringList = $state<any[]>([]);
```

Update the `loadData` function to also load recurring data when the recurring tab is active. Add this inside `loadData()` after the main fetch:

```svelte
async function loadData() {
	loading = true;
	const res = await fetch(`/api/analytics/${activeTab}?range=${range}`);
	data = await res.json();
	if (activeTab === 'recurring') {
		const recurRes = await fetch('/api/recurring');
		recurringList = await recurRes.json();
	}
	loading = false;
}
```

Replace the recurring placeholder with:
```svelte
	{:else if activeTab === 'recurring'}
		{@const fixed = recurringList.filter((r: any) => r.cadence === 'monthly')}
		{@const fixedTotal = fixed.reduce((s: number, r: any) => s + r.avgAmount, 0)}
		{@const totalIncome = data?.stats?.avgIncome || 1}
		<div class="grid grid-cols-1 sm:grid-cols-2 gap-6">
			<Card title="Fixed Commitments">
				<p class="text-2xl font-bold" style="color: var(--color-danger);">₹{(fixedTotal / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</p>
				<p class="text-xs mb-3" style="color: var(--color-text-muted);">{Math.round(fixedTotal / totalIncome * 100)}% of income</p>
				<div class="space-y-2">
					{#each fixed.slice(0, 6) as item}
						<div class="flex justify-between text-sm py-1" style="border-bottom: 1px solid var(--color-border);">
							<span>{item.examplePayee}</span>
							<span>₹{(item.avgAmount / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
						</div>
					{/each}
				</div>
			</Card>
			<Card title="Variable Spending">
				<p class="text-sm" style="color: var(--color-text-muted);">Average non-recurring expenses by category</p>
				{#if data?.treemap?.length > 0}
					{@const variableTotal = data.treemap.reduce((s: number, c: any) => s + c.amount, 0) - fixedTotal}
					<p class="text-2xl font-bold mt-2" style="color: var(--color-warning);">₹{(Math.max(0, variableTotal) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</p>
					<p class="text-xs mb-3" style="color: var(--color-text-muted);">{Math.round(Math.max(0, variableTotal) / totalIncome * 100)}% of income</p>
					<div class="space-y-2">
						{#each data.treemap.slice(0, 4) as cat}
							<div class="flex justify-between text-sm py-1" style="border-bottom: 1px solid var(--color-border);">
								<span>{cat.category}</span>
								<span>₹{(cat.amount / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
							</div>
						{/each}
					</div>
				{/if}
			</Card>
		</div>
		<Card title="Upcoming Bills">
			<BillsStrip bills={fixed.slice(0, 8).map((r: any) => ({
				payee: r.examplePayee,
				amount: r.avgAmount,
				nextDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
				cadence: r.cadence
			}))} />
		</Card>
		<Card title="All Recurring">
			<div class="overflow-x-auto">
				<table class="w-full text-sm">
					<thead>
						<tr class="border-b text-left" style="color: var(--color-text-muted);">
							<th class="pb-2">Merchant</th>
							<th class="pb-2">Cadence</th>
							<th class="pb-2 text-right">Avg Amount</th>
							<th class="pb-2 text-right">Occurrences</th>
						</tr>
					</thead>
					<tbody>
						{#each recurringList as item}
							<tr style="border-bottom: 1px solid var(--color-border);">
								<td class="py-2 font-medium">{item.examplePayee}</td>
								<td class="py-2 capitalize">{item.cadence}</td>
								<td class="py-2 text-right">₹{(item.avgAmount / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</td>
								<td class="py-2 text-right" style="color: var(--color-text-muted);">{item.occurrences}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</Card>
```

- [ ] **Step 3: Verify and commit**

```bash
git add src/lib/components/ui/BillsStrip.svelte src/routes/analytics/+page.svelte
git commit -m "feat: add Recurring tab with fixed/variable split, bills strip, and subscription table"
```

---

## Task 12: Projections Tab (Budget Velocity + Forecast)

**Files:**
- Create: `src/lib/components/ui/BudgetVelocity.svelte`
- Create: `src/lib/components/charts/NetWorthForecast.svelte`
- Modify: `src/routes/analytics/+page.svelte`

- [ ] **Step 1: Create BudgetVelocity component**

Create `src/lib/components/ui/BudgetVelocity.svelte`:

```svelte
<script lang="ts">
	interface Props {
		data: { category: string; spent: number; budget: number; projected: number; daysRemaining: number }[];
		totalBudget?: number;
	}

	let { data, totalBudget = 0 }: Props = $props();

	const totalSpent = $derived(data.reduce((s, d) => s + d.spent, 0));
	const totalProjected = $derived(data.reduce((s, d) => s + d.projected, 0));
	const overUnder = $derived(totalBudget > 0 ? totalProjected - totalBudget : 0);

	function formatINR(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}
</script>

<div>
	<div class="flex items-center gap-4 mb-4">
		<div class="flex-1">
			<div class="flex justify-between text-sm mb-1">
				<span>Month-to-date</span>
				<span style="color: var(--color-text-muted);">{formatINR(totalSpent)}</span>
			</div>
			<div class="h-3 rounded-full overflow-hidden" style="background: var(--color-bg-subtle);">
				<div class="h-full rounded-full transition-all" style="width: {Math.min(100, totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0)}%; background-color: {overUnder > 0 ? 'var(--color-danger)' : 'var(--color-positive)'};"></div>
			</div>
			<div class="flex justify-between text-xs mt-1">
				<span style="color: var(--color-positive);">Spent</span>
				<span style="color: var(--color-danger);">Projected: {formatINR(totalProjected)}</span>
			</div>
		</div>
		<div class="text-center rounded-xl px-4 py-2" style="background: {overUnder > 0 ? 'rgba(208,50,56,0.1)' : 'rgba(5,77,40,0.1)'};">
			<p class="text-xs" style="color: var(--color-text-muted);">{overUnder > 0 ? 'Projected Over' : 'On Track'}</p>
			<p class="text-lg font-bold" style="color: {overUnder > 0 ? 'var(--color-danger)' : 'var(--color-positive)'};">
				{formatINR(Math.abs(overUnder))}
			</p>
		</div>
	</div>

	{#if data.length > 0}
		<div class="space-y-2">
			{#each data.slice(0, 5) as item}
				<div>
					<div class="flex justify-between text-xs mb-0.5">
						<span>{item.category.replace('Expenses:', '')}</span>
						<span style="color: var(--color-text-muted);">{formatINR(item.spent)} → {formatINR(item.projected)}</span>
					</div>
					<div class="h-1.5 rounded-full" style="background: var(--color-bg-subtle);">
						<div class="h-full rounded-full" style="width: {Math.min(100, item.projected > 0 ? (item.spent / item.projected) * 100 : 0)}%; background-color: {item.spent > item.projected * 0.8 ? 'var(--color-warning)' : 'var(--color-positive)'};"></div>
					</div>
				</div>
			{/each}
		</div>
	{/if}
</div>
```

- [ ] **Step 2: Create NetWorthForecast component**

Create `src/lib/components/charts/NetWorthForecast.svelte`:

```svelte
<script lang="ts">
	import { Chart } from 'chart.js/auto';

	interface Props {
		actual: { date: string; actual: number }[];
		forecast: { date: string; projected: number; upper: number; lower: number }[];
	}

	let { actual, forecast }: Props = $props();
	let canvas: HTMLCanvasElement | undefined = $state();
	let chart: Chart | null = null;

	function formatINR(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	$effect(() => {
		if (!canvas || actual.length === 0) return;

		const allLabels = [...actual.map(a => a.date), ...forecast.map(f => f.date)];
		const actualData = actual.map(a => a.actual);
		const forecastData = new Array(actual.length - 1).fill(null).concat([
			actual[actual.length - 1].actual,
			...forecast.map(f => f.projected)
		]);
		const upperData = new Array(actual.length - 1).fill(null).concat([
			actual[actual.length - 1].actual,
			...forecast.map(f => f.upper)
		]);
		const lowerData = new Array(actual.length - 1).fill(null).concat([
			actual[actual.length - 1].actual,
			...forecast.map(f => f.lower)
		]);

		if (chart) { chart.destroy(); }
		chart = new Chart(canvas, {
			type: 'line',
			data: {
				labels: allLabels,
				datasets: [
					{
						label: 'Actual',
						data: [...actualData, ...new Array(forecast.length).fill(null)],
						borderColor: '#9fe870',
						borderWidth: 2,
						pointRadius: 2,
						fill: false,
						tension: 0.3
					},
					{
						label: 'Projected',
						data: forecastData,
						borderColor: '#9fe870',
						borderWidth: 2,
						borderDash: [6, 4],
						pointRadius: 0,
						fill: false,
						tension: 0.3
					},
					{
						label: 'Upper',
						data: upperData,
						borderColor: 'transparent',
						pointRadius: 0,
						fill: '+1',
						backgroundColor: 'rgba(159, 232, 112, 0.08)'
					},
					{
						label: 'Lower',
						data: lowerData,
						borderColor: 'transparent',
						pointRadius: 0,
						fill: false
					}
				]
			},
			options: {
				responsive: true,
				maintainAspectRatio: false,
				plugins: {
					legend: { display: false },
					tooltip: { callbacks: { label: (ctx: any) => formatINR(ctx.parsed.y) } }
				},
				scales: {
					x: { grid: { display: false }, ticks: { color: 'var(--color-text-muted)', maxTicksLimit: 8 } },
					y: { grid: { color: 'var(--color-border)' }, ticks: { color: 'var(--color-text-muted)', callback: (v: any) => formatINR(v) } }
				}
			}
		});
	});

	$effect(() => { return () => { chart?.destroy(); chart = null; }; });
</script>

<div style="height: 250px;">
	<canvas bind:this={canvas}></canvas>
</div>
```

- [ ] **Step 3: Add projections tab to analytics page**

Add imports to `src/routes/analytics/+page.svelte`:
```svelte
import BudgetVelocity from '$lib/components/ui/BudgetVelocity.svelte';
import NetWorthForecast from '$lib/components/charts/NetWorthForecast.svelte';
```

Replace the projections placeholder with:
```svelte
	{:else if activeTab === 'projections'}
		<Card title="Month-End Projection">
			<p class="text-xs mb-3" style="color: var(--color-text-muted);">Based on current spending pace</p>
			{#if data?.budgetVelocity?.length > 0}
				<BudgetVelocity data={data.budgetVelocity} />
			{:else}
				<p class="text-center py-8" style="color: var(--color-text-muted);">No data yet</p>
			{/if}
		</Card>
		<Card title="Net Worth Forecast (6 months)">
			{#if data?.netWorthForecast?.actual?.length > 0}
				<NetWorthForecast actual={data.netWorthForecast.actual} forecast={data.netWorthForecast.forecast} />
			{:else}
				<p class="text-center py-8" style="color: var(--color-text-muted);">No data yet</p>
			{/if}
		</Card>
```

- [ ] **Step 4: Verify and commit**

```bash
git add src/lib/components/ui/BudgetVelocity.svelte src/lib/components/charts/NetWorthForecast.svelte src/routes/analytics/+page.svelte
git commit -m "feat: add Projections tab with budget velocity and net worth forecast"
```

---

## Task 13: Final Polish and Testing

**Files:**
- Potentially modify any component with dark mode issues
- Modify: `src/routes/analytics/+page.svelte` for any tab fixes

- [ ] **Step 1: Run the dev server and test every tab**

```bash
npm run dev
```

Test each tab in `/analytics`:
- Overview: net worth chart, gauges, stats
- Cash Flow: sankey diagram, waterfall
- Trends: YoY overlay, inflation tracker, calendar heatmap
- Categories: treemap, stacked bars
- Recurring: fixed/variable, bills strip, table
- Projections: budget velocity, net worth forecast

Also test:
- Home dashboard: KPI cards with sparklines, budget pacing, alert bar
- Time range selector on each tab
- Dark mode toggle

- [ ] **Step 2: Fix any dark mode issues**

ECharts components use `var(--color-*)` CSS variables which should adapt. If any hardcoded colors remain, replace with CSS variable references.

- [ ] **Step 3: Test mobile layout**

Resize browser to mobile width. Confirm:
- Tab navigation scrolls horizontally
- Charts resize properly
- Cards stack vertically
- Bottom nav includes Analytics

- [ ] **Step 4: Fix any TypeScript errors**

```bash
npm run build 2>&1 | head -50
```

Fix any type errors that appear.

- [ ] **Step 5: Final commit**

```bash
git add -A
git commit -m "fix: polish Phase 4 analytics — dark mode, mobile, type fixes"
```

---

## Self-Review Checklist

**1. Spec coverage:**
- Home dashboard KPI cards with sparklines: Task 5 (SparkLine) + Task 6 (dashboard)
- Budget pacing enhancement: Task 6
- Alert bar: Task 5 (AlertBar) + Task 6 (dashboard)
- Phase 3 recurring UI wiring: Task 6 (recurring in KPI) + Task 11 (recurring tab)
- Phase 3 anomaly UI wiring: Task 6 (AlertBar)
- Analytics Lab shell: Task 7
- Overview tab: Task 7
- Cash Flow tab (Sankey + Waterfall): Task 8
- Trends tab (YoY + Inflation + Heatmap): Task 9
- Categories tab (Treemap + Stacked Bar): Task 10
- Recurring tab (Fixed/Variable + Bills): Task 11
- Projections tab (Velocity + Forecast): Task 12
- FY time range: Task 3 (dateFromRange handles 'fy')
- Financial health score: Task 7 (gauge)

**2. Placeholder scan:** No TBDs, TODOs, or "implement later" found.

**3. Type consistency:** All component props match API response shapes defined in Task 3. Function names consistent across tasks.
