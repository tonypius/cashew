import Database from 'better-sqlite3';

// SQL fragment to exclude refund and reimbursement tagged transactions
const EXCLUDE_TAGGED = `
AND NOT EXISTS (SELECT 1 FROM transactions t2 WHERE t2.id = t.id AND t2.metadata LIKE '%#refund%')
AND NOT EXISTS (SELECT 1 FROM transactions t2 WHERE t2.id = t.id AND t2.metadata LIKE '%#reimbursement%')
`;

// --- Types ---

export type DateRange = '3M' | '6M' | '1Y' | '3Y' | '5Y' | 'fy' | 'all';

export interface OverviewData {
	netWorthTimeline: { date: string; value: number }[];
	savingsRateHistory: { month: string; rate: number }[];
	healthScore: { score: number; grade: string; breakdown: { savingsRate: number; emergencyFund: number; budgetAdherence: number; debtTrend: number } };
	quickStats: { netWorth: number; monthIncome: number; monthExpenses: number; monthSavings: number; savingsRate: number; totalAssets: number; totalLiabilities: number };
}

export interface CashFlowData {
	sankey: { from: string; to: string; flow: number }[];
	waterfall: { label: string; value: number; type: 'income' | 'expense' | 'net' }[];
}

export interface TrendsData {
	yoy: { year: number; month: number; income: number; expenses: number }[];
	inflation: { category: string; month: string; amount: number; movingAvg: number | null }[];
	heatmap: { date: string; amount: number }[];
}

export interface CategoriesData {
	treemap: { category: string; parent: string; amount: number }[];
	stackedBar: { month: string; categories: Record<string, number> }[];
}

export interface ProjectionsData {
	budgetVelocity: { category: string; spent: number; projected: number; dailyAvg: number }[];
	netWorthForecast: { month: string; actual: number | null; forecast: number | null; upper: number | null; lower: number | null }[];
}

export interface VendorsData {
	vendors: { payee: string; total: number; count: number }[];
}

export interface SummaryData extends OverviewData {
	budgetPacing: { category: string; budget: number; spent: number }[];
}

// --- Helper: Convert range string to start date ---

function dateFromRange(range: DateRange, fy?: number): string | null {
	const now = new Date();
	const y = now.getFullYear();
	const m = now.getMonth(); // 0-indexed

	if (range === 'all') return null;

	if (range === 'fy') {
		const targetFy = fy ?? (m >= 3 ? y : y - 1);
		return `${targetFy}-04-01`;
	}

	const monthsBack: Record<string, number> = { '3M': 3, '6M': 6, '1Y': 12, '3Y': 36, '5Y': 60 };
	const back = monthsBack[range] ?? 12;
	const startMonth = m - back + 1;
	const startYear = y + Math.floor(startMonth / 12);
	const adjustedMonth = ((startMonth % 12) + 12) % 12;
	return new Date(startYear, adjustedMonth, 1).toISOString().slice(0, 10);
}

// --- 1. Overview Data ---

export function getOverviewData(db: Database.Database, range: DateRange, fy?: number): OverviewData {
	const startDate = dateFromRange(range, fy);
	const dateFilter = startDate ? ` AND t.date >= '${startDate}'` : '';

	const now = new Date();
	const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
	const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);

	// Quick stats (current month, excluding refunds/reimbursements)
	const monthIncome = (db.prepare(`
		SELECT COALESCE(SUM(ABS(p.amount)), 0) as total FROM postings p
		JOIN transactions t ON t.id = p.transaction_id
		WHERE p.account LIKE 'Income:%' AND t.date >= ? AND t.date <= ?
		${EXCLUDE_TAGGED}
	`).get(monthStart, monthEnd) as any).total;

	const monthExpenses = (db.prepare(`
		SELECT COALESCE(SUM(p.amount), 0) as total FROM postings p
		JOIN transactions t ON t.id = p.transaction_id
		WHERE p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized'
		AND t.date >= ? AND t.date <= ?
		${EXCLUDE_TAGGED}
	`).get(monthStart, monthEnd) as any).total;

	// Net worth: all transactions including refunds/reimbursements (they're real cash)
	const totalAssets = (db.prepare(`
		SELECT COALESCE(SUM(p.amount), 0) as total FROM postings p
		JOIN transactions t ON t.id = p.transaction_id
		WHERE p.account LIKE 'Assets:%'
	`).get() as any).total;

	const totalLiabilities = (db.prepare(`
		SELECT COALESCE(SUM(ABS(p.amount)), 0) as total FROM postings p
		JOIN transactions t ON t.id = p.transaction_id
		WHERE p.account LIKE 'Liabilities:%'
	`).get() as any).total;

	const netWorth = totalAssets - totalLiabilities;
	const monthSavings = monthIncome - monthExpenses;
	const savingsRate = monthIncome > 0 ? (monthSavings / monthIncome) * 100 : 0;

	const quickStats = { netWorth, monthIncome, monthExpenses, monthSavings, savingsRate, totalAssets, totalLiabilities };

	// Net worth timeline — include all transactions (refunds/reimbursements are real cash)
	const nwRows = db.prepare(`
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
	const netWorthTimeline = nwRows.map((row) => {
		cumulative += row.delta;
		return { date: row.month, value: cumulative };
	});

	// Savings rate history — exclude refunds/reimbursements from both income and expenses
	const cfRows = db.prepare(`
		SELECT strftime('%Y-%m', t.date) as month,
		       SUM(CASE WHEN p.account LIKE 'Income:%' THEN ABS(p.amount) ELSE 0 END) as income,
		       SUM(CASE WHEN p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized' THEN p.amount ELSE 0 END) as expenses
		FROM postings p
		JOIN transactions t ON t.id = p.transaction_id
		WHERE 1=1 ${dateFilter}
		${EXCLUDE_TAGGED}
		GROUP BY strftime('%Y-%m', t.date)
		ORDER BY month ASC
	`).all() as any[];

	const savingsRateHistory = cfRows.map((row) => ({
		month: row.month,
		rate: row.income > 0 ? ((row.income - row.expenses) / row.income) * 100 : 0
	}));

	// Health score
	const avgSavingsRate = savingsRateHistory.length > 0
		? savingsRateHistory.reduce((s, r) => s + r.rate, 0) / savingsRateHistory.length
		: 0;

	// Emergency fund: liquid assets only (not total assets)
	const liquidAccounts = ['Assets:Bank:%', 'Assets:Checking:%'];
	const liquidFilter = liquidAccounts.map(a => `p.account LIKE '${a}'`).join(' OR ');
	const liquidAssets = (db.prepare(`
		SELECT COALESCE(SUM(p.amount), 0) as total FROM postings p
		JOIN transactions t ON t.id = p.transaction_id
		WHERE ${liquidFilter}
	`).get() as any).total;

	const monthlyExpAvg = cfRows.length > 0
		? cfRows.reduce((s, r) => s + r.expenses, 0) / cfRows.length
		: 0;
	const emergencyMonths = monthlyExpAvg > 0 ? liquidAssets / monthlyExpAvg : 0;

	// Budget adherence
	const positiveMonths = savingsRateHistory.filter((r) => r.rate > 0).length;
	const totalMonths = savingsRateHistory.length || 1;
	const budgetAdherenceRatio = positiveMonths / totalMonths;

	// Debt trend
	const liabilityStart = nwRows.length > 0
		? (db.prepare(`
			SELECT COALESCE(SUM(ABS(p.amount)), 0) as total FROM postings p
			JOIN transactions t ON t.id = p.transaction_id
			WHERE p.account LIKE 'Liabilities:%' AND t.date < ?
		`).get(nwRows[0].month + '-01') as any).total
		: totalLiabilities;
	const debtReduced = liabilityStart > 0 ? (liabilityStart - totalLiabilities) / liabilityStart : 0;
	const debtTrendScore = Math.min(1, Math.max(0, debtReduced));

	const healthBreakdown = {
		savingsRate: Math.min(30, Math.max(0, (avgSavingsRate / 30) * 30)),
		emergencyFund: Math.min(25, Math.min(emergencyMonths / 6, 1) * 25),
		budgetAdherence: Math.min(20, budgetAdherenceRatio * 20),
		debtTrend: Math.min(20, debtTrendScore * 20)
	};

	const healthTotal = Math.round(
		healthBreakdown.savingsRate + healthBreakdown.emergencyFund +
		healthBreakdown.budgetAdherence + healthBreakdown.debtTrend
	);

	let grade: string;
	if (healthTotal >= 80) grade = 'A';
	else if (healthTotal >= 65) grade = 'B+';
	else if (healthTotal >= 50) grade = 'B';
	else if (healthTotal >= 35) grade = 'C';
	else grade = 'D';

	const healthScore = { score: healthTotal, grade, breakdown: healthBreakdown };

	return { netWorthTimeline, savingsRateHistory, healthScore, quickStats };
}

// --- 2. Cash Flow Data ---

export function getCashFlowData(db: Database.Database, range: DateRange, fy?: number): CashFlowData {
	const startDate = dateFromRange(range, fy);
	const dateFilter = startDate ? ` AND t.date >= '${startDate}'` : '';

	// Income sources — exclude reimbursements
	const incomeSources = db.prepare(`
		SELECT REPLACE(SUBSTR(p.account, 8), ':', ' ') as source,
		       SUM(ABS(p.amount)) as total
		FROM postings p
		JOIN transactions t ON t.id = p.transaction_id
		WHERE p.account LIKE 'Income:%' ${dateFilter}
		${EXCLUDE_TAGGED}
		GROUP BY p.account
		ORDER BY total DESC
	`).all() as any[];

	// Expense categories — exclude refunds/reimbursements
	const expenseCategories = db.prepare(`
		SELECT CASE
			WHEN INSTR(SUBSTR(p.account, 10), ':') > 0
			THEN SUBSTR(SUBSTR(p.account, 10), 1, INSTR(SUBSTR(p.account, 10), ':') - 1)
			ELSE SUBSTR(p.account, 10)
		END as cat,
		SUM(p.amount) as total
		FROM postings p
		JOIN transactions t ON t.id = p.transaction_id
		WHERE p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized' ${dateFilter}
		${EXCLUDE_TAGGED}
		GROUP BY cat
		ORDER BY total DESC
	`).all() as any[];

	const totalIncome = incomeSources.reduce((s: number, r: any) => s + r.total, 0);
	const totalExpenses = expenseCategories.reduce((s: number, r: any) => s + r.total, 0);
	const totalSavings = Math.max(0, totalIncome - totalExpenses);

	const sankey: { from: string; to: string; flow: number }[] = [];

	const expenseCats = new Set(expenseCategories.map((c: any) => c.cat));

	for (const src of incomeSources) {
		const name = expenseCats.has(src.source) ? src.source + ' (income)' : src.source;
		sankey.push({ from: name, to: 'Total Income', flow: src.total });
	}

	for (const cat of expenseCategories) {
		sankey.push({ from: 'Total Income', to: cat.cat, flow: cat.total });
	}

	if (totalSavings > 0) {
		sankey.push({ from: 'Total Income', to: 'Savings', flow: totalSavings });
	}


		// Waterfall: average monthly breakdown across selected range
		const waterfall: CashFlowData['waterfall'] = [];

		const monthCount = db.prepare(`
			SELECT COUNT(DISTINCT SUBSTR(t.date, 1, 7)) as cnt
			FROM transactions t
			JOIN postings p ON p.transaction_id = t.id
			WHERE (p.account LIKE 'Income:%' OR p.account LIKE 'Expenses:%')
			${dateFilter}
		`).get() as any;

		if (monthCount && monthCount.cnt > 0) {
			const mc = monthCount.cnt;

			const avgIncome = (db.prepare(`
				SELECT COALESCE(SUM(ABS(p.amount)), 0) as total FROM postings p
				JOIN transactions t ON t.id = p.transaction_id
				WHERE p.account LIKE 'Income:%' ${dateFilter}
			`).get() as any).total;

			const avgExpenses = db.prepare(`
				SELECT REPLACE(SUBSTR(p.account, 10), ':', ' ') as cat,
				       SUM(p.amount) as total
				FROM postings p
				JOIN transactions t ON t.id = p.transaction_id
				WHERE p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized'
				${dateFilter}
				${EXCLUDE_TAGGED}
				GROUP BY p.account
				ORDER BY total DESC
				LIMIT 5
			`).all() as any[];

			const monthIncome = Math.round(avgIncome / mc);
			const monthTopExpenses = avgExpenses.map((r: any) => ({
				...r,
				total: Math.round(r.total / mc)
			}));
			const topTotal = monthTopExpenses.reduce((s: number, r: any) => s + r.total, 0);
			const netSavings = monthIncome - topTotal;

			waterfall.push(
				{ label: 'Avg Income', value: monthIncome, type: 'income' },
				...monthTopExpenses.map((r: any) => ({ label: r.cat, value: -r.total, type: 'expense' as const })),
				{ label: 'Net Savings', value: netSavings, type: 'net' }
			);
		}

		return { sankey, waterfall };
}

// --- 3. Trends Data ---

export function getTrendsData(db: Database.Database, range: DateRange, fy?: number): TrendsData {
	// YoY: exclude refunds/reimbursements from expenses
	const yoyRows = db.prepare(`
		SELECT CAST(strftime('%Y', t.date) AS INTEGER) as year,
		       CAST(strftime('%m', t.date) AS INTEGER) as month,
		       SUM(CASE WHEN p.account LIKE 'Income:%' THEN ABS(p.amount) ELSE 0 END) as income,
		       SUM(CASE WHEN p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized' THEN p.amount ELSE 0 END) as expenses
		FROM postings p
		JOIN transactions t ON t.id = p.transaction_id
		WHERE 1=1
		${EXCLUDE_TAGGED}
		GROUP BY year, month
		ORDER BY year, month
	`).all() as any[];

	const yoy = yoyRows.map((r) => ({
		year: r.year,
		month: r.month,
		income: r.income,
		expenses: r.expenses
	}));

	// Inflation — exclude refunds/reimbursements
	const startDate = dateFromRange(range, fy);
	const dateFilter = startDate ? ` AND t.date >= '${startDate}'` : '';

	const inflationRows = db.prepare(`
		SELECT p.account as category,
		       strftime('%Y-%m', t.date) as month,
		       SUM(p.amount) as amount
		FROM postings p
		JOIN transactions t ON t.id = p.transaction_id
		WHERE p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized' ${dateFilter}
		${EXCLUDE_TAGGED}
		GROUP BY p.account, month
		ORDER BY p.account, month
	`).all() as any[];

	const catMonthMap = new Map<string, { month: string; amount: number }[]>();
	for (const row of inflationRows) {
		if (!catMonthMap.has(row.category)) catMonthMap.set(row.category, []);
		catMonthMap.get(row.category)!.push({ month: row.month, amount: row.amount });
	}

	const inflation: TrendsData['inflation'] = [];
	for (const [category, entries] of catMonthMap) {
		for (let i = 0; i < entries.length; i++) {
			const window = entries.slice(Math.max(0, i - 5), i + 1);
			const movingAvg = window.length >= 3
				? window.reduce((s, e) => s + e.amount, 0) / window.length
				: null;
			inflation.push({
				category,
				month: entries[i].month,
				amount: entries[i].amount,
				movingAvg
			});
		}
	}

	// Heatmap — exclude refunds/reimbursements
	const heatmapRows = db.prepare(`
		SELECT t.date, SUM(p.amount) as amount
		FROM postings p
		JOIN transactions t ON t.id = p.transaction_id
		WHERE p.account LIKE 'Expenses:%'
		${EXCLUDE_TAGGED}
		GROUP BY t.date
		ORDER BY t.date
	`).all() as any[];

	const heatmap = heatmapRows.map((r) => ({ date: r.date, amount: r.amount }));

	return { yoy, inflation, heatmap };
}

// --- 4. Categories Data ---

export function getCategoriesData(db: Database.Database, range: DateRange, fy?: number): CategoriesData {
	const startDate = dateFromRange(range, fy);
	const dateFilter = startDate ? ` AND t.date >= '${startDate}'` : '';

	// Treemap — exclude refunds/reimbursements
	const catRows = db.prepare(`
		SELECT p.account, SUM(p.amount) as amount
		FROM postings p
		JOIN transactions t ON t.id = p.transaction_id
		WHERE p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized' ${dateFilter}
		${EXCLUDE_TAGGED}
		GROUP BY p.account
		ORDER BY amount DESC
	`).all() as any[];

	const treemap: CategoriesData['treemap'] = catRows.map((row) => {
		const parts = row.account.split(':');
		const category = parts.length >= 3 ? parts[parts.length - 1] : parts[1] || parts[0];
		const parent = parts.length >= 3 ? parts.slice(1, -1).join(':') : parts[0];
		return { category, parent, amount: row.amount };
	});

	// Stacked bar — exclude refunds/reimbursements
	const barRows = db.prepare(`
		SELECT strftime('%Y-%m', t.date) as month,
		       CASE
				WHEN INSTR(SUBSTR(p.account, 10), ':') > 0
				THEN SUBSTR(SUBSTR(p.account, 10), 1, INSTR(SUBSTR(p.account, 10), ':') - 1)
				ELSE SUBSTR(p.account, 10)
			   END as cat,
		       SUM(p.amount) as amount
		FROM postings p
		JOIN transactions t ON t.id = p.transaction_id
		WHERE p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized' ${dateFilter}
		${EXCLUDE_TAGGED}
		GROUP BY month, cat
		ORDER BY month, cat
	`).all() as any[];

	const monthMap = new Map<string, Record<string, number>>();
	for (const row of barRows) {
		if (!monthMap.has(row.month)) monthMap.set(row.month, {});
		monthMap.get(row.month)![row.cat] = row.amount;
	}

	const stackedBar: CategoriesData['stackedBar'] = [];
	for (const [month, categories] of monthMap) {
		stackedBar.push({ month, categories });
	}

	return { treemap, stackedBar };
}

// --- 5. Projections Data ---

export function getProjectionsData(db: Database.Database): ProjectionsData {
	const now = new Date();
	const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
	const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);

	const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
	const daysElapsed = now.getDate();
	const daysRemaining = Math.max(1, daysInMonth - daysElapsed);

	// Budget velocity — exclude refunds/reimbursements from spent
	const velocityRows = db.prepare(`
		SELECT p.account as category,
		       SUM(p.amount) as spent
		FROM postings p
		JOIN transactions t ON t.id = p.transaction_id
		WHERE p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized'
		AND t.date >= ? AND t.date <= ?
		${EXCLUDE_TAGGED}
		GROUP BY p.account
		ORDER BY spent DESC
	`).all(monthStart, monthEnd) as any[];

	const budgetVelocity = velocityRows.map((row) => {
		const dailyAvg = daysElapsed > 0 ? row.spent / daysElapsed : 0;
		const projected = row.spent + (dailyAvg * daysRemaining);
		return { category: row.category, spent: row.spent, projected, dailyAvg };
	});

	// Net worth forecast — include ALL transactions (refunds/reimbursements affect net worth)
	const allNwRows = db.prepare(`
		SELECT strftime('%Y-%m', t.date) as month,
		       SUM(CASE WHEN p.account LIKE 'Assets:%' THEN p.amount ELSE 0 END) -
		       SUM(CASE WHEN p.account LIKE 'Liabilities:%' THEN ABS(p.amount) ELSE 0 END) as delta
		FROM postings p
		JOIN transactions t ON t.id = p.transaction_id
		GROUP BY strftime('%Y-%m', t.date)
		ORDER BY month ASC
	`).all() as any[];

	let runCum = 0;
	const allCumulative: { month: string; value: number }[] = [];
	for (const row of allNwRows) {
		runCum += row.delta;
		allCumulative.push({ month: row.month, value: runCum });
	}

	// Take last 6 points for regression
	const last6 = allCumulative.slice(-6);

	// Linear regression: y = mx + b
	let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
	const n = last6.length;
	for (let i = 0; i < n; i++) {
		sumX += i;
		sumY += last6[i].value;
		sumXY += i * last6[i].value;
		sumXX += i * i;
	}
	const denom = n * sumXX - sumX * sumX;
	const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
	const intercept = (sumY - slope * sumX) / n;

	// Variance-based confidence band
	const residuals = last6.map((p, i) => p.value - (slope * i + intercept));
	const variance = residuals.length > 2
		? residuals.reduce((s, r) => s + r * r, 0) / (residuals.length - 2)
		: 0;
	const stdDev = Math.sqrt(variance);

	const netWorthForecast: ProjectionsData['netWorthForecast'] = [];

	for (const point of allCumulative) {
		netWorthForecast.push({ month: point.month, actual: point.value, forecast: null, upper: null, lower: null });
	}

	if (last6.length > 0) {
		const lastMonth = last6[last6.length - 1].month;
		const [lastY, lastM] = lastMonth.split('-').map(Number);

		for (let i = 1; i <= 6; i++) {
			let projectedMonth = lastM + i;
			let projectedYear = lastY;
			while (projectedMonth > 12) {
				projectedMonth -= 12;
				projectedYear++;
			}
			const monthStr = `${projectedYear}-${String(projectedMonth).padStart(2, '0')}`;
			const x = n - 1 + i;
			const forecast = Math.round(slope * x + intercept);
			const band = Math.round(stdDev * 1.96);

			netWorthForecast.push({
				month: monthStr,
				actual: null,
				forecast,
				upper: forecast + band,
				lower: forecast - band
			});
		}
	}

	return { budgetVelocity, netWorthForecast };
}

// --- 6. Vendors Data ---

export function getVendorsData(db: Database.Database, range: DateRange, fy?: number): VendorsData {
	const startDate = dateFromRange(range, fy);
	const dateFilter = startDate ? ` AND t.date >= '${startDate}'` : '';

	const vendorRows = db.prepare(`
		SELECT t.payee as payee,
		       SUM(p.amount) as total,
		       COUNT(*) as count
		FROM postings p
		JOIN transactions t ON t.id = p.transaction_id
		WHERE p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized'
		${dateFilter}
		${EXCLUDE_TAGGED}
		GROUP BY t.payee
		ORDER BY total DESC
	`).all() as { payee: string; total: number; count: number }[];

	return { vendors: vendorRows };
}

// --- 7. Summary Data (Overview + Budget Pacing) ---

export function getSummaryData(db: Database.Database, range: DateRange, fy?: number, budgets?: { category: string; monthlyLimit: number }[]): SummaryData {
	const overview = getOverviewData(db, range, fy);

	let budgetPacing: { category: string; budget: number; spent: number }[] = [];
	if (budgets && budgets.length > 0) {
		const now = new Date();
		const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
		const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);

		const rows = db.prepare(`
			SELECT p.account, SUM(p.amount) as spent
			FROM postings p
			JOIN transactions t ON t.id = p.transaction_id
			WHERE p.account LIKE 'Expenses:%' AND p.account != 'Expenses:Uncategorized'
			AND t.date >= ? AND t.date <= ?
			${EXCLUDE_TAGGED}
			GROUP BY p.account
		`).all(monthStart, monthEnd) as any[];

		const spendMap = new Map(rows.map((r) => [r.account, r.spent]));

		budgetPacing = budgets
			.filter((b) => b.monthlyLimit > 0)
			.map((b) => ({
				category: b.category,
				budget: b.monthlyLimit,
				spent: spendMap.get(b.category) || 0
			}))
			.sort((a, b) => (b.spent / b.budget) - (a.spent / a.budget));
	}

	return { ...overview, budgetPacing };
}
