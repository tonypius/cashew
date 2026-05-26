import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAppState, rehydrateDb } from '$lib/server/app-state';
import { createBackup } from '$lib/server/backup';
import { rebuildLedger } from '$lib/server/ledger';
import { exportAllTransactions } from '$lib/server/db';

export const PUT: RequestHandler = async ({ params, request }) => {
	const id = Number(params.id);
	const body = await request.json();

	const { db } = getAppState();

	const txnRow = db.prepare(
		'SELECT date, payee, note, state, code, metadata FROM transactions WHERE id = ?'
	).get(id) as any;

	if (!txnRow) {
		return json({ error: 'Transaction not found' }, { status: 404 });
	}

	const postings = db.prepare(
		'SELECT account, amount, commodity, note FROM postings WHERE transaction_id = ?'
	).all(id) as any[];

	let meta: Record<string, any> = {};
	try {
		if (txnRow.metadata) meta = JSON.parse(txnRow.metadata);
	} catch { /* empty */ }

	const updatedDate = body.date ?? txnRow.date;
	const updatedPayee = body.payee ?? txnRow.payee;
	const updatedState = body.state ?? txnRow.state;
	const updatedPostings = body.postings ?? postings.map((p: any) => ({
		account: p.account,
		amount: p.amount,
		commodity: p.commodity || 'INR'
	}));
	if (body.metadata) {
		meta = { ...meta, ...body.metadata };
	}

	db.prepare('DELETE FROM postings WHERE transaction_id = ?').run(id);
	db.prepare('DELETE FROM transactions WHERE id = ?').run(id);

	db.prepare(`
		INSERT INTO transactions (date, payee, state, code, metadata)
		VALUES (?, ?, ?, ?, ?)
	`).run(updatedDate, updatedPayee, updatedState, txnRow.code, JSON.stringify(meta));

	const newId = db.prepare('SELECT last_insert_rowid() as id').get() as any;
	for (const p of updatedPostings) {
		db.prepare(`
			INSERT INTO postings (transaction_id, account, amount, commodity, note)
			VALUES (?, ?, ?, ?, ?)
		`).run(newId.id, p.account, p.amount, p.commodity || 'INR', null);
	}

	createBackup('data/journal.ledger');
	rebuildLedger('data/journal.ledger', exportAllTransactions(db));
	rehydrateDb();

	return json({ ok: true, id: newId.id });
};
