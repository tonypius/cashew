# Cashew Phase 2 Roadmap

> Status as of 2026-05-17. MVP (Modules 1-4) and Module 5 (Dashboard) are complete.

## Completed

| Feature | Module |
|---------|--------|
| Drag-and-drop CSV import | M1 |
| Bank profile selector (HDFC, ICICI, SBI) | M1 |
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

## Must-Haves (Build Order)

### 1. Bulk Apply (Review Inbox)
When multiple uncategorized transactions share the same payee, categorizing one should auto-resolve the rest. Requires a new `POST /review/bulk` endpoint that takes a payee and account, updates all matching transactions, and generates one rule.

**Why:** Without this, reviewing 50 Uber rides means 50 individual clicks instead of 1.

### 2. Category Manager (Settings)
UI to add, rename, and delete hierarchical categories (e.g., `Expenses:Transport:Fuel` vs `Expenses:Transport:Taxi`). Currently the app only uses the hardcoded `DEFAULT_ACCOUNTS` list — no way to customize.

**Why:** Users can't tailor the app to their spending patterns. A finance app that can't adapt its categories is not usable long-term.

### 3. Keyboard Navigation (Review Inbox)
Up/Down arrows to move through uncategorized items, Tab to cycle category options, Enter to confirm. The spec calls this "optimized for extreme speed" but the current implementation is mouse-only.

**Why:** Monthly review of 100+ transactions needs to take seconds, not minutes.

### 4. Dynamic Column Mapping (Import)
When a bank subtly changes its CSV format, the import shouldn't break. Show a preview of parsed CSV columns and let the user remap Date, Description, Debit, Credit, Reference fields before importing.

**Why:** A slight format change from HDFC (extra column, renamed header) currently breaks the entire import.

### 5. Budget vs. Actuals
Set a monthly budget per expense category. Show progress bars on the dashboard comparing budgeted vs actual spending. Needs a new `data/budgets.json` config and a budget section on the dashboard.

**Why:** This is the core value prop of a personal finance app — knowing if you're on track.

### 6. Raw Ledger File Viewer/Editor
An "Advanced" page to view and directly edit the raw `journal.ledger` text file with syntax highlighting. Safety valve for manual corrections since .ledger is the source of truth.

**Why:** Currently there's no way to fix mistakes in the ledger file without a text editor. This is the escape hatch.

## Nice-to-Haves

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

### 12. Rule Tweaking in Review
Inline regex editing before saving auto-generated rules. The rules page already supports editing, so this is a small UX improvement.

### 13. Error Handling Improvements
- Partial import: skip bad rows, report errors per row
- Ledger parse errors surfaced in UI
- Backup restore on write failure
- SQLite rehydration failure UI notification
