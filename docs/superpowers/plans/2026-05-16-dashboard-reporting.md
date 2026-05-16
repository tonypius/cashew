# Dashboard & Reporting Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the dashboard placeholder with a full reporting page: 4 stat cards, time range selector, and a 2x2 grid of Chart.js charts (net worth timeline, monthly cash flow, spending by category, vendor deep dive).

**Architecture:** Single API endpoint `/api/dashboard` returns all aggregated data. Chart.js renders into `<canvas>` elements via a shared Svelte wrapper. Server-side aggregation via raw SQL on the in-memory SQLite.

**Tech Stack:** SvelteKit 2, Svelte 5, Chart.js, better-sqlite3, TailwindCSS

---

## File Map

| File | Responsibility |
|------|---------------|
| `src/lib/server/db.ts` | Add `getDashboardData()` aggregation query |
| `src/routes/api/dashboard/+server.ts` | GET endpoint returning all dashboard data |
| `src/lib/components/charts/ChartWrapper.svelte` | Shared Chart.js lifecycle component |
| `src/lib/components/charts/AreaChart.svelte` | Net worth timeline |
| `src/lib/components/charts/BarChart.svelte` | Monthly cash flow |
| `src/lib/components/charts/DoughnutChart.svelte` | Spending by category |
| `src/routes/+page.svelte` | Full dashboard page replacing placeholder |
| `tests/dashboard.test.ts` | Tests for dashboard aggregation queries |

---

### Task 1: Install Chart.js

- [ ] **Step 1: Install the dependency**

```bash
cd /home/ubuntu/cashew && npm install chart.js
```

- [ ] **Step 2: Verify install**

```bash
cd /home/ubuntu/cashew && node -e "require('chart.js'); console.log('chart.js OK')"
```

Expected: `chart.js OK`

- [ ] **Step 3: Commit**

```bash
cd /home/ubuntu/cashew && git add package.json package-lock.json && git commit -m "chore: add chart.js dependency for dashboard charts"
```

---

### Task 2: Dashboard Aggregation Query

**Files:**
- Modify: `src/lib/server/db.ts`
- Create: `tests/dashboard.test.ts`

- [ ] **Step 1: Write failing tests for `tests/dashboard.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { initDb, hydrateFromParsed, getDashboardData } from '$lib/server/db';
import type { Transaction } from '$lib/types';
import Database from 'better-sqlite3';

function seedData(db: Database.Database): void {
	const txns: Transaction[] = [
		{
			id: 1, date: '2026-01-15', payee: 'Salary', state: 'cleared',
			postings: [
				{ account: 'Assets:Bank:HDFC', amount: 7500000, commodity: 'INR' },
				{ account: 'Income:Salary', amount: -7500000, commodity: 'INR' }
			]
		},
		{
			id: 2, date: '2026-01-20', payee: 'Swiggy', state: 'cleared',
			postings: [
				{ account: 'Expenses:Food:Dining', amount: 45000, commodity: 'INR' },
				{ account: 'Assets:Bank:HDFC', amount: -45000, commodity: 'INR' }
			]
		},
		{
			id: 3, date: '2026-02-10', payee: 'Uber', state: 'cleared',
			postings: [
				{ account: 'Expenses:Transport:Taxi', amount: 30000, commodity: 'INR' },
				{ account: 'Assets:Bank:HDFC', amount: -30000, commodity: 'INR' }
			]
		},
		{
			id: 4, date: '2026-02-15', payee: 'Salary', state: 'cleared',
			postings: [
				{ account: 'Assets:Bank:HDFC', amount: 7500000, commodity: 'INR' },
				{ account: 'Income:Salary', amount: -7500000, commodity: 'INR' }
			]
		},
		{
			id: 5, date: '2026-02-20', payee: 'Swiggy', state: 'cleared',
			postings: [
				{ account: 'Expenses:Food:Dining', amount: 60000, commodity: 'INR' },
				{ account: 'Assets:Bank:HDFC', amount: -60000, commodity: 'INR' }
			]
		},
		{
			id: 6, date: '2026-03-05', payee: 'Rent', state: 'cleared',
			postings: [
				{ account: 'Expenses:Rent', amount: 2000000, commodity: 'INR' },
				{ account: 'Assets:Bank:HDFC', amount: -2000000, commodity: 'INR' }
			]
		}
	];
	hydrateFromParsed(db, txns, []);
}

describe('getDashboardData', () => {
	it('returns net worth series', () => {
		const db = initDb();
		seedData(db);
		const data = getDashboardData(db, 12);
		expect(data.netWorth.length).toBeGreaterThan(0);
		// Net worth should increase over time with salary income
		const first = data.netWorth[0];
		const last = data.netWorth[data.netWorth.length - 1];
		expect(last.value).toBeGreaterThan(first.value);
		db.close();
	});

	it('returns monthly cash flow with income and expenses', () => {
		const db = initDb();
		seedData(db);
		const data = getDashboardData(db, 12);
		expect(data.cashFlow.length).toBeGreaterThan(0);
		const jan = data.cashFlow.find((m) => m.month === '2026-01');
		expect(jan).toBeDefined();
		expect(jan!.income).toBe(7500000);
		expect(jan!.expenses).toBe(45000);
		db.close();
	});

	it('returns spending by category sorted by amount desc', () => {
		const db = initDb();
		seedData(db);
		const data = getDashboardData(db, 12);
		expect(data.categories.length).toBeGreaterThan(0);
		expect(data.categories[0].account).toBe('Expenses:Rent');
		expect(data.categories[0].amount).toBe(2000000);
		db.close();
	});

	it('returns top vendors with totals and counts', () => {
		const db = initDb();
		seedData(db);
		const data = getDashboardData(db, 12);
		expect(data.vendors.length).toBeGreaterThan(0);
		const swiggy = data.vendors.find((v) => v.payee === 'Swiggy');
		expect(swiggy).toBeDefined();
		expect(swiggy!.total).toBe(105000);
		expect(swiggy!.count).toBe(2);
		db.close();
	});

	it('returns stats with netWorth, monthIncome, monthExpenses', () => {
		const db = initDb();
		seedData(db);
		const data = getDashboardData(db, 12);
		expect(data.stats.netWorth).toBeGreaterThan(0);
		expect(data.stats.uncategorized).toBe(0);
		db.close();
	});

	it('respects the months filter', () => {
		const db = initDb();
		seedData(db);
		const data = getDashboardData(db, 1);
		// With only 1 month lookback, should only get data from the most recent month
		const months = data.cashFlow.map((m) => m.month);
		// Should have at most 1 month of cash flow data
		expect(months.length).toBeLessThanOrEqual(1);
		db.close();
	});
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd /home/ubuntu/cashew && npx vitest run tests/dashboard.test.ts
```

Expected: FAIL — `getDashboardData` is not exported.

- [ ] **Step 3: Implement `getDashboardData` in `src/lib/server/db.ts`**

Add the following function at the end of `db.ts`, before the final closing of the file:

```ts
export interface DashboardData {
	stats: {
		netWorth: number;
		monthIncome: number;
		monthExpenses: number;
		uncategorized: number;
	};
	netWorth: { date: string; value: number }[];
	cashFlow: { month: string; income: number; expenses: number }[];
	categories: { account: string; amount: number }[];
	vendors: { payee: string; total: number; count: number }[];
}

export function getDashboardData(db: Database.Database, months: number): DashboardData {
	const now = new Date();
	const dateFrom = months > 0
		? new Date(now.getFullYear(), now.getMonth() - months + 1, 1).toISOString().slice(0, 10)
		: null;

	const dateFilter = dateFrom ? ` AND t.date >= '${dateFrom}'` : '';

	// Current month bounds for stats
	const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
	const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);

	// Net worth: sum of asset postings minus sum of liability postings
	const netWorth = (() => {
		const assets = (db.prepare(
			`SELECT COALESCE(SUM(p.amount), 0) as total FROM postings p
			 JOIN transactions t ON t.id = p.transaction_id
			 WHERE p.account LIKE 'Assets:%'`
		).get() as any).total;
		const liabilities = (db.prepare(
			`SELECT COALESCE(SUM(p.amount), 0) as total FROM postings p
			 JOIN transactions t ON t.id = p.transaction_id
			 WHERE p.account LIKE 'Liabilities:%'`
		).get() as any).total;
		return assets - Math.abs(liabilities);
	})();

	// This month income/expenses
	const monthIncome = (db.prepare(
		`SELECT COALESCE(SUM(ABS(p.amount)), 0) as total FROM postings p
		 JOIN transactions t ON t.id = p.transaction_id
		 WHERE p.account LIKE 'Income:%' AND t.date >= ? AND t.date <= ?`
	).get(monthStart, monthEnd) as any).total;

	const monthExpenses = (db.prepare(
		`SELECT COALESCE(SUM(p.amount), 0) as total FROM postings p
		 JOIN transactions t ON t.id = p.transaction_id
		 WHERE p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized'
		 AND t.date >= ? AND t.date <= ?`
	).get(monthStart, monthEnd) as any).total;

	const uncategorized = getUncategorizedCount(db);

	// Net worth timeline: cumulative asset balance per month
	const netWorthRows = db.prepare(`
		SELECT strftime('%Y-%m', t.date) as month,
		       SUM(CASE WHEN p.account LIKE 'Assets:%' THEN p.amount ELSE 0 END) -
		       SUM(CASE WHEN p.account LIKE 'Liabilities:%' THEN ABS(p.amount) ELSE 0 END) as delta
		FROM postings p
		JOIN transactions t ON t.id = p.transaction_id
		WHERE 1=1 ${dateFilter}
		GROUP BY strftime('%Y-%m', t.date)
		ORDER BY month ASC
	`).all() as any[];

	let cumulative = 0;
	const netWorthSeries = netWorthRows.map((row) => {
		cumulative += row.delta;
		return { date: row.month, value: cumulative };
	});

	// Monthly cash flow
	const cashFlowRows = db.prepare(`
		SELECT strftime('%Y-%m', t.date) as month,
		       SUM(CASE WHEN p.account LIKE 'Income:%' THEN ABS(p.amount) ELSE 0 END) as income,
		       SUM(CASE WHEN p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized' THEN p.amount ELSE 0 END) as expenses
		FROM postings p
		JOIN transactions t ON t.id = p.transaction_id
		WHERE 1=1 ${dateFilter}
		GROUP BY strftime('%Y-%m', t.date)
		ORDER BY month ASC
	`).all() as any[];

	const cashFlow = cashFlowRows.map((row) => ({
		month: row.month,
		income: row.income,
		expenses: row.expenses
	}));

	// Spending by category
	const categoryRows = db.prepare(`
		SELECT p.account, SUM(p.amount) as amount
		FROM postings p
		JOIN transactions t ON t.id = p.transaction_id
		WHERE p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized'
		${dateFilter}
		GROUP BY p.account
		ORDER BY amount DESC
		LIMIT 8
	`).all() as any[];

	const categories = categoryRows.map((row) => ({
		account: row.account,
		amount: row.amount
	}));

	// Top vendors
	const vendorRows = db.prepare(`
		SELECT t.payee, SUM(CASE WHEN p.amount > 0 AND p.account LIKE 'Expenses:%' THEN p.amount ELSE 0 END) as total,
		       COUNT(DISTINCT t.id) as count
		FROM transactions t
		JOIN postings p ON p.transaction_id = t.id
		WHERE 1=1 ${dateFilter}
		GROUP BY t.payee
		HAVING total > 0
		ORDER BY total DESC
		LIMIT 20
	`).all() as any[];

	const vendors = vendorRows.map((row) => ({
		payee: row.payee,
		total: row.total,
		count: row.count
	}));

	return {
		stats: { netWorth, monthIncome, monthExpenses, uncategorized },
		netWorth: netWorthSeries,
		cashFlow,
		categories,
		vendors
	};
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd /home/ubuntu/cashew && npx vitest run tests/dashboard.test.ts
```

Expected: All tests PASS.

- [ ] **Step 5: Run all tests to verify no regressions**

```bash
cd /home/ubuntu/cashew && npx vitest run
```

Expected: All tests PASS (5 test files, ~32 tests).

- [ ] **Step 6: Commit**

```bash
cd /home/ubuntu/cashew && git add src/lib/server/db.ts tests/dashboard.test.ts && git commit -m "feat: add dashboard aggregation queries with tests"
```

---

### Task 3: Dashboard API Endpoint

**Files:**
- Create: `src/routes/api/dashboard/+server.ts`

- [ ] **Step 1: Create directory and implement endpoint**

```bash
mkdir -p /home/ubuntu/cashew/src/routes/api/dashboard
```

Create `src/routes/api/dashboard/+server.ts`:

```ts
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAppState } from '$lib/server/app-state';
import { getDashboardData } from '$lib/server/db';

export const GET: RequestHandler = async ({ url }) => {
	const { db } = getAppState();
	const months = Number(url.searchParams.get('months') || '6');
	const data = getDashboardData(db, months);
	return json(data);
};
```

- [ ] **Step 2: Type-check**

```bash
cd /home/ubuntu/cashew && npx tsc --noEmit
```

Expected: No errors.

- [ ] **Step 3: Commit**

```bash
cd /home/ubuntu/cashew && git add src/routes/api/dashboard/ && git commit -m "feat: add dashboard API endpoint with time range support"
```

---

### Task 4: Chart Components

**Files:**
- Create: `src/lib/components/charts/ChartWrapper.svelte`
- Create: `src/lib/components/charts/AreaChart.svelte`
- Create: `src/lib/components/charts/BarChart.svelte`
- Create: `src/lib/components/charts/DoughnutChart.svelte`

- [ ] **Step 1: Create directory**

```bash
mkdir -p /home/ubuntu/cashew/src/lib/components/charts
```

- [ ] **Step 2: Create `src/lib/components/charts/ChartWrapper.svelte`**

```svelte
<script lang="ts">
	import { Chart } from 'chart.js/auto';

	interface Props {
		type: 'line' | 'bar' | 'doughnut';
		data: any;
		options?: any;
	}

	let { type, data, options = {} }: Props = $props();
	let canvas: HTMLCanvasElement | undefined = $state();
	let chart: Chart | null = null;

	$effect(() => {
		if (!canvas) return;
		if (chart) {
			chart.data = data;
			chart.options = options;
			chart.update();
		} else {
			chart = new Chart(canvas, { type, data, options });
		}
	});

	$effect(() => {
		return () => {
			if (chart) {
				chart.destroy();
				chart = null;
			}
		};
	});
</script>

<canvas bind:this={canvas}></canvas>
```

- [ ] **Step 3: Create `src/lib/components/charts/AreaChart.svelte`**

```svelte
<script lang="ts">
	import ChartWrapper from './ChartWrapper.svelte';

	interface Props {
		data: { date: string; value: number }[];
	}

	let { data }: Props = $props();

	const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

	function formatLabel(dateStr: string): string {
		const [year, month] = dateStr.split('-');
		return `${monthNames[parseInt(month) - 1]} ${year}`;
	}

	function formatINR(value: number): string {
		return '₹' + (value / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	let chartData = $derived({
		labels: data.map((d) => formatLabel(d.date)),
		datasets: [{
			label: 'Net Worth',
			data: data.map((d) => d.value),
			borderColor: '#9fe870',
			backgroundColor: 'rgba(159, 232, 112, 0.2)',
			fill: true,
			tension: 0.3,
			pointRadius: 3,
			pointBackgroundColor: '#9fe870'
		}]
	});

	let chartOptions = {
		responsive: true,
		maintainAspectRatio: false,
		plugins: {
			legend: { display: false },
			tooltip: {
				callbacks: {
					label: (ctx: any) => formatINR(ctx.parsed.y)
				}
			}
		},
		scales: {
			x: {
				grid: { color: 'rgba(14,15,12,0.06)' },
				ticks: { color: '#868685', font: { size: 11 } }
			},
			y: {
				grid: { color: 'rgba(14,15,12,0.06)' },
				ticks: {
					color: '#868685',
					font: { size: 11 },
					callback: (value: any) => formatINR(value)
				}
			}
		}
	};
</script>

<div class="h-64">
	<ChartWrapper type="line" data={chartData} options={chartOptions} />
</div>
```

- [ ] **Step 4: Create `src/lib/components/charts/BarChart.svelte`**

```svelte
<script lang="ts">
	import ChartWrapper from './ChartWrapper.svelte';

	interface Props {
		data: { month: string; income: number; expenses: number }[];
	}

	let { data }: Props = $props();

	const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

	function formatLabel(dateStr: string): string {
		const [year, month] = dateStr.split('-');
		return `${monthNames[parseInt(month) - 1]} ${year}`;
	}

	function formatINR(value: number): string {
		return '₹' + (value / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	let chartData = $derived({
		labels: data.map((d) => formatLabel(d.month)),
		datasets: [
			{
				label: 'Income',
				data: data.map((d) => d.income),
				backgroundColor: '#9fe870',
				borderRadius: 6
			},
			{
				label: 'Expenses',
				data: data.map((d) => d.expenses),
				backgroundColor: '#d03238',
				borderRadius: 6
			}
		]
	});

	let chartOptions = {
		responsive: true,
		maintainAspectRatio: false,
		plugins: {
			legend: {
				position: 'top' as const,
				align: 'end' as const,
				labels: { color: '#454745', font: { size: 12 }, boxWidth: 12, borderRadius: 3 }
			},
			tooltip: {
				callbacks: {
					label: (ctx: any) => `${ctx.dataset.label}: ${formatINR(ctx.parsed.y)}`
				}
			}
		},
		scales: {
			x: {
				grid: { display: false },
				ticks: { color: '#868685', font: { size: 11 } }
			},
			y: {
				grid: { color: 'rgba(14,15,12,0.06)' },
				ticks: {
					color: '#868685',
					font: { size: 11 },
					callback: (value: any) => formatINR(value)
				}
			}
		}
	};
</script>

<div class="h-64">
	<ChartWrapper type="bar" data={chartData} options={chartOptions} />
</div>
```

- [ ] **Step 5: Create `src/lib/components/charts/DoughnutChart.svelte`**

```svelte
<script lang="ts">
	import ChartWrapper from './ChartWrapper.svelte';

	interface Props {
		data: { account: string; amount: number }[];
	}

	let { data }: Props = $props();

	const colors = ['#9fe870', '#054d28', '#d03238', '#ffd11a', '#ffc091', '#454745', '#868685', '#e8ebe6'];

	function formatINR(value: number): string {
		return '₹' + (value / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 });
	}

	function shortenAccount(name: string): string {
		const parts = name.split(':');
		return parts[parts.length - 1];
	}

	let chartData = $derived({
		labels: data.map((d) => shortenAccount(d.account)),
		datasets: [{
			data: data.map((d) => d.amount),
			backgroundColor: data.map((_, i) => colors[i % colors.length]),
			borderWidth: 0,
			hoverOffset: 6
		}]
	});

	let chartOptions = {
		responsive: true,
		maintainAspectRatio: false,
		cutout: '65%',
		plugins: {
			legend: {
				position: 'bottom' as const,
				labels: {
					color: '#454745',
					font: { size: 11 },
					boxWidth: 12,
					padding: 12,
					generateLabels: (chart: any) => {
						const dataset = chart.data.datasets[0];
						return chart.data.labels.map((label: string, i: number) => ({
							text: `${label}: ${formatINR(dataset.data[i])}`,
							fillStyle: dataset.backgroundColor[i],
							hidden: false,
							index: i
						}));
					}
				}
			},
			tooltip: {
				callbacks: {
					label: (ctx: any) => `${ctx.label}: ${formatINR(ctx.parsed)}`
				}
			}
		}
	};
</script>

<div class="h-64">
	<ChartWrapper type="doughnut" data={chartData} options={chartOptions} />
</div>
```

- [ ] **Step 6: Type-check**

```bash
cd /home/ubuntu/cashew && npx tsc --noEmit
```

Expected: No errors.

- [ ] **Step 7: Commit**

```bash
cd /home/ubuntu/cashew && git add src/lib/components/charts/ && git commit -m "feat: add Chart.js wrapper and Area, Bar, Doughnut chart components"
```

---

### Task 5: Dashboard Page

**Files:**
- Modify: `src/routes/+page.svelte`

- [ ] **Step 1: Replace the dashboard placeholder with the full dashboard**

Replace the entire contents of `src/routes/+page.svelte` with:

```svelte
<script lang="ts">
	import Card from '$lib/components/ui/Card.svelte';
	import AreaChart from '$lib/components/charts/AreaChart.svelte';
	import BarChart from '$lib/components/charts/BarChart.svelte';
	import DoughnutChart from '$lib/components/charts/DoughnutChart.svelte';

	interface DashboardData {
		stats: { netWorth: number; monthIncome: number; monthExpenses: number; uncategorized: number };
		netWorth: { date: string; value: number }[];
		cashFlow: { month: string; income: number; expenses: number }[];
		categories: { account: string; amount: number }[];
		vendors: { payee: string; total: number; count: number }[];
	}

	let data = $state<DashboardData | null>(null);
	let months = $state(6);
	let vendorSearch = $state('');
	let loading = $state(true);

	function formatINR(paisa: number): string {
		const abs = Math.abs(paisa);
		const formatted = (abs / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 });
		return (paisa < 0 ? '-' : '') + '₹' + formatted;
	}

	async function loadDashboard() {
		loading = true;
		const res = await fetch(`/api/dashboard?months=${months}`);
		data = await res.json();
		loading = false;
	}

	$effect(() => {
		loadDashboard();
	});

	let filteredVendors = $derived(
		data
			? data.vendors.filter((v) =>
					v.payee.toLowerCase().includes(vendorSearch.toLowerCase())
				)
			: []
	);
</script>

<div class="space-y-6">
	<div class="flex items-center justify-between">
		<h1 class="text-3xl font-black" style="font-feature-settings: 'calt'">Dashboard</h1>
		<select
			bind:value={months}
			onchange={loadDashboard}
			class="rounded-full border border-[rgba(14,15,12,0.12)] px-4 py-2 text-sm font-medium text-[#454745]"
		>
			<option value={3}>Last 3 months</option>
			<option value={6}>Last 6 months</option>
			<option value={12}>Last 12 months</option>
			<option value={0}>All time</option>
		</select>
	</div>

	{#if loading || !data}
		<p class="text-[#868685]">Loading...</p>
	{:else}
		<div class="grid grid-cols-4 gap-4">
			<Card>
				<p class="text-sm text-[#868685]">Net Worth</p>
				<p class="text-2xl font-bold text-[#0e0f0c] mt-1">{formatINR(data.stats.netWorth)}</p>
			</Card>
			<Card>
				<p class="text-sm text-[#868685]">This Month Income</p>
				<p class="text-2xl font-bold text-[#054d28] mt-1">{formatINR(data.stats.monthIncome)}</p>
			</Card>
			<Card>
				<p class="text-sm text-[#868685]">This Month Expenses</p>
				<p class="text-2xl font-bold text-[#d03238] mt-1">{formatINR(data.stats.monthExpenses)}</p>
			</Card>
			<Card>
				<p class="text-sm text-[#868685]">Needs Review</p>
				<p class="text-2xl font-bold text-[#856404] mt-1">{data.stats.uncategorized}</p>
				{#if data.stats.uncategorized > 0}
					<a href="/review" class="text-sm text-[#9fe870] font-semibold hover:underline">Review now</a>
				{/if}
			</Card>
		</div>

		<div class="grid grid-cols-2 gap-6">
			<Card title="Net Worth Timeline">
				{#if data.netWorth.length > 0}
					<AreaChart data={data.netWorth} />
				{:else}
					<p class="text-[#868685] text-center py-8">No data yet</p>
				{/if}
			</Card>

			<Card title="Monthly Cash Flow">
				{#if data.cashFlow.length > 0}
					<BarChart data={data.cashFlow} />
				{:else}
					<p class="text-[#868685] text-center py-8">No data yet</p>
				{/if}
			</Card>

			<Card title="Spending by Category">
				{#if data.categories.length > 0}
					<DoughnutChart data={data.categories} />
				{:else}
					<p class="text-[#868685] text-center py-8">No data yet</p>
				{/if}
			</Card>

			<Card title="Vendor Deep Dive">
				<div class="space-y-4">
					<input
						type="text"
						placeholder="Search vendors..."
						bind:value={vendorSearch}
						class="w-full rounded-[10px] border border-[rgba(14,15,12,0.12)] px-4 py-2 text-sm"
					/>
					{#if filteredVendors.length > 0}
						<div class="overflow-y-auto max-h-48">
							<table class="w-full text-sm">
								<thead>
									<tr class="border-b text-left text-[#868685]">
										<th class="pb-2">Vendor</th>
										<th class="pb-2 text-right">Total</th>
										<th class="pb-2 text-right">Txns</th>
									</tr>
								</thead>
								<tbody>
									{#each filteredVendors as vendor}
										<tr class="border-b border-[rgba(14,15,12,0.06)]">
											<td class="py-2 font-medium">{vendor.payee}</td>
											<td class="py-2 text-right">{formatINR(vendor.total)}</td>
											<td class="py-2 text-right text-[#868685]">{vendor.count}</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
					{:else}
						<p class="text-[#868685] text-center py-4">No vendors found</p>
					{/if}
				</div>
			</Card>
		</div>
	{/if}
</div>
```

- [ ] **Step 2: Type-check**

```bash
cd /home/ubuntu/cashew && npx tsc --noEmit
```

Expected: No errors.

- [ ] **Step 3: Run all tests**

```bash
cd /home/ubuntu/cashew && npx vitest run
```

Expected: All tests PASS.

- [ ] **Step 4: Commit**

```bash
cd /home/ubuntu/cashew && git add src/routes/+page.svelte && git commit -m "feat: replace dashboard placeholder with full reporting page"
```

---

### Task 6: Smoke Test

**Files:**
- No new files

- [ ] **Step 1: Start dev server**

```bash
cd /home/ubuntu/cashew && npm run dev -- --host 0.0.0.0 --port 5180 &
sleep 3
```

- [ ] **Step 2: Seed test data via API**

```bash
curl -s -X POST http://localhost:5180/transactions \
  -H 'Content-Type: application/json' \
  -d '{"date":"2026-05-01","payee":"Test Salary","postings":[{"account":"Assets:Bank:HDFC","amount":7500000,"commodity":"INR"},{"account":"Income:Salary","amount":-7500000,"commodity":"INR"}]}'

curl -s -X POST http://localhost:5180/transactions \
  -H 'Content-Type: application/json' \
  -d '{"date":"2026-05-10","payee":"Test Swiggy","postings":[{"account":"Expenses:Food:Dining","amount":45000,"commodity":"INR"},{"account":"Assets:Bank:HDFC","amount":-45000,"commodity":"INR"}]}'
```

- [ ] **Step 3: Test dashboard API**

```bash
curl -s http://localhost:5180/api/dashboard?months=6 | jq .
```

Expected: JSON with `stats`, `netWorth`, `cashFlow`, `categories`, `vendors` fields populated.

- [ ] **Step 4: Test different time ranges**

```bash
curl -s 'http://localhost:5180/api/dashboard?months=3' | jq '.stats'
curl -s 'http://localhost:5180/api/dashboard?months=0' | jq '.stats'
```

Expected: Stats returned for each range.

- [ ] **Step 5: Verify dashboard page loads**

```bash
curl -s http://localhost:5180/ | grep -c 'Dashboard'
```

Expected: `1` or more.

- [ ] **Step 6: Reset and stop**

```bash
kill %1
echo "; Cashew Journal" > data/journal.ledger
echo "; Created: 2026-05-16" >> data/journal.ledger
echo "; Cashew categorization rules" > data/rules.rules
echo "; Format: regex_pattern  Account" >> data/rules.rules
```

- [ ] **Step 7: Commit any remaining changes**

```bash
cd /home/ubuntu/cashew && git add -A && git commit -m "feat: complete Module 5 dashboard with charts and reporting"
```

---

## Self-Review Checklist

**Spec coverage:**
- Stats row (4 cards): Task 5
- Time range selector (3/6/12/all): Task 5
- Net worth timeline (area chart): Task 4 (AreaChart), Task 2 (query)
- Monthly cash flow (bar chart): Task 4 (BarChart), Task 2 (query)
- Spending by category (doughnut): Task 4 (DoughnutChart), Task 2 (query)
- Vendor deep dive (search + table): Task 5
- Dashboard API endpoint: Task 3
- chart.js dependency: Task 1

**Placeholder scan:** No TBDs, TODOs, or vague steps. All code shown inline.

**Type consistency:** `DashboardData` interface defined in db.ts (Task 2) matches the shape used in +page.svelte (Task 5) and +server.ts (Task 3).
