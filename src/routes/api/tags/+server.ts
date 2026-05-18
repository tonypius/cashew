import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAppState, rehydrateDb } from '$lib/server/app-state';
import { createBackup } from '$lib/server/backup';
import { rebuildLedger } from '$lib/server/ledger';
import { exportAllTransactions, insertTransaction } from '$lib/server/db';

// GET: List all tags with counts
export const GET: RequestHandler = async () => {
	const { db } = getAppState();

	// Extract tags from transaction metadata
	const rows = db.prepare(`
		SELECT metadata FROM transactions WHERE metadata IS NOT NULL
	`).all() as { metadata: string }[];

	const tagCounts = new Map<string, number>();
	for (const row of rows) {
		try {
			const meta = JSON.parse(row.metadata);
			if (meta.tags && Array.isArray(meta.tags)) {
				for (const tag of meta.tags) {
					tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
				}
			}
		} catch {
			// skip
		}
	}

	const tags = [...tagCounts.entries()]
		.map(([name, count]) => ({ name, count }))
		.sort((a, b) => b.count - a.count);

	return json({ tags });
};

// PUT: Add or remove tags from a transaction
export const PUT: RequestHandler = async ({ request }: { request: Request }) => {
	const { transactionId, tags } = await request.json() as { transactionId: number; tags: string[] };
	if (!transactionId || !Array.isArray(tags)) {
		return json({ error: 'Missing transactionId or tags' }, { status: 400 });
	}

	const { db } = getAppState();

	const txnRow = db.prepare('SELECT date, payee, code, state, metadata FROM transactions WHERE id = ?').get(transactionId) as any;
	if (!txnRow) {
		return json({ error: 'Transaction not found' }, { status: 404 });
	}

	const postings = db.prepare(
		'SELECT account, amount, commodity, note FROM postings WHERE transaction_id = ?'
	).all(transactionId) as any[];

	// Update metadata with new tags
	let meta: Record<string, any> = {};
	try {
		if (txnRow.metadata) meta = JSON.parse(txnRow.metadata);
	} catch { /* empty */ }
	meta.tags = tags;

	// Re-insert transaction with updated metadata
	db.prepare('DELETE FROM postings WHERE transaction_id = ?').run(transactionId);
	db.prepare('DELETE FROM transactions WHERE id = ?').run(transactionId);

	db.prepare(`
		INSERT INTO transactions (date, payee, state, code, metadata)
		VALUES (?, ?, ?, ?, ?)
	`).run(txnRow.date, txnRow.payee, txnRow.state, txnRow.code, JSON.stringify(meta));

	const newId = db.prepare('SELECT last_insert_rowid() as id').get() as any;
	for (const p of postings) {
		db.prepare(`
			INSERT INTO postings (transaction_id, account, amount, commodity, note)
			VALUES (?, ?, ?, ?, ?)
		`).run(newId.id, p.account, p.amount, p.commodity, p.note);
	}

	createBackup('data/journal.ledger');
	rebuildLedger('data/journal.ledger', exportAllTransactions(db));
	rehydrateDb();

	return json({ ok: true });
};
