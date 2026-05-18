import Database from 'better-sqlite3';

export interface Anomaly {
	type: 'spike' | 'large' | 'new_vendor';
	message: string;
	payee: string;
	amount: number;
	month: string;
	details: string;
}

export function detectAnomalies(db: Database.Database): Anomaly[] {
	const anomalies: Anomaly[] = [];

	// Get current month and previous months
	const now = new Date();
	const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
	const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 6, 1);
	const sixMonthsAgoStr = `${sixMonthsAgo.getFullYear()}-${String(sixMonthsAgo.getMonth() + 1).padStart(2, '0')}`;

	// 1. Category spending spikes (3x monthly average)
	const categoryMonthly = db.prepare(`
		SELECT
			substr(t.date, 1, 7) as month,
			p.account,
			SUM(p.amount) as total
		FROM transactions t
		JOIN postings p ON p.transaction_id = t.id
		WHERE p.amount > 0
			AND p.account LIKE 'Expenses:%'
			AND substr(t.date, 1, 7) >= ?
		GROUP BY month, p.account
		ORDER BY p.account, month
	`).all(sixMonthsAgoStr) as { month: string; account: string; total: number }[];

	const categoryAvg = new Map<string, number[]>();
	for (const row of categoryMonthly) {
		if (!categoryAvg.has(row.account)) categoryAvg.set(row.account, []);
		categoryAvg.get(row.account)!.push(row.total);
	}

	for (const [account, totals] of categoryAvg) {
		if (totals.length < 3) continue;
		const currentTotal = totals[totals.length - 1];
		const prevTotals = totals.slice(0, -1);
		const avg = prevTotals.reduce((a, b) => a + b, 0) / prevTotals.length;
		if (avg > 0 && currentTotal >= avg * 3) {
			anomalies.push({
				type: 'spike',
				message: `Spending spike in ${account.replace('Expenses:', '')}`,
				payee: account.replace('Expenses:', ''),
				amount: currentTotal,
				month: currentMonth,
				details: `${formatINR(currentTotal)} this month vs ${formatINR(Math.round(avg))} avg (${Math.round(currentTotal / avg)}x)`
			});
		}
	}

	// 2. Large transactions (> 3x average for that vendor)
	const vendorAvg = db.prepare(`
		SELECT
			t.payee,
			AVG(p.amount) as avg_amount,
			MAX(p.amount) as max_amount
		FROM transactions t
		JOIN postings p ON p.transaction_id = t.id
		WHERE p.amount > 0
			AND t.payee IS NOT NULL
			AND t.payee != ''
		GROUP BY t.payee
		HAVING COUNT(*) >= 3
	`).all() as { payee: string; avg_amount: number; max_amount: number }[];

	const vendorAvgMap = new Map(vendorAvg.map((v) => [v.payee, v.avg_amount]));

	const recentLarge = db.prepare(`
		SELECT t.payee, t.date, p.amount, p.account
		FROM transactions t
		JOIN postings p ON p.transaction_id = t.id
		WHERE p.amount > 0
			AND substr(t.date, 1, 7) = ?
			AND t.payee IS NOT NULL
			AND t.payee != ''
		ORDER BY p.amount DESC
		LIMIT 20
	`).all(currentMonth) as { payee: string; date: string; amount: number; account: string }[];

	for (const txn of recentLarge) {
		const avg = vendorAvgMap.get(txn.payee);
		if (avg && avg > 0 && txn.amount >= avg * 3 && txn.amount >= 50000) {
			anomalies.push({
				type: 'large',
				message: `Large transaction at ${txn.payee}`,
				payee: txn.payee,
				amount: txn.amount,
				month: currentMonth,
				details: `${formatINR(txn.amount)} (avg: ${formatINR(Math.round(avg))})`
			});
		}
	}

	// 3. New vendors (first transaction this month)
	const firstAppearances = db.prepare(`
		SELECT t.payee, MIN(t.date) as first_date, p.amount
		FROM transactions t
		JOIN postings p ON p.transaction_id = t.id
		WHERE p.amount > 0
			AND t.payee IS NOT NULL
			AND t.payee != ''
		GROUP BY t.payee
		HAVING substr(first_date, 1, 7) = ?
		ORDER BY p.amount DESC
		LIMIT 10
	`).all(currentMonth) as { payee: string; first_date: string; amount: number }[];

	for (const vendor of firstAppearances) {
		if (vendor.amount >= 10000) {
			anomalies.push({
				type: 'new_vendor',
				message: `New vendor: ${vendor.payee}`,
				payee: vendor.payee,
				amount: vendor.amount,
				month: currentMonth,
				details: `First transaction: ${formatINR(vendor.amount)}`
			});
		}
	}

	return anomalies.slice(0, 15);
}

function formatINR(paisa: number): string {
	const abs = Math.abs(paisa);
	const formatted = (abs / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 });
	return (paisa < 0 ? '-' : '') + '₹' + formatted;
}
