<script lang="ts">
	import Button from '$lib/components/ui/Button.svelte';
	import Badge from '$lib/components/ui/Badge.svelte';
	import type { Transaction } from '$lib/types';

	let transactions = $state<Transaction[]>([]);
	let total = $state(0);
	let page = $state(1);
	let loading = $state(true);
	let search = $state('');
	let dateFrom = $state('');
	let dateTo = $state('');

	async function loadTransactions() {
		loading = true;
		const params = new URLSearchParams({
			page: String(page),
			limit: '50',
			...(search && { search }),
			...(dateFrom && { dateFrom }),
			...(dateTo && { dateTo })
		});
		const res = await fetch(`/transactions?${params}`);
		const data = await res.json();
		transactions = data.transactions;
		total = data.total;
		loading = false;
	}

	function formatAmount(paisa: number): string {
		return (paisa / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 });
	}

	function getStateVariant(state: string) {
		return state === 'cleared' ? 'success' : state === 'pending' ? 'warning' : 'neutral';
	}

	$effect(() => {
		loadTransactions();
	});
</script>

<div class="space-y-6">
	<h1 class="text-3xl font-black" style="font-feature-settings: 'calt'">Transactions</h1>

	<div class="flex gap-3 items-end">
		<div class="flex-1">
			<input
				type="text"
				placeholder="Search payee..."
				bind:value={search}
				class="w-full rounded-[10px] border border-[rgba(14,15,12,0.12)] px-4 py-2 text-sm"
			/>
		</div>
		<input
			type="date"
			bind:value={dateFrom}
			class="rounded-[10px] border border-[rgba(14,15,12,0.12)] px-3 py-2 text-sm"
		/>
		<input
			type="date"
			bind:value={dateTo}
			class="rounded-[10px] border border-[rgba(14,15,12,0.12)] px-3 py-2 text-sm"
		/>
		<Button variant="primary" onclick={loadTransactions}>Filter</Button>
	</div>

	{#if loading}
		<p class="text-[#868685]">Loading...</p>
	{:else}
		<p class="text-sm text-[#868685]">{total} transactions</p>

		<div class="overflow-x-auto">
			<table class="w-full text-sm">
				<thead>
					<tr class="border-b text-left text-[#868685]">
						<th class="pb-2">Date</th>
						<th class="pb-2">Payee</th>
						<th class="pb-2">Account</th>
						<th class="pb-2 text-right">Amount</th>
						<th class="pb-2">State</th>
					</tr>
				</thead>
				<tbody>
					{#each transactions as txn}
						{@const expensePosting = txn.postings.find((p) => p.amount > 0)}
						<tr class="border-b border-[rgba(14,15,12,0.06)] hover:bg-[#fafff5]">
							<td class="py-3">{txn.date}</td>
							<td class="py-3 font-medium">{txn.payee}</td>
							<td class="py-3 text-[#454745]">{expensePosting?.account || '-'}</td>
							<td class="py-3 text-right font-medium">
								{#if expensePosting}
									{formatAmount(expensePosting.amount)}
								{/if}
							</td>
							<td class="py-3">
								<Badge variant={getStateVariant(txn.state)}>
									{txn.state}
								</Badge>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>

		{#if total > 50}
			<div class="flex justify-center gap-2 mt-6">
				<Button variant="secondary" disabled={page === 1} onclick={() => page--}>Previous</Button>
				<span class="flex items-center text-sm text-[#868685]"
					>Page {page} of {Math.ceil(total / 50)}</span
				>
				<Button variant="secondary" disabled={transactions.length < 50} onclick={() => page++}
					>Next</Button
				>
			</div>
		{/if}
	{/if}
</div>
