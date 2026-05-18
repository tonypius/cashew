# Cashew Phase 2 Roadmap

> Status: **COMPLETE** as of 2026-05-18.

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
| Ollama AI classification (batch categorize, smart rules) | P3 |
| AI auto-categorize on import | P3 |
| AI suggestions in review inbox (confidence badges) | P3 |
| LLM settings panel (model, URL, threshold, connection test) | P3 |
| PDF import via Docling (code complete, detached pending deps) | P3 |

## Deferred

| Feature | Reason | Phase |
|---------|--------|-------|
| Transaction splitting | Complex multi-row UI, edge cases | Post-v3 |
| Multi-account transfer detection | Complex matching logic | Post-v3 |
| AI confidence training | Requires structured feedback loop | Phase 3 |
