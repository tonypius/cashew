# Cashew Phase 3: AI Intelligence & Growth

> **Status: COMPLETE** — 2026-05-20
> Finalized scope — 2026-05-18.

## Theme: Make the AI Brain Bulletproof

Phase 2 proved the concept: local LLM categorization works. Phase 3 makes it production-grade by rewriting the Ollama client with strict constraints, adding a feedback loop, and expanding the feature set around the AI core.

### Design Decisions

- **Categories**: Keep ledger-style multi-level (`Expenses:Food:Dining`). The AI's `suggested_category` enum is built dynamically from existing accounts in the ledger. No flat→hierarchical mapping layer needed — prompt includes the full account paths.
- **Model fallback**: None. If the selected model is unreachable, show error. User is responsible for bringing it online. Test button in settings confirms connectivity.
- **Feedback injection cap**: 20 most recent corrections injected as few-shot examples.

---

## F1: Ollama Client v2 — Deterministic Engine
Rewrite `src/lib/server/ollama.ts` with expert-recommended architecture:

- **System prompt**: Strict instruction set training the model on Indian banking quirks (UPI refs, IMPS, POS terminal IDs). No conversational text. Forces `(?i)` case-insensitive regex rules that ignore dynamic data.
- **Dynamic category enum**: Read all `Expenses:*` accounts from the ledger at classify-time. Inject them into the JSON schema's `enum` field. Model cannot hallucinate categories.
- **JSON schema guardrails**: Pass strict JSON Schema in `format` parameter. Model can only decode tokens matching the schema.
- **Model**: `qwen2.5-coder:7b-instruct-q8_0` (default, user-configurable from fetched model list)
- **Options**: `temperature: 0.0`, `num_ctx: 2048`, `keep_alive: "5m"`
- **Batch processing**: Single API call for all unclassified transactions in an import batch
- **No fallback**: If model unreachable → error to user, not silent degradation
- **Connectivity check**: Existing `isAvailable()` + `listModels()` for settings test button

**Output shape**:
```json
{
  "results": [{
    "original_transaction": "UPI/CR/2245167/SWIGGY/ICICI",
    "suggested_category": "Expenses:Food:Dining",
    "regex_rule": "(?i)swiggy",
    "confidence_score": 92
  }]
}
```

**Files modified**: `src/lib/server/ollama.ts`, `src/routes/api/ai/suggest/+server.ts`

---

## F2: AI Feedback Loop & Confidence Training
When the user corrects an AI suggestion, the correction becomes training data:

- **Correction store**: `data/ai-corrections.json` — array of `{ timestamp, input, payee, aiCategory, userCategory, accepted }`
- **Few-shot injection**: Last 20 corrections injected into the Ollama system prompt as examples
- **Auto-rule promotion**: If AI suggests a category and user agrees 3+ times for same payee → auto-generate and save permanent regex rule (graduates from "AI guessed" to "rule-based")
- **Accuracy stats**: Dashboard widget showing AI accuracy (total suggestions / accepted / corrected / auto-promoted)
- **Confidence decay**: If an AI category keeps getting corrected for a payee, lower its confidence threshold

**Files created**: `src/lib/server/ai-feedback.ts`
**Files modified**: `src/routes/review/+server.ts`, `src/routes/review/+page.svelte`, `src/routes/settings/+page.svelte`

---

## F3: Legacy Ledger Import
One-time script to import existing `.ledger` files from a previous tool:

- CLI script: `scripts/import-ledger.ts` (run via `npx tsx scripts/import-ledger.ts`)
- Reads source `.ledger` files, validates double-entry format, merges into Cashew's `data/journal.ledger`
- Handles: duplicate detection (same date + amount + payee), account name normalization, comment preservation
- Creates backup before merge
- Dry-run mode (`--dry-run`) to preview what would import without writing
- Configurable source path: `npx tsx scripts/import-ledger.ts /path/to/old/journal.ledger [--dry-run]`

**Files created**: `scripts/import-ledger.ts`

---

## F4: Smart Recurring Transaction Detection
Detect subscriptions and recurring bills automatically:

- Algorithm: group by similar payee name + similar amount (within 10%) + monthly/weekly cadence
- Show detected recurring transactions in a dedicated section on dashboard
- "Avg monthly spend on subscriptions" widget
- Allow marking as recurring/one-time

**Files created**: `src/lib/server/recurring.ts`, `src/routes/api/recurring/+server.ts`

---

## F5: Anomaly Detection
Flag unusual spending patterns using simple statistical rules (no ML needed):

- "You spent 3x your monthly average on Shopping this month"
- "Large transaction detected: ₹25,000 at Electronics (avg: ₹3,000)"
- "New vendor: First transaction with this payee"
- Show as dismissible alerts on dashboard

**Files created**: `src/lib/server/anomalies.ts`

---

## F6: Dark Mode
- Toggle in settings (system preference detection via `prefers-color-scheme`)
- Wise green adapts to `#7bc043` on dark background
- CSS variables-based theme switch (`--color-bg`, `--color-text`, `--color-accent`, etc.)
- Persist preference in settings

---

## F7: Mobile-Responsive Polish
- Bottom sheet navigation for mobile
- Swipe gestures in review inbox (left=reject, right=accept)
- Touch-optimized dropzone
- Responsive chart sizing

---

## F8: Tag System (Beyond Categories)
- Multiple tags per transaction (e.g., `#trip-goa`, `#tax-deductible`)
- Tag-based filtering and reporting
- Tag cloud visualization
- Tags stored as metadata in ledger comments

---

## Deferred to Later Phases

| Feature | Reason |
|---------|--------|
| AI re-classification from UI | Import-time AI classification fails often due to missing context. Need a Settings or Review page action to re-run AI classification across all uncategorized transactions with the full ledger context available |
| Refund matching from Settings | Run across full transaction history to match #refund tagged transactions that didn't find a match during file import |
| Reimbursement linking | Manual workflow to link multiple expense transactions to one #reimbursement transaction so they cancel out in dashboard charts. Later: AI-assisted matching and suggestions |
| PDF import (Docling) | Needs Python deps installed, tested |
| Monthly/yearly digest | Needs PDF/image export, complex rendering |
| Enhanced export (CSV/PDF) | Needs export library integration |
| Account reconciliation | Requires running balance + statement matching |
| Bill reminders | Needs scheduling/notification infrastructure |

---

## Build Order

1. **F1**: Ollama client v2 rewrite — foundation for everything else
2. **F2**: AI feedback loop — closes the intelligence loop
3. **F3**: Legacy ledger import — one-time migration, quick win
4. **F4**: Recurring detection — high-value, builds on transaction data
5. **F5**: Anomaly detection — builds on recurring patterns
6. **F6**: Dark mode — CSS variables, user-facing polish
7. **F7**: Mobile responsive — touch/swipe, responsive layouts
8. **F8**: Tag system — metadata layer on transactions

---

## Technical Notes

### System Prompt (v2)
```text
You are a deterministic financial parsing engine. Your job is to classify raw Indian banking transaction strings into specific predefined categories and generate a robust, case-insensitive regular expression (Regex) rule to catch future transactions from the same vendor.

RULES:
1. You must ONLY output valid JSON. No conversational text, no explanations.
2. The category MUST be selected from the Allowed Categories list provided below. If you are entirely unsure, use "Expenses:Uncategorized".
3. The regex_rule must isolate the core vendor name and ignore dynamic data like dates, UPI reference numbers, or exact amounts.
   - BAD: `UPI/ZOMATO/12345678`
   - GOOD: `(?i)zomato`
   - BAD: `POS 4567 RELIANCE SMART`
   - GOOD: `(?i)reliance\s*smart`
4. The confidence_score must be an integer between 0 and 100.

ALLOWED CATEGORIES:
[dynamically injected from ledger accounts at runtime]
```

### Ollama API Payload Template (v2)
```json
{
  "model": "qwen2.5-coder:7b-instruct-q8_0",
  "messages": [
    {
      "role": "system",
      "content": "[System prompt above + ALLOWED CATEGORIES from ledger + last 20 corrections as few-shot examples]"
    },
    {
      "role": "user",
      "content": "Classify the following transactions:\n1. UPI/CR/2245167/SWIGGY/ICICI\n2. POS 09873 BLR BESCOM\n3. ACH/ZOHO CORP/SUBSCRIPTION"
    }
  ],
  "format": {
    "type": "object",
    "properties": {
      "results": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "original_transaction": { "type": "string" },
            "suggested_category": {
              "type": "string",
              "enum": ["[dynamically from ledger accounts]"]
            },
            "regex_rule": { "type": "string" },
            "confidence_score": { "type": "integer", "minimum": 0, "maximum": 100 }
          },
          "required": ["original_transaction", "suggested_category", "regex_rule", "confidence_score"]
        }
      }
    },
    "required": ["results"]
  },
  "options": {
    "temperature": 0.0,
    "num_ctx": 2048,
    "keep_alive": "5m"
  }
}
```

### Feedback Loop Data Structure
```json
{
  "corrections": [
    {
      "timestamp": "2026-05-18T10:30:00Z",
      "input": "UPI/CR/2245167/SWIGGY/ICICI",
      "payee": "SWIGGY",
      "aiCategory": "Expenses:Shopping:Electronics",
      "userCategory": "Expenses:Food:Dining",
      "accepted": false
    }
  ]
}
```

### Open: Regex + Classification Coupling
The current design bundles `suggested_category` and `regex_rule` in a single API call (efficient, one-pass). Trade-off: regex quality is coupled to the classification call. Alternative would be two-pass (classify first, generate rules separately for accepted classifications) — slower but potentially higher quality regex. Cross-check in Phase 4/5 whether single-pass regex quality is good enough or if splitting is warranted.

### Auto-Rule Promotion Logic
```
for each unique payee in corrections:
  count = corrections where payee matches AND userCategory == aiCategory AND accepted == true
  if count >= 3:
    generate permanent regex rule from last AI suggestion
    remove from "AI-dependent" → becomes "rule-based"
    log promotion event
```
