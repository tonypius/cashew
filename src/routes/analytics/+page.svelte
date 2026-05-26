<script lang="ts">
	import Card from '$lib/components/ui/Card.svelte';
	import BillsStrip from '$lib/components/ui/BillsStrip.svelte';
	import TimeRangeSelect from '$lib/components/ui/TimeRangeSelect.svelte';
	import GaugeChart from '$lib/components/charts/GaugeChart.svelte';
	import CalendarHeatmap from '$lib/components/charts/CalendarHeatmap.svelte';
	import BudgetVelocity from '$lib/components/ui/BudgetVelocity.svelte';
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

	const tabs = [
		{ id: 'summary', label: 'Summary' },
		{ id: 'cashflow', label: 'Cash Flow' },
		{ id: 'trends', label: 'Trends' },
		{ id: 'categories', label: 'Categories' },
		{ id: 'recurring', label: 'Recurring' },
		{ id: 'projections', label: 'Projections' },
		{ id: 'vendors', label: 'Vendors' }
	] as const;

	type TabId = (typeof tabs)[number]['id'];

	let activeTab = $state<TabId>('summary');
	let range = $state('1Y');
	let data = $state<any>(null);
	let vendorData = $state<any>(null);
	let recurringList = $state<any[]>([]);
	let loading = $state(true);
	let vendorSearch = $state('');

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
		if (activeTab === 'recurring') {
			data = null;
			try {
				const recurRes = await fetch('/api/recurring');
				const recurData = await recurRes.json();
				recurringList = Array.isArray(recurData) ? recurData : (recurData.recurring || []);
			} catch {
				recurringList = [];
			}
		} else if (activeTab === 'vendors') {
			data = null;
			try {
				const res = await fetch(`/api/analytics/vendors?range=${range}`);
				vendorData = await res.json();
			} catch {
				vendorData = null;
			}
		} else {
			try {
				const endpoint = activeTab === 'summary' ? 'summary' : activeTab;
				const res = await fetch(`/api/analytics/${endpoint}?range=${range}`);
				data = await res.json();
			} catch {
				data = null;
			}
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

	let netWorthData = $derived(
		data?.netWorthTimeline?.map((n: any) => ({ date: n.date, value: n.value })) ?? []
	);

	let savingsTrend = $derived(
		data?.savingsRateHistory?.map((r: any) => r.rate) ?? []
	);

	let expenseTrend = $derived(
		data?.savingsRateHistory?.map((r: any) => {
			const month = r.month;
			return r.rate;
		})?.slice(-6) ?? []
	);

	let budgetPacing = $derived(data?.budgetPacing ?? []);

	let filteredVendors = $derived(
		vendorData?.vendors?.filter((v: any) =>
			!vendorSearch || v.payee.toLowerCase().includes(vendorSearch.toLowerCase())
		) ?? []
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

	{#if activeTab === 'recurring' && loading}
		<p style="color: var(--color-text-muted);">Loading...</p>
	{:else if activeTab === 'recurring'}
		{@const fixed = recurringList.filter((r: any) => r.cadence === 'monthly')}
		{@const fixedTotal = fixed.reduce((s: number, r: any) => s + r.avgAmount, 0)}
		{@const totalIncome = data?.quickStats?.monthIncome || 1}
		<div class="grid grid-cols-1 sm:grid-cols-2 gap-6">
			<Card>
			<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
				<h3 class="font-semibold" style="color: var(--color-text);">Fixed Commitments</h3>
				<InfoTooltip text="Auto-detected by merchant pattern + regularity." />
			</div>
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
			<Card>
			<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
				<h3 class="font-semibold" style="color: var(--color-text);">Variable Spending</h3>
				<InfoTooltip text="Average non-recurring expenses." />
			</div>
				<p class="text-sm mb-2" style="color: var(--color-text-muted);">Average non-recurring expenses</p>
				{#if data?.treemap?.length > 0}
					{@const variableTotal = data.treemap.reduce((s: number, c: any) => s + c.amount, 0) - fixedTotal}
					<p class="text-2xl font-bold" style="color: var(--color-warning);">₹{(Math.max(0, variableTotal) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</p>
					<p class="text-xs mb-3" style="color: var(--color-text-muted);">{Math.round(Math.max(0, variableTotal) / totalIncome * 100)}% of income</p>
					<div class="space-y-2">
						{#each data.treemap.slice(0, 4) as cat}
							<div class="flex justify-between text-sm py-1" style="border-bottom: 1px solid var(--color-border);">
								<span>{cat.category}</span>
								<span>₹{(cat.amount / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
							</div>
						{/each}
					</div>
				{:else}
					<p class="text-center py-4" style="color: var(--color-text-muted);">No variable data available</p>
				{/if}
			</Card>
		</div>
		<Card title="Upcoming Bills">
			<BillsStrip bills={fixed.slice(0, 8).map((r: any) => ({
				payee: r.examplePayee,
				amount: r.avgAmount,
				nextDate: new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10),
				cadence: r.cadence
			}))} />
		</Card>
		<Card title="All Recurring">
			{#if recurringList.length > 0}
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
			{:else}
				<p class="text-center py-4" style="color: var(--color-text-muted);">No recurring transactions detected</p>
			{/if}
		</Card>
	{:else if activeTab === 'vendors' && loading}
		<p style="color: var(--color-text-muted);">Loading...</p>
	{:else if activeTab === 'vendors'}
		<div class="card-header-row" style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
			<h3 class="font-semibold" style="color: var(--color-text);">Merchant Rankings</h3>
			<InfoTooltip text="Merchant rankings by total spend and frequency. Refunds excluded." />
		</div>
		<div style="margin-bottom:12px;">
			<input
				type="text"
				placeholder="Search merchants..."
				bind:value={vendorSearch}
				style="width:100%;padding:8px 12px;border-radius:8px;border:1px solid var(--color-border);background:var(--color-bg-subtle);color:var(--color-text);font-size:14px;"
			/>
		</div>
		{#if filteredVendors.length > 0}
			<div class="overflow-x-auto">
				<table class="w-full text-sm">
					<thead>
						<tr class="border-b text-left" style="color: var(--color-text-muted);">
							<th class="pb-2">#</th>
							<th class="pb-2">Merchant</th>
							<th class="pb-2 text-right">Total Spent</th>
							<th class="pb-2 text-right">Transactions</th>
							<th class="pb-2 text-right">Avg per Visit</th>
						</tr>
					</thead>
					<tbody>
						{#each filteredVendors as vendor, i}
							<tr style="border-bottom: 1px solid var(--color-border);">
								<td class="py-2" style="color: var(--color-text-muted);">{i + 1}</td>
								<td class="py-2 font-medium">{vendor.payee}</td>
								<td class="py-2 text-right" style="color: var(--color-danger);">{formatCompact(vendor.total)}</td>
								<td class="py-2 text-right" style="color: var(--color-text-muted);">{vendor.count}</td>
								<td class="py-2 text-right">{formatCompact(Math.round(vendor.total / vendor.count))}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{:else}
			<p class="text-center py-8" style="color: var(--color-text-muted);">No vendor data available</p>
		{/if}
	{:else if loading || !data}
		<p style="color: var(--color-text-muted);">Loading...</p>
	{:else if activeTab === 'summary'}
		<!-- Summary Tab: KPI Cards -->
		<div class="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
			<Card>
				<div style="display:flex;align-items:center;justify-content:space-between;">
					<p class="text-xs uppercase tracking-wide" style="color: var(--color-text-muted);">Net Worth</p>
					<InfoTooltip text="Total assets minus total liabilities. Updated as of latest transaction." />
				</div>
				<p class="text-xl font-bold mt-1" style="color: var(--color-positive);">{formatCompact(data?.quickStats?.netWorth ?? 0)}</p>
				<div style="margin-top:4px;"><SparkLine data={netWorthData.map((d: any) => d.value)} color="#9fe870" /></div>
			</Card>
			<Card>
				<div style="display:flex;align-items:center;justify-content:space-between;">
					<p class="text-xs uppercase tracking-wide" style="color: var(--color-text-muted);">Monthly Income</p>
					<InfoTooltip text="Current month income. Excludes #refund and #reimbursement." />
				</div>
				<p class="text-xl font-bold mt-1" style="color: var(--color-positive);">{formatCompact(data?.quickStats?.monthIncome ?? 0)}</p>
			</Card>
			<Card>
				<div style="display:flex;align-items:center;justify-content:space-between;">
					<p class="text-xs uppercase tracking-wide" style="color: var(--color-text-muted);">Monthly Burn</p>
					<InfoTooltip text="Average monthly spending. Excludes #refund and #reimbursement." />
				</div>
				<p class="text-xl font-bold mt-1" style="color: var(--color-danger);">{formatCompact(data?.quickStats?.monthExpenses ?? 0)}</p>
			</Card>
			<Card>
				<div style="display:flex;align-items:center;justify-content:space-between;">
					<p class="text-xs uppercase tracking-wide" style="color: var(--color-text-muted);">Savings Rate</p>
					<InfoTooltip text="(Income − Expenses) / Income × 100. Excludes #refund and #reimbursement." />
				</div>
				<p class="text-xl font-bold mt-1" style="color: var(--color-positive);">{lastSavingsRate}%</p>
				<p class="text-xs" style="color: var(--color-text-muted);">{savingsLabel}</p>
			</Card>
		</div>

		<!-- Budget Pacing -->
		{#if budgetPacing.length > 0}
			<Card>
				<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
					<h3 class="font-semibold" style="color: var(--color-text);">Budget Pacing</h3>
					<InfoTooltip text="Spending vs budget per category, adjusted for day of month. Refunds excluded." />
				</div>
				<div class="space-y-3">
					{#each budgetPacing.slice(0, 6) as bp}
						{@const pct = Math.min(150, Math.round((bp.spent / bp.budget) * 100))}
						{@const over = pct > 100}
						{@const catLabel = bp.category.split(':').pop() || bp.category}
						<div>
							<div class="flex justify-between text-sm mb-1">
								<span>{catLabel}</span>
								<span style="color: {over ? 'var(--color-danger)' : 'var(--color-text-muted)'};">{formatCompact(bp.spent)} / {formatCompact(bp.budget)}</span>
							</div>
							<div style="height:6px;background:var(--color-bg-subtle);border-radius:3px;overflow:hidden;">
								<div style="height:100%;width:{Math.min(100, pct)}%;background:{over ? 'var(--color-danger)' : 'var(--color-accent)'};border-radius:3px;transition:width 0.3s;"></div>
							</div>
						</div>
					{/each}
				</div>
			</Card>
		{/if}

		<!-- Health Score + Net Worth Timeline -->
		<div class="grid grid-cols-1 sm:grid-cols-2 gap-6">
			<Card>
				<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
					<h3 class="font-semibold" style="color: var(--color-text);">Financial Health</h3>
					<InfoTooltip text="Composite: savings (30) + emergency fund (25) + adherence (20) + debt trend (20). Excludes refunds/reimbursements." />
				</div>
				<GaugeChart value={healthScore} max={100} label="" />
				<div class="text-center mt-2">
					<span class="text-lg font-bold" style="color: var(--color-text);">{healthGrade}</span>
					<span class="text-sm ml-2" style="color: var(--color-text-secondary);">{healthLabel}</span>
				</div>
				{#if data?.healthScore?.breakdown}
					<div class="mt-3 space-y-1 text-xs" style="color: var(--color-text-muted);">
						<div class="flex justify-between"><span>Savings Rate</span><span>{Math.round(data.healthScore.breakdown.savingsRate)}/30</span></div>
						<div class="flex justify-between"><span>Emergency Fund</span><span>{Math.round(data.healthScore.breakdown.emergencyFund)}/25</span></div>
						<div class="flex justify-between"><span>Budget Adherence</span><span>{Math.round(data.healthScore.breakdown.budgetAdherence)}/20</span></div>
						<div class="flex justify-between"><span>Debt Trend</span><span>{Math.round(data.healthScore.breakdown.debtTrend)}/20</span></div>
					</div>
				{/if}
			</Card>
			<Card>
				<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
					<h3 class="font-semibold" style="color: var(--color-text);">Net Worth Timeline</h3>
					<InfoTooltip text="Running total of assets − liabilities over time." />
				</div>
				{#if netWorthData.length > 0}
					<NetWorthArea data={netWorthData} />
				{:else}
					<p class="text-center py-8" style="color: var(--color-text-muted);">No data yet</p>
				{/if}
			</Card>
		</div>
	{:else if activeTab === 'cashflow'}
		<Card>
			<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
				<h3 class="font-semibold" style="color: var(--color-text);">Cash Flow River</h3>
				<InfoTooltip text="Income sources → expense categories. Excludes #refund and #reimbursement." />
			</div>
			{#if data?.sankey?.length > 0}
				<SankeyFlow data={data.sankey} />
			{:else}
				<p class="text-center py-8" style="color: var(--color-text-muted);">No data yet</p>
			{/if}
		</Card>
		<Card>
			<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
				<h3 class="font-semibold" style="color: var(--color-text);">Monthly Waterfall</h3>
				<InfoTooltip text="Step-by-step income depletion per month." />
			</div>
			{#if data?.waterfall?.length > 0}
				<WaterfallBar data={data.waterfall} />
			{:else}
				<p class="text-center py-8" style="color: var(--color-text-muted);">No data yet</p>
			{/if}
		</Card>
	{:else if activeTab === 'trends'}
		<Card>
			<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
				<h3 class="font-semibold" style="color: var(--color-text);">Year-over-Year Seasonality</h3>
				<InfoTooltip text="Same-month comparison across years. Spot recurring spikes." />
			</div>
			{#if data?.yoy?.length > 0}
				<YoYLines data={data.yoy} />
			{:else}
				<p class="text-center py-8" style="color: var(--color-text-muted);">Need multiple years of data</p>
			{/if}
		</Card>
		<Card>
			<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
				<h3 class="font-semibold" style="color: var(--color-text);">Category Inflation Tracker</h3>
				<InfoTooltip text="6-month moving average of category spending." />
			</div>
			{#if data?.inflation?.length > 0}
				<InflationLine data={data.inflation} />
			{:else}
				<p class="text-center py-8" style="color: var(--color-text-muted);">No data yet</p>
			{/if}
		</Card>
		<Card>
			<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
				<h3 class="font-semibold" style="color: var(--color-text);">Spending Density Heatmap</h3>
				<InfoTooltip text="Daily spending intensity. Darker = more spent. Excludes refunds." />
			</div>
			{#if data?.heatmap?.length > 0}
				<CalendarHeatmap data={data.heatmap} />
			{:else}
				<p class="text-center py-8" style="color: var(--color-text-muted);">No data yet</p>
			{/if}
		</Card>
	{:else if activeTab === 'categories'}
		<div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
			<Card>
				<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
					<h3 class="font-semibold" style="color: var(--color-text);">Spending Treemap</h3>
					<InfoTooltip text="Proportional spending by category. Larger = more spent. Refunds excluded." />
				</div>
				{#if data?.treemap?.length > 0}
					<SpendTreemap data={data.treemap} />
				{:else}
					<p class="text-center py-8" style="color: var(--color-text-muted);">No data yet</p>
				{/if}
			</Card>
			<Card>
				<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
					<h3 class="font-semibold" style="color: var(--color-text);">Category Breakdown</h3>
					<InfoTooltip text="Proportional spending by category. Refunds excluded." />
				</div>
				{#if data?.treemap?.length > 0}
					<CategoryPie data={data.treemap.map((t: any) => ({ account: t.category, amount: t.amount }))} />
				{:else}
					<p class="text-center py-8" style="color: var(--color-text-muted);">No data yet</p>
				{/if}
			</Card>
		</div>
		<Card>
			<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
				<h3 class="font-semibold" style="color: var(--color-text);">Category Composition Over Time</h3>
				<InfoTooltip text="Category composition over time." />
			</div>
			{#if data?.stackedBar?.length > 0}
				<CategoryStackedBar data={data.stackedBar} />
			{:else}
				<p class="text-center py-8" style="color: var(--color-text-muted);">No data yet</p>
			{/if}
		</Card>
	{:else if activeTab === 'projections'}
		{#if loading || !data}
			<p style="color: var(--color-text-muted);">Loading...</p>
		{:else}
			<Card>
				<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
					<h3 class="font-semibold" style="color: var(--color-text);">Month-End Projection</h3>
					<InfoTooltip text="At-this-rate month-end projection per category." />
				</div>
				<p class="text-xs mb-3" style="color: var(--color-text-muted);">Based on current spending pace</p>
				{#if data?.budgetVelocity?.length > 0}
					<BudgetVelocity data={data.budgetVelocity} totalBudget={data.budgetVelocity.reduce((s: number, d: any) => s + d.budget, 0)} />
				{:else}
					<p class="text-center py-8" style="color: var(--color-text-muted);">No data yet</p>
				{/if}
			</Card>
			<Card>
				<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
					<h3 class="font-semibold" style="color: var(--color-text);">Net Worth Forecast (6 months)</h3>
					<InfoTooltip text="6-month projection from monthly net worth trend. Band = uncertainty." />
				</div>
				{#if data?.netWorthForecast?.length > 0}
					<ForecastArea data={data.netWorthForecast} />
				{:else}
					<p class="text-center py-8" style="color: var(--color-text-muted);">No data yet</p>
				{/if}
			</Card>
		{/if}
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
