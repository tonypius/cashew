<script lang="ts">
	import Dropzone from '$lib/components/dropzone/Dropzone.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import Card from '$lib/components/ui/Card.svelte';
	import { BANK_PROFILES } from '$lib/constants';
	import type { ImportRow } from '$lib/types';

	let file = $state<File | null>(null);
	let profileName = $state(BANK_PROFILES[0].name);
	let importing = $state(false);
	let step = $state<'upload' | 'preview' | 'done'>('upload');
	let transactions = $state<ImportRow[]>([]);
	let duplicates = $state(0);
	let result = $state<{ categorized: number; review: number } | null>(null);

	async function handleFile(f: File) {
		file = f;
		await parseFile();
	}

	async function parseFile() {
		if (!file) return;
		importing = true;
		const formData = new FormData();
		formData.append('file', file);
		formData.append('bankProfile', profileName);

		const res = await fetch('/import', { method: 'POST', body: formData });
		const data = await res.json();
		transactions = data.transactions || [];
		duplicates = data.duplicates || 0;
		step = 'preview';
		importing = false;
	}

	async function confirmImport() {
		importing = true;
		const res = await fetch('/import', {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ transactions, profileName })
		});
		result = await res.json();
		step = 'done';
		importing = false;
	}

	function reset() {
		file = null;
		transactions = [];
		duplicates = 0;
		result = null;
		step = 'upload';
	}
</script>

<div class="space-y-6">
	<h1 class="text-3xl font-black" style="font-feature-settings: 'calt'">Import Transactions</h1>

	{#if step === 'upload'}
		<Card>
			<div class="space-y-4">
				<div>
					<label class="text-sm font-medium text-[#454745]">Bank Profile</label>
					<select
						bind:value={profileName}
						class="mt-1 block w-full rounded-[10px] border border-[rgba(14,15,12,0.12)] px-4 py-2"
					>
						{#each BANK_PROFILES as profile}
							<option value={profile.name}>{profile.name}</option>
						{/each}
					</select>
				</div>
				<Dropzone ondrop={handleFile} />
				{#if importing}
					<p class="text-sm text-[#868685]">Parsing...</p>
				{/if}
			</div>
		</Card>
	{:else if step === 'preview'}
		<Card title="Preview">
			{#if duplicates > 0}
				<p class="text-sm text-[#856404] bg-[#fff3cd] rounded-full px-3 py-1 mb-4 inline-block">
					{duplicates} duplicate(s) skipped
				</p>
			{/if}
			<p class="text-sm text-[#454745] mb-4">{transactions.length} new transactions found</p>

			<div class="overflow-x-auto">
				<table class="w-full text-sm">
					<thead>
						<tr class="border-b text-left text-[#868685]">
							<th class="pb-2">Date</th>
							<th class="pb-2">Description</th>
							<th class="pb-2 text-right">Debit</th>
							<th class="pb-2 text-right">Credit</th>
						</tr>
					</thead>
					<tbody>
						{#each transactions.slice(0, 20) as row}
							<tr class="border-b border-[rgba(14,15,12,0.06)]">
								<td class="py-2">{row.date}</td>
								<td class="py-2">{row.payee}</td>
								<td class="py-2 text-right">
									{#if row.debit}
										{(row.debit / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
									{/if}
								</td>
								<td class="py-2 text-right">
									{#if row.credit}
										{(row.credit / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
									{/if}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
				{#if transactions.length > 20}
					<p class="text-sm text-[#868685] mt-2">...and {transactions.length - 20} more</p>
				{/if}
			</div>

			<div class="flex gap-3 mt-6">
				<Button onclick={confirmImport} disabled={importing}>
					Confirm Import ({transactions.length})
				</Button>
				<Button variant="secondary" onclick={reset}>Cancel</Button>
			</div>
		</Card>
	{:else if step === 'done'}
		<Card title="Import Complete">
			<div class="space-y-2">
				<p class="text-[#054d28]">{result?.categorized || 0} transactions categorized automatically</p>
				<p class="text-[#856404]">{result?.review || 0} transactions need review</p>
			</div>
			<div class="flex gap-3 mt-6">
				{#if (result?.review || 0) > 0}
					<a href="/review"><Button>Go to Review Inbox</Button></a>
				{/if}
				<Button variant="secondary" onclick={reset}>Import More</Button>
			</div>
		</Card>
	{/if}
</div>
