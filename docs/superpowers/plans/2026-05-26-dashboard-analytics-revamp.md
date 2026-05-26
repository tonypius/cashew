# Phase 5: Dashboard & Analytics Revamp Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Merge dashboard into analytics as 7-tab layout, migrate Chart.js to ECharts, fix data calculations, handle #refund/#reimbursement exclusions, add info tooltips.

**Architecture:** Remove the separate dashboard page (root `/` redirects to `/analytics`). Build a shared ECharts base component. Replace all 12 Chart.js components with ECharts equivalents. Add a SQL helper for tag exclusion used across all analytics queries. Add two new analytics tabs (Summary, Vendors) and a reusable InfoTooltip component.

**Tech Stack:** SvelteKit 2, Svelte 5 (runes), ECharts 6, better-sqlite3, TypeScript

---

### Task 1: InfoTooltip Component

**Files:**
- Create: `src/lib/components/ui/InfoTooltip.svelte`

- [ ] **Step 1: Create InfoTooltip component**

```svelte
<script lang="ts">
	interface Props {
		text: string;
	}
	let { text }: Props = $props();
</script>

<span class="info-tip">
	<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
	<span class="info-tip-text">{text}</span>
</span>

<style>
	.info-tip {
		position: relative;
		display: inline-flex;
		align-items: center;
		color: var(--color-text-muted, #868685);
		cursor: help;
	}
	.info-tip-text {
		display: none;
		position: absolute;
		bottom: calc(100% + 6px);
		right: 0;
		width: max-content;
		max-width: 280px;
		padding: 6px 10px;
		border-radius: 8px;
		font-size: 12px;
		line-height: 1.5;
		font-weight: 400;
		background: var(--color-bg, #1e1f1c);
		color: var(--color-text, #e8e8e6);
		border: 1px solid var(--color-border, rgba(14,15,12,0.12));
		box-shadow: 0 4px 12px rgba(0,0,0,0.15);
		z-index: 100;
		pointer-events: none;
	}
	.info-tip:hover .info-tip-text {
		display: block;
	}
</style>
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/components/ui/InfoTooltip.svelte
git commit -m "feat: add InfoTooltip hover component for widget descriptions"
```

---

### Task 2: EChartsBase Shared Component

**Files:**
- Create: `src/lib/components/charts/EChartsBase.svelte`

All ECharts chart components will use this wrapper. It handles init, dispose, resize, and the Svelte 5 proxy workaround (JSON.parse/stringify).

- [ ] **Step 1: Create EChartsBase component**

```svelte
<script lang="ts">
	import * as echarts from 'echarts/core';
	import { CanvasRenderer } from 'echarts/renderers';
	echarts.use([CanvasRenderer]);

	interface Props {
		option: Record<string, any>;
		height?: string;
	}
	let { option, height = '300px' }: Props = $props();
	let container: HTMLDivElement | undefined = $state();
	let chart: echarts.ECharts | null = null;

	$effect(() => {
		if (!container) return;
		if (!chart) {
			chart = echarts.init(container);
		}
		chart.setOption(option, true);
	});

	$effect(() => {
		if (!chart) return;
		const onResize = () => chart?.resize();
		window.addEventListener('resize', onResize);
		return () => {
			window.removeEventListener('resize', onResize);
			if (chart) {
				chart.dispose();
				chart = null;
			}
		};
	});
</script>

<div bind:this={container} style="width: 100%; height: {height};"></div>
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/components/charts/EChartsBase.svelte
git commit -m "feat: add EChartsBase shared chart wrapper with resize and cleanup"
```

---

### Task 3: ECharts Chart Components (All 11 Replacements)

**Files:**
- Create: `src/lib/components/charts/NetWorthArea.svelte`
- Create: `src/lib/components/charts/CashFlowBar.svelte`
- Create: `src/lib/components/charts/CategoryPie.svelte`
- Create: `src/lib/components/charts/SparkLine.svelte`
- Create: `src/lib/components/charts/SankeyFlow.svelte`
- Create: `src/lib/components/charts/SpendTreemap.svelte`
- Create: `src/lib/components/charts/WaterfallBar.svelte`
- Create: `src/lib/components/charts/CategoryStackedBar.svelte`
- Create: `src/lib/components/charts/YoYLines.svelte`
- Create: `src/lib/components/charts/InflationLine.svelte`
- Create: `src/lib/components/charts/ForecastArea.svelte`

Each component takes typed props, builds an ECharts option object, and passes it to `EChartsBase`. All use `$derived` for option computation. All use `JSON.parse(JSON.stringify(data))` to avoid Svelte 5 proxy issues.

- [ ] **Step 1: Create SparkLine component**

```svelte
<script lang="ts">
	import EChartsBase from './EChartsBase.svelte';
	import * as echarts from 'echarts/core';
	import { LineChart } from 'echarts/charts';
	import { CanvasRenderer } from 'echarts/renderers';
	echarts.use([LineChart, CanvasRenderer]);

	interface Props {
		data: number[];
		color?: string;
	}
	let { data, color = '#9fe870' }: Props = $props();
	let rawData = $derived([...data]);

	const option = $derived({
		animation: false,
		grid: { left: 0, right: 0, top: 2, bottom: 2 },
		xAxis: { show: false, type: 'category' as const, data: rawData.map((_, i) => i) },
		yAxis: { show: false, type: 'value' as const },
		series: [{
			type: 'line',
			data: rawData,
			smooth: 0.3,
			symbol: 'none',
			lineStyle: { width: 1.5, color },
			areaStyle: { color: color + '33' }
		}]
	});
</script>

<EChartsBase {option} height="30px" />
```

- [ ] **Step 2: Create NetWorthArea component**

```svelte
<script lang="ts">
	import EChartsBase from './EChartsBase.svelte';
	import * as echarts from 'echarts/core';
	import { LineChart } from 'echarts/charts';
	import { TooltipComponent, GridComponent } from 'echarts/components';
	import { CanvasRenderer } from 'echarts/renderers';
	echarts.use([LineChart, TooltipComponent, GridComponent, CanvasRenderer]);

	interface Props {
		data: { date: string; value: number }[];
	}
	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);

	function fmt(paisa: number): string {
		const abs = Math.abs(paisa);
		if (abs >= 10000000) return (paisa < 0 ? '-' : '') + '₹' + (abs / 10000000).toFixed(1) + 'Cr';
		if (abs >= 100000) return (paisa < 0 ? '-' : '') + '₹' + (abs / 100000).toFixed(1) + 'L';
		if (abs >= 1000) return (paisa < 0 ? '-' : '') + '₹' + (abs / 1000).toFixed(1) + 'K';
		return '₹' + (abs / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	const option = $derived(rawData.length === 0 ? {} : {
		tooltip: {
			trigger: 'axis' as const,
			formatter: (params: any) => `${params[0].axisValue}<br/>${fmt(params[0].value)}`
		},
		grid: { left: 50, right: 16, top: 10, bottom: 30 },
		xAxis: { type: 'category' as const, data: rawData.map(d => d.date), axisLabel: { fontSize: 11, color: '#868685' } },
		yAxis: { type: 'value' as const, axisLabel: { fontSize: 11, color: '#868685', formatter: (v: number) => fmt(v) } },
		series: [{
			type: 'line',
			data: rawData.map(d => d.value),
			smooth: true,
			symbol: 'none',
			lineStyle: { color: '#9fe870', width: 2 },
			areaStyle: { color: { type: 'linear' as const, x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(159,232,112,0.25)' }, { offset: 1, color: 'rgba(159,232,112,0.02)' }] } }
		}]
	});
</script>

<EChartsBase {option} />
```

- [ ] **Step 3: Create CashFlowBar component**

```svelte
<script lang="ts">
	import EChartsBase from './EChartsBase.svelte';
	import * as echarts from 'echarts/core';
	import { BarChart } from 'echarts/charts';
	import { TooltipComponent, GridComponent, LegendComponent } from 'echarts/components';
	import { CanvasRenderer } from 'echarts/renderers';
	echarts.use([BarChart, TooltipComponent, GridComponent, LegendComponent, CanvasRenderer]);

	interface Props {
		data: { month: string; income: number; expenses: number }[];
	}
	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);

	function fmt(paisa: number): string {
		const abs = Math.abs(paisa);
		if (abs >= 100000) return (paisa < 0 ? '-' : '') + '₹' + (abs / 100000).toFixed(1) + 'L';
		return '₹' + (abs / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	const option = $derived(rawData.length === 0 ? {} : {
		tooltip: { trigger: 'axis' as const },
		legend: { top: 0, textStyle: { fontSize: 12, color: '#868685' } },
		grid: { left: 50, right: 16, top: 30, bottom: 30 },
		xAxis: { type: 'category' as const, data: rawData.map(d => d.month), axisLabel: { fontSize: 11, color: '#868685' } },
		yAxis: { type: 'value' as const, axisLabel: { fontSize: 11, color: '#868685', formatter: (v: number) => fmt(v) } },
		series: [
			{ name: 'Income', type: 'bar', data: rawData.map(d => d.income), itemStyle: { color: '#4ade80' } },
			{ name: 'Expenses', type: 'bar', data: rawData.map(d => d.expenses), itemStyle: { color: '#f87171' } }
		]
	});
</script>

<EChartsBase {option} />
```

- [ ] **Step 4: Create CategoryPie component**

```svelte
<script lang="ts">
	import EChartsBase from './EChartsBase.svelte';
	import * as echarts from 'echarts/core';
	import { PieChart } from 'echarts/charts';
	import { TooltipComponent, LegendComponent } from 'echarts/components';
	import { CanvasRenderer } from 'echarts/renderers';
	echarts.use([PieChart, TooltipComponent, LegendComponent, CanvasRenderer]);

	interface Props {
		data: { account: string; amount: number }[];
	}
	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);

	const COLORS = ['#9fe870', '#fbbf24', '#818cf8', '#f87171', '#38bdf8', '#a78bfa', '#fb923c', '#4ade80'];

	function fmt(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	const option = $derived(rawData.length === 0 ? {} : {
		tooltip: { formatter: (p: any) => `${p.name}: ${fmt(p.value)}` },
		legend: { orient: 'vertical' as const, right: 0, top: 'center', textStyle: { fontSize: 11, color: '#868685' } },
		series: [{
			type: 'pie',
			radius: ['40%', '70%'],
			center: ['35%', '50%'],
			data: rawData.map((d, i) => ({
				name: d.account.replace('Expenses:', ''),
				value: d.amount,
				itemStyle: { color: COLORS[i % COLORS.length] }
			})),
			label: { show: false }
		}]
	});
</script>

<EChartsBase {option} />
```

- [ ] **Step 5: Create SankeyFlow component**

```svelte
<script lang="ts">
	import EChartsBase from './EChartsBase.svelte';
	import * as echarts from 'echarts/core';
	import { SankeyChart } from 'echarts/charts';
	import { TooltipComponent } from 'echarts/components';
	import { CanvasRenderer } from 'echarts/renderers';
	echarts.use([SankeyChart, TooltipComponent, CanvasRenderer]);

	interface Props {
		data: { from: string; to: string; flow: number }[];
	}
	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);

	function fmt(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	const option = $derived(rawData.length === 0 ? {} : {
		tooltip: { trigger: 'item' as const },
		series: [{
			type: 'sankey',
			data: [...new Set(rawData.flatMap(d => [d.from, d.to]))].map(name => ({ name })),
			links: rawData.map(d => ({ source: d.from, target: d.to, value: d.flow })),
			emphasis: { focus: 'adjacency' as const },
			lineStyle: { color: 'gradient' as const, curveness: 0.5 },
			label: { fontSize: 12, color: '#454745' }
		}]
	});
</script>

<EChartsBase {option} height="350px" />
```

- [ ] **Step 6: Create SpendTreemap component**

```svelte
<script lang="ts">
	import EChartsBase from './EChartsBase.svelte';
	import * as echarts from 'echarts/core';
	import { TreemapChart } from 'echarts/charts';
	import { TooltipComponent } from 'echarts/components';
	import { CanvasRenderer } from 'echarts/renderers';
	echarts.use([TreemapChart, TooltipComponent, CanvasRenderer]);

	interface Props {
		data: { category: string; parent: string; amount: number }[];
	}
	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);

	const COLORS = ['#9fe870', '#fbbf24', '#818cf8', '#f87171', '#38bdf8', '#a78bfa', '#fb923c', '#4ade80'];

	function fmt(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });
	}

	const option = $derived(rawData.length === 0 ? {} : {
		tooltip: { formatter: (p: any) => `${p.name}: ${fmt(p.value)}` },
		series: [{
			type: 'treemap',
			data: rawData.map((d, i) => ({
				name: d.category,
				value: d.amount,
				itemStyle: { color: COLORS[i % COLORS.length] }
			})),
			label: { show: true, fontSize: 12, formatter: (p: any) => `${p.name}\n${fmt(p.value)}` },
			breadcrumb: { show: false },
			leafDepth: 1
		}]
	});
</script>

<EChartsBase {option} height="250px" />
```

- [ ] **Step 7: Create WaterfallBar component**

```svelte
<script lang="ts">
	import EChartsBase from './EChartsBase.svelte';
	import * as echarts from 'echarts/core';
	import { BarChart } from 'echarts/charts';
	import { TooltipComponent, GridComponent } from 'echarts/components';
	import { CanvasRenderer } from 'echarts/renderers';
	echarts.use([BarChart, TooltipComponent, GridComponent, CanvasRenderer]);

	interface Props {
		data: { label: string; value: number; type: 'income' | 'expense' | 'net' }[];
	}
	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);

	function fmt(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	// Waterfall via invisible base + visible bar
	const option = $derived(rawData.length === 0 ? {} : (() => {
		const labels = rawData.map(d => d.label);
		const values = rawData.map(d => d.value);
		// Build running totals for waterfall positioning
		let running = 0;
		const bases: number[] = [];
		const heights: number[] = [];
		const colors: string[] = [];
		for (const d of rawData) {
			if (d.type === 'income') {
				bases.push(0);
				heights.push(d.value);
				colors.push('#4ade80');
				running = d.value;
			} else if (d.type === 'expense') {
				bases.push(running + d.value);
				heights.push(-d.value);
				colors.push('#f87171');
				running += d.value;
			} else {
				bases.push(0);
				heights.push(d.value);
				colors.push('#38bdf8');
			}
		}
		return {
			tooltip: { trigger: 'axis' as const, formatter: (params: any) => `${params[1].axisValue}<br/>${fmt(params[1].value)}` },
			grid: { left: 60, right: 16, top: 10, bottom: 30 },
			xAxis: { type: 'category' as const, data: labels, axisLabel: { fontSize: 11, color: '#868685' } },
			yAxis: { type: 'value' as const, axisLabel: { fontSize: 11, color: '#868685' } },
			series: [
				{ type: 'bar', stack: 'waterfall', data: bases, itemStyle: { color: 'transparent' }, barWidth: '40%' },
				{ type: 'bar', stack: 'waterfall', data: heights, itemStyle: { color: (p: any) => colors[p.dataIndex] }, barWidth: '40%' }
			]
		};
	})());
</script>

<EChartsBase {option} />
```

- [ ] **Step 8: Create CategoryStackedBar component**

```svelte
<script lang="ts">
	import EChartsBase from './EChartsBase.svelte';
	import * as echarts from 'echarts/core';
	import { BarChart } from 'echarts/charts';
	import { TooltipComponent, GridComponent, LegendComponent } from 'echarts/components';
	import { CanvasRenderer } from 'echarts/renderers';
	echarts.use([BarChart, TooltipComponent, GridComponent, LegendComponent, CanvasRenderer]);

	interface Props {
		data: { month: string; categories: Record<string, number> }[];
	}
	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);

	const COLORS = ['#9fe870', '#fbbf24', '#818cf8', '#f87171', '#38bdf8', '#a78bfa', '#fb923c', '#4ade80'];

	function fmt(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	const option = $derived(rawData.length === 0 ? {} : (() => {
		const months = rawData.map(d => d.month);
		const allCats = [...new Set(rawData.flatMap(d => Object.keys(d.categories)))];
		return {
			tooltip: { trigger: 'axis' as const },
			legend: { top: 0, textStyle: { fontSize: 11, color: '#868685' } },
			grid: { left: 50, right: 16, top: 30, bottom: 30 },
			xAxis: { type: 'category' as const, data: months, axisLabel: { fontSize: 11, color: '#868685' } },
			yAxis: { type: 'value' as const, axisLabel: { fontSize: 11, color: '#868685' } },
			series: allCats.map((cat, i) => ({
				name: cat,
				type: 'bar',
				stack: 'total',
				data: rawData.map(d => d.categories[cat] ?? 0),
				itemStyle: { color: COLORS[i % COLORS.length] }
			}))
		};
	})());
</script>

<EChartsBase {option} />
```

- [ ] **Step 9: Create YoYLines component**

```svelte
<script lang="ts">
	import EChartsBase from './EChartsBase.svelte';
	import * as echarts from 'echarts/core';
	import { LineChart } from 'echarts/charts';
	import { TooltipComponent, GridComponent, LegendComponent } from 'echarts/components';
	import { CanvasRenderer } from 'echarts/renderers';
	echarts.use([LineChart, TooltipComponent, GridComponent, LegendComponent, CanvasRenderer]);

	interface Props {
		data: { year: number; month: number; income: number; expenses: number }[];
	}
	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);

	const COLORS = ['#9fe870', '#f87171', '#38bdf8', '#a78bfa', '#fbbf24'];
	const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

	function fmt(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	const option = $derived(rawData.length === 0 ? {} : (() => {
		const years = [...new Set(rawData.map(d => d.year))].sort();
		return {
			tooltip: { trigger: 'axis' as const },
			legend: { top: 0, textStyle: { fontSize: 12, color: '#868685' } },
			grid: { left: 50, right: 16, top: 30, bottom: 30 },
			xAxis: { type: 'category' as const, data: months, axisLabel: { fontSize: 11, color: '#868685' } },
			yAxis: { type: 'value' as const, axisLabel: { fontSize: 11, color: '#868685' } },
			series: years.map((year, i) => ({
				name: String(year),
				type: 'line',
				data: months.map((_, mi) => {
					const match = rawData.find(d => d.year === year && d.month === mi + 1);
					return match ? match.expenses : null;
				}),
				smooth: true,
				symbol: 'circle',
				symbolSize: 4,
				lineStyle: { color: COLORS[i % COLORS.length] },
				itemStyle: { color: COLORS[i % COLORS.length] }
			}))
		};
	})());
</script>

<EChartsBase {option} />
```

- [ ] **Step 10: Create InflationLine component**

```svelte
<script lang="ts">
	import EChartsBase from './EChartsBase.svelte';
	import * as echarts from 'echarts/core';
	import { LineChart } from 'echarts/charts';
	import { TooltipComponent, GridComponent, LegendComponent } from 'echarts/components';
	import { CanvasRenderer } from 'echarts/renderers';
	echarts.use([LineChart, TooltipComponent, GridComponent, LegendComponent, CanvasRenderer]);

	interface Props {
		data: { category: string; month: string; amount: number; movingAvg: number | null }[];
	}
	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);

	const COLORS = ['#9fe870', '#fbbf24', '#818cf8', '#f87171', '#38bdf8', '#a78bfa', '#fb923c', '#4ade80'];

	function fmt(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	const option = $derived(rawData.length === 0 ? {} : (() => {
		const categories = [...new Set(rawData.map(d => d.category))];
		const months = [...new Set(rawData.map(d => d.month))].sort();
		return {
			tooltip: { trigger: 'axis' as const },
			legend: { top: 0, textStyle: { fontSize: 11, color: '#868685' } },
			grid: { left: 50, right: 16, top: 30, bottom: 30 },
			xAxis: { type: 'category' as const, data: months, axisLabel: { fontSize: 11, color: '#868685' } },
			yAxis: { type: 'value' as const, axisLabel: { fontSize: 11, color: '#868685' } },
			series: categories.map((cat, i) => ({
				name: cat.split(':').pop() || cat,
				type: 'line',
				data: months.map(m => {
					const entry = rawData.find(d => d.category === cat && d.month === m);
					return entry?.movingAvg ?? null;
				}),
				smooth: true,
				symbol: 'none',
				lineStyle: { color: COLORS[i % COLORS.length], type: 'dashed' as const },
				itemStyle: { color: COLORS[i % COLORS.length] }
			}))
		};
	})());
</script>

<EChartsBase {option} />
```

- [ ] **Step 11: Create ForecastArea component**

```svelte
<script lang="ts">
	import EChartsBase from './EChartsBase.svelte';
	import * as echarts from 'echarts/core';
	import { LineChart } from 'echarts/charts';
	import { TooltipComponent, GridComponent } from 'echarts/components';
	import { CanvasRenderer } from 'echarts/renderers';
	echarts.use([LineChart, TooltipComponent, GridComponent, CanvasRenderer]);

	interface Props {
		data: { month: string; actual: number | null; forecast: number | null; upper: number | null; lower: number | null }[];
	}
	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);

	function fmt(paisa: number): string {
		const abs = Math.abs(paisa);
		if (abs >= 100000) return '₹' + (abs / 100000).toFixed(1) + 'L';
		return '₹' + (abs / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	const option = $derived(rawData.length === 0 ? {} : {
		tooltip: { trigger: 'axis' as const },
		grid: { left: 50, right: 16, top: 10, bottom: 30 },
		xAxis: { type: 'category' as const, data: rawData.map(d => d.month), axisLabel: { fontSize: 11, color: '#868685' } },
		yAxis: { type: 'value' as const, axisLabel: { fontSize: 11, color: '#868685' } },
		series: [
			{
				name: 'Actual',
				type: 'line',
				data: rawData.map(d => d.actual),
				smooth: true,
				symbol: 'none',
				lineStyle: { color: '#9fe870', width: 2 },
				areaStyle: { color: 'rgba(159,232,112,0.1)' }
			},
			{
				name: 'Forecast',
				type: 'line',
				data: rawData.map(d => d.forecast),
				smooth: true,
				symbol: 'none',
				lineStyle: { color: '#38bdf8', width: 2, type: 'dashed' as const }
			},
			{
				name: 'Upper',
				type: 'line',
				data: rawData.map(d => d.upper),
				symbol: 'none',
				lineStyle: { width: 0 },
				areaStyle: { color: 'rgba(56,189,248,0.1)' }
			},
			{
				name: 'Lower',
				type: 'line',
				data: rawData.map(d => d.lower),
				symbol: 'none',
				lineStyle: { width: 0 },
				areaStyle: { color: 'rgba(56,189,248,0.1)' }
			}
		]
	});
</script>

<EChartsBase {option} />
```

- [ ] **Step 12: Commit all chart components**

```bash
git add src/lib/components/charts/NetWorthArea.svelte src/lib/components/charts/CashFlowBar.svelte src/lib/components/charts/CategoryPie.svelte src/lib/components/charts/SparkLine.svelte src/lib/components/charts/SankeyFlow.svelte src/lib/components/charts/SpendTreemap.svelte src/lib/components/charts/WaterfallBar.svelte src/lib/components/charts/CategoryStackedBar.svelte src/lib/components/charts/YoYLines.svelte src/lib/components/charts/InflationLine.svelte src/lib/components/charts/ForecastArea.svelte
git commit -m "feat: add all 11 ECharts chart components replacing Chart.js"
```

---

### Task 4: Tag Exclusion SQL Helper + Fix Analytics Queries

**Files:**
- Modify: `src/lib/server/analytics.ts`
- Modify: `src/lib/server/db.ts`

Add a reusable SQL fragment for excluding #refund and #reimbursement transactions. Apply it to all expense/income queries in analytics.ts. Fix net worth calculation.

- [ ] **Step 1: Add tag exclusion helper in analytics.ts**

At the top of `analytics.ts`, add a constant SQL fragment:

```typescript
// SQL fragment to exclude refund and reimbursement tagged transactions from expense/income totals
const EXCLUDE_TAGGED = `
AND NOT EXISTS (SELECT 1 FROM transactions t2 WHERE t2.id = t.id AND t2.metadata LIKE '%#refund%')
AND NOT EXISTS (SELECT 1 FROM transactions t2 WHERE t2.id = t.id AND t2.metadata LIKE '%#reimbursement%')
`;
```

- [ ] **Step 2: Apply EXCLUDE_TAGGED to getOverviewData**

In `getOverviewData`, update the `monthExpenses` query to add `${EXCLUDE_TAGGED}` before the date params. Update the savings rate history `cfRows` query to add `${EXCLUDE_TAGGED}` in both the income and expenses CASE clauses. For the net worth timeline `nwRows` query, do NOT add the exclusion (refunds/reimbursements are real cash and affect net worth).

- [ ] **Step 3: Apply EXCLUDE_TAGGED to getCashFlowData**

In `getCashFlowData`, add `${EXCLUDE_TAGGED}` to:
- `incomeSources` query (exclude reimbursements from income side)
- `expenseCategories` query
- `topExpenses` query
- Do NOT add to waterfall income total

- [ ] **Step 4: Apply EXCLUDE_TAGGED to getTrendsData**

Add `${EXCLUDE_TAGGED}` to:
- `yoyRows` expenses CASE clause
- `inflationRows` query
- `heatmapRows` query

- [ ] **Step 5: Apply EXCLUDE_TAGGED to getCategoriesData**

Add `${EXCLUDE_TAGGED}` to:
- `catRows` (treemap) query
- `barRows` (stacked bar) query

- [ ] **Step 6: Apply EXCLUDE_TAGGED to getProjectionsData**

Add `${EXCLUDE_TAGGED}` to:
- `velocityRows` (budget velocity) query
- Do NOT add to net worth forecast (all transactions affect net worth)

- [ ] **Step 7: Fix net worth calculation**

In `getOverviewData`, the `totalAssets` query currently sums ALL asset postings (including refunds/reimbursements, which is correct for net worth). No change needed for totalAssets/totalLiabilities.

For the net worth timeline, the current cumulative approach starting from 0 is correct in principle but may not reflect true opening balance. Change to calculate total net worth at each month-end by running cumulative of all-time deltas up to that month.

- [ ] **Step 8: Fix emergency fund to use liquid assets**

Add a `liquidAccountFilter` parameter to `getOverviewData` (default: `'Assets:Bank:%', 'Assets:Checking:%'`). Replace the `totalAssets` query for emergency fund calculation with:

```typescript
const liquidFilter = liquidAccounts.map(a => `p.account LIKE '${a}'`).join(' OR ');
const liquidAssets = (db.prepare(`
	SELECT COALESCE(SUM(p.amount), 0) as total FROM postings p
	JOIN transactions t ON t.id = p.transaction_id
	WHERE ${liquidFilter || '1=0'}
`).get() as any).total;
```

Use `liquidAssets` instead of `totalAssets` for `emergencyMonths`.

- [ ] **Step 9: Add new data functions**

Add `getSummaryData` that calls the same queries as the old `getDashboardData` in `db.ts` but using the fixed calculations and tag exclusions. Add `getVendorsData` for the Vendors tab:

```typescript
export function getVendorsData(db: Database.Database, range: DateRange, fy?: number) {
	const startDate = dateFromRange(range, fy);
	const dateFilter = startDate ? ` AND t.date >= '${startDate}'` : '';
	return db.prepare(`
		SELECT t.payee as payee,
		       SUM(p.amount) as total,
		       COUNT(*) as count
		FROM postings p
		JOIN transactions t ON t.id = p.transaction_id
		WHERE p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized'
		${dateFilter} ${EXCLUDE_TAGGED}
		GROUP BY t.payee
		ORDER BY total DESC
	`).all() as { payee: string; total: number; count: number }[];
}
```

- [ ] **Step 10: Commit**

```bash
git add src/lib/server/analytics.ts src/lib/server/db.ts
git commit -m "fix: add tag exclusion SQL helper, fix net worth and emergency fund calculations"
```

---

### Task 5: New API Endpoints

**Files:**
- Create: `src/routes/api/analytics/summary/+server.ts`
- Create: `src/routes/api/analytics/vendors/+server.ts`
- Modify: `src/routes/api/analytics/overview/+server.ts` (if exists, update to use new data)

- [ ] **Step 1: Create summary endpoint**

Follow existing analytics endpoint pattern:

```typescript
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAppState } from '$lib/server/app-state';
import { getOverviewData } from '$lib/server/analytics';

export const GET: RequestHandler = async ({ url }) => {
	const { db } = getAppState();
	const range = (url.searchParams.get('range') || '1Y') as any;
	const data = getOverviewData(db, range);
	return json(data);
};
```

- [ ] **Step 2: Create vendors endpoint**

```typescript
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAppState } from '$lib/server/app-state';
import { getVendorsData } from '$lib/server/analytics';

export const GET: RequestHandler = async ({ url }) => {
	const { db } = getAppState();
	const range = (url.searchParams.get('range') || '1Y') as any;
	const vendors = getVendorsData(db, range);
	return json({ vendors });
};
```

- [ ] **Step 3: Commit**

```bash
git add src/routes/api/analytics/summary/+server.ts src/routes/api/analytics/vendors/+server.ts
git commit -m "feat: add summary and vendors API endpoints for new analytics tabs"
```

---

### Task 6: Analytics Page — 7-Tab Layout with New Components

**Files:**
- Modify: `src/routes/analytics/+page.svelte`

- [ ] **Step 1: Update tabs array to 7 tabs**

Change the tabs array to:
```typescript
const tabs = [
	{ id: 'summary', label: 'Summary' },
	{ id: 'cashflow', label: 'Cash Flow' },
	{ id: 'trends', label: 'Trends' },
	{ id: 'categories', label: 'Categories' },
	{ id: 'recurring', label: 'Recurring' },
	{ id: 'projections', label: 'Projections' },
	{ id: 'vendors', label: 'Vendors' }
] as const;
```

- [ ] **Step 2: Update imports to use new ECharts components**

Replace all old Chart.js imports with:
```typescript
import NetWorthArea from '$lib/components/charts/NetWorthArea.svelte';
import CashFlowBar from '$lib/components/charts/CashFlowBar.svelte';
import CategoryPie from '$lib/components/charts/CategoryPie.svelte';
import SparkLine from '$lib/components/charts/SparkLine.svelte';
import SankeyFlow from '$lib/components/charts/SankeyFlow.svelte';
import SpendTreemap from '$lib/components/charts/SpendTreemap.svelte';
import WaterfallBar from '$lib/components/charts/WaterfallBar.svelte';
import CategoryStackedBar from '$lib/components/charts/CategoryStackedBar.svelte';
import YoYLines from '$lib/components/charts/YoYLines.svelte';
import InflationLine from '$lib/components/charts/InflationLine.svelte';
import ForecastArea from '$lib/components/charts/ForecastArea.svelte';
import InfoTooltip from '$lib/components/ui/InfoTooltip.svelte';
```

- [ ] **Step 3: Add Summary tab UI**

Add before the existing overview section. Include 4 KPI cards with sparklines, budget pacing, health score gauge, alert bar, and net worth timeline. Each widget gets an `InfoTooltip`.

- [ ] **Step 4: Add Vendors tab UI**

Add a new section for vendors with search input and table, similar to the old dashboard vendor widget.

- [ ] **Step 5: Update existing tab sections**

Update Cash Flow to use `SankeyFlow`, `WaterfallBar`, and `CashFlowBar`. Update Trends to use `YoYLines`, `InflationLine`. Update Categories to use `SpendTreemap`, `CategoryStackedBar`, `CategoryPie`. Update Projections to use `ForecastArea`.

- [ ] **Step 6: Remove old overview section**

The old `overview` tab content (with `AreaChart`, `GaugeChart`) is now the `summary` tab with new components. Remove the old section entirely.

- [ ] **Step 7: Commit**

```bash
git add src/routes/analytics/+page.svelte
git commit -m "feat: 7-tab analytics layout with ECharts components and info tooltips"
```

---

### Task 7: Root Redirect + Remove Old Dashboard

**Files:**
- Modify: `src/routes/+page.svelte` → replace with redirect
- Delete: `src/routes/api/dashboard/+server.ts`
- Delete: All old Chart.js chart components (12 files)

- [ ] **Step 1: Replace root page with redirect**

```svelte
<script lang="ts">
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';

	onMount(() => {
		goto('/analytics', { replaceState: true });
	});
</script>

<p style="color: var(--color-text-muted);">Redirecting to analytics...</p>
```

- [ ] **Step 2: Delete old dashboard API**

```bash
rm src/routes/api/dashboard/+server.ts
```

- [ ] **Step 3: Delete old Chart.js components**

```bash
rm src/lib/components/charts/AreaChart.svelte
rm src/lib/components/charts/BarChart.svelte
rm src/lib/components/charts/DoughnutChart.svelte
rm src/lib/components/charts/ChartWrapper.svelte
rm src/lib/components/charts/SankeyChart.svelte
rm src/lib/components/charts/TreemapChart.svelte
rm src/lib/components/charts/WaterfallChart.svelte
rm src/lib/components/charts/StackedBarChart.svelte
rm src/lib/components/charts/YoYOverlay.svelte
rm src/lib/components/charts/InflationTracker.svelte
rm src/lib/components/charts/NetWorthForecast.svelte
```

Note: Do NOT delete `SparkLine.svelte` — the new one was already created in Task 3. Do NOT delete `GaugeChart.svelte` or `CalendarHeatmap.svelte` — those are already ECharts.

- [ ] **Step 4: Remove Chart.js from package.json**

```bash
npm uninstall chart.js chartjs-chart-sankey chartjs-chart-treemap
```

- [ ] **Step 5: Build and verify**

```bash
npm run build
```

Expected: Build passes with no errors. No Chart.js imports remain.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: remove dashboard page, delete Chart.js components and dependencies"
```

---

### Task 8: Update Navigation + README

**Files:**
- Modify: `src/routes/+layout.svelte` (update nav links — remove Dashboard, ensure Analytics link points to `/analytics`)
- Modify: `README.md`

- [ ] **Step 1: Update layout navigation**

In `+layout.svelte`, change the "Dashboard" nav item to point to `/analytics` with label "Analytics". Remove any separate analytics link if it exists.

- [ ] **Step 2: Update README**

Update the Dashboard section to reflect the merged 7-tab analytics layout. Update the Analytics Lab section to list all 7 tabs. Note that Chart.js has been fully replaced by ECharts.

- [ ] **Step 3: Commit**

```bash
git add src/routes/+layout.svelte README.md
git commit -m "docs: update nav and README for merged analytics layout"
```

---

### Task 9: Final Verification

- [ ] **Step 1: Full build**

```bash
npm run build
```

- [ ] **Step 2: Start dev server and verify all 7 tabs load**

```bash
npm run dev
```

Open http://localhost:5173 — should redirect to /analytics. Verify each tab renders without console errors.

- [ ] **Step 3: Verify refund exclusion**

Check that a transaction tagged `#refund` does not appear in expense totals, monthly burn, savings rate, or category charts.

- [ ] **Step 4: Verify info tooltips**

Hover over each ⓘ icon — tooltip should appear with the correct description text.
