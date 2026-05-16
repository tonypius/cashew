import { readFileSync, appendFileSync, existsSync } from 'fs';
import type { Rule } from '$lib/types';

export function parseRules(filePath: string): Rule[] {
	if (!existsSync(filePath)) return [];
	const content = readFileSync(filePath, 'utf-8');
	const rules: Rule[] = [];
	let id = 0;

	for (const line of content.split('\n')) {
		const trimmed = line.trim();
		if (!trimmed || trimmed.startsWith(';')) continue;

		const parts = trimmed.split(/\s{2,}/);
		if (parts.length >= 2) {
			rules.push({
				id: ++id,
				pattern: parts[0].trim(),
				account: parts.slice(1).join('  ').trim(),
				priority: rules.length
			});
		}
	}

	return rules;
}

export function matchRule(payee: string, rules: Rule[]): string | null {
	const lower = payee.toLowerCase();
	for (const rule of rules) {
		try {
			if (new RegExp(rule.pattern, 'i').test(lower)) {
				return rule.account;
			}
		} catch {
			// Skip invalid regex patterns
		}
	}
	return null;
}

export function generateRule(payee: string, account: string): { pattern: string; account: string } {
	const pattern = payee.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').toLowerCase();
	return { pattern, account };
}

export function appendRule(
	filePath: string,
	rule: { pattern: string; account: string }
): void {
	appendFileSync(filePath, `${rule.pattern}  ${rule.account}\n`);
}
