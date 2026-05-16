# Cashew Phase 2 Roadmap

> Status as of 2026-05-16. All must-haves, error handling, rule tweaking, and AI features complete.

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
| PDF import via Docling (table extraction, password support) | P3 |

## Remaining Nice-to-Haves

### Multi-Account Transfer Detection
Detect credit card bill payments (e.g., HDFC debit matching ICICI credit). Complex matching logic with many edge cases.

### Transaction Splitting
Split a single imported transaction into multiple categories (e.g., one Amazon bill into Electronics + Groceries). Complex multi-row UI with partial amounts.

### AI Confidence Training
Feedback loop: when user corrects an AI suggestion, use it to improve future classifications. Store corrections for few-shot prompting.
