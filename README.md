# Cashew

Local-first personal finance manager for Indian banking. Plain text accounting with a modern web UI.

Built with SvelteKit 2, Svelte 5, TypeScript, better-sqlite3, TailwindCSS v4, ECharts 6, Ollama, and Docling.

## Features

### Import
- Drag-and-drop CSV and PDF import
- Bank profile selector (HDFC Debit, ICICI Credit Card, SBI Account, Custom) for CSV
- **Handlebars template engine for PDF** — Paisa-style pipeline with 14 built-in bank templates
- Built-in templates: HDFC (XLS/PDF), ICICI Credit Card, SBI Account, SBI Credit Card, IDFC Credit Card, Paytm, Zerodha, Kuvera, NPS, CAS (Mutual Fund), Value Research, Mint, 26AS
- Position-based PDF extraction using pdfjs-dist — reconstructs tabular rows from (x,y) coordinates
- Full document grid preview — see ALL extracted rows and columns before templating
- Live template editor — write/edit Handlebars templates with render preview
- Template helpers: `isDate`, `date`, `amount`, `textRange`, `regexpMatch`, `regexpTest`, `eq`, `ne`, `trim`, `replace`, `negate`, `findAbove`, `findBelow`, and more
- Custom template save/reuse — save your Handlebars templates for recurring statements
- PDF password support — stored per template, editable on upload
- Dynamic column mapping for CSV — map any columns to date/description/debit/credit/reference
- Supports date formats: DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY, YYYY-MM-DD, DD Mon YY, DD Mon YYYY
- Hash-based duplicate detection
- Per-row error tracking (missing date, no amount, parse failures)
- Balance validation — all imported transactions enforce double-entry balance-to-zero
- Progress bar with animated loader during import confirmation
- Legacy ledger import script (`scripts/import-ledger.ts`) for migrating from other tools
  - `--account <account>` — contra account for single-posting transactions (required if any exist)
  - `--no-ai` — skip Ollama AI classification
  - `--names Tony,Priya` — extract person names from account paths as tags
  - Auto-syncs `categories.json` with all accounts after import

### AI Categorization (Ollama)
- Two-stage pipeline: clean messy bank statement text → classify to real ledger accounts
- Merchant name cleaning — fixes word splits, strips gateway clutter, expands abbreviations, drops location codes
- Parallel workers — each transaction classified independently via `/api/generate` for maximum throughput
- `num_predict: 45` circuit breaker prevents runaway output
- Deterministic engine: `temperature: 0.0`, JSON schema guardrails, enum-locked categories
- Dynamic category enum from ledger accounts — model picks from your real account hierarchy
- Cleaned merchant name stored as payee, original raw text preserved in metadata (`rawPayee`)
- Confidence threshold (configurable, default 80%) — auto-categorize above, review below
- AI feedback loop — corrections logged as few-shot examples injected into future prompts
- Auto-rule promotion — 3+ accepted AI suggestions for same payee auto-generates permanent regex rule
- Accuracy dashboard — total/accepted/corrected/auto-promoted stats
- Recommended model: `qwen3.5:9b` (MoE architecture, 3B-speed with 9B reasoning)

### Categorization
- Regex rule engine — pattern-to-account matching
- Auto-rule generation on categorize
- Rule tweaking — inline regex editing before saving
- Bulk apply — categorize all transactions with the same payee in one click

### Review Inbox
- Uncategorized transaction queue with pagination
- Debit/credit indicators with bank account info on each transaction
- Inline tagging — add `#tags` while categorizing, preserved through categorization
- AI suggestion badges with confidence colors (green >= 90%, yellow >= 70%)
- AI-suggested regex pre-filled in rule prompt
- Keyboard navigation (j/k or arrows, Tab to cycle categories, Enter to confirm)
- Bulk apply with rule preview
- Apply saved rule to all matching pending transactions in one click

### Analytics Lab
7-tab analytics page with time range selector (3M/6M/1Y/3Y/5Y/FY/All). The root `/` redirects to `/analytics`. Info tooltips on every widget explain what each metric shows.

**Summary** — 4 KPI cards with sparklines (net worth, income, burn, savings rate), budget pacing bars, financial health score gauge (A-D) with breakdown, net worth timeline area chart

**Cash Flow** — Sankey diagram (income sources → expense categories → savings), monthly waterfall chart showing step-by-step income depletion

**Trends** — Year-over-year seasonality overlay (spot Diwali/tax spikes), category inflation tracker with 6-month moving average, GitHub-style spending density heatmap (daily)

**Categories** — Spending treemap (proportional rectangles), doughnut chart, stacked bar chart (category composition over time)

**Recurring** — Fixed vs variable spending split, upcoming bills calendar strip, full recurring transaction table with cadence detection

**Projections** — Budget velocity (at-this-rate month-end projection), net worth 6-month forecast with variance-based confidence band

**Vendors** — Searchable merchant rankings table with total spend, transaction count, and average per visit

All expense metrics exclude `#refund` and `#reimbursement` tagged transactions. Emergency fund uses liquid assets (Bank + Checking accounts only).

### Transactions
- Full transaction list with search, filter, pagination
- Filter by account, date range, state
- Debit/credit indicators — each row shows direction (↓ Debit / ↑ Credit) with source/destination bank account
- Category column showing expense/income account alongside the bank account
- Bulk edit — select transactions (including "select all matching filters") and apply changes in one shot:
  - Replace category (expense/income account)
  - Replace bank account (asset/liability account)
  - Set date, state, or tags
  - Duplicate-account detection — flags transactions where both postings share the same account
- Tag system — add `#tags` to transactions, stored in ledger metadata
- Inline tag editing with `#tag` format
- Manual entry form

### Rules
- Rule manager (list, edit, delete)
- Regex pattern testing
- Auto-generated on categorize with optional AI enhancement

### Settings
- Category manager — add, rename, delete hierarchical categories
- Monthly budget editor per expense category
- AI/LLM settings — toggle, Ollama URL, model selector, confidence threshold, connection test
- AI accuracy stats with progress bar
- PDF password storage per template for encrypted statements

### Advanced
- Raw ledger viewer/editor — full-height monospace editor with parse warnings
- Ledger CLI compatible `.ledger` file format (source of truth)
- Multi-file ledger — transactions split by year-month into `data/ledger/YYYY-MM.ledger`, main `journal.ledger` uses `include` directives
- Auto-migration — single-file journals are automatically split on first startup
- SQLite in-memory cache hydrated from ledger files
- Automated backups before every write (directory-based, captures all month files)
- Backup restore on write failure

### UI
- Dark mode — CSS variables with system preference detection, Wise green adapts to `#7bc043`
- Mobile responsive — bottom sheet navigation, responsive grids, touch-friendly
- Wise-inspired design system — lime green accent, pill buttons, 30px card radius

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | SvelteKit 2, Svelte 5 (runes), TailwindCSS v4 |
| Charts | ECharts 6 (all chart types — area, bar, pie, sankey, treemap, gauge, heatmap, forecast) |
| Database | better-sqlite3 (in-memory, hydrated from ledger) |
| CSV Parsing | PapaParse |
| PDF Extraction | pdfjs-dist (position-based text extraction with coordinate grouping) |
| Template Engine | Handlebars (Paisa-compatible bank statement templates) |
| AI/LLM | Ollama (local REST API, structured JSON output, qwen2.5-coder) |
| Source of Truth | Plain text `.ledger` files (Ledger CLI compatible, `include` directives) |
| Language | TypeScript (frontend + backend) |

## Project Structure

```
cashew/
├── src/
│   ├── lib/
│   │   ├── components/
	│   │   │   ├── charts/          # EChartsBase, NetWorthArea, CashFlowBar, CategoryPie
	│   │   │   │                    # SparkLine, SankeyFlow, SpendTreemap, WaterfallBar
	│   │   │   │                    # CategoryStackedBar, YoYLines, InflationLine
	│   │   │   │                    # ForecastArea, GaugeChart, CalendarHeatmap
│   │   │   ├── dropzone/        # File upload dropzone
│   │   │   └── ui/              # Button, Card, Badge, AlertBar, BillsStrip
│   │   │                        # BudgetVelocity, TimeRangeSelect
│   │   ├── server/
	│   │   │   ├── analytics.ts     # Analytics queries (7 tab data functions, tag exclusion, health score)
│   │   │   ├── app-state.ts     # Singleton: db instance, rules cache
│   │   │   ├── anomalies.ts     # Spending anomaly detection
│   │   │   ├── backup.ts        # File backup before writes
│   │   │   ├── budgets.ts       # Budget CRUD (data/budgets.json)
│   │   │   ├── categories.ts    # Category CRUD (data/categories.json)
	│   │   │   ├── db.ts            # SQLite queries, transaction management
│   │   │   ├── duplicate.ts     # SHA-256 hash-based duplicate detection
│   │   │   ├── import.ts        # CSV parsing with bank profiles
│   │   │   ├── pdf-extract.ts   # Position-based PDF text extraction (pdfjs-dist)
│   │   │   ├── pdf-templates.ts # PDF template CRUD with 14 built-in bank templates
│   │   │   ├── handlebars-render.ts # Handlebars template rendering pipeline
│   │   │   ├── template-helpers.ts  # Handlebars helpers (isDate, amount, textRange, etc.)
│   │   │   ├── ledger.ts        # Parse/format/write .ledger files
│   │   │   ├── ollama.ts        # Ollama v2 client + settings + feedback
│   │   │   ├── recurring.ts     # Recurring transaction detection
│   │   │   └── rules.ts         # Regex rule engine
│   │   ├── constants.ts         # Bank profiles, default accounts
│   │   └── types.ts             # TypeScript interfaces
│   └── routes/
	│       ├── +page.svelte         # Redirects to /analytics
	│       ├── analytics/           # Analytics Lab (7 tabs: Summary, Cash Flow, Trends, Categories, Recurring, Projections, Vendors)
│       ├── +layout.svelte       # Nav layout + dark mode
│       ├── import/              # CSV/PDF import (Handlebars templates for PDF, column mapping for CSV)
│       ├── transactions/        # Transaction list + tags
│       ├── review/              # Review inbox (categorize + AI suggestions)
│       ├── rules/               # Rule manager
│       ├── settings/            # Categories, budgets, AI config, PDF password
│       ├── ledger/              # Raw ledger editor
│       ├── manual/              # Manual transaction entry
│       └── api/
│           ├── accounts/        # GET accounts
	│           ├── analytics/       # GET summary, overview, cashflow, trends, categories, projections, vendors
│           ├── anomalies/       # GET spending anomalies
│           ├── categories/      # CRUD categories
│           ├── budgets/         # CRUD budgets
│           ├── pdf-templates/   # CRUD PDF import templates
│           ├── recurring/       # GET recurring transactions
│           ├── settings/        # GET/PUT app settings
│           ├── tags/            # GET/PUT tags
│           └── ai/suggest/      # POST AI classification
├── scripts/
│   └── import-ledger.ts         # Legacy ledger migration tool
├── data/                        # Runtime data (gitignored)
│   ├── journal.ledger           # Include directives (source of truth entry point)
│   ├── ledger/                  # Monthly transaction files
│   │   ├── 2025-11.ledger
│   │   ├── 2025-12.ledger
│   │   └── ...
│   ├── rules.rules              # Regex rules
│   ├── pdf-templates.json       # Saved PDF import templates
│   ├── categories.json          # Category list
│   ├── budgets.json             # Budget limits
│   ├── settings.json            # AI config, PDF password
│   ├── ai-corrections.json      # AI feedback loop data
│   └── backups/                 # Auto-backups (directory-based)
└── docs/
    ├── DESIGN.md                # Wise-inspired design system
    ├── phase2-roadmap.md        # Phase 2 (complete)
    ├── phase3-roadmap.md        # Phase 3 (complete)
    ├── phase4/                  # Phase 4 spec
    ├── superpowers/specs/       # Phase 4 design spec
    ├── superpowers/plans/       # Phase 4 implementation plan
    └── pdf-process/             # Reference Docling implementation
```

## Getting Started

### Prerequisites

- Node.js 18+
- [Ollama](https://ollama.com) (for AI categorization, optional)

### Install

```bash
npm install
```

### AI Categorization (Optional)

Install Ollama and pull the recommended model:

```bash
ollama pull qwen3.5:9b
```

Enable AI in Settings after starting the app. The model uses `temperature: 0.0` for deterministic classification and `keep_alive: 5m` for fast follow-up queries.

### Legacy Ledger Import

To migrate transactions from another tool's `.ledger` file:

```bash
# Basic import — preview first, then commit
npx tsx scripts/import-ledger.ts /path/to/old.ledger --account Assets:Bank:HDFC --no-ai --dry-run
npx tsx scripts/import-ledger.ts /path/to/old.ledger --account Assets:Bank:HDFC --no-ai
```

The `--account` flag is required when the source file contains single-posting transactions (expense or income only, no contra bank/credit-card account). The script synthesizes the missing posting with the inverted amount. The `--no-ai` flag skips Ollama classification for faster imports.

#### Tagging (`--tag`)

Apply a mandatory tag to all imported transactions:

```bash
npx tsx scripts/import-ledger.ts /path/to/old.ledger --tag #personal --account Assets:Bank:HDFC
```

The `#` prefix is auto-added if omitted (`--tag personal` works too). Duplicate tags are prevented — if a transaction already has the tag from name extraction or refund detection, it won't be added again.

#### Name Extraction (`--names`)

If your old ledger embeds person names in account paths (e.g., `Income:Tony:Salary`, `Expenses:Priya:Shopping`), the script extracts them as tags:

```bash
npx tsx scripts/import-ledger.ts /path/to/old.ledger --names Tony,Priya --dry-run
```

This converts:
- `Income:Tony:Salary` → account `Income:Salary` + tag `#tony`
- `Expenses:Priya:Food:Groceries` → account `Expenses:Food:Groceries` + tag `#priya`

Names are matched case-insensitively at any position in the account path. Bank accounts (`Assets:*`, `Liabilities:*`) are not normalized.

#### Refund Detection

The script auto-detects refund and reversal transactions by:
1. Matching accounts containing "Reversal" or "TxsReversal"
2. Matching payee names containing "refund", "reversed", "cancelled"
3. Pairing them with original transactions by vendor name + matching amount (within 5%) + within 90 days

Matched refunds become negative expenses in the original category tagged `#refund`. Unmatched refunds go to `Expenses:Uncategorized` tagged `#refund`.

#### Reimbursement Tagging

Business reimbursements (lump sums covering multiple transactions) are detected from accounts containing "Reimbursement". These are imported to `Expenses:Uncategorized` tagged `#reimbursement` for manual categorization in the review inbox.

#### Auto-Categorization

Uncategorized transactions are auto-categorized in two passes:
1. **Rules first** — matched against existing rules in `data/rules.rules`, tagged `#rule-matched`
2. **AI fallback** — if Ollama is running, remaining uncategorized payees are classified using the deterministic engine, tagged `#ai-pending`

All auto-categorized transactions are left in `uncleared` state so they appear in the review inbox for human validation.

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
3. **Store**: all writes go to `data/ledger/YYYY-MM.ledger` files (plain text, split by month) → SQLite rehydrated via `include` directives in `data/journal.ledger`
4. **Backup**: automatic backup to `data/backups/` before every write operation (captures all month files)
5. **Feedback**: user corrections logged → injected as few-shot examples → auto-promote to rules at 3 accepts

### Amount Format

All amounts stored as paisa (INR * 100) to avoid floating point errors. Displayed as `₹1,234.56` using `en-IN` locale formatting.

### Ledger Format

Transactions stored in Ledger CLI compatible format, split by month:

```
; data/journal.ledger (entry point)
include ledger/2026-03.ledger
include ledger/2026-04.ledger

; data/ledger/2026-04.ledger
2026/04/01 * (NEFT123) SWIGGY ORDER #1234
    ; tags: #dining #monthly
    Expenses:Food:Dining            INR 450.00
    Assets:Bank:SBI                 INR -450.00
```

### AI Pipeline

The Ollama client sends a strict system prompt that trains the model on Indian banking quirks (UPI references, IMPS, POS terminal IDs). Categories are dynamically extracted from the ledger as an enum — the model cannot hallucinate categories. JSON schema guardrails ensure the response always parses correctly. Corrections are stored in `data/ai-corrections.json` and injected into future prompts as few-shot examples.

## Design System

Wise-inspired with lime green (`#9fe870`) accent, pill buttons, 30px card radius, near-black text (`#0e0f0c`) on white. Dark mode uses `#7bc043` accent on `#0e0f0c` background. See `docs/DESIGN.md` for full spec.

## Development History

| Phase | Theme | Status | Key Deliverables |
|-------|-------|--------|-----------------|
| Phase 1 | MVP | Complete | SvelteKit app, ledger parser, SQLite, CSV import, dashboard skeleton |
| Phase 2 | Core Features | Complete | Bank profiles, duplicate detection, regex rules, review inbox, dashboard charts, budgets |
| Phase 3 | AI & Polish | Complete | Ollama v2 (deterministic), AI feedback loop, recurring detection, anomaly detection, dark mode, mobile responsive, tags |
| Phase 4 | Analytics | Complete | Dashboard KPI cards, Analytics Lab with 6 tabs, Chart.js charts, financial year support, net worth forecasting |
| Phase 5 | Analytics Revamp | Complete | Merged dashboard into 7-tab analytics, migrated Chart.js → ECharts, fixed net worth/emergency fund/savings rate calculations, added #refund/#reimbursement exclusion across all metrics, info tooltips on every widget, vendors tab |
| Phase 6 | UX & Data | Complete | Category-aware bulk edit (replace category/bank account independently), multi-file ledger with month-based splitting, directory-based backups, duplicate-account detection |
| Phase 7 | PDF Import | Complete | Paisa-style Handlebars template pipeline for PDF import, position-based extraction via pdfjs-dist, 14 built-in bank templates (HDFC, SBI, ICICI, IDFC, Paytm, Zerodha, etc.), full grid preview, live template editor |

## License

Private
