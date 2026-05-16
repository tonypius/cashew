import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';
import { DATA_DIR } from '$lib/server/paths';

export interface Budget {
	category: string;
	monthlyLimit: number; // paisa
}

const BUDGETS_FILE = join(DATA_DIR, 'budgets.json');

export function loadBudgets(): Budget[] {
	if (!existsSync(BUDGETS_FILE)) {
		writeFileSync(BUDGETS_FILE, JSON.stringify([], null, 2));
		return [];
	}
	return JSON.parse(readFileSync(BUDGETS_FILE, 'utf-8'));
}

export function saveBudgets(budgets: Budget[]): void {
	writeFileSync(BUDGETS_FILE, JSON.stringify(budgets, null, 2));
}

export function setBudget(category: string, monthlyLimit: number): Budget[] {
	const budgets = loadBudgets();
	const idx = budgets.findIndex((b) => b.category === category);
	if (idx >= 0) {
		budgets[idx].monthlyLimit = monthlyLimit;
	} else {
		budgets.push({ category, monthlyLimit });
	}
	budgets.sort((a, b) => a.category.localeCompare(b.category));
	saveBudgets(budgets);
	return budgets;
}

export function removeBudget(category: string): Budget[] {
	const budgets = loadBudgets().filter((b) => b.category !== category);
	saveBudgets(budgets);
	return budgets;
}
