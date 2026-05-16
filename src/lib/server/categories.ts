import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';
import { DATA_DIR } from '$lib/server/paths';
import { DEFAULT_ACCOUNTS } from '$lib/constants';
import { getAccountType } from '$lib/constants';
import type { Account } from '$lib/types';

const CATEGORIES_FILE = join(DATA_DIR, 'categories.json');

export function loadCategories(): string[] {
	if (!existsSync(CATEGORIES_FILE)) {
		writeFileSync(CATEGORIES_FILE, JSON.stringify(DEFAULT_ACCOUNTS, null, 2));
		return [...DEFAULT_ACCOUNTS];
	}
	return JSON.parse(readFileSync(CATEGORIES_FILE, 'utf-8'));
}

export function saveCategories(categories: string[]): void {
	writeFileSync(CATEGORIES_FILE, JSON.stringify(categories, null, 2));
}

export function addCategory(name: string): string[] {
	const categories = loadCategories();
	if (categories.includes(name)) return categories;
	categories.push(name);
	categories.sort();
	saveCategories(categories);
	return categories;
}

export function renameCategory(oldName: string, newName: string): { categories: string[]; affected: number } | { error: string } {
	if (!oldName || !newName) return { error: 'Names required' };
	const categories = loadCategories();
	const idx = categories.indexOf(oldName);
	if (idx === -1) return { error: 'Category not found' };
	if (categories.includes(newName)) return { error: 'Category already exists' };

	// Rename the category and any children (e.g., Expenses:Food → Expenses:Food:New)
	const updated = categories.map((c) =>
		c === oldName ? newName : c.startsWith(oldName + ':') ? newName + c.slice(oldName.length) : c
	);
	updated.sort();
	saveCategories(updated);
	return { categories: updated, affected: 1 };
}

export function deleteCategory(name: string): { categories: string[] } | { error: string } {
	const categories = loadCategories();
	const idx = categories.indexOf(name);
	if (idx === -1) return { error: 'Category not found' };

	// Remove category and children
	const filtered = categories.filter((c) => c !== name && !c.startsWith(name + ':'));
	saveCategories(filtered);
	return { categories: filtered };
}

export function getAllCategories(): Account[] {
	const categories = loadCategories();
	return categories.map((name, i) => ({
		id: i + 1,
		name,
		type: getAccountType(name)
	}));
}
