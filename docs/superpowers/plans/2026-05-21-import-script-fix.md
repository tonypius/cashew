# Import Script Fix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the CLI ledger import script's formatting bug, add contra-account backfill for single-posting transactions, make AI classification optional, and auto-update categories.json.

**Architecture:** Modify two files — `scripts/import-ledger.ts` (CLI import script) and `src/lib/server/ledger.ts` (shared formatter). The shared `formatTransaction` fix prevents future spacing bugs. The CLI script gains `--account` and `--no-ai` flags plus a categories.json sync step at the end.

**Tech Stack:** TypeScript, Node.js, fs module, Ollama API

---

### Task 1: Fix `formatTransaction` in shared library

**Files:**
- Modify: `src/lib/server/ledger.ts:135-149`

The `padEnd(30)` breaks when account names are 30+ chars — no padding is added, the commodity merges with the account, and re-parsing silently drops the posting.

- [ ] **Step 1: Replace `padEnd(30)` with dynamic width**

In `src/lib/server/ledger.ts`, replace the `formatTransaction` function body (lines 135-149):

```typescript
function formatTransaction(txn: Transaction): string {
	const stateMarker = txn.state === 'cleared' ? ' * ' : txn.state === 'pending' ? ' ! ' : ' ';
	const codeStr = txn.code ? `(${txn.code}) ` : '';
	let result = `${txn.date.replace(/-/g, '/')}${stateMarker}${codeStr}${txn.payee}\n`;

	if (txn.metadata?.tags && Array.isArray(txn.metadata.tags) && txn.metadata.tags.length > 0) {
		result += `    ; tags: ${txn.metadata.tags.join(' ')}\n`;
	}

	const maxAcctLen = Math.max(...txn.postings.map(p => p.account.length), 30);
	for (const posting of txn.postings) {
		const amountStr = formatAmount(posting.amount, posting.commodity);
		result += `    ${posting.account.padEnd(maxAcctLen + 2)}${amountStr}\n`;
	}

	return result;
}
```

The `+ 2` guarantees at least 2 spaces between account and amount, satisfying the parser's `\s{2,}` requirement.

- [ ] **Step 2: Verify the app still builds**

Run: `cd /home/ubuntu/cashew && npx vite build 2>&1 | tail -5`
Expected: build succeeds with no errors

- [ ] **Step 3: Commit**

```bash
git add src/lib/server/ledger.ts
git commit -m "fix: use dynamic column width in formatTransaction to prevent posting spacing bug"
```

---

### Task 2: Fix `formatTransaction` in CLI import script

**Files:**
- Modify: `scripts/import-ledger.ts:135-150`

Same bug as Task 1 but in the CLI script's own copy of `formatTransaction`.

- [ ] **Step 1: Replace `padEnd(30)` with dynamic width**

In `scripts/import-ledger.ts`, replace the `formatTransaction` function (lines 135-150):

```typescript
function formatTransaction(txn: ParsedTransaction): string {
	const stateMarker = txn.state === 'cleared' ? ' * ' : txn.state === 'pending' ? ' ! ' : ' ';
	const codeStr = txn.code ? `(${txn.code}) ` : '';
	let result = `${txn.date.replace(/-/g, '/')}${stateMarker}${codeStr}${txn.payee}\n`;

	if (txn.metadata?.tags && txn.metadata.tags.length > 0) {
		result += `    ; tags: ${txn.metadata.tags.join(' ')}\n`;
	}

	const maxAcctLen = Math.max(...txn.postings.map(p => p.account.length), 30);
	for (const posting of txn.postings) {
		const amountStr = formatAmount(posting.amount, posting.commodity);
		result += `    ${posting.account.padEnd(maxAcctLen + 2)}${amountStr}\n`;
	}

	return result;
}
```

- [ ] **Step 2: Verify script still parses**

Run: `cd /home/ubuntu/cashew && npx tsx scripts/import-ledger.ts data/journal.ledger --dry-run 2>&1 | head -20`
Expected: script runs, shows transaction count, no parse errors

- [ ] **Step 3: Commit**

```bash
git add scripts/import-ledger.ts
git commit -m "fix: use dynamic column width in import script formatTransaction"
```

---

### Task 3: Add `--account` flag for contra account backfill

**Files:**
- Modify: `scripts/import-ledger.ts` — arg parsing section (lines 292-307) and post-normalization section

- [ ] **Step 1: Parse `--account` flag and `--no-ai` flag**

Replace the arg parsing block in `scripts/import-ledger.ts` (lines 292-307):

```typescript
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const noAi = args.includes('--no-ai');
const namesFlag = args.find((a) => a.startsWith('--names'));
let names: string[] = [];
if (namesFlag) {
	const val = namesFlag.includes('=') ? namesFlag.split('=')[1] : args[args.indexOf(namesFlag) + 1];
	if (val && !val.startsWith('--')) {
		names = val.split(',').map((n) => n.trim()).filter(Boolean);
	}
}
const accountFlag = args.find((a) => a.startsWith('--account'));
let contraAccount: string | null = null;
if (accountFlag) {
	contraAccount = accountFlag.includes('=') ? accountFlag.split('=')[1] : args[args.indexOf(accountFlag) + 1];
	if (contraAccount && contraAccount.startsWith('--')) contraAccount = null;
}
const sourcePath = args.find((a) => !a.startsWith('--'));

if (!sourcePath) {
	console.error('Usage: npx tsx scripts/import-ledger.ts <source.ledger> [--dry-run] [--names Tony,Priya] [--account Assets:Bank:HDFC] [--no-ai]');
	process.exit(1);
}
```

- [ ] **Step 2: Add backfill logic after account normalization**

Insert the following block after the account normalization section (after line 413, before the `// --- Step 3: Dedup ---` comment). This is after Step 2 (account normalization) in the script:

```typescript
// --- Contra account backfill for single-posting transactions ---
const singlePostingTxns = sourceTxns.filter(t => t.postings.length === 1);
if (singlePostingTxns.length > 0 && !contraAccount) {
	console.error(`\nERROR: ${singlePostingTxns.length} transactions have only one posting (no contra account).`);
	console.error('Use --account <account> to specify the contra account for these transactions.');
	console.error('Example: --account Assets:Bank:HDFC\n');
	process.exit(1);
}
if (singlePostingTxns.length > 0 && contraAccount) {
	let backfilled = 0;
	for (const txn of sourceTxns) {
		if (txn.postings.length === 1) {
			const [p] = txn.postings;
			txn.postings.push({
				account: contraAccount,
				amount: -p.amount,
				commodity: p.commodity
			});
			backfilled++;
		}
	}
	console.log(`\nContra account backfill: ${backfilled} transactions → ${contraAccount}`);
}
```

- [ ] **Step 3: Update the startup log line**

Replace the startup log block (around line 318-322):

```typescript
console.log(`\n=== Cashew Ledger Import v2 ===`);
console.log(`Source:   ${sourcePath}`);
console.log(`Target:   ${journalPath}`);
console.log(`Mode:     ${dryRun ? 'DRY RUN (no changes)' : 'LIVE'}`);
console.log(`Names:    ${names.length > 0 ? names.join(', ') : '(none)'}`);
console.log(`Account:  ${contraAccount || '(auto)'}`);
console.log(`AI:       ${noAi ? 'disabled' : 'auto-detect'}\n`);
```

- [ ] **Step 4: Test with dry-run**

Run: `cd /home/ubuntu/cashew && npx tsx scripts/import-ledger.ts data/journal.ledger --dry-run --no-ai 2>&1 | head -20`
Expected: shows the new header with Account and AI fields

Run: `cd /home/ubuntu/cashew && npx tsx scripts/import-ledger.ts data/journal.ledger --dry-run 2>&1 | head -5`
Expected: if single-posting txns exist, prints ERROR about needing --account

- [ ] **Step 5: Commit**

```bash
git add scripts/import-ledger.ts
git commit -m "feat: add --account flag for contra account backfill on single-posting transactions"
```

---

### Task 4: Add `--no-ai` flag to skip Ollama classification

**Files:**
- Modify: `scripts/import-ledger.ts` — AI classification section (lines 488-647)

- [ ] **Step 1: Guard the Ollama check and AI classification with `noAi` flag**

In the AI classification section, the Ollama availability check starts around line 488. Wrap the entire block in a `noAi` guard. Replace the section from `// Check if Ollama is available` through the end of the AI classification block with:

```typescript
// Check if Ollama is available
let ollamaAvailable = false;
let ollamaUrl = 'http://localhost:11434';
let ollamaModel = 'qwen2.5-coder:7b-instruct-q8_0';
const settingsPath = join(CWD, 'data', 'settings.json');
if (!noAi && existsSync(settingsPath)) {
	try {
		const settings = JSON.parse(readFileSync(settingsPath, 'utf-8'));
		ollamaUrl = settings.ollamaUrl || ollamaUrl;
		ollamaModel = settings.ollamaModel || ollamaModel;
	} catch { /* use defaults */ }
}
if (!noAi) {
	try {
		const res = await fetch(`${ollamaUrl}/api/tags`, { signal: AbortSignal.timeout(3000) });
		ollamaAvailable = res.ok;
	} catch {
		ollamaAvailable = false;
	}
}
```

Then in the condition that triggers AI classification (around line 548), change:

```typescript
if (stillUncategorized.length > 0 && ollamaAvailable && allKnownAccounts.size > 0) {
```

This already checks `ollamaAvailable`, which will be `false` when `--no-ai` is set, so AI is effectively skipped. No additional changes needed for the classification block itself.

Also update the fallback messages to mention `--no-ai`:

```typescript
} else if (stillUncategorized.length > 0 && !ollamaAvailable) {
	console.log(`  Ollama not available — skipping AI classification for ${stillUncategorized.length} transactions. Use --no-ai to suppress this message.`);
} else if (stillUncategorized.length > 0 && allKnownAccounts.size === 0) {
	console.log(`  No expense accounts found — import some categorized transactions first so AI has categories to suggest.`);
}
```

- [ ] **Step 2: Test with `--no-ai --dry-run`**

Run: `cd /home/ubuntu/cashew && npx tsx scripts/import-ledger.ts data/journal.ledger --dry-run --no-ai --account Assets:Bank:Unknown 2>&1 | grep -i 'ai\|ollama'`
Expected: no Ollama connection attempt, AI shows as "disabled" in header

- [ ] **Step 3: Commit**

```bash
git add scripts/import-ledger.ts
git commit -m "feat: add --no-ai flag to skip Ollama classification during import"
```

---

### Task 5: Auto-update categories.json after import

**Files:**
- Modify: `scripts/import-ledger.ts` — post-import section (after line 692)

- [ ] **Step 1: Add categories.json sync after the journal write**

Insert after the `appendFileSync(journalPath, newContent);` line (line 692) and before the `console.log` block, wrapping it in a `!dryRun` check:

```typescript
// --- Sync categories.json ---
const categoriesPath = join(CWD, 'data', 'categories.json');
const allAccounts = new Set<string>();
const reloadedTxns = parseLedger(journalPath);
for (const txn of reloadedTxns) {
	for (const posting of txn.postings) {
		allAccounts.add(posting.account);
	}
}
const sorted = [...allAccounts].sort();
writeFileSync(categoriesPath, JSON.stringify(sorted, null, 2) + '\n');
console.log(`Categories sync: ${sorted.length} accounts written to categories.json`);
```

- [ ] **Step 2: Test with dry-run (should NOT write categories)**

Run: `cd /home/ubuntu/cashew && npx tsx scripts/import-ledger.ts data/journal.ledger --dry-run --no-ai --account Assets:Bank:Unknown 2>&1 | grep -i 'categories'`
Expected: no "Categories sync" message (dry-run skips the write section)

- [ ] **Step 3: Commit**

```bash
git add scripts/import-ledger.ts
git commit -m "feat: auto-sync categories.json with all accounts after import"
```

---

### Task 6: Wipe journal and verify clean re-import

**Files:**
- Modify: `data/journal.ledger` (wipe)

- [ ] **Step 1: Backup and wipe the journal**

```bash
cp data/journal.ledger data/backups/journal_pre-wipe_$(date +%Y%m%dT%H%M%S).ledger
echo "" > data/journal.ledger
```

- [ ] **Step 2: Verify the app starts with empty journal**

Run: `curl -s http://localhost:5174/api/dashboard?months=0 2>&1`
Expected: `{"stats":{"netWorth":0,"monthIncome":0,"monthExpenses":0,"uncategorized":0},"netWorth":[],"cashFlow":[],"categories":[],"vendors":[],"budgets":[]}`

- [ ] **Step 3: Commit**

```bash
git add data/journal.ledger
git commit -m "chore: wipe journal for clean re-import"
```

---

### Task 7: Smoke test — re-import a file and verify double postings

**Files:**
- No code changes

- [ ] **Step 1: Re-import a source ledger file with the new flags**

The user runs their re-import commands manually (they have the original files). Verify with:

```bash
npx tsx scripts/import-ledger.ts <source.ledger> --names Tony --account Assets:Bank:HDFC --no-ai --dry-run
```

Expected: shows "Contra account backfill: N transactions → Assets:Bank:HDFC"

- [ ] **Step 2: After live import, verify posting counts**

```bash
python3 -c "
import re
with open('data/journal.ledger') as f: lines = f.readlines()
total = single = double = multi = 0; cur = 0
for line in lines:
    s = line.strip()
    if not s or s.startswith(';'): continue
    if re.match(r'^\d{4}[/-]\d{2}', line):
        if cur > 0:
            total += 1
            if cur == 1: single += 1
            elif cur == 2: double += 1
            else: multi += 1
        cur = 0
    elif (line.startswith('    ') or line.startswith('\t')) and not s.startswith(';'):
        cur += 1
if cur > 0:
    total += 1
    if cur == 1: single += 1
    elif cur == 2: double += 1
    else: multi += 1
print(f'Total: {total}  Single: {single}  Double: {double}  Multi: {multi}')
"
```

Expected: `Single: 0` (or near-zero if source files have genuinely single-posting txns that weren't backfilled)

- [ ] **Step 3: Verify categories.json updated**

Run: `python3 -c "import json; d=json.load(open('data/categories.json')); print(f'{len(d)} accounts'); print('\n'.join(d[:10]))"`
Expected: more than the original 19 accounts, including accounts from imported transactions

- [ ] **Step 4: Verify dashboard loads**

Run: `curl -s http://localhost:5174/api/dashboard?months=6`
Expected: non-empty arrays for netWorth, cashFlow, categories, vendors
