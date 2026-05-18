import Database from 'better-sqlite3';

export interface RecurringGroup {
	normalizedPayee: string;
	examplePayee: string;
	avgAmount: number;
	cadence: 'monthly' | 'weekly' | 'irregular';
	occurrences: number;
	totalAmount: number;
	category: string;
}

function normalizePayee(payee: string): string {
	return payee
		.replace(/[#\d]{4,}/g, '') // Remove long numbers (UPI refs, order IDs)
		.replace(/\s+/g, ' ')
		.trim()
		.toLowerCase();
}

export function detectRecurring(db: Database.Database): RecurringGroup[] {
	// Get all expense transactions
	const rows = db.prepare(`
		SELECT t.payee, t.date, p.amount, p.account
		FROM transactions t
		JOIN postings p ON p.transaction_id = t.id
		WHERE p.amount > 0 AND p.account LIKE 'Expenses:%'
		ORDER BY t.payee, t.date
	`).all() as { payee: string; date: string; amount: number; account: string }[];

	// Group by normalized payee
	const groups = new Map<string, { payees: Set<string>; amounts: number[]; dates: string[]; category: string }>();

	for (const row of rows) {
		const norm = normalizePayee(row.payee);
		if (!norm) continue;

		if (!groups.has(norm)) {
			groups.set(norm, { payees: new Set(), amounts: [], dates: [], category: '' });
		}
		const g = groups.get(norm)!;
		g.payees.add(row.payee);
		g.amounts.push(row.amount);
		g.dates.push(row.date);
		g.category = row.account;
	}

	const recurring: RecurringGroup[] = [];

	for (const [norm, g] of groups) {
		if (g.amounts.length < 2) continue;

		// Check amount consistency (within 10% of median)
		const sorted = [...g.amounts].sort((a, b) => a - b);
		const median = sorted[Math.floor(sorted.length / 2)];
		const consistentAmounts = g.amounts.filter(
			(a) => Math.abs(a - median) / median <= 0.15
		);

		if (consistentAmounts.length < g.amounts.length * 0.6) continue;

		// Check cadence
		const dates = g.dates.sort();
		let monthlyIntervals = 0;
		let weeklyIntervals = 0;

		for (let i = 1; i < dates.length; i++) {
			const diff = (new Date(dates[i]).getTime() - new Date(dates[i - 1]).getTime()) / (1000 * 60 * 60 * 24);
			if (diff >= 25 && diff <= 35) monthlyIntervals++;
			if (diff >= 5 && diff <= 9) weeklyIntervals++;
		}

		const totalIntervals = dates.length - 1;
		let cadence: 'monthly' | 'weekly' | 'irregular' = 'irregular';
		if (totalIntervals > 0) {
			if (monthlyIntervals / totalIntervals >= 0.6) cadence = 'monthly';
			else if (weeklyIntervals / totalIntervals >= 0.6) cadence = 'weekly';
			else continue; // Not regular enough
		}

		const avgAmount = Math.round(g.amounts.reduce((a, b) => a + b, 0) / g.amounts.length);

		recurring.push({
			normalizedPayee: norm,
			examplePayee: [...g.payees][0],
			avgAmount,
			cadence,
			occurrences: g.amounts.length,
			totalAmount: g.amounts.reduce((a, b) => a + b, 0),
			category: g.category
		});
	}

	return recurring.sort((a, b) => b.totalAmount - a.totalAmount);
}
