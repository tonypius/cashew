# Cashew MVP Design Spec

## Summary

Cashew is a local-first, privacy-centric personal finance manager for the Indian banking context. It uses Plain Text Accounting (PTA) for mathematical rigor, an in-memory SQLite cache for fast queries, and a regex-based rule engine for transaction categorization. The MVP focuses on the core data pipeline: import, categorize, review, store.

## Architecture

**Single SvelteKit app** running on localhost. Server routes handle all backend logic — CSV parsing, rule execution, .ledger file management, SQLite queries. One process, one codebase.

- **Framework**: SvelteKit with server routes
- **CSV Parsing**: papaparse
- **Database**: better-sqlite3 (in-memory, hydrated from .ledger on startup)
- **Source of Truth**: `journal.ledger` plain text file (Ledger CLI compatible)
- **Rules**: `rules.rules` plain text file, cached in SQLite for fast matching
- **Design System**: Wise-inspired (lime green `#9fe870`, near-black `#0e0f0c`, pill buttons, scale hover)

### Data Flow

1. **Import**: CSV → parse with bank profile → map columns → detect duplicates → run regex rules → write .ledger → rehydrate SQLite
2. **Query**: UI → server route → SQLite (fast reads) → JSON response
3. **Review**: uncategorized txns → user picks category → generate regex rule → save to .rules + .ledger

## Project Structure

```
cashew/
├── src/
│   ├── lib/
│   │   ├── server/
│   │   │   ├── db.ts            # SQLite init, hydration, queries
│   │   │   ├── ledger.ts        # .ledger file read/write/append
│   │   │   ├── rules.ts         # Regex rule engine (.rules file)
│   │   │   ├── import.ts        # CSV parsing, bank profiles, mapping
│   │   │   ├── duplicate.ts     # Duplicate detection (hashing)
│   │   │   └── backup.ts        # Timestamped .bak creation
│   │   ├── components/
│   │   │   ├── ui/              # Button, Card, Input, Badge, etc.
│   │   │   ├── dropzone/        # File upload component
│   │   │   ├── transactions/    # Transaction list, row, status
│   │   │   └── rules/           # Rule editor, rule list
│   │   ├── types.ts             # Shared TypeScript types
│   │   └── constants.ts         # Bank profiles, default categories
│   ├── routes/
│   │   ├── +layout.svelte       # App shell (sidebar + header)
│   │   ├── +page.svelte         # Dashboard (Phase 2 placeholder)
│   │   ├── import/
│   │   │   ├── +page.svelte     # Import dropzone + column mapper
│   │   │   └── +server.ts       # POST /import (CSV processing)
│   │   ├── transactions/
│   │   │   ├── +page.svelte     # Transaction list with filters
│   │   │   └── +server.ts       # GET/POST transaction endpoints
│   │   ├── review/
│   │   │   ├── +page.svelte     # "Needs Review" inbox
│   │   │   └── +server.ts       # Categorize + rule generation
│   │   ├── rules/
│   │   │   ├── +page.svelte     # Rule manager UI
│   │   │   └── +server.ts       # CRUD for rules
│   │   └── api/
│   │       ├── accounts/+server.ts
│   │       └── stats/+server.ts
│   └── app.html
├── data/                         # Runtime data (gitignored)
│   ├── journal.ledger
│   ├── rules.rules
│   ├── config.json
│   └── backups/
├── static/
└── svelte.config.js
```

## Data Model

### .ledger File (Source of Truth)

Standard Ledger CLI format:

```
; Cashew Journal

2026/05/01 * Swiggy
    ; Source: import
    ; UUID: a1b2c3
    Expenses:Food:Dining          INR 450.00
    Assets:Bank:HDFC              INR -450.00

2026/05/02 * Salary Credit
    Assets:Bank:HDFC              INR 75,000.00
    Income:Salary                 INR -75,000.00

2026/05/03 ! Amazon India
    Expenses:Shopping:Electronics  INR 2,499.00
    Expenses:Shopping:Groceries    INR 850.00
    Assets:Bank:ICICI              INR -3,349.00
```

Key Ledger CLI principles applied:
- Accounts = Categories (no separate categories table)
- Amounts stored as integers (paisa) to avoid floating point errors
- Transaction states: `*` cleared, `!` pending, uncleared (no marker)
- Metadata via tags (`; Source: import`, `; UUID: abc123`)
- Standard date format, two-space separation between account and amount
- Compatible with `ledger -f journal.ledger bal`

### .rules File

```
; Cashew categorization rules
; Format: regex_pattern  →  Account

swiggy|zomato|uber eats        Expenses:Food:Dining
amazon.*grocer                 Expenses:Shopping:Groceries
uber(?!.*eats)                 Expenses:Transport:Taxi
salary|payroll                 Income:Salary
```

### SQLite Schema (Read Cache)

SQLite is strictly a read cache. All writes go to .ledger file first. Rehydrated on startup.

```sql
CREATE TABLE accounts (
    id INTEGER PRIMARY KEY,
    name TEXT UNIQUE NOT NULL,        -- "Expenses:Food:Dining"
    type TEXT NOT NULL                -- "asset"|"liability"|"income"|"expense"
);

CREATE TABLE transactions (
    id INTEGER PRIMARY KEY,
    date TEXT NOT NULL,               -- ISO: "2026-05-01"
    payee TEXT NOT NULL,
    note TEXT,
    state TEXT DEFAULT 'uncleared',   -- "cleared"|"pending"|"uncleared"
    code TEXT,                        -- Reference/cheque no e.g. "(123)"
    hash TEXT UNIQUE,                 -- sha256(date+amount+payee+account), NULL for manual
    metadata TEXT                     -- JSON: {"source":"import","uuid":"abc123"}
);

CREATE TABLE postings (
    id INTEGER PRIMARY KEY,
    transaction_id INTEGER REFERENCES transactions(id),
    account TEXT NOT NULL,            -- "Expenses:Food:Dining" (denormalized)
    amount INTEGER NOT NULL,          -- Paisa (INR * 100). 450.00 → 45000
    commodity TEXT DEFAULT 'INR',
    note TEXT,
    virtual INTEGER DEFAULT 0         -- 0=real, 1=virtual, 2=balanced virtual
);

CREATE TABLE rules_cache (
    id INTEGER PRIMARY KEY,
    pattern TEXT NOT NULL,
    account TEXT NOT NULL,
    priority INTEGER DEFAULT 0
);
```

### TypeScript Types

```ts
interface Transaction {
    id: number;
    date: string;
    payee: string;
    note?: string;
    state: "cleared" | "pending" | "uncleared";
    code?: string;
    postings: Posting[];
}

interface Posting {
    account: string;       // "Expenses:Food:Dining"
    amount: number;        // Paisa (integer)
    commodity: string;     // "INR"
    note?: string;
}

interface ImportRow {
    date: string;
    payee: string;
    debit?: number;
    credit?: number;
    reference?: string;
    raw: Record<string, string>;
}

interface BankProfile {
    name: string;           // "HDFC Debit"
    dateColumn: string;
    descriptionColumn: string;
    debitColumn: string;
    creditColumn: string;
    referenceColumn?: string;
    dateFormat: string;
    account: string;        // Default account: "Assets:Bank:HDFC"
}
```

## API Design

### Import Pipeline

```
POST /api/import
  Body: FormData { file, bankProfile }
  Response: { transactions: ImportRow[], duplicates: number }

PUT /api/import/confirm
  Body: { transactions: ImportRow[], bankProfile: string }
  Response: { categorized: number, review: number, rulesGenerated: number }
```

### Transactions

```
GET  /api/transactions
  Query: ?page&limit&account&dateFrom&dateTo&search
  Response: { transactions: Transaction[], total: number }

POST /api/transactions
  Body: { date, payee, postings: [{ account, amount }] }
  Response: Transaction
```

### Review Inbox

```
GET  /api/review
  Query: ?page&limit
  Response: { transactions: Transaction[], total: number }

POST /api/review/categorize
  Body: { transactionId, account, generateRule: true }
  Response: { transaction: Transaction, ruleGenerated: boolean }

POST /api/review/bulk
  Body: { payee, account }
  Response: { updated: number, ruleGenerated: boolean }
```

### Rules & Accounts

```
GET    /api/rules              → Rule[]
PUT    /api/rules/:id          → Rule
DELETE /api/rules/:id          → { ok: boolean }
GET    /api/accounts           → Account[]
GET    /api/stats              → { totalTransactions, totalAccounts, uncategorized, dateRange }
```

## Pages

| Route | Purpose |
|-------|---------|
| `/` | Dashboard placeholder with stats summary |
| `/import` | Dropzone → bank profile → column mapping → preview → confirm |
| `/transactions` | Paginated list with search, date filter, account filter |
| `/review` | Keyboard-first inbox for uncategorized transactions |
| `/rules` | List, edit, delete regex rules |
| `/manual` | Simple form for cash/manual entries |

## Bank Profiles (MVP)

Pre-built parsers for Indian banks:

| Bank | Format | Notes |
|------|--------|-------|
| HDFC Debit | CSV | Date, Narration, Withdrawal, Deposit, Balance |
| ICICI Credit | CSV | Date, Description, Debit, Credit |
| SBI Account | CSV | Txn Date, Description, Debit, Credit, Balance |

Each profile maps CSV columns to the internal `ImportRow` format. The column mapping UI allows manual remapping if the bank changes its format.

## MVP Scope

**In scope:**
- CSV import with bank profiles and column mapping
- Duplicate detection (hash-based)
- Regex rule engine with auto-rule generation from manual categorization
- Review inbox with keyboard navigation and bulk categorization
- Transaction list with filtering and search
- Manual entry form
- Standard Ledger CLI compatible .ledger output
- Automated backups before every write

**Out of scope (Phase 2):**
- Dashboards with charts (Tremor)
- Ollama AI integration for smart categorization
- Budget tracking
- Multi-account transfer detection
- Net worth timeline
- Vendor deep dive

## Error Handling

- Import failures: return specific error per row, allow partial import
- .ledger parse errors: log and skip malformed entries, surface in UI
- Backup before every .ledger write — if write fails, restore from backup
- SQLite rehydration failures: surface error, offer to re-parse .ledger
