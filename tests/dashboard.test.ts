import { describe, it, expect } from 'vitest';
import { initDb, hydrateFromParsed, getDashboardData } from '$lib/server/db';
import type { Transaction } from '$lib/types';
import Database from 'better-sqlite3';

function seedData(db: Database.Database): void {
	const txns: Transaction[] = [
		{
			id: 1, date: '2026-01-15', payee: 'Salary', state: 'cleared',
			postings: [
				{ account: 'Assets:Bank:HDFC', amount: 7500000, commodity: 'INR' },
				{ account: 'Income:Salary', amount: -7500000, commodity: 'INR' }
			]
		},
		{
			id: 2, date: '2026-01-20', payee: 'Swiggy', state: 'cleared',
			postings: [
				{ account: 'Expenses:Food:Dining', amount: 45000, commodity: 'INR' },
				{ account: 'Assets:Bank:HDFC', amount: -45000, commodity: 'INR' }
			]
		},
		{
			id: 3, date: '2026-02-10', payee: 'Uber', state: 'cleared',
			postings: [
				{ account: 'Expenses:Transport:Taxi', amount: 30000, commodity: 'INR' },
				{ account: 'Assets:Bank:HDFC', amount: -30000, commodity: 'INR' }
			]
		},
		{
			id: 4, date: '2026-02-15', payee: 'Salary', state: 'cleared',
			postings: [
				{ account: 'Assets:Bank:HDFC', amount: 7500000, commodity: 'INR' },
				{ account: 'Income:Salary', amount: -7500000, commodity: 'INR' }
			]
		},
		{
			id: 5, date: '2026-02-20', payee: 'Swiggy', state: 'cleared',
			postings: [
				{ account: 'Expenses:Food:Dining', amount: 60000, commodity: 'INR' },
				{ account: 'Assets:Bank:HDFC', amount: -60000, commodity: 'INR' }
			]
		},
		{
			id: 6, date: '2026-03-05', payee: 'Rent', state: 'cleared',
			postings: [
				{ account: 'Expenses:Rent', amount: 2000000, commodity: 'INR' },
				{ account: 'Assets:Bank:HDFC', amount: -2000000, commodity: 'INR' }
			]
		}
	];
	hydrateFromParsed(db, txns, []);
}

describe('getDashboardData', () => {
	it('returns net worth series', () => {
		const db = initDb();
		seedData(db);
		const data = getDashboardData(db, 12);
		expect(data.netWorth.length).toBeGreaterThan(0);
		const first = data.netWorth[0];
		const last = data.netWorth[data.netWorth.length - 1];
		expect(last.value).toBeGreaterThan(first.value);
		db.close();
	});

	it('returns monthly cash flow with income and expenses', () => {
		const db = initDb();
		seedData(db);
		const data = getDashboardData(db, 12);
		expect(data.cashFlow.length).toBeGreaterThan(0);
		const jan = data.cashFlow.find((m) => m.month === '2026-01');
		expect(jan).toBeDefined();
		expect(jan!.income).toBe(7500000);
		expect(jan!.expenses).toBe(45000);
		db.close();
	});

	it('returns spending by category sorted by amount desc', () => {
		const db = initDb();
		seedData(db);
		const data = getDashboardData(db, 12);
		expect(data.categories.length).toBeGreaterThan(0);
		expect(data.categories[0].account).toBe('Expenses:Rent');
		expect(data.categories[0].amount).toBe(2000000);
		db.close();
	});

	it('returns top vendors with totals and counts', () => {
		const db = initDb();
		seedData(db);
		const data = getDashboardData(db, 12);
		expect(data.vendors.length).toBeGreaterThan(0);
		const swiggy = data.vendors.find((v) => v.payee === 'Swiggy');
		expect(swiggy).toBeDefined();
		expect(swiggy!.total).toBe(105000);
		expect(swiggy!.count).toBe(2);
		db.close();
	});

	it('returns stats with netWorth, monthIncome, monthExpenses', () => {
		const db = initDb();
		seedData(db);
		const data = getDashboardData(db, 12);
		expect(data.stats.netWorth).toBeGreaterThan(0);
		expect(data.stats.uncategorized).toBe(0);
		db.close();
	});

	it('respects the months filter', () => {
		const db = initDb();
		seedData(db);
		const data = getDashboardData(db, 1);
		const months = data.cashFlow.map((m) => m.month);
		expect(months.length).toBeLessThanOrEqual(1);
		db.close();
	});
});
