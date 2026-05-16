import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { writeFileSync, mkdirSync, rmSync } from 'fs';
import { parseLedger, formatTransaction, appendTransactions } from '$lib/server/ledger';
import type { Transaction } from '$lib/types';

const TEST_DIR = 'data/test-ledger';
const TEST_FILE = `${TEST_DIR}/journal.ledger`;

beforeEach(() => {
	mkdirSync(TEST_DIR, { recursive: true });
});

afterEach(() => {
	rmSync(TEST_DIR, { recursive: true, force: true });
});

describe('parseLedger', () => {
	it('parses a simple transaction with two postings', () => {
		const content = `
2026/05/01 * Swiggy
    Expenses:Food:Dining          INR 450.00
    Assets:Bank:HDFC              INR -450.00
`;
		writeFileSync(TEST_FILE, content);
		const txns = parseLedger(TEST_FILE);
		expect(txns).toHaveLength(1);
		expect(txns[0].date).toBe('2026-05-01');
		expect(txns[0].payee).toBe('Swiggy');
		expect(txns[0].state).toBe('cleared');
		expect(txns[0].postings).toHaveLength(2);
		expect(txns[0].postings[0].account).toBe('Expenses:Food:Dining');
		expect(txns[0].postings[0].amount).toBe(45000);
		expect(txns[0].postings[0].commodity).toBe('INR');
	});

	it('parses pending transaction with !', () => {
		const content = `
2026/05/03 ! Amazon India
    Expenses:Shopping:Electronics  INR 2,499.00
    Assets:Bank:ICICI              INR -2,499.00
`;
		writeFileSync(TEST_FILE, content);
		const txns = parseLedger(TEST_FILE);
		expect(txns[0].state).toBe('pending');
	});

	it('parses uncleared transaction (no marker)', () => {
		const content = `
2026/05/05 Grocery Store
    Expenses:Food:Groceries  INR 650.00
    Assets:Bank:HDFC          INR -650.00
`;
		writeFileSync(TEST_FILE, content);
		const txns = parseLedger(TEST_FILE);
		expect(txns[0].state).toBe('uncleared');
	});

	it('parses metadata comments', () => {
		const content = `
2026/05/01 * Swiggy
    ; Source: import
    ; UUID: abc123
    Expenses:Food:Dining          INR 450.00
    Assets:Bank:HDFC              INR -450.00
`;
		writeFileSync(TEST_FILE, content);
		const txns = parseLedger(TEST_FILE);
		expect((txns[0] as any).metadata).toEqual({ Source: 'import', UUID: 'abc123' });
	});

	it('skips comment-only lines', () => {
		const content = `; This is a comment

2026/05/01 * Test
    Expenses:Test  INR 100.00
    Assets:Test    INR -100.00
`;
		writeFileSync(TEST_FILE, content);
		const txns = parseLedger(TEST_FILE);
		expect(txns).toHaveLength(1);
	});

	it('returns empty array for empty file', () => {
		writeFileSync(TEST_FILE, '');
		const txns = parseLedger(TEST_FILE);
		expect(txns).toHaveLength(0);
	});
});

describe('formatTransaction', () => {
	it('formats a cleared transaction to ledger string', () => {
		const txn: Transaction = {
			id: 1,
			date: '2026-05-01',
			payee: 'Swiggy',
			state: 'cleared',
			postings: [
				{ account: 'Expenses:Food:Dining', amount: 45000, commodity: 'INR' },
				{ account: 'Assets:Bank:HDFC', amount: -45000, commodity: 'INR' }
			]
		};
		const result = formatTransaction(txn);
		expect(result).toContain('2026/05/01 * Swiggy');
		expect(result).toContain('Expenses:Food:Dining');
		expect(result).toContain('Assets:Bank:HDFC');
		expect(result).toContain('450.00');
		expect(result).toContain('-450.00');
	});
});

describe('appendTransactions', () => {
	it('appends transactions to existing file', () => {
		writeFileSync(TEST_FILE, '; existing\n');
		const txn: Transaction = {
			id: 1,
			date: '2026-05-01',
			payee: 'Test',
			state: 'cleared',
			postings: [
				{ account: 'Expenses:Test', amount: 10000, commodity: 'INR' },
				{ account: 'Assets:Test', amount: -10000, commodity: 'INR' }
			]
		};
		appendTransactions(TEST_FILE, [txn]);
		const content = parseLedger(TEST_FILE);
		expect(content).toHaveLength(1);
	});
});
