<script lang="ts">
	import Card from '$lib/components/ui/Card.svelte';
	import AlertBar from '$lib/components/ui/AlertBar.svelte';
	import AreaChart from '$lib/components/charts/AreaChart.svelte';
	import BarChart from '$lib/components/charts/BarChart.svelte';
	import DoughnutChart from '$lib/components/charts/DoughnutChart.svelte';
	import SparkLine from '$lib/components/charts/SparkLine.svelte';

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
	let recurringDue = $state<{ total: number; count: number; nextBill: string }>({ total: 0, count: 0, nextBill: '' });
	let savingsRateHistory = $state<number[]>([]);
	let monthlyBurnHistory = $state<number[]>([]);
	let loading = $state(true);

	const middot = '·';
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

	const dayOfMonth = $derived(new Date().getDate());
	const daysInMonth = $derived(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate());
	const monthProgress = $derived(Math.round((dayOfMonth / daysInMonth) * 100));

	async function loadDashboard() {
		loading = true;
		const [dashRes, anomRes, recurRes] = await Promise.all([
			fetch(`/api/dashboard?months=${months}`),
			fetch('/api/anomalies'),
			fetch('/api/recurring')
		]);
		data = await dashRes.json();
		anomalies = await anomRes.json();
		const recurringResp = await recurRes.json();
			const recurring: any[] = Array.isArray(recurringResp) ? recurringResp : (recurringResp.recurring || []);
		const due = recurring.filter((r: any) => r.cadence === 'monthly');
		recurringDue = {
			total: due.reduce((s: number, r: any) => s + r.avgAmount, 0),
			count: due.length,
			nextBill: due.length > 0 ? due[0].examplePayee : ''
		};
		if (data) {
			savingsRateHistory = data.cashFlow.map(m =>
				m.income > 0 ? Math.round(((m.income - m.expenses) / m.income) * 100) : 0
			);
			monthlyBurnHistory = data.cashFlow.map(m => m.expenses);
		}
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
					<p class="text-xs mt-1" style="color: var(--color-text-muted);">vs {formatCompact(avg)} avg</p>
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

		{#if data.budgets.length > 0}
			<Card>
				<div class="flex justify-between items-center mb-3">
					<h3 class="font-semibold">Budget Pacing</h3>
					<span class="text-xs" style="color: var(--color-text-muted);">Day {dayOfMonth} of {daysInMonth}</span>
				</div>
				<div class="space-y-3">
					{#each data.budgets as item}
						{@const pct = Math.round((item.spent / item.budget) * 100)}
						<div>
							<div class="flex justify-between text-sm mb-1">
								<span class="font-medium">{item.category.replace('Expenses:', '')}</span>
								<span style="color: var(--color-text-muted);">{formatINR(item.spent)} / {formatINR(item.budget)}</span>
							</div>
							<div class="h-2 rounded-full overflow-hidden" style="background: var(--color-bg-subtle);">
								<div class="h-full rounded-full transition-all" style="width: {Math.min(pct, 100)}%; background-color: {budgetColor(pct, monthProgress)};"></div>
							</div>
							<div class="text-right text-xs mt-0.5" style="color: {pct > monthProgress ? 'var(--color-danger)' : 'var(--color-text-muted)'};">
								{pct > monthProgress ? '⚠ Over pace' : '✓ On track'}
							</div>
						</div>
					{/each}
				</div>
			</Card>
		{:else}
			<Card title="Budget vs Actuals (This Month)">
				<p class="text-sm" style="color: var(--color-text-muted);">
					No budgets set yet. <a href="/settings" style="color: var(--color-positive); font-weight: 500;" class="hover:underline">Set budgets in Settings</a> to track spending against your limits.
				</p>
			</Card>
		{/if}

		<div class="grid grid-cols-1 sm:grid-cols-2 gap-6">
			<Card title="Net Worth Timeline">
				{#if data.netWorth.length > 0}
					<AreaChart data={data.netWorth} />
				{:else}
					<p style="color: var(--color-text-muted);" class="text-center py-8">No data yet</p>
				{/if}
			</Card>

			<Card title="Monthly Cash Flow">
				{#if data.cashFlow.length > 0}
					<BarChart data={data.cashFlow} />
				{:else}
					<p style="color: var(--color-text-muted);" class="text-center py-8">No data yet</p>
				{/if}
			</Card>

			<Card title="Spending by Category">
				{#if data.categories.length > 0}
					<DoughnutChart data={data.categories} />
				{:else}
					<p style="color: var(--color-text-muted);" class="text-center py-8">No data yet</p>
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
										<tr class="border-b" style="border-color: var(--color-bg-subtle);">
											<td class="py-2 font-medium">{vendor.payee}</td>
											<td class="py-2 text-right">{formatINR(vendor.total)}</td>
											<td class="py-2 text-right" style="color: var(--color-text-muted);">{vendor.count}</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
					{:else}
						<p style="color: var(--color-text-muted);" class="text-center py-4">No vendors found</p>
					{/if}
				</div>
			</Card>
		</div>

		<AlertBar alerts={anomalies} />
	{/if}
</div>
