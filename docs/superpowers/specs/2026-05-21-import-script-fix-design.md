# Import Script Fix — Design Spec

Date: 2026-05-21

## Problem

The CLI import script (`scripts/import-ledger.ts`) has three bugs that together produce broken data:

1. **Posting spacing bug** — `formatTransaction` uses `padEnd(30)` for account names. When an account is 30+ characters, no padding is added, the `INR` commodity merges with the account name, and the parser's 2-space requirement silently drops the posting. 19 distinct accounts are affected, causing 314 broken postings in the current journal.

2. **No contra account for single-posting transactions** — many source `.ledger` files contain transactions with only one posting (expense or income account, no bank/credit-card contra). The import script writes them as-is, producing 4,709 single-posting transactions in the journal (95% of total). Single-posting transactions break every double-entry query in the app (cash flow, net worth, budget pacing).

3. **categories.json never updated** — the file is a static list of 19 predefined accounts. New accounts created during import (AI classification, normalization, refund rewriting) are never added. The app's dropdowns and account lists are stale.

4. **AI classification has no opt-out** — Ollama runs automatically when detected, with no flag to skip it. This is slow on large imports and sometimes produces unwanted categorizations.

## Solution

Fix the CLI import script and re-import from the original `.ledger` source files.

### Changes

#### 1. Fix `formatTransaction` — dynamic column width

**File:** `scripts/import-ledger.ts` (also fix the same bug in `src/lib/server/ledger.ts`)

Replace hardcoded `padEnd(30)` with per-transaction dynamic width:

```typescript
function formatTransaction(txn: ParsedTransaction): string {
    const maxAccountLen = Math.max(...txn.postings.map(p => p.account.length), 30);
    // ...
    for (const posting of txn.postings) {
        const amountStr = formatAmount(posting.amount, posting.commodity);
        result += `    ${posting.account.padEnd(maxAccountLen + 2)}${amountStr}\n`;
    }
}
```

The `+ 2` guarantees at least 2 spaces between account and amount for the parser's `\s{2,}` requirement.

Apply the same fix to `src/lib/server/ledger.ts:formatTransaction`.

#### 2. `--account` flag for contra account backfill

Add a `--account <account>` CLI flag. When provided, the script checks every transaction after parsing:

- If a transaction has exactly 1 posting, synthesize a second posting using the flagged account with the inverted amount.
- If a transaction already has 2+ postings, leave it alone.

```typescript
// --account Assets:Bank:HDFC
for (const txn of newTxns) {
    if (txn.postings.length === 1) {
        const [p] = txn.postings;
        txn.postings.push({
            account: contraAccount,
            amount: -p.amount,
            commodity: p.commodity
        });
    }
}
```

The flag is **required** (error if omitted and single-posting transactions are detected). This forces the user to declare which account the statements belong to, preventing the "forgot to specify" problem.

Detection: after parsing the source file, if any transaction has fewer than 2 postings and `--account` is not set, print an error with the count and exit.

#### 3. `--no-ai` flag

Add a `--no-ai` flag that skips the Ollama classification step entirely. When set:
- Skip the Ollama availability check
- Skip AI classification
- Leave uncategorized transactions as `Expenses:Uncategorized`

When `--no-ai` is NOT set, behavior is unchanged (auto-detect Ollama, classify if available).

#### 4. Auto-update `categories.json`

After a successful (non-dry-run) import, scan ALL accounts in the updated journal and write them to `data/categories.json`, replacing the file contents.

```typescript
const allAccounts = new Set<string>();
for (const txn of [...existingTxns, ...newTxns]) {
    for (const posting of txn.postings) {
        allAccounts.add(posting.account);
    }
}
const sorted = [...allAccounts].sort();
writeFileSync(categoriesPath, JSON.stringify(sorted, null, 2) + '\n');
```

This runs after the journal is written, so it includes all accounts from both existing and newly imported transactions.

### Updated CLI interface

```
npx tsx scripts/import-ledger.ts <source.ledger> [options]

Options:
  --dry-run              Preview without writing
  --names Tony,Priya     Strip name segments from accounts, convert to tags
  --account <account>    Contra account for single-posting transactions (required if any exist)
  --no-ai                Skip AI classification
```

### Re-import procedure

1. Delete current `data/journal.ledger`
2. Re-import each original `.ledger` file with `--account` set to the correct source account
3. Verify with dry-run first

Example:
```bash
rm data/journal.ledger
npx tsx scripts/import-ledger.ts ~/statements/hdfc.ledger --names Tony --account Assets:Bank:HDFC --no-ai --dry-run
npx tsx scripts/import-ledger.ts ~/statements/hdfc.ledger --names Tony --account Assets:Bank:HDFC --no-ai
npx tsx scripts/import-ledger.ts ~/statements/sbi.ledger --names Tony --account Assets:Bank:SBI --no-ai
npx tsx scripts/import-ledger.ts ~/statements/icici-cc.ledger --names Tony --account Liabilities:CreditCard:ICICI --no-ai
```

### Files changed

| File | Change |
|------|--------|
| `scripts/import-ledger.ts` | Fix `formatTransaction`, add `--account`, add `--no-ai`, auto-update `categories.json` |
| `src/lib/server/ledger.ts` | Fix `formatTransaction` `padEnd` bug (same dynamic width fix) |

### Out of scope

- Web CSV import (`src/routes/import/`) — separate concern, uses bank profiles not ledger files
- Repairing existing journal in-place — re-import from originals is cleaner
- AI classification improvements — just making it optional, not changing behavior
