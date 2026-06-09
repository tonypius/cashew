# PDF Import Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extend the CSV import pipeline to accept PDF bank statements using `pdf-parse` for text extraction and a regex-based row parser, with reusable templates stored server-side.

**Architecture:** A new `pdf-extract.ts` module converts PDF text into the same tabular shape that PapaParse produces for CSV. The existing import wizard gains PDF awareness (template selector, password field, column-index mapping). Templates are persisted in `data/pdf-templates.json` via a CRUD API. All downstream logic (duplicate detection, categorization, ledger writing) is unchanged.

**Tech Stack:** pdf-parse (npm), SvelteKit API routes, existing vitest setup

---

## File Structure

| Action | File | Responsibility |
|--------|------|----------------|
| Create | `src/lib/server/pdf-extract.ts` | Extract text from PDF, parse into tabular rows |
| Create | `src/lib/server/pdf-templates.ts` | Read/write `data/pdf-templates.json` |
| Create | `src/routes/api/pdf-templates/+server.ts` | CRUD API for templates |
| Modify | `src/lib/types.ts` | Add `PdfTemplate` interface |
| Modify | `src/lib/server/paths.ts` | Add `PDF_TEMPLATES_FILE` constant |
| Modify | `src/routes/import/+server.ts` | Detect PDF vs CSV, route to pdf-extract |
| Modify | `src/routes/import/+page.svelte` | PDF-aware upload, template selector, password field, index-based column mapping |
| Modify | `src/lib/components/dropzone/Dropzone.svelte` | Already accepts `.pdf` — no change needed |
| Modify | `package.json` | Add `pdf-parse` dependency |

---

### Task 1: Install pdf-parse dependency

**Files:**
- Modify: `package.json`

- [ ] **Step 1: Install pdf-parse**

```bash
cd /home/ubuntu/cashew && npm install pdf-parse
```

- [ ] **Step 2: Verify install**

```bash
cd /home/ubuntu/cashew && node -e "const p = require('pdf-parse'); console.log('pdf-parse loaded:', typeof p)"
```

Expected: `pdf-parse loaded: function`

- [ ] **Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: add pdf-parse dependency"
```

---

### Task 2: Add PdfTemplate type and paths constant

**Files:**
- Modify: `src/lib/types.ts`
- Modify: `src/lib/server/paths.ts`

- [ ] **Step 1: Add PdfTemplate interface to `src/lib/types.ts`**

Append after the existing `StatsResult` interface:

```typescript
export interface PdfTemplate {
	name: string;
	password: string;
	account: string;
	columnMapping: {
		date: number;
		description: number;
		debit: number;
		credit: number;
		reference: number;
	};
	dateFormat: string;
	skipRows: number;
	tags: string;
}
```

- [ ] **Step 2: Add PDF_TEMPLATES_FILE to `src/lib/server/paths.ts`**

Add after the `RULES_FILE` line:

```typescript
export const PDF_TEMPLATES_FILE = join(DATA_DIR, 'pdf-templates.json');
```

- [ ] **Step 3: Commit**

```bash
git add src/lib/types.ts src/lib/server/paths.ts
git commit -m "feat: add PdfTemplate type and paths constant"
```

---

### Task 3: Create pdf-templates.ts (read/write templates)

**Files:**
- Create: `src/lib/server/pdf-templates.ts`

This module handles loading and saving the `data/pdf-templates.json` file.

- [ ] **Step 1: Create `src/lib/server/pdf-templates.ts`**

```typescript
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { PDF_TEMPLATES_FILE } from './paths';
import type { PdfTemplate } from '$lib/types';

const DEFAULT_TEMPLATES: PdfTemplate[] = [];

export function loadTemplates(): PdfTemplate[] {
	if (!existsSync(PDF_TEMPLATES_FILE)) {
		writeFileSync(PDF_TEMPLATES_FILE, JSON.stringify(DEFAULT_TEMPLATES, null, 2));
		return [...DEFAULT_TEMPLATES];
	}
	try {
		const raw = readFileSync(PDF_TEMPLATES_FILE, 'utf-8');
		return JSON.parse(raw);
	} catch {
		return [];
	}
}

export function saveTemplates(templates: PdfTemplate[]): void {
	writeFileSync(PDF_TEMPLATES_FILE, JSON.stringify(templates, null, 2));
}

export function getTemplate(name: string): PdfTemplate | undefined {
	return loadTemplates().find(t => t.name === name);
}

export function addTemplate(template: PdfTemplate): boolean {
	const templates = loadTemplates();
	if (templates.find(t => t.name === template.name)) return false;
	templates.push(template);
	saveTemplates(templates);
	return true;
}

export function updateTemplate(name: string, template: PdfTemplate): boolean {
	const templates = loadTemplates();
	const idx = templates.findIndex(t => t.name === name);
	if (idx === -1) return false;
	templates[idx] = template;
	saveTemplates(templates);
	return true;
}

export function deleteTemplate(name: string): boolean {
	const templates = loadTemplates();
	const idx = templates.findIndex(t => t.name === name);
	if (idx === -1) return false;
	templates.splice(idx, 1);
	saveTemplates(templates);
	return true;
}
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/server/pdf-templates.ts
git commit -m "feat: add pdf-templates CRUD module"
```

---

### Task 4: Create PDF templates API endpoint

**Files:**
- Create: `src/routes/api/pdf-templates/+server.ts`

- [ ] **Step 1: Create `src/routes/api/pdf-templates/+server.ts`**

```typescript
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { loadTemplates, addTemplate, updateTemplate, deleteTemplate } from '$lib/server/pdf-templates';
import type { PdfTemplate } from '$lib/types';

export const GET: RequestHandler = async () => {
	return json(loadTemplates());
};

export const POST: RequestHandler = async ({ request }) => {
	const template = await request.json() as PdfTemplate;
	if (!template.name) {
		return json({ error: 'Template name is required' }, { status: 400 });
	}
	const ok = addTemplate(template);
	if (!ok) {
		return json({ error: 'Template with this name already exists' }, { status: 409 });
	}
	return json({ success: true });
};

export const PUT: RequestHandler = async ({ request }) => {
	const { name, template } = await request.json() as { name: string; template: PdfTemplate };
	if (!name || !template) {
		return json({ error: 'Name and template are required' }, { status: 400 });
	}
	const ok = updateTemplate(name, template);
	if (!ok) {
		return json({ error: 'Template not found' }, { status: 404 });
	}
	return json({ success: true });
};

export const DELETE: RequestHandler = async ({ request }) => {
	const { name } = await request.json() as { name: string };
	if (!name) {
		return json({ error: 'Name is required' }, { status: 400 });
	}
	const ok = deleteTemplate(name);
	if (!ok) {
		return json({ error: 'Template not found' }, { status: 404 });
	}
	return json({ success: true });
};
```

- [ ] **Step 2: Commit**

```bash
git add src/routes/api/pdf-templates/+server.ts
git commit -m "feat: add PDF templates CRUD API endpoint"
```

---

### Task 5: Create pdf-extract.ts (PDF text extraction + row parsing)

**Files:**
- Create: `src/lib/server/pdf-extract.ts`

This is the core module. It takes a PDF buffer + optional password, extracts text, detects transaction rows by date pattern, and splits into columns using whitespace delimiters.

- [ ] **Step 1: Create `src/lib/server/pdf-extract.ts`**

```typescript
import pdf from 'pdf-parse';

export interface PdfExtractResult {
	columns: string[];
	rows: string[][];
	totalRows: number;
	error?: string;
}

/**
 * Extract tabular data from a PDF bank statement.
 * Detects rows starting with date patterns and splits by consecutive whitespace.
 */
export async function extractPdfTable(
	buffer: Buffer,
	password?: string
): Promise<PdfExtractResult> {
	let pdfText: string;
	try {
		const options: Record<string, string> = {};
		if (password) options.password = password;
		const data = await pdf(buffer, options);
		pdfText = data.text;
	} catch (e: any) {
		const msg = String(e?.message || e);
		if (msg.includes('password') || msg.includes('encrypted') || msg.includes('Password')) {
			return { columns: [], rows: [], totalRows: 0, error: 'PDF is password-protected. Please provide the correct password.' };
		}
		return { columns: [], rows: [], totalRows: 0, error: 'Failed to read PDF file: ' + msg };
	}

	// Split into lines and clean up
	const lines = pdfText
		.split(/\r?\n/)
		.map(l => l.trim())
		.filter(Boolean);

	// Detect transaction rows: lines starting with a date pattern
	// Supports: DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY, DD/MM/YY, DD-Mon-YYYY
	const datePattern = /^\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}/;

	const rows: string[][] = [];
	for (const line of lines) {
		if (datePattern.test(line)) {
			// Split by 2+ consecutive spaces (preserves single-space description text)
			const cols = line.split(/\s{2,}/).map(c => c.trim()).filter(Boolean);
			if (cols.length >= 2) {
				rows.push(cols);
			}
		}
	}

	if (rows.length === 0) {
		return { columns: [], rows: [], totalRows: 0, error: 'No transaction rows detected. The PDF may use an unsupported layout.' };
	}

	// Determine max column count
	const maxCols = Math.max(...rows.map(r => r.length));
	const columns = Array.from({ length: maxCols }, (_, i) => `Column ${i + 1}`);

	return { columns, rows, totalRows: rows.length };
}
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/server/pdf-extract.ts
git commit -m "feat: add PDF text extraction and table parsing"
```

---

### Task 6: Modify import server to handle PDF files

**Files:**
- Modify: `src/routes/import/+server.ts`

The POST handler currently uses PapaParse for everything. We add PDF detection and route to `extractPdfTable` when the file is a PDF. The response shape stays the same (`columns`, `sampleRows`, `autoMapping`, `totalRows` for preview mode; `transactions`, `duplicates`, `errors` for parse mode).

- [ ] **Step 1: Add imports at the top of `src/routes/import/+server.ts`**

Add these imports alongside the existing ones:

```typescript
import { extractPdfTable } from '$lib/server/pdf-extract';
import { loadTemplates } from '$lib/server/pdf-templates';
```

- [ ] **Step 2: Add PDF preview handler inside POST, before the existing CSV preview block**

Insert a PDF detection block right after the `if (!file)` check and before the `// If no mapping provided` comment (around line 56). The existing CSV logic stays untouched — this adds a parallel path:

Replace the line:
```typescript
const csvContent = await file.text();
```

With:
```typescript
const fileName = file.name.toLowerCase();
const isPdf = fileName.endsWith('.pdf');
```

Then wrap the remaining existing code in an `if (!isPdf) { ... }` block and add an `else` block for PDF handling. The complete restructured POST handler body from line 43:

```typescript
export const POST: RequestHandler = async ({ request }) => {
	const formData = await request.formData();
	const file = formData.get('file') as File;
	const profileName = formData.get('bankProfile') as string;
	const mappingRaw = formData.get('mapping') as string | null;
	const accountOverride = formData.get('account') as string | null;
	const pdfPassword = formData.get('password') as string | null;

	if (!file) {
		return json({ error: 'Missing file' }, { status: 400 });
	}

	const fileName = file.name.toLowerCase();
	const isPdf = fileName.endsWith('.pdf');

	// ===== PDF PATH =====
	if (isPdf) {
		const buffer = Buffer.from(await file.arrayBuffer());
		const extractResult = await extractPdfTable(buffer, pdfPassword || undefined);

		if (extractResult.error) {
			return json({ error: extractResult.error }, { status: 400 });
		}

		// No mapping — return preview
		if (!mappingRaw) {
			// Build sampleRows from rows (for PDF, rows are string arrays, need to convert to objects)
			const sampleRows = extractResult.rows.slice(0, 5).map(row => {
				const obj: Record<string, string> = {};
				extractResult.columns.forEach((col, i) => {
					obj[col] = row[i] || '';
				});
				return obj;
			});

			// Auto-detect mapping from PDF template
			let autoMapping: Record<string, string> | null = null;
			if (profileName) {
				const templates = loadTemplates();
				const template = templates.find(t => t.name === profileName);
				if (template) {
					autoMapping = {};
					const mappingEntries: [string, number][] = [
						['date', template.columnMapping.date],
						['description', template.columnMapping.description],
						['debit', template.columnMapping.debit],
						['credit', template.columnMapping.credit],
						['reference', template.columnMapping.reference],
					];
					for (const [field, idx] of mappingEntries) {
						if (idx >= 0 && idx < extractResult.columns.length) {
							autoMapping[field] = extractResult.columns[idx];
						}
					}
				}
			}

			return json({
				columns: extractResult.columns,
				sampleRows,
				autoMapping,
				totalRows: extractResult.totalRows,
				isPdf: true
			});
		}

		// Mapping provided — parse into ImportRow[]
		const mapping = JSON.parse(mappingRaw) as Record<string, string>;
		const templates = loadTemplates();
		const template = templates.find(t => t.name === profileName);
		const account = accountOverride || template?.account || 'Assets:Bank:Unknown';

		const toPaisa = (v: string | undefined) => {
			if (!v || v.trim() === '') return undefined;
			const num = parseFloat(v.replace(/,/g, ''));
			return isNaN(num) ? undefined : Math.round(num * 100);
		};

		const errors: { row: number; message: string }[] = [];
		const transactions: ImportRow[] = [];

		// Build column name → index lookup
		const colIndex = new Map(extractResult.columns.map((col, i) => [col, i]));

		extractResult.rows.forEach((row, idx) => {
			try {
				const dateRaw = mapping.date ? row[colIndex.get(mapping.date) ?? -1]?.trim() : undefined;
				const payee = mapping.description ? row[colIndex.get(mapping.description) ?? -1]?.trim() : undefined;

				if (!dateRaw || !payee) {
					if (dateRaw || payee) {
						errors.push({ row: idx + 1, message: 'Missing date or description' });
					}
					return;
				}

				// Parse date — same logic as CSV path
				const MONTHS: Record<string, string> = {
					jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
					jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12'
				};
				let date = dateRaw;
				if (/^\d{4}-\d{2}-\d{2}$/.test(dateRaw)) {
					date = dateRaw;
				} else {
					const parts = dateRaw.split(/[\/\-\.]/);
					if (parts.length === 3) {
						const [p0, p1, p2] = parts;
						if (p2.length === 4) {
							const mm = MONTHS[p1.toLowerCase().substring(0, 3)] || p1.padStart(2, '0');
							date = `${p2}-${mm}-${p0.padStart(2, '0')}`;
						} else if (p0.length === 4) {
							date = `${p0}-${p1.padStart(2, '0')}-${p2.padStart(2, '0')}`;
						}
					}
				}

				let debit = toPaisa(mapping.debit ? row[colIndex.get(mapping.debit) ?? -1] : undefined);
				let credit = toPaisa(mapping.credit ? row[colIndex.get(mapping.credit) ?? -1] : undefined);

				// Single amount column: positive = credit, negative = debit
				if (!debit && !credit && mapping.amount) {
					const amountVal = toPaisa(row[colIndex.get(mapping.amount) ?? -1]);
					if (amountVal != null) {
						if (amountVal < 0) {
							debit = Math.abs(amountVal);
						} else {
							credit = amountVal;
						}
					}
				}

				if (!debit && !credit) {
					errors.push({ row: idx + 1, message: 'No amount found' });
					return;
				}

				// Build raw object from row
				const raw: Record<string, string> = {};
				extractResult.columns.forEach((col, i) => {
					raw[col] = row[i] || '';
				});

				transactions.push({
					date,
					payee,
					debit,
					credit,
					reference: mapping.reference ? row[colIndex.get(mapping.reference) ?? -1]?.trim() : undefined,
					raw
				});
			} catch (e) {
				errors.push({ row: idx + 1, message: String(e) });
			}
		});

		// Duplicate detection (same as CSV)
		const { db } = getAppState();
		const existingHashes = new Set(
			(db.prepare('SELECT hash FROM transactions WHERE hash IS NOT NULL').all() as any[]).map(
				(r) => r.hash
			)
		);

		const newTransactions = transactions.filter((row) => {
			const amount = row.debit || row.credit || 0;
			const hash = computeHash(row.date, amount, row.payee, account);
			return !existingHashes.has(hash);
		});

		return json({
			transactions: newTransactions,
			duplicates: transactions.length - newTransactions.length,
			errors: errors.length > 0 ? errors : undefined,
			profile: profileName
		});
	}

	// ===== CSV PATH (existing, unchanged) =====
	const csvContent = await file.text();

	// If no mapping provided, return raw column preview
	if (!mappingRaw) {
		const parseResult = Papa.parse(csvContent, {
			header: true,
			skipEmptyLines: true,
			transformHeader: (h: string) => h.trim()
		});

		const columns = parseResult.meta.fields || [];
		const sampleRows = parseResult.data.slice(0, 5);

		// Auto-detect mapping from bank profile
		let autoMapping: Record<string, string> | null = null;
		if (profileName) {
			const profile = BANK_PROFILES.find((p) => p.name === profileName);
			if (profile) {
				autoMapping = {};
				const profileKeys: [string, string][] = [
					['dateColumn', 'date'],
					['descriptionColumn', 'description'],
					['debitColumn', 'debit'],
					['creditColumn', 'credit']
				];
				if (profile.referenceColumn) {
					profileKeys.push(['referenceColumn', 'reference']);
				}
				for (const [profileKey, fieldRole] of profileKeys) {
					const colName = (profile as any)[profileKey] as string;
					if (colName && columns.includes(colName)) {
						autoMapping![fieldRole] = colName;
					}
				}
			}
		}

		return json({
			columns,
			sampleRows,
			autoMapping,
			totalRows: parseResult.data.length
		});
	}

	// Mapping provided — parse with custom mapping (existing CSV logic verbatim)
	const mapping = JSON.parse(mappingRaw) as Record<string, string>;
	const profile = BANK_PROFILES.find((p) => p.name === profileName);
	const account = accountOverride || profile?.account || 'Assets:Bank:Unknown';

	const parseResult = Papa.parse(csvContent, {
		header: true,
		skipEmptyLines: true,
		transformHeader: (h: string) => h.trim()
	});

	const toPaisa = (v: string | undefined) => {
		if (!v || v.trim() === '') return undefined;
		const num = parseFloat(v.replace(/,/g, ''));
		return isNaN(num) ? undefined : Math.round(num * 100);
	};

	const errors: { row: number; message: string }[] = [];
	const transactions: ImportRow[] = [];

	parseResult.data.forEach((row: any, idx: number) => {
		try {
			const dateRaw = mapping.date ? row[mapping.date]?.trim() : undefined;
			const payee = mapping.description ? row[mapping.description]?.trim() : undefined;

			if (!dateRaw || !payee) {
				if (dateRaw || payee) {
					errors.push({ row: idx + 1, message: 'Missing date or description' });
				}
				return;
			}

				// Parse date: handle DD/MM/YYYY, DD/Mon/YYYY, YYYY-MM-DD, YYYY/MM/DD
				const MONTHS: Record<string, string> = {
					jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
					jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12'
				};
				let date = dateRaw;
				if (/^\d{4}-\d{2}-\d{2}$/.test(dateRaw)) {
					date = dateRaw;
				} else {
					const parts = dateRaw.split(/[\/\-]/);
					if (parts.length === 3) {
						const [p0, p1, p2] = parts;
						if (p2.length === 4) {
							// DD/MM/YYYY or DD/Mon/YYYY
							const mm = MONTHS[p1.toLowerCase().substring(0, 3)] || p1.padStart(2, '0');
							date = `${p2}-${mm}-${p0.padStart(2, '0')}`;
						} else if (p0.length === 4) {
							// YYYY/MM/DD or YYYY-MM-DD
							date = `${p0}-${p1.padStart(2, '0')}-${p2.padStart(2, '0')}`;
						}
					}
				}

			let debit = toPaisa(mapping.debit ? row[mapping.debit] : undefined);
			let credit = toPaisa(mapping.credit ? row[mapping.credit] : undefined);

			// Single amount column: positive = credit, negative = debit
			if (!debit && !credit && mapping.amount) {
				const amountVal = toPaisa(row[mapping.amount]);
				if (amountVal != null) {
					if (amountVal < 0) {
						debit = Math.abs(amountVal);
					} else {
						credit = amountVal;
					}
				}
			}

			if (!debit && !credit) {
				errors.push({ row: idx + 1, message: 'No amount found' });
				return;
			}

			transactions.push({
				date,
				payee,
				debit,
				credit,
				reference: mapping.reference ? row[mapping.reference]?.trim() : undefined,
				raw: row
			});
		} catch (e) {
			errors.push({ row: idx + 1, message: String(e) });
		}
	});

	// Duplicate detection
	const { db } = getAppState();
	const existingHashes = new Set(
		(db.prepare('SELECT hash FROM transactions WHERE hash IS NOT NULL').all() as any[]).map(
			(r) => r.hash
		)
	);

	const newTransactions = transactions.filter((row) => {
		const amount = row.debit || row.credit || 0;
		const hash = computeHash(row.date, amount, row.payee, account);
		return !existingHashes.has(hash);
	});

	return json({
		transactions: newTransactions,
		duplicates: transactions.length - newTransactions.length,
		errors: errors.length > 0 ? errors : undefined,
		profile: profileName
	});
};
```

- [ ] **Step 3: Commit**

```bash
git add src/routes/import/+server.ts
git commit -m "feat: add PDF import path to import server handler"
```

---

### Task 7: Update import page UI for PDF support

**Files:**
- Modify: `src/routes/import/+page.svelte`

This is the largest change. The upload step gains PDF awareness (template selector, password field, file type detection). The column mapping step works for both CSV and PDF. A "Save as Template" button appears when working with a PDF.

- [ ] **Step 1: Update the `<script>` section of `src/routes/import/+page.svelte`**

Replace the entire `<script lang="ts">` block with:

```svelte
<script lang="ts">
	import Dropzone from '$lib/components/dropzone/Dropzone.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import Card from '$lib/components/ui/Card.svelte';
	import { BANK_PROFILES } from '$lib/constants';
	import type { ImportRow, PdfTemplate } from '$lib/types';

	let file = $state<File | null>(null);
	let profileName = $state(BANK_PROFILES[0].name);
	let importing = $state(false);
	let step = $state<'upload' | 'mapping' | 'preview' | 'done'>('upload');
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
	let templateModalOpen = $state(false);
	let editingTemplate = $state<PdfTemplate | null>(null);
	let templateSaveMsg = $state('');

	// Column mapping state
	let csvColumns = $state<string[]>([]);
	let sampleRows = $state<Record<string, string>[]>([]);
	let totalRows = $state(0);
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

	// Available profiles: CSV bank profiles OR PDF templates depending on mode
	let availableProfiles = $derived(
		isPdf
			? [{ name: 'Custom', account: 'Assets:Bank:Unknown' }, ...pdfTemplates]
			: BANK_PROFILES
	);

	// Update selected account when profile changes
	$effect(() => {
		if (isPdf) {
			const tmpl = pdfTemplates.find(t => t.name === selectedTemplateName);
			selectedAccount = tmpl?.account || 'Assets:Bank:Unknown';
			pdfPassword = tmpl?.password || '';
			customTags = tmpl?.tags || '';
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

		csvColumns = data.columns || [];
		sampleRows = data.sampleRows || [];
		totalRows = data.totalRows || 0;
		isPdf = data.isPdf || isPdf;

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
		if (isPdf) {
			formData.append('bankProfile', selectedTemplateName);
			formData.append('account', selectedAccount);
			if (pdfPassword) formData.append('password', pdfPassword);
		} else {
			formData.append('bankProfile', profileName);
			formData.append('account', selectedAccount);
		}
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
		const colIndex = (colName: string) => {
			const idx = csvColumns.indexOf(colName);
			return idx >= 0 ? idx : -1;
		};

		const template: PdfTemplate = {
			name: templateName.trim() || 'Untitled Template',
			password: pdfPassword,
			account: selectedAccount,
			columnMapping: {
				date: colIndex(columnMapping.date),
				description: colIndex(columnMapping.description),
				debit: colIndex(columnMapping.debit),
				credit: colIndex(columnMapping.credit),
				reference: colIndex(columnMapping.reference),
			},
			dateFormat: 'dd/MM/yyyy',
			skipRows: 0,
			tags: customTags
		};

		try {
			const res = await fetch('/api/pdf-templates', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(template)
			});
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
		sampleRows = [];
		columnMapping = { date: '', description: '', debit: '', credit: '', amount: '', reference: '' };
		isPdf = false;
		pdfPassword = '';
		step = 'upload';
	}

	function mappedColumns(): string[] {
		return Object.values(columnMapping).filter(Boolean);
	}

	function unmappedColumns(): string[] {
		const used = new Set(mappedColumns());
		return csvColumns.filter((c) => !used.has(c));
	}

	function parsedTags(): string[] {
		return customTags.trim().split(/\s+/).filter(Boolean).map(t => t.startsWith('#') ? t : '#' + t);
	}

	$effect(() => {
		loadAccounts();
	});
</script>
```

- [ ] **Step 2: Replace the template markup in the upload step**

Replace the entire `{#if step === 'upload'}` block with:

```svelte
		{#if step === 'upload'}
			<Card>
				<div class="space-y-4">
					{#if isPdf}
						<div>
							<label for="pdf-template" class="text-sm font-medium text-[#454745]">PDF Template</label>
							<p class="text-xs text-[#868685] mb-1">Saved column mappings for known bank statement formats</p>
							<div class="flex gap-2 mt-1">
								<select
									id="pdf-template"
									bind:value={selectedTemplateName}
									class="flex-1 rounded-[10px] border border-[rgba(14,15,12,0.12)] px-4 py-2"
								>
									{#each pdfTemplates as tmpl}
										<option value={tmpl.name}>{tmpl.name}</option>
									{/each}
									<option value="Custom">Custom</option>
								</select>
							</div>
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
								<option value={selectedAccount} selected>{selectedAccount}</option>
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
```

- [ ] **Step 3: Add "Save as Template" button to the mapping step**

In the mapping step's button area (the `<div class="flex gap-3 mt-6">` block at the bottom of the mapping card), replace with:

```svelte
				<div class="flex gap-3 mt-6">
					<Button
						onclick={parseWithMapping}
						disabled={importing || !columnMapping.date || !columnMapping.description}
					>
						Parse Transactions ({totalRows} rows)
					</Button>
					{#if isPdf}
						<Button variant="secondary" onclick={() => { templateName = selectedTemplateName === 'Custom' ? '' : selectedTemplateName; }}>
							Save as Template
						</Button>
					{/if}
					<Button variant="secondary" onclick={reset}>Cancel</Button>
				</div>

				{#if isPdf && templateName !== undefined && templateName !== null && selectedTemplateName === 'Custom' || (isPdf && templateModalOpen)}
					{#if isPdf}
						<div class="mt-4 p-4 border rounded-[10px] bg-[#f5f5f3] space-y-3">
							<h3 class="text-sm font-medium text-[#454745]">Save Column Mapping as Template</h3>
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
								<Button onclick={saveAsTemplate} disabled={!templateName.trim()}>Save</Button>
							</div>
							{#if templateSaveMsg}
								<p class="text-xs {templateSaveMsg.includes('saved') ? 'text-[#054d28]' : 'text-red-700'}">{templateSaveMsg}</p>
							{/if}
						</div>
					{/if}
				{/if}
```

- [ ] **Step 4: Commit**

```bash
git add src/routes/import/+page.svelte
git commit -m "feat: PDF-aware import UI with template selector and password field"
```

---

### Task 8: Manual smoke test

- [ ] **Step 1: Start dev server**

```bash
cd /home/ubuntu/cashew && npm run dev
```

- [ ] **Step 2: Test CSV import still works**

1. Go to `/import`
2. Upload a CSV file
3. Verify: bank profile dropdown appears (not PDF template selector)
4. Verify: column mapping, preview, confirm all work as before

- [ ] **Step 3: Test PDF import flow**

1. Upload a PDF bank statement
2. Verify: PDF template dropdown appears, password field appears
3. Select "Custom" template
4. Verify: column mapping shows "Column 1", "Column 2", etc.
5. Map columns, parse, preview, confirm
6. Verify: transactions appear in the system

- [ ] **Step 4: Test template save**

1. After mapping columns for a PDF, click "Save as Template"
2. Enter a name, save
3. Verify: template appears in dropdown
4. Upload same PDF again, select the saved template
5. Verify: columns auto-map correctly

- [ ] **Step 5: Test password-protected PDF**

1. Upload a password-protected PDF
2. Leave password empty → verify error message
3. Enter correct password → verify extraction works
