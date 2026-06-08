import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAppState, rehydrateDb } from '$lib/server/app-state';
import { createBackup } from '$lib/server/backup';
import { rebuildLedger } from '$lib/server/ledger';
import { exportAllTransactions, resolveTransactionIds, insertTransaction } from '$lib/server/db';
import type { Transaction } from '$lib/types';

export const PUT: RequestHandler = async ({ request }) => {
	const body = await request.json();
	const { db } = getAppState();

	// Resolve target IDs
	let ids: number[];
	if (body.filters && Object.keys(body.filters).length > 0) {
		ids = resolveTransactionIds(db, body.filters);
	} else if (body.transactionIds?.length > 0) {
		ids = body.transactionIds;
	} else {
		return json({ error: 'No target transactions specified' }, { status: 400 });
	}

	// Validate at least one mutation
	const hasMutation = body.categoryReplace || body.bankReplace || body.accountReplace || body.dateSet || body.stateSet || body.tagsAdd?.length || body.tagsRemove?.length;
	if (!hasMutation) {
		return json({ error: 'No changes specified' }, { status: 400 });
	}

	if (ids.length === 0) {
		return json({ ok: true, updated: 0 });
	}

	// Batch mutate inside a transaction
	const mutations = db.transaction(() => {
		let updated = 0;

		for (const id of ids) {
			const txnRow = db.prepare(
				'SELECT date, payee, note, state, code, metadata FROM transactions WHERE id = ?'
			).get(id) as any;
			if (!txnRow) continue;

			const postings = db.prepare(
				'SELECT account, amount, commodity FROM postings WHERE transaction_id = ?'
			).all(id) as any[];

			// Apply mutations
			let newDate = txnRow.date;
			let newState = txnRow.state;
			let newPostings = postings.map((p: any) => ({ ...p }));
			let meta: Record<string, any> = {};
			try { if (txnRow.metadata) meta = JSON.parse(txnRow.metadata); } catch { /* */ }

			let changed = false;

			// Category replace — simple account name match
			if (body.categoryReplace?.from && body.categoryReplace?.to) {
				newPostings = newPostings.map((p: any) => {
					if (p.account === body.categoryReplace.from) {
						changed = true;
						return { ...p, account: body.categoryReplace.to };
					}
					return p;
				});
			}

			// Bank replace — simple account name match
			if (body.bankReplace?.from && body.bankReplace?.to) {
				newPostings = newPostings.map((p: any) => {
					if (p.account === body.bankReplace.from) {
						changed = true;
						return { ...p, account: body.bankReplace.to };
					}
					return p;
				});
			}

			// Account replace (generic fallback)
			if (body.accountReplace?.from && body.accountReplace?.to) {
				newPostings = newPostings.map((p: any) => {
					if (p.account === body.accountReplace.from) {
						changed = true;
						return { ...p, account: body.accountReplace.to };
					}
					return p;
				});
			}

			// Date set
			if (body.dateSet) {
				if (newDate !== body.dateSet) {
					newDate = body.dateSet;
					changed = true;
				}
			}

			// State set
			if (body.stateSet) {
				if (newState !== body.stateSet) {
					newState = body.stateSet;
					changed = true;
				}
			}

			// Tags add
			if (body.tagsAdd?.length) {
				const existingTags: string[] = meta.tags || [];
				const addSet = new Set(body.tagsAdd);
				const merged = [...new Set([...existingTags, ...addSet])];
				if (merged.length !== existingTags.length) {
					meta.tags = merged;
					changed = true;
				}
			}

			// Tags remove
			if (body.tagsRemove?.length) {
				const existingTags: string[] = meta.tags || [];
				const removeSet = new Set(body.tagsRemove);
				const filtered = existingTags.filter((t: string) => !removeSet.has(t));
				if (filtered.length !== existingTags.length) {
					meta.tags = filtered;
					changed = true;
				}
			}

			if (!changed) continue;

			// Replace transaction (delete + insert)
			const newTxn: Transaction = {
				id: 0,
				date: newDate,
				payee: txnRow.payee,
				state: newState,
				code: txnRow.code,
				postings: newPostings.map((p: any) => ({
					account: p.account,
					amount: p.amount,
					commodity: p.commodity || 'INR'
				})),
				metadata: Object.keys(meta).length > 0 ? meta : undefined
			};

			db.prepare('DELETE FROM postings WHERE transaction_id = ?').run(id);
			db.prepare('DELETE FROM transactions WHERE id = ?').run(id);
			insertTransaction(db, newTxn, null);
			updated++;
		}

		return updated;
	});

	const updated = mutations();

	createBackup('data/journal.ledger');
	rebuildLedger('data/journal.ledger', exportAllTransactions(db));
	rehydrateDb();

	return json({ ok: true, updated });
};
