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
		where += ' AND (t.payee LIKE ? OR t.id IN (SELECT transaction_id FROM postings WHERE account LIKE ?))';
		params.push(`%${opts.search}%`, `%${opts.search}%`);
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
			})),
			metadata: row.metadata ? JSON.parse(row.metadata) : undefined
		};
	});

	return { transactions, total };
}

export function resolveTransactionIds(
	db: Database.Database,
	filters: {
		account?: string;
		dateFrom?: string;
		dateTo?: string;
		search?: string;
	}
): number[] {
	let where = '1=1';
	const params: any[] = [];

	if (filters.account) {
		where += ' AND t.id IN (SELECT transaction_id FROM postings WHERE account LIKE ?)';
		params.push(`%${filters.account}%`);
	}
	if (filters.dateFrom) {
		where += ' AND t.date >= ?';
		params.push(filters.dateFrom);
	}
	if (filters.dateTo) {
		where += ' AND t.date <= ?';
		params.push(filters.dateTo);
	}
	if (filters.search) {
		where += ' AND (t.payee LIKE ? OR t.id IN (SELECT transaction_id FROM postings WHERE account LIKE ?))';
		params.push(`%${filters.search}%`, `%${filters.search}%`);
	}

	const rows = db.prepare(
		`SELECT t.id FROM transactions t WHERE ${where} ORDER BY t.date DESC, t.id DESC`
	).all(...params) as any[];

	return rows.map((r: any) => r.id);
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
		SELECT t.id, t.date, t.payee, t.note, t.state, t.code, t.metadata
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
			})),
			metadata: row.metadata ? JSON.parse(row.metadata) : undefined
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

export interface DashboardData {
	stats: {
		netWorth: number;
		monthIncome: number;
		monthExpenses: number;
		uncategorized: number;
	};
	netWorth: { date: string; value: number }[];
	cashFlow: { month: string; income: number; expenses: number }[];
	categories: { account: string; amount: number }[];
	vendors: { payee: string; total: number; count: number }[];
	budgets: { category: string; budget: number; spent: number }[];
}

export function getDashboardData(db: Database.Database, months: number): DashboardData {
	const now = new Date();
	const dateFrom = months > 0
		? new Date(now.getFullYear(), now.getMonth() - months + 1, 1).toISOString().slice(0, 10)
		: null;

	const dateFilter = dateFrom ? ` AND t.date >= '${dateFrom}'` : '';

	const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
	const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);

	const netWorth = (() => {
		const assets = (db.prepare(
			`SELECT COALESCE(SUM(p.amount), 0) as total FROM postings p
			 JOIN transactions t ON t.id = p.transaction_id
			 WHERE p.account LIKE 'Assets:%'`
		).get() as any).total;
		const liabilities = (db.prepare(
			`SELECT COALESCE(SUM(p.amount), 0) as total FROM postings p
			 JOIN transactions t ON t.id = p.transaction_id
			 WHERE p.account LIKE 'Liabilities:%'`
		).get() as any).total;
		return assets - Math.abs(liabilities);
	})();

	const monthIncome = (db.prepare(
		`SELECT COALESCE(SUM(ABS(p.amount)), 0) as total FROM postings p
		 JOIN transactions t ON t.id = p.transaction_id
		 WHERE p.account LIKE 'Income:%' AND t.date >= ? AND t.date <= ?`
	).get(monthStart, monthEnd) as any).total;

	const monthExpenses = (db.prepare(
		`SELECT COALESCE(SUM(p.amount), 0) as total FROM postings p
		 JOIN transactions t ON t.id = p.transaction_id
		 WHERE p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized'
		 AND t.date >= ? AND t.date <= ?`
	).get(monthStart, monthEnd) as any).total;

	const uncategorized = getUncategorizedCount(db);

	const netWorthRows = db.prepare(`
		SELECT strftime('%Y-%m', t.date) as month,
		       SUM(CASE WHEN p.account LIKE 'Assets:%' THEN p.amount ELSE 0 END) -
		       SUM(CASE WHEN p.account LIKE 'Liabilities:%' THEN ABS(p.amount) ELSE 0 END) as delta
		FROM postings p
		JOIN transactions t ON t.id = p.transaction_id
		WHERE 1=1 ${dateFilter}
		GROUP BY strftime('%Y-%m', t.date)
		ORDER BY month ASC
	`).all() as any[];

	let cumulative = 0;
	const netWorthSeries = netWorthRows.map((row) => {
		cumulative += row.delta;
		return { date: row.month, value: cumulative };
	});

	const cashFlowRows = db.prepare(`
		SELECT strftime('%Y-%m', t.date) as month,
		       SUM(CASE WHEN p.account LIKE 'Income:%' THEN ABS(p.amount) ELSE 0 END) as income,
		       SUM(CASE WHEN p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized' THEN p.amount ELSE 0 END) as expenses
		FROM postings p
		JOIN transactions t ON t.id = p.transaction_id
		WHERE 1=1 ${dateFilter}
		GROUP BY strftime('%Y-%m', t.date)
		ORDER BY month ASC
	`).all() as any[];

	const cashFlow = cashFlowRows.map((row) => ({
		month: row.month,
		income: row.income,
		expenses: row.expenses
	}));

	const categoryRows = db.prepare(`
		SELECT p.account, SUM(p.amount) as amount
		FROM postings p
		JOIN transactions t ON t.id = p.transaction_id
		WHERE p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized'
		${dateFilter}
		GROUP BY p.account
		ORDER BY amount DESC
		LIMIT 8
	`).all() as any[];

	const categories = categoryRows.map((row) => ({
		account: row.account,
		amount: row.amount
	}));

	const vendorRows = db.prepare(`
		SELECT t.payee, SUM(CASE WHEN p.amount > 0 AND p.account LIKE 'Expenses:%' THEN p.amount ELSE 0 END) as total,
		       COUNT(DISTINCT t.id) as count
		FROM transactions t
		JOIN postings p ON p.transaction_id = t.id
		WHERE 1=1 ${dateFilter}
		GROUP BY t.payee
		HAVING total > 0
		ORDER BY total DESC
		LIMIT 20
	`).all() as any[];

	const vendors = vendorRows.map((row) => ({
		payee: row.payee,
		total: row.total,
		count: row.count
	}));

	return {
		stats: { netWorth, monthIncome, monthExpenses, uncategorized },
		netWorth: netWorthSeries,
		cashFlow,
		categories,
		vendors,
		budgets: []
	};
	}

	export function getBudgetComparison(db: Database.Database, budgets: { category: string; monthlyLimit: number }[]): { category: string; budget: number; spent: number }[] {
		const now = new Date();
		const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
		const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);

		const rows = db.prepare(`
			SELECT p.account, SUM(p.amount) as spent
			FROM postings p
			JOIN transactions t ON t.id = p.transaction_id
			WHERE p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized'
			AND t.date >= ? AND t.date <= ?
			AND NOT EXISTS (SELECT 1 FROM transactions t2 WHERE t2.id = t.id AND t2.metadata LIKE '%#refund%')
			AND NOT EXISTS (SELECT 1 FROM transactions t2 WHERE t2.id = t.id AND t2.metadata LIKE '%#reimbursement%')
			GROUP BY p.account
		`).all(monthStart, monthEnd) as any[];

		const spendMap = new Map(rows.map((r) => [r.account, r.spent]));

		return budgets
			.filter((b) => b.monthlyLimit > 0)
			.map((b) => ({
				category: b.category,
				budget: b.monthlyLimit,
				spent: spendMap.get(b.category) || 0
			}))
			.sort((a, b) => (b.spent / b.budget) - (a.spent / a.budget));
	}

