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

	// Tag editing state
	let editingTags = $state<number | null>(null);
	let tagInput = $state('');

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

	function getTags(txn: Transaction): string[] {
		return txn.metadata?.tags || [];
	}

	function startEditTags(txnId: number, currentTags: string[]) {
		editingTags = txnId;
		tagInput = currentTags.join(' ');
	}

	async function saveTags(txnId: number) {
		const tags = tagInput.trim().split(/\s+/).filter(Boolean).map((t) => t.startsWith('#') ? t : '#' + t);
		await fetch('/api/tags', {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ transactionId: txnId, tags })
		});
		editingTags = null;
		tagInput = '';
		await loadTransactions();
	}

	$effect(() => {
		loadTransactions();
	});
</script>

<div class="space-y-6">
	<h1 class="text-2xl sm:text-3xl font-black" style="font-feature-settings: 'calt'">Transactions</h1>

	<div class="flex flex-col sm:flex-row gap-3 sm:items-end">
		<div class="flex-1">
			<input
				type="text"
				placeholder="Search payee..."
				bind:value={search}
				class="w-full rounded-[10px] border border-[rgba(14,15,12,0.12)] px-4 py-2 text-sm"
			/>
		</div>
		<div class="flex gap-3">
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
						<th class="pb-2 hidden sm:table-cell">Account</th>
						<th class="pb-2 text-right">Amount</th>
						<th class="pb-2 hidden sm:table-cell">State</th>
						<th class="pb-2">Tags</th>
					</tr>
				</thead>
				<tbody>
					{#each transactions as txn}
						{@const expensePosting = txn.postings.find((p) => p.amount > 0)}
						{@const tags = getTags(txn)}
						<tr class="border-b border-[rgba(14,15,12,0.06)] hover:bg-[#fafff5]">
							<td class="py-3">{txn.date}</td>
							<td class="py-3 font-medium">
								{txn.payee}
								<span class="sm:hidden block text-xs text-[#868685]">{expensePosting?.account || '-'}</span>
							</td>
							<td class="py-3 text-[#454745] hidden sm:table-cell">{expensePosting?.account.replace('Expenses:', '') || '-'}</td>
							<td class="py-3 text-right font-medium">
								{#if expensePosting}
									{formatAmount(expensePosting.amount)}
								{/if}
							</td>
							<td class="py-3 hidden sm:table-cell">
								<Badge variant={getStateVariant(txn.state)}>
									{txn.state}
								</Badge>
							</td>
							<td class="py-3">
								{#if editingTags === txn.id}
									<div class="flex items-center gap-1">
										<input
											type="text"
											bind:value={tagInput}
											placeholder="#tag1 #tag2"
											class="w-24 rounded-[10px] border border-[rgba(14,15,12,0.12)] px-2 py-1 text-xs"
											onkeydown={(e) => {
												if (e.key === 'Enter') saveTags(txn.id);
												if (e.key === 'Escape') editingTags = null;
											}}
										/>
										<button onclick={() => saveTags(txn.id)} class="text-xs text-[#054d28] font-medium">Save</button>
									</div>
								{:else}
									<button
										onclick={() => startEditTags(txn.id, tags)}
										class="text-xs text-[#868685] hover:text-[#0e0f0c] cursor-pointer"
									>
										{#if tags.length > 0}
											{#each tags as tag}
												<span class="inline-block rounded-full bg-[rgba(159,232,112,0.15)] px-2 py-0.5 mr-1">{tag}</span>
											{/each}
										{:else}
											+tag
										{/if}
									</button>
								{/if}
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
