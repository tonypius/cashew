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

	let categories = $state<Account[]>([]);
	let loading = $state(true);
	let newName = $state('');
	let newPrefix = $state('Expenses');
	let editingName = $state<string | null>(null);
	let editValue = $state('');
	let deletingName = $state<string | null>(null);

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

	$effect(() => {
		loadCategories();
	});
</script>

<div class="space-y-6">
	<h1 class="text-3xl font-black" style="font-feature-settings: 'calt'">Settings</h1>

	<Card title="Categories">
		<div class="space-y-6">
			<!-- Add new category -->
			<div class="flex gap-2 items-end">
				<div>
					<label class="text-sm font-medium text-[#454745]">Type</label>
					<select
						bind:value={newPrefix}
						class="mt-1 block rounded-[10px] border border-[rgba(14,15,12,0.12)] px-3 py-2 text-sm"
					>
						{#each prefixes as p}
							<option value={p.value}>{p.label}</option>
						{/each}
					</select>
				</div>
				<div class="flex-1">
					<label class="text-sm font-medium text-[#454745]">Name (e.g. Food:Dining)</label>
					<input
						type="text"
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
</div>
