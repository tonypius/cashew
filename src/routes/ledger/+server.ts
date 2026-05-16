import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readFileSync, writeFileSync } from 'fs';
import { LEDGER_FILE } from '$lib/constants';
import { createBackup } from '$lib/server/backup';
import { rehydrateDb } from '$lib/server/app-state';

export const GET: RequestHandler = async () => {
	try {
		const content = readFileSync(LEDGER_FILE, 'utf-8');
		return json({ content });
	} catch {
		return json({ content: '' });
	}
};

export const PUT: RequestHandler = async ({ request }) => {
	const { content } = await request.json();
	if (typeof content !== 'string') {
		return json({ error: 'content must be a string' }, { status: 400 });
	}

	createBackup(LEDGER_FILE);
	writeFileSync(LEDGER_FILE, content, 'utf-8');
	rehydrateDb();

	return json({ ok: true });
};
