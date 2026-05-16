<script lang="ts">
	import Card from '$lib/components/ui/Card.svelte';
	import type { StatsResult } from '$lib/types';

	let stats = $state<StatsResult | null>(null);

	async function loadStats() {
		const res = await fetch('/api/stats');
		stats = await res.json();
	}

	$effect(() => {
		loadStats();
	});
</script>

<div class="space-y-6">
	<h1 class="text-3xl font-black" style="font-feature-settings: 'calt'">Cashew</h1>

	<div class="grid grid-cols-3 gap-6">
		<Card>
			<p class="text-sm text-[#868685]">Total Transactions</p>
			<p class="text-3xl font-bold text-[#0e0f0c] mt-1">{stats?.totalTransactions || 0}</p>
		</Card>
		<Card>
			<p class="text-sm text-[#868685]">Accounts</p>
			<p class="text-3xl font-bold text-[#0e0f0c] mt-1">{stats?.totalAccounts || 0}</p>
		</Card>
		<Card>
			<p class="text-sm text-[#868685]">Needs Review</p>
			<p class="text-3xl font-bold text-[#856404] mt-1">{stats?.uncategorized || 0}</p>
		</Card>
	</div>

	{#if stats?.uncategorized && stats.uncategorized > 0}
		<a href="/review" class="inline-block mt-4">
			<button
				class="bg-[#9fe870] text-[#163300] font-semibold rounded-full px-5 py-2 hover:scale-105 active:scale-95 transition-transform cursor-pointer"
			>
				Review {stats.uncategorized} uncategorized transactions
			</button>
		</a>
	{/if}

	{#if stats?.dateRange.from}
		<p class="text-sm text-[#868685] mt-4">
			Data from {stats.dateRange.from} to {stats.dateRange.to}
		</p>
	{/if}
</div>
