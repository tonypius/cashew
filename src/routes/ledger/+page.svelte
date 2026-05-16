<script lang="ts">
	import Button from '$lib/components/ui/Button.svelte';
	import Card from '$lib/components/ui/Card.svelte';

	let content = $state('');
	let original = $state('');
	let loading = $state(true);
	let saving = $state(false);
	let saved = $state(false);
	let error = $state('');
	let parseStats = $state<{ transactions: number; warnings: string[] }>({ transactions: 0, warnings: [] });

	async function loadLedger() {
		loading = true;
		error = '';
		try {
			const res = await fetch('/ledger');
			const data = await res.json();
			content = data.content || '';
			original = content;
			parseStats = data.parseStats || { transactions: 0, warnings: [] };
		} catch (e) {
			error = 'Failed to load ledger file';
		}
		loading = false;
	}

	async function saveLedger() {
		saving = true;
		error = '';
		saved = false;
		try {
			const res = await fetch('/ledger', {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ content })
			});
			const data = await res.json();
			if (data.ok) {
				original = content;
				saved = true;
				setTimeout(() => (saved = false), 2000);
				await loadLedger();
			} else {
				error = data.error || 'Save failed';
			}
		} catch {
			error = 'Failed to save ledger file';
		}
		saving = false;
	}

	function discard() {
		content = original;
	}

	let dirty = $derived(content !== original);

	$effect(() => {
		loadLedger();
	});
</script>

<div class="space-y-6">
	<div class="flex items-center justify-between">
		<h1 class="text-3xl font-black" style="font-feature-settings: 'calt'">Ledger Editor</h1>
		<div class="flex items-center gap-3">
			{#if saved}
				<span class="text-sm text-[#054d28] font-medium">Saved</span>
			{/if}
			{#if error}
				<span class="text-sm text-[#d03238]">{error}</span>
			{/if}
			<Button variant="secondary" onclick={discard} disabled={!dirty}>Discard</Button>
			<Button onclick={saveLedger} disabled={saving || !dirty}>
				{saving ? 'Saving...' : 'Save'}
			</Button>
		</div>
	</div>

	{#if parseStats.warnings.length > 0}
		<div class="bg-[#fff3cd] rounded-[10px] p-3">
			<p class="text-sm font-medium text-[#856404]">
				Parsed {parseStats.transactions} transactions with {parseStats.warnings.length} warning(s):
			</p>
			<ul class="text-xs text-[#856404] mt-1 space-y-0.5">
				{#each parseStats.warnings.slice(0, 5) as warning}
					<li>{warning}</li>
				{/each}
				{#if parseStats.warnings.length > 5}
					<li>...and {parseStats.warnings.length - 5} more</li>
				{/if}
			</ul>
		</div>
	{/if}

	<Card>
		{#if loading}
			<p class="text-[#868685]">Loading...</p>
		{:else}
			<textarea
				bind:value={content}
				spellcheck="false"
				class="w-full h-[70vh] font-mono text-sm p-4 rounded-[10px] border border-[rgba(14,15,12,0.12)] bg-[#fafaf8] text-[#0e0f0c] resize-none focus:outline-none focus:ring-2 focus:ring-[#9fe870]"
				placeholder="; Ledger file is empty"
			></textarea>
			<p class="text-xs text-[#868685] mt-2">
				{content.split('\n').length} lines · {parseStats.transactions} transactions
				{#if dirty}
					<span class="text-[#856404]"> — unsaved changes</span>
				{/if}
			</p>
		{/if}
	</Card>
</div>
