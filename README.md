# Cashew

Local-first personal finance manager for Indian banking. Plain text accounting with a modern web UI.

Built with SvelteKit 2, Svelte 5, TypeScript, better-sqlite3, TailwindCSS v4, Chart.js, Ollama, and Docling.

## Features

### Import
- Drag-and-drop CSV and PDF import
- Bank profile selector (HDFC Debit, ICICI Credit Card, SBI Account, Custom)
- Dynamic column mapping — map any CSV columns to date/description/debit/credit/reference
- Password-protected PDF support (Docling extracts tables, pypdf removes passwords)
- Hash-based duplicate detection
- Per-row error tracking (missing date, no amount, parse failures)

### Categorization
- Regex rule engine — pattern-to-account matching
- Auto-rule generation on categorize
- Rule tweaking — inline regex editing before saving
- Bulk apply — categorize all transactions with the same payee in one click
- AI auto-categorization via local Ollama (batch classification with confidence scores)
- Smart rule generation — AI suggests broader regex patterns (e.g., "swiggy" matches "SWIGGY ORDER #1234" and "Swiggy Instamart")

### Review Inbox
- Uncategorized transaction queue with pagination
- AI suggestion badges with confidence colors (green >= 90%, yellow >= 70%)
- Keyboard navigation (j/k or arrows, Tab to cycle categories, Enter to confirm)
- Bulk apply with rule preview

### Dashboard
- Net worth timeline (area chart)
- Monthly cash flow (bar chart)
- Spending by category (doughnut chart)
- Vendor deep dive (search + table)
- Budget vs actuals with color-coded progress bars
- Time range selector (3/6/12 months, all time)
- 4 stat cards (net worth, income, expenses, needs review)

### Transactions
- Full transaction list with search, filter, pagination
- Filter by account, date range, state
- Manual entry form

### Rules
- Rule manager (list, edit, delete)
- Regex pattern testing
- Auto-generated on categorize with optional AI enhancement

### Settings
- Category manager — add, rename, delete hierarchical categories
- Monthly budget editor per expense category
- AI/LLM settings — toggle, Ollama URL, model selector, confidence threshold, connection test
- PDF password storage for encrypted statements

### Advanced
- Raw ledger viewer/editor — full-height monospace editor with parse warnings
- Ledger CLI compatible `.ledger` file format (source of truth)
- SQLite in-memory cache hydrated from ledger file
- Automated backups before every write
- Backup restore on write failure

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | SvelteKit 2, Svelte 5 (runes), TailwindCSS v4 |
| Charts | Chart.js (area, bar, doughnut) |
| Database | better-sqlite3 (in-memory, hydrated from ledger) |
| CSV Parsing | PapaParse |
| AI/LLM | Ollama (local REST API, structured JSON output) |
| PDF Extraction | Docling + pypdf (Python subprocess) |
| Source of Truth | Plain text `.ledger` files (Ledger CLI compatible) |
| Language | TypeScript (frontend + backend), Python (PDF extraction) |

## Project Structure

```
cashew/
├── src/
│   ├── lib/
│   │   ├── components/
│   │   │   ├── charts/          # AreaChart, BarChart, DoughnutChart, ChartWrapper
│   │   │   ├── dropzone/        # File upload dropzone
│   │   │   └── ui/              # Button, Card, Badge
│   │   ├── server/
│   │   │   ├── app-state.ts     # Singleton: db instance, rules cache
│   │   │   ├── backup.ts        # File backup before writes
│   │   │   ├── budgets.ts       # Budget CRUD (data/budgets.json)
│   │   │   ├── categories.ts    # Category CRUD (data/categories.json)
│   │   │   ├── db.ts            # SQLite queries, dashboard aggregation
│   │   │   ├── duplicate.ts     # SHA-256 hash-based duplicate detection
│   │   │   ├── import.ts        # CSV parsing with bank profiles
│   │   │   ├── ledger.ts        # Parse/format/write .ledger files
│   │   │   ├── ollama.ts        # Ollama client + settings manager
│   │   │   └── rules.ts         # Regex rule engine
│   │   ├── constants.ts         # Bank profiles, default accounts, paths
│   │   └── types.ts             # TypeScript interfaces
│   └── routes/
│       ├── +page.svelte         # Dashboard
│       ├── +layout.svelte       # Nav layout
│       ├── import/              # CSV/PDF import (3-step wizard)
│       │   └── pdf/             # PDF extraction endpoint
│       ├── transactions/        # Transaction list
│       ├── review/              # Review inbox (categorize + AI suggestions)
│       ├── rules/               # Rule manager
│       ├── settings/            # Categories, budgets, AI config, PDF password
│       ├── ledger/              # Raw ledger editor
│       ├── manual/              # Manual transaction entry
│       └── api/
│           ├── accounts/        # GET accounts
│           ├── categories/      # CRUD categories
│           ├── budgets/         # CRUD budgets
│           ├── dashboard/       # GET dashboard data
│           ├── settings/        # GET/PUT app settings
│           └── ai/suggest/      # POST AI classification
├── scripts/
│   └── pdf-extract.py          # Docling PDF table extraction
├── data/                        # Runtime data (gitignored)
│   ├── journal.ledger           # Source of truth
│   ├── rules.rules              # Regex rules
│   ├── categories.json          # Category list
│   ├── budgets.json             # Budget limits
│   ├── settings.json            # AI config, PDF password
│   └── backups/                 # Auto-backups
└── docs/
    ├── DESIGN.md                # Wise-inspired design system
    ├── phase2-roadmap.md        # Feature roadmap
    └── pdf-process/             # Reference Docling implementation
```

## Getting Started

### Prerequisites

- Node.js 18+
- Python 3.10+ (for PDF import only)

### Install

```bash
npm install
```

### PDF Import Dependencies (Optional)

```bash
pip install pypdf docling pandas openpyxl
```

### AI Categorization (Optional)

Install [Ollama](https://ollama.com) and pull a model:

```bash
ollama pull llama3.2
```

Enable AI in Settings after starting the app.

### Development

```bash
npm run dev
```

Open http://localhost:5173

### Build

```bash
npm run build
npm run preview
```

### Tests

```bash
npm test
```

## How It Works

### Data Flow

1. **Import**: CSV/PDF → parse rows → duplicate check → preview → confirm
2. **Categorize**: regex rules first → AI fallback (if enabled) → review queue for remainder
3. **Store**: all writes go to `data/journal.ledger` (plain text) → SQLite rehydrated from file
4. **Backup**: automatic backup to `data/backups/` before every write operation

### Amount Format

All amounts stored as paisa (INR * 100) to avoid floating point errors. Displayed as `₹1,234.56` using `en-IN` locale formatting.

### Ledger Format

Transactions stored in Ledger CLI compatible format:

```
2026/04/01 * (NEFT123) SWIGGY ORDER #1234
    Expenses:Food:Dining            INR 450.00
    Assets:Bank:SBI                 INR -450.00
```

## Design System

Wise-inspired with lime green (`#9fe870`) accent, pill buttons, 30px card radius, near-black text (`#0e0f0c`) on white. See `docs/DESIGN.md` for full spec.

## License

Private
