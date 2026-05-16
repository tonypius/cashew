import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAppState, refreshRules } from '$lib/server/app-state';

export const GET: RequestHandler = async () => {
	const { rules } = getAppState();
	return json(rules);
};

export const PUT: RequestHandler = async ({ request }) => {
	const body = await request.json();
	const { pattern, account } = body;

	refreshRules();
	return json({ ok: true });
};

export const DELETE: RequestHandler = async ({ url }) => {
	const id = Number(url.searchParams.get('id'));
	const { rules } = getAppState();
	const { readFileSync, writeFileSync } = await import('fs');
	const { RULES_FILE } = await import('$lib/server/paths');
	const filtered = rules.filter((r) => r.id !== id);
	const content =
		'; Cashew categorization rules\n' +
		filtered.map((r) => `${r.pattern}  ${r.account}`).join('\n') +
		'\n';
	writeFileSync(RULES_FILE, content);
	refreshRules();
	return json({ ok: true });
};
