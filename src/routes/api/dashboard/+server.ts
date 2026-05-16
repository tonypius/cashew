import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAppState } from '$lib/server/app-state';
import { getDashboardData, getBudgetComparison } from '$lib/server/db';
import { loadBudgets } from '$lib/server/budgets';

export const GET: RequestHandler = async ({ url }) => {
	const { db } = getAppState();
	const months = Number(url.searchParams.get('months') || '6');
	const data = getDashboardData(db, months);

	// Add budget comparison data
	const budgets = loadBudgets();
	data.budgets = getBudgetComparison(db, budgets);

	return json(data);
};
