<script lang="ts">
	import Button from '$lib/components/ui/Button.svelte';
	import type { Rule } from '$lib/types';

	let rules = $state<Rule[]>([]);
	let loading = $state(true);
	let editingId = $state<number | null>(null);
	let editPattern = $state('');
	let editAccount = $state('');

	async function loadRules() {
		loading = true;
		const res = await fetch('/rules');
		rules = await res.json();
		loading = false;
	}

	function startEdit(rule: Rule) {
		editingId = rule.id;
		editPattern = rule.pattern;
		editAccount = rule.account;
	}

	async function saveEdit() {
		if (editingId === null) return;
		await fetch('/rules', {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ id: editingId, pattern: editPattern, account: editAccount })
		});
		editingId = null;
		await loadRules();
	}

	async function deleteRule(id: number) {
		await fetch(`/rules?id=${id}`, { method: 'DELETE' });
		await loadRules();
	}

	$effect(() => {
		loadRules();
	});
</script>

<div class="space-y-6">
	<h1 class="text-3xl font-black" style="font-feature-settings: 'calt'">Rules</h1>
	<p class="text-[#454745]">{rules.length} active categorization rules</p>

	{#if loading}
		<p class="text-[#868685]">Loading...</p>
	{:else}
		<div class="space-y-2">
			{#each rules as rule}
				<div
					class="bg-white rounded-[16px] border border-[rgba(14,15,12,0.12)] p-4 flex items-center gap-4"
				>
					{#if editingId === rule.id}
						<input
							type="text"
							bind:value={editPattern}
							class="flex-1 rounded-[10px] border border-[rgba(14,15,12,0.12)] px-3 py-2 text-sm font-mono"
						/>
						<input
							type="text"
							bind:value={editAccount}
							class="flex-1 rounded-[10px] border border-[rgba(14,15,12,0.12)] px-3 py-2 text-sm"
						/>
						<Button variant="primary" onclick={saveEdit}>Save</Button>
						<Button variant="secondary" onclick={() => (editingId = null)}>Cancel</Button>
					{:else}
						<code class="flex-1 text-sm font-mono text-[#454745] bg-[#f5f5f3] rounded-lg px-3 py-2"
							>{rule.pattern}</code
						>
						<span class="text-sm text-[#0e0f0c] font-medium">{rule.account}</span>
						<Button variant="secondary" onclick={() => startEdit(rule)}>Edit</Button>
						<Button variant="danger" onclick={() => deleteRule(rule.id)}>Delete</Button>
					{/if}
				</div>
			{/each}
		</div>
	{/if}
</div>
