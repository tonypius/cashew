# Handlebars-Based PDF Import Pipeline

## Overview

Replace the column-mapping approach with a Paisa-style Handlebars template pipeline. Each bank template is a Handlebars template that processes extracted PDF rows and outputs ledger transaction text. This gives users full control over which rows to include, how to combine columns, and how to extract date/amount/description from complex layouts.

## Architecture

### Pipeline

```
PDF file → extractPdfTable() → string[][] grid → Handlebars template rendering → ledger text → parse into ImportRow[]
CSV file → PapaParse → header-keyed objects → (unchanged, keeps column mapping)
```

PDF and CSV paths diverge at parse time. CSV keeps the existing column-mapping approach. PDF uses Handlebars.

### New Dependencies

| Package | Purpose |
|---------|---------|
| `handlebars` | Template rendering engine |

### PdfTemplate Type Redesign

```typescript
interface PdfTemplate {
  name: string;
  password: string;
  account: string;
  template: string;     // Handlebars template source
  tags: string;
}
```

Removed: `columnMapping`, `dateFormat`, `skipRows`, `rowFilter`. All of that logic moves into the Handlebars template itself.

### File Changes

| File | Action | Description |
|------|--------|-------------|
| `src/lib/types.ts` | Modify | Replace PdfTemplate with Handlebars version |
| `src/lib/server/template-helpers.ts` | Create | ~20 Handlebars helpers |
| `src/lib/server/handlebars-render.ts` | Create | Template rendering pipeline |
| `src/routes/import/+server.ts` | Modify | Replace PDF column-mapping with Handlebars rendering |
| `src/routes/import/+page.svelte` | Rewrite | Full grid preview + template editor |
| `src/lib/server/pdf-templates.ts` | Modify | Type-only (PdfTemplate shape changed) |
| `package.json` | Modify | Add `handlebars` |

### Unchanged

- `src/lib/server/pdf-extract.ts` — position-based extraction is complete and working
- CSV import path — keeps column mapping with bank profiles
- Import confirmation flow (PUT handler) — duplicate detection, categorization, ledger writing
- Template CRUD API (`/api/pdf-templates`) — only the template shape changes

## Template Helpers

Port of Paisa's `template_helpers.ts`. Each helper operates on the row context where `ROW` is an object keyed by column letter (A, B, C, ...).

### Row Access
- `ROW` — current row as `{ A: "val", B: "val", ... }`

### Date Helpers
- `isDate(str, format)` — returns true if string matches a date pattern. Format is a hint like "DD/MM/YYYY", "DD MMM YY", etc. Actually uses flexible date detection (delimiter-based + month-name-based).
- `date(str, format)` — parses a date string and returns ISO format (YYYY-MM-DD). Same flexible parser as `parseDate()`.

### Text Helpers
- `textRange(startCol, endCol)` — merges values from a range of columns in the current row into a single space-separated string. E.g., `textRange "B" "J"` merges columns B through J.
- `trim(str)` — trims whitespace
- `replace(str, search, replacement)` — string replacement
- `toLowerCase(str)` / `toUpperCase(str)` — case conversion
- `capitalize(str)` — capitalize first letter
- `isBlank(str)` — returns true if string is empty or whitespace-only

### Regex Helpers
- `regexpMatch(str, pattern, group=N)` — returns the Nth capture group from a regex match. Default group=0 (full match).
- `regexpTest(str, pattern)` — returns true if string matches the regex pattern.

### Amount Helper
- `amount(str)` — extracts a numeric amount from a string. Strips commas, handles "C"/"D" suffixes (credit/debit), "Cr"/"Dr" prefixes. Returns a clean number string.

### Logical Helpers
- `eq(a, b)` / `ne(a, b)` — equality / inequality
- `and(a, b)` / `or(a, b)` — logical and / or
- `not(a)` — logical negation

### Account Helpers
- `negate(num)` — returns the negation of a number

### Lookup Helpers
- `findAbove(col, pattern)` — searches upward from current row for a cell in the given column matching the pattern. Returns the matched cell value.
- `findBelow(col, pattern)` — searches downward from current row.

## Template Rendering Pipeline (`handlebars-render.ts`)

```typescript
interface RenderResult {
  output: string;         // The rendered ledger text
  matchedRows: number;    // How many rows produced output
  errors: { row: number; message: string }[];
}

function renderTemplate(
  templateSource: string,
  columns: string[],
  rows: string[][],
  options?: { helpers?: Record<string, Function> }
): RenderResult
```

Steps:
1. Compile the Handlebars template
2. Register all custom helpers
3. For each row, create a `ROW` context object: `{ A: row[0], B: row[1], ... }`
4. Also pass `ROWS` (all rows as array), `ROW_INDEX` (current index), `COLUMNS` (column labels)
5. Render each row through the template
6. Collect non-empty output lines as the result
7. Parse the rendered text into `ImportRow[]` using a simple ledger-format parser

### Output Format

The Handlebars template outputs ledger-style text for each matching row:

```
2026-01-07 AMAZON INDIA
    Expenses:Shopping:Online          INR 2456.00
    Liabilities:CreditCard:SBI
```

The rendering pipeline collects all such outputs and parses them into `ImportRow[]`:
- First line: date + payee
- Second line: expense account + amount
- Third line: contra account (bank/credit card)

## Import Page UI Redesign

### Step 1: Upload (unchanged)
- File dropzone
- PDF template selector (now picks Handlebars templates)
- PDF password field
- Contra account selector
- Tags input

### Step 2: Grid Preview + Template Editor (replaces mapping step)
- **Full grid preview** — shows ALL extracted rows in a scrollable table with column headers (A, B, C, ...)
- **Template editor** — a textarea where the user writes/edits the Handlebars template
- **Template selector** — dropdown of saved templates + "Custom"
- **Live preview** — button to render the template against the grid and show results
- **Save template** — save the current Handlebars template for reuse

The grid preview is critical — it shows the full extraction so the user can see exactly what data is in each row/column. Previously only 5 rows were shown which was insufficient.

### Step 3: Preview Transactions (unchanged)
- Shows parsed transactions from the rendered output
- Duplicate detection
- Error tracking

### Step 4: Confirm (unchanged)
- Import confirmation with categorization results

## Data Migration

Existing `pdf-templates.json` templates with the old `columnMapping` format will not be compatible. Since this is a personal app with few saved templates, the migration path is: delete old templates and recreate with Handlebars templates. The `loadTemplates()` function handles missing/corrupt files gracefully.

## Error Handling

- Invalid Handlebars syntax → clear error with line number
- Template produces no output → "No rows matched the template. Check your `isDate` and row conditions."
- Amount parsing fails → per-row error tracking
- Date parsing fails → per-row error tracking
