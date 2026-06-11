<script lang="ts">
	import Dropzone from '$lib/components/dropzone/Dropzone.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import Card from '$lib/components/ui/Card.svelte';
	import { BANK_PROFILES } from '$lib/constants';
	import type { ImportRow, PdfTemplate } from '$lib/types';

	let file = $state<File | null>(null);
	let profileName = $state(BANK_PROFILES[0].name);
	let importing = $state(false);
	let step = $state<'upload' | 'template' | 'preview' | 'done'>('upload');
	let transactions = $state<ImportRow[]>([]);
	let duplicates = $state(0);
	let result = $state<{ categorized: number; aiCategorized: number; review: number } | null>(null);
	let parseErrors = $state<{ row: number; message: string }[]>([]);

	// PDF-specific state
	let isPdf = $state(false);
	let pdfPassword = $state('');
	let pdfTemplates = $state<PdfTemplate[]>([]);
	let selectedTemplateName = $state('');
	let templateName = $state('');
	let templateSaveMsg = $state('');
	let templateSource = $state('');

	// Grid preview state
	let csvColumns = $state<string[]>([]);
	let allExtractedRows = $state<Record<string, string>[]>([]);
	let sampleRows = $state<Record<string, string>[]>([]);
	let totalRows = $state(0);

	// Render output state
	let renderOutput = $state('');
	let matchedRows = $state(0);

	// CSV mapping state
	let columnMapping = $state<Record<string, string>>({
		date: '',
		description: '',
		debit: '',
		credit: '',
		amount: '',
		reference: ''
	});

	// Account & tags state
	let allAccounts = $state<string[]>([]);
	let selectedAccount = $state(BANK_PROFILES[0].account);
	let customTags = $state('');

	// Template placeholder (can't have {{}} in Svelte attribute directly)
	const templatePlaceholder = '{{#if (isDate ROW.A)}}\n  {{date ROW.A}} {{trim ROW.B}}\n    Expenses:Uncategorized    {{amount ROW.C}} INR\n    Assets:Bank:Account\n{{/if}}';
	let importStage = $state('');

	const fieldLabels: Record<string, string> = {
		date: 'Date',
		description: 'Description',
		debit: 'Debit (or negative amount)',
		credit: 'Credit (or positive amount)',
		amount: 'Single Amount column',
		reference: 'Reference'
	};

	// Filter accounts to only Assets/Liabilities (contra accounts)
	let contraAccounts = $derived(
		allAccounts.filter(a => a.startsWith('Assets:') || a.startsWith('Liabilities:')).sort()
	);

	// Update selected account and password when profile changes
	$effect(() => {
		if (isPdf) {
			const tmpl = pdfTemplates.find(t => t.name === selectedTemplateName);
			selectedAccount = tmpl?.account || 'Assets:Bank:Unknown';
			pdfPassword = tmpl?.password || '';
			customTags = tmpl?.tags || '';
			templateSource = tmpl?.template || templateSource;
		} else {
			const profile = BANK_PROFILES.find(p => p.name === profileName);
			selectedAccount = profile?.account || 'Assets:Bank:Unknown';
		}
	});

	async function loadAccounts() {
		try {
			const res = await fetch('/api/accounts');
			const data = await res.json();
			allAccounts = (data.accounts || data).map((a: any) => typeof a === 'string' ? a : a.name || a.account).sort();
		} catch {
			allAccounts = [];
		}
	}

	async function loadPdfTemplates() {
		try {
			const res = await fetch('/api/pdf-templates');
			pdfTemplates = await res.json();
		} catch {
			pdfTemplates = [];
		}
	}

	async function handleFile(f: File) {
		file = f;
		isPdf = f.name.toLowerCase().endsWith('.pdf');
		if (isPdf) {
			await loadPdfTemplates();
			if (pdfTemplates.length > 0) {
				selectedTemplateName = pdfTemplates[0].name;
			} else {
				selectedTemplateName = 'Custom';
			}
		}
		await detectColumns();
	}

	async function detectColumns() {
		if (!file) return;
		importing = true;
		parseErrors = [];

		const formData = new FormData();
		formData.append('file', file);
		if (isPdf) {
			formData.append('bankProfile', selectedTemplateName);
			if (pdfPassword) formData.append('password', pdfPassword);
		} else {
			formData.append('bankProfile', profileName);
		}

		const res = await fetch('/import', { method: 'POST', body: formData });
		const data = await res.json();

		if (data.error) {
			parseErrors = [{ row: 0, message: data.error }];
			importing = false;
			return;
		}

		if (isPdf) {
			csvColumns = data.columns || [];
			allExtractedRows = data.allRows || [];
			totalRows = data.totalRows || 0;
			templateSource = data.savedTemplate || '';
			step = 'template';
		} else {
			csvColumns = data.columns || [];
			sampleRows = data.sampleRows || [];
			totalRows = data.totalRows || 0;
			if (data.autoMapping) {
				columnMapping = { ...columnMapping, ...data.autoMapping };
			}
			step = 'template';
		}
		importing = false;
	}

	async function renderWithTemplate() {
		if (!file || !templateSource.trim()) return;
		importing = true;
		parseErrors = [];
		renderOutput = '';

		const formData = new FormData();
		formData.append('file', file);
		formData.append('bankProfile', selectedTemplateName);
		formData.append('account', selectedAccount);
		formData.append('template', templateSource);
		if (pdfPassword) formData.append('password', pdfPassword);

		const res = await fetch('/import', { method: 'POST', body: formData });
		const data = await res.json();

		if (data.error) {
			parseErrors = [{ row: 0, message: data.error }];
			importing = false;
			return;
		}

		transactions = data.transactions || [];
		duplicates = data.duplicates || 0;
		parseErrors = data.errors || [];
		renderOutput = data.renderOutput || '';
		matchedRows = data.matchedRows || 0;
		step = 'preview';
		importing = false;
	}

	async function parseCsvWithMapping() {
		if (!file) return;
		importing = true;
		parseErrors = [];
		const formData = new FormData();
		formData.append('file', file);
		formData.append('bankProfile', profileName);
		formData.append('account', selectedAccount);
		formData.append('mapping', JSON.stringify(columnMapping));

		const res = await fetch('/import', { method: 'POST', body: formData });
		const data = await res.json();

		if (data.error) {
			parseErrors = [{ row: 0, message: data.error }];
			importing = false;
			return;
		}

		transactions = data.transactions || [];
		duplicates = data.duplicates || 0;
		parseErrors = data.errors || [];
		step = 'preview';
		importing = false;
	}

	async function confirmImport() {
		importing = true;
		const profileForImport = isPdf ? selectedTemplateName : profileName;
		const res = await fetch('/import', {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ transactions, profileName: profileForImport, account: selectedAccount, tags: customTags })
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

	async function saveAsTemplate() {
		const template: PdfTemplate = {
			name: templateName.trim() || 'Untitled Template',
			password: pdfPassword,
			account: selectedAccount,
			template: templateSource,
			tags: customTags
		};

		try {
			// Try update first if editing existing
			let res;
			if (selectedTemplateName !== 'Custom' && selectedTemplateName === templateName.trim()) {
				res = await fetch('/api/pdf-templates', {
					method: 'PUT',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ name: selectedTemplateName, template })
				});
			} else {
				res = await fetch('/api/pdf-templates', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify(template)
				});
			}
			const data = await res.json();
			if (data.error) {
				templateSaveMsg = data.error;
			} else {
				templateSaveMsg = 'Template saved!';
				await loadPdfTemplates();
				selectedTemplateName = template.name;
			}
		} catch {
			templateSaveMsg = 'Failed to save template';
		}
		setTimeout(() => { templateSaveMsg = ''; }, 3000);
	}

	function reset() {
		file = null;
		transactions = [];
		duplicates = 0;
		result = null;
		parseErrors = [];
		csvColumns = [];
		allExtractedRows = [];
		sampleRows = [];
		columnMapping = { date: '', description: '', debit: '', credit: '', amount: '', reference: '' };
		isPdf = false;
		pdfPassword = '';
		templateSource = '';
		renderOutput = '';
		matchedRows = 0;
		templateSaveMsg = '';
		step = 'upload';
	}

	function parsedTags(): string[] {
		return customTags.trim().split(/\s+/).filter(Boolean).map(t => t.startsWith('#') ? t : '#' + t);
	}

	$effect(() => {
		loadAccounts();
	});
</script>

<div class="space-y-6">
	<h1 class="text-3xl font-black" style="font-feature-settings: 'calt'">Import Transactions</h1>

	{#if step === 'upload'}
		<Card>
			<div class="space-y-4">
				{#if isPdf}
					<div>
						<label for="pdf-template" class="text-sm font-medium text-[#454745]">PDF Template</label>
						<p class="text-xs text-[#868685] mb-1">Saved Handlebars templates for known bank statement formats</p>
						<select
							id="pdf-template"
							bind:value={selectedTemplateName}
							class="mt-1 block w-full rounded-[10px] border border-[rgba(14,15,12,0.12)] px-4 py-2"
						>
							{#each pdfTemplates as tmpl}
								<option value={tmpl.name}>{tmpl.name}</option>
							{/each}
							<option value="Custom">Custom</option>
						</select>
					</div>

					<div>
						<label for="pdf-password" class="text-sm font-medium text-[#454745]">PDF Password</label>
						<p class="text-xs text-[#868685] mb-1">Leave empty if the PDF is not password-protected</p>
						<input
							id="pdf-password"
							type="password"
							bind:value={pdfPassword}
							placeholder="Optional"
							class="mt-1 block w-full rounded-[10px] border border-[rgba(14,15,12,0.12)] px-4 py-2 text-sm"
						/>
					</div>
				{:else}
					<div>
						<label for="bank-profile" class="text-sm font-medium text-[#454745]">Bank Profile</label>
						<p class="text-xs text-[#868685] mb-1">Pre-configured column mappings for common bank statements</p>
						<select
							id="bank-profile"
							bind:value={profileName}
							class="mt-1 block w-full rounded-[10px] border border-[rgba(14,15,12,0.12)] px-4 py-2"
						>
							{#each BANK_PROFILES as profile}
								<option value={profile.name}>{profile.name}</option>
							{/each}
						</select>
					</div>
				{/if}

				<div>
					<label for="contra-account" class="text-sm font-medium text-[#454745]">Contra Account</label>
					<p class="text-xs text-[#868685] mb-1">The bank or credit card account these transactions belong to</p>
					<select
						id="contra-account"
						bind:value={selectedAccount}
						class="mt-1 block w-full rounded-[10px] border border-[rgba(14,15,12,0.12)] px-4 py-2"
					>
						{#each contraAccounts as acc}
							<option value={acc}>{acc}</option>
						{/each}
						{#if !contraAccounts.includes(selectedAccount)}
							<option value=Assets:Bank:Account selected>{selectedAccount}</option>
						{/if}
					</select>
				</div>

				<div>
					<label for="custom-tags" class="text-sm font-medium text-[#454745]">Tags (optional)</label>
					<p class="text-xs text-[#868685] mb-1">Applied to all transactions in this import</p>
					<input
						id="custom-tags"
						type="text"
						bind:value={customTags}
						placeholder="#personal #trip-goa"
						class="mt-1 block w-full rounded-[10px] border border-[rgba(14,15,12,0.12)] px-4 py-2 text-sm"
					/>
				</div>

				<Dropzone ondrop={handleFile} />
				<p class="text-xs text-[#868685] mt-1">Accepts CSV and PDF files</p>
				{#if importing}
					<p class="text-sm text-[#868685]">Reading file...</p>
				{/if}
				{#if parseErrors.length > 0 && step === 'upload'}
					<div class="bg-red-50 rounded-[10px] px-4 py-2 mt-2">
						{#each parseErrors as err}
							<p class="text-sm text-red-700">{err.message}</p>
						{/each}
					</div>
				{/if}
			</div>
		</Card>

	{:else if step === 'template'}
		{#if isPdf}
			<Card title="PDF Grid Preview & Template">
				<p class="text-sm text-[#868685] mb-4">
					Extracted {totalRows} rows with {csvColumns.length} columns (A–{csvColumns[csvColumns.length - 1] || '?'}).
					Write a Handlebars template to extract transactions.
				</p>

				<!-- Full grid preview -->
				<div class="border rounded-[10px] overflow-hidden mb-6">
					<div class="bg-[#f5f5f3] px-3 py-2 text-xs font-medium text-[#868685] flex justify-between items-center">
						<span>Extracted Data — All {totalRows} Rows</span>
						<span class="text-[#054d28]">{csvColumns.length} columns</span>
					</div>
					<div class="overflow-auto" style="max-height: 400px;">
						<table class="w-full text-xs">
							<thead class="sticky top-0 bg-white z-10">
								<tr class="border-b text-left text-[#868685]">
									<th class="px-2 py-1.5 font-medium text-[#868685] bg-[#f5f5f3] sticky left-0 z-20">#</th>
									{#each csvColumns as col}
										<th class="px-2 py-1.5 font-medium bg-[#f5f5f3]">{col}</th>
									{/each}
								</tr>
							</thead>
							<tbody>
								{#each allExtractedRows as row, idx}
									<tr class="border-b border-[rgba(14,15,12,0.06)] hover:bg-[rgba(159,232,112,0.05)]">
										<td class="px-2 py-1 text-[#868685] bg-[#f5f5f3] sticky left-0 text-xs">{idx + 1}</td>
										{#each csvColumns as col}
											<td class="px-2 py-1 text-[#454745] max-w-40 truncate" title={row[col] || ''}>
												{row[col] || ''}
											</td>
										{/each}
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				</div>

				<!-- Template editor -->
				<div class="mb-4">
					<label for="hbs-template" class="text-sm font-medium text-[#454745] mb-1 block">
						Handlebars Template
					</label>
					<p class="text-xs text-[#868685] mb-2">
						Use <code class="bg-[#f5f5f3] px-1 rounded">ROW.A</code>, <code class="bg-[#f5f5f3] px-1 rounded">ROW.B</code> etc. to access columns.
						Helpers: <code>isDate</code>, <code>date</code>, <code>amount</code>, <code>textRange</code>, <code>regexpMatch</code>, <code>eq</code>, <code>ne</code>, <code>trim</code>
					</p>
					<textarea
						id="hbs-template"
						bind:value={templateSource}
						rows="12"
						class="w-full rounded-[10px] border border-[rgba(14,15,12,0.12)] px-4 py-3 text-sm font-mono bg-[#fafafa] resize-y"
						placeholder={templatePlaceholder}
					></textarea>
				</div>

				<!-- Template selector -->
				<div class="flex gap-3 items-end mb-4">
					<div class="flex-1">
						<label for="template-select" class="text-xs text-[#868685]">Load Template</label>
						<select
							id="template-select"
							bind:value={selectedTemplateName}
							class="mt-0.5 block w-full rounded-[10px] border border-[rgba(14,15,12,0.12)] px-3 py-2 text-sm"
						>
							<option value="Custom">Custom (write your own)</option>
							{#each pdfTemplates as tmpl}
								<option value={tmpl.name}>{tmpl.name}</option>
							{/each}
						</select>
					</div>
				</div>

				<div class="flex gap-3">
					<Button
						onclick={renderWithTemplate}
						disabled={importing || !templateSource.trim()}
					>
						Render Template ({totalRows} rows)
					</Button>
					<Button variant="secondary" onclick={reset}>Cancel</Button>
				</div>

				<!-- Save template -->
				<div class="mt-4 p-4 border rounded-[10px] bg-[#f5f5f3] space-y-3">
					<h3 class="text-sm font-medium text-[#454745]">Save Template</h3>
					<div class="flex gap-2 items-end">
						<div class="flex-1">
							<label for="template-name" class="text-xs text-[#868685]">Template Name</label>
							<input
								id="template-name"
								type="text"
								bind:value={templateName}
								placeholder="My Bank Statement"
								class="mt-0.5 block w-full rounded-[10px] border border-[rgba(14,15,12,0.12)] px-3 py-1.5 text-sm"
							/>
						</div>
						<Button onclick={saveAsTemplate} disabled={!templateName.trim() || !templateSource.trim()}>Save</Button>
					</div>
					{#if templateSaveMsg}
						<p class="text-xs {templateSaveMsg.includes('saved') ? 'text-[#054d28]' : 'text-red-700'}">{templateSaveMsg}</p>
					{/if}
				</div>
			</Card>
		{:else}
			<!-- CSV column mapping (unchanged) -->
			<Card title="Column Mapping">
				<p class="text-sm text-[#868685] mb-4">
					Detected {csvColumns.length} columns, {totalRows} rows. Map each field to the correct CSV column.
				</p>

				<div class="space-y-3 mb-6">
					{#each Object.entries(fieldLabels) as [field, label]}
						<div class="flex items-center gap-3">
							<label for="map-{field}" class="w-28 text-sm font-medium text-[#454745]">{label}</label>
							<select
								bind:value={columnMapping[field]}
								id="map-{field}"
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
											<th class="px-3 py-1.5 font-medium {columnMapping.date === col || columnMapping.description === col || columnMapping.debit === col || columnMapping.credit === col || columnMapping.amount === col || columnMapping.reference === col ? 'text-[#054d28]' : ''}">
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
						onclick={parseCsvWithMapping}
						disabled={importing || !columnMapping.date || !columnMapping.description}
					>
						Parse Transactions ({totalRows} rows)
					</Button>
					<Button variant="secondary" onclick={reset}>Cancel</Button>
				</div>
			</Card>
		{/if}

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

			{#if matchedRows > 0}
				<p class="text-sm text-[#054d28] mb-2">
					Template matched {matchedRows} row(s) → {transactions.length} transaction(s) parsed
				</p>
			{/if}

			<div class="flex flex-wrap gap-4 text-sm text-[#454745] mb-4">
				<span>Account: <strong>Assets:Bank:Account</strong></span>
				{#if parsedTags().length > 0}
					<span>Tags:
						{#each parsedTags() as tag}
							<span class="inline-block rounded-full bg-[rgba(159,232,112,0.15)] px-2 py-0.5 mr-1">{tag}</span>
						{/each}
					</span>
				{/if}
			</div>

			<p class="text-sm text-[#454745] mb-4">{transactions.length} new transactions found</p>

			<!-- Rendered output (for debugging) -->
			{#if renderOutput}
				<details class="mb-4">
					<summary class="text-xs text-[#868685] cursor-pointer">View rendered template output</summary>
					<pre class="mt-2 p-3 bg-[#f5f5f3] rounded-[10px] text-xs font-mono overflow-auto max-h-48">{renderOutput}</pre>
				</details>
			{/if}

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
						{#each transactions.slice(0, 50) as row}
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
				{#if transactions.length > 50}
					<p class="text-sm text-[#868685] mt-2">...and {transactions.length - 50} more</p>
				{/if}
			</div>

			<div class="flex gap-3 mt-6">
				<Button variant="secondary" onclick={() => { step = 'template'; }}>← Edit Template</Button>
				<div class="flex-1"></div>
				{#if importing}
					<div class="space-y-3">
						<p class="text-sm text-[#454745]">Importing {transactions.length} transactions...</p>
						<div class="w-full bg-[#e8ebe6] rounded-full h-2 overflow-hidden">
							<div class="h-full bg-[#9fe870] rounded-full animate-progress"></div>
						</div>
					</div>
				{:else}
					<Button onclick={confirmImport}>
						Confirm Import ({transactions.length})
					</Button>
					<Button variant="secondary" onclick={reset}>Cancel</Button>
				{/if}
			</div>
		</Card>

	{:else if step === 'done'}
		<Card title="Import Complete">
			<div class="space-y-2">
				<p class="text-[#054d28]">{result?.categorized || 0} transactions categorized by rules</p>
				{#if (result?.aiCategorized || 0) > 0}
					<p class="text-[#054d28]">{result!.aiCategorized} transactions categorized by AI</p>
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

<style>
	@keyframes progress {
		0% { width: 0%; }
		20% { width: 30%; }
		50% { width: 60%; }
		80% { width: 85%; }
		100% { width: 95%; }
	}
	.animate-progress {
		animation: progress 8s ease-out forwards;
	}
</style>
