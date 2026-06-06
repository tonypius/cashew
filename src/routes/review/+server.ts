import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAppState, rehydrateDb, refreshRules } from '$lib/server/app-state';
import { generateRule, appendRule } from '$lib/server/rules';
import { createBackup } from '$lib/server/backup';
import { rebuildLedger } from '$lib/server/ledger';
import { exportAllTransactions, insertTransaction } from '$lib/server/db';
import { saveCorrection, loadSettings, classifyTransactions, checkAutoPromotion } from '$lib/server/ollama';
import type { Transaction } from '$lib/types';


function logCorrection(payee: string, userAccount: string, aiSuggestion?: { account: string; confidence: number; regexRule: string }) {
	if (!aiSuggestion) return;
	saveCorrection({
		timestamp: new Date().toISOString(),
		input: payee,
		payee,
		aiCategory: aiSuggestion.account,
		userCategory: userAccount,
		accepted: aiSuggestion.account === userAccount
	});

	// Check auto-promotion: if 3+ accepted, generate permanent rule
	const autoRule = checkAutoPromotion(payee);
	if (autoRule) {
		appendRule('data/rules.rules', autoRule);
	}
}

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
		const metaRow = db.prepare('SELECT metadata FROM transactions WHERE id = ?').get(row.id) as any;
		return {
			id: row.id,
			date: row.date,
			payee: row.payee,
			state: row.state,
			metadata: metaRow?.metadata ? JSON.parse(metaRow.metadata) : undefined,
			postings: postings.map((p) => ({
				account: p.account,
				amount: p.amount,
				commodity: p.commodity
			}))
		};
	});

	// Count how many uncategorized transactions share each payee
	const payeeCounts: Record<string, number> = {};
	const seen = new Set<number>();
	for (const txn of transactions) {
		if (!seen.has(txn.id)) {
			seen.add(txn.id);
			payeeCounts[txn.payee] = (payeeCounts[txn.payee] || 0) + 1;
		}
	}

	return json({ transactions, total, payeeCounts });
};

export const POST: RequestHandler = async ({ request }) => {
	const body = await request.json();

	// Apply a saved rule pattern to all uncategorized transactions whose payee matches
	if (body.action === 'apply-rule' && body.pattern && body.account) {
		const { db } = getAppState();

		// Find all uncategorized transactions whose payee matches the rule pattern
		const allUncategorized = db.prepare(`
			SELECT DISTINCT t.id, t.date, t.payee, t.state, t.code, t.metadata
			FROM transactions t
			JOIN postings p ON p.transaction_id = t.id
			WHERE p.account = 'Expenses:Uncategorized'
		`).all() as any[];

		const regex = new RegExp(body.pattern, 'i');
		const matchingRows = allUncategorized.filter(row => regex.test(row.payee));

		if (matchingRows.length === 0) {
			return json({ ok: true, updated: 0 });
		}

		// Process each matching transaction
		for (const row of matchingRows) {
			const postings = db.prepare(
				'SELECT account, amount, commodity FROM postings WHERE transaction_id = ?'
			).all(row.id) as any[];

			const newPostings = postings.map((p: any) =>
				p.account === 'Expenses:Uncategorized'
					? { ...p, account: body.account }
					: p
			);

			const rowMeta = row.metadata ? JSON.parse(row.metadata) : undefined;
			const newTxn: Transaction = {
				id: 0,
				date: row.date,
				payee: row.payee,
				state: 'cleared',
				code: row.code,
				postings: newPostings,
				metadata: rowMeta
			};

			db.prepare('DELETE FROM postings WHERE transaction_id = ?').run(row.id);
			db.prepare('DELETE FROM transactions WHERE id = ?').run(row.id);
			insertTransaction(db, newTxn, null);
		}

		createBackup('data/journal.ledger');
		rebuildLedger('data/journal.ledger', exportAllTransactions(db));
		rehydrateDb();

		return json({ ok: true, updated: matchingRows.length });
	}

	// Bulk apply: categorize all uncategorized transactions for a payee
	if (body.payee && body.account && !body.transactionId) {
		const { db } = getAppState();

		const matchingRows = db.prepare(`
			SELECT DISTINCT t.id, t.date, t.payee, t.state, t.code, t.metadata
			FROM transactions t
			JOIN postings p ON p.transaction_id = t.id
			WHERE t.payee = ? AND p.account = 'Expenses:Uncategorized'
		`).all(body.payee) as any[];

		if (matchingRows.length === 0) {
			return json({ error: 'No matching uncategorized transactions' }, { status: 404 });
		}

		// Generate rule (with optional custom pattern)
		if (body.customPattern) {
			appendRule('data/rules.rules', { pattern: body.customPattern, account: body.account });
		} else {
			const rule = generateRule(body.payee, body.account);
			appendRule('data/rules.rules', rule);
		}

		// Log AI correction if applicable
		logCorrection(body.payee, body.account, body.aiSuggestion);

		// Process each transaction
		for (const row of matchingRows) {
			const postings = db.prepare(
				'SELECT account, amount, commodity FROM postings WHERE transaction_id = ?'
			).all(row.id) as any[];

			const newPostings = postings.map((p: any) =>
				p.account === 'Expenses:Uncategorized'
					? { ...p, account: body.account }
					: p
			);

			const bulkMeta = row.metadata ? JSON.parse(row.metadata) : undefined;
			const newTxn: Transaction = {
				id: 0,
				date: row.date,
				payee: row.payee,
				state: 'cleared',
				code: row.code,
				postings: newPostings,
				metadata: bulkMeta
			};

			db.prepare('DELETE FROM postings WHERE transaction_id = ?').run(row.id);
			db.prepare('DELETE FROM transactions WHERE id = ?').run(row.id);
			insertTransaction(db, newTxn, null);
		}

		createBackup('data/journal.ledger');
		rebuildLedger('data/journal.ledger', exportAllTransactions(db));
		rehydrateDb();

		return json({ ok: true, updated: matchingRows.length, ruleGenerated: true });
	}

	// Single transaction categorize
	const { transactionId, account, generateRule: shouldGenerate } = body;

	if (!transactionId || !account) {
		return json({ error: 'Missing transactionId or account' }, { status: 400 });
	}

	const { db } = getAppState();

	const txnRow = db.prepare('SELECT date, payee, code, metadata FROM transactions WHERE id = ?').get(transactionId) as any;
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


		// Log AI correction if applicable
		if (txnRow.payee) {
			logCorrection(txnRow.payee, account, body.aiSuggestion);
		}

	let ruleGenerated = false;
	if (shouldGenerate && txnRow.payee) {
		if (body.customPattern) {
			appendRule('data/rules.rules', { pattern: body.customPattern, account });
		} else {
			const rule = generateRule(txnRow.payee, account);
			appendRule('data/rules.rules', rule);
		}
		ruleGenerated = true;
	}

	db.prepare('DELETE FROM postings WHERE transaction_id = ?').run(transactionId);
	db.prepare('DELETE FROM transactions WHERE id = ?').run(transactionId);
	insertTransaction(db, newTxn, null);

	createBackup('data/journal.ledger');
	rebuildLedger('data/journal.ledger', exportAllTransactions(db));
	rehydrateDb();

	return json({ ok: true, ruleGenerated });
};
