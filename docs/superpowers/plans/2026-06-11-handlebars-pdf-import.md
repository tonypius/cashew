# Handlebars PDF Import Pipeline — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the column-mapping PDF import with a Handlebars template pipeline matching Paisa's architecture.

**Architecture:** PDF → extractPdfTable() → string[][] grid → Handlebars template rendering → ledger text → ImportRow[]. Each bank template is a Handlebars template that users can write/edit in the UI.

**Tech Stack:** handlebars (template engine), pdfjs-dist (extraction, already done), SvelteKit, Svelte 5

---

### Task 1: Install handlebars and update PdfTemplate type

**Files:**
- Modify: `package.json` (add handlebars)
- Modify: `src/lib/types.ts` (replace PdfTemplate interface)

- [ ] **Step 1: Install handlebars**

Run: `cd /home/ubuntu/cashew && npm install handlebars`

- [ ] **Step 2: Update PdfTemplate in `src/lib/types.ts`**

Replace the current PdfTemplate interface (lines 70-86) with:

```typescript
export interface PdfTemplate {
  name: string;
  password: string;
  account: string;
  template: string;     // Handlebars template source
  tags: string;
}
```

Remove the old `columnMapping`, `dateFormat`, `skipRows`, `rowFilter` fields.

- [ ] **Step 3: Commit**

```bash
git add package.json package-lock.json src/lib/types.ts
git commit -m "chore: install handlebars, update PdfTemplate type for template-based import"
```

---

### Task 2: Create Handlebars template helpers

**Files:**
- Create: `src/lib/server/template-helpers.ts`

- [ ] **Step 1: Create `src/lib/server/template-helpers.ts`**

This file registers all custom Handlebars helpers. It exports a single function `registerHelpers()` that registers helpers on a Handlebars instance.

```typescript
import Handlebars from 'handlebars';

const MONTHS: Record<string, string> = {
  jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
  jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12'
};

function parseDateFlex(dateRaw: string): string | null {
  if (!dateRaw || !dateRaw.trim()) return null;
  dateRaw = dateRaw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateRaw)) return dateRaw;

  // Delimiter-based: DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY, YYYY/MM/DD
  const parts = dateRaw.split(/[\/\-\.]/);
  if (parts.length === 3) {
    const [p0, p1, p2] = parts;
    if (p2.length === 4) {
      const mm = MONTHS[p1.toLowerCase().substring(0, 3)] || p1.padStart(2, '0');
      return `${p2}-${mm}-${p0.padStart(2, '0')}`;
    } else if (p0.length === 4) {
      return `${p0}-${p1.padStart(2, '0')}-${p2.padStart(2, '0')}`;
    }
  }

  // Space-delimited: "DD Mon YY" or "DD Mon YYYY"
  const spaceParts = dateRaw.split(/\s+/);
  if (spaceParts.length === 3) {
    const [d, mon, y] = spaceParts;
    const mm = MONTHS[mon.toLowerCase().substring(0, 3)];
    const fullYear = y.length === 2 ? `20${y}` : y;
    if (mm) return `${fullYear}-${mm}-${d.padStart(2, '0')}`;
  }

  return null;
}

function looksLikeDate(str: string): boolean {
  if (!str || !str.trim()) return false;
  // Contains digits and date-like patterns
  return /\d{1,4}[\/\-\.]\d{1,2}[\/\-\.]\d{1,4}/.test(str) ||
    /\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*\s+\d{2,4}/i.test(str);
}

export function registerHelpers(hbs: typeof Handlebars): void {
  // Date helpers
  hbs.registerHelper('isDate', (str: string) => {
    return looksLikeDate(str);
  });

  hbs.registerHelper('date', (str: string) => {
    const parsed = parseDateFlex(str);
    return parsed || str;
  });

  // Text helpers
  hbs.registerHelper('textRange', function (this: any, startCol: string, endCol: string) {
    const row = this.ROW;
    if (!row) return '';
    const startIdx = columnToIndex(startCol);
    const endIdx = columnToIndex(endCol);
    const parts: string[] = [];
    const allCols = Object.keys(row).sort((a, b) => columnToIndex(a) - columnToIndex(b));
    for (const col of allCols) {
      const idx = columnToIndex(col);
      if (idx >= startIdx && idx <= endIdx && row[col] && row[col].trim()) {
        parts.push(row[col].trim());
      }
    }
    return parts.join(' ');
  });

  hbs.registerHelper('trim', (str: string) => (str || '').trim());
  hbs.registerHelper('replace', (str: string, search: string, replacement: string) => (str || '').replace(new RegExp(search, 'g'), replacement));
  hbs.registerHelper('toLowerCase', (str: string) => (str || '').toLowerCase());
  hbs.registerHelper('toUpperCase', (str: string) => (str || '').toUpperCase());
  hbs.registerHelper('capitalize', (str: string) => {
    const s = (str || '');
    return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  });
  hbs.registerHelper('isBlank', (str: string) => !str || !str.trim());

  // Regex helpers
  hbs.registerHelper('regexpMatch', (str: string, pattern: string, options: any) => {
    if (!str) return '';
    const group = options?.hash?.group !== undefined ? parseInt(options.hash.group) : 0;
    try {
      const regex = new RegExp(pattern);
      const match = regex.exec(str);
      if (!match) return '';
      return match[group] !== undefined ? match[group] : '';
    } catch {
      return '';
    }
  });

  hbs.registerHelper('regexpTest', (str: string, pattern: string) => {
    if (!str) return false;
    try {
      return new RegExp(pattern).test(str);
    } catch {
      return false;
    }
  });

  // Amount helper
  hbs.registerHelper('amount', (str: string) => {
    if (!str || !str.trim()) return '';
    let cleaned = str.replace(/,/g, '').trim();
    // Strip Cr/Dr suffixes
    cleaned = cleaned.replace(/\s*(Cr|Dr|C|D)\s*$/i, '');
    // Extract number
    const match = cleaned.match(/-?[\d.]+/);
    if (match) return parseFloat(match[0]).toFixed(2);
    return '';
  });

  // Logical helpers
  hbs.registerHelper('eq', (a: any, b: any) => a === b);
  hbs.registerHelper('ne', (a: any, b: any) => a !== b);
  hbs.registerHelper('and', (a: any, b: any) => !!(a && b));
  hbs.registerHelper('or', (a: any, b: any) => !!(a || b));
  hbs.registerHelper('not', (a: any) => !a);

  // Negate helper
  hbs.registerHelper('negate', (num: string | number) => {
    const n = typeof num === 'string' ? parseFloat(num) : num;
    if (isNaN(n)) return num;
    return (-n).toFixed(2);
  });

  // Lookup helpers
  hbs.registerHelper('findAbove', function (this: any, col: string, pattern: string) {
    const rows = this.ROWS;
    const idx = this.ROW_INDEX;
    if (!rows || idx === undefined) return '';
    try {
      const regex = new RegExp(pattern);
      for (let i = idx - 1; i >= 0; i--) {
        const row = rows[i];
        if (row[col] && regex.test(row[col])) return row[col];
      }
    } catch {}
    return '';
  });

  hbs.registerHelper('findBelow', function (this: any, col: string, pattern: string) {
    const rows = this.ROWS;
    const idx = this.ROW_INDEX;
    if (!rows || idx === undefined) return '';
    try {
      const regex = new RegExp(pattern);
      for (let i = idx + 1; i < rows.length; i++) {
        const row = rows[i];
        if (row[col] && regex.test(row[col])) return row[col];
      }
    } catch {}
    return '';
  });
}

function columnToIndex(label: string): number {
  let index = 0;
  for (let i = 0; i < label.length; i++) {
    index = index * 26 + (label.charCodeAt(i) - 64);
  }
  return index - 1;
}
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/server/template-helpers.ts
git commit -m "feat: add Handlebars template helpers for PDF import"
```

---

### Task 3: Create Handlebars rendering pipeline

**Files:**
- Create: `src/lib/server/handlebars-render.ts`

- [ ] **Step 1: Create `src/lib/server/handlebars-render.ts`**

This file takes a Handlebars template source + extracted grid and renders transactions.

```typescript
import Handlebars from 'handlebars';
import { registerHelpers } from './template-helpers';

export interface RenderResult {
  output: string;
  matchedRows: number;
  errors: { row: number; message: string }[];
}

/**
 * Render extracted PDF rows through a Handlebars template.
 * Each row becomes a context with ROW, ROWS, ROW_INDEX, COLUMNS.
 * The template outputs ledger-format text for matching rows.
 */
export function renderTemplate(
  templateSource: string,
  columns: string[],
  rows: string[][],
): RenderResult {
  const hbs = Handlebars.create();
  registerHelpers(hbs);

  let compiled: HandlebarsTemplateDelegate;
  try {
    compiled = hbs.compile(templateSource);
  } catch (e: any) {
    return {
      output: '',
      matchedRows: 0,
      errors: [{ row: 0, message: `Template syntax error: ${e.message}` }]
    };
  }

  // Convert rows to ROW objects
  const rowObjects: Record<string, string>[] = rows.map(row => {
    const obj: Record<string, string> = {};
    columns.forEach((col, i) => {
      obj[col] = row[i] || '';
    });
    return obj;
  });

  const outputLines: string[] = [];
  const errors: { row: number; message: string }[] = [];
  let matchedRows = 0;

  for (let i = 0; i < rowObjects.length; i++) {
    const context = {
      ROW: rowObjects[i],
      ROWS: rowObjects,
      ROW_INDEX: i,
      COLUMNS: columns,
    };

    try {
      const result = compiled(context);
      const trimmed = result.trim();
      if (trimmed) {
        outputLines.push(trimmed);
        matchedRows++;
      }
    } catch (e: any) {
      errors.push({ row: i + 1, message: `Template render error: ${e.message}` });
    }
  }

  return {
    output: outputLines.join('\n'),
    matchedRows,
    errors
  };
}

/**
 * Parse rendered ledger text into ImportRow[].
 * Expected format per transaction:
 *   DATE PAYEE
 *       ACCOUNT    AMOUNT COMMODITY
 *       ACCOUNT
 *
 * Or simply:
 *   DATE PAYEE
 *       ACCOUNT    AMOUNT COMMODITY
 *       ACCOUNT    -AMOUNT COMMODITY
 */
export interface ParsedTransaction {
  date: string;
  payee: string;
  debit?: number;
  credit?: number;
  reference?: string;
  raw: Record<string, string>;
}

export function parseRenderedOutput(
  output: string,
  toPaisa: (v: string) => number | undefined
): ParsedTransaction[] {
  const transactions: ParsedTransaction[] = [];
  const lines = output.split('\n').filter(l => l.trim());

  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();

    // Try to parse as a transaction header: starts with a date
    const dateMatch = line.match(/^(\d{4}-\d{2}-\d{2})\s+(.*)/);
    if (dateMatch) {
      const date = dateMatch[1];
      const payee = dateMatch[2].trim();

      // Look for posting lines
      const postings: { account: string; amount?: number }[] = [];
      i++;
      while (i < lines.length) {
        const postingLine = lines[i].trim();
        // If it looks like a date line, stop
        if (postingLine.match(/^\d{4}-\d{2}-\d{2}\s+/)) break;
        // Empty line = end of transaction
        if (!postingLine) { i++; break; }

        // Parse posting: "Account    AMOUNT COMMODITY" or "Account"
        const postingMatch = postingLine.match(/^(.+?)\s{2,}(-?[\d.]+)\s+(\w+)?$/);
        if (postingMatch) {
          const account = postingMatch[1].trim();
          const amountVal = toPaisa(postingMatch[2]);
          postings.push({ account, amount: amountVal });
        } else {
          postings.push({ account: postingLine });
        }
        i++;
      }

      // Determine debit/credit from postings
      if (postings.length >= 1 && postings[0].amount !== undefined) {
        const amount = postings[0].amount;
        transactions.push({
          date,
          payee,
          debit: amount > 0 ? amount : undefined,
          credit: amount < 0 ? Math.abs(amount) : undefined,
          raw: {}
        });
      }
      continue;
    }
    i++;
  }

  return transactions;
}
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/server/handlebars-render.ts
git commit -m "feat: add Handlebars rendering pipeline for PDF import"
```

---

### Task 4: Rewrite PDF import path in server handler

**Files:**
- Modify: `src/routes/import/+server.ts`

- [ ] **Step 1: Rewrite the PDF path in the POST handler**

The key changes:
1. Remove `columnLabelToIndex`, `resolveColumnRange`, `resolveCell` helper functions (lines 67-109)
2. Import `renderTemplate`, `parseRenderedOutput` from `handlebars-render`
3. Replace the PDF section of the POST handler:
   - When no `mapping` is sent, return full grid preview (ALL rows, not just 5)
   - When `template` is sent, render through Handlebars and parse into ImportRow[]
4. Keep CSV path unchanged
5. Keep PUT handler (confirm import) unchanged

The new PDF POST handler flow:

**Preview (no template):**
- Extract PDF → return `{ columns, allRows (as objects), totalRows, isPdf }`
- `allRows` contains ALL rows, not just 5

**Render (with template):**
- Extract PDF → render template → parse output → duplicate check → return ImportRow[]

- [ ] **Step 2: Commit**

```bash
git add src/routes/import/+server.ts
git commit -m "feat: rewrite PDF import path with Handlebars template rendering"
```

---

### Task 5: Redesign import page with grid preview and template editor

**Files:**
- Rewrite: `src/routes/import/+page.svelte`

- [ ] **Step 1: Rewrite the import page**

Key UI changes:
1. **Upload step** — unchanged (template selector, password, account, tags, dropzone)
2. **Grid + Template step** (replaces mapping step):
   - Full scrollable table showing ALL extracted rows with column headers (A, B, C, ...)
   - Table has max-height with overflow-y scroll
   - Each column header shows the letter, each row shows cell values
   - Below the grid: Handlebars template textarea (monospace, ~15 lines high)
   - Template selector dropdown (saved templates + Custom)
   - When a saved template is selected, its Handlebars source loads into the textarea
   - "Render" button runs the template against the grid and shows matched transactions
   - "Save as Template" button saves the current textarea content as a new template
3. **Preview step** — shows parsed transactions (unchanged concept, just uses template output)
4. **Done step** — unchanged

The new state variables:
- `templateSource: string` — the Handlebars template content in the textarea
- `allExtractedRows: Record<string, string>[]` — ALL rows from extraction
- Remove: `columnMapping`, `fieldLabels`, `rowFilter`

The flow:
1. User drops PDF → extract → show full grid + empty template textarea
2. User selects a saved template or writes custom Handlebars
3. User clicks "Render" → POST with template → server renders → returns transactions
4. User sees preview → confirms import

- [ ] **Step 2: Commit**

```bash
git add src/routes/import/+page.svelte
git commit -m "feat: redesign import page with full grid preview and Handlebars template editor"
```

---

### Task 6: Test and verify end-to-end

**Files:**
- None (testing only)

- [ ] **Step 1: Start dev server**

Run: `cd /home/ubuntu/cashew && npm run dev`

- [ ] **Step 2: Verify no TypeScript errors**

Run: `cd /home/ubuntu/cashew && npx svelte-check`

- [ ] **Step 3: Test with the SBI Card PDF**

The existing test PDF at `0066135530917000_23012026_unlocked.pdf` should work with a template like:

```handlebars
{{#if (isDate ROW.A)}}
{{date ROW.A}} {{regexpMatch (textRange "B" "J") "(.+?)\\s+\\d" group=1}}
    Expenses:Uncategorized          {{amount (regexpMatch (textRange "B" "J") "([\\d,]+\\.\\d+)\\s*(C|D)" group=1)}} INR
    Liabilities:CreditCard:SBI
{{/if}}
```

- [ ] **Step 4: Commit any fixes**

```bash
git add -A
git commit -m "fix: address testing issues with Handlebars PDF import"
```
