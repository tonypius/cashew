# Cashew: Phase 2 Product Specification & Schema
## Deep Dive: Analytics, UI, and Database Architecture

### 1. Dashboard & Analytics Specifications (5-Year Scope)
Leveraging a 5-year historical dataset transforms Cashew from a monthly budgeter to a long-term wealth analyzer.

* **Executive Summary (Home View):**
    * **Net Worth at a Glance:** 12-month trailing area chart of Total Assets minus Liabilities.
    * **Cash Flow Waterfall:** Bar chart comparing current month Income vs. Expense against a 6-month trailing average.
    * **KPI Sparklines:** Liquid Cash, Credit Debt, Burn Rate, and Savings Rate.
* **Cash Flow River (Sankey Diagram):**
    * Visual mapping of income splitting into Fixed Expenses, Variable Expenses, and Investments. Helps instantly identify structural budget flaws.
* **Long-Term Trends & Seasonality:**
    * **GitHub-Style Heatmap:** A 365-day grid tracking daily spending density to visualize impulse buying and "No Spend Days".
    * **YoY Seasonality Overlay:** Line chart layering multiple years over Jan-Dec to spot recurring seasonal spikes (e.g., Diwali, tax season).
    * **Category Inflation Tracker:** 60-month moving average on specific categories (like Groceries) to monitor lifestyle creep.
* **Recurring Radar:**
    * Auto-detects and isolates subscriptions/EMIs by querying the DB for identical vendors occurring ~30 days apart.
* **Budget Pacing:**
    * Visual progress indicators mapping category utilization against the percentage of the month elapsed.
* **Asset Allocation:**
    * Donut chart breaking down Liquid, Equity, Debt, and Real Estate against predefined target ratios.

### 2. In-Memory SQLite Schema (Double-Entry / PTA)
Cashew uses a plain text `.ledger` file as the permanent Source of Truth. Upon application load, Tauri parses this file into an in-memory SQLite database to enable blazing-fast SQL aggregations for the frontend.

#### Schema Definitions

**Table: `accounts`**
(In PTA, categories are just Expense/Income accounts)
* `id` (TEXT PRIMARY KEY) - e.g., 'Assets:HDFC', 'Expenses:Dining'
* `name` (TEXT)
* `type` (TEXT) - Enum: Asset, Liability, Income, Expense, Equity
* `currency` (TEXT) - Default: 'INR'

**Table: `transactions`**
* `id` (TEXT PRIMARY KEY) - Generated UUID
* `date` (DATE) - Transaction date
* `payee` (TEXT) - Raw string from bank statement
* `note` (TEXT) - Optional user note
* `is_cleared` (BOOLEAN) - Reconciled flag
* `auto_categorized` (BOOLEAN) - True if processed by LLM/Regex engine

**Table: `postings` (The Double-Entry Split)**
Each transaction has at least two postings (e.g., -500 from Assets:HDFC, +500 to Expenses:Dining)
* `id` (TEXT PRIMARY KEY)
* `transaction_id` (TEXT) - Foreign Key to `transactions`
* `account_id` (TEXT) - Foreign Key to `accounts`
* `amount` (REAL) - Positive for debit, negative for credit (or vice versa, strictly enforced)

**Table: `rules` (The LLM Generated Logic)**
* `id` (TEXT PRIMARY KEY)
* `regex_pattern` (TEXT) - e.g., '(?i)zomato'
* `target_account_id` (TEXT) - Where to route matched payees
* `confidence_threshold` (INTEGER) - Saved from Ollama JSON output
