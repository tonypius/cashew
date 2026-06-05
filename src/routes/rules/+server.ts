import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAppState, refreshRules } from '$lib/server/app-state';
import { readFileSync, writeFileSync } from 'fs';
import { RULES_FILE } from '$lib/server/paths';

export const GET: RequestHandler = async () => {
	const { rules } = getAppState();
	return json(rules);
};

export const PUT: RequestHandler = async ({ request }) => {
	const body = await request.json();
	const { id, pattern, account } = body;

	if (!id || !pattern || !account) {
		return json({ error: 'Missing id, pattern, or account' }, { status: 400 });
	}

	const { rules } = getAppState();

	// Replace the matching rule
	const updated = rules.map((r) =>
		r.id === id ? { ...r, pattern, account } : r
	);

	// Write back to rules file
	const content =
		'; Cashew categorization rules\n' +
		updated.map((r) => `${r.pattern}  ${r.account}`).join('\n') +
		'\n';
	writeFileSync(RULES_FILE, content);
	refreshRules();
	return json({ ok: true });
};

export const DELETE: RequestHandler = async ({ url }) => {
	const id = Number(url.searchParams.get('id'));
	const { rules } = getAppState();
	const filtered = rules.filter((r) => r.id !== id);
	const content =
		'; Cashew categorization rules\n' +
		filtered.map((r) => `${r.pattern}  ${r.account}`).join('\n') +
		'\n';
	writeFileSync(RULES_FILE, content);
	refreshRules();
	return json({ ok: true });
};
