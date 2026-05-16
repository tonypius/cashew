import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { loadBudgets, setBudget, removeBudget } from '$lib/server/budgets';

export const GET: RequestHandler = async () => {
	const budgets = loadBudgets();
	return json(budgets);
};

export const POST: RequestHandler = async ({ request }) => {
	const { category, monthlyLimit } = await request.json();
	if (!category || typeof monthlyLimit !== 'number') {
		return json({ error: 'category and monthlyLimit required' }, { status: 400 });
	}
	const budgets = setBudget(category, monthlyLimit);
	return json(budgets);
};

export const DELETE: RequestHandler = async ({ request }) => {
	const { category } = await request.json();
	if (!category) {
		return json({ error: 'category required' }, { status: 400 });
	}
	const budgets = removeBudget(category);
	return json(budgets);
};
