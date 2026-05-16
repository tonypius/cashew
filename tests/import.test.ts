import { describe, it, expect } from 'vitest';
import { parseCsv } from '$lib/server/import';
import { BANK_PROFILES } from '$lib/constants';

describe('parseCsv', () => {
	it('parses CSV with HDFC profile', () => {
		const csv = `Date,Narration,Withdrawal Amt.,Deposit Amt.,Chq./Ref No.
01/05/2026,SWIGGY ORDER,450.00,,REF123
02/05/2026,SALARY CREDIT,,75000.00,`;
		const profile = BANK_PROFILES.find(p => p.name === 'HDFC Debit')!;
		const rows = parseCsv(csv, profile);
		expect(rows).toHaveLength(2);
		expect(rows[0].payee).toBe('SWIGGY ORDER');
		expect(rows[0].debit).toBe(45000);
		expect(rows[0].credit).toBeUndefined();
		expect(rows[1].credit).toBe(7500000);
	});

	it('handles empty rows gracefully', () => {
		const csv = `Date,Narration,Withdrawal Amt.,Deposit Amt.
01/05/2026,Test,100.00,`;
		const profile = BANK_PROFILES.find(p => p.name === 'HDFC Debit')!;
		const rows = parseCsv(csv, profile);
		expect(rows).toHaveLength(1);
	});
});
