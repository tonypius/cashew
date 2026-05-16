import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { addCategory, renameCategory, deleteCategory, getAllCategories, loadCategories } from '$lib/server/categories';

export const GET: RequestHandler = async () => {
	return json(getAllCategories());
};

export const POST: RequestHandler = async ({ request }) => {
	const { name } = await request.json();
	if (!name || typeof name !== 'string') {
		return json({ error: 'Category name required' }, { status: 400 });
	}
	const trimmed = name.trim();
	if (!trimmed.includes(':')) {
		return json({ error: 'Category must include prefix (e.g., Expenses:Food)' }, { status: 400 });
	}
	const categories = addCategory(trimmed);
	return json({ categories });
};

export const PUT: RequestHandler = async ({ request }) => {
	const { oldName, newName } = await request.json();
	if (!oldName || !newName) {
		return json({ error: 'oldName and newName required' }, { status: 400 });
	}
	const result = renameCategory(oldName.trim(), newName.trim());
	if ('error' in result) {
		return json(result, { status: 400 });
	}
	return json(result);
};

export const DELETE: RequestHandler = async ({ url }) => {
	const name = url.searchParams.get('name');
	if (!name) {
		return json({ error: 'Category name required' }, { status: 400 });
	}
	const result = deleteCategory(name);
	if ('error' in result) {
		return json(result, { status: 400 });
	}
	return json(result);
};
