import { readFileSync, writeFileSync, appendFileSync, existsSync } from 'fs';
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

export function parseLedger(filePath: string): ParsedTransaction[] {
	if (!existsSync(filePath)) return [];
	const content = readFileSync(filePath, 'utf-8');
	const lines = content.split('\n');
	const transactions: ParsedTransaction[] = [];

	let currentTxn: Partial<ParsedTransaction> | null = null;
	let currentMetadata: Record<string, any> = {};
	let id = 0;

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
	const content = '\n' + transactions.map(formatTransaction).join('\n');
	appendFileSync(filePath, content);
}

export function rebuildLedger(filePath: string, transactions: Transaction[]): void {
	const header = '; Cashew Journal\n; Rebuilt: ' + new Date().toISOString().slice(0, 10) + '\n\n';
	const body = transactions.map(formatTransaction).join('\n');
	writeFileSync(filePath, header + body);
}
