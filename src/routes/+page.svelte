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
		budgets: { category: string; budget: number; spent: number }[];
	}

	let data = $state<DashboardData | null>(null);
	let months = $state(6);
	let vendorSearch = $state('');
	let recurringData = $state<any[]>([]);
	let anomalies = $state<any[]>([]);
	let loading = $state(true);

	const middot = '\u00B7';
	function formatINR(paisa: number): string {
		const abs = Math.abs(paisa);
		const formatted = (abs / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 });
		return (paisa < 0 ? '-' : '') + '₹' + formatted;
	}

	function budgetColor(pct: number): string {
		if (pct >= 100) return 'bg-[#d03238]';
		if (pct >= 75) return 'bg-[#856404]';
		return 'bg-[#054d28]';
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
		<h1 class="text-2xl sm:text-3xl font-black" style="font-feature-settings: 'calt'">Dashboard</h1>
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
		<div class="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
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

		{#if data.budgets.length > 0}
			<Card title="Budget vs Actuals (This Month)">
				<div class="space-y-3">
					{#each data.budgets as item}
						{@const pct = Math.round((item.spent / item.budget) * 100)}
						<div>
							<div class="flex justify-between text-sm mb-1">
								<span class="font-medium text-[#0e0f0c]">{item.category.replace('Expenses:', '')}</span>
								<span class="text-[#868685]">{formatINR(item.spent)} / {formatINR(item.budget)}</span>
							</div>
							<div class="h-2 rounded-full bg-[rgba(14,15,12,0.06)] overflow-hidden">
								<div
									class="h-full rounded-full {budgetColor(pct)} transition-all"
									style="width: {Math.min(pct, 100)}%"
								></div>
							</div>
							<div class="text-right text-xs mt-0.5 {pct >= 100 ? 'text-[#d03238] font-semibold' : 'text-[#868685]'}">
								{pct}%
							</div>
						</div>
					{/each}
				</div>
			</Card>
		{:else}
			<Card title="Budget vs Actuals (This Month)">
				<p class="text-sm text-[#868685]">
					No budgets set yet. <a href="/settings" class="text-[#054d28] font-medium hover:underline">Set budgets in Settings</a> to track spending against your limits.
				</p>
			</Card>
		{/if}

		<div class="grid grid-cols-1 sm:grid-cols-2 gap-6">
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
