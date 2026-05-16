<script lang="ts">
	import Dropzone from '$lib/components/dropzone/Dropzone.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import Card from '$lib/components/ui/Card.svelte';
	import { BANK_PROFILES } from '$lib/constants';
	import type { ImportRow } from '$lib/types';

	let file = $state<File | null>(null);
	let profileName = $state(BANK_PROFILES[0].name);
	let importing = $state(false);
	let step = $state<'upload' | 'mapping' | 'preview' | 'done'>('upload');
	let transactions = $state<ImportRow[]>([]);
	let duplicates = $state(0);
	let result = $state<{ categorized: number; aiCategorized: number; review: number } | null>(null);
	let parseErrors = $state<{ row: number; message: string }[]>([]);

	// Column mapping state
	let csvColumns = $state<string[]>([]);
	let sampleRows = $state<Record<string, string>[]>([]);
	let totalRows = $state(0);
	let columnMapping = $state<Record<string, string>>({
		date: '',
		description: '',
		debit: '',
		credit: '',
		reference: ''
	});

	const fieldLabels: Record<string, string> = {
		date: 'Date',
		description: 'Description',
		debit: 'Debit',
		credit: 'Credit',
		reference: 'Reference'
	};

	async function handleFile(f: File) {
		file = f;
		await detectColumns();
	}

	async function detectColumns() {
		if (!file) return;
		importing = true;
		parseErrors = [];

		const isPdf = file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf';

		if (isPdf) {
			const formData = new FormData();
			formData.append('file', file);

			try {
				const res = await fetch('/import/pdf', { method: 'POST', body: formData });
				const data = await res.json();

				if (data.error) {
					parseErrors = [{ row: 0, message: data.error }];
					step = 'upload';
					importing = false;
					return;
				}

				csvColumns = data.columns || [];
				sampleRows = data.sampleRows || [];
				totalRows = data.totalRows || 0;
				columnMapping = { date: '', description: '', debit: '', credit: '', reference: '' };
				step = 'mapping';
			} catch {
				parseErrors = [{ row: 0, message: 'PDF extraction failed. Is Docling installed?' }];
				step = 'upload';
			}
			importing = false;
			return;
		}

		const formData = new FormData();
		formData.append('file', file);
		formData.append('bankProfile', profileName);

		const res = await fetch('/import', { method: 'POST', body: formData });
		const data = await res.json();

		csvColumns = data.columns || [];
		sampleRows = data.sampleRows || [];
		totalRows = data.totalRows || 0;

		if (data.autoMapping) {
			columnMapping = { ...columnMapping, ...data.autoMapping };
		}

		step = 'mapping';
		importing = false;
	}

	async function parseWithMapping() {
		if (!file) return;
		importing = true;
		parseErrors = [];
		const formData = new FormData();
		formData.append('file', file);
		formData.append('bankProfile', profileName);
		formData.append('mapping', JSON.stringify(columnMapping));

		const res = await fetch('/import', { method: 'POST', body: formData });
		const data = await res.json();
		transactions = data.transactions || [];
		duplicates = data.duplicates || 0;
		parseErrors = data.errors || [];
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
		const data = await res.json();

		if (data.error) {
			parseErrors = [{ row: 0, message: data.error }];
			importing = false;
			return;
		}

		result = data;
		step = 'done';
		importing = false;
	}

	function reset() {
		file = null;
		transactions = [];
		duplicates = 0;
		result = null;
		parseErrors = [];
		csvColumns = [];
		sampleRows = [];
		columnMapping = { date: '', description: '', debit: '', credit: '', reference: '' };
		step = 'upload';
	}

	function mappedColumns(): string[] {
		return Object.values(columnMapping).filter(Boolean);
	}

	function unmappedColumns(): string[] {
		const used = new Set(mappedColumns());
		return csvColumns.filter((c) => !used.has(c));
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
				<p class="text-xs text-[#868685] mt-1">Accepts CSV and PDF files</p>
				{#if importing}
					<p class="text-sm text-[#868685]">Reading file...</p>
				{/if}
			</div>
		</Card>
	{:else if step === 'mapping'}
		<Card title="Column Mapping">
			<p class="text-sm text-[#868685] mb-4">
				Detected {csvColumns.length} columns, {totalRows} rows. Map each field to the correct CSV column.
			</p>

			<div class="space-y-3 mb-6">
				{#each Object.entries(fieldLabels) as [field, label]}
					<div class="flex items-center gap-3">
						<label class="w-28 text-sm font-medium text-[#454745]">{label}</label>
						<select
							bind:value={columnMapping[field]}
							class="flex-1 rounded-[10px] border border-[rgba(14,15,12,0.12)] px-3 py-2 text-sm"
						>
							<option value="">-- skip --</option>
							{#each csvColumns as col}
								<option value={col}>{col}</option>
							{/each}
						</select>
						{#if columnMapping[field] && sampleRows.length > 0}
							<span class="text-xs text-[#868685] max-w-32 truncate">
								{sampleRows[0][columnMapping[field]] || '(empty)'}
							</span>
						{/if}
					</div>
				{/each}
			</div>

			{#if sampleRows.length > 0}
				<div class="border rounded-[10px] overflow-hidden">
					<div class="bg-[#f5f5f3] px-3 py-2 text-xs font-medium text-[#868685]">Preview (first 3 rows)</div>
					<div class="overflow-x-auto">
						<table class="w-full text-xs">
							<thead>
								<tr class="border-b text-left text-[#868685]">
									{#each csvColumns as col}
										<th class="px-3 py-1.5 font-medium {columnMapping.date === col || columnMapping.description === col || columnMapping.debit === col || columnMapping.credit === col || columnMapping.reference === col ? 'text-[#054d28]' : ''}">
										{col}
										</th>
									{/each}
								</tr>
							</thead>
							<tbody>
								{#each sampleRows.slice(0, 3) as row}
									<tr class="border-b border-[rgba(14,15,12,0.06)]">
										{#each csvColumns as col}
											<td class="px-3 py-1.5 text-[#454745] max-w-32 truncate">{row[col] || ''}</td>
										{/each}
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				</div>
			{/if}

			<div class="flex gap-3 mt-6">
				<Button
					onclick={parseWithMapping}
					disabled={importing || !columnMapping.date || !columnMapping.description}
				>
					Parse Transactions ({totalRows} rows)
				</Button>
				<Button variant="secondary" onclick={reset}>Cancel</Button>
			</div>
		</Card>
	{:else if step === 'preview'}
		<Card title="Preview">
			{#if parseErrors.length > 0}
				<div class="bg-[#fff3cd] rounded-full px-3 py-1 mb-4">
					<p class="text-sm text-[#856404]">
						{parseErrors.length} row(s) skipped:
					</p>
					<ul class="text-xs text-[#856404] mt-1 space-y-0.5">
						{#each parseErrors.slice(0, 5) as err}
							<li>Row {err.row}: {err.message}</li>
						{/each}
						{#if parseErrors.length > 5}
							<li>...and {parseErrors.length - 5} more</li>
						{/if}
					</ul>
				</div>
			{/if}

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
				<p class="text-[#054d28]">{result?.categorized || 0} transactions categorized by rules</p>
				{#if (result?.aiCategorized || 0) > 0}
					<p class="text-[#054d28]">{result.aiCategorized} transactions categorized by AI</p>
				{/if}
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
