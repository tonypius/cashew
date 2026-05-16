# Cashew Phase 2 Roadmap

> Status as of 2026-05-16. All must-haves and 2 nice-to-haves complete.

## Completed

| Feature | Module |
|---------|--------|
| Drag-and-drop CSV import | M1 |
| Bank profile selector (HDFC, ICICI, SBI, Custom) | M1 |
| Duplicate detection (hash-based) | M1 |
| Regex rule engine | M2 |
| Auto-rule generation on categorize | M2 |
| Review inbox with categorize + rule gen | M3 |
| Transaction list with search/filter/pagination | M3 |
| Manual entry form | M4 |
| Ledger CLI compatible output | M4 |
| Automated backups before every write | M4 |
| Rule manager (list, edit, delete) | M6 |
| Dashboard: Net worth timeline (area chart) | M5 |
| Dashboard: Monthly cash flow (bar chart) | M5 |
| Dashboard: Spending by category (doughnut) | M5 |
| Dashboard: Vendor deep dive (search + table) | M5 |
| Dashboard: Time range selector (3/6/12/all) | M5 |
| Bulk apply (review inbox) | P2 |
| Category manager (settings) | P2 |
| Dynamic column mapping (import) | P2 |
| Budget vs actuals with progress bars | P2 |
| Raw ledger viewer/editor | P2 |
| Keyboard navigation (review inbox) | P2 |
| Error handling (partial import, parse warnings, backup restore) | P2 |
| Rule tweaking in review (inline regex edit) | P2 |

## Remaining Nice-to-Haves

### 7. Ollama AI Integration
Auto-suggest categories via a local LLM running on `localhost:11434`. Batch inference — send all uncategorized transactions in one prompt. Show confidence scores. The rules engine already supports this as a fallback layer.

### 8. Multi-Account Transfer Detection
Detect credit card bill payments (e.g., HDFC debit matching ICICI credit). Complex matching logic with many edge cases.

### 9. Transaction Splitting
Split a single imported transaction into multiple categories (e.g., one Amazon bill into Electronics + Groceries). Complex multi-row UI with partial amounts.

### 10. LLM Settings Panel
Configure Ollama model name and confidence threshold. Only useful once Ollama integration (#7) is built.

### 11. AI Suggestions Display in Review
Show AI confidence score, suggested regex rule, and color-coded confidence (green/yellow/red) inline in the review inbox. Depends on #7.
