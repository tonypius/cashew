import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { parseCsv } from '$lib/server/import';
import { computeHash } from '$lib/server/duplicate';
import { matchRule, appendRule } from '$lib/server/rules';
import { appendTransactions } from '$lib/server/ledger';
import { createBackup } from '$lib/server/backup';
import { getAppState, rehydrateDb } from '$lib/server/app-state';
import { BANK_PROFILES } from '$lib/constants';
import type { Transaction, ImportRow } from '$lib/types';

export const POST: RequestHandler = async ({ request }) => {
	const formData = await request.formData();
	const file = formData.get('file') as File;
	const profileName = formData.get('bankProfile') as string;

	if (!file || !profileName) {
		return json({ error: 'Missing file or bankProfile' }, { status: 400 });
	}

	const profile = BANK_PROFILES.find((p) => p.name === profileName);
	if (!profile) {
		return json({ error: 'Unknown bank profile' }, { status: 400 });
	}

	const csvContent = await file.text();
	const transactions = parseCsv(csvContent, profile);

	const { db } = getAppState();
	const existingHashes = new Set(
		(db.prepare('SELECT hash FROM transactions WHERE hash IS NOT NULL').all() as any[]).map(
			(r) => r.hash
		)
	);

	const newTransactions = transactions.filter((row) => {
		const amount = row.debit || row.credit || 0;
		const hash = computeHash(row.date, amount, row.payee, profile.account);
		return !existingHashes.has(hash);
	});

	return json({
		transactions: newTransactions,
		duplicates: transactions.length - newTransactions.length,
		profile: profileName
	});
};

export const PUT: RequestHandler = async ({ request }) => {
	const body = await request.json();
	const { transactions, profileName } = body as {
		transactions: ImportRow[];
		profileName: string;
	};

	const profile = BANK_PROFILES.find((p) => p.name === profileName);
	if (!profile) {
		return json({ error: 'Unknown bank profile' }, { status: 400 });
	}

	const { rules } = getAppState();
	let categorized = 0;
	let review = 0;

	const matchedTxns: Transaction[] = [];
	const unmatchedTxns: Transaction[] = [];

	for (const row of transactions) {
		const amount = row.debit || row.credit || 0;
		if (amount === 0) continue;

		const matchedAccount = matchRule(row.payee, rules);

		if (matchedAccount) {
			categorized++;
			matchedTxns.push({
				id: 0,
				date: row.date,
				payee: row.payee,
				state: 'cleared',
				code: row.reference,
				postings: [
					{ account: matchedAccount, amount: Math.abs(amount), commodity: 'INR' },
					{
						account: profile.account,
						amount: row.debit ? -Math.abs(amount) : Math.abs(amount),
						commodity: 'INR'
					}
				]
			});
		} else {
			review++;
			unmatchedTxns.push({
				id: 0,
				date: row.date,
				payee: row.payee,
				state: 'uncleared',
				code: row.reference,
				postings: [
					{
						account: 'Expenses:Uncategorized',
						amount: Math.abs(amount),
						commodity: 'INR'
					},
					{
						account: profile.account,
						amount: row.debit ? -Math.abs(amount) : Math.abs(amount),
						commodity: 'INR'
					}
				]
			});
		}
	}

	createBackup('data/journal.ledger');
	appendTransactions('data/journal.ledger', [...matchedTxns, ...unmatchedTxns]);
	rehydrateDb();

	return json({ categorized, review, rulesGenerated: 0 });
};
