<script lang="ts">
	import Button from '$lib/components/ui/Button.svelte';
	import Badge from '$lib/components/ui/Badge.svelte';
	import type { Transaction, Posting } from '$lib/types';
	import { getAccountType } from '$lib/constants';

	let transactions = $state<Transaction[]>([]);
	let total = $state(0);
	let page = $state(1);
	let loading = $state(true);
	let search = $state('');
	let dateFrom = $state('');
	let dateTo = $state('');
	let accountFilter = $state('');
	let accounts = $state<{ name: string; type: string }[]>([]);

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

	// Bulk edit state
	let selectedIds = $state<Set<number>>(new Set());
	let selectAllMode = $state<boolean>(false); // true = select all matching filters
	let bulkApplying = $state(false);
	let bulkResult = $state<{ updated: number } | null>(null);

	// Bulk edit fields — split into category and bank account
	let bulkCategoryEnabled = $state(false);
	let bulkCategoryFrom = $state('');
	let bulkCategoryTo = $state('');
	let bulkBankEnabled = $state(false);
	let bulkBankFrom = $state('');
	let bulkBankTo = $state('');
	let bulkDateEnabled = $state(false);
	let bulkDate = $state('');
	let bulkStateEnabled = $state(false);
	let bulkState = $state('cleared');
	let bulkTagsAddEnabled = $state(false);
	let bulkTagsAdd = $state('');
	let bulkTagsRemoveEnabled = $state(false);
	let bulkTagsRemove = $state('');

	let allOnPageSelected = $derived(
		transactions.length > 0 && transactions.every(t => selectedIds.has(t.id))
	);

	let selectionCount = $derived(
		selectAllMode ? total : selectedIds.size
	);

	// All accounts for To dropdowns (no type filtering — user can assign any account)

	// Derived: all accounts from selected transactions' postings (for From dropdowns)
	let selectedAccounts = $derived(
		[...new Set(
			transactions
				.filter(t => selectedIds.has(t.id))
				.flatMap(t => t.postings.map(p => p.account))
		)].sort()
	);

	function toggleSelect(id: number) {
		if (selectAllMode) {
			// Switch from "all" to explicit selection — populate from current page minus this one
			selectAllMode = false;
			const newSet = new Set(transactions.map(t => t.id));
			newSet.delete(id);
			selectedIds = newSet;
			return;
		}
		const newSet = new Set(selectedIds);
		if (newSet.has(id)) {
			newSet.delete(id);
		} else {
			newSet.add(id);
		}
		selectedIds = newSet;
	}

	function toggleSelectAll() {
		if (selectAllMode) {
			clearSelection();
		} else if (allOnPageSelected) {
			// All on page selected — offer "select all matching"
			if (total > transactions.length) {
				selectAllMode = true;
			} else {
				clearSelection();
			}
		} else {
			// Select all on page
			selectedIds = new Set(transactions.map(t => t.id));
			selectAllMode = false;
		}
	}

	function selectAllMatching() {
		selectAllMode = true;
	}

	function clearSelection() {
		selectedIds = new Set();
		selectAllMode = false;
		bulkResult = null;
	}

	function parseTagInput(input: string): string[] {
		return input.trim().split(/\s+/).filter(Boolean).map(t => t.startsWith('#') ? t : '#' + t);
	}

	async function applyBulkEdit() {
		bulkApplying = true;
		bulkResult = null;

		const body: any = {};

		// Target
		if (selectAllMode) {
			body.filters = {};
			if (search) body.filters.search = search;
			if (dateFrom) body.filters.dateFrom = dateFrom;
			if (dateTo) body.filters.dateTo = dateTo;
			if (accountFilter) body.filters.account = accountFilter;
		} else {
			body.transactionIds = [...selectedIds];
		}

		// Mutations — typed replace
		if (bulkCategoryEnabled && bulkCategoryFrom && bulkCategoryTo) {
			body.categoryReplace = { from: bulkCategoryFrom, to: bulkCategoryTo };
		}
		if (bulkBankEnabled && bulkBankFrom && bulkBankTo) {
			body.bankReplace = { from: bulkBankFrom, to: bulkBankTo };
		}
		if (bulkDateEnabled && bulkDate) {
			body.dateSet = bulkDate;
		}
		if (bulkStateEnabled && bulkState) {
			body.stateSet = bulkState;
		}
		if (bulkTagsAddEnabled && bulkTagsAdd.trim()) {
			body.tagsAdd = parseTagInput(bulkTagsAdd);
		}
		if (bulkTagsRemoveEnabled && bulkTagsRemove.trim()) {
			body.tagsRemove = parseTagInput(bulkTagsRemove);
		}

		try {
			const res = await fetch('/api/transactions/bulk', {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body)
			});
			const data = await res.json();
			if (res.ok) {
				bulkResult = { updated: data.updated || 0 };
				if (!selectAllMode) clearSelection();
				else { selectedIds = new Set(); selectAllMode = false; }
				await loadTransactions();
			}
		} finally {
			bulkApplying = false;
		}
	}

	async function loadAccounts() {
		try {
			const res = await fetch('/api/accounts');
			const data = await res.json();
			accounts = (data.accounts || data)
				.map((a: any) => typeof a === 'string'
					? { name: a, type: getAccountType(a) }
					: { name: a.name || a.account, type: a.type || getAccountType(a.name || a.account) }
				)
				.sort((a: any, b: any) => a.name.localeCompare(b.name));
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

	function shortName(account: string): string {
		return account.replace(/^Expenses:/, '').replace(/^Income:/, '').replace(/^Assets:/, '').replace(/^Liabilities:/, '');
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
						<option value={acc.name}>{acc.name}</option>
					{/each}
				</select>
				<Button variant="primary" onclick={loadTransactions}>Filter</Button>
					<a
						href={`/api/transactions/export?${new URLSearchParams({
							...(search && { search }),
							...(dateFrom && { dateFrom }),
							...(dateTo && { dateTo }),
							...(accountFilter && { account: accountFilter })
						}).toString()}`}
						download="transactions.csv"
						class="inline-flex items-center gap-1 rounded-[10px] border border-[rgba(14,15,12,0.12)] px-3 py-2 text-sm font-medium text-[#0e0f0c] hover:bg-[#fafff5] transition-colors"
					>
						<svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
							<path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
						</svg>
						Export CSV
					</a>
			</div>
		</div>
	</div>

	{#if loading}
		<p class="text-[#868685]">Loading...</p>
	{:else}
		<div class="flex items-center justify-between">
			<p class="text-sm text-[#868685]">{total} transactions</p>
			{#if selectionCount > 0}
				<p class="text-sm font-medium text-[#054d28]">{selectionCount} selected</p>
			{/if}
		</div>

		{#if selectionCount > 0}
			<div class="bg-[#fafff5] rounded-[16px] border-2 border-[#9fe870] p-4 space-y-3">
				<div class="flex items-center justify-between">
					<p class="font-semibold text-[#0e0f0c]">
						Bulk edit {selectionCount} transaction{selectionCount !== 1 ? 's' : ''}
					</p>
					<div class="flex items-center gap-3">
						{#if bulkResult}
							<span class="text-sm text-[#054d28] font-medium">✓ Updated {bulkResult.updated} transaction{bulkResult.updated !== 1 ? 's' : ''}</span>
						{/if}
						<button onclick={clearSelection} class="text-sm text-[#868685] hover:text-[#0e0f0c]">Deselect all</button>
					</div>
				</div>

				<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
					<!-- Category replace -->
					<label class="flex items-start gap-2">
						<input type="checkbox" bind:checked={bulkCategoryEnabled} class="mt-1.5 rounded-[4px]" />
						<div class="flex-1 space-y-1">
							<span class="text-xs font-medium text-[#454745]">Replace category</span>
							<div class="flex items-center gap-1">
								<select
									bind:value={bulkCategoryFrom}
									disabled={!bulkCategoryEnabled}
									class="flex-1 rounded-[6px] border border-[rgba(14,15,12,0.12)] px-2 py-1 text-xs {bulkCategoryEnabled ? '' : 'opacity-50'}"
								>
									<option value="">From...</option>
									{#each selectedAccounts as acc}
										<option value={acc}>{acc}</option>
									{/each}
								</select>
								<span class="text-xs text-[#868685]">→</span>
								<select
									bind:value={bulkCategoryTo}
									disabled={!bulkCategoryEnabled}
									class="flex-1 rounded-[6px] border border-[rgba(14,15,12,0.12)] px-2 py-1 text-xs {bulkCategoryEnabled ? '' : 'opacity-50'}"
								>
									<option value="">To...</option>
									{#each accounts as acc}
										<option value={acc.name}>{acc.name}</option>
									{/each}
								</select>
							</div>
						</div>
					</label>

					<!-- Bank account replace -->
					<label class="flex items-start gap-2">
						<input type="checkbox" bind:checked={bulkBankEnabled} class="mt-1.5 rounded-[4px]" />
						<div class="flex-1 space-y-1">
							<span class="text-xs font-medium text-[#454745]">Replace bank account</span>
							<div class="flex items-center gap-1">
								<select
									bind:value={bulkBankFrom}
									disabled={!bulkBankEnabled}
									class="flex-1 rounded-[6px] border border-[rgba(14,15,12,0.12)] px-2 py-1 text-xs {bulkBankEnabled ? '' : 'opacity-50'}"
								>
									<option value="">From...</option>
									{#each selectedAccounts as acc}
										<option value={acc}>{acc}</option>
									{/each}
								</select>
								<span class="text-xs text-[#868685]">→</span>
								<select
									bind:value={bulkBankTo}
									disabled={!bulkBankEnabled}
									class="flex-1 rounded-[6px] border border-[rgba(14,15,12,0.12)] px-2 py-1 text-xs {bulkBankEnabled ? '' : 'opacity-50'}"
								>
									<option value="">To...</option>
									{#each accounts as acc}
										<option value={acc.name}>{acc.name}</option>
									{/each}
								</select>
							</div>
						</div>
					</label>

					<!-- Date set -->
					<label class="flex items-start gap-2">
						<input type="checkbox" bind:checked={bulkDateEnabled} class="mt-1.5 rounded-[4px]" />
						<div class="flex-1 space-y-1">
							<span class="text-xs font-medium text-[#454745]">Set date</span>
							<input
								type="date"
								bind:value={bulkDate}
								disabled={!bulkDateEnabled}
								class="w-full rounded-[6px] border border-[rgba(14,15,12,0.12)] px-2 py-1 text-xs {bulkDateEnabled ? '' : 'opacity-50'}"
							/>
						</div>
					</label>

					<!-- State set -->
					<label class="flex items-start gap-2">
						<input type="checkbox" bind:checked={bulkStateEnabled} class="mt-1.5 rounded-[4px]" />
						<div class="flex-1 space-y-1">
							<span class="text-xs font-medium text-[#454745]">Set state</span>
							<select
								bind:value={bulkState}
								disabled={!bulkStateEnabled}
								class="w-full rounded-[6px] border border-[rgba(14,15,12,0.12)] px-2 py-1 text-xs {bulkStateEnabled ? '' : 'opacity-50'}"
							>
								<option value="cleared">cleared</option>
								<option value="pending">pending</option>
								<option value="uncleared">uncleared</option>
							</select>
						</div>
					</label>

					<!-- Tags -->
					<label class="flex items-start gap-2">
						<input type="checkbox" class="mt-1.5 rounded-[4px]" checked={bulkTagsAddEnabled || bulkTagsRemoveEnabled} onchange={(e) => { const v = (e.target as HTMLInputElement).checked; bulkTagsAddEnabled = v; bulkTagsRemoveEnabled = v; }} />
						<div class="flex-1 space-y-1">
							<span class="text-xs font-medium text-[#454745]">Tags</span>
							<div class="flex gap-1">
								<input
									type="text"
									placeholder="Add: #tag1 #tag2"
									bind:value={bulkTagsAdd}
									disabled={!bulkTagsAddEnabled}
									class="flex-1 rounded-[6px] border border-[rgba(14,15,12,0.12)] px-2 py-1 text-xs {bulkTagsAddEnabled ? '' : 'opacity-50'}"
								/>
								<input
									type="text"
									placeholder="Remove: #tag"
									bind:value={bulkTagsRemove}
									disabled={!bulkTagsRemoveEnabled}
									class="flex-1 rounded-[6px] border border-[rgba(14,15,12,0.12)] px-2 py-1 text-xs {bulkTagsRemoveEnabled ? '' : 'opacity-50'}"
								/>
							</div>
						</div>
					</label>
				</div>

				<div class="flex gap-2">
					<Button onclick={applyBulkEdit} disabled={bulkApplying}>
						{#if bulkApplying}
							Applying...
						{:else}
							Apply changes
						{/if}
					</Button>
					<Button variant="secondary" onclick={clearSelection}>Cancel</Button>
				</div>
			</div>
		{/if}

		<div class="overflow-x-auto">
			<table class="w-full text-sm">
				<thead>
					<tr class="border-b text-left text-[#868685]">
						<th class="pb-2 w-8">
							<input
								type="checkbox"
								checked={selectAllMode || allOnPageSelected}
								onchange={toggleSelectAll}
								class="rounded-[4px]"
							/>
						</th>
						<th class="pb-2">Date</th>
						<th class="pb-2">Payee</th>
						<th class="pb-2 hidden sm:table-cell">Account</th>
						<th class="pb-2 hidden sm:table-cell">Category</th>
						<th class="pb-2 text-right">Amount</th>
						<th class="pb-2 hidden sm:table-cell">State</th>
						<th class="pb-2">Tags</th>
						<th class="pb-2"></th>
					</tr>
				</thead>
				<tbody>
					{#each transactions as txn (txn.id)}
						{@const expensePosting = txn.postings.find((p) => !p.account.startsWith('Assets:') && !p.account.startsWith('Liabilities:')) || txn.postings[0]}
						{@const contraPosting = txn.postings.find((p) => p.account.startsWith('Assets:') || p.account.startsWith('Liabilities:')) || txn.postings[1]}
						{@const isDebit = expensePosting.amount > 0}
						{@const sameAccountBug = expensePosting && contraPosting && expensePosting.account === contraPosting.account}
						{@const tags = getTags(txn)}
						{@const isEditing = editingId === txn.id}
						{@const isSelected = selectAllMode || selectedIds.has(txn.id)}

						{#if isEditing}
							<tr class="border-b border-[rgba(14,15,12,0.12)] bg-[#fafff5]">
								<td class="py-2">
									<input type="checkbox" disabled class="rounded-[4px] opacity-30" />
								</td>
								<td class="py-2">
									<input type="date" bind:value={editDate} class="rounded-[6px] border border-[rgba(14,15,12,0.12)] px-2 py-1 text-xs w-28" />
								</td>
								<td class="py-2">
									<input type="text" bind:value={editPayee} class="rounded-[6px] border border-[rgba(14,15,12,0.12)] px-2 py-1 text-xs w-40" />
								</td>
								<td class="py-2 hidden sm:table-cell" colspan="3">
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
							<tr class="border-b border-[rgba(14,15,12,0.06)] hover:bg-[#fafff5] {isSelected ? 'bg-[rgba(159,232,112,0.08)]' : ''}">
								<td class="py-3">
									<input
										type="checkbox"
										checked={isSelected}
										onchange={() => toggleSelect(txn.id)}
										class="rounded-[4px]"
									/>
								</td>
								<td class="py-3">{txn.date}</td>
								<td class="py-3 font-medium">
									{txn.payee}
									<span class="sm:hidden block text-xs text-[#868685]">
										<span class="inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium {isDebit ? 'bg-[rgba(208,50,56,0.1)] text-[#d03238]' : 'bg-[rgba(5,77,40,0.1)] text-[#054d28]'}">{isDebit ? '↓' : '↑'}</span>
										{formatAmount(Math.abs(expensePosting.amount))} · {shortName(expensePosting.account)} · {shortName(contraPosting?.account || '')}
									</span>
								</td>
								<td class="py-3 text-[#454745] hidden sm:table-cell">
									{#if sameAccountBug}
										<span class="text-xs text-[#868685] italic">{shortName(contraPosting?.account || '')} <span class="text-[10px] text-[#d03238]">(duplicate)</span></span>
									{:else}
										<span class="inline-flex items-center gap-1">
											<span class="inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium {isDebit ? 'bg-[rgba(208,50,56,0.1)] text-[#d03238]' : 'bg-[rgba(5,77,40,0.1)] text-[#054d28]'}">{isDebit ? '↓ Debit' : '↑ Credit'}</span>
											<span class="text-xs">{isDebit ? 'from' : 'to'} {shortName(contraPosting?.account || '')}</span>
										</span>
									{/if}
								</td>
								<td class="py-3 text-[#454745] hidden sm:table-cell">
									{#if sameAccountBug}
										<span class="text-xs text-[#868685] italic">--</span>
									{:else}
										<span class="text-xs">{shortName(expensePosting.account)}</span>
									{/if}
								</td>
								<td class="py-3 text-right font-medium">
									<span class="{isDebit ? '' : 'text-[#054d28]'}">{formatAmount(Math.abs(expensePosting.amount))}</span>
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

			{#if allOnPageSelected && !selectAllMode && total > transactions.length}
				<div class="py-2 text-center">
					<button
						onclick={selectAllMatching}
						class="text-sm text-[#054d28] font-medium hover:underline cursor-pointer"
					>
						Select all {total} transactions matching your filters
					</button>
				</div>
			{/if}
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
