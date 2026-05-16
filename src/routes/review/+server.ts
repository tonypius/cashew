import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAppState, rehydrateDb, refreshRules } from '$lib/server/app-state';
import { generateRule, appendRule } from '$lib/server/rules';
import { createBackup } from '$lib/server/backup';
import { rebuildLedger } from '$lib/server/ledger';
import { exportAllTransactions, insertTransaction } from '$lib/server/db';
import type { Transaction } from '$lib/types';

export const GET: RequestHandler = async ({ url }) => {
	const { db } = getAppState();
	const page = Number(url.searchParams.get('page') || '1');
	const limit = Number(url.searchParams.get('limit') || '25');

	const rows = db.prepare(`
		SELECT DISTINCT t.id, t.date, t.payee, t.state
		FROM transactions t
		JOIN postings p ON p.transaction_id = t.id
		WHERE p.account = 'Expenses:Uncategorized'
		ORDER BY t.date DESC
		LIMIT ? OFFSET ?
	`).all(limit, (page - 1) * limit) as any[];

	const total = (
		db.prepare(`
			SELECT COUNT(DISTINCT t.id) as c
			FROM transactions t
			JOIN postings p ON p.transaction_id = t.id
			WHERE p.account = 'Expenses:Uncategorized'
		`).get() as any
	).c;

	const transactions: Transaction[] = rows.map((row) => {
		const postings = db
			.prepare('SELECT account, amount, commodity, note FROM postings WHERE transaction_id = ?')
			.all(row.id) as any[];
		return {
			id: row.id,
			date: row.date,
			payee: row.payee,
			state: row.state,
			postings: postings.map((p) => ({
				account: p.account,
				amount: p.amount,
				commodity: p.commodity
			}))
		};
	});

	return json({ transactions, total });
};

export const POST: RequestHandler = async ({ request }) => {
	const body = await request.json();
	const { transactionId, account, generateRule: shouldGenerate } = body;

	if (!transactionId || !account) {
		return json({ error: 'Missing transactionId or account' }, { status: 400 });
	}

	const { db } = getAppState();

	const txnRow = db.prepare('SELECT date, payee, code FROM transactions WHERE id = ?').get(transactionId) as any;
	if (!txnRow) {
		return json({ error: 'Transaction not found' }, { status: 404 });
	}

	const postings = db.prepare(
		'SELECT account, amount, commodity FROM postings WHERE transaction_id = ?'
	).all(transactionId) as any[];

	const newPostings = postings.map((p) =>
		p.account === 'Expenses:Uncategorized'
			? { ...p, account }
			: p
	);

	const newTxn: Transaction = {
		id: 0,
		date: txnRow.date,
		payee: txnRow.payee,
		state: 'cleared',
		code: txnRow.code,
		postings: newPostings
	};

	// Generate rule if requested
	let ruleGenerated = false;
	if (shouldGenerate && txnRow.payee) {
		const rule = generateRule(txnRow.payee, account);
		appendRule('data/rules.rules', rule);
		ruleGenerated = true;
	}

	// Delete old from DB and insert the corrected one
	db.prepare('DELETE FROM postings WHERE transaction_id = ?').run(transactionId);
	db.prepare('DELETE FROM transactions WHERE id = ?').run(transactionId);
	insertTransaction(db, newTxn, null);

	// Rebuild the ledger from DB state so the old transaction is gone
	createBackup('data/journal.ledger');
	rebuildLedger('data/journal.ledger', exportAllTransactions(db));
	rehydrateDb();

	return json({ ok: true, ruleGenerated });
};
