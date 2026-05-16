import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAppState, rehydrateDb } from '$lib/server/app-state';
import { queryTransactions, insertTransaction } from '$lib/server/db';
import { appendTransactions } from '$lib/server/ledger';
import { createBackup } from '$lib/server/backup';

export const GET: RequestHandler = async ({ url }) => {
	const { db } = getAppState();
	const result = queryTransactions(db, {
		page: Number(url.searchParams.get('page') || '1'),
		limit: Number(url.searchParams.get('limit') || '50'),
		account: url.searchParams.get('account') || undefined,
		dateFrom: url.searchParams.get('dateFrom') || undefined,
		dateTo: url.searchParams.get('dateTo') || undefined,
		search: url.searchParams.get('search') || undefined
	});
	return json(result);
};

export const POST: RequestHandler = async ({ request }) => {
	const body = await request.json();
	const { date, payee, postings } = body;

	if (!date || !payee || !postings?.length) {
		return json({ error: 'Missing required fields' }, { status: 400 });
	}

	const { db } = getAppState();
	const txn = {
		id: 0,
		date,
		payee,
		state: 'uncleared' as const,
		postings: postings.map((p: any) => ({
			account: p.account,
			amount: p.amount,
			commodity: p.commodity || 'INR'
		}))
	};

	const inserted = insertTransaction(db, txn, null);

	createBackup('data/journal.ledger');
	appendTransactions('data/journal.ledger', [inserted]);
	rehydrateDb();

	return json(inserted);
};
