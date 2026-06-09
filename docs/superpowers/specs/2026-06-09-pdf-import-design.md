# PDF Import for Bank Statements

## Overview

Extend the existing CSV import pipeline to accept PDF bank statements. Uses `pdf-parse` for text extraction and a regex-based row parser to find transaction lines. PDF templates (column mapping + password) are persisted in `data/pdf-templates.json` so users can reuse configurations across imports.

## Architecture

### New Files

| File | Purpose |
|------|---------|
| `src/lib/server/pdf-extract.ts` | Extract text from PDF, parse into tabular rows |
| `src/routes/api/pdf-templates/+server.ts` | CRUD for PDF templates |
| `src/lib/server/pdf-templates.ts` | Read/write `data/pdf-templates.json` |

### Modified Files

| File | Change |
|------|--------|
| `src/routes/import/+page.svelte` | PDF-aware upload step (template selector, password field), column mapping uses indices |
| `src/routes/import/+server.ts` | Detect PDF vs CSV, route to pdf-extract for PDFs |
| `src/lib/types.ts` | Add `PdfTemplate` interface |
| `package.json` | Add `pdf-parse` dependency |

### Unchanged

All downstream logic (duplicate detection, rule matching, AI categorization, ledger writing) stays the same. The PDF pipeline produces the same `ImportRow[]` structure.

## PDF Extraction Pipeline (`pdf-extract.ts`)

Input: PDF file buffer + optional password.
Output: `{ columns: string[], rows: string[][], totalRows: number }`.

Steps:
1. Call `pdf-parse(buffer, { password })` to get full document text
2. Split text into lines, trim empties
3. Detect transaction rows: lines starting with a date pattern (`\d{1,2}[/-]\d{1,2}[/-]\d{2,4}`)
4. Split each row into columns using consecutive whitespace (2+ spaces) as delimiter
5. Determine max column count across all rows; label columns as "Column 1", "Column 2", etc.

Error handling:
- Wrong/missing password: return `{ error: "PDF is password-protected. Please provide the correct password." }`
- Corrupted file: return `{ error: "Failed to read PDF file." }`
- No transactions found: return `{ error: "No transaction rows detected. The PDF may use an unsupported layout." }`

## PDF Templates

### Storage

`data/pdf-templates.json` — a JSON array of template objects.

### Schema (`PdfTemplate`)

```typescript
interface PdfTemplate {
  name: string;          // e.g. "HDFC Bank Statement"
  password: string;      // optional, can be empty
  account: string;       // contra account, e.g. "Assets:Bank:HDFC"
  columnMapping: {
    date: number;        // column index, -1 to skip
    description: number;
    debit: number;
    credit: number;
    reference: number;
  };
  dateFormat: string;    // e.g. "dd/MM/yyyy"
  skipRows: number;      // rows to skip from top after date detection
  tags: string;          // optional tags for all imports using this template
}
```

Column mapping uses **indices** (not header names) because PDFs have positional columns, not named headers.

### API: `/api/pdf-templates`

| Method | Action |
|--------|--------|
| `GET` | Return all templates |
| `POST` | Add a new template (name must be unique) |
| `PUT` | Update an existing template by name |
| `DELETE` | Delete a template by name (body: `{ name }`) |

### Template Management UI

The import page shows a "PDF Templates" dropdown (like the existing bank profile dropdown). An "Edit Templates" link opens a modal or inline section for CRUD operations. Templates can also be created from scratch during import — after mapping columns, a "Save as Template" button stores the current configuration.

## Import Page Changes

### Upload Step

- Auto-detect file type by extension (`.pdf` vs `.csv`)
- **For PDF**: show template selector dropdown, password input field (pre-filled from template, always editable), contra account selector
- **For CSV**: unchanged from current behavior
- The `Dropzone` component already accepts any file — no changes needed there
- Update the hint text from "Accepts CSV files (PDF support coming soon)" to "Accepts CSV and PDF files"

### Column Mapping Step

- For PDF: columns are labeled "Column 1", "Column 2", etc.
- For CSV: current header-name-based mapping unchanged
- Mapping dropdowns show column labels (same UI), but PDF mapping stores indices internally
- Validation is identical: Date and Description must be mapped

### Preview & Confirm Steps

Identical to current flow. Same `ImportRow[]` produced by the server.

## Backend: `/import` POST Handler Changes

1. Detect file type from the uploaded file's name/extension
2. **If PDF**: call `pdf-extract.ts` to get `{ columns, rows, totalRows }`
   - Without mapping: return columns/rows preview for mapping step
   - With mapping: parse rows using column indices into `ImportRow[]`
3. **If CSV**: current PapaParse flow unchanged
4. Duplicate detection and all downstream logic is shared

## Password Handling

- Stored in template JSON as plaintext (local-only, same security posture as journal.ledger)
- Pre-filled from template on upload, but user can override
- Sent to server as a form field alongside the file
- `pdf-parse` receives it — wrong password returns a clear error
- Never logged to console

## Dependencies

- `pdf-parse` — npm package for PDF text extraction with password support
- No Python, no Java, no external runtimes
