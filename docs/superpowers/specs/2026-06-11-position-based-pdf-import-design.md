# Position-Based PDF Import Design

## Overview

Replace the text-based `pdf-parse` extraction with position-based extraction using `pdfjs-dist` (PDF.js). The algorithm uses (x, y) coordinates from PDF text items to reconstruct tabular rows, matching the approach used by Paisa. The column mapping UI is enhanced to support multi-column ranges for fields like descriptions that span multiple cells.

## Architecture

### New Dependencies

| Package | Purpose | Replaces |
|---------|---------|----------|
| `pdfjs-dist` | Position-based PDF text extraction | `pdf-parse` |

Remove `pdf-parse` from dependencies.

### File Changes

| File | Change |
|------|--------|
| `src/lib/server/pdf-extract.ts` | Rewrite: position-based extraction using pdfjs-dist |
| `src/lib/server/pdf-templates.ts` | No change |
| `src/routes/api/pdf-templates/+server.ts` | No change |
| `src/routes/import/+server.ts` | Update PDF path to use new extraction + handle multi-column mapping + row filter |
| `src/routes/import/+page.svelte` | Update mapping UI for column ranges, add row filter to template save |
| `src/lib/types.ts` | Add `rowFilter` to PdfTemplate, update columnMapping to support ranges |
| `package.json` | Swap pdf-parse → pdfjs-dist |

### Unchanged

- CSV import path (PapaParse, bank profiles, column headers)
- Template CRUD API (`/api/pdf-templates`)
- Template persistence (`data/pdf-templates.json`)
- Import confirmation flow (duplicate detection, categorization, ledger writing)
- Password handling (per-template, editable on upload)

## PDF Extraction Pipeline (`pdf-extract.ts`)

### Algorithm

Identical to Paisa's `pdf2array()`:

1. Load PDF via `pdfjs.getDocument({ data: Uint8Array, password })`
2. For each page:
   a. Get text content via `page.getTextContent()`
   b. Transform each item's position using the PDF transformation matrix: `[a,b,c,d,e,f]` → compute absolute (left, top)
   c. Filter out items with `width === 0 || height === 0`
   d. Calculate `yTolerance = Math.max(minHeight / 2, 0.001)` where minHeight is the smallest item height
   e. Sort items: primary by y descending, secondary by x ascending
   f. Group into rows: items within `yTolerance` of each other share a row
   g. Within each row, merge adjacent items where gap < 0.5pt (WORD_SPACE_TOLERANCE)
3. Return `string[][]` — each sub-array is a row of cell values

### Column Labels

Columns labeled "A", "B", "C", ... "Z", "AA", "AB", ... (spreadsheet-style) instead of "Column 1", "Column 2".

### Password Handling

Use pdfjs-dist's built-in `onPassword` callback mechanism. When the extraction function receives a password, pass it via `getDocument({ data, password })`. If no password provided and PDF is encrypted, return clear error.

### Output Interface

```typescript
interface PdfExtractResult {
  columns: string[];   // ["A", "B", "C", ...]
  rows: string[][];    // [["07 Jan 26", "PAYMENT RECEIVED ...", "16,106.00", "C"], ...]
  totalRows: number;
  error?: string;
}
```

Same shape as before — downstream pipeline stays compatible.

## PdfTemplate Type Update

```typescript
interface PdfTemplate {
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

Key changes:
- `columnMapping` values change from `number` (index) to `string` (column label or range)
- A range like "B-E" means merge columns B through E with spaces, then use the result as one field
- `rowFilter`: regex pattern applied to each row. Only rows matching the pattern are included. Empty string = accept all detected rows.

## Import Server Changes (`+server.ts`)

### Multi-Column Range Resolution

When a mapping value contains a dash (e.g. "B-E"), resolve it:
1. Parse start and end column labels
2. For each row, concatenate cells from start to end with spaces
3. Use the concatenated value for that field

When a mapping value is a single column (e.g. "A"), use that cell directly.

### Row Filtering

When a template has a non-empty `rowFilter`:
1. After extraction, join each row's cells with spaces
2. Test against the regex pattern
3. Only include matching rows in the result

When no template or empty filter:
- Use the existing date-pattern detection as default filter (keeps backward compatibility)

### Date Parsing

No changes — the existing `parseDate()` function handles all formats including DD Mon YY.

## Import Page UI Changes (`+page.svelte`)

### Column Mapping for PDF

The mapping dropdowns for PDF mode now show column labels "A", "B", "C", etc.

**New: column range input** — next to each mapping dropdown, a small text input where the user can type a range override (e.g. "B-E"). When empty, the single selected column is used.

The "Save as Template" flow saves the current mapping (single column or range) to the template's `columnMapping`.

### Row Filter in Template Save

The template save form adds a "Row Filter" text input. Placeholder: `^\d{1,2}\s` (default date pattern). When saved, this filter is used on future imports with this template.

## Error Handling

- Encrypted PDF without password → clear error message
- No text items extracted → error "No text content found in PDF"
- No rows after filtering → error "No matching rows found. Try adjusting the row filter."
- pdfjs-dist worker warnings → suppress via `verbosity: 0`
