import { describe, it, expect, beforeEach } from 'vitest';
import { initDb, hydrateFromParsed, queryTransactions, insertTransaction, getAccounts, getStats } from '$lib/server/db';
import type { Transaction } from '$lib/types';
import Database from 'better-sqlite3';

describe('initDb', () => {
	it('creates all required tables', () => {
		const db = initDb();
		const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
		const names = tables.map((t: any) => t.name);
		expect(names).toContain('accounts');
		expect(names).toContain('transactions');
		expect(names).toContain('postings');
		expect(names).toContain('rules_cache');
		db.close();
	});
});

describe('hydrateFromParsed', () => {
	it('inserts parsed transactions into SQLite', () => {
		const db = initDb();
		const txns: Transaction[] = [{
			id: 1,
			date: '2026-05-01',
			payee: 'Swiggy',
			state: 'cleared',
			postings: [
				{ account: 'Expenses:Food:Dining', amount: 45000, commodity: 'INR' },
				{ account: 'Assets:Bank:HDFC', amount: -45000, commodity: 'INR' }
			]
		}];
		hydrateFromParsed(db, txns, []);

		const count = db.prepare('SELECT COUNT(*) as c FROM transactions').get() as any;
		expect(count.c).toBe(1);

		const accounts = getAccounts(db);
		expect(accounts.map(a => a.name)).toContain('Expenses:Food:Dining');
		db.close();
	});
});

describe('queryTransactions', () => {
	it('returns paginated transactions', () => {
		const db = initDb();
		const txns: Transaction[] = [
			{
				id: 1, date: '2026-05-01', payee: 'Swiggy', state: 'cleared',
				postings: [
					{ account: 'Expenses:Food:Dining', amount: 45000, commodity: 'INR' },
					{ account: 'Assets:Bank:HDFC', amount: -45000, commodity: 'INR' }
				]
			},
			{
				id: 2, date: '2026-05-02', payee: 'Zomato', state: 'uncleared',
				postings: [
					{ account: 'Expenses:Food:Dining', amount: 60000, commodity: 'INR' },
					{ account: 'Assets:Bank:HDFC', amount: -60000, commodity: 'INR' }
				]
			}
		];
		hydrateFromParsed(db, txns, []);

		const page1 = queryTransactions(db, { page: 1, limit: 1 });
		expect(page1.transactions).toHaveLength(1);
		expect(page1.total).toBe(2);
		db.close();
	});

	it('filters by account', () => {
		const db = initDb();
		const txns: Transaction[] = [{
			id: 1, date: '2026-05-01', payee: 'Swiggy', state: 'cleared',
			postings: [
				{ account: 'Expenses:Food:Dining', amount: 45000, commodity: 'INR' },
				{ account: 'Assets:Bank:HDFC', amount: -45000, commodity: 'INR' }
			]
		}];
		hydrateFromParsed(db, txns, []);

		const result = queryTransactions(db, { account: 'Expenses:Food' });
		expect(result.transactions).toHaveLength(1);
		db.close();
	});
});

describe('insertTransaction', () => {
	it('inserts a new transaction and updates accounts', () => {
		const db = initDb();
		const txn: Transaction = {
			id: 0, date: '2026-05-05', payee: 'Cash Payment', state: 'uncleared',
			postings: [
				{ account: 'Expenses:Food:Dining', amount: 20000, commodity: 'INR' },
				{ account: 'Assets:Cash', amount: -20000, commodity: 'INR' }
			]
		};
		const inserted = insertTransaction(db, txn, null);
		expect(inserted.id).toBeGreaterThan(0);

		const accounts = getAccounts(db);
		expect(accounts.map(a => a.name)).toContain('Assets:Cash');
		db.close();
	});
});
