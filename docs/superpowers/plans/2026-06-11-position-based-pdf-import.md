# Position-Based PDF Import Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace text-based pdf-parse extraction with position-based extraction using pdfjs-dist, matching Paisa's approach.

**Architecture:** pdfjs-dist extracts text items with (x,y) coordinates from each PDF page. Items are grouped into rows by y-position proximity and sorted by x-position within each row, producing a 2D string grid. The existing column mapping UI is enhanced to support multi-column ranges and row filtering.

**Tech Stack:** pdfjs-dist (replaces pdf-parse), SvelteKit, existing Svelte 5 UI

---

## File Structure

| Action | File | Responsibility |
|--------|------|----------------|
| Modify | `package.json` | Remove pdf-parse, add pdfjs-dist |
| Modify | `src/lib/types.ts` | Update PdfTemplate with string columnMapping + rowFilter |
| Rewrite | `src/lib/server/pdf-extract.ts` | Position-based extraction using pdfjs-dist |
| Modify | `src/lib/server/pdf-templates.ts` | Update for new PdfTemplate shape |
| Modify | `src/routes/import/+server.ts` | Handle multi-column ranges, row filter, new column labels |
| Modify | `src/routes/import/+page.svelte` | Column range inputs, row filter in template save |
| Delete | `node_modules/pdf-parse` | Removed via npm uninstall |

---

### Task 1: Swap pdf-parse for pdfjs-dist

**Files:**
- Modify: `package.json`

- [ ] **Step 1: Uninstall pdf-parse and install pdfjs-dist**

```bash
cd /home/ubuntu/cashew && npm uninstall pdf-parse && npm install pdfjs-dist
```

- [ ] **Step 2: Verify install**

```bash
cd /home/ubuntu/cashew && node -e "const pdfjs = require('pdfjs-dist/legacy/build/pdf.mjs'); console.log('pdfjs-dist loaded:', typeof pdfjs.getDocument)"
```

Expected: `pdfjs-dist loaded: function`

- [ ] **Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: replace pdf-parse with pdfjs-dist"
```

---

### Task 2: Update PdfTemplate type

**Files:**
- Modify: `src/lib/types.ts`

The columnMapping changes from `number` indices to `string` column labels (or ranges like "B-E"). Add `rowFilter` field.

- [ ] **Step 1: Replace the PdfTemplate interface in `src/lib/types.ts`**

Replace the existing `PdfTemplate` interface (lines 70-84) with:

```typescript
export interface PdfTemplate {
	name: string;
	password: string;
	account: string;
	columnMapping: {
		date: string;          // "A" or "A-C" (range)
		description: string;   // "B" or "B-E" (range)
		debit: string;         // "C" or ""
		credit: string;        // "D" or ""
		amount: string;        // "C" or "C-D" (range)
		reference: string;     // "E" or ""
	};
	dateFormat: string;
	skipRows: number;
	rowFilter: string;       // regex pattern, e.g. "^\d{1,2}\s" — empty means accept all
	tags: string;
}
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/types.ts
git commit -m "feat: update PdfTemplate with string column mapping and row filter"
```

---

### Task 3: Rewrite pdf-extract.ts with position-based extraction

**Files:**
- Rewrite: `src/lib/server/pdf-extract.ts`

This is the core change. The new module uses pdfjs-dist to extract text items with (x,y) coordinates, groups them into rows by y-proximity, and produces the same `PdfExtractResult` output shape.

- [ ] **Step 1: Write `src/lib/server/pdf-extract.ts`**

```typescript
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

export interface PdfExtractResult {
	columns: string[];
	rows: string[][];
	totalRows: number;
	error?: string;
}

interface TextItemWithPosition {
	str: string;
	x: number;
	y: number;
	width: number;
	height: number;
}

const WORD_SPACE_TOLERANCE = 0.5;

/**
 * Transform an (x, y) coordinate by a PDF transformation matrix.
 * PDF transform: [a, b, c, d, e, f] where [x', y', 1] = [x, y, 1] * [[a,b,0],[c,d,0],[e,f,1]]
 */
function transform(x: number, y: number, tm: number[]): [number, number] {
	const [a, b, c, d, e, f] = tm;
	const xt = x * a + y * c + e;
	const yt = x * b + y * d + f;
	return [xt, yt];
}

/**
 * Merge adjacent text items in a row into cells.
 * Items whose x-position is within WORD_SPACE_TOLERANCE of the previous item's
 * right edge are merged into the same cell.
 */
function makeRow(cells: TextItemWithPosition[]): string[] {
	const row: string[] = [];
	let lastCell: TextItemWithPosition | undefined;
	for (const cell of cells) {
		if (
			lastCell !== undefined &&
			Math.abs(cell.x - (lastCell.x + lastCell.width)) < WORD_SPACE_TOLERANCE
		) {
			row[row.length - 1] += cell.str;
		} else {
			row.push(cell.str);
		}
		lastCell = cell;
	}
	return row;
}

/**
 * Convert a column index to a spreadsheet-style label: 0→A, 1→B, 25→Z, 26→AA, etc.
 */
function columnLabel(index: number): string {
	let label = '';
	let i = index;
	while (i >= 0) {
		label = String.fromCharCode(65 + (i % 26)) + label;
		i = Math.floor(i / 26) - 1;
	}
	return label;
}

/**
 * Extract tabular data from a PDF bank statement using position-based text extraction.
 * Groups text items into rows by y-coordinate proximity, sorts by x within each row.
 */
export async function extractPdfTable(
	buffer: Buffer,
	password?: string
): Promise<PdfExtractResult> {
	let doc: any;
	try {
		const data = new Uint8Array(buffer);
		const loadOptions: any = { data, verbosity: 0 };
		if (password) {
			loadOptions.password = password;
		}
		const loadingTask = pdfjs.getDocument(loadOptions);
		doc = await loadingTask.promise;
	} catch (e: any) {
		const msg = String(e?.message || e);
		if (
			msg.includes('password') ||
			msg.includes('encrypted') ||
			msg.includes('Password') ||
			msg.includes('No password given')
		) {
			return {
				columns: [],
				rows: [],
				totalRows: 0,
				error: 'PDF is password-protected. Please provide the correct password.'
			};
		}
		return { columns: [], rows: [], totalRows: 0, error: 'Failed to read PDF file: ' + msg };
	}

	const allRows: string[][] = [];
	let currentRowItems: TextItemWithPosition[] = [];
	let currentY: number | undefined;

	for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
		const page = await doc.getPage(pageNum);
		const textContent = await page.getTextContent();

		// Flush previous page's row
		if (currentRowItems.length > 0) {
			allRows.push(makeRow(currentRowItems));
			currentRowItems = [];
			currentY = undefined;
		}

		// Extract positioned text items
		const items: TextItemWithPosition[] = (textContent.items as any[])
			.filter((item: any) => item.str && item.str.trim() !== '' && item.width > 0 && item.height > 0)
			.map((item: any) => {
				const [left, top] = transform(0, 0, item.transform);
				return {
					str: item.str,
					x: left,
					y: top,
					width: item.width,
					height: item.height
				};
			});

		if (items.length === 0) continue;

		// Calculate y-tolerance: half the minimum item height (clamped to 0.001)
		const minHeight = Math.max(Math.min(...items.map(item => item.height)), 0.001);
		const yTolerance = minHeight / 2;

		// Sort: primary by y descending (top of page first), secondary by x ascending
		items.sort((a, b) => {
			if (a.y >= b.y + yTolerance) return -1;
			if (a.y < b.y - yTolerance) return 1;
			if (a.x < b.x) return -1;
			if (a.x > b.x) return 1;
			return 0;
		});

		// Group into rows
		for (const item of items) {
			if (
				currentY === undefined ||
				item.y < currentY - yTolerance ||
				item.y >= currentY + yTolerance
			) {
				if (currentRowItems.length > 0) {
					allRows.push(makeRow(currentRowItems));
				}
				currentRowItems = [item];
				currentY = item.y;
			} else {
				currentRowItems.push(item);
			}
		}
	}

	// Flush final row
	if (currentRowItems.length > 0) {
		allRows.push(makeRow(currentRowItems));
	}

	if (allRows.length === 0) {
		return {
			columns: [],
			rows: [],
			totalRows: 0,
			error: 'No text content found in PDF.'
		};
	}

	// Determine max column count and generate labels
	const maxCols = Math.max(...allRows.map(r => r.length));
	const columns = Array.from({ length: maxCols }, (_, i) => columnLabel(i));

	// Pad rows that have fewer columns than max
	for (const row of allRows) {
		while (row.length < maxCols) row.push('');
	}

	return { columns, rows: allRows, totalRows: allRows.length };
}
```

- [ ] **Step 2: Verify it compiles**

```bash
cd /home/ubuntu/cashew && npx tsc --noEmit src/lib/server/pdf-extract.ts 2>&1 | head -20
```

- [ ] **Step 3: Test with the real PDF**

```bash
cd /home/ubuntu/cashew && node -e "
const { extractPdfTable } = require('./src/lib/server/pdf-extract.ts');
" 2>&1 | head -5
```

Note: Direct node require won't work for TS — verify via `npm run check` instead.

```bash
cd /home/ubuntu/cashew && npm run check 2>&1 | grep -E 'ERROR|COMPLETED'
```

Expected: No new errors from pdf-extract.ts.

- [ ] **Step 4: Commit**

```bash
git add src/lib/server/pdf-extract.ts
git commit -m "feat: position-based PDF extraction using pdfjs-dist"
```

---

### Task 4: Update import server for new column labels, ranges, and row filter

**Files:**
- Modify: `src/routes/import/+server.ts`

The import server needs to handle:
1. Column labels "A", "B", etc. instead of "Column 1", "Column 2"
2. Multi-column ranges like "B-E" in mapping values
3. Row filter from template
4. The new PdfTemplate `columnMapping` with string values instead of number indices

- [ ] **Step 1: Add helper functions for column resolution**

Add these functions near the top of `src/routes/import/+server.ts`, after the existing imports and helper functions:

```typescript
/**
 * Convert a spreadsheet-style column label to a 0-based index.
 * "A" → 0, "B" → 1, "Z" → 25, "AA" → 26
 */
function columnLabelToIndex(label: string): number {
	let index = 0;
	for (let i = 0; i < label.length; i++) {
		index = index * 26 + (label.charCodeAt(i) - 64);
	}
	return index - 1;
}

/**
 * Resolve a column mapping value to start and end indices.
 * Single column: "A" → { start: 0, end: 0 }
 * Range: "B-E" → { start: 1, end: 4 }
 * Empty: "" → { start: -1, end: -1 }
 */
function resolveColumnRange(mapping: string): { start: number; end: number } {
	if (!mapping || mapping.trim() === '') return { start: -1, end: -1 };
	const parts = mapping.split('-');
	if (parts.length === 1) {
		const idx = columnLabelToIndex(parts[0].trim().toUpperCase());
		return { start: idx, end: idx };
	}
	return {
		start: columnLabelToIndex(parts[0].trim().toUpperCase()),
		end: columnLabelToIndex(parts[1].trim().toUpperCase())
	};
}

/**
 * Extract a cell value from a row using a column mapping.
 * Handles both single columns ("A") and ranges ("B-E").
 */
function resolveCell(row: string[], mapping: string): string | undefined {
	const { start, end } = resolveColumnRange(mapping);
	if (start < 0 || start >= row.length) return undefined;
	if (start === end) return row[start]?.trim() || undefined;
	// Range: merge cells
	const parts: string[] = [];
	for (let i = start; i <= Math.min(end, row.length - 1); i++) {
		if (row[i]?.trim()) parts.push(row[i].trim());
	}
	return parts.length > 0 ? parts.join(' ') : undefined;
}
```

- [ ] **Step 2: Update PDF preview path (no mapping)**

In the POST handler's PDF path, the `if (!mappingRaw)` block currently builds `autoMapping` using numeric indices from the template. Update it to use string column labels.

Replace the autoMapping section inside the `if (!mappingRaw)` block:

```typescript
				// Auto-detect mapping from PDF template
				let autoMapping: Record<string, string> | null = null;
				if (profileName) {
					const templates = loadTemplates();
					const template = templates.find(t => t.name === profileName);
					if (template) {
						autoMapping = {};
						const mappingFields: [string, string][] = [
							['date', template.columnMapping.date],
							['description', template.columnMapping.description],
							['debit', template.columnMapping.debit],
							['credit', template.columnMapping.credit],
							['amount', template.columnMapping.amount],
							['reference', template.columnMapping.reference],
						];
						for (const [field, colRef] of mappingFields) {
							if (colRef && colRef.trim() !== '') {
								autoMapping[field] = colRef;
							}
						}
					}
				}
```

- [ ] **Step 3: Update PDF parse-with-mapping path**

In the `else` block (mapping provided), replace the column index lookup with the new `resolveCell` function.

Replace the `colIndex` map and row iteration inside `extractResult.rows.forEach(...)` with:

```typescript
			// Build column name → index lookup (no longer needed for direct access)
			// Instead use resolveCell() which handles ranges

			extractResult.rows.forEach((row, idx) => {
				try {
					const dateRaw = resolveCell(row, mapping.date);
					const payee = resolveCell(row, mapping.description);

					if (!dateRaw || !payee) {
						if (dateRaw || payee) {
							errors.push({ row: idx + 1, message: 'Missing date or description' });
						}
						return;
					}

					const date = parseDate(dateRaw);

					let debit = toPaisa(resolveCell(row, mapping.debit));
					let credit = toPaisa(resolveCell(row, mapping.credit));

					// Single amount column: positive = credit, negative = debit
					if (!debit && !credit && mapping.amount) {
						const amountVal = toPaisa(resolveCell(row, mapping.amount));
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
						reference: resolveCell(row, mapping.reference),
						raw
					});
				} catch (e) {
					errors.push({ row: idx + 1, message: String(e) });
				}
			});
```

- [ ] **Step 4: Add row filter support**

In the PDF mapping-provided path, before the `extractResult.rows.forEach(...)`, add row filtering. Load the template's `rowFilter` and filter rows:

```typescript
			// Apply row filter if template has one
			let filteredRows = extractResult.rows;
			const templateForRowFilter = templates.find(t => t.name === profileName);
			if (templateForRowFilter?.rowFilter) {
				try {
					const filterRegex = new RegExp(templateForRowFilter.rowFilter);
					filteredRows = extractResult.rows.filter(row => {
						const rowText = row.join(' ');
						return filterRegex.test(rowText);
					});
				} catch {
					// Invalid regex — use unfiltered rows
				}
			}
```

Then change `extractResult.rows.forEach(...)` to `filteredRows.forEach(...)`.

- [ ] **Step 5: Verify compilation**

```bash
cd /home/ubuntu/cashew && npm run check 2>&1 | grep -E 'ERROR|COMPLETED'
```

Expected: No new errors from +server.ts.

- [ ] **Step 6: Commit**

```bash
git add src/routes/import/+server.ts
git commit -m "feat: column range resolution and row filter for PDF import"
```

---

### Task 5: Update import page UI

**Files:**
- Modify: `src/routes/import/+page.svelte`

Changes needed:
1. Column labels now "A", "B", "C" instead of "Column 1", "Column 2" — the dropdown already shows whatever the server returns, so this works automatically.
2. Template save form: update `saveAsTemplate()` to use column label strings instead of indices, add row filter input.
3. The mapping dropdowns for PDF columns should show "A", "B", etc. and allow typing a range.

- [ ] **Step 1: Update the `saveAsTemplate` function**

In the `<script>` section, replace the `saveAsTemplate` function with:

```typescript
	async function saveAsTemplate() {
		const template: PdfTemplate = {
			name: templateName.trim() || 'Untitled Template',
			password: pdfPassword,
			account: selectedAccount,
			columnMapping: {
				date: columnMapping.date || '',
				description: columnMapping.description || '',
				debit: columnMapping.debit || '',
				credit: columnMapping.credit || '',
				amount: columnMapping.amount || '',
				reference: columnMapping.reference || '',
			},
			dateFormat: 'dd/MM/yyyy',
			skipRows: 0,
			rowFilter: rowFilter,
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
```

- [ ] **Step 2: Add `rowFilter` state variable**

Add near the other PDF state variables:

```typescript
	let rowFilter = $state('');
```

- [ ] **Step 3: Update the template save form in the mapping step**

Replace the template save form (the `{#if isPdf}` block with the "Save Column Mapping as Template" heading) with:

```svelte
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
						<div>
							<label for="row-filter" class="text-xs text-[#868685]">Row Filter (regex)</label>
							<p class="text-xs text-[#868685]">Only include rows matching this pattern. Leave empty to include all.</p>
							<input
								id="row-filter"
								type="text"
								bind:value={rowFilter}
								placeholder="^\d{1,2}\s"
								class="mt-0.5 block w-full rounded-[10px] border border-[rgba(14,15,12,0.12)] px-3 py-1.5 text-sm font-mono"
							/>
						</div>
						{#if templateSaveMsg}
							<p class="text-xs {templateSaveMsg.includes('saved') ? 'text-[#054d28]' : 'text-red-700'}">{templateSaveMsg}</p>
						{/if}
					</div>
				{/if}
```

- [ ] **Step 4: Clear rowFilter in reset()**

In the `reset()` function, add `rowFilter = '';` alongside the other state resets.

- [ ] **Step 5: Load rowFilter when template is selected**

In the `$effect()` that runs when `selectedTemplateName` changes, also load the rowFilter from the template:

After the line `customTags = tmpl?.tags || '';` add:

```typescript
			rowFilter = tmpl?.rowFilter || '';
```

- [ ] **Step 6: Verify compilation**

```bash
cd /home/ubuntu/cashew && npm run check 2>&1 | grep -E 'ERROR|COMPLETED'
```

- [ ] **Step 7: Commit**

```bash
git add src/routes/import/+page.svelte
git commit -m "feat: UI support for column ranges and row filter in PDF templates"
```

---

### Task 6: Smoke test with real PDF

- [ ] **Step 1: Start dev server**

```bash
cd /home/ubuntu/cashew && npm run dev
```

- [ ] **Step 2: Test PDF upload**

```bash
curl -s -X POST http://localhost:5175/import \
  -F "file=@/home/ubuntu/cashew/0066135530917000_23012026_unlocked.pdf" \
  -F "bankProfile=Custom" 2>&1 | python3 -m json.tool
```

Expected: columns labeled "A", "B", "C", etc. Rows containing transaction data with proper cell separation.

- [ ] **Step 3: Test with column mapping**

Map date=A, description=B, amount=C, reference=D (or appropriate columns from the output).

- [ ] **Step 4: Verify CSV import still works**

Upload a CSV file through the UI. Confirm the CSV path is unchanged and working.

- [ ] **Step 5: Test template save with row filter**

Save a template with rowFilter set. Re-upload the PDF with the saved template. Verify the filter is applied.

- [ ] **Step 6: Test password-protected PDF**

If available, test with a password-protected PDF. Verify error on wrong/missing password.
