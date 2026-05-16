Here is the expanded, highly detailed feature list. You can copy and paste this directly into your context window when working with Claude Code or Cursor. It breaks down the system into actionable development modules.

### Module 1: Data Ingestion & Parsing (The Dropzone)

Because we are relying on manual CSV/Excel uploads, this pipeline needs to be incredibly forgiving and robust.

* **Drag-and-Drop Interface:** A central UI zone to drop downloaded statements.
* **Bank Profile Selector:** A dropdown to select the source format (e.g., "HDFC Debit", "ICICI Credit Card", "SBI Account").
* **Dynamic Column Mapping (Crucial):** If a bank subtly changes its CSV format, the app shouldn't break. The UI should present a preview of the CSV and allow the user to manually remap core fields (Date, Description, Debit, Credit, Reference/Cheque No) before importing.
* **Duplicate Detection:** A hashing function that checks the `Date + Amount + Normalized Vendor String` against the existing `.ledger` database to prevent double-counting if you accidentally upload overlapping date ranges.
* **Multi-Account Import:** Ability to handle transfers between accounts (e.g., detecting a credit card bill payment from the HDFC account and matching it to the ICICI credit card receipt).

### Module 2: The Categorization Engine (Core Logic)

* **Regex Rule Execution Engine:** A fast Rust-based parser that tests incoming vendor strings against the `.rules` file.
* **Ollama API Integration:** A background service manager that checks if the Ollama daemon is running on `localhost:11434` before attempting AI fallback.
* **Batch AI Inference:** Instead of calling the LLM 50 times for 50 unclassified transactions, the backend batches them into a single JSON array prompt to save time and compute.
* **Transaction Splitting:** A UI feature to split a single imported transaction into multiple categories (e.g., splitting an Amazon bill into "Electronics" and "Groceries").

### Module 3: The "Needs Review" Inbox (Human-in-the-Loop)

This needs to be optimized for extreme speed so your monthly review takes seconds, not minutes.

* **Keyboard-First Navigation:** Up/Down arrows to move through uncategorized transactions, Tab to cycle options, Enter to confirm.
* **AI Suggestions Display:** Clearly display the AI's guessed category, the generated Regex rule, and the Confidence Score (color-coded green/yellow/red).
* **Rule Tweaking:** An inline input box where you can manually edit the AI's suggested Regex rule before hitting "Save & Apply".
* **Bulk Apply:** If the app finds 5 identical unclassified vendor strings (e.g., 5 Uber rides), categorizing one should instantly auto-resolve the other 4 in the inbox.

### Module 4: Ledger & Database Management

* **Strict Double-Entry Formatting:** The backend must format all saved transactions into strict Plain Text Accounting format (Assets, Liabilities, Income, Expenses).
* **Raw File Viewer:** An "Advanced" tab where you can view and directly edit the raw `journal.ledger` text file with syntax highlighting, just in case you need to make a manual correction.
* **Automated Backups:** Before the app appends *any* new data to the `.ledger` file, it creates a timestamped backup (e.g., `journal_20260516.bak`) in a hidden folder.
* **Manual Entry Form:** A simple form to log cash transactions or one-off expenses that won't appear on a bank statement.

### Module 5: Dashboards & Reporting (Tremor UI)

* **Global Net Worth Timeline:** An area chart showing the combined total of all Asset accounts minus Liability accounts over time.
* **Monthly Cash Flow:** A waterfall chart or simple bar chart comparing Total Income vs. Total Expenses for the current month.
* **Budget vs. Actuals:** Progress bars (using Tremor's `Tracker` or `ProgressBar` components) showing how close you are to your predefined limits for specific categories (e.g., Dining out: ₹8,000 / ₹10,000).
* **Vendor Deep Dive:** A search bar where you can type "Zomato" and instantly see a sum and timeline of all lifetime spending at that specific vendor.

### Module 6: Settings & Taxonomy

* **Category Manager:** A UI to add, rename, or delete categories. Must support hierarchical categories (e.g., `Expenses:Transport:Fuel` vs `Expenses:Transport:Taxi`).
* **Rule Manager:** A simple list view of all active regex rules with the ability to delete or edit them if a rule is catching the wrong transactions.
* **LLM Settings:** A configuration panel to type in the name of the Ollama model you want to use (e.g., swapping from `llama3.1:8b` to `qwen2.5-coder:7b`) and adjust the target confidence threshold (e.g., changing the auto-accept threshold from 85% to 95%).