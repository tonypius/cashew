import Database from 'better-sqlite3';
import type { Transaction, Posting, Account, Rule, StatsResult } from '$lib/types';
import { getAccountType } from '$lib/constants';

export function initDb(): Database.Database {
	const db = new Database(':memory:');
	db.exec(`
		CREATE TABLE IF NOT EXISTS accounts (
			id INTEGER PRIMARY KEY,
			name TEXT UNIQUE NOT NULL,
			type TEXT NOT NULL
		);
		CREATE TABLE IF NOT EXISTS transactions (
			id INTEGER PRIMARY KEY,
			date TEXT NOT NULL,
			payee TEXT NOT NULL,
			note TEXT,
			state TEXT DEFAULT 'uncleared',
			code TEXT,
			hash TEXT UNIQUE,
			metadata TEXT
		);
		CREATE TABLE IF NOT EXISTS postings (
			id INTEGER PRIMARY KEY,
			transaction_id INTEGER REFERENCES transactions(id),
			account TEXT NOT NULL,
			amount INTEGER NOT NULL,
			commodity TEXT DEFAULT 'INR',
			note TEXT,
			virtual INTEGER DEFAULT 0
		);
		CREATE TABLE IF NOT EXISTS rules_cache (
			id INTEGER PRIMARY KEY,
			pattern TEXT NOT NULL,
			account TEXT NOT NULL,
			priority INTEGER DEFAULT 0
		);
	`);
	return db;
}

function ensureAccount(db: Database.Database, name: string): void {
	const type = getAccountType(name);
	db.prepare('INSERT OR IGNORE INTO accounts (name, type) VALUES (?, ?)').run(name, type);
}

export function hydrateFromParsed(
	db: Database.Database,
	transactions: Transaction[],
	rules: Rule[]
): void {
	const insertTxn = db.prepare(`
		INSERT INTO transactions (date, payee, note, state, code, hash, metadata)
		VALUES (?, ?, ?, ?, ?, ?, ?)
	`);
	const insertPosting = db.prepare(`
		INSERT INTO postings (transaction_id, account, amount, commodity, note)
		VALUES (?, ?, ?, ?, ?)
	`);
	const insertRule = db.prepare(`
		INSERT INTO rules_cache (pattern, account, priority)
		VALUES (?, ?, ?)
	`);

	const insertAll = db.transaction(() => {
		for (const rule of rules) {
			insertRule.run(rule.pattern, rule.account, rule.priority);
		}

		for (const txn of transactions) {
			const metadata = (txn as any).metadata ? JSON.stringify((txn as any).metadata) : null;
			const result = insertTxn.run(
				txn.date, txn.payee, txn.note || null, txn.state, txn.code || null,
				txn.id ? `hash-${txn.id}` : null, metadata
			);
			const txnId = result.lastInsertRowid as number;

			for (const posting of txn.postings) {
				ensureAccount(db, posting.account);
				insertPosting.run(
					txnId, posting.account, posting.amount, posting.commodity, posting.note || null
				);
			}
		}
	});

	insertAll();
}

export function queryTransactions(
	db: Database.Database,
	opts: {
		page?: number;
		limit?: number;
		account?: string;
		dateFrom?: string;
		dateTo?: string;
		search?: string;
		state?: string;
	}
): { transactions: Transaction[]; total: number } {
	const page = opts.page || 1;
	const limit = opts.limit || 50;
	const offset = (page - 1) * limit;

	let where = '1=1';
	const params: any[] = [];

	if (opts.account) {
		where += ' AND t.id IN (SELECT transaction_id FROM postings WHERE account LIKE ?)';
		params.push(`%${opts.account}%`);
	}
	if (opts.dateFrom) {
		where += ' AND t.date >= ?';
		params.push(opts.dateFrom);
	}
	if (opts.dateTo) {
		where += ' AND t.date <= ?';
		params.push(opts.dateTo);
	}
	if (opts.search) {
		where += ' AND t.payee LIKE ?';
		params.push(`%${opts.search}%`);
	}

	const countResult = db.prepare(`SELECT COUNT(*) as c FROM transactions t WHERE ${where}`).get(...params) as any;
	const total = countResult.c;

	const rows = db.prepare(`
		SELECT t.id, t.date, t.payee, t.note, t.state, t.code, t.metadata
		FROM transactions t
		WHERE ${where}
		ORDER BY t.date DESC, t.id DESC
		LIMIT ? OFFSET ?
	`).all(...params, limit, offset) as any[];

	const transactions: Transaction[] = rows.map((row) => {
		const postings = db.prepare(
			'SELECT account, amount, commodity, note FROM postings WHERE transaction_id = ?'
		).all(row.id) as Posting[];

		return {
			id: row.id,
			date: row.date,
			payee: row.payee,
			note: row.note,
			state: row.state,
			code: row.code,
			postings: postings.map((p) => ({
				account: p.account,
				amount: p.amount,
				commodity: p.commodity,
				note: p.note || undefined
			}))
		};
	});

	return { transactions, total };
}

export function insertTransaction(
	db: Database.Database,
	txn: Transaction,
	hash: string | null
): Transaction {
	const insertTxn = db.prepare(`
		INSERT INTO transactions (date, payee, note, state, code, hash, metadata)
		VALUES (?, ?, ?, ?, ?, ?, ?)
	`);
	const insertPosting = db.prepare(`
		INSERT INTO postings (transaction_id, account, amount, commodity, note)
		VALUES (?, ?, ?, ?, ?)
	`);

	const result = insertTxn.run(
		txn.date, txn.payee, txn.note || null, txn.state, txn.code || null, hash, null
	);
	const txnId = result.lastInsertRowid as number;

	for (const posting of txn.postings) {
		ensureAccount(db, posting.account);
		insertPosting.run(txnId, posting.account, posting.amount, posting.commodity, posting.note || null);
	}

	return { ...txn, id: txnId };
}

export function getAccounts(db: Database.Database): Account[] {
	return db.prepare('SELECT id, name, type FROM accounts ORDER BY name').all() as Account[];
}

export function getUncategorizedCount(db: Database.Database): number {
	const result = db.prepare(`
		SELECT COUNT(DISTINCT t.id) as c
		FROM transactions t
		WHERE t.id IN (
			SELECT DISTINCT p.transaction_id FROM postings p
			WHERE p.account = 'Expenses:Uncategorized'
		)
	`).get() as any;
	return result.c;
}

export function exportAllTransactions(db: Database.Database): Transaction[] {
	const rows = db.prepare(`
		SELECT t.id, t.date, t.payee, t.note, t.state, t.code
		FROM transactions t
		ORDER BY t.date ASC, t.id ASC
	`).all() as any[];

	return rows.map((row) => {
		const postings = db.prepare(
			'SELECT account, amount, commodity, note FROM postings WHERE transaction_id = ?'
		).all(row.id) as Posting[];
		return {
			id: row.id,
			date: row.date,
			payee: row.payee,
			note: row.note,
			state: row.state,
			code: row.code,
			postings: postings.map((p) => ({
				account: p.account,
				amount: p.amount,
				commodity: p.commodity,
				note: p.note || undefined
			}))
		};
	});
}

export function getStats(db: Database.Database): StatsResult {
	const totalTxns = (db.prepare('SELECT COUNT(*) as c FROM transactions').get() as any).c;
	const totalAccounts = (db.prepare('SELECT COUNT(*) as c FROM accounts').get() as any).c;
	const uncategorized = getUncategorizedCount(db);

	const dateRange = db.prepare(
		'SELECT MIN(date) as from_d, MAX(date) as to_d FROM transactions'
	).get() as any;

	return {
		totalTransactions: totalTxns,
		totalAccounts: totalAccounts,
		uncategorized,
		dateRange: { from: dateRange?.from_d || null, to: dateRange?.to_d || null }
	};
}
