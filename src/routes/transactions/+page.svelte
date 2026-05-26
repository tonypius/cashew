<script lang="ts">
	import Button from '$lib/components/ui/Button.svelte';
	import Badge from '$lib/components/ui/Badge.svelte';
	import type { Transaction, Posting } from '$lib/types';

	let transactions = $state<Transaction[]>([]);
	let total = $state(0);
	let page = $state(1);
	let loading = $state(true);
	let search = $state('');
	let dateFrom = $state('');
	let dateTo = $state('');
	let accountFilter = $state('');
	let accounts = $state<string[]>([]);

	// Inline editing state
	let editingId = $state<number | null>(null);
	let editDate = $state('');
	let editPayee = $state('');
	let editState = $state('');
	let editPostings = $state<{ account: string; amount: number; commodity: string }[]>([]);
	let editTags = $state('');

	// Tag editing state (standalone, when not in full edit mode)
	let editingTags = $state<number | null>(null);
	let tagInput = $state('');

	async function loadAccounts() {
		try {
			const res = await fetch('/api/accounts');
			const data = await res.json();
			accounts = (data.accounts || data).map((a: any) => typeof a === 'string' ? a : a.name || a.account).sort();
		} catch {
			accounts = [];
		}
	}

	async function loadTransactions() {
		loading = true;
		const params = new URLSearchParams({
			page: String(page),
			limit: '50',
			...(search && { search }),
			...(dateFrom && { dateFrom }),
			...(dateTo && { dateTo }),
			...(accountFilter && { account: accountFilter })
		});
		const res = await fetch(`/transactions?${params}`);
		const data = await res.json();
		transactions = data.transactions;
		total = data.total;
		loading = false;
	}

	function formatAmount(paisa: number): string {
		return (Math.abs(paisa) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 });
	}

	function getStateVariant(state: string) {
		return state === 'cleared' ? 'success' : state === 'pending' ? 'warning' : 'neutral';
	}

	function getTags(txn: Transaction): string[] {
		return txn.metadata?.tags || [];
	}

	function startEdit(txn: Transaction) {
		editingId = txn.id;
		editingTags = null;
		editDate = txn.date;
		editPayee = txn.payee;
		editState = txn.state;
		editPostings = txn.postings.map(p => ({
			account: p.account,
			amount: p.amount,
			commodity: p.commodity || 'INR'
		}));
		editTags = getTags(txn).join(' ');
	}

	function cancelEdit() {
		editingId = null;
	}

	async function saveEdit() {
		if (!editingId) return;

		const tags = editTags.trim().split(/\s+/).filter(Boolean).map(t => t.startsWith('#') ? t : '#' + t);
		const postings = editPostings.map(p => ({
			account: p.account,
			amount: p.amount,
			commodity: p.commodity || 'INR'
		}));

		await fetch(`/api/transactions/${editingId}`, {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				date: editDate,
				payee: editPayee,
				state: editState,
				postings,
				metadata: { tags }
			})
		});

		editingId = null;
		await loadTransactions();
	}

	function updatePostingAmount(index: number, rupees: string) {
		const val = Math.round(parseFloat(rupees) * 100);
		if (isNaN(val)) return;
		const newPostings = [...editPostings];
		newPostings[index] = { ...newPostings[index], amount: val };
		// Auto-adjust contra posting
		if (newPostings.length === 2) {
			const otherIdx = index === 0 ? 1 : 0;
			newPostings[otherIdx] = { ...newPostings[otherIdx], amount: -val };
		}
		editPostings = newPostings;
	}

	function updatePostingAccount(index: number, account: string) {
		const newPostings = [...editPostings];
		newPostings[index] = { ...newPostings[index], account };
		editPostings = newPostings;
	}

	function startEditTags(txnId: number, currentTags: string[]) {
		if (editingId === txnId) return;
		editingTags = txnId;
		tagInput = currentTags.join(' ');
	}

	async function saveTags(txnId: number) {
		const tags = tagInput.trim().split(/\s+/).filter(Boolean).map(t => t.startsWith('#') ? t : '#' + t);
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
		loadAccounts();
	});

	$effect(() => {
		loadTransactions();
	});
</script>

<div class="space-y-6">
	<h1 class="text-2xl sm:text-3xl font-black" style="font-feature-settings: 'calt'">Transactions</h1>

	<div class="flex flex-col gap-3">
		<div class="flex flex-col sm:flex-row gap-3">
			<div class="flex-1">
				<input
					type="text"
					placeholder="Search payee or account..."
					bind:value={search}
					class="w-full rounded-[10px] border border-[rgba(14,15,12,0.12)] px-4 py-2 text-sm"
				/>
			</div>
			<div class="flex gap-3 items-center">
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
				<select
					bind:value={accountFilter}
					class="rounded-[10px] border border-[rgba(14,15,12,0.12)] px-3 py-2 text-sm bg-white"
				>
					<option value="">All accounts</option>
					{#each accounts as acc}
						<option value={acc}>{acc}</option>
					{/each}
				</select>
				<Button variant="primary" onclick={loadTransactions}>Filter</Button>
			</div>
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
						<th class="pb-2"></th>
					</tr>
				</thead>
				<tbody>
					{#each transactions as txn (txn.id)}
						{@const expensePosting = txn.postings.find((p) => p.amount > 0)}
						{@const tags = getTags(txn)}
						{@const isEditing = editingId === txn.id}

						{#if isEditing}
							<tr class="border-b border-[rgba(14,15,12,0.12)] bg-[#fafff5]">
								<td class="py-2">
									<input type="date" bind:value={editDate} class="rounded-[6px] border border-[rgba(14,15,12,0.12)] px-2 py-1 text-xs w-28" />
								</td>
								<td class="py-2">
									<input type="text" bind:value={editPayee} class="rounded-[6px] border border-[rgba(14,15,12,0.12)] px-2 py-1 text-xs w-40" />
								</td>
								<td class="py-2 hidden sm:table-cell" colspan="2">
									<div class="space-y-1">
										{#each editPostings as posting, i}
											<div class="flex items-center gap-1">
												<input
													type="text"
													value={posting.account}
													onchange={(e) => updatePostingAccount(i, (e.target as HTMLInputElement).value)}
													class="rounded-[6px] border border-[rgba(14,15,12,0.12)] px-2 py-1 text-xs flex-1"
												/>
												<input
													type="number"
													step="0.01"
													value={(posting.amount / 100).toFixed(2)}
													onchange={(e) => updatePostingAmount(i, (e.target as HTMLInputElement).value)}
													class="rounded-[6px] border border-[rgba(14,15,12,0.12)] px-2 py-1 text-xs w-24 text-right"
												/>
											</div>
										{/each}
									</div>
								</td>
								<td class="py-2 hidden sm:table-cell">
									<select bind:value={editState} class="rounded-[6px] border border-[rgba(14,15,12,0.12)] px-2 py-1 text-xs">
										<option value="uncleared">uncleared</option>
										<option value="pending">pending</option>
										<option value="cleared">cleared</option>
									</select>
								</td>
								<td class="py-2">
									<input
										type="text"
										bind:value={editTags}
										placeholder="#tag1 #tag2"
										class="rounded-[6px] border border-[rgba(14,15,12,0.12)] px-2 py-1 text-xs w-28"
									/>
								</td>
								<td class="py-2">
									<div class="flex gap-1">
										<button onclick={saveEdit} class="text-xs font-medium text-[#054d28] px-2 py-1 rounded bg-[rgba(159,232,112,0.2)] hover:bg-[rgba(159,232,112,0.4)]">Save</button>
										<button onclick={cancelEdit} class="text-xs text-[#868685] px-2 py-1 hover:text-[#0e0f0c]">Cancel</button>
									</div>
								</td>
							</tr>
						{:else}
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
								<td class="py-3">
									<button
										onclick={() => startEdit(txn)}
										class="text-xs text-[#868685] hover:text-[#0e0f0c] cursor-pointer px-2 py-1 rounded hover:bg-[rgba(14,15,12,0.04)]"
										title="Edit transaction"
									>
										&#9998;
									</button>
								</td>
							</tr>
						{/if}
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
