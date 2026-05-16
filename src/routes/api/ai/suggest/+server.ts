import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { classifyTransactions, loadSettings } from '$lib/server/ollama';
import { getAppState } from '$lib/server/app-state';

export const POST: RequestHandler = async ({ request }) => {
	const { payees } = await request.json() as { payees: string[] };
	if (!payees || payees.length === 0) {
		return json({ suggestions: [] });
	}

	const settings = loadSettings();
	if (!settings.aiEnabled) {
		return json({ suggestions: [] });
	}

	const { db } = getAppState();
	const accounts = (db.prepare('SELECT name FROM accounts').all() as any[]).map((r) => r.name);

	const results = await classifyTransactions(payees, accounts);
	return json({ suggestions: results });
};
