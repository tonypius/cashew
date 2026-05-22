/**
 * Legacy Ledger Import Script v2
 *
 * One-time migration tool to import transactions from an existing .ledger file
 * into Cashew's journal.
 *
 * Usage:
 *   npx tsx scripts/import-ledger.ts <source.ledger> [--dry-run] [--names Tony,Priya] [--tag #personal]
 *
 * Features:
 *   - Parses standard ledger-cli format
 *   - Duplicate detection: skips transactions with same date + amount + payee
 *   - Name extraction: --names Tony,Priya strips name segments from account paths
 *     and converts them to tags (e.g., Income:Tony:Salary → Income:Salary + #tony)
 *   - Refund auto-detection: matches reversals to original transactions by payee+amount
 *   - Reimbursement detection: tags business reimbursements for manual categorization
 *   - Backup of current journal before merge
 *   - Dry-run mode to preview without writing
 */

import { readFileSync, writeFileSync, existsSync, copyFileSync, mkdirSync, appendFileSync } from 'fs';
import { join } from 'path';
import { createHash } from 'crypto';

interface ParsedTransaction {
	id: number;
	date: string;
	payee: string;
	state: 'cleared' | 'pending' | 'uncleared';
	code?: string;
	postings: { account: string; amount: number; commodity: string }[];
	metadata?: { tags: string[] };
}

// --- Ledger Parser ---

function parseAmount(raw: string): { amount: number; commodity: string } {
	const cleaned = raw.replace(/,/g, '').trim();
	const match = cleaned.match(/^([A-Z]{3})\s*(-?[\d.]+)$/);
	if (match) {
		return { commodity: match[1], amount: Math.round(parseFloat(match[2]) * 100) };
	}
	const match2 = cleaned.match(/^(-?[\d.]+)\s*([A-Z]{3})$/);
	if (match2) {
		return { commodity: match2[2], amount: Math.round(parseFloat(match2[1]) * 100) };
	}
	return { commodity: 'INR', amount: Math.round(parseFloat(cleaned) * 100) };
}

function parseLedger(filePath: string): ParsedTransaction[] {
	if (!existsSync(filePath)) return [];
	const content = readFileSync(filePath, 'utf-8');
	const lines = content.split('\n');
	const transactions: ParsedTransaction[] = [];

	let currentTxn: Partial<ParsedTransaction> | null = null;
	let currentTags: string[] = [];
	let id = 0;

	for (const line of lines) {
		const trimmed = line.trimEnd();

		if (trimmed === '' || trimmed.startsWith(';')) {
			continue;
		}

		if ((line.startsWith('    ;') || line.startsWith('\t;')) && currentTxn) {
			const tagMatch = trimmed.trimStart().match(/^;\s*tags:\s*(.+)$/i);
			if (tagMatch) {
				currentTags = tagMatch[1].trim().split(/\s+/).filter(Boolean);
			}
			continue;
		}

		const headerMatch = trimmed.match(
			/^(\d{4}[/-]\d{2}[/-]\d{2})\s+([*!])?\s*(?:\(([^)]+)\))?\s*(.+)$/
		);
		if (headerMatch && !line.startsWith(' ') && !line.startsWith('\t')) {
			if (currentTxn && currentTxn.postings && currentTxn.postings.length > 0) {
				transactions.push({
					id: ++id,
					date: currentTxn.date!.replace(/\//g, '-'),
					payee: currentTxn.payee!,
					state: currentTxn.state || 'uncleared',
					code: currentTxn.code,
					postings: currentTxn.postings,
					metadata: currentTags.length > 0 ? { tags: currentTags } : undefined
				});
			}
			const state = headerMatch[2] === '*' ? 'cleared' as const : headerMatch[2] === '!' ? 'pending' as const : 'uncleared' as const;
			currentTxn = {
				date: headerMatch[1],
				state,
				code: headerMatch[3] || undefined,
				payee: headerMatch[4].trim(),
				postings: []
			};
			currentTags = [];
			continue;
		}

		if ((line.startsWith('    ') || line.startsWith('\t')) && currentTxn) {
			const postingMatch = trimmed.trimStart().match(/^([A-Za-z][\w:]+(?:\s+[\w:]+)*)\s{2,}(.+)$/);
			if (postingMatch) {
				const account = postingMatch[1].trim();
				const { amount, commodity } = parseAmount(postingMatch[2]);
				currentTxn.postings!.push({ account, amount, commodity });
			}
		}
	}

	if (currentTxn && currentTxn.postings && currentTxn.postings!.length > 0) {
		transactions.push({
			id: ++id,
			date: currentTxn.date!.replace(/\//g, '-'),
			payee: currentTxn.payee!,
			state: currentTxn.state || 'uncleared',
			code: currentTxn.code,
			postings: currentTxn.postings,
			metadata: currentTags.length > 0 ? { tags: currentTags } : undefined
		});
	}

	return transactions;
}

// --- Formatting ---

function formatAmount(amount: number, commodity: string): string {
	const abs = Math.abs(amount) / 100;
	const formatted = abs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
	return `${commodity} ${amount < 0 ? '-' : ''}${formatted}`;
}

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

// --- Account Normalization ---

function normalizeAccount(account: string, names: string[]): { account: string; tags: string[] } {
	const segments = account.split(':');
	const tags: string[] = [];
	const normalized: string[] = [];

	for (const segment of segments) {
		const isName = names.some((n) => segment.toLowerCase() === n.toLowerCase());
		if (isName) {
			tags.push(`#${segment.toLowerCase()}`);
		} else {
			normalized.push(segment);
		}
	}

	return {
		account: normalized.length > 0 ? normalized.join(':') : account,
		tags
	};
}

// --- Refund / Reimbursement Detection ---

interface RefundMatch {
	refundTxn: ParsedTransaction;
	originalTxn: ParsedTransaction | null;
	originalAccount: string;
}

function extractVendorName(payee: string): string {
	let cleaned = payee
		.replace(/[#\d]{4,}/g, '')
		.replace(/\b(UPI|IMPS|NEFT|POS|ACH|CR|DR|REF)\b/gi, '')
		.replace(/\b(refund|reversal|reversed|cancelled|cancellation|returned|order|purchase|payment|delivery)\b/gi, '')
		.replace(/\s+/g, ' ')
		.trim()
		.toLowerCase();
	const words = cleaned.split(' ').filter(Boolean);
	return words.length > 0 ? words[0] : cleaned;
}

function isRefundAccount(account: string): boolean {
	const lower = account.toLowerCase();
	return lower.includes('reversal') || lower.includes('txreversal');
}

function isReimbursementAccount(account: string): boolean {
	const lower = account.toLowerCase();
	return lower.includes('reimbursement') || lower.includes('business reimb');
}

function isRefundPayee(payee: string): boolean {
	return /\b(refund|reversal|reversed|cancelled|cancellation|returned)\b/i.test(payee);
}

function isReimbursementPayee(payee: string): boolean {
	return /\b(reimbursement|reimb)\b/i.test(payee);
}

function detectRefunds(txns: ParsedTransaction[]): {
	refundMatches: RefundMatch[];
	reimbursements: ParsedTransaction[];
} {
	const refundMatches: RefundMatch[] = [];
	const reimbursements: ParsedTransaction[] = [];

	for (const txn of txns) {
		const hasReimbAccount = txn.postings.some((p) => isReimbursementAccount(p.account));
		const hasReimbPayee = isReimbursementPayee(txn.payee);

		if (hasReimbAccount || hasReimbPayee) {
			reimbursements.push(txn);
			continue;
		}

		const hasRefundAccount = txn.postings.some((p) => isRefundAccount(p.account));
		const hasRefundPayee = isRefundPayee(txn.payee);

		if (!hasRefundAccount && !hasRefundPayee) continue;

		// Try to match to an original transaction
		const refundVendor = extractVendorName(txn.payee);
		const refundAmounts = txn.postings
			.filter((p) => p.amount !== 0)
			.map((p) => Math.abs(p.amount));

		let bestMatch: ParsedTransaction | null = null;
		let bestAccount = 'Expenses:Uncategorized';
		let bestScore = 0;

		for (const candidate of txns) {
			if (candidate.id === txn.id) continue;
			if (candidate.date > txn.date) continue;

			const daysDiff = (new Date(txn.date).getTime() - new Date(candidate.date).getTime()) / (1000 * 60 * 60 * 24);
			if (daysDiff > 90) continue;

			const candVendor = extractVendorName(candidate.payee);
			if (!refundVendor || !candVendor) continue;

			const vendorMatch = refundVendor.includes(candVendor) || candVendor.includes(refundVendor);
			if (!vendorMatch) continue;

			for (const refundAmt of refundAmounts) {
				for (const candPosting of candidate.postings) {
					if (candPosting.amount <= 0) continue;
					if (!candPosting.account.startsWith('Expenses:')) continue;

					const ratio = refundAmt / candPosting.amount;
					if (ratio >= 0.95 && ratio <= 1.05) {
						const score = vendorMatch ? 2 : 1;
						if (score > bestScore) {
							bestScore = score;
							bestMatch = candidate;
							bestAccount = candPosting.account;
						}
					}
				}
			}
		}

		refundMatches.push({
			refundTxn: txn,
			originalTxn: bestMatch,
			originalAccount: bestAccount
		});
	}

	return { refundMatches, reimbursements };
}

// --- Dedup ---

function computeHash(date: string, amount: number, payee: string, account: string): string {
	return createHash('sha256').update(`${date}:${amount}:${payee.toLowerCase().trim()}:${account}`).digest('hex').slice(0, 16);
}

// --- Main ---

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
const tagFlag = args.find((a) => a.startsWith('--tag'));
let importTag: string | null = null;
if (tagFlag) {
	importTag = tagFlag.includes('=') ? tagFlag.split('=')[1] : args[args.indexOf(tagFlag) + 1];
	if (importTag && importTag.startsWith('--')) importTag = null;
	if (importTag && !importTag.startsWith('#')) importTag = '#' + importTag;
}
const sourcePath = args.find((a) => !a.startsWith('--'));

if (!sourcePath) {
	console.error('Usage: npx tsx scripts/import-ledger.ts <source.ledger> [--dry-run] [--names Tony,Priya] [--account Assets:Bank:HDFC] [--tag #personal] [--no-ai]');
	process.exit(1);
}

if (!existsSync(sourcePath)) {
	console.error(`Source file not found: ${sourcePath}`);
	process.exit(1);
}

const CWD = process.cwd();
const journalPath = join(CWD, 'data', 'journal.ledger');
const backupDir = join(CWD, 'data', 'backups');

console.log(`\n=== Cashew Ledger Import v2 ===`);
console.log(`Source:   ${sourcePath}`);
console.log(`Target:   ${journalPath}`);
console.log(`Mode:     ${dryRun ? 'DRY RUN (no changes)' : 'LIVE'}`);
console.log(`Names:    ${names.length > 0 ? names.join(', ') : '(none)'}`);
console.log(`Account:  ${contraAccount || '(auto)'}`);
console.log(`Tag:      ${importTag || '(none)'}`);
console.log(`AI:       ${noAi ? 'disabled' : 'auto-detect'}\n`);

// Parse source file
const sourceTxns = parseLedger(sourcePath);
console.log(`Source transactions parsed: ${sourceTxns.length}`);

if (sourceTxns.length === 0) {
	console.log('No transactions found in source file. Nothing to import.');
	process.exit(0);
}

// Parse existing journal
const existingTxns = parseLedger(journalPath);
console.log(`Existing transactions: ${existingTxns.length}`);

// --- Step 1: Refund detection (before normalization, sees original account names) ---
const { refundMatches, reimbursements } = detectRefunds(sourceTxns);

for (const match of refundMatches) {
	const tags = match.refundTxn.metadata?.tags ? [...match.refundTxn.metadata.tags] : [];
	tags.push('#refund');
	match.refundTxn.metadata = { tags: [...new Set(tags)] };

	const amount = match.refundTxn.postings.find((p) => p.amount !== 0);
	if (amount) {
		const bankAcct = match.refundTxn.postings.find((p) =>
			p.account.startsWith('Assets:') || p.account.startsWith('Liabilities:')
		);
		match.refundTxn.postings = [
			{ account: match.originalAccount, amount: -Math.abs(amount.amount), commodity: amount.commodity },
			{ account: bankAcct?.account || contraAccount || 'Assets:Bank:Unknown', amount: Math.abs(amount.amount), commodity: amount.commodity }
		];
	}
}

for (const reimb of reimbursements) {
	const tags = reimb.metadata?.tags ? [...reimb.metadata.tags] : [];
	tags.push('#reimbursement');
	reimb.metadata = { tags: [...new Set(tags)] };

	const amount = reimb.postings.find((p) => p.amount !== 0);
	if (amount) {
		const bankAcct = reimb.postings.find((p) =>
			p.account.startsWith('Assets:') || p.account.startsWith('Liabilities:')
		);
		reimb.postings = [
			{ account: 'Expenses:Uncategorized', amount: -Math.abs(amount.amount), commodity: amount.commodity },
			{ account: bankAcct?.account || contraAccount || 'Assets:Bank:Unknown', amount: Math.abs(amount.amount), commodity: amount.commodity }
		];
	}
}

if (refundMatches.length > 0) {
	console.log(`\n--- Refund Detections (${refundMatches.length}) ---`);
	for (const match of refundMatches) {
		if (match.originalTxn) {
			console.log(`  ${match.refundTxn.date}  ${match.refundTxn.payee.padEnd(35)} → matches ${match.originalTxn.payee} on ${match.originalTxn.date}  (${match.originalAccount})  #refund`);
		} else {
			console.log(`  ${match.refundTxn.date}  ${match.refundTxn.payee.padEnd(35)} → no matching original  (Expenses:Uncategorized)  #refund`);
		}
	}
}

if (reimbursements.length > 0) {
	console.log(`\n--- Reimbursements (${reimbursements.length}) — manual categorization needed ---`);
	for (const reimb of reimbursements) {
		console.log(`  ${reimb.date}  ${reimb.payee.padEnd(35)} → Expenses:Uncategorized  #reimbursement`);
	}
}

// --- Step 2: Account normalization (after refund detection) ---
const normalizationLog = new Map<string, { from: string; to: string; tags: string[] }>();

for (const txn of sourceTxns) {
	const txnTags: string[] = txn.metadata?.tags ? [...txn.metadata.tags] : [];

	for (const posting of txn.postings) {
		if (names.length === 0) continue;
		if (posting.account.startsWith('Assets:') || posting.account.startsWith('Liabilities:')) continue;

		const { account: normalized, tags } = normalizeAccount(posting.account, names);
		if (normalized !== posting.account) {
			normalizationLog.set(posting.account, { from: posting.account, to: normalized, tags });
			posting.account = normalized;
			txnTags.push(...tags);
		}
	}

	if (txnTags.length > 0) {
		txn.metadata = { tags: [...new Set(txnTags)] };
	}
}

if (normalizationLog.size > 0) {
	console.log(`\n--- Account Normalizations (${normalizationLog.size} unique) ---`);
	for (const [, info] of normalizationLog) {
		console.log(`  ${info.from.padEnd(40)} → ${info.to.padEnd(30)} (${info.tags.join(' ')})`);
	}
}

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

// --- Step 3: Dedup ---
const existingHashes = new Set<string>();
for (const txn of existingTxns) {
	for (const posting of txn.postings) {
		if (posting.amount !== 0) {
			const hash = computeHash(txn.date, posting.amount, txn.payee, posting.account);
			existingHashes.add(hash);
		}
	}
}

const newTxns: ParsedTransaction[] = [];
let duplicates = 0;

for (const txn of sourceTxns) {
	let isDup = false;
	for (const posting of txn.postings) {
		if (posting.amount !== 0) {
			const hash = computeHash(txn.date, posting.amount, txn.payee, posting.account);
			if (existingHashes.has(hash)) {
				isDup = true;
				break;
			}
		}
	}
	if (isDup) {
		duplicates++;
	} else {
		newTxns.push(txn);
	}
}

console.log(`\nDuplicates skipped: ${duplicates}`);
console.log(`New transactions to import: ${newTxns.length}\n`);

if (newTxns.length === 0) {
	console.log('All transactions already exist. Nothing to import.');
	process.exit(0);
}

// --- Step 4: Auto-categorize uncategorized transactions (rules + AI) ---
// Collect known expense accounts from both existing and new transactions
const allKnownAccounts = new Set<string>();
for (const txn of [...existingTxns, ...newTxns]) {
	for (const posting of txn.postings) {
		if (posting.account.startsWith('Expenses:') && !posting.account.includes('Uncategorized')) {
			allKnownAccounts.add(posting.account);
		}
	}
}

// Parse existing rules
const rulesPath = join(CWD, 'data', 'rules.rules');
const rules: { pattern: string; account: string }[] = [];
if (existsSync(rulesPath)) {
	for (const line of readFileSync(rulesPath, 'utf-8').split('\n')) {
		const trimmed = line.trim();
		if (!trimmed || trimmed.startsWith(';')) continue;
		const parts = trimmed.split(/\s{2,}/);
		if (parts.length >= 2) {
			rules.push({ pattern: parts[0].trim(), account: parts.slice(1).join('  ').trim() });
		}
	}
}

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

// Find uncategorized transactions and try to categorize
const uncategorizedTxns = newTxns.filter((txn) =>
	txn.postings.some((p) => p.account.includes('Uncategorized') || p.account.toLowerCase().includes('unknown'))
);

let rulesMatched = 0;
let aiMatched = 0;
const ruleCategorizations: string[] = [];
const aiCategorizations: string[] = [];

if (uncategorizedTxns.length > 0) {
	console.log(`\n--- Auto-Categorization (${uncategorizedTxns.length} uncategorized transactions) ---`);

	// Pass 1: Rule matching
	for (const txn of uncategorizedTxns) {
		const match = rules.find((rule) => {
			try {
				return new RegExp(rule.pattern, 'i').test(txn.payee);
			} catch {
				return false;
			}
		});
		if (match) {
			for (const posting of txn.postings) {
				if (posting.account.includes('Uncategorized') || posting.account.toLowerCase().includes('unknown')) {
					posting.account = match.account;
				}
			}
			const tags = txn.metadata?.tags ? [...txn.metadata.tags] : [];
			tags.push('#rule-matched');
			txn.metadata = { tags: [...new Set(tags)] };
			txn.state = 'uncleared';
			rulesMatched++;
			ruleCategorizations.push(`  ${txn.date}  ${txn.payee.padEnd(35)} → ${match.account}  [rule: ${match.pattern}]`);
		}
	}

	// Pass 2: AI classification for remaining uncategorized
	const stillUncategorized = uncategorizedTxns.filter((txn) =>
		txn.postings.some((p) => p.account.includes('Uncategorized') || p.account.toLowerCase().includes('unknown'))
	);

	if (stillUncategorized.length > 0 && ollamaAvailable && allKnownAccounts.size > 0) {
		const payees = [...new Set(stillUncategorized.map((t) => t.payee))];
		const accounts = [...allKnownAccounts];

	console.log(`  Trying AI classification for ${payees.length} uncategorized payees via ${ollamaModel}...`);

		const systemPrompt = `You are a deterministic financial parsing engine. Classify Indian banking transaction strings into categories.
RULES:
1. Only output valid JSON. No explanations.
2. Category must be from the Allowed Categories list. If unsure, use "Expenses:Uncategorized".
3. regex_rule must isolate the core vendor name, ignore dynamic data.
4. confidence_score: integer 0-100.

ALLOWED CATEGORIES:
${JSON.stringify(accounts)}`;

		try {
			const res = await fetch(`${ollamaUrl}/api/chat`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					model: ollamaModel,
					messages: [
						{ role: 'system', content: systemPrompt },
						{ role: 'user', content: `Classify:\n${payees.map((p, i) => `${i + 1}. ${p}`).join('\n')}` }
					],
					stream: false,
					format: {
						type: 'object',
						properties: {
							results: {
								type: 'array',
								items: {
									type: 'object',
									properties: {
										original_transaction: { type: 'string' },
										suggested_category: { type: 'string', enum: [...accounts, 'Expenses:Uncategorized'] },
										regex_rule: { type: 'string' },
										confidence_score: { type: 'integer', minimum: 0, maximum: 100 }
									},
									required: ['original_transaction', 'suggested_category', 'regex_rule', 'confidence_score']
								}
							}
						},
						required: ['results']
					},
					options: { temperature: 0.0, num_ctx: 2048, keep_alive: '5m' }
				}),
				signal: AbortSignal.timeout(120000)
			});

			const data = await res.json();
			const aiContent = data.message?.content;
			console.log(`  AI raw response: ${aiContent ? aiContent.substring(0, 200) + '...' : 'empty'}`);
			if (aiContent) {
				const parsed = JSON.parse(aiContent);
				const aiMap = new Map(
					(parsed.results || [])
						.filter((r: any) => r.suggested_category && r.suggested_category !== 'Expenses:Uncategorized')
						.map((r: any) => [r.original_transaction, { account: r.suggested_category, confidence: (r.confidence_score || 0) / 100 }])
				);

				for (const txn of stillUncategorized) {
					const aiMatch = aiMap.get(txn.payee);
					if (aiMatch) {
						for (const posting of txn.postings) {
							if (posting.account.includes('Uncategorized') || posting.account.toLowerCase().includes('unknown')) {
								posting.account = aiMatch.account;
							}
						}
						const tags = txn.metadata?.tags ? [...txn.metadata.tags] : [];
						tags.push('#ai-pending');
						txn.metadata = { tags: [...new Set(tags)] };
						txn.state = 'uncleared';
						aiMatched++;
						aiCategorizations.push(`  ${txn.date}  ${txn.payee.padEnd(35)} → ${aiMatch.account}  (${Math.round(aiMatch.confidence * 100)}%)  #ai-pending`);
					}
				}
			}
		} catch (e: any) {
			console.log(`  AI classification failed: ${e.message}`);
		}
	} else if (stillUncategorized.length > 0 && !ollamaAvailable) {
		console.log(`  Ollama not available — skipping AI classification for ${stillUncategorized.length} transactions. Use --no-ai to suppress this message.`);
	} else if (stillUncategorized.length > 0 && allKnownAccounts.size === 0) {
		console.log(`  No expense accounts found — import some categorized transactions first so AI has categories to suggest.`);
	}

	if (ruleCategorizations.length > 0) {
		console.log(`\n  Rule matches (${rulesMatched}):`);
		for (const line of ruleCategorizations) console.log(line);
	}
	if (aiCategorizations.length > 0) {
		console.log(`\n  AI suggestions (${aiMatched}) — marked #ai-pending for your review:`);
		for (const line of aiCategorizations) console.log(line);
	}
	if (rulesMatched === 0 && aiMatched === 0) {
		console.log(`  No rules or AI matches found. All ${uncategorizedTxns.length} transactions left uncategorized.`);
	}
}

// --- Apply mandatory tag ---
if (importTag) {
	for (const txn of newTxns) {
		const tags = txn.metadata?.tags ? [...txn.metadata.tags] : [];
		if (!tags.includes(importTag)) {
			tags.push(importTag);
			txn.metadata = { tags: [...new Set(tags)] };
		}
	}
	console.log(`Tag applied:     ${importTag} -> ${newTxns.length} transactions\n`);
}

// --- Preview ---
console.log('--- Preview (first 10) ---');
for (const txn of newTxns.slice(0, 10)) {
	const amount = txn.postings.find((p) => p.amount > 0);
	const tags = txn.metadata?.tags?.length ? ` [${txn.metadata.tags.join(' ')}]` : '';
	console.log(`  ${txn.date}  ${txn.payee.padEnd(35)} ${amount ? formatAmount(amount.amount, amount.commodity) : '???'}${tags}`);
}
if (newTxns.length > 10) {
	console.log(`  ... and ${newTxns.length - 10} more`);
}
console.log('');

// Collect unique accounts
const newAccounts = new Set<string>();
for (const txn of newTxns) {
	for (const posting of txn.postings) {
		newAccounts.add(posting.account);
	}
}
console.log(`Accounts referenced: ${newAccounts.size}`);
for (const acct of [...newAccounts].sort()) {
	console.log(`  - ${acct}`);
}
console.log('');

if (dryRun) {
	console.log('=== DRY RUN COMPLETE — no changes made ===');
	process.exit(0);
}

// --- Live: backup and write ---
const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const backupPath = join(backupDir, `journal_pre-import_${timestamp}.ledger`);

if (existsSync(journalPath)) {
	if (!existsSync(backupDir)) {
		mkdirSync(backupDir, { recursive: true });
	}
	copyFileSync(journalPath, backupPath);
	console.log(`Backup created: ${backupPath}`);
}

const newContent = '\n' + newTxns.map(formatTransaction).join('\n');
appendFileSync(journalPath, newContent);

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

console.log(`\n=== IMPORT COMPLETE ===`);
console.log(`Imported:        ${newTxns.length} transactions`);
console.log(`Skipped:         ${duplicates} duplicates`);
console.log(`Refunds tagged:  ${refundMatches.length}`);
console.log(`Reimbursements:  ${reimbursements.length} (need manual categorization)`);
console.log(`\nRestart the dev server to pick up changes.`);
