<script lang="ts">
	import Button from '$lib/components/ui/Button.svelte';
	import Badge from '$lib/components/ui/Badge.svelte';
	import type { Transaction, Account } from '$lib/types';

	let transactions = $state<Transaction[]>([]);
	let accounts = $state<Account[]>([]);
	let expenseAccounts = $derived(accounts.filter((a) => a.type === 'expense'));
	let total = $state(0);
	let page = $state(1);
	let loading = $state(true);
	let payeeCounts = $state<Record<string, number>>({});
	let selectedAccounts: Record<number, string> = $state({});
	let bulkPrompt = $state<{ payee: string; account: string; count: number } | null>(null);

	// AI suggestions state
	let aiSuggestions = $state<Record<string, { account: string; confidence: number; regexRule: string }>>({});
	let aiLoading = $state(false);
	let aiEnabled = $state(false);

	// Rule tweaking state
	let rulePrompt = $state<{ txnId: number; payee: string; account: string; pattern: string } | null>(null);

	// Tag editing state
	let editingTags = $state<number | null>(null);
	let tagInput = $state('');

	// Keyboard navigation state
	let focusedIndex = $state(-1);

	function escapeRegex(str: string): string {
		return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').toLowerCase();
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
		await loadReview();
	}

	function getAccountIndex(txnId: number): number {
		const selected = selectedAccounts[txnId];
		if (!selected) return -1;
		return expenseAccounts.findIndex((a) => a.name === selected);
	}

	function setAccountByIndex(txnId: number, idx: number) {
		if (idx >= 0 && idx < expenseAccounts.length) {
			selectedAccounts[txnId] = expenseAccounts[idx].name;
		} else {
			selectedAccounts[txnId] = '';
		}
	}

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
		payeeCounts = reviewData.payeeCounts || {};
		accounts = accountsData;
		loading = false;
		focusedIndex = transactions.length > 0 ? 0 : -1;

		// Load AI suggestions in background
		loadAISuggestions();
	}

	async function loadAISuggestions() {
		try {
			const settingsRes = await fetch('/api/settings');
			const settingsData = await settingsRes.json();
			aiEnabled = settingsData.aiEnabled && settingsData.connected;
		} catch {
			aiEnabled = false;
		}

		if (!aiEnabled || transactions.length === 0) return;

		aiLoading = true;
		try {
			const uniquePayees = [...new Set(transactions.map((t) => t.payee))];
			const res = await fetch('/api/ai/suggest', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ payees: uniquePayees })
			});
			const data = await res.json();
			const map: Record<string, { account: string; confidence: number; regexRule: string }> = {};
			for (const s of data.suggestions || []) {
				map[s.payee] = { account: s.account, confidence: s.confidence, regexRule: s.regexRule || '' };
			}
			aiSuggestions = map;
		} catch {
			aiSuggestions = {};
		}
		aiLoading = false;
	}

	function aiColor(confidence: number): string {
		if (confidence >= 0.9) return 'text-[#054d28] bg-[rgba(159,232,112,0.2)]';
		if (confidence >= 0.7) return 'text-[#856404] bg-[rgba(255,243,205,0.5)]';
		return 'text-[#454745] bg-[#f5f5f3]';
	}

	function acceptAISuggestion(txnId: number, payee: string) {
		const suggestion = aiSuggestions[payee];
		if (suggestion) {
			selectedAccounts[txnId] = suggestion.account;
		}
	}

	async function categorize(txnId: number) {
		const account = selectedAccounts[txnId];
		if (!account) return;

		const txn = transactions.find((t) => t.id === txnId);
		if (!txn) return;

		const samePayeeCount = payeeCounts[txn.payee] || 0;

		if (samePayeeCount > 1) {
			bulkPrompt = { payee: txn.payee, account, count: samePayeeCount };
			return;
		}

		// Show rule tweak prompt
		rulePrompt = {
			txnId,
			payee: txn.payee,
			account,
			pattern: escapeRegex(txn.payee)
		};
	}

	async function confirmRule() {
		if (!rulePrompt) return;
		const res = await fetch('/review', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				transactionId: rulePrompt.txnId,
				account: rulePrompt.account,
				generateRule: true,
				customPattern: rulePrompt.pattern
			})
		});
		rulePrompt = null;
		if (res.ok) {
			await loadReview();
		}
	}

	async function confirmWithoutRule() {
		if (!rulePrompt) return;
		const res = await fetch('/review', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				transactionId: rulePrompt.txnId,
				account: rulePrompt.account,
				generateRule: false
			})
		});
		rulePrompt = null;
		if (res.ok) {
			await loadReview();
		}
	}

	async function doBulkApply() {
		if (!bulkPrompt) return;
		// Show rule tweak for bulk too
		rulePrompt = {
			txnId: 0,
			payee: bulkPrompt.payee,
			account: bulkPrompt.account,
			pattern: escapeRegex(bulkPrompt.payee)
		};
		bulkPrompt = null;
	}

	async function doBulkConfirm() {
		if (!rulePrompt) return;
		const res = await fetch('/review', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				payee: rulePrompt.payee,
				account: rulePrompt.account,
				customPattern: rulePrompt.pattern
			})
		});
		rulePrompt = null;
		if (res.ok) {
			await loadReview();
		}
	}

	async function skipBulk() {
		if (!bulkPrompt) return;
		const txn = transactions.find((t) => t.payee === bulkPrompt!.payee);
		if (txn) {
			const account = bulkPrompt!.account;
			const res = await fetch('/review', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ transactionId: txn.id, payee: txn.payee, account, generateRule: true, aiSuggestion: aiCorrectionPayload(txn.payee) })
			});
			if (res.ok) {
				await loadReview();
			}
		}
		bulkPrompt = null;
	}

	function handleKeydown(e: KeyboardEvent) {
		const tag = (e.target as HTMLElement).tagName;
		if (tag === 'INPUT' || tag === 'TEXTAREA') return;

		if (e.key === 'Escape') {
			if (rulePrompt) { rulePrompt = null; return; }
			if (bulkPrompt) { bulkPrompt = null; return; }
			return;
		}

		if (rulePrompt) {
			if (e.key === 'Enter') { e.preventDefault(); rulePrompt.txnId ? confirmRule() : doBulkConfirm(); }
			return;
		}

		if (bulkPrompt) {
			if (e.key === 'Enter') { e.preventDefault(); doBulkApply(); }
			else if (e.key === ' ') { e.preventDefault(); skipBulk(); }
			return;
		}

		if (transactions.length === 0) return;
		if (tag === 'SELECT') return;

		if (e.key === 'ArrowDown' || e.key === 'j') {
			e.preventDefault();
			focusedIndex = Math.min(focusedIndex + 1, transactions.length - 1);
		} else if (e.key === 'ArrowUp' || e.key === 'k') {
			e.preventDefault();
			focusedIndex = Math.max(focusedIndex - 1, 0);
		} else if (e.key === 'Tab') {
			if (focusedIndex < 0) return;
			e.preventDefault();
			const txn = transactions[focusedIndex];
			if (!txn) return;
			const current = getAccountIndex(txn.id);
			if (e.shiftKey) {
				setAccountByIndex(txn.id, current <= 0 ? expenseAccounts.length - 1 : current - 1);
			} else {
				setAccountByIndex(txn.id, current >= expenseAccounts.length - 1 ? 0 : current + 1);
			}
		} else if (e.key === 'Enter') {
			if (focusedIndex < 0) return;
			e.preventDefault();
			const txn = transactions[focusedIndex];
			if (txn && selectedAccounts[txn.id]) {
				categorize(txn.id);
			}
		} else if (e.key === '?') {
			e.preventDefault();
			showHelp = !showHelp;
		}
	}

	let showHelp = $state(false);

	$effect(() => {
		loadReview();
	});
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="space-y-6">
	<div class="flex items-center justify-between">
		<h1 class="text-3xl font-black" style="font-feature-settings: 'calt'">Review Inbox</h1>
		<div class="flex items-center gap-3">
			<button
				onclick={() => (showHelp = !showHelp)}
				class="text-sm text-[#868685] hover:text-[#0e0f0c] transition-colors"
			>Keyboard shortcuts</button>
			{#if total > 0}
				<Badge variant="warning">{total} uncategorized</Badge>
			{/if}
		</div>
	</div>

	{#if showHelp}
		<div class="bg-[#f5f5f3] rounded-[16px] p-4 text-sm text-[#454745]">
			<div class="grid grid-cols-1 sm:grid-cols-2 gap-x-4 sm:gap-x-8 gap-y-1">
				<span><kbd class="bg-white rounded px-1.5 py-0.5 border text-xs font-mono">↑</kbd> <kbd class="bg-white rounded px-1.5 py-0.5 border text-xs font-mono">k</kbd> Move up</span>
				<span><kbd class="bg-white rounded px-1.5 py-0.5 border text-xs font-mono">↓</kbd> <kbd class="bg-white rounded px-1.5 py-0.5 border text-xs font-mono">j</kbd> Move down</span>
				<span><kbd class="bg-white rounded px-1.5 py-0.5 border text-xs font-mono">Tab</kbd> Next category</span>
				<span><kbd class="bg-white rounded px-1.5 py-0.5 border text-xs font-mono">Shift+Tab</kbd> Previous category</span>
				<span><kbd class="bg-white rounded px-1.5 py-0.5 border text-xs font-mono">Enter</kbd> Confirm</span>
				<span><kbd class="bg-white rounded px-1.5 py-0.5 border text-xs font-mono">Esc</kbd> Dismiss prompt</span>
			</div>
		</div>
	{/if}

	{#if loading}
		<p class="text-[#868685]">Loading...</p>
	{:else if transactions.length === 0}
		<div class="text-center py-16">
			<p class="text-xl font-semibold text-[#454745]">All caught up!</p>
			<p class="text-[#868685] mt-2">No transactions need review.</p>
		</div>
	{:else}
		{#if rulePrompt}
			<div class="bg-[#f5f5f3] rounded-[16px] border border-[rgba(14,15,12,0.12)] p-4 space-y-3">
				<div class="flex items-center justify-between">
					<div>
						<p class="font-semibold text-[#0e0f0c]">
							{#if rulePrompt.txnId}
								Categorize "{rulePrompt.payee}"
							{:else}
								Bulk apply "{rulePrompt.payee}"
							{/if}
							→ <span class="text-[#054d28]">{rulePrompt.account}</span>
						</p>
						<p class="text-sm text-[#868685] mt-0.5">Auto-generated rule pattern (editable):</p>
					</div>
				</div>
				<div class="flex items-center gap-2">
					<code class="flex-1 bg-white rounded-[10px] border border-[rgba(14,15,12,0.12)] px-3 py-2 text-sm font-mono">
						<input
							type="text"
							bind:value={rulePrompt.pattern}
							class="w-full bg-transparent font-mono text-sm focus:outline-none"
						/>
					</code>
				</div>
				<div class="flex gap-2">
					<Button onclick={() => rulePrompt.txnId ? confirmRule() : doBulkConfirm()}>
						Save rule + categorize
					</Button>
					{#if rulePrompt.txnId}
						<Button variant="secondary" onclick={confirmWithoutRule}>
							Categorize only (no rule)
						</Button>
					{/if}
					<Button variant="secondary" onclick={() => (rulePrompt = null)}>Cancel</Button>
				</div>
			</div>
		{/if}

		{#if bulkPrompt}
			<div class="bg-[#fafff5] rounded-[16px] border-2 border-[#9fe870] p-4 flex items-center justify-between">
				<div>
					<p class="font-semibold text-[#0e0f0c]">
						{bulkPrompt.count} transactions from "{bulkPrompt.payee}"
					</p>
					<p class="text-sm text-[#454745]">
						Apply <span class="font-medium">{bulkPrompt.account}</span> to all {bulkPrompt.count} transactions?
					</p>
				</div>
				<div class="flex gap-2">
					<Button onclick={doBulkApply}>
						Apply all ({bulkPrompt.count})
					</Button>
					<Button variant="secondary" onclick={skipBulk}>
						Just this one
					</Button>
				</div>
			</div>
		{/if}

		<div class="space-y-3">
			{#each transactions as txn, i}
				{@const siblingCount = payeeCounts[txn.payee] || 1}
				{@const focused = i === focusedIndex}
				<div
					class="bg-white rounded-[16px] border p-4 flex items-center gap-4 transition-colors {focused
						? 'border-[#9fe870] ring-2 ring-[rgba(159,232,112,0.3)]'
						: 'border-[rgba(14,15,12,0.12)]'}"
				>
					<div class="flex-1 min-w-0">
						<div class="flex items-center gap-3">
							{#if focused}
								<span class="w-1.5 h-1.5 rounded-full bg-[#9fe870]"></span>
							{/if}
							<span class="font-semibold text-[#0e0f0c]">{txn.payee}</span>
							<span class="text-sm text-[#868685]">{txn.date}</span>
							{#if siblingCount > 1}
								<span class="text-xs bg-[#e8ebe6] text-[#454745] rounded-full px-2 py-0.5">+{siblingCount - 1} more</span>
							{/if}
						</div>
						{#if aiSuggestions[txn.payee] && !selectedAccounts[txn.id]}
							{@const ai = aiSuggestions[txn.payee]}
							<button
								onclick={() => acceptAISuggestion(txn.id, txn.payee)}
								class="mt-1 text-xs rounded-full px-2 py-0.5 {aiColor(ai.confidence)} cursor-pointer hover:opacity-80"
							>
								AI: {ai.account.replace('Expenses:', '')} ({Math.round(ai.confidence * 100)}%)
							</button>
						{/if}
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
						<div class="mt-1">
							{#if editingTags === txn.id}
								<div class="flex items-center gap-1">
									<input
										type="text"
										bind:value={tagInput}
										placeholder="#tag1 #tag2"
										class="w-32 rounded-[10px] border border-[rgba(14,15,12,0.12)] px-2 py-0.5 text-xs"
										onkeydown={(e) => {
											if (e.key === 'Enter') saveTags(txn.id);
											if (e.key === 'Escape') editingTags = null;
										}}
									/>
									<button onclick={() => saveTags(txn.id)} class="text-xs text-[#054d28] font-medium">Save</button>
									<button onclick={() => editingTags = null} class="text-xs text-[#868685]">Cancel</button>
								</div>
							{:else}
								<button
									onclick={() => startEditTags(txn.id, getTags(txn))}
									class="text-xs text-[#868685] hover:text-[#0e0f0c] cursor-pointer"
								>
									{#if getTags(txn).length > 0}
										{#each getTags(txn) as tag}
											<span class="inline-block rounded-full bg-[rgba(159,232,112,0.15)] px-2 py-0.5 mr-1">{tag}</span>
										{/each}
									{:else}
										+tag
									{/if}
								</button>
							{/if}
						</div>
					</div>
					<div class="flex items-center gap-2">
						<select
							class="rounded-[10px] border border-[rgba(14,15,12,0.12)] px-3 py-2 text-sm"
							bind:value={selectedAccounts[txn.id]}
							onfocus={() => (focusedIndex = i)}
						>
							<option value="">Select category...</option>
							{#each expenseAccounts as account}
								<option value={account.name}>{account.name}</option>
							{/each}
						</select>
						<Button
							disabled={!selectedAccounts[txn.id]}
							onclick={() => categorize(txn.id)}
						>
							{#if siblingCount > 1}
								Categorize all
							{:else}
								Categorize
							{/if}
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
