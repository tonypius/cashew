<script lang="ts">
	import Button from '$lib/components/ui/Button.svelte';
	import Badge from '$lib/components/ui/Badge.svelte';
	import type { Transaction, Account } from '$lib/types';

	let transactions = $state<Transaction[]>([]);
	let accounts = $state<Account[]>([]);
	let total = $state(0);
	let page = $state(1);
	let loading = $state(true);
	let selectedAccounts: Record<number, string> = $state({});

	async function loadReview() {
		loading = true;
		const [reviewRes, accountsRes] = await Promise.all([
			fetch(`/review?page=${page}&limit=25`),
			fetch('/api/accounts')
		]);
		const reviewData = await reviewRes.json();
		const accountsData = await accountsRes.json();
		transactions = reviewData.transactions;
		total = reviewData.total;
		accounts = accountsData;
		loading = false;
	}

	async function categorize(txnId: number) {
		const account = selectedAccounts[txnId];
		if (!account) return;

		const res = await fetch('/review', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ transactionId: txnId, account, generateRule: true })
		});
		if (res.ok) {
			transactions = transactions.filter((t) => t.id !== txnId);
			total--;
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Enter') {
			const first = transactions[0];
			if (first && selectedAccounts[first.id]) {
				categorize(first.id);
			}
		}
	}

	$effect(() => {
		loadReview();
	});
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="space-y-6">
	<div class="flex items-center justify-between">
		<h1 class="text-3xl font-black" style="font-feature-settings: 'calt'">Review Inbox</h1>
		{#if total > 0}
			<Badge variant="warning">{total} uncategorized</Badge>
		{/if}
	</div>

	{#if loading}
		<p class="text-[#868685]">Loading...</p>
	{:else if transactions.length === 0}
		<div class="text-center py-16">
			<p class="text-xl font-semibold text-[#454745]">All caught up!</p>
			<p class="text-[#868685] mt-2">No transactions need review.</p>
		</div>
	{:else}
		<div class="space-y-3">
			{#each transactions as txn}
				<div
					class="bg-white rounded-[16px] border border-[rgba(14,15,12,0.12)] p-4 flex items-center gap-4"
				>
					<div class="flex-1 min-w-0">
						<div class="flex items-center gap-3">
							<span class="font-semibold text-[#0e0f0c]">{txn.payee}</span>
							<span class="text-sm text-[#868685]">{txn.date}</span>
						</div>
						<div class="text-sm text-[#454745] mt-1">
							{#each txn.postings as posting}
								{#if posting.amount > 0}
									{(posting.amount / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
									{posting.commodity}
									-
									{posting.account}
								{/if}
							{/each}
						</div>
					</div>
					<div class="flex items-center gap-2">
						<select
							class="rounded-[10px] border border-[rgba(14,15,12,0.12)] px-3 py-2 text-sm"
							bind:value={selectedAccounts[txn.id]}
						>
							<option value="">Select category...</option>
							{#each accounts.filter((a) => a.type === 'expense') as account}
								<option value={account.name}>{account.name}</option>
							{/each}
						</select>
						<Button
							variant="primary"
							disabled={!selectedAccounts[txn.id]}
							onclick={() => categorize(txn.id)}
						>
							Categorize
						</Button>
					</div>
				</div>
			{/each}
		</div>

		{#if total > 25}
			<div class="flex justify-center gap-2 mt-6">
				<Button variant="secondary" disabled={page === 1} onclick={() => page--}>Previous</Button>
				<span class="flex items-center text-sm text-[#868685]">Page {page}</span>
				<Button variant="secondary" disabled={transactions.length < 25} onclick={() => page++}
					>Next</Button
				>
			</div>
		{/if}
	{/if}
</div>
