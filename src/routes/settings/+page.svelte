<script lang="ts">
	import Button from '$lib/components/ui/Button.svelte';
	import Card from '$lib/components/ui/Card.svelte';
	import type { Account } from '$lib/types';

	interface CategoryGroup {
		prefix: string;
		label: string;
		color: string;
		categories: Account[];
	}

	interface BudgetItem {
		category: string;
		monthlyLimit: number;
	}

	let categories = $state<Account[]>([]);
	let loading = $state(true);
	let newName = $state('');
	let newPrefix = $state('Expenses');
	let editingName = $state<string | null>(null);
	let editValue = $state('');
	let deletingName = $state<string | null>(null);

	// Budget state
	let budgets = $state<BudgetItem[]>([]);
	let budgetInputs = $state<Record<string, string>>({});

	// AI/LLM settings state
	let aiEnabled = $state(false);
	let ollamaUrl = $state('http://localhost:11434');
	let ollamaModel = \$state('qwen2.5-coder:7b-instruct-q8_0');
	let confidenceThreshold = $state(0.8);
	let connected = $state(false);
	let models = $state<string[]>([]);
	let testing = $state(false);
	let aiAccuracy = $state<{ total: number; accepted: number; corrected: number; autoPromoted: number } | null>(null);
	let settingsLoading = $state(true);

	// PDF password state
	let pdfPassword = $state('');
	let pdfPasswordSaved = $state(false);

	const prefixes = [
		{ value: 'Assets', label: 'Assets', color: 'text-[#054d28]' },
		{ value: 'Liabilities', label: 'Liabilities', color: 'text-[#856404]' },
		{ value: 'Income', label: 'Income', color: 'text-[#054d28]' },
		{ value: 'Expenses', label: 'Expenses', color: 'text-[#d03238]' },
		{ value: 'Equity', label: 'Equity', color: 'text-[#454745]' }
	];

	async function loadCategories() {
		loading = true;
		const res = await fetch('/api/categories');
		categories = await res.json();
		loading = false;
	}

	async function loadBudgets() {
		const res = await fetch('/api/budgets');
		budgets = await res.json();
		const inputs: Record<string, string> = {};
		for (const b of budgets) {
			inputs[b.category] = (b.monthlyLimit / 100).toString();
		}
		budgetInputs = inputs;
	}

	async function loadSettings() {
		settingsLoading = true;
		try {
			const res = await fetch('/api/settings');
			const data = await res.json();
			aiEnabled = data.aiEnabled || false;
			ollamaUrl = data.ollamaUrl || 'http://localhost:11434';
			ollamaModel = data.ollamaModel || 'qwen2.5-coder:7b-instruct-q8_0';
			confidenceThreshold = data.confidenceThreshold || 0.8;
			connected = data.connected || false;
			models = data.models || [];
			pdfPassword = data.pdfPassword || '';
			aiAccuracy = data.aiAccuracy || null;
		} catch {
			connected = false;
		}
		settingsLoading = false;
	}

	async function saveAISettings() {
		await fetch('/api/settings', {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				aiEnabled,
				ollamaUrl,
				ollamaModel,
				confidenceThreshold
			})
		});
		await loadSettings();
	}

	async function testConnection() {
		testing = true;
		await saveAISettings();
		testing = false;
	}

	async function savePdfPassword() {
		await fetch('/api/settings', {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ pdfPassword })
		});
		pdfPasswordSaved = true;
		setTimeout(() => (pdfPasswordSaved = false), 2000);
	}

	let groups = $derived(() => {
		const map = new Map<string, CategoryGroup>();
		for (const cat of categories) {
			const prefix = cat.name.split(':')[0];
			if (!map.has(prefix)) {
				const p = prefixes.find((x) => x.value === prefix);
				map.set(prefix, {
					prefix,
					label: p?.label || prefix,
					color: p?.color || 'text-[#454745]',
					categories: []
				});
			}
			map.get(prefix)!.categories.push(cat);
		}
		return Array.from(map.values());
	});

	let expenseCategories = $derived(
		categories.filter((c) => c.name.startsWith('Expenses:') && c.name !== 'Expenses:Uncategorized')
	);

	async function addNew() {
		if (!newName.trim()) return;
		const fullName = `${newPrefix}:${newName.trim()}`;
		await fetch('/api/categories', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ name: fullName })
		});
		newName = '';
		await loadCategories();
	}

	async function startRename(cat: Account) {
		editingName = cat.name;
		editValue = cat.name;
	}

	async function saveRename(oldName: string) {
		if (!editValue.trim() || editValue === oldName) {
			editingName = null;
			return;
		}
		await fetch('/api/categories', {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ oldName, newName: editValue.trim() })
		});
		editingName = null;
		await loadCategories();
	}

	async function confirmDelete(name: string) {
		await fetch(`/api/categories?name=${encodeURIComponent(name)}`, { method: 'DELETE' });
		deletingName = null;
		await loadCategories();
	}

	async function saveBudget(category: string) {
		const val = budgetInputs[category];
		if (!val) return;
		const paisa = Math.round(parseFloat(val) * 100);
		if (isNaN(paisa) || paisa < 0) return;
		await fetch('/api/budgets', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ category, monthlyLimit: paisa })
		});
		await loadBudgets();
	}

	async function removeBudget(category: string) {
		await fetch('/api/budgets', {
			method: 'DELETE',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ category })
		});
		await loadBudgets();
	}

	$effect(() => {
		loadCategories();
		loadBudgets();
		loadSettings();
	});
</script>

<div class="space-y-6">
	<h1 class="text-3xl font-black" style="font-feature-settings: 'calt'">Settings</h1>

	{#if settingsLoading}
		<p class="text-[#868685]">Loading...</p>
	{:else}
		<Card title="AI Categorization">
			<div class="space-y-4">
				<div class="flex items-center justify-between">
					<div>
						<p class="text-sm font-medium text-[#0e0f0c]">Enable AI auto-categorization</p>
						<p class="text-xs text-[#868685]">Uses local Ollama to classify transactions and generate smart rules</p>
					</div>
					<button
						aria-label="Toggle AI categorization"
						onclick={() => { aiEnabled = !aiEnabled; saveAISettings(); }}
						class="relative w-11 h-6 rounded-full transition-colors {aiEnabled ? 'bg-[#054d28]' : 'bg-[#e8ebe6]'}"
					>
						<span class="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform {aiEnabled ? 'translate-x-5' : ''}"></span>
					</button>
				</div>

				<div class="flex items-center gap-3">
					<span class="w-2 h-2 rounded-full {connected ? 'bg-[#054d28]' : 'bg-[#d03238]'}"></span>
					<span class="text-sm {connected ? 'text-[#054d28]' : 'text-[#d03238]'}">
						{connected ? 'Ollama connected' : 'Ollama not reachable'}
					</span>
				</div>

				<div>
					<label for="ollama-url" class="text-sm font-medium text-[#454745]">Ollama URL</label>
					<input
						id="ollama-url"
						type="text"
						bind:value={ollamaUrl}
						class="mt-1 block w-full rounded-[10px] border border-[rgba(14,15,12,0.12)] px-3 py-2 text-sm"
						onblur={saveAISettings}
					/>
				</div>

				<div>
					<label for="ollama-model" class="text-sm font-medium text-[#454745]">Model</label>
					{#if models.length > 0}
						<select
							id="ollama-model"
							bind:value={ollamaModel}
							onchange={saveAISettings}
							class="mt-1 block w-full rounded-[10px] border border-[rgba(14,15,12,0.12)] px-3 py-2 text-sm"
						>
							{#each models as m}
								<option value={m}>{m}</option>
							{/each}
						</select>
					{:else}
						<input
							id="ollama-model"
							type="text"
							bind:value={ollamaModel}
							class="mt-1 block w-full rounded-[10px] border border-[rgba(14,15,12,0.12)] px-3 py-2 text-sm"
							onblur={saveAISettings}
						/>
					{/if}
				</div>

				<div>
					<label class="text-sm font-medium text-[#454745]">
						Confidence threshold: {Math.round(confidenceThreshold * 100)}%
					</label>
					<p class="text-xs text-[#868685] mb-1">AI suggestions below this confidence are ignored</p>
					<input
						id="confidence"
						type="range"
						min="0.5"
						max="1"
						step="0.05"
						bind:value={confidenceThreshold}
						onchange={saveAISettings}
						class="w-full"
					/>
				</div>

				<Button variant="secondary" onclick={testConnection} disabled={testing}>
					{testing ? 'Testing...' : 'Test Connection'}
				</Button>

				{#if aiAccuracy && aiAccuracy.total > 0}
					<div class="mt-4 p-3 rounded-[10px] bg-[#f5f5f3] text-sm">
						<p class="font-medium text-[#0e0f0c] mb-2">AI Accuracy</p>
						<div class="grid grid-cols-2 gap-2 text-xs text-[#454745]">
							<div>Total suggestions: <span class="font-medium text-[#0e0f0c]">{aiAccuracy.total}</span></div>
							<div>Accepted: <span class="font-medium text-[#054d28]">{aiAccuracy.accepted}</span></div>
							<div>Corrected: <span class="font-medium text-[#d03238]">{aiAccuracy.corrected}</span></div>
							<div>Auto-promoted: <span class="font-medium text-[#054d28]">{aiAccuracy.autoPromoted}</span></div>
						</div>
						{#if aiAccuracy.total > 0}
							<div class="mt-2 w-full bg-[rgba(14,15,12,0.08)] rounded-full h-2">
								<div class="bg-[#9fe870] h-2 rounded-full" style="width: {Math.round((aiAccuracy.accepted / aiAccuracy.total) * 100)}%"></div>
							</div>
							<p class="text-xs text-[#868685] mt-1">{Math.round((aiAccuracy.accepted / aiAccuracy.total) * 100)}% accuracy</p>
						{/if}
					</div>
				{/if}
			</div>
		</Card>

		<Card title="PDF Import">
			<p class="text-sm text-[#868685] mb-4">
				Password for encrypted bank statement PDFs. Used only during PDF import.
			</p>
			<div class="flex items-center gap-3">
				<input
					type="password"
					bind:value={pdfPassword}
					placeholder="Enter PDF password"
					class="flex-1 rounded-[10px] border border-[rgba(14,15,12,0.12)] px-3 py-2 text-sm"
					onkeydown={(e) => e.key === 'Enter' && savePdfPassword()}
				/>
				<Button onclick={savePdfPassword}>
					{pdfPasswordSaved ? 'Saved' : 'Save'}
				</Button>
			</div>
		</Card>
	{/if}

	<Card title="Categories">
		<div class="space-y-6">
			<div class="flex gap-2 items-end">
				<div>
					<label for="new-type" class="text-sm font-medium text-[#454745]">Type</label>
					<select
						id="new-type"
						bind:value={newPrefix}
						class="mt-1 block rounded-[10px] border border-[rgba(14,15,12,0.12)] px-3 py-2 text-sm"
					>
						{#each prefixes as p}
							<option value={p.value}>{p.label}</option>
						{/each}
					</select>
				</div>
				<div class="flex-1">
					<label for="new-name" class="text-sm font-medium text-[#454745]">Name (e.g. Food:Dining)</label>
					<input
						type="text"
						id="new-name"
							bind:value={newName}
						placeholder="Food:Dining"
						class="mt-1 block w-full rounded-[10px] border border-[rgba(14,15,12,0.12)] px-3 py-2 text-sm"
						onkeydown={(e) => e.key === 'Enter' && addNew()}
					/>
				</div>
				<Button onclick={addNew} disabled={!newName.trim()}>Add</Button>
			</div>

			{#if loading}
				<p class="text-[#868685]">Loading...</p>
			{:else}
				{#each groups() as group}
					<div>
						<h3 class="text-lg font-bold {group.color} mb-2">{group.label}</h3>
						<div class="space-y-1">
							{#each group.categories as cat}
								<div class="flex items-center gap-2 py-1.5 px-3 rounded-lg hover:bg-[#f5f5f3]">
									{#if editingName === cat.name}
										<input
											type="text"
											bind:value={editValue}
											class="flex-1 rounded-[10px] border border-[rgba(14,15,12,0.12)] px-3 py-1 text-sm"
											onkeydown={(e) => e.key === 'Enter' && saveRename(cat.name)}
										/>
										<Button onclick={() => saveRename(cat.name)}>Save</Button>
										<Button variant="secondary" onclick={() => (editingName = null)}>Cancel</Button>
									{:else if deletingName === cat.name}
										<span class="flex-1 text-sm text-[#d03238]">Delete "{cat.name}"?</span>
										<Button variant="danger" onclick={() => confirmDelete(cat.name)}>Delete</Button>
										<Button variant="secondary" onclick={() => (deletingName = null)}>Cancel</Button>
									{:else}
										<span class="flex-1 text-sm text-[#0e0f0c] font-medium">{cat.name}</span>
										<Button variant="secondary" onclick={() => startRename(cat)}>Rename</Button>
										<Button variant="danger" onclick={() => (deletingName = cat.name)}>Delete</Button>
									{/if}
								</div>
							{/each}
						</div>
					</div>
				{/each}
			{/if}
		</div>
	</Card>

	<Card title="Monthly Budgets">
		<p class="text-sm text-[#868685] mb-4">
			Set a monthly spending limit for each expense category. Budget progress is shown on the dashboard.
		</p>

		{#if expenseCategories.length === 0}
			<p class="text-[#868685]">No expense categories yet. Add some above first.</p>
		{:else}
			<div class="space-y-2">
				{#each expenseCategories as cat}
					<div class="flex items-center gap-3 py-1.5">
						<span class="flex-1 text-sm text-[#0e0f0c] font-medium">{cat.name.replace('Expenses:', '')}</span>
						<div class="flex items-center gap-2">
							<span class="text-sm text-[#868685]">₹</span>
							<input
								type="number"
								min="0"
								step="100"
								placeholder="0"
								value={budgetInputs[cat.name] || ''}
								oninput={(e) => { budgetInputs[cat.name] = (e.target as HTMLInputElement).value; }}
								onkeydown={(e) => e.key === 'Enter' && saveBudget(cat.name)}
								onblur={() => saveBudget(cat.name)}
								class="w-28 rounded-[10px] border border-[rgba(14,15,12,0.12)] px-3 py-1 text-sm text-right"
							/>
							{#if budgets.find((b) => b.category === cat.name)}
								<button
									onclick={() => removeBudget(cat.name)}
									class="text-xs text-[#d03238] hover:underline"
								>Clear</button>
							{/if}
						</div>
					</div>
				{/each}
			</div>
		{/if}
	</Card>
</div>
