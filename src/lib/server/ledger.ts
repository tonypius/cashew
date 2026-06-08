import { readFileSync, writeFileSync, appendFileSync, existsSync, mkdirSync, readdirSync, unlinkSync } from 'fs';
import { join, dirname } from 'path';
import type { Transaction, Posting } from '$lib/types';

interface ParsedTransaction extends Transaction {
	metadata?: Record<string, any>;
}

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

function formatAmount(amount: number, commodity: string): string {
	const abs = Math.abs(amount) / 100;
	const formatted = abs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
	return `${commodity} ${amount < 0 ? '-' : ''}${formatted}`;
}

// --- Helpers for multi-file support ---

function getMonthKey(date: string): string {
	return date.substring(0, 7).replace('/', '-');
}

function getMonthFilePath(ledgerDir: string, monthKey: string): string {
	return join(ledgerDir, `${monthKey}.ledger`);
}

function ensureLedgerDir(ledgerDir: string): void {
	if (!existsSync(ledgerDir)) {
		mkdirSync(ledgerDir, { recursive: true });
	}
}

function writeIncludesFile(filePath: string, monthKeys: string[]): void {
	const header = '; Cashew Journal\n';
	const includes = monthKeys
		.sort()
		.map(key => `include ledger/${key}.ledger`)
		.join('\n') + '\n';
	writeFileSync(filePath, header + includes);
}

function collectExistingIncludes(filePath: string): Set<string> {
	if (!existsSync(filePath)) return new Set();
	const content = readFileSync(filePath, 'utf-8');
	const keys = new Set<string>();
	for (const line of content.split('\n')) {
		const match = line.trim().match(/^include\s+ledger\/(\d{4}-\d{2})\.ledger$/);
		if (match) keys.add(match[1]);
	}
	return keys;
}

// --- Single-file parser (extracted from old parseLedger) ---

function parseLedgerContent(content: string, baseId: number): { transactions: ParsedTransaction[]; nextId: number } {
	const lines = content.split('\n');
	const transactions: ParsedTransaction[] = [];

	let currentTxn: Partial<ParsedTransaction> | null = null;
	let currentMetadata: Record<string, any> = {};
	let id = baseId;

	for (const line of lines) {
		const trimmed = line.trimEnd();

		if (trimmed === '') {
			if (currentTxn) {
				currentTxn.metadata = { ...currentMetadata };
				currentMetadata = {};
			}
			continue;
		}

		if (trimmed.startsWith(';')) continue;

		if (line.startsWith('    ;') || line.startsWith('\t;')) {
			const metaMatch = trimmed.trimStart().match(/^;\s*(\w+):\s*(.+)$/);
			if (metaMatch) {
				const key = metaMatch[1];
				const val = metaMatch[2].trim();
				if (key === 'tags') {
					currentMetadata[key] = val.split(/\s+/).filter(Boolean);
				} else {
					currentMetadata[key] = val;
				}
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
					metadata: currentTxn.metadata
				});
			}
			const state = headerMatch[2] === '*' ? 'cleared' : headerMatch[2] === '!' ? 'pending' : 'uncleared';
			currentTxn = {
				date: headerMatch[1],
				state,
				code: headerMatch[3] || undefined,
				payee: headerMatch[4].trim(),
				postings: []
			};
			currentMetadata = {};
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
			metadata: currentTxn.metadata || (Object.keys(currentMetadata).length > 0 ? { ...currentMetadata } : undefined)
		});
	}

	return { transactions, nextId: id };
}

// --- Public API ---

export function parseLedger(filePath: string): ParsedTransaction[] {
	if (!existsSync(filePath)) return [];
	const content = readFileSync(filePath, 'utf-8');
	const lines = content.split('\n');

	// Detect include directives
	const includePaths: string[] = [];
	const dir = dirname(filePath);

	for (const line of lines) {
		const trimmed = line.trim();
		if (trimmed.startsWith(';') || trimmed === '') continue;
		const includeMatch = trimmed.match(/^include\s+(.+)$/);
		if (includeMatch) {
			includePaths.push(join(dir, includeMatch[1]));
		}
	}

	if (includePaths.length > 0) {
		// Multi-file mode: parse each included file
		const allTransactions: ParsedTransaction[] = [];
		let nextId = 0;
		for (const incPath of includePaths) {
			if (!existsSync(incPath)) continue;
			const incContent = readFileSync(incPath, 'utf-8');
			const { transactions, nextId: newNextId } = parseLedgerContent(incContent, nextId);
			allTransactions.push(...transactions);
			nextId = newNextId;
		}
		return allTransactions;
	}

	// Single-file mode (legacy / raw edit): parse directly
	const { transactions } = parseLedgerContent(content, 0);
	return transactions;
}

export function formatTransaction(txn: Transaction): string {
	const stateMarker = txn.state === 'cleared' ? ' * ' : txn.state === 'pending' ? ' ! ' : ' ';
	const codeStr = txn.code ? `(${txn.code}) ` : '';
	let result = `${txn.date.replace(/-/g, '/')}${stateMarker}${codeStr}${txn.payee}\n`;

	// Tags as comment line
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

export function appendTransactions(filePath: string, transactions: Transaction[]): void {
	const dir = dirname(filePath);
	const ledgerDir = join(dir, 'ledger');

	ensureLedgerDir(ledgerDir);

	// Group new transactions by month
	const grouped = new Map<string, Transaction[]>();
	for (const txn of transactions) {
		const key = getMonthKey(txn.date);
		if (!grouped.has(key)) grouped.set(key, []);
		grouped.get(key)!.push(txn);
	}

	// Collect existing includes to know which months are new
	const existingIncludes = collectExistingIncludes(filePath);
	const newMonthKeys: string[] = [];

	for (const [key, txns] of grouped) {
		const monthPath = getMonthFilePath(ledgerDir, key);

		if (existsSync(monthPath)) {
			// Append to existing month file
			const content = '\n' + txns.map(formatTransaction).join('\n');
			appendFileSync(monthPath, content);
		} else {
			// Create new month file
			const body = txns.map(formatTransaction).join('\n');
			writeFileSync(monthPath, body);
		}

		if (!existingIncludes.has(key)) {
			newMonthKeys.push(key);
		}
	}

	// If there are new months, rewrite the includes file
	if (newMonthKeys.length > 0) {
		const allKeys = [...existingIncludes, ...newMonthKeys];
		writeIncludesFile(filePath, allKeys.sort());
	}
}

export function rebuildLedger(filePath: string, transactions: Transaction[]): void {
	const dir = dirname(filePath);
	const ledgerDir = join(dir, 'ledger');

	ensureLedgerDir(ledgerDir);

	// Group transactions by YYYY-MM
	const grouped = new Map<string, Transaction[]>();
	for (const txn of transactions) {
		const key = getMonthKey(txn.date);
		if (!grouped.has(key)) grouped.set(key, []);
		grouped.get(key)!.push(txn);
	}

	// Write each month file
	const monthKeys: string[] = [];
	for (const [key, txns] of grouped) {
		monthKeys.push(key);
		const monthPath = getMonthFilePath(ledgerDir, key);
		const body = txns.map(formatTransaction).join('\n');
		writeFileSync(monthPath, body);
	}

	// Remove orphaned month files (months that no longer have transactions)
	if (existsSync(ledgerDir)) {
		const existingFiles = readdirSync(ledgerDir).filter(f => f.endsWith('.ledger'));
		for (const f of existingFiles) {
			const key = f.replace('.ledger', '');
			if (!grouped.has(key)) {
				unlinkSync(join(ledgerDir, f));
			}
		}
	}

	// Rewrite journal.ledger with include directives
	writeIncludesFile(filePath, monthKeys);
}

// Used by app-state.ts for one-time migration
export function parseLedgerContentDirect(content: string): ParsedTransaction[] {
	return parseLedgerContent(content, 0).transactions;
}
