<script lang="ts">
	import Card from '$lib/components/ui/Card.svelte';
	import TimeRangeSelect from '$lib/components/ui/TimeRangeSelect.svelte';
	import AreaChart from '$lib/components/charts/AreaChart.svelte';
	import GaugeChart from '$lib/components/charts/GaugeChart.svelte';
	import SankeyChart from '$lib/components/charts/SankeyChart.svelte';
	import WaterfallChart from '$lib/components/charts/WaterfallChart.svelte';
	import CalendarHeatmap from '$lib/components/charts/CalendarHeatmap.svelte';
	import YoYOverlay from '$lib/components/charts/YoYOverlay.svelte';
	import InflationTracker from '$lib/components/charts/InflationTracker.svelte';
	import TreemapChart from '$lib/components/charts/TreemapChart.svelte';
	import StackedBarChart from '$lib/components/charts/StackedBarChart.svelte';

	const tabs = [
		{ id: 'overview', label: 'Overview' },
		{ id: 'cashflow', label: 'Cash Flow' },
		{ id: 'trends', label: 'Trends' },
		{ id: 'categories', label: 'Categories' },
		{ id: 'recurring', label: 'Recurring' },
		{ id: 'projections', label: 'Projections' }
	] as const;

	type TabId = (typeof tabs)[number]['id'];

	let activeTab = $state<TabId>('overview');
	let range = $state('1Y');
	let data = $state<any>(null);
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

	async function loadData() {
		loading = true;
		try {
			const res = await fetch(`/api/analytics/${activeTab}?range=${range}`);
			data = await res.json();
		} catch {
			data = null;
		}
		loading = false;
	}

	$effect(() => {
		loadData();
	});

	let lastSavingsRate = $derived(
		data?.savingsRateHistory?.length > 0
			? Math.round(data.savingsRateHistory[data.savingsRateHistory.length - 1].rate)
			: 0
	);

	let healthScore = $derived(data?.healthScore?.score ?? 0);
	let healthGrade = $derived(data?.healthScore?.grade ?? '-');

	let healthLabel = $derived(
		healthScore >= 80 ? 'Excellent' :
		healthScore >= 65 ? 'Good' :
		healthScore >= 50 ? 'Fair' :
		healthScore >= 35 ? 'Needs Work' :
		'At Risk'
	);

	let savingsLabel = $derived(
		lastSavingsRate >= 30 ? 'Strong' :
		lastSavingsRate >= 15 ? 'Moderate' :
		lastSavingsRate >= 5 ? 'Building' :
		'Low'
	);

	let avgMonthlyIncome = $derived(data?.quickStats?.monthIncome ?? 0);
	let avgMonthlySpend = $derived(data?.quickStats?.monthExpenses ?? 0);
	let totalAssets = $derived(data?.quickStats?.totalAssets ?? 0);
	let monthlyExpAvg = $derived(
		data?.savingsRateHistory?.length > 0 && data?.quickStats?.monthExpenses
			? data.quickStats.monthExpenses
			: 1
	);
	let emergencyMonths = $derived(
		monthlyExpAvg > 0 ? Math.round((totalAssets / monthlyExpAvg) * 10) / 10 : 0
	);

	let netWorthData = $derived(
		data?.netWorthTimeline?.map((n: any) => ({ date: n.date, value: n.value })) ?? []
	);

	function switchTab(tabId: TabId) {
		activeTab = tabId;
		loadData();
	}
</script>

<div class="space-y-6">
	<div class="flex items-center justify-between flex-wrap gap-3">
		<h1 class="text-2xl sm:text-3xl font-black" style="font-feature-settings: 'calt'">Analytics Lab</h1>
		<TimeRangeSelect bind:value={range} onchange={loadData} />
	</div>

	<nav class="flex gap-2 overflow-x-auto pb-2">
		{#each tabs as tab (tab.id)}
			<button
				class="tab-pill"
				class:active={activeTab === tab.id}
				onclick={() => switchTab(tab.id)}
				type="button"
			>
				{tab.label}
			</button>
		{/each}
	</nav>

	{#if loading || !data}
		<p style="color: var(--color-text-muted);">Loading...</p>
	{:else if activeTab === 'overview'}
		<Card title="Net Worth Timeline">
			{#if netWorthData.length > 0}
				<AreaChart data={netWorthData} />
			{:else}
				<p class="text-center py-8" style="color: var(--color-text-muted);">No data yet</p>
			{/if}
		</Card>

		<div class="grid grid-cols-1 sm:grid-cols-2 gap-6">
			<Card>
				<h3 class="font-semibold mb-2" style="color: var(--color-text);">Savings Rate</h3>
				<GaugeChart value={lastSavingsRate} max={100} label="%" />
				<p class="text-center mt-2 text-sm font-semibold" style="color: var(--color-text-secondary);">{savingsLabel}</p>
			</Card>
			<Card>
				<h3 class="font-semibold mb-2" style="color: var(--color-text);">Financial Health</h3>
				<GaugeChart
					value={healthScore}
					max={100}
					label=""
				/>
				<div class="text-center mt-2">
					<span class="text-lg font-bold" style="color: var(--color-text);">{healthGrade}</span>
					<span class="text-sm ml-2" style="color: var(--color-text-secondary);">{healthLabel}</span>
				</div>
			</Card>
		</div>

		<div class="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
			<Card>
				<p class="text-xs uppercase tracking-wide" style="color: var(--color-text-muted);">Avg Monthly Income</p>
				<p class="text-xl font-bold mt-1" style="color: var(--color-positive);">{formatCompact(avgMonthlyIncome)}</p>
			</Card>
			<Card>
				<p class="text-xs uppercase tracking-wide" style="color: var(--color-text-muted);">Avg Monthly Spend</p>
				<p class="text-xl font-bold mt-1" style="color: var(--color-danger);">{formatCompact(avgMonthlySpend)}</p>
			</Card>
			<Card>
				<p class="text-xs uppercase tracking-wide" style="color: var(--color-text-muted);">Emergency Fund</p>
				<p class="text-xl font-bold mt-1" style="color: var(--color-warning);">{emergencyMonths} mo</p>
			</Card>
			<Card>
				<p class="text-xs uppercase tracking-wide" style="color: var(--color-text-muted);">Net Worth</p>
				<p class="text-xl font-bold mt-1" style="color: var(--color-positive);">{formatCompact(data?.quickStats?.netWorth ?? 0)}</p>
			</Card>
		</div>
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
	{:else}
		<div class="text-center py-12">
			<p class="text-lg font-semibold" style="color: var(--color-text-secondary);">{tabs.find(t => t.id === activeTab)?.label || activeTab}</p>
			<p style="color: var(--color-text-muted);">Coming soon</p>
		</div>
	{/if}
</div>

<style>
	.tab-pill {
		padding: 0.5rem 1rem;
		border-radius: 9999px;
		font-size: 0.8125rem;
		font-weight: 500;
		border: none;
		cursor: pointer;
		white-space: nowrap;
		transition: background-color 0.15s, color 0.15s;
		background-color: var(--color-bg-subtle);
		color: var(--color-text-secondary);
	}

	.tab-pill:hover {
		background-color: var(--color-accent-hover);
	}

	.tab-pill.active {
		background-color: var(--color-accent);
		color: var(--color-accent-text);
		font-weight: 600;
	}
</style>
