/**
 * Legacy Ledger Import Script
 *
 * One-time migration tool to import transactions from an existing .ledger file
 * into Cashew's journal.
 *
 * Usage:
 *   npx tsx scripts/import-ledger.ts <source.ledger> [--dry-run]
 *
 * Features:
 *   - Parses standard ledger-cli format (same parser as Cashew)
 *   - Duplicate detection: skips transactions with same date + amount + payee
 *   - Backup of current journal before merge
 *   - Dry-run mode to preview without writing
 */

import { readFileSync, writeFileSync, existsSync, copyFileSync } from 'fs';
import { join } from 'path';

// Inline the ledger parser to avoid import issues outside SvelteKit
interface ParsedTransaction {
	id: number;
	date: string;
	payee: string;
	state: 'cleared' | 'pending' | 'uncleared';
	code?: string;
	postings: { account: string; amount: number; commodity: string }[];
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

function parseLedger(filePath: string): ParsedTransaction[] {
	if (!existsSync(filePath)) return [];
	const content = readFileSync(filePath, 'utf-8');
	const lines = content.split('\n');
	const transactions: ParsedTransaction[] = [];

	let currentTxn: Partial<ParsedTransaction> | null = null;
	let id = 0;

	for (const line of lines) {
		const trimmed = line.trimEnd();

		if (trimmed === '' || trimmed.startsWith(';')) {
			continue;
		}

		if (line.startsWith('    ;') || line.startsWith('\t;')) {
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
					postings: currentTxn.postings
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
			postings: currentTxn.postings
		});
	}

	return transactions;
}

function formatAmount(amount: number, commodity: string): string {
	const abs = Math.abs(amount) / 100;
	const formatted = abs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
	return `${commodity} ${amount < 0 ? '-' : ''}${formatted}`;
}

function formatTransaction(txn: ParsedTransaction): string {
	const stateMarker = txn.state === 'cleared' ? ' * ' : txn.state === 'pending' ? ' ! ' : ' ';
	const codeStr = txn.code ? `(${txn.code}) ` : '';
	let result = `${txn.date.replace(/-/g, '/')}${stateMarker}${codeStr}${txn.payee}\n`;

	for (const posting of txn.postings) {
		const amountStr = formatAmount(posting.amount, posting.commodity);
		result += `    ${posting.account.padEnd(30)}${amountStr}\n`;
	}

	return result;
}

function computeHash(date: string, amount: number, payee: string, account: string): string {
	const crypto = require('crypto');
	return crypto.createHash('sha256').update(`${date}:${amount}:${payee}:${account}`).digest('hex').slice(0, 16);
}

// --- Main ---
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const sourcePath = args.find((a) => !a.startsWith('--'));

if (!sourcePath) {
	console.error('Usage: npx tsx scripts/import-ledger.ts <source.ledger> [--dry-run]');
	process.exit(1);
}

if (!existsSync(sourcePath)) {
	console.error(`Source file not found: ${sourcePath}`);
	process.exit(1);
}

const CWD = process.cwd();
const journalPath = join(CWD, 'data', 'journal.ledger');
const backupDir = join(CWD, 'data', 'backups');

console.log(`\n=== Cashew Ledger Import ===`);
console.log(`Source: ${sourcePath}`);
console.log(`Target: ${journalPath}`);
console.log(`Mode:   ${dryRun ? 'DRY RUN (no changes)' : 'LIVE'}\n`);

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

// Build hash set of existing transactions for dedup
const existingHashes = new Set<string>();
for (const txn of existingTxns) {
	for (const posting of txn.postings) {
		if (posting.amount !== 0) {
			const hash = computeHash(txn.date, posting.amount, txn.payee, posting.account);
			existingHashes.add(hash);
		}
	}
}

// Filter out duplicates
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

console.log(`Duplicates skipped: ${duplicates}`);
console.log(`New transactions to import: ${newTxns.length}\n`);

if (newTxns.length === 0) {
	console.log('All transactions already exist. Nothing to import.');
	process.exit(0);
}

// Show preview
console.log('--- Preview (first 10) ---');
for (const txn of newTxns.slice(0, 10)) {
	const amount = txn.postings.find((p) => p.amount > 0);
	console.log(`  ${txn.date}  ${txn.payee.padEnd(35)} ${amount ? formatAmount(amount.amount, amount.commodity) : '???'}`);
}
if (newTxns.length > 10) {
	console.log(`  ... and ${newTxns.length - 10} more`);
}
console.log('');

// Collect unique accounts from new transactions
const newAccounts = new Set<string>();
for (const txn of newTxns) {
	for (const posting of txn.postings) {
		newAccounts.add(posting.account);
	}
}
console.log(`New accounts referenced: ${newAccounts.size}`);
for (const acct of [...newAccounts].sort()) {
	console.log(`  - ${acct}`);
}
console.log('');

if (dryRun) {
	console.log('=== DRY RUN COMPLETE — no changes made ===');
	process.exit(0);
}

// Live mode: backup and write
const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const backupPath = join(backupDir, `journal_pre-import_${timestamp}.ledger`);

if (existsSync(journalPath)) {
	if (!existsSync(backupDir)) {
		const { mkdirSync } = require('fs');
		mkdirSync(backupDir, { recursive: true });
	}
	copyFileSync(journalPath, backupPath);
	console.log(`Backup created: ${backupPath}`);
}

// Append new transactions
const newContent = '\n' + newTxns.map(formatTransaction).join('\n');
const { appendFileSync } = require('fs');
appendFileSync(journalPath, newContent);

console.log(`\n=== IMPORT COMPLETE ===`);
console.log(`Imported: ${newTxns.length} transactions`);
console.log(`Skipped:  ${duplicates} duplicates`);
console.log(`\nRestart the dev server to pick up changes.`);
